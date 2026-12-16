-- Cache factual restrito ao servidor: nenhum texto do PDF é persistido.
create table if not exists public.gav_fs12_pdf_identity (
 document_id uuid primary key references public.gav_documents(id) on delete cascade,
 company_id uuid not null references public.gav_companies(id) on delete cascade,
 year integer not null check(year between 2021 and 2100),
 month integer not null check(month between 1 and 13),
 drive_modified_at timestamptz not null,
 detector_version integer not null check(detector_version > 0),
 kind text not null check(kind in ('none','report','receipt','darf','fgts','fgtsDetail','dctfComplete','dctfSummary','dctfReceipt',
 'annual13Report','annual13Receipt','annual13Darf','annual13DctfComplete','annual13DctfSummary','annual13FiscalReceipt')),
 updated_at timestamptz not null default now()
);
create index if not exists gav_fs12_pdf_identity_company_year_idx on public.gav_fs12_pdf_identity(company_id,year,month);
alter table public.gav_fs12_pdf_identity enable row level security;
revoke all on table public.gav_fs12_pdf_identity from public,anon,authenticated;
grant select,insert,update,delete on table public.gav_fs12_pdf_identity to service_role;
