-- Bury unseconded fines on a schedule.
--
-- bury_expired_fines() is defined in 0001_core.sql. It only moves fines that are
-- still 'proposed' and past expires_at, so running it often is harmless and
-- running it late only delays the burial.

create extension if not exists pg_cron;

-- pg_cron lives in its own schema and is owned by the superuser role. On Supabase
-- the postgres role needs explicit usage to manage jobs.
grant usage on schema cron to postgres;

-- Re-running this migration should not stack duplicate jobs.
select cron.unschedule('bury-expired-fines')
where exists (select 1 from cron.job where jobname = 'bury-expired-fines');

select cron.schedule(
  'bury-expired-fines',
  '*/15 * * * *',
  $$select public.bury_expired_fines();$$
);
