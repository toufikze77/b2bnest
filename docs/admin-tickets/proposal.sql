-- docs/admin-tickets: platform ticketing for the B2BNEST team in Admin, Support. NOT APPLIED. Review first; run it as
-- one transaction in the Supabase SQL editor (README.md). Run rollback.sql to undo it.
--
-- Platform tickets are rows of public.feedback_requests (contact form and in-app feedback). This is NOT the customer
-- support desk (support_tickets, references like T-00013): nothing of it is read or changed here.
--
-- Adds:
--   * feedback_requests.ticket_number (BN-000001, ...), set by a trigger from public.platform_ticket_seq on every insert,
--     whatever the path; it can never be changed. The existing rows are numbered in created_at order.
--   * feedback_requests.assignee_id, first_response_at, resolved_at, closed_at, kept by the server: a person cannot set
--     them on insert, and only the service role or the functions below can change them.
--   * public.platform_ticket_events: replies, internal notes and changes. Staff only: RLS on, no policies, no grants to
--     anon or authenticated; read and written only through the functions below (and the service role).
--   * Functions (super admins only, the two-step guard, anon cannot call them): admin_support_overview with 7 arguments,
--     admin_support_ticket, admin_support_ticket_update, admin_support_ticket_note, admin_support_staff.
-- Not changed: the 3- and 4-argument admin_support_overview, every policy and every table grant on feedback_requests.
BEGIN;

-- 1. Guards: refuse unless production is exactly what was read on 24 Dec 2026, and refuse a second run.
DO $$
DECLARE cols text;
BEGIN
  IF to_regclass('public.platform_ticket_events') IS NOT NULL THEN RAISE EXCEPTION 'admin-tickets: platform_ticket_events already exists (already applied?)'; END IF;
  IF to_regclass('public.platform_ticket_seq') IS NOT NULL THEN RAISE EXCEPTION 'admin-tickets: platform_ticket_seq already exists (already applied?)'; END IF;
  IF to_regprocedure('public.admin_support_overview(text,integer,integer,text,text,text,text)') IS NOT NULL
     OR to_regprocedure('public.admin_support_ticket(uuid)') IS NOT NULL
     OR to_regprocedure('public.admin_support_ticket_update(uuid,text,text,uuid,boolean)') IS NOT NULL
     OR to_regprocedure('public.admin_support_ticket_note(uuid,text)') IS NOT NULL
     OR to_regprocedure('public.admin_support_staff()') IS NOT NULL
     OR to_regprocedure('public.platform_ticket_before_insert()') IS NOT NULL
     OR to_regprocedure('public.platform_ticket_before_update()') IS NOT NULL
     OR to_regprocedure('public.platform_ticket_event_after_insert()') IS NOT NULL THEN
    RAISE EXCEPTION 'admin-tickets: a function this adds already exists (already applied?)';
  END IF;
  IF md5((SELECT prosrc FROM pg_proc WHERE oid = to_regprocedure('public.admin_support_overview(text,integer,integer,text)'))) IS DISTINCT FROM 'e7d77a9f94768d169270ce6bb08d7a48' THEN
    RAISE EXCEPTION 'admin-tickets: admin_support_overview(text,integer,integer,text) differs from what was reviewed';
  END IF;
  IF md5((SELECT prosrc FROM pg_proc WHERE oid = to_regprocedure('public.admin_support_overview(text,integer,integer)'))) IS DISTINCT FROM '7ae48122f9b1a3e0f92959d417ddb1c3' THEN
    RAISE EXCEPTION 'admin-tickets: admin_support_overview(text,integer,integer) differs from what was reviewed';
  END IF;
  IF md5((SELECT prosrc FROM pg_proc WHERE oid = to_regprocedure('public.require_aal2_admin()'))) IS DISTINCT FROM '25c85041df1954badee597040374a6fd' THEN
    RAISE EXCEPTION 'admin-tickets: require_aal2_admin() differs from what was reviewed';
  END IF;
  IF md5((SELECT prosrc FROM pg_proc WHERE oid = to_regprocedure('public.is_super_admin(uuid)'))) IS DISTINCT FROM '246e360cf6b2ed74a7ff7c96cbbf2351' THEN
    RAISE EXCEPTION 'admin-tickets: is_super_admin(uuid) differs from what was reviewed';
  END IF;
  SELECT string_agg(column_name || ':' || data_type, ',' ORDER BY column_name) INTO cols
    FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'feedback_requests';
  IF cols IS DISTINCT FROM 'admin_response:text,category:text,created_at:timestamp with time zone,description:text,id:uuid,priority:text,status:text,title:text,type:text,updated_at:timestamp with time zone,user_id:uuid' THEN
    RAISE EXCEPTION 'admin-tickets: feedback_requests columns differ from what was reviewed';
  END IF;
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.feedback_requests'::regclass AND conname = 'feedback_requests_status_check')
     IS DISTINCT FROM 'CHECK ((status = ANY (ARRAY[''open''::text, ''in_progress''::text, ''completed''::text, ''closed''::text])))' THEN
    RAISE EXCEPTION 'admin-tickets: feedback_requests statuses differ from what was reviewed';
  END IF;
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.feedback_requests'::regclass AND conname = 'feedback_requests_priority_check')
     IS DISTINCT FROM 'CHECK ((priority = ANY (ARRAY[''low''::text, ''medium''::text, ''high''::text])))' THEN
    RAISE EXCEPTION 'admin-tickets: feedback_requests priorities differ from what was reviewed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.feedback_requests'::regclass AND tgname = 'update_feedback_requests_updated_at') THEN
    RAISE EXCEPTION 'admin-tickets: the updated_at trigger on feedback_requests is missing';
  END IF;
  IF to_regclass('public.profiles') IS NULL THEN RAISE EXCEPTION 'admin-tickets: public.profiles is missing'; END IF;
  IF (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'admin_audit_logs'
      AND column_name IN ('admin_id', 'admin_email', 'action', 'target_type', 'target_id', 'details', 'status')) <> 7 THEN
    RAISE EXCEPTION 'admin-tickets: admin_audit_logs columns differ from what was reviewed';
  END IF;
