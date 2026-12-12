-- Run the drains from inside the database instead of GitHub.
--
-- Neither scheduled workflow has ever fired on its own. GitHub delays newly
-- added crons and routinely skips */5 schedules on free runners under load, so
-- "you have been fined" was arriving only when somebody triggered it by hand.
-- pg_cron is already here (0002, burying fines) and runs on the minute.
--
-- THE SECRET
--
-- The functions authenticate their caller with a shared secret, so the
-- database needs it. It is read from Supabase Vault by name, never written
-- into a migration -- this repository is public, and a migration is the last
-- place a secret should live.
--
-- Until the secrets are put in the Vault these jobs do nothing at all, quietly
-- and on purpose: an unconfigured schedule should not fill the log with
-- failures every minute. See README for the two lines that install them.
--
-- The GitHub workflows stay. They cost nothing idle and are a second way in
-- when something here is wrong.

create extension if not exists pg_net;

-- One place that knows how to call a function, so a new drain is one line.
create function private.drain(p_function text, p_secret_name text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_secret text; v_url text;
begin
  select decrypted_secret into v_secret
    from vault.decrypted_secrets where name = p_secret_name;

  select decrypted_secret into v_url
    from vault.decrypted_secrets where name = 'functions_url';

  -- Nothing configured yet. Say nothing: this runs every minute.
  if v_secret is null or v_url is null then return; end if;

  perform net.http_post(
    url := v_url || '/' || p_function,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', v_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
end $$;

-- Every minute. A fine lands and the person being fined hears about it before
-- they have put the phone down, which is the whole point of the feature.
select cron.schedule(
  'drain-push',
  '* * * * *',
  $$ select private.drain('send-push', 'push_cron_secret') $$
);

-- Reports are not urgent, and a burst reads better arriving together.
select cron.schedule(
  'drain-reports',
  '*/15 * * * *',
  $$ select private.drain('file-reports', 'reports_cron_secret') $$
);
