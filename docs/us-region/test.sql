-- Region per company tests (DISPOSABLE local Postgres only): after proposal.sql. One transaction, rolled back.
\set ON_ERROR_STOP 1
BEGIN;
\i docs/phase37/test-helpers.sql
INSERT INTO auth.users (id, email) VALUES
  ('ee100000-0000-4000-8000-000000000001', 'owner@example.test'), ('ee100000-0000-4000-8000-000000000002', 'member@example.test'),
  ('ee100000-0000-4000-8000-000000000003', 'outsider@example.test'), ('ee100000-0000-4000-8000-000000000004', 'demo@example.test');
INSERT INTO public.organizations (id, name, created_by) VALUES
  ('ee200000-0000-4000-8000-000000000001', 'Region Co', 'ee100000-0000-4000-8000-000000000001'),
  ('ee200000-0000-4000-8000-000000000002', 'Closed Co', 'ee100000-0000-4000-8000-000000000001');
INSERT INTO public.organization_members (organization_id, user_id, role, is_active) VALUES
  ('ee200000-0000-4000-8000-000000000001', 'ee100000-0000-4000-8000-000000000001', 'owner', true),
  ('ee200000-0000-4000-8000-000000000001', 'ee100000-0000-4000-8000-000000000002', 'member', true),
  ('ee200000-0000-4000-8000-000000000001', 'ee100000-0000-4000-8000-000000000004', 'admin', true),
  ('ee200000-0000-4000-8000-000000000002', 'ee100000-0000-4000-8000-000000000001', 'owner', true);
-- Closing a company normally goes through data_rights_close_company; the test only needs the closed_at mark.
ALTER TABLE public.organizations DISABLE TRIGGER USER;
UPDATE public.organizations SET closed_at = now() WHERE id = 'ee200000-0000-4000-8000-000000000002';
ALTER TABLE public.organizations ENABLE TRIGGER USER;
INSERT INTO public.demo_readonly_users (user_id, label) VALUES ('ee100000-0000-4000-8000-000000000004', 'test demo');
CREATE FUNCTION pg_temp.as_user(u text) RETURNS void LANGUAGE sql AS $f$
  SELECT set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated', 'aal', 'aal1')::text, false) $f$;

