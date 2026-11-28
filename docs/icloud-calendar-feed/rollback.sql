-- =====================================================================================================================
-- Apple (iCloud) Calendar feed rollback (docs/icloud-calendar-feed/proposal.sql): drops calendar_feeds. Every
-- subscribe link stops working (the feed answers 404 for all). Nothing else changes; tasks are untouched. Deploy the
-- previous functions (or remove calendar-feed and calendar-feed-manage) first.
-- =====================================================================================================================
BEGIN;
DO $$
BEGIN
  IF to_regclass('public.calendar_feeds') IS NULL THEN RAISE EXCEPTION 'calendar_feeds does not exist (not applied?)'; END IF;
END $$;
DROP TABLE public.calendar_feeds;
COMMIT;
