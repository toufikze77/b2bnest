-- Business details tests (DISPOSABLE local Postgres only): after proposal.sql. One transaction, rolled back.
\set ON_ERROR_STOP 1
BEGIN;
\i docs/phase37/test-helpers.sql
INSERT INTO auth.users (id, email) VALUES
  ('bd100000-0000-4000-8000-000000000001', 'owner@example.test'), ('bd100000-0000-4000-8000-000000000002', 'member@example.test'),
  ('bd100000-0000-4000-8000-000000000003', 'outsider@example.test'), ('bd100000-0000-4000-8000-000000000004', 'demo@example.test'),
  ('bd100000-0000-4000-8000-000000000005', 'admin@example.test');
INSERT INTO public.organizations (id, name, created_by) VALUES
  ('bd200000-0000-4000-8000-000000000001', 'Details Co', 'bd100000-0000-4000-8000-000000000001'),
  ('bd200000-0000-4000-8000-000000000002', 'Closed Co', 'bd100000-0000-4000-8000-000000000001'),
  ('bd200000-0000-4000-8000-000000000003', 'Other Co', 'bd100000-0000-4000-8000-000000000003');
INSERT INTO public.organization_members (organization_id, user_id, role, is_active) VALUES
  ('bd200000-0000-4000-8000-000000000001', 'bd100000-0000-4000-8000-000000000001', 'owner', true),
  ('bd200000-0000-4000-8000-000000000001', 'bd100000-0000-4000-8000-000000000002', 'member', true),
  ('bd200000-0000-4000-8000-000000000001', 'bd100000-0000-4000-8000-000000000004', 'admin', true),
  ('bd200000-0000-4000-8000-000000000001', 'bd100000-0000-4000-8000-000000000005', 'admin', true),
  ('bd200000-0000-4000-8000-000000000002', 'bd100000-0000-4000-8000-000000000001', 'owner', true),
  ('bd200000-0000-4000-8000-000000000003', 'bd100000-0000-4000-8000-000000000003', 'owner', true);
ALTER TABLE public.organizations DISABLE TRIGGER USER;
UPDATE public.organizations SET closed_at = now() WHERE id = 'bd200000-0000-4000-8000-000000000002';
ALTER TABLE public.organizations ENABLE TRIGGER USER;
INSERT INTO public.demo_readonly_users (user_id, label) VALUES ('bd100000-0000-4000-8000-000000000004', 'test demo');
CREATE FUNCTION pg_temp.as_user(u text) RETURNS void LANGUAGE sql AS $f$
  SELECT set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated', 'aal', 'aal1')::text, false) $f$;

