-- LOCAL TEST DATABASE ONLY (docs/support-loop/run-test.sh). Never run on production.
-- The local base has a stub public.feedback_requests and no admin_support_overview. This rebuilds both exactly as
-- production had them on 23 Dec 2026 (columns, checks, RLS policies, grants, and the function body byte for byte, whose
-- md5 the proposal checks).
\set ON_ERROR_STOP 1
BEGIN;
DROP TABLE IF EXISTS public.feedback_requests CASCADE;
CREATE TABLE public.feedback_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type = ANY (ARRAY['feedback'::text, 'feature_request'::text])),
  title text NOT NULL,
  description text NOT NULL,
  category text NOT NULL,
  priority text NOT NULL DEFAULT 'medium'::text CHECK (priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text])),
  status text NOT NULL DEFAULT 'open'::text CHECK (status = ANY (ARRAY['open'::text, 'in_progress'::text, 'completed'::text, 'closed'::text])),
  admin_response text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.feedback_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can view all feedback/requests" ON public.feedback_requests FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'owner'::public.app_role));
CREATE POLICY "Admins can update feedback/requests" ON public.feedback_requests FOR UPDATE
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'owner'::public.app_role));
CREATE POLICY "Users can create their own feedback/requests" ON public.feedback_requests FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can view their own feedback/requests" ON public.feedback_requests FOR SELECT USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.admin_support_overview(_status text, _limit integer, _offset integer)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE rows jsonb; total integer;
BEGIN
  PERFORM public.require_aal2_admin(); -- phase25 mfa guard
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  WITH base AS (
    SELECT f.id, f.title, f.type, f.category, f.priority, f.status, f.created_at, f.updated_at, f.admin_response,
      (SELECT COALESCE(pr.display_name, pr.full_name, pr.email) FROM public.profiles pr WHERE pr.id = f.user_id) AS requester
    FROM public.feedback_requests f
    WHERE _status IS NULL OR _status='all' OR COALESCE(f.status,'open') = _status
  )
  SELECT COALESCE(jsonb_agg(t ORDER BY t.created_at DESC),'[]'::jsonb), (SELECT count(*) FROM base)
  INTO rows, total
  FROM (SELECT * FROM base ORDER BY created_at DESC LIMIT GREATEST(_limit,1) OFFSET GREATEST(_offset,0)) t;
  RETURN jsonb_build_object('rows', rows, 'total', total,
    'open', (SELECT count(*) FROM public.feedback_requests WHERE COALESCE(status,'open')='open'),
    'pending', (SELECT count(*) FROM public.feedback_requests WHERE status='pending'),
    'resolved', (SELECT count(*) FROM public.feedback_requests WHERE status IN ('resolved','closed')),
    'urgent', (SELECT count(*) FROM public.feedback_requests WHERE priority IN ('urgent','high')));
END; $function$;
REVOKE ALL ON FUNCTION public.admin_support_overview(text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_support_overview(text, integer, integer) TO authenticated, service_role;
DO $$ BEGIN
  IF md5((SELECT prosrc FROM pg_proc WHERE oid = 'public.admin_support_overview(text,integer,integer)'::regprocedure)) <> '7ae48122f9b1a3e0f92959d417ddb1c3'
  THEN RAISE EXCEPTION 'fixture: the copied function body differs from production'; END IF;
END $$;
COMMIT;