\echo '== shape'
DO $$ BEGIN
  PERFORM pg_temp.ok((SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p')) = 163, '163 tables: one added');
  PERFORM pg_temp.ok((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.organization_region'::regclass)
    AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'organization_region'), 'RLS on, no policies');
  PERFORM pg_temp.ok(NOT has_table_privilege('authenticated', 'public.organization_region', 'SELECT,INSERT,UPDATE,DELETE')
    AND NOT has_table_privilege('anon', 'public.organization_region', 'SELECT,INSERT,UPDATE,DELETE'), 'no table grants for people');
  PERFORM pg_temp.ok(EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.organization_region'::regclass AND tgname = 'a0_demo_readonly_guard'), 'the demo guard trigger');
  PERFORM pg_temp.ok(NOT has_function_privilege('anon', 'public.organization_region_get(uuid)', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.organization_region_set(uuid,text,text,numeric,boolean)', 'EXECUTE'), 'anon cannot call either function');
  PERFORM pg_temp.ok((SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.organization_region'::regclass AND contype = 'f'
    AND conname LIKE '%organization_id%') = 'FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE', 'deleted with its company');
END $$;

\echo '== no row: United Kingdom, as today'
SELECT pg_temp.as_user('ee100000-0000-4000-8000-000000000002');
SET ROLE authenticated;
SELECT pg_temp.ok((SELECT r->>'country_code' = 'GB' AND (r->>'is_set')::boolean = false AND (r->>'can_manage')::boolean = false
  FROM (SELECT public.organization_region_get('ee200000-0000-4000-8000-000000000001') r) s), 'a member sees GB, not set, cannot manage');
SELECT pg_temp.fails($q$SELECT public.organization_region_set('ee200000-0000-4000-8000-000000000001', 'US', 'TX', 2, true)$q$, 'REGION_NOT_ALLOWED', 'a plain member cannot change it');
SELECT pg_temp.fails($q$SELECT * FROM public.organization_region$q$, 'permission denied', 'nobody reads the table directly');
RESET ROLE;

\echo '== owner sets US with a state and local rate'
SELECT pg_temp.as_user('ee100000-0000-4000-8000-000000000001');
SET ROLE authenticated;
SELECT pg_temp.ok((SELECT (r->>'can_manage')::boolean FROM (SELECT public.organization_region_get('ee200000-0000-4000-8000-000000000001') r) s), 'the owner can manage');
SELECT pg_temp.ok((SELECT r->>'country_code' = 'US' AND r->>'us_state' = 'TX' AND (r->>'us_local_rate')::numeric = 2 AND (r->>'is_set')::boolean
  FROM (SELECT public.organization_region_set('ee200000-0000-4000-8000-000000000001', 'US', 'tx', 2, true) r) s), 'US, TX (upper-cased), 2% local');
SELECT pg_temp.fails($q$SELECT public.organization_region_set('ee200000-0000-4000-8000-000000000001', 'FR', NULL, 0, true)$q$, 'REGION_BAD_REQUEST', 'only GB, US or OTHER');
SELECT pg_temp.fails($q$SELECT public.organization_region_set('ee200000-0000-4000-8000-000000000001', 'US', 'TX', 15.5, true)$q$, 'REGION_BAD_REQUEST', 'local rate over 15% refused');
SELECT pg_temp.fails($q$SELECT public.organization_region_set('ee200000-0000-4000-8000-000000000001', 'US', 'TX', -1, true)$q$, 'REGION_BAD_REQUEST', 'negative local rate refused');
SELECT pg_temp.fails($q$SELECT public.organization_region_set('ee200000-0000-4000-8000-000000000001', 'US', 'TEX', 0, true)$q$, 'REGION_BAD_REQUEST', 'a state is two letters');
SELECT pg_temp.fails($q$SELECT public.organization_region_set('ee200000-0000-4000-8000-000000000002', 'US', 'TX', 0, true)$q$, 'REGION_NOT_ALLOWED', 'a closed company cannot be changed');
RESET ROLE;
SELECT pg_temp.ok((SELECT count(*) FROM public.audit_logs WHERE action = 'organization.region_set') = 1, 'one audit row');
SET ROLE authenticated;
SELECT public.organization_region_set('ee200000-0000-4000-8000-000000000001', 'US', 'TX', 2, true);
RESET ROLE;
SELECT pg_temp.ok((SELECT count(*) FROM public.audit_logs WHERE action = 'organization.region_set') = 1, 'saving the same answer writes nothing');

\echo '== switching away from US clears the state and local rate'
SET ROLE authenticated;
SELECT pg_temp.ok((SELECT r->>'country_code' = 'OTHER' AND r->>'us_state' IS NULL AND (r->>'us_local_rate')::numeric = 0
  FROM (SELECT public.organization_region_set('ee200000-0000-4000-8000-000000000001', 'OTHER', 'TX', 3, false) r) s), 'OTHER keeps no US fields');
RESET ROLE;
SELECT pg_temp.fails($q$UPDATE public.organization_region SET us_state = 'TX'$q$, 'orr_state', 'the table refuses a state outside the US');

\echo '== outsiders and the view-only demo user'
SELECT pg_temp.as_user('ee100000-0000-4000-8000-000000000003');
SET ROLE authenticated;
SELECT pg_temp.fails($q$SELECT public.organization_region_get('ee200000-0000-4000-8000-000000000001')$q$, 'REGION_NOT_MEMBER', 'a non-member cannot read it');
RESET ROLE;
SELECT pg_temp.as_user('ee100000-0000-4000-8000-000000000004');
SET ROLE authenticated;
SELECT pg_temp.ok((SELECT NOT (r->>'can_manage')::boolean FROM (SELECT public.organization_region_get('ee200000-0000-4000-8000-000000000001') r) s), 'the demo admin cannot manage');
SELECT pg_temp.fails($q$SELECT public.organization_region_set('ee200000-0000-4000-8000-000000000001', 'GB', NULL, 0, true)$q$, 'demo account', 'the demo admin is refused');
RESET ROLE;

\echo '== cascade'
SELECT set_config('request.jwt.claims', '', false);
DELETE FROM public.organization_members WHERE organization_id = 'ee200000-0000-4000-8000-000000000001';
DELETE FROM public.organizations WHERE id = 'ee200000-0000-4000-8000-000000000001';
SELECT pg_temp.ok((SELECT count(*) FROM public.organization_region) = 0, 'deleting the company removes its row');
ROLLBACK;
