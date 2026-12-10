-- Undoes docs/leads-ai-spend/proposal.sql (and schedule.sql's two jobs, if scheduled). DELETES every lead, the spend
-- settings (including the alert email) and the alert history. The AI ledger rows are untouched (they belong to phase 35).
-- The public AI help counters keep their table; only the two lead kinds go, and the original checks come back.
BEGIN;
DO $$
BEGIN
  IF to_regclass('public.public_leads') IS NULL THEN RAISE EXCEPTION 'public_leads does not exist: nothing to roll back'; END IF;
  IF to_regclass('cron.job') IS NOT NULL THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname IN ('b2bnest-ai-spend-check', 'b2bnest-public-leads-purge');
  END IF;
END $$;

DROP FUNCTION public.public_help_ai_paused();
DROP FUNCTION public.ai_spend_alert_finish(date, text, boolean, text);
DROP FUNCTION public.ai_spend_alert_due();
DROP FUNCTION public.admin_set_ai_spend_settings(numeric, integer, numeric, text, boolean);
DROP FUNCTION public.admin_ai_spend_settings();
DROP FUNCTION public.admin_ai_spend_month(date);
DROP FUNCTION public.ai_spend_month(date);
DROP FUNCTION public._ai_spend_month(date);
DROP FUNCTION public._mask_email(text);
DROP VIEW public.ai_spend_monthly;
DROP TABLE public.ai_spend_alerts;
DROP TABLE public.ai_spend_settings;

DROP FUNCTION public.admin_export_leads(text);
DROP FUNCTION public.admin_delete_lead(uuid);
DROP FUNCTION public.admin_set_lead_status(uuid, text);
DROP FUNCTION public.admin_list_leads(text, text, integer, integer);
DROP FUNCTION public.admin_leads_summary();
DROP FUNCTION public.lead_unsubscribe(text);
DROP FUNCTION public.public_lead_touch(text, text);
DROP FUNCTION public.public_lead_submit(text, text, text, text, boolean, text, text, text, integer, integer);
DROP FUNCTION public.public_leads_purge();
DROP TABLE public.public_lead_visitors;
DROP TABLE public.public_leads;
DROP FUNCTION public.public_leads_retention_months();

DELETE FROM public.public_help_ai_counters WHERE kind IN ('lead_ip', 'lead_total');
ALTER TABLE public.public_help_ai_counters DROP CONSTRAINT phac_kind, DROP CONSTRAINT phac_key;
ALTER TABLE public.public_help_ai_counters
  ADD CONSTRAINT phac_kind CHECK (kind IN ('visitor', 'ip', 'total')),
  ADD CONSTRAINT phac_key CHECK ((kind = 'total' AND key_hash = 'all') OR (kind <> 'total' AND key_hash ~ '^[0-9a-f]{64}$'));
COMMIT;
