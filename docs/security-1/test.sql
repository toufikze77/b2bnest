-- docs/security-1 tests (DISPOSABLE local Postgres only): after both proposals. One transaction, rolled back.
\set ON_ERROR_STOP 1
BEGIN;
\i docs/phase37/test-helpers.sql
INSERT INTO auth.users (id, email) VALUES ('5e100000-0000-4000-8000-000000000001', 'buyer@example.test'),
  ('5e100000-0000-4000-8000-000000000002', 'other@example.test');
INSERT INTO public.documents (id, user_id) VALUES ('5e200000-0000-4000-8000-000000000001', '5e100000-0000-4000-8000-000000000002'),
  ('5e200000-0000-4000-8000-000000000002', '5e100000-0000-4000-8000-000000000002');
CREATE FUNCTION pg_temp.as_user(u text) RETURNS void LANGUAGE sql AS $f$
  SELECT set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated', 'aal', 'aal1')::text, false) $f$;

\echo '== user_documents: people cannot write purchases'
DO $$ BEGIN
  PERFORM pg_temp.ok((SELECT string_agg(policyname, ',' ORDER BY policyname) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_documents')
    = 'Users can view their own purchases,require_aal2_if_enrolled', 'only the read policy and the two-step rule are left');
  PERFORM pg_temp.ok(NOT has_table_privilege('authenticated', 'public.user_documents', 'INSERT') AND NOT has_table_privilege('authenticated', 'public.user_documents', 'UPDATE'),
    'authenticated has no INSERT or UPDATE');
  PERFORM pg_temp.ok(has_table_privilege('authenticated', 'public.user_documents', 'SELECT'), 'authenticated can still read');
END $$;
-- The webhook's write (service role, no row security) still works, once per buyer and document.
SET ROLE service_role;
INSERT INTO public.user_documents (user_id, document_id) VALUES ('5e100000-0000-4000-8000-000000000001', '5e200000-0000-4000-8000-000000000001');
INSERT INTO public.user_documents (user_id, document_id) VALUES ('5e100000-0000-4000-8000-000000000001', '5e200000-0000-4000-8000-000000000001') ON CONFLICT (user_id, document_id) DO NOTHING;
RESET ROLE;
DO $$ BEGIN
  PERFORM pg_temp.ok((SELECT count(*) FROM public.user_documents) = 1, 'the service role records a purchase once');
END $$;
SELECT pg_temp.as_user('5e100000-0000-4000-8000-000000000001');
SET ROLE authenticated;
DO $$ BEGIN
  PERFORM pg_temp.fails($q$INSERT INTO public.user_documents (user_id, document_id) VALUES ('5e100000-0000-4000-8000-000000000001', '5e200000-0000-4000-8000-000000000002')$q$,
    'permission denied', 'a signed-in person cannot insert a purchase for themself');
  PERFORM pg_temp.fails($q$UPDATE public.user_documents SET document_id = '5e200000-0000-4000-8000-000000000002'$q$,
    'permission denied', 'a signed-in person cannot point their purchase at another document');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.user_documents) = 1, 'the buyer still sees their own purchase');
END $$;
RESET ROLE;
SELECT pg_temp.as_user('5e100000-0000-4000-8000-000000000002');
SET ROLE authenticated;
DO $$ BEGIN
  PERFORM pg_temp.ok((SELECT count(*) FROM public.user_documents) = 0, 'another person sees none of it');
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims', '', false);
SET ROLE anon;
DO $$ BEGIN
  PERFORM pg_temp.fails($q$INSERT INTO public.user_documents (user_id, document_id) VALUES ('5e100000-0000-4000-8000-000000000001', '5e200000-0000-4000-8000-000000000002')$q$,
    'permission denied', 'anon cannot insert');
END $$;
RESET ROLE;

\echo '== news_articles: gone'
DO $$ BEGIN
  PERFORM pg_temp.ok(to_regclass('public.news_articles') IS NULL, 'the table is dropped');
  PERFORM pg_temp.ok(NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'news_articles'), 'its policies are gone');
  PERFORM pg_temp.ok(NOT EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid WHERE c.relname = 'news_articles'), 'its triggers are gone');
END $$;
ROLLBACK;
