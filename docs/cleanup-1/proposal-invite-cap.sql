-- docs/cleanup-1: let public.email_send_log count invitation emails, for the per-company daily cap in
-- onboarding-email-sender (INVITE_EMAIL_DAILY_CAP, default 20). NOT APPLIED. Review, approve, then run once in the
-- SQL editor, AFTER docs/security-2/proposal-email-send-log.sql (which creates the table).
--
-- Two changes, nothing else:
--   1. kind may also be 'invite_email';
--   2. user_id may be empty, but ONLY for 'invite_email' rows: the scheduled sender works for a company, and the outbox
--      row does not say which person sent the invitation. Every other kind still needs a person.
-- Until this runs, the sender's insert is refused by the CHECK and the cap falls back to a per-instance count in memory
-- (it logs that it did), so invitations keep working, capped, either way.
-- Rows hold counts only (organization_id, recipient_count = 1): never an address.
BEGIN;

DO $guard$
DECLARE
  cols text;
BEGIN
  IF to_regclass('public.email_send_log') IS NULL THEN
    RAISE EXCEPTION 'cleanup-1 invite cap: public.email_send_log does not exist. Apply docs/security-2/proposal-email-send-log.sql first';
  END IF;
  SELECT string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod) || ':' || a.attnotnull, ',' ORDER BY a.attnum) INTO cols
    FROM pg_attribute a WHERE a.attrelid = 'public.email_send_log'::regclass AND a.attnum > 0 AND NOT a.attisdropped;
  IF cols IS DISTINCT FROM 'id:bigint:true,user_id:uuid:true,kind:text:true,recipient_count:integer:true,organization_id:uuid:false,subject_id:uuid:false,created_at:timestamp with time zone:true' THEN
    RAISE EXCEPTION 'cleanup-1 invite cap: email_send_log columns differ from docs/security-2 (already applied, or changed?): %', cols;
  END IF;
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.email_send_log'::regclass AND conname = 'email_send_log_kind_check')
     IS DISTINCT FROM $$CHECK ((kind = ANY (ARRAY['share_project'::text, 'share_task'::text, 'workflow_email'::text])))$$ THEN
    RAISE EXCEPTION 'cleanup-1 invite cap: the kind check differs from docs/security-2';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.email_send_log'::regclass AND conname = 'email_send_log_person_check') THEN
    RAISE EXCEPTION 'cleanup-1 invite cap: already applied';
  END IF;
END $guard$;

ALTER TABLE public.email_send_log DROP CONSTRAINT email_send_log_kind_check;
ALTER TABLE public.email_send_log ADD CONSTRAINT email_send_log_kind_check
  CHECK (kind IN ('share_project', 'share_task', 'workflow_email', 'invite_email'));
ALTER TABLE public.email_send_log ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.email_send_log ADD CONSTRAINT email_send_log_person_check
  CHECK (user_id IS NOT NULL OR kind = 'invite_email');
COMMENT ON TABLE public.email_send_log IS
  'Counts of emails sent on a person''s or a company''s behalf (share-project, share-task, workflow-send-email, invitations), for the daily limits. Service role only. docs/security-2, docs/cleanup-1.';

DO $check$
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.email_send_log'::regclass) THEN RAISE EXCEPTION 'cleanup-1 invite cap: row security is off'; END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'email_send_log') THEN RAISE EXCEPTION 'cleanup-1 invite cap: a policy exists'; END IF;
  IF has_table_privilege('authenticated', 'public.email_send_log', 'SELECT') OR has_table_privilege('anon', 'public.email_send_log', 'INSERT')
    THEN RAISE EXCEPTION 'cleanup-1 invite cap: a browser role has a privilege'; END IF;
  RAISE NOTICE 'cleanup-1 invite cap: done';
END $check$;

COMMIT;
