-- docs/support-loop rollback: removes the 4-argument admin_support_overview added by proposal.sql. Nothing else.
-- The 3-argument function and every table are untouched by the proposal, so they are untouched here. No data is lost.
-- After this, Admin, Support falls back to the 3-argument function by itself (no message text, no source filter).
BEGIN;
DO $$ BEGIN
  IF to_regprocedure('public.admin_support_overview(text,integer,integer,text)') IS NULL THEN
    RAISE EXCEPTION 'support-loop rollback: admin_support_overview(text,integer,integer,text) does not exist (not applied?)';
  END IF;
END $$;
DROP FUNCTION public.admin_support_overview(text, integer, integer, text);
DO $$ BEGIN
  IF md5((SELECT prosrc FROM pg_proc WHERE oid = to_regprocedure('public.admin_support_overview(text,integer,integer)'))) IS DISTINCT FROM '7ae48122f9b1a3e0f92959d417ddb1c3' THEN
    RAISE EXCEPTION 'support-loop rollback: the 3-argument function is not the reviewed one';
  END IF;
END $$;
COMMIT;