\echo '== shape'
DO $$ BEGIN
  PERFORM pg_temp.ok((SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p')) = 169, '169 tables: one added');
  PERFORM pg_temp.ok((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.organization_business_details'::regclass)
    AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'organization_business_details'), 'RLS on, no policies');
  PERFORM pg_temp.ok(NOT has_table_privilege('authenticated', 'public.organization_business_details', 'SELECT,INSERT,UPDATE,DELETE')
    AND NOT has_table_privilege('anon', 'public.organization_business_details', 'SELECT,INSERT,UPDATE,DELETE'), 'no table grants for people');
  PERFORM pg_temp.ok(EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.organization_business_details'::regclass AND tgname = 'a0_demo_readonly_guard'), 'the demo guard trigger');
  PERFORM pg_temp.ok(NOT has_function_privilege('anon', 'public.organization_business_details_get(uuid)', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.organization_business_details_set(uuid,text,text)', 'EXECUTE'), 'anon cannot call either function');
  PERFORM pg_temp.ok(has_function_privilege('authenticated', 'public.organization_business_details_get(uuid)', 'EXECUTE')
    AND has_function_privilege('authenticated', 'public.organization_business_details_set(uuid,text,text)', 'EXECUTE'), 'authenticated can call both');
  PERFORM pg_temp.ok((SELECT bool_and(prosecdef AND proconfig @> ARRAY['search_path=""']) FROM pg_proc WHERE proname LIKE 'organization_business_details_%'), 'SECURITY DEFINER, search_path empty');
  PERFORM pg_temp.ok((SELECT bool_and(prosrc LIKE '%PERFORM public.require_aal2_if_enrolled();%') FROM pg_proc WHERE proname LIKE 'organization_business_details_%'), 'the two-step guard line in both');
  PERFORM pg_temp.ok((SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.organization_business_details'::regclass AND contype = 'f'
    AND conname LIKE '%organization_id%') = 'FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE', 'deleted with its company');
END $$;

\echo '== nothing saved yet'
SELECT pg_temp.as_user('bd100000-0000-4000-8000-000000000002');
SET ROLE authenticated;
SELECT pg_temp.ok((SELECT r->>'business_name' IS NULL AND r->>'business_address' IS NULL AND (r->>'is_set')::boolean = false AND (r->>'can_manage')::boolean = false
  FROM (SELECT public.organization_business_details_get('bd200000-0000-4000-8000-000000000001') r) s), 'a member sees nothing saved and cannot manage');
SELECT pg_temp.fails($q$SELECT public.organization_business_details_set('bd200000-0000-4000-8000-000000000001', 'X', 'Y')$q$, 'BUSINESS_DETAILS_NOT_ALLOWED', 'a plain member cannot save');
SELECT pg_temp.fails($q$SELECT * FROM public.organization_business_details$q$, 'permission denied', 'nobody reads the table directly');
SELECT pg_temp.fails($q$INSERT INTO public.organization_business_details (organization_id, business_name) VALUES ('bd200000-0000-4000-8000-000000000001', 'X')$q$, 'permission denied', 'nobody writes the table directly');
RESET ROLE;

\echo '== owner saves'
SELECT pg_temp.as_user('bd100000-0000-4000-8000-000000000001');
SET ROLE authenticated;
SELECT pg_temp.ok((SELECT (r->>'can_manage')::boolean FROM (SELECT public.organization_business_details_get('bd200000-0000-4000-8000-000000000001') r) s), 'the owner can manage');
SELECT pg_temp.ok((SELECT r->>'business_name' = 'Details Co Ltd' AND r->>'business_address' = E'1 High Street\nLondon\nSW1A 1AA' AND (r->>'is_set')::boolean
  FROM (SELECT public.organization_business_details_set('bd200000-0000-4000-8000-000000000001', '  Details Co Ltd ', E'\n1 High Street\r\nLondon\r\nSW1A 1AA\n\n') r) s), 'trimmed, Windows line endings made plain');
SELECT pg_temp.fails($q$SELECT public.organization_business_details_set('bd200000-0000-4000-8000-000000000001', repeat('a', 121), 'x')$q$, 'BUSINESS_DETAILS_BAD_REQUEST', 'name over 120 characters refused');
SELECT pg_temp.fails($q$SELECT public.organization_business_details_set('bd200000-0000-4000-8000-000000000001', 'x', repeat('a', 501))$q$, 'BUSINESS_DETAILS_BAD_REQUEST', 'address over 500 characters refused');
SELECT pg_temp.fails($q$SELECT public.organization_business_details_set('bd200000-0000-4000-8000-000000000001', E'two\nlines', 'x')$q$, 'BUSINESS_DETAILS_BAD_REQUEST', 'a name is one line');
SELECT pg_temp.ok((SELECT (r->>'is_set')::boolean FROM (SELECT public.organization_business_details_set('bd200000-0000-4000-8000-000000000001', repeat('a', 120), repeat('b', 500)) r) s), 'exactly 120 and 500 are fine');
SELECT pg_temp.fails($q$SELECT public.organization_business_details_set('bd200000-0000-4000-8000-000000000002', 'X', 'Y')$q$, 'BUSINESS_DETAILS_NOT_ALLOWED', 'a closed company cannot be changed');
SELECT pg_temp.fails($q$SELECT public.organization_business_details_set('bd200000-0000-4000-8000-000000000003', 'X', 'Y')$q$, 'BUSINESS_DETAILS_NOT_ALLOWED', 'another company cannot be changed');
SELECT pg_temp.fails($q$SELECT public.organization_business_details_get('bd200000-0000-4000-8000-000000000003')$q$, 'BUSINESS_DETAILS_NOT_MEMBER', 'another company cannot be read');
SELECT pg_temp.ok((SELECT r->>'business_name' = 'Details Co Ltd' AND r->>'business_address' IS NULL
  FROM (SELECT public.organization_business_details_set('bd200000-0000-4000-8000-000000000001', 'Details Co Ltd', '   ') r) s), 'a blank address clears it');
SELECT pg_temp.ok((SELECT (r->>'is_set')::boolean FROM (SELECT public.organization_business_details_set('bd200000-0000-4000-8000-000000000001', 'Details Co Ltd', NULL) r) s), 'saving the same again works');
RESET ROLE;
SELECT pg_temp.ok((SELECT count(*) FROM public.audit_logs WHERE action = 'organization.business_details_set') = 3, 'an audit row per real change only (3)');
SELECT pg_temp.ok(NOT EXISTS (SELECT 1 FROM public.audit_logs WHERE action = 'organization.business_details_set' AND details::text LIKE '%Details Co%'), 'the audit row holds lengths, not the text');

\echo '== admin, member and demo'
SELECT pg_temp.as_user('bd100000-0000-4000-8000-000000000005');
SET ROLE authenticated;
SELECT pg_temp.ok((SELECT r->>'business_name' = 'Admin Name' FROM (SELECT public.organization_business_details_set('bd200000-0000-4000-8000-000000000001', 'Admin Name', 'Addr') r) s), 'an admin can save');
RESET ROLE;
SELECT pg_temp.as_user('bd100000-0000-4000-8000-000000000002');
SET ROLE authenticated;
SELECT pg_temp.ok((SELECT r->>'business_name' = 'Admin Name' AND r->>'business_address' = 'Addr' FROM (SELECT public.organization_business_details_get('bd200000-0000-4000-8000-000000000001') r) s), 'a member reads the saved values');
RESET ROLE;
SELECT pg_temp.as_user('bd100000-0000-4000-8000-000000000004');
SET ROLE authenticated;
SELECT pg_temp.ok((SELECT (r->>'can_manage')::boolean = false FROM (SELECT public.organization_business_details_get('bd200000-0000-4000-8000-000000000001') r) s), 'the demo admin cannot manage');
SELECT pg_temp.fails($q$SELECT public.organization_business_details_set('bd200000-0000-4000-8000-000000000001', 'Demo', 'Y')$q$, 'demo account', 'the demo account cannot save, even as admin');
RESET ROLE;

\echo '== deleted with its company'
SELECT set_config('request.jwt.claims', '', false); -- not signed in as the demo user any more
ALTER TABLE public.organizations DISABLE TRIGGER USER;
DELETE FROM public.organizations WHERE id = 'bd200000-0000-4000-8000-000000000001';
ALTER TABLE public.organizations ENABLE TRIGGER USER;
SELECT pg_temp.ok(NOT EXISTS (SELECT 1 FROM public.organization_business_details WHERE organization_id = 'bd200000-0000-4000-8000-000000000001'), 'the row goes with the company');
ROLLBACK;
