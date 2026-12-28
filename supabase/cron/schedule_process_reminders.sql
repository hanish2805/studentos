-- =============================================================================
-- StudentOS — Phase 4D.4: Supabase Cron Schedule for process-reminders
--
-- IMPORTANT:
--   Do NOT commit real project URLs or secrets to this file.
--   Run these steps manually in Supabase Dashboard -> SQL Editor AFTER:
--     1. Applying migrations 0001–0008.
--     2. Setting the Edge Function secret:
--          supabase secrets set REMINDER_WORKER_SECRET="<strong-random-secret>"
--     3. Deploying the Edge Function:
--          supabase functions deploy process-reminders --no-verify-jwt
--        (Note: --no-verify-jwt is safe ONLY because index.ts enforces
--         timing-safe verification of REMINDER_WORKER_SECRET on every request.)
-- =============================================================================

-- 1. Enable required extensions (one-time per project)
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 2. Store secrets in Supabase Vault (replace placeholders in SQL Editor only!)
-- select vault.create_secret(
--   'https://<YOUR_PROJECT_REF>.supabase.co',
--   'project_url',
--   'Supabase project base URL for Edge Function invocation'
-- );
--
-- select vault.create_secret(
--   '<MATCHES_REMINDER_WORKER_SECRET_EXACTLY>',
--   'reminder_worker_secret',
--   'Shared bearer secret for process-reminders Edge Function'
-- );

-- 3. Remove any previous schedule with the same name (safe re-run)
do $$
begin
  if exists (select 1 from cron.job where jobname = 'studentos-process-reminders') then
    perform cron.unschedule('studentos-process-reminders');
  end if;
end;
$$;

-- 4. Schedule worker every minute via pg_cron + pg_net using Vault secrets
select cron.schedule(
  'studentos-process-reminders',
  '* * * * *',
  $$
  select
    net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
             || '/functions/v1/process-reminders',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_worker_secret')
      ),
      body := jsonb_build_object(
        'batch_size', 25,
        'stale_lock_seconds', 300,
        'max_age_hours', 72
      ),
      timeout_milliseconds := 10000
    ) as request_id;
  $$
);

-- -----------------------------------------------------------------------------
-- Useful monitoring / management queries (run manually as needed)
-- -----------------------------------------------------------------------------
-- View active cron job:
--   select jobid, jobname, schedule, active from cron.job where jobname = 'studentos-process-reminders';
--
-- View recent cron run history:
--   select status, return_message, start_time, end_time
--     from cron.job_run_details
--    where jobid = (select jobid from cron.job where jobname = 'studentos-process-reminders')
--    order by start_time desc
--    limit 20;
--
-- View pg_net HTTP response codes:
--   select id, status_code, error_msg, created
--     from net._http_response
--    order by created desc
--    limit 20;
--
-- Pause / unschedule job:
--   select cron.unschedule('studentos-process-reminders');
