-- docs/cleanup-1: undo proposal-invite-cap.sql. The invitation counts ('invite_email' rows: counts only, no addresses)
-- are deleted, then the table is put back exactly as docs/security-2 made it. The sender keeps working afterwards: its
-- insert is refused and it falls back to the per-instance count in memory.
BEGIN;

DO $guard$
BEGIN
  IF to_regclass('public.email_send_log') IS NULL THEN RAISE EXCEPTION 'cleanup-1 invite cap rollback: email_send_log does not exist'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.email_send_log'::regclass AND conname = 'email_send_log_person_check') THEN
    RAISE EXCEPTION 'cleanup-1 invite cap rollback: not applied';
  END IF;
END $guard$;

DELETE FROM public.email_send_log WHERE kind = 'invite_email';
ALTER TABLE public.email_send_log DROP CONSTRAINT email_send_log_person_check;
ALTER TABLE public.email_send_log ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE public.email_send_log DROP CONSTRAINT email_send_log_kind_check;
ALTER TABLE public.email_send_log ADD CONSTRAINT email_send_log_kind_check
  CHECK (kind IN ('share_project', 'share_task', 'workflow_email'));
COMMENT ON TABLE public.email_send_log IS
  'Counts of emails sent on a person''s behalf (share-project, share-task, workflow-send-email), for the daily limits. Service role only. docs/security-2.';

DO $check$ BEGIN RAISE NOTICE 'cleanup-1 invite cap rollback: done'; END $check$;
COMMIT;