END $$;

-- 2. The number sequence. Only the trigger below (owned by postgres) draws from it: nobody else is granted it, so no
--    one can burn or reset numbers. NO CYCLE: a number is never handed out twice.
CREATE SEQUENCE public.platform_ticket_seq AS bigint START WITH 1 MINVALUE 1 NO CYCLE;
REVOKE ALL ON SEQUENCE public.platform_ticket_seq FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON SEQUENCE public.platform_ticket_seq IS 'docs/admin-tickets: platform ticket numbers (BN-000001). Used only by platform_ticket_before_insert.';

-- 3. New columns. Every existing grant and policy on the table is left as it is.
ALTER TABLE public.feedback_requests
  ADD COLUMN ticket_number text,
  ADD COLUMN assignee_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN first_response_at timestamptz,
  ADD COLUMN resolved_at timestamptz,
  ADD COLUMN closed_at timestamptz;

-- 4. Number the existing rows, oldest first (created_at, then id for a tie). The updated_at trigger is paused for
--    this one statement so the rows keep their real "updated" times; it is switched back on straight after.
ALTER TABLE public.feedback_requests DISABLE TRIGGER update_feedback_requests_updated_at;
WITH o AS (SELECT id, row_number() OVER (ORDER BY created_at, id) AS n FROM public.feedback_requests)
UPDATE public.feedback_requests f SET ticket_number = 'BN-' || lpad(o.n::text, 6, '0') FROM o WHERE o.id = f.id;
ALTER TABLE public.feedback_requests ENABLE TRIGGER update_feedback_requests_updated_at;
SELECT CASE WHEN count(*) = 0 THEN setval('public.platform_ticket_seq', 1, false)
            ELSE setval('public.platform_ticket_seq', count(*), true) END
  FROM public.feedback_requests;

