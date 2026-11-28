-- =====================================================================================================================
-- Outlook Calendar sync: let calendar_event_links hold Outlook links too. PREPARED, NOT APPLIED.
-- Read docs/outlook-calendar-sync/README.md first. One transaction.
--
-- The only change: the check cel_provider allows 'outlook_calendar' as well as 'google_calendar'. Nothing else (the
-- table, its RLS, grants, keys, cascades and the demo guard stay exactly as docs/google-calendar-sync/proposal.sql
-- made them; every query of outlook-calendar-sync filters by provider).
--
-- Production facts (28 Nov 2026, read read-only by the owner's assistant): 161 tables in public, md5 of the names sorted
-- and joined with ',' = 4a7958cff0fe74fc9dabafdb82b0a135; calendar_event_links.cel_provider is exactly
-- CHECK ((provider = 'google_calendar'::text)). THE OWNER'S ASSISTANT RE-VERIFIES THESE BEFORE APPLYING; anything
-- else: refused. Rollback: rollback.sql. Tests: run-test.sh here. The catch-up job is schedule.sql (separately).
-- =====================================================================================================================
BEGIN;

DO $$
BEGIN
  IF (SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p')) <> 161
     OR (SELECT md5(string_agg(relname, ',' ORDER BY relname)) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p'))
        IS DISTINCT FROM '4a7958cff0fe74fc9dabafdb82b0a135' THEN
    RAISE EXCEPTION 'the tables in public differ from production as read on 28 Nov 2026 (161 tables)';
  END IF;
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.calendar_event_links'::regclass AND conname = 'cel_provider')
     IS DISTINCT FROM 'CHECK ((provider = ''google_calendar''::text))' THEN
    RAISE EXCEPTION 'calendar_event_links.cel_provider differs from what this was written against (applied twice?)';
  END IF;
END $$;

ALTER TABLE public.calendar_event_links DROP CONSTRAINT cel_provider;
ALTER TABLE public.calendar_event_links ADD CONSTRAINT cel_provider CHECK (provider IN ('google_calendar', 'outlook_calendar'));

COMMIT;
