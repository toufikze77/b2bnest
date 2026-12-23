-- VAT number tests (DISPOSABLE local Postgres only): after proposal.sql. One transaction, rolled back.
\set ON_ERROR_STOP 1
BEGIN;
\i docs/phase37/test-helpers.sql
INSERT INTO auth.users (id, email) VALUES
  ('7a100000-0000-4000-8000-000000000001', 'owner@example.test'), ('7a100000-0000-4000-8000-000000000002', 'member@example.test'),
  ('7a100000-0000-4000-8000-000000000003', 'outsider@example.test'), ('7a100000-0000-4000-8000-000000000004', 'demo@example.test');
INSERT INTO public.organizations (id, name, created_by) VALUES
  ('7a200000-0000-4000-8000-000000000001', 'VAT Co', '7a100000-0000-4000-8000-000000000001'),
  ('7a200000-0000-4000-8000-000000000003', 'Other Co', '7a100000-0000-4000-8000-000000000003');
INSERT INTO public.organization_members (organization_id, user_id, role, is_active) VALUES
  ('7a200000-0000-4000-8000-000000000001', '7a100000-0000-4000-8000-000000000001', 'owner', true),
  ('7a200000-0000-4000-8000-000000000001', '7a100000-0000-4000-8000-000000000002', 'member', true),
  ('7a200000-0000-4000-8000-000000000001', '7a100000-0000-4000-8000-000000000004', 'admin', true),
  ('7a200000-0000-4000-8000-000000000003', '7a100000-0000-4000-8000-000000000003', 'owner', true);
INSERT INTO public.demo_readonly_users (user_id, label) VALUES ('7a100000-0000-4000-8000-000000000004', 'test demo');
CREATE FUNCTION pg_temp.as_user(u text) RETURNS void LANGUAGE sql AS $f$
  SELECT set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated', 'aal', 'aal1')::text, false) $f$;
CREATE FUNCTION pg_temp.vat(r jsonb) RETURNS text LANGUAGE sql AS $f$ SELECT r->>'vat_number' $f$;
GRANT EXECUTE ON FUNCTION pg_temp.as_user(text), pg_temp.vat(jsonb) TO PUBLIC;

\echo '== shape'
DO $$ BEGIN
  PERFORM pg_temp.ok((SELECT count(*) FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'organization_business_details_%') = 3, 'three functions: get, set (3 args), set (4 args)');
  PERFORM pg_temp.ok(NOT has_function_privilege('anon', 'public.organization_business_details_set(uuid,text,text,text)', 'EXECUTE')
    AND has_function_privilege('authenticated', 'public.organization_business_details_set(uuid,text,text,text)', 'EXECUTE'), 'the new set: authenticated only, not anon');
  PERFORM pg_temp.ok((SELECT bool_and(prosecdef AND proconfig @> ARRAY['search_path=""'] AND prosrc LIKE '%PERFORM public.require_aal2_if_enrolled();%')
    FROM pg_proc WHERE proname LIKE 'organization_business_details_%'), 'all three: SECURITY DEFINER, empty search_path, two-step guard');
  PERFORM pg_temp.ok((SELECT count(*) FROM pg_constraint WHERE conname IN ('obd_vat_number', 'invoices_company_vat_number', 'quotes_company_vat_number')) = 3, 'a format check on all three columns');
  PERFORM pg_temp.ok(NOT has_table_privilege('authenticated', 'public.organization_business_details', 'SELECT'), 'the table is still closed to people');
END $$;

\echo '== nothing saved yet'
SELECT pg_temp.as_user('7a100000-0000-4000-8000-000000000001');
SET ROLE authenticated;
SELECT pg_temp.ok((SELECT r ? 'vat_number' AND pg_temp.vat(r) IS NULL FROM (SELECT public.organization_business_details_get('7a200000-0000-4000-8000-000000000001') r) s), 'get answers vat_number (null)');

