-- =====================================================================================================================
-- Region per company rollback (docs/us-region/proposal.sql): drops organization_region_set, organization_region_get
-- and the organization_region table. Every company is then treated as United Kingdom again (the app's default when the
-- functions are missing). Saved choices are lost. Audit rows written by organization_region_set stay in audit_logs.
-- Publish the previous front end first if you want the Country card gone too (it says "needs a database update").
-- =====================================================================================================================
BEGIN;
DO $$
BEGIN
  IF to_regclass('public.organization_region') IS NULL THEN RAISE EXCEPTION 'organization_region does not exist (not applied?)'; END IF;
END $$;
DROP FUNCTION public.organization_region_set(uuid, text, text, numeric, boolean);
DROP FUNCTION public.organization_region_get(uuid);
DROP TABLE public.organization_region;
COMMIT;
