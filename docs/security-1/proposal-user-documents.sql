-- docs/security-1 (1b): signed-in people can no longer write purchases themselves. NOT APPLIED. Review, then run once.
--
-- Today any signed-in person can INSERT a user_documents row for themself ("Users can insert their own purchases") and
-- UPDATE their own rows to point at another document ("Users can update their own purchases"). A user_documents row is
-- what public.documents' read policy (documents_select_owned_purchased_or_public) treats as "bought", so both are a way to
-- own a paid document without paying. Nothing in the app needs either any more:
--   * the only browser insert (userDocumentService.addPurchase) is removed in this change; purchases are recorded by
--     stripe-webhook with the service role, which row security does not apply to;
--   * the only browser update (userDocumentService.updateDownloadCount) had no caller and is removed too;
--   * no database function inserts or updates user_documents (checked in production, 21 Dec 2026).
-- Reading your own purchases ("Users can view their own purchases") and the two-step sign-in rule stay as they are.
-- Production on 21 Dec 2026: 0 rows in user_documents, 0 rows in documents.
\set ON_ERROR_STOP 1
BEGIN;

DO $guard$
BEGIN
  IF to_regclass('public.user_documents') IS NULL THEN RAISE EXCEPTION 'security-1: public.user_documents does not exist'; END IF;
  IF (SELECT md5(string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod), ',' ORDER BY a.attnum)) FROM pg_attribute a
      WHERE a.attrelid = 'public.user_documents'::regclass AND a.attnum > 0 AND NOT a.attisdropped) <> '9690daf68e8321e61fd987565f225781' THEN
    RAISE EXCEPTION 'security-1: user_documents columns differ from 21 Dec 2026; stop and re-read production';
  END IF;
  IF (SELECT md5(string_agg(policyname || cmd || coalesce(qual, '') || coalesce(with_check, '') || roles::text, '|' ORDER BY policyname))
      FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_documents') IS DISTINCT FROM '011b7348926bb2a92d6cdce473357b44' THEN
    RAISE EXCEPTION 'security-1: user_documents policies differ from 21 Dec 2026 (already applied?); stop and re-read production';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prosrc ~* 'insert\s+into\s+(public\.)?user_documents') THEN
    RAISE EXCEPTION 'security-1: a database function now inserts into user_documents; review it before removing the policy';
  END IF;
END $guard$;

DROP POLICY "Users can insert their own purchases" ON public.user_documents;
DROP POLICY "Users can update their own purchases" ON public.user_documents;
REVOKE INSERT, UPDATE ON public.user_documents FROM anon, authenticated;

DO $check$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_documents' AND cmd IN ('INSERT', 'UPDATE')) THEN
    RAISE EXCEPTION 'security-1: an INSERT or UPDATE policy is still there';
  END IF;
  IF has_table_privilege('authenticated', 'public.user_documents', 'INSERT') OR has_table_privilege('authenticated', 'public.user_documents', 'UPDATE')
     OR has_table_privilege('anon', 'public.user_documents', 'INSERT') OR has_table_privilege('anon', 'public.user_documents', 'UPDATE') THEN
    RAISE EXCEPTION 'security-1: people can still insert or update';
  END IF;
  IF NOT has_table_privilege('service_role', 'public.user_documents', 'INSERT') THEN RAISE EXCEPTION 'security-1: the webhook (service role) lost INSERT'; END IF;
  RAISE NOTICE 'security-1 user_documents: OK';
END $check$;

COMMIT;
