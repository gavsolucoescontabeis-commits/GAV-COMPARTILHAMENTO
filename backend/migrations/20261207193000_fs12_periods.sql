-- Expand permitted periods without changing existing formulas or company data.
alter table public.gav_fs12_formulas drop constraint gav_fs12_formulas_pa_check, add constraint gav_fs12_formulas_pa_check check (pa ~ '^(202[1-9]|20[3-9][0-9]|2100)-(0[1-9]|1[0-2])$');
