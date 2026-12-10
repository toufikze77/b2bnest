-- PREPARED, NOT APPLIED. Two scheduled jobs (docs/leads-ai-spend/README.md). Apply AFTER proposal.sql, after the Edge
-- Function ai-spend-check is deployed, and after the secret is set in BOTH places:
--   * Edge Function secret AI_SPEND_CRON_SECRET (at least 32 characters; e.g. npx.cmd supabase secrets set ...);
--   * the same value in Vault under the name 'ai_spend_cron_secret' (Project Settings -> Vault, or
--     SELECT vault.create_secret('<the value>', 'ai_spend_cron_secret');). This file never contains it.
-- Same pattern as the calendar sync jobs: the function refuses any call without the right x-ai-spend-cron-secret header
-- (constant-time comparison) and never accepts a person's sign-in. No Authorization header: verify_jwt is false for it.
-- Safe to re-run: cron.schedule with an existing job name replaces that job. Remove: rollback.sql, or
--   SELECT cron.unschedule('b2bnest-ai-spend-check'); SELECT cron.unschedule('b2bnest-public-leads-purge');
SELECT cron.schedule(
  'b2bnest-ai-spend-check',
  '9,39 * * * *', -- every 30 minutes, off the hour
  $job$
  SELECT net.http_post(
    url := 'https://gvftvswyrevummbvyhxa.supabase.co/functions/v1/ai-spend-check',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-ai-spend-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'ai_spend_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000);
  $job$);

-- Daily: deletes leads 24 months after their last contact (public_leads_purge also runs on every new lead).
SELECT cron.schedule('b2bnest-public-leads-purge', '23 3 * * *', $job$ SELECT public.public_leads_purge(); $job$);
