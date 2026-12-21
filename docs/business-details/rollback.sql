-- =====================================================================================================================
-- Business details rollback (docs/business-details/proposal.sql): drops organization_business_details_set,
-- organization_business_details_get and the organization_business_details table. Saved details are lost; quotes and
-- invoices keep their own copy (company_name / company_address), so no document changes. New documents then start
-- with the company's name and no address, which is how the app behaves before the SQL. Audit rows stay in audit_logs.
-- =====================================================================================================================
BEGIN;
DO $$
BEGIN
  IF to_regclass('public.organization_business_details') IS NULL THEN RAISE EXCEPTION 'organization_business_details does not exist (not applied?)'; END IF;
END $$;
DROP FUNCTION public.organization_business_details_set(uuid, text, text);
DROP FUNCTION public.organization_business_details_get(uuid);
DROP TABLE public.organization_business_details;
COMMIT;
