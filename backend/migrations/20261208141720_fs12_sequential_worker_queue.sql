alter table public.gav_fs12_extractions alter column updated_by drop not null;
alter table public.gav_fs12_extractions add column updated_via text not null default 'PORTAL';
alter table public.gav_fs12_extractions add constraint gav_fs12_extractions_actor_check check (
 (updated_via='PORTAL' and updated_by is not null) or (updated_via='AUTOMATICO' and updated_by is null)
);
create table public.gav_fs12_worker_queue(
 company_id uuid primary key references public.gav_companies(id) on delete cascade,
 next_run_at timestamptz not null default now(),
 pa text,
 attempts jsonb not null default '{}'::jsonb,
 last_status text,
 last_started_at timestamptz,
 last_finished_at timestamptz,
 constraint gav_fs12_worker_attempts_object check(jsonb_typeof(attempts)='object' and octet_length(attempts::text)<=131072)
);
create table public.gav_fs12_worker_lock(
 singleton boolean primary key default true check(singleton),
 current_company_id uuid references public.gav_companies(id) on delete set null,
 lease_token uuid,
 lease_until timestamptz
);
insert into public.gav_fs12_worker_lock(singleton) values(true);
alter table public.gav_fs12_worker_queue enable row level security;
alter table public.gav_fs12_worker_lock enable row level security;
revoke all on table public.gav_fs12_worker_queue,public.gav_fs12_worker_lock from public,anon,authenticated;
grant select,insert,update,delete on table public.gav_fs12_worker_queue,public.gav_fs12_worker_lock to service_role;
create function public.gav_fs12_worker_claim(p_preferred_company uuid default null)
returns table(company_id uuid,lease_token uuid,pa text,attempts jsonb)
language plpgsql security invoker set search_path=public,pg_temp as $$
declare lockrow public.gav_fs12_worker_lock%rowtype;
 chosen public.gav_fs12_worker_queue%rowtype;
 tok uuid;
begin
 select * into lockrow from public.gav_fs12_worker_lock where singleton for update;
 if lockrow.lease_token is not null and lockrow.lease_until>now() then return; end if;
 insert into public.gav_fs12_worker_queue(company_id)
 select distinct c.id from public.gav_companies c join public.gav_drive_folders f on f.company_id=c.id
 where c.is_active and f.is_active and (f.auto_publish_new or exists(select 1 from public.gav_drive_candidates d where d.company_id=c.id and d.verified_at is not null))
 on conflict on constraint gav_fs12_worker_queue_pkey do nothing;
 select q.* into chosen from public.gav_fs12_worker_queue q
 where q.next_run_at<=now()
   and (p_preferred_company is null or q.company_id=p_preferred_company)
   and exists(select 1 from public.gav_companies c join public.gav_drive_folders f on f.company_id=c.id
       where c.id=q.company_id and c.is_active and f.is_active and (f.auto_publish_new or exists(select 1 from public.gav_drive_candidates d where d.company_id=c.id and d.verified_at is not null)))
 order by (q.company_id=lockrow.current_company_id) desc nulls last,q.next_run_at,q.company_id limit 1 for update of q;
 if chosen.company_id is null then
   update public.gav_fs12_worker_lock set current_company_id=null,lease_token=null,lease_until=null where singleton;
   return;
 end if;
 tok=gen_random_uuid();
 update public.gav_fs12_worker_queue q set last_started_at=now(),last_status='EM_PROCESSAMENTO' where q.company_id=chosen.company_id;
 update public.gav_fs12_worker_lock set current_company_id=chosen.company_id,lease_token=tok,lease_until=now()+interval '10 minutes' where singleton;
 return query select chosen.company_id,tok,chosen.pa,chosen.attempts;
end $$;
create function public.gav_fs12_worker_valid_lease(p_token uuid)
returns boolean language sql stable security invoker set search_path=public,pg_temp as $$
 select exists(select 1 from public.gav_fs12_worker_lock where singleton and lease_token=p_token and lease_until>now());
$$;
create function public.gav_fs12_worker_attempt(p_token uuid,p_pa text,p_attempts jsonb)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
declare target uuid;
begin
 select current_company_id into target from public.gav_fs12_worker_lock where singleton and lease_token=p_token and lease_until>now() for update;
 if target is null then return false; end if;
 if p_pa !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' or jsonb_typeof(p_attempts)<>'object' or octet_length(p_attempts::text)>131072 then raise exception 'Invalid worker state'; end if;
 update public.gav_fs12_worker_queue set pa=p_pa,attempts=p_attempts where company_id=target;
 return found;
end $$;
create function public.gav_fs12_worker_finish(p_token uuid,p_pa text,p_attempts jsonb,p_continue boolean,p_status text)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
declare target uuid;
begin
 select current_company_id into target from public.gav_fs12_worker_lock where singleton and lease_token=p_token and lease_until>now() for update;
 if target is null then return false; end if;
 if p_status not in ('OK','PARTIAL','NO_FILE','NO_TOTAL','ERROR','ERRO','CONCLUIDO') then raise exception 'Invalid worker status'; end if;
 if jsonb_typeof(p_attempts)<>'object' or octet_length(p_attempts::text)>131072 then raise exception 'Invalid worker state'; end if;
 update public.gav_fs12_worker_queue set pa=case when p_pa ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then p_pa else pa end,
  attempts=p_attempts,last_status=p_status,last_finished_at=now(),
  next_run_at=now()+case when p_continue then interval '1 second' when p_status='ERRO' then interval '5 minutes' else interval '30 minutes' end
 where company_id=target;
 update public.gav_fs12_worker_lock set current_company_id=case when p_continue then target else null end,lease_token=null,lease_until=null where singleton;
 return true;
end $$;
revoke all on function public.gav_fs12_worker_claim(uuid),public.gav_fs12_worker_valid_lease(uuid),public.gav_fs12_worker_attempt(uuid,text,jsonb),public.gav_fs12_worker_finish(uuid,text,jsonb,boolean,text) from public,anon,authenticated;
grant execute on function public.gav_fs12_worker_claim(uuid),public.gav_fs12_worker_valid_lease(uuid),public.gav_fs12_worker_attempt(uuid,text,jsonb),public.gav_fs12_worker_finish(uuid,text,jsonb,boolean,text) to service_role;
