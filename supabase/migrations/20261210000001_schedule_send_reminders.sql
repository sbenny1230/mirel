-- Runs the `send-reminders` Edge Function every morning (UTC), following
-- Supabase's "Scheduling Edge Functions" guide: pg_cron triggers pg_net,
-- which calls the function with the project's secret key.
--
-- The job runs at 08:00, 09:00 and 10:00 UTC. The function is idempotent per
-- user per day, so the later runs only send to users whose email failed or
-- who were left over when an earlier run hit its time budget.
--
-- Setup (once per project, not in git): store two Vault secrets, from the
-- SQL editor or `supabase secrets` tooling:
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   select vault.create_secret('<secret key, sb_secret_...>', 'secret_key');
-- Until they exist, the job's request has no URL and fails harmlessly.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'send-reminders',
  '0 8-10 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
      || '/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'secret_key')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  ) as request_id;
  $$
);
