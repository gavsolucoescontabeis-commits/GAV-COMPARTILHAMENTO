-- Monthly inactivity is open-ended; annual inactivity applies only to that year's 13th.
create unique index gav_processing_inactivity_monthly_open on public.gav_processing_inactivity(company_id,service_key) where end_year is null and start_month<>13;
create unique index gav_processing_inactivity_annual_open on public.gav_processing_inactivity(company_id,service_key,start_year) where end_year is null and start_month=13;
drop index public.gav_processing_inactivity_active_one;
