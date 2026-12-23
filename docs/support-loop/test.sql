-- docs/support-loop tests (DISPOSABLE local Postgres only): after fixture.sql and proposal.sql. One transaction, rolled back.
\set ON_ERROR_STOP 1
BEGIN;
\i docs/phase37/test-helpers.sql
INSERT INTO auth.users (id, email) VALUES
  ('5c100000-0000-4000-8000-000000000001', 'super@example.test'), ('5c100000-0000-4000-8000-000000000002', 'admin@example.test'),
  ('5c100000-0000-4000-8000-000000000003', 'person@example.test');
INSERT INTO public.profiles (id, email, display_name) VALUES
  ('5c100000-0000-4000-8000-000000000001', 'super@example.test', 'Super'), ('5c100000-0000-4000-8000-000000000002', 'admin@example.test', 'Admin'),
  ('5c100000-0000-4000-8000-000000000003', 'person@example.test', 'Pat Person')
  ON CONFLICT (id) DO UPDATE SET display_name = excluded.display_name;
INSERT INTO public.user_roles (user_id, role) VALUES
  ('5c100000-0000-4000-8000-000000000001', 'super_admin'), ('5c100000-0000-4000-8000-000000000002', 'admin');
INSERT INTO public.feedback_requests (user_id, type, category, title, description, priority, status, created_at) VALUES
  ('5c100000-0000-4000-8000-000000000003', 'feedback', 'contact', 'Invoices', E'Name: Pat\nEmail (as typed): pat@typed.example\n\nHello', 'medium', 'open', now() - interval '1 minute'),
  ('5c100000-0000-4000-8000-000000000003', 'feedback', 'contact', 'Billing', 'Name: Pat', 'medium', 'completed', now() - interval '2 minutes'),
  ('5c100000-0000-4000-8000-000000000003', 'feedback', 'Bug Report', 'Crash', 'It crashed', 'high', 'open', now() - interval '3 minutes'),
  ('5c100000-0000-4000-8000-000000000003', 'feature_request', 'Other', 'Dark mode', 'Please', 'low', 'in_progress', now() - interval '4 minutes'),
  ('5c100000-0000-4000-8000-000000000003', 'feedback', 'Performance', 'Slow', 'Slow page', 'medium', 'closed', now() - interval '5 minutes');
CREATE FUNCTION pg_temp.as_user(u text, aal text) RETURNS void LANGUAGE sql AS $f$
  SELECT set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated', 'aal', aal)::text, false) $f$;
CREATE FUNCTION pg_temp.ov(st text, src text, lim int DEFAULT 25, off int DEFAULT 0) RETURNS jsonb LANGUAGE sql AS $f$
  SELECT public.admin_support_overview(st, lim, off, src) $f$;

\echo '== shape and privileges'
DO $$ BEGIN
  PERFORM pg_temp.ok(NOT has_function_privilege('anon', 'public.admin_support_overview(text,integer,integer,text)', 'EXECUTE'), 'anon cannot call it');
  PERFORM pg_temp.ok(has_function_privilege('authenticated', 'public.admin_support_overview(text,integer,integer,text)', 'EXECUTE'), 'signed-in people can call it (checked inside)');
  PERFORM pg_temp.ok((SELECT prosecdef AND proconfig @> ARRAY['search_path=""'] FROM pg_proc WHERE oid = 'public.admin_support_overview(text,integer,integer,text)'::regprocedure), 'SECURITY DEFINER, search_path empty');
  PERFORM pg_temp.ok(md5((SELECT prosrc FROM pg_proc WHERE oid = 'public.admin_support_overview(text,integer,integer)'::regprocedure)) = '7ae48122f9b1a3e0f92959d417ddb1c3', 'the 3-argument function is unchanged');
END $$;

\echo '== who can read'
SELECT pg_temp.as_user('5c100000-0000-4000-8000-000000000003', 'aal2');
SELECT pg_temp.fails($q$SELECT pg_temp.ov('all', 'all')$q$, 'Not authorized', 'a person who is not a super admin is refused');
SELECT pg_temp.as_user('5c100000-0000-4000-8000-000000000002', 'aal2');
SELECT pg_temp.fails($q$SELECT pg_temp.ov('all', 'all')$q$, 'Not authorized', 'an admin who is not a super admin is refused, as by the 3-argument version');
SELECT pg_temp.as_user('5c100000-0000-4000-8000-000000000001', 'aal1');
SELECT pg_temp.fails($q$SELECT pg_temp.ov('all', 'all')$q$, 'MFA_REQUIRED', 'a super admin without two-step sign-in is refused');

\echo '== a super admin with two-step sign-in'
SELECT pg_temp.as_user('5c100000-0000-4000-8000-000000000001', 'aal2');
DO $$ DECLARE r jsonb; BEGIN
  r := pg_temp.ov('all', 'all');
  PERFORM pg_temp.ok((r->>'total')::int = 5 AND jsonb_array_length(r->'rows') = 5, 'all five rows');
  PERFORM pg_temp.ok((r->>'open')::int = 2 AND (r->>'in_progress')::int = 1 AND (r->>'completed')::int = 1 AND (r->>'closed')::int = 1, 'counts by the four real statuses');
  PERFORM pg_temp.ok((r->>'high')::int = 1 AND (r->>'contact_open')::int = 1, 'high priority (still open) and open contact counts');
  PERFORM pg_temp.ok(r->'rows'->0->>'title' = 'Invoices' AND r->'rows'->0->>'description' LIKE '%Email (as typed): pat@typed.example%'
    AND r->'rows'->0->>'category' = 'contact' AND r->'rows'->0->>'requester' = 'Pat Person' AND r->'rows'->0 ? 'user_id', 'newest first, with the message, category, requester and user id');
  r := pg_temp.ov('all', 'contact');
  PERFORM pg_temp.ok((r->>'total')::int = 2 AND (SELECT bool_and(x->>'category' = 'contact') FROM jsonb_array_elements(r->'rows') x), 'Contact form filter: only contact rows');
  r := pg_temp.ov('all', 'feedback');
  PERFORM pg_temp.ok((r->>'total')::int = 3 AND (SELECT bool_and(x->>'category' <> 'contact') FROM jsonb_array_elements(r->'rows') x), 'In-app feedback filter: the rest');
  r := pg_temp.ov('open', 'contact');
  PERFORM pg_temp.ok((r->>'total')::int = 1, 'status and source together');
  r := pg_temp.ov('in_progress', NULL);
  PERFORM pg_temp.ok((r->>'total')::int = 1 AND r->'rows'->0->>'title' = 'Dark mode', 'in_progress filter');
  r := pg_temp.ov(NULL, NULL, 2, 2);
  PERFORM pg_temp.ok((r->>'total')::int = 5 AND jsonb_array_length(r->'rows') = 2 AND r->'rows'->0->>'title' = 'Crash', 'paging');
  r := pg_temp.ov('all', 'all', 100000, 0);
  PERFORM pg_temp.ok(jsonb_array_length(r->'rows') = 5, 'a huge limit is capped, not refused');
END $$;
SELECT pg_temp.fails($q$SELECT pg_temp.ov('pending', 'all')$q$, 'SUPPORT_BAD_STATUS', 'a status that does not exist is refused');
SELECT pg_temp.fails($q$SELECT pg_temp.ov('all', 'email')$q$, 'SUPPORT_BAD_SOURCE', 'an unknown source is refused');
ROLLBACK;