\echo '== owner saves a number'
SELECT pg_temp.ok((SELECT pg_temp.vat(public.organization_business_details_set('7a200000-0000-4000-8000-000000000001', 'VAT Co Ltd', '1 High St', ' gb 123 4567 89 '))) = 'GB123456789', 'spaces removed, upper case');
SELECT pg_temp.ok((SELECT pg_temp.vat(public.organization_business_details_set('7a200000-0000-4000-8000-000000000001', 'VAT Co Ltd', '1 High St', '987654321'))) = 'GB987654321', '9 digits get GB in front');
SELECT pg_temp.ok((SELECT pg_temp.vat(public.organization_business_details_set('7a200000-0000-4000-8000-000000000001', 'VAT Co Ltd', '1 High St', 'GB123456789001'))) = 'GB123456789001', 'GB + 12 digits (branch) accepted');
SELECT pg_temp.fails($q$SELECT public.organization_business_details_set('7a200000-0000-4000-8000-000000000001', 'VAT Co Ltd', '1 High St', 'GB12345')$q$, 'BUSINESS_DETAILS_BAD_VAT_NUMBER', 'too short refused');
SELECT pg_temp.fails($q$SELECT public.organization_business_details_set('7a200000-0000-4000-8000-000000000001', 'VAT Co Ltd', '1 High St', 'XI123456789')$q$, 'BUSINESS_DETAILS_BAD_VAT_NUMBER', 'another prefix refused');
SELECT pg_temp.fails($q$SELECT public.organization_business_details_set('7a200000-0000-4000-8000-000000000001', 'VAT Co Ltd', '1 High St', 'GB1234567890')$q$, 'BUSINESS_DETAILS_BAD_VAT_NUMBER', '10 digits refused');
SELECT pg_temp.ok((SELECT pg_temp.vat(public.organization_business_details_set('7a200000-0000-4000-8000-000000000001', 'VAT Co Ltd', '1 High St', 'GB123456789'))) = 'GB123456789', 'saved again');
SELECT pg_temp.ok((SELECT pg_temp.vat(public.organization_business_details_set('7a200000-0000-4000-8000-000000000001', 'VAT Co Ltd', '1 High St', 'GB123456789'))) = 'GB123456789', 'the same again: no change');
SELECT pg_temp.ok((SELECT r->>'business_name' = 'New Name' AND pg_temp.vat(r) = 'GB123456789'
  FROM (SELECT public.organization_business_details_set('7a200000-0000-4000-8000-000000000001', 'New Name', '1 High St') r) s), 'the 3-argument set keeps the saved number');
SELECT pg_temp.ok((SELECT pg_temp.vat(public.organization_business_details_set('7a200000-0000-4000-8000-000000000001', 'New Name', '1 High St', '  '))) IS NULL, 'a blank number clears it');
SELECT pg_temp.ok((SELECT pg_temp.vat(public.organization_business_details_set('7a200000-0000-4000-8000-000000000001', 'New Name', '1 High St', 'GB123456789'))) = 'GB123456789', 'set back');
SELECT pg_temp.fails($q$SELECT public.organization_business_details_set('7a200000-0000-4000-8000-000000000003', 'X', 'Y', 'GB123456789')$q$, 'BUSINESS_DETAILS_NOT_ALLOWED', 'another company cannot be changed');
RESET ROLE;
SELECT pg_temp.ok((SELECT count(*) FROM public.audit_logs WHERE action = 'organization.business_details_set') = 7, 'an audit row per real change only (7)');
SELECT pg_temp.ok(NOT EXISTS (SELECT 1 FROM public.audit_logs WHERE (details::text LIKE '%123456789%' OR details::text LIKE '%987654321%')), 'the audit rows never hold the number');
SELECT pg_temp.ok((SELECT count(*) FROM public.audit_logs WHERE action = 'organization.business_details_set' AND details ? 'vat_number_set') = 6, 'the new set records whether a number is saved');

\echo '== member and demo'
SELECT pg_temp.as_user('7a100000-0000-4000-8000-000000000002');
SET ROLE authenticated;
SELECT pg_temp.ok((SELECT pg_temp.vat(public.organization_business_details_get('7a200000-0000-4000-8000-000000000001'))) = 'GB123456789', 'a member reads the number');
SELECT pg_temp.fails($q$SELECT public.organization_business_details_set('7a200000-0000-4000-8000-000000000001', 'X', 'Y', 'GB123456789')$q$, 'BUSINESS_DETAILS_NOT_ALLOWED', 'a member cannot save');
RESET ROLE;
SELECT pg_temp.as_user('7a100000-0000-4000-8000-000000000004');
SET ROLE authenticated;
SELECT pg_temp.fails($q$SELECT public.organization_business_details_set('7a200000-0000-4000-8000-000000000001', 'X', 'Y', 'GB123456789')$q$, 'demo account', 'the demo account cannot save, even as admin');
RESET ROLE;
SELECT pg_temp.as_user('7a100000-0000-4000-8000-000000000003');
SET ROLE authenticated;
SELECT pg_temp.fails($q$SELECT public.organization_business_details_get('7a200000-0000-4000-8000-000000000001')$q$, 'BUSINESS_DETAILS_NOT_MEMBER', 'an outsider cannot read it');
RESET ROLE;

\echo '== documents keep their own copy, format checked'
SELECT set_config('request.jwt.claims', '', false);
SELECT pg_temp.fails($q$INSERT INTO public.invoices (user_id, invoice_number, client_name, company_vat_number) VALUES ('7a100000-0000-4000-8000-000000000001', 'T-1', 'C', 'gb123456789')$q$, 'invoices_company_vat_number', 'an invoice refuses lower case');
SELECT pg_temp.fails($q$INSERT INTO public.quotes (user_id, company_vat_number) VALUES ('7a100000-0000-4000-8000-000000000001', '123456789')$q$, 'quotes_company_vat_number', 'a quote refuses digits without GB');
SELECT pg_temp.ok((SELECT count(*) FROM public.invoices WHERE company_vat_number IS NOT NULL) = 0, 'existing invoices have no number (unchanged)');
ROLLBACK;
