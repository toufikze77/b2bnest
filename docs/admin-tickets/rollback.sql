-- docs/admin-tickets rollback. NOT APPLIED. Undoes proposal.sql in one transaction and leaves feedback_requests, its
-- grants, policies and triggers, and both earlier admin_support_overview functions exactly as before.
--
-- It DELETES the ticket numbers, owners and the whole timeline (internal notes included). If the timeline has any rows
-- it refuses, so nothing is lost by accident. To drop them anyway (export them first), add this line straight after
-- the BEGIN; line below:   SELECT set_config('admin_tickets.discard_events', 'yes', true);
-- Deploy the earlier admin-support-respond and send-contact-email first only if you want the old subjects back: the
-- new ones keep working without this SQL (they feature-detect it).
BEGIN;
DO $$ BEGIN
  IF to_regclass('public.platform_ticket_events') IS NULL THEN
    RAISE EXCEPTION 'admin-tickets rollback: platform_ticket_events does not exist (not applied, or already rolled back)';
  END IF;
  IF EXISTS (SELECT 1 FROM public.platform_ticket_events) AND current_setting('admin_tickets.discard_events', true) IS DISTINCT FROM 'yes' THEN
    RAISE EXCEPTION 'admin-tickets rollback: the timeline has rows (notes, replies). Export them, then set admin_tickets.discard_events = yes';
  END IF;
END $$;

DROP FUNCTION public.admin_support_overview(text, integer, integer, text, text, text, text);
DROP FUNCTION public.admin_support_ticket_update(uuid, text, text, uuid, boolean);
DROP FUNCTION public.admin_support_ticket_note(uuid, text);
DROP FUNCTION public.admin_support_ticket(uuid);
DROP FUNCTION public.admin_support_staff();
DROP TABLE public.platform_ticket_events;
DROP FUNCTION public.platform_ticket_event_after_insert();
DROP TRIGGER b0_platform_ticket_insert ON public.feedback_requests;
DROP TRIGGER b0_platform_ticket_update ON public.feedback_requests;
DROP FUNCTION public.platform_ticket_before_insert();
DROP FUNCTION public.platform_ticket_before_update();
DROP INDEX public.feedback_requests_assignee_open_idx;
ALTER TABLE public.feedback_requests
  DROP CONSTRAINT feedback_requests_ticket_number_format,
  DROP CONSTRAINT feedback_requests_ticket_number_key,
  DROP COLUMN ticket_number,
  DROP COLUMN assignee_id,
  DROP COLUMN first_response_at,
  DROP COLUMN resolved_at,
  DROP COLUMN closed_at;
DROP SEQUENCE public.platform_ticket_seq;

DO $$ BEGIN
  IF md5((SELECT prosrc FROM pg_proc WHERE oid = 'public.admin_support_overview(text,integer,integer,text)'::regprocedure)) <> 'e7d77a9f94768d169270ce6bb08d7a48'
     OR md5((SELECT prosrc FROM pg_proc WHERE oid = 'public.admin_support_overview(text,integer,integer)'::regprocedure)) <> '7ae48122f9b1a3e0f92959d417ddb1c3' THEN
    RAISE EXCEPTION 'admin-tickets rollback: an earlier overview function is not as before';
  END IF;
END $$;
COMMIT;