ALTER TABLE public.feedback_requests ALTER COLUMN ticket_number SET NOT NULL;
ALTER TABLE public.feedback_requests ADD CONSTRAINT feedback_requests_ticket_number_key UNIQUE (ticket_number);
ALTER TABLE public.feedback_requests ADD CONSTRAINT feedback_requests_ticket_number_format CHECK (ticket_number ~ '^BN-[0-9]{6,}$');
CREATE INDEX feedback_requests_assignee_open_idx ON public.feedback_requests (assignee_id) WHERE status IN ('open', 'in_progress');

-- 5. Insert: the number always comes from the sequence and the staff fields always start empty, whatever the caller
--    sent. SECURITY DEFINER so that no role needs the sequence (a trigger function cannot be called on its own).
--    Six digits; from BN-1000000 on the number simply grows (lpad would cut it, so it is not used past 999999).
CREATE FUNCTION public.platform_ticket_before_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE n bigint := nextval('public.platform_ticket_seq');
BEGIN
  NEW.ticket_number := 'BN-' || CASE WHEN n < 1000000 THEN lpad(n::text, 6, '0') ELSE n::text END;
  NEW.assignee_id := NULL;
  NEW.first_response_at := NULL;
  NEW.resolved_at := CASE WHEN NEW.status = 'completed' THEN now() END;
  NEW.closed_at := CASE WHEN NEW.status = 'closed' THEN now() END;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.platform_ticket_before_insert() FROM PUBLIC, anon, authenticated;

-- 6. Update: the number can never change (for anyone). The staff fields change only through the functions below or
--    the service role; anyone else (for example an admin editing a row from the browser) is refused. resolved_at and
--    closed_at follow the status on every path. SECURITY INVOKER on purpose: it has to see who is really updating.
CREATE FUNCTION public.platform_ticket_before_update() RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $fn$
BEGIN
  IF NEW.ticket_number IS DISTINCT FROM OLD.ticket_number THEN
    RAISE EXCEPTION 'PLATFORM_TICKET_NUMBER_IMMUTABLE' USING errcode = '42501', hint = 'Ticket numbers are never changed.';
  END IF;
  IF current_user NOT IN ('postgres', 'service_role', 'supabase_admin')
     AND (NEW.assignee_id, NEW.first_response_at, NEW.resolved_at, NEW.closed_at)
         IS DISTINCT FROM (OLD.assignee_id, OLD.first_response_at, OLD.resolved_at, OLD.closed_at) THEN
    RAISE EXCEPTION 'PLATFORM_TICKET_STAFF_FIELDS' USING errcode = '42501', hint = 'Use Admin, Support to change the owner.';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'completed' THEN NEW.resolved_at := now(); NEW.closed_at := NULL;
    ELSIF NEW.status = 'closed' THEN NEW.closed_at := now();
    ELSE NEW.resolved_at := NULL; NEW.closed_at := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.platform_ticket_before_update() FROM PUBLIC, anon, authenticated;

-- Named b0_ so they run after a0_demo_readonly_guard and before the updated_at trigger.
CREATE TRIGGER b0_platform_ticket_insert BEFORE INSERT ON public.feedback_requests
  FOR EACH ROW EXECUTE FUNCTION public.platform_ticket_before_insert();
CREATE TRIGGER b0_platform_ticket_update BEFORE UPDATE ON public.feedback_requests
  FOR EACH ROW EXECUTE FUNCTION public.platform_ticket_before_update();

-- 7. The staff-only timeline. Internal notes live only here and are never emailed or shown to the requester.
CREATE TABLE public.platform_ticket_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.feedback_requests(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('note', 'reply', 'status', 'assign', 'priority')),
  body text CHECK (body IS NULL OR char_length(body) BETWEEN 1 AND 5000),
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- clock_timestamp, not now(): several events written in one call still sort in the order they were written.
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX platform_ticket_events_ticket_idx ON public.platform_ticket_events (ticket_id, created_at, id);
ALTER TABLE public.platform_ticket_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_ticket_events FROM PUBLIC, anon, authenticated, service_role;
-- admin-support-respond (service role) adds the reply and status events; nothing else is granted.
GRANT SELECT, INSERT ON TABLE public.platform_ticket_events TO service_role;
COMMENT ON TABLE public.platform_ticket_events IS
  'docs/admin-tickets: platform ticket timeline (replies, internal notes, changes). Staff only: no policies, read and written through admin_support_* functions.';

