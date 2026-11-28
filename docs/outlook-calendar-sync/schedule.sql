-- PREPARED, NOT APPLIED. The 15-minute catch-up for Outlook Calendar (docs/outlook-calendar-sync/README.md).
-- Apply AFTER proposal.sql and after outlook-calendar-sync is deployed. It uses the SAME secret as Google's job:
-- the Edge Function secret CALENDAR_SYNC_CRON_SECRET and the Vault secret 'calendar_sync_cron_secret' (already set for
-- docs/google-calendar-sync/schedule.sql). This file never contains it.
-- Minutes 12, 27, 42, 57: five minutes after Google's job (7, 22, 37, 52), so the two never run at the same moment.
-- Safe to re-run: cron.schedule with an existing job name replaces that job. Remove: rollback.sql, or
--   SELECT cron.unschedule('b2bnest-outlook-calendar-sync');
SELECT cron.schedule(
  'b2bnest-outlook-calendar-sync',
  '12-59/15 * * * *',
  $job$
  SELECT net.http_post(
    url := 'https://gvftvswyrevummbvyhxa.supabase.co/functions/v1/outlook-calendar-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-calendar-sync-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'calendar_sync_cron_secret')),
    body := '{"action": "sync_all"}'::jsonb,
    timeout_milliseconds := 120000);
  $job$);
