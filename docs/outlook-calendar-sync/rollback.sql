-- =====================================================================================================================
-- Outlook Calendar sync rollback (docs/outlook-calendar-sync/proposal.sql): cel_provider back to 'google_calendar' only.
-- Refuses while Outlook links exist (Disconnect Outlook Calendar for those people first, or delete their links:
-- the events in Outlook carry hidden markers, so a later sync reuses them). Unschedules the Outlook job if present.
-- Deploy the previous outlook-calendar-sync (or none) first.
-- =====================================================================================================================
BEGIN;
DO $$
BEGIN
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.calendar_event_links'::regclass AND conname = 'cel_provider')
     IS DISTINCT FROM 'CHECK ((provider = ANY (ARRAY[''google_calendar''::text, ''outlook_calendar''::text])))' THEN
    RAISE EXCEPTION 'cel_provider is not the Outlook version (not applied?)';
  END IF;
  IF EXISTS (SELECT 1 FROM public.calendar_event_links WHERE provider = 'outlook_calendar') THEN
    RAISE EXCEPTION 'calendar_event_links holds % Outlook links: disconnect Outlook Calendar for those people first.',
      (SELECT count(*) FROM public.calendar_event_links WHERE provider = 'outlook_calendar');
  END IF;
  IF to_regclass('cron.job') IS NOT NULL THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'b2bnest-outlook-calendar-sync';
  END IF;
END $$;
ALTER TABLE public.calendar_event_links DROP CONSTRAINT cel_provider;
ALTER TABLE public.calendar_event_links ADD CONSTRAINT cel_provider CHECK (provider IN ('google_calendar'));
COMMIT;
