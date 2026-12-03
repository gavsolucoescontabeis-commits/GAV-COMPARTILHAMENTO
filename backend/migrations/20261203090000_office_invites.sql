-- Convites individuais de escritórios; somente hash e validade persistidos.
alter table public.gav_office_users add column if not exists invite_token_hash text, add column if not exists invite_expires_at timestamptz;
create unique index if not exists gav_office_users_invite_token_hash_unique on public.gav_office_users(invite_token_hash) where invite_token_hash is not null;
