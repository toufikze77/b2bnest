-- docs/security-2: public.email_send_log — the shared count behind the share and workflow email limits
-- (supabase/functions/_shared/email-quota.ts). NOT APPLIED. Review, approve, then run once in the SQL editor.
--
-- Written and read ONLY by the service role (the Edge Functions). Row security is on with NO policies, and anon and
-- authenticated have no privileges, so no browser can read or change it. It holds counts only: never an address, a
-- subject or a message. Rows go with the person (ON DELETE CASCADE from auth.users).
--
-- Two columns beyond the four in the brief (user_id, kind, recipient_count, created_at), both nullable:
--   organization_id  the per-company daily limit for workflow emails;
--   subject_id       the project or task a share email was about, for the per-item daily limit.
-- Until this runs, the functions use a smaller per-instance limit kept in memory and log that they did.
BEGIN;

DO $guard$
BEGIN
  IF to_regclass('public.email_send_log') IS NOT NULL THEN
    RAISE EXCEPTION 'security-2: public.email_send_log already exists (already applied?)';
  END IF;
END $guard$;

CREATE TABLE public.email_send_log (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind            text NOT NULL CHECK (kind IN ('share_project', 'share_task', 'workflow_email')),
  recipient_count integer NOT NULL CHECK (recipient_count BETWEEN 1 AND 100),
  organization_id uuid,
  subject_id      uuid,
  created_at      timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.email_send_log IS
  'Counts of emails sent on a person''s behalf (share-project, share-task, workflow-send-email), for the daily limits. Service role only. docs/security-2.';

CREATE INDEX email_send_log_user_time ON public.email_send_log (user_id, created_at);
CREATE INDEX email_send_log_org_time ON public.email_send_log (organization_id, created_at) WHERE organization_id IS NOT NULL;
CREATE INDEX email_send_log_subject_time ON public.email_send_log (subject_id, created_at) WHERE subject_id IS NOT NULL;

ALTER TABLE public.email_send_log ENABLE ROW LEVEL SECURITY;
-- Supabase's default privileges give anon and authenticated everything on new tables: take it all back.
REVOKE ALL ON public.email_send_log FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.email_send_log TO service_role;

DO $check$
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.email_send_log'::regclass) THEN RAISE EXCEPTION 'security-2: row security is off'; END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'email_send_log') THEN RAISE EXCEPTION 'security-2: a policy exists'; END IF;
  IF has_table_privilege('authenticated', 'public.email_send_log', 'SELECT') OR has_table_privilege('anon', 'public.email_send_log', 'INSERT')
    THEN RAISE EXCEPTION 'security-2: a browser role still has a privilege'; END IF;
  RAISE NOTICE 'security-2 email_send_log: created';
END $check$;

COMMIT;
