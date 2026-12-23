-- docs/support-loop: Admin, Support can show the message, the typed email address, a "Contact form" filter and the real
-- status counts. NOT APPLIED. Review first; apply as one transaction in the Supabase SQL editor (README.md).
--
-- Adds ONE function, public.admin_support_overview(_status, _limit, _offset, _source). The existing 3-argument
-- admin_support_overview is NOT changed, so the page that is live today keeps working before and after this runs.
-- No table, column, constraint, policy or grant on a table changes. Rows are read as before: super admins only, after
-- the same two-step guard (require_aal2_admin). Run rollback.sql to remove it.
BEGIN;

-- 1. Guards: refuse unless production is exactly what was read on 23 Dec 2026.
DO $$
DECLARE cols text;
BEGIN
  IF to_regprocedure('public.admin_support_overview(text,integer,integer,text)') IS NOT NULL THEN
    RAISE EXCEPTION 'support-loop: admin_support_overview(text,integer,integer,text) already exists (already applied?)';
  END IF;
  IF md5((SELECT prosrc FROM pg_proc WHERE oid = to_regprocedure('public.admin_support_overview(text,integer,integer)'))) IS DISTINCT FROM '7ae48122f9b1a3e0f92959d417ddb1c3' THEN
    RAISE EXCEPTION 'support-loop: admin_support_overview(text,integer,integer) differs from what was reviewed';
  END IF;
  IF md5((SELECT prosrc FROM pg_proc WHERE oid = to_regprocedure('public.require_aal2_admin()'))) IS DISTINCT FROM '25c85041df1954badee597040374a6fd' THEN
    RAISE EXCEPTION 'support-loop: require_aal2_admin() differs from what was reviewed';
  END IF;
  IF md5((SELECT prosrc FROM pg_proc WHERE oid = to_regprocedure('public.is_super_admin(uuid)'))) IS DISTINCT FROM '246e360cf6b2ed74a7ff7c96cbbf2351' THEN
    RAISE EXCEPTION 'support-loop: is_super_admin(uuid) differs from what was reviewed';
  END IF;
  SELECT string_agg(column_name || ':' || data_type, ',' ORDER BY column_name) INTO cols
    FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'feedback_requests';
  IF cols IS DISTINCT FROM 'admin_response:text,category:text,created_at:timestamp with time zone,description:text,id:uuid,priority:text,status:text,title:text,type:text,updated_at:timestamp with time zone,user_id:uuid' THEN
    RAISE EXCEPTION 'support-loop: feedback_requests columns differ from what was reviewed';
  END IF;
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.feedback_requests'::regclass AND conname = 'feedback_requests_status_check')
     IS DISTINCT FROM 'CHECK ((status = ANY (ARRAY[''open''::text, ''in_progress''::text, ''completed''::text, ''closed''::text])))' THEN
    RAISE EXCEPTION 'support-loop: feedback_requests statuses differ from what was reviewed';
  END IF;
  IF to_regclass('public.profiles') IS NULL THEN RAISE EXCEPTION 'support-loop: public.profiles is missing'; END IF;
END $$;

-- 2. The 4-argument overview. _status: NULL or 'all', or one of the four real statuses. _source: NULL or 'all',
--    'contact' (the /contact form) or 'feedback' (everything else, the in-app feedback dialog). Anything else is refused.
CREATE FUNCTION public.admin_support_overview(_status text, _limit integer, _offset integer, _source text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE v_rows jsonb; v_total integer;
BEGIN
  PERFORM public.require_aal2_admin(); -- the same two-step guard as the 3-argument version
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
COMMENT ON FUNCTION public.admin_support_overview(text, integer, integer, text) IS
  'docs/support-loop: Admin, Support list with the message and source filter. Super admins only, two-step guard.';
REVOKE ALL ON FUNCTION public.admin_support_overview(text, integer, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_support_overview(text, integer, integer, text) TO authenticated, service_role;

-- 3. Check the result before committing.
DO $$ BEGIN
  IF has_function_privilege('anon', 'public.admin_support_overview(text,integer,integer,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'support-loop: anon can call the new function';
  END IF;
  IF md5((SELECT prosrc FROM pg_proc WHERE oid = 'public.admin_support_overview(text,integer,integer)'::regprocedure)) <> '7ae48122f9b1a3e0f92959d417ddb1c3' THEN
    RAISE EXCEPTION 'support-loop: the 3-argument function changed';
  END IF;
  IF (SELECT count(*) FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname = 'admin_support_overview') <> 2 THEN
    RAISE EXCEPTION 'support-loop: expected exactly two admin_support_overview functions';
  END IF;
END $$;
COMMIT;