-- The first customer-facing reply sets first_response_at, whichever path wrote it.
CREATE FUNCTION public.platform_ticket_event_after_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
BEGIN
  IF NEW.kind = 'reply' THEN
    UPDATE public.feedback_requests SET first_response_at = NEW.created_at WHERE id = NEW.ticket_id AND first_response_at IS NULL;
  END IF;
  RETURN NULL;
END;
$fn$;
REVOKE ALL ON FUNCTION public.platform_ticket_event_after_insert() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER platform_ticket_event_first_response AFTER INSERT ON public.platform_ticket_events
  FOR EACH ROW EXECUTE FUNCTION public.platform_ticket_event_after_insert();

-- 8. The list, with ticket numbers, owners, search and filters. _search: ticket number, title, message or requester
--    email, any case, at most 200 characters, % and _ taken literally. _assignee: NULL or 'all', 'me', 'unassigned'
--    or a user id. _priority: NULL or 'all', 'low', 'medium', 'high'.
CREATE FUNCTION public.admin_support_overview(_status text, _limit integer, _offset integer, _source text,
  _search text, _assignee text, _priority text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE v_rows jsonb; v_total integer; v_me uuid := auth.uid(); v_who uuid; v_like text;
BEGIN
  PERFORM public.require_aal2_admin();
  IF NOT public.is_super_admin(v_me) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF _status IS NOT NULL AND _status NOT IN ('all', 'open', 'in_progress', 'completed', 'closed') THEN
    RAISE EXCEPTION 'SUPPORT_BAD_STATUS' USING errcode = '22023';
  END IF;
  IF _source IS NOT NULL AND _source NOT IN ('all', 'contact', 'feedback') THEN
    RAISE EXCEPTION 'SUPPORT_BAD_SOURCE' USING errcode = '22023';
  END IF;
  IF _priority IS NOT NULL AND _priority NOT IN ('all', 'low', 'medium', 'high') THEN
    RAISE EXCEPTION 'SUPPORT_BAD_PRIORITY' USING errcode = '22023';
  END IF;
  IF _assignee IS NOT NULL AND _assignee NOT IN ('all', 'me', 'unassigned') THEN
    IF _assignee !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'SUPPORT_BAD_ASSIGNEE' USING errcode = '22023';
    END IF;
    v_who := _assignee::uuid;
  ELSIF _assignee = 'me' THEN v_who := v_me;
  END IF;
  IF NULLIF(btrim(COALESCE(_search, '')), '') IS NOT NULL THEN
    v_like := '%' || replace(replace(replace(left(btrim(_search), 200), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  END IF;
  WITH base AS (
    SELECT f.id, f.ticket_number, f.user_id, f.title, f.description, f.type, f.category, f.priority, f.status,
      f.created_at, f.updated_at, f.admin_response, f.assignee_id, f.first_response_at, f.resolved_at, f.closed_at,
      (SELECT COALESCE(pr.display_name, pr.full_name, pr.email) FROM public.profiles pr WHERE pr.id = f.user_id) AS requester,
      (SELECT pr.email FROM public.profiles pr WHERE pr.id = f.user_id) AS requester_email,
      (SELECT COALESCE(pr.display_name, pr.full_name, pr.email) FROM public.profiles pr WHERE pr.id = f.assignee_id) AS assignee_name
    FROM public.feedback_requests f
    WHERE (_status IS NULL OR _status = 'all' OR f.status = _status)
      AND (_source IS NULL OR _source = 'all' OR (_source = 'contact') = (f.category = 'contact'))
      AND (_priority IS NULL OR _priority = 'all' OR f.priority = _priority)
      AND (_assignee IS NULL OR _assignee = 'all' OR (_assignee = 'unassigned' AND f.assignee_id IS NULL) OR f.assignee_id = v_who)
      AND (v_like IS NULL OR f.ticket_number ILIKE v_like ESCAPE '\' OR f.title ILIKE v_like ESCAPE '\'
           OR f.description ILIKE v_like ESCAPE '\'
           OR EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = f.user_id AND pr.email ILIKE v_like ESCAPE '\'))
  )
  SELECT COALESCE(jsonb_agg(t ORDER BY t.created_at DESC, t.ticket_number DESC), '[]'::jsonb), (SELECT count(*) FROM base)
  INTO v_rows, v_total
  FROM (SELECT * FROM base ORDER BY created_at DESC, ticket_number DESC
        LIMIT LEAST(GREATEST(COALESCE(_limit, 25), 1), 200) OFFSET GREATEST(COALESCE(_offset, 0), 0)) t;
  RETURN jsonb_build_object('rows', v_rows, 'total', v_total,
    'open', (SELECT count(*) FROM public.feedback_requests WHERE status = 'open'),
    'in_progress', (SELECT count(*) FROM public.feedback_requests WHERE status = 'in_progress'),
    'completed', (SELECT count(*) FROM public.feedback_requests WHERE status = 'completed'),
    'closed', (SELECT count(*) FROM public.feedback_requests WHERE status = 'closed'),
    'high', (SELECT count(*) FROM public.feedback_requests WHERE priority = 'high' AND status IN ('open', 'in_progress')),
    'contact_open', (SELECT count(*) FROM public.feedback_requests WHERE category = 'contact' AND status = 'open'),
    'unassigned_open', (SELECT count(*) FROM public.feedback_requests WHERE status = 'open' AND assignee_id IS NULL));
END;
$fn$;

-- 9. One ticket with its timeline, oldest event first.
CREATE FUNCTION public.admin_support_ticket(_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE v_ticket jsonb; v_events jsonb;
BEGIN
  PERFORM public.require_aal2_admin();
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  SELECT to_jsonb(t) INTO v_ticket FROM (
    SELECT f.id, f.ticket_number, f.user_id, f.title, f.description, f.type, f.category, f.priority, f.status,
      f.created_at, f.updated_at, f.admin_response, f.assignee_id, f.first_response_at, f.resolved_at, f.closed_at,
      (SELECT COALESCE(pr.display_name, pr.full_name, pr.email) FROM public.profiles pr WHERE pr.id = f.user_id) AS requester,
      (SELECT pr.email FROM public.profiles pr WHERE pr.id = f.user_id) AS requester_email,
      (SELECT COALESCE(pr.display_name, pr.full_name, pr.email) FROM public.profiles pr WHERE pr.id = f.assignee_id) AS assignee_name
    FROM public.feedback_requests f WHERE f.id = _id) t;
  IF v_ticket IS NULL THEN RAISE EXCEPTION 'SUPPORT_NOT_FOUND' USING errcode = 'P0002'; END IF;
  SELECT COALESCE(jsonb_agg(to_jsonb(e) ORDER BY e.created_at, e.id), '[]'::jsonb) INTO v_events FROM (
    SELECT ev.id, ev.kind, ev.body, ev.meta, ev.created_at, ev.actor_id,
      (SELECT COALESCE(pr.display_name, pr.full_name, pr.email) FROM public.profiles pr WHERE pr.id = ev.actor_id) AS actor_name
    FROM public.platform_ticket_events ev WHERE ev.ticket_id = _id) e;
  RETURN jsonb_build_object('ticket', v_ticket, 'events', v_events);
END;
$fn$;

-- 10. Change status, priority and owner. NULL means "leave as it is"; to remove the owner pass _set_assignee = true
--     with _assignee NULL. Only super admins can own a ticket (only they can open Admin, Support). Each change is one
--     timeline event; one audit row lists the changes (never any message text).
CREATE FUNCTION public.admin_support_ticket_update(_id uuid, _status text, _priority text, _assignee uuid, _set_assignee boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE r record; v_me uuid := auth.uid(); v_changes jsonb := '{}'::jsonb;
BEGIN
  PERFORM public.require_aal2_admin();
  IF NOT public.is_super_admin(v_me) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF _status IS NOT NULL AND _status NOT IN ('open', 'in_progress', 'completed', 'closed') THEN
    RAISE EXCEPTION 'SUPPORT_BAD_STATUS' USING errcode = '22023';
  END IF;
  IF _priority IS NOT NULL AND _priority NOT IN ('low', 'medium', 'high') THEN
    RAISE EXCEPTION 'SUPPORT_BAD_PRIORITY' USING errcode = '22023';
  END IF;
  IF COALESCE(_set_assignee, false) AND _assignee IS NOT NULL AND NOT public.is_super_admin(_assignee) THEN
    RAISE EXCEPTION 'SUPPORT_BAD_ASSIGNEE' USING errcode = '22023', hint = 'Only super admins can own a platform ticket.';
  END IF;
  SELECT id, ticket_number, status, priority, assignee_id INTO r FROM public.feedback_requests WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SUPPORT_NOT_FOUND' USING errcode = 'P0002'; END IF;

  IF _status IS NOT NULL AND _status IS DISTINCT FROM r.status THEN
    v_changes := v_changes || jsonb_build_object('status', jsonb_build_object('from', r.status, 'to', _status));
  END IF;
  IF _priority IS NOT NULL AND _priority IS DISTINCT FROM r.priority THEN
    v_changes := v_changes || jsonb_build_object('priority', jsonb_build_object('from', r.priority, 'to', _priority));
  END IF;
  IF COALESCE(_set_assignee, false) AND _assignee IS DISTINCT FROM r.assignee_id THEN
    v_changes := v_changes || jsonb_build_object('assign', jsonb_build_object('from', r.assignee_id, 'to', _assignee));
  END IF;
  IF v_changes = '{}'::jsonb THEN RETURN public.admin_support_ticket(_id); END IF;

  UPDATE public.feedback_requests SET
    status = CASE WHEN v_changes ? 'status' THEN _status ELSE status END,
    priority = CASE WHEN v_changes ? 'priority' THEN _priority ELSE priority END,
    assignee_id = CASE WHEN v_changes ? 'assign' THEN _assignee ELSE assignee_id END
  WHERE id = _id;
  INSERT INTO public.platform_ticket_events (ticket_id, actor_id, kind, meta)
    SELECT _id, v_me, k, v_changes -> k FROM jsonb_object_keys(v_changes) k;
  INSERT INTO public.admin_audit_logs (admin_id, admin_email, action, target_type, target_id, details, status)
  VALUES (v_me, (SELECT u.email FROM auth.users u WHERE u.id = v_me), 'support.ticket_update', 'feedback_requests', _id::text,
          jsonb_build_object('ticket_number', r.ticket_number, 'changes', v_changes), 'success');
  RETURN public.admin_support_ticket(_id);
END;
$fn$;

-- 11. An internal note: 1 to 5,000 characters. Never emailed, never shown to the requester. The audit row records only
--     the length.
CREATE FUNCTION public.admin_support_ticket_note(_id uuid, _body text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE v_me uuid := auth.uid(); v_body text := btrim(COALESCE(_body, '')); v_number text;
BEGIN
  PERFORM public.require_aal2_admin();
  IF NOT public.is_super_admin(v_me) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF char_length(v_body) NOT BETWEEN 1 AND 5000 THEN
    RAISE EXCEPTION 'SUPPORT_NOTE_LENGTH' USING errcode = '22023', hint = 'A note is 1 to 5,000 characters.';
  END IF;
  SELECT ticket_number INTO v_number FROM public.feedback_requests WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'SUPPORT_NOT_FOUND' USING errcode = 'P0002'; END IF;
  INSERT INTO public.platform_ticket_events (ticket_id, actor_id, kind, body) VALUES (_id, v_me, 'note', v_body);
  INSERT INTO public.admin_audit_logs (admin_id, admin_email, action, target_type, target_id, details, status)
  VALUES (v_me, (SELECT u.email FROM auth.users u WHERE u.id = v_me), 'support.ticket_note', 'feedback_requests', _id::text,
          jsonb_build_object('ticket_number', v_number, 'length', char_length(v_body)), 'success');
  RETURN public.admin_support_ticket(_id);
END;
$fn$;

-- 12. Who can own a ticket: the super admins, for the owner picker.
CREATE FUNCTION public.admin_support_staff()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $fn$
BEGIN
  PERFORM public.require_aal2_admin();
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  RETURN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.user_id, 'name', s.name) ORDER BY s.name, s.user_id), '[]'::jsonb)
    FROM (SELECT DISTINCT ur.user_id,
            COALESCE((SELECT COALESCE(pr.display_name, pr.full_name, pr.email) FROM public.profiles pr WHERE pr.id = ur.user_id), 'Super admin') AS name
          FROM public.user_roles ur WHERE ur.role = 'super_admin'::public.app_role) s);
END;
$fn$;

COMMENT ON FUNCTION public.admin_support_overview(text, integer, integer, text, text, text, text) IS
  'docs/admin-tickets: Admin, Support list with ticket numbers, owner, search and filters. Super admins only, two-step guard.';
COMMENT ON FUNCTION public.admin_support_ticket(uuid) IS 'docs/admin-tickets: one platform ticket and its timeline. Super admins only.';
COMMENT ON FUNCTION public.admin_support_ticket_update(uuid, text, text, uuid, boolean) IS 'docs/admin-tickets: status, priority, owner. Super admins only.';
COMMENT ON FUNCTION public.admin_support_ticket_note(uuid, text) IS 'docs/admin-tickets: internal note, never sent to the requester. Super admins only.';
COMMENT ON FUNCTION public.admin_support_staff() IS 'docs/admin-tickets: people who can own a platform ticket. Super admins only.';
REVOKE ALL ON FUNCTION public.admin_support_overview(text, integer, integer, text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_support_ticket(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_support_ticket_update(uuid, text, text, uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_support_ticket_note(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_support_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_support_overview(text, integer, integer, text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_support_ticket(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_support_ticket_update(uuid, text, text, uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_support_ticket_note(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_support_staff() TO authenticated, service_role;

-- 13. Check the result before committing.
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.admin_support_overview(text,integer,integer,text,text,text,text)', 'public.admin_support_ticket(uuid)',
    'public.admin_support_ticket_update(uuid,text,text,uuid,boolean)', 'public.admin_support_ticket_note(uuid,text)', 'public.admin_support_staff()',
    'public.platform_ticket_before_insert()', 'public.platform_ticket_before_update()', 'public.platform_ticket_event_after_insert()'] LOOP
    IF has_function_privilege('anon', f, 'EXECUTE') THEN RAISE EXCEPTION 'admin-tickets: anon can call %', f; END IF;
  END LOOP;
  IF has_table_privilege('anon', 'public.platform_ticket_events', 'SELECT') OR has_table_privilege('authenticated', 'public.platform_ticket_events', 'SELECT')
     OR has_table_privilege('authenticated', 'public.platform_ticket_events', 'INSERT') THEN
    RAISE EXCEPTION 'admin-tickets: platform_ticket_events is readable or writable from the browser';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = 'public.platform_ticket_events'::regclass) THEN
    RAISE EXCEPTION 'admin-tickets: platform_ticket_events must have no policies';
  END IF;
  IF has_sequence_privilege('authenticated', 'public.platform_ticket_seq', 'USAGE') OR has_sequence_privilege('anon', 'public.platform_ticket_seq', 'USAGE') THEN
    RAISE EXCEPTION 'admin-tickets: the number sequence is usable from the browser';
  END IF;
  IF EXISTS (SELECT 1 FROM public.feedback_requests WHERE ticket_number IS NULL) THEN RAISE EXCEPTION 'admin-tickets: a row has no number'; END IF;
  IF md5((SELECT prosrc FROM pg_proc WHERE oid = 'public.admin_support_overview(text,integer,integer,text)'::regprocedure)) <> 'e7d77a9f94768d169270ce6bb08d7a48'
     OR md5((SELECT prosrc FROM pg_proc WHERE oid = 'public.admin_support_overview(text,integer,integer)'::regprocedure)) <> '7ae48122f9b1a3e0f92959d417ddb1c3' THEN
    RAISE EXCEPTION 'admin-tickets: an existing overview function changed';
  END IF;
END $$;

COMMIT;
