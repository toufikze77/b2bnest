-- =====================================================================================================================
-- Apple (iCloud) Calendar by subscribe link: calendar_feeds. PREPARED, NOT APPLIED.
-- Read docs/icloud-calendar-feed/README.md first. One transaction.
--
-- One row per person who made a calendar subscribe link: whether it is on, and its version. NO token is stored: the
-- link's token is an HMAC of the user id and version with the Edge Function secret CALENDAR_FEED_SECRET, so raising
-- the version ("Regenerate link") makes old links stop at once, and enabled = false ("Turn off") makes the feed 404.
-- People never read or write this table: RLS on, no policies, no grants for anon or authenticated, service role only
-- (the same protection as calendar_event_links and user_integrations). It cascades with the person (account deletion;
-- data_rights_delete_account also deletes every user_id table). "Download my data" includes it (data-rights/tables.ts).
-- Demo read-only: the a0_demo_readonly_guard trigger, like every table in public.
--
-- Production facts (28 Nov 2026, read read-only by the owner's assistant): 161 tables in public, md5 of the names sorted
-- and joined with ',' = 4a7958cff0fe74fc9dabafdb82b0a135; no calendar_feeds; demo_readonly_guard() exists.
-- THE OWNER'S ASSISTANT RE-VERIFIES THESE BEFORE APPLYING; anything else: refused. Rollback: rollback.sql.
-- =====================================================================================================================
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.calendar_feeds') IS NOT NULL THEN
    RAISE EXCEPTION 'calendar_feeds already exists (applied twice?)';
  END IF;
  IF (SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p')) <> 161
     OR (SELECT md5(string_agg(relname, ',' ORDER BY relname)) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p'))
        IS DISTINCT FROM '4a7958cff0fe74fc9dabafdb82b0a135' THEN
    RAISE EXCEPTION 'the tables in public differ from production as read on 28 Nov 2026 (161 tables)';
  END IF;
  IF to_regprocedure('public.demo_readonly_guard()') IS NULL THEN
    RAISE EXCEPTION 'demo_readonly_guard() is missing';
  END IF;
END $$;

CREATE TABLE public.calendar_feeds (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  version integer NOT NULL DEFAULT 1,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  rotated_at timestamptz
);
ALTER TABLE public.calendar_feeds ADD CONSTRAINT cf_version CHECK (version BETWEEN 1 AND 999999999);
COMMENT ON TABLE public.calendar_feeds IS 'Calendar subscribe links (calendar-feed, calendar-feed-manage): on/off and version per person. No token is stored (it is an HMAC with CALENDAR_FEED_SECRET). Service role only.';

ALTER TABLE public.calendar_feeds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.calendar_feeds FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.calendar_feeds TO service_role;
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR UPDATE OR DELETE ON public.calendar_feeds FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();

DO $$
BEGIN
  IF has_table_privilege('anon', 'public.calendar_feeds', 'SELECT') OR has_table_privilege('authenticated', 'public.calendar_feeds', 'SELECT')
     OR has_table_privilege('authenticated', 'public.calendar_feeds', 'INSERT') OR NOT has_table_privilege('service_role', 'public.calendar_feeds', 'INSERT')
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'calendar_feeds')
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.calendar_feeds'::regclass) THEN
    RAISE EXCEPTION 'calendar_feeds privilege check failed';
  END IF;
END $$;

COMMIT;
