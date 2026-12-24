-- LOCAL TEST DATABASE ONLY (docs/admin-tickets/run-test.sh). Never run on production.
-- After docs/support-loop/fixture.sql and docs/support-loop/proposal.sql, this makes feedback_requests match production
-- as read on 24 Dec 2026: the 4-argument admin_support_overview body byte for byte (production's copy has no inline
-- comment, md5 e7d77a9f94768d169270ce6bb08d7a48), the two triggers, the restrictive two-step policy and the table grants.
\set ON_ERROR_STOP 1
BEGIN;
CREATE OR REPLACE FUNCTION public.admin_support_overview(_status text, _limit integer, _offset integer, _source text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE v_rows jsonb; v_total integer;
BEGIN
  PERFORM public.require_aal2_admin();
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF _status IS NOT NULL AND _status NOT IN ('all', 'open', 'in_progress', 'completed', 'closed') THEN
    RAISE EXCEPTION 'SUPPORT_BAD_STATUS' USING errcode = '22023';
  END IF;
  IF _source IS NOT NULL AND _source NOT IN ('all', 'contact', 'feedback') THEN
    RAISE EXCEPTION 'SUPPORT_BAD_SOURCE' USING errcode = '22023';
  END IF;
  WITH base AS (
    SELECT f.id, f.user_id, f.title, f.description, f.type, f.category, f.priority, f.status, f.created_at, f.updated_at, f.admin_response,
      (SELECT COALESCE(pr.display_name, pr.full_name, pr.email) FROM public.profiles pr WHERE pr.id = f.user_id) AS requester
    FROM public.feedback_requests f
    WHERE (_status IS NULL OR _status = 'all' OR f.status = _status)
      AND (_source IS NULL OR _source = 'all' OR (_source = 'contact') = (f.category = 'contact'))
  )
  SELECT COALESCE(jsonb_agg(t ORDER BY t.created_at DESC), '[]'::jsonb), (SELECT count(*) FROM base)
  INTO v_rows, v_total
  FROM (SELECT * FROM base ORDER BY created_at DESC LIMIT LEAST(GREATEST(COALESCE(_limit, 25), 1), 200) OFFSET GREATEST(COALESCE(_offset, 0), 0)) t;
  RETURN jsonb_build_object('rows', v_rows, 'total', v_total,
    'open', (SELECT count(*) FROM public.feedback_requests WHERE status = 'open'),
    'in_progress', (SELECT count(*) FROM public.feedback_requests WHERE status = 'in_progress'),
    'completed', (SELECT count(*) FROM public.feedback_requests WHERE status = 'completed'),
    'closed', (SELECT count(*) FROM public.feedback_requests WHERE status = 'closed'),
    'high', (SELECT count(*) FROM public.feedback_requests WHERE priority = 'high' AND status IN ('open', 'in_progress')),
    'contact_open', (SELECT count(*) FROM public.feedback_requests WHERE category = 'contact' AND status = 'open'));
END;
$fn$;
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR DELETE OR UPDATE ON public.feedback_requests
  FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
CREATE TRIGGER update_feedback_requests_updated_at BEFORE UPDATE ON public.feedback_requests
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE POLICY require_aal2_if_enrolled ON public.feedback_requests AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.mfa_ok())) WITH CHECK ((SELECT public.mfa_ok()));
REVOKE ALL ON public.feedback_requests FROM anon;
GRANT SELECT ON public.feedback_requests TO anon;
GRANT ALL ON public.feedback_requests TO authenticated, service_role;
DO $$ BEGIN
  IF md5((SELECT prosrc FROM pg_proc WHERE oid = 'public.admin_support_overview(text,integer,integer,text)'::regprocedure)) <> 'e7d77a9f94768d169270ce6bb08d7a48'
  THEN RAISE EXCEPTION 'fixture: the 4-argument body differs from production'; END IF;
END $$;
COMMIT;

-- Seed (local only): four people and four rows written in a different order from their created_at, so the test can
-- prove the backfill numbers them oldest first.
BEGIN;
INSERT INTO auth.users (id, email) VALUES
  ('a7100000-0000-4000-8000-000000000001', 'super@example.test'), ('a7100000-0000-4000-8000-000000000002', 'admin@example.test'),
  ('a7100000-0000-4000-8000-000000000003', 'person@example.test'), ('a7100000-0000-4000-8000-000000000004', 'super2@example.test')
  ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, email, display_name) VALUES
  ('a7100000-0000-4000-8000-000000000001', 'super@example.test', 'Sam Super'), ('a7100000-0000-4000-8000-000000000002', 'admin@example.test', 'Ada Admin'),
  ('a7100000-0000-4000-8000-000000000003', 'person@example.test', 'Pat Person'), ('a7100000-0000-4000-8000-000000000004', 'super2@example.test', 'Sue Second')
  ON CONFLICT (id) DO UPDATE SET display_name = excluded.display_name, email = excluded.email;
INSERT INTO public.user_roles (user_id, role) VALUES
  ('a7100000-0000-4000-8000-000000000001', 'super_admin'), ('a7100000-0000-4000-8000-000000000002', 'admin'),
  ('a7100000-0000-4000-8000-000000000004', 'super_admin') ON CONFLICT DO NOTHING;
INSERT INTO public.feedback_requests (id, user_id, type, category, title, description, priority, status, admin_response, created_at, updated_at) VALUES
  ('a7200000-0000-4000-8000-000000000003', 'a7100000-0000-4000-8000-000000000003', 'feedback', 'contact', 'Invoices', E'Name: Pat\nEmail (as typed): pat@typed.example\n\nHello', 'medium', 'in_progress', NULL, '2026-12-24 12:56:33+00', '2026-12-24 13:00:00+00'),
  ('a7200000-0000-4000-8000-000000000001', 'a7100000-0000-4000-8000-000000000003', 'feedback', 'Integration', 'Calendar 100% broken', 'It fails', 'high', 'closed', 'Fixed', '2025-07-22 19:13:19+00', '2025-07-23 09:00:00+00'),
  ('a7200000-0000-4000-8000-000000000004', 'a7100000-0000-4000-8000-000000000003', 'feature_request', 'Other', 'Export a_b format', 'Please', 'low', 'open', NULL, '2026-12-24 12:56:33+00', '2026-12-24 12:56:33+00'),
  ('a7200000-0000-4000-8000-000000000002', 'a7100000-0000-4000-8000-000000000003', 'feedback', 'Bug Report', 'Crash', 'It crashed', 'high', 'open', 'Looking', '2025-07-22 19:13:50+00', '2025-07-24 10:00:00+00');
COMMIT;
