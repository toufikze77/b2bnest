-- docs/cleanup-1 rollback for proposal-templates.sql. NOT APPLIED. Run only if the change must be undone.
--
-- Recreates public.user_documents EMPTY, exactly as production had it on 21 Dec 2026 (columns, keys, trigger, row
-- security, policies, grants), puts documents.price back (numeric(10,2), default 0; every row gets 0, which is what
-- every row had) and restores the old read policy. The table had 0 rows, so nothing is lost.
-- One difference: price comes back as the LAST column of documents rather than the eighth. Nothing reads columns by
-- position (the app and the functions name them).
\set ON_ERROR_STOP 1
BEGIN;

DO $guard$ BEGIN
  IF to_regclass('public.user_documents') IS NOT NULL THEN RAISE EXCEPTION 'cleanup-1 templates rollback: user_documents already exists; nothing changed'; END IF;
  IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'public.documents'::regclass AND attname = 'price' AND NOT attisdropped) THEN
    RAISE EXCEPTION 'cleanup-1 templates rollback: documents.price already exists; nothing changed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'documents' AND policyname = 'documents_select_own_or_public') THEN
    RAISE EXCEPTION 'cleanup-1 templates rollback: the new documents read policy is missing (proposal not applied?); nothing changed';
  END IF;
END $guard$;

ALTER TABLE public.documents ADD COLUMN price numeric(10,2) DEFAULT 0;

CREATE TABLE public.user_documents (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  document_id uuid NOT NULL,
  purchased_at timestamp with time zone NOT NULL DEFAULT now(),
  download_count integer NOT NULL DEFAULT 0,
  last_downloaded_at timestamp with time zone,
  CONSTRAINT user_documents_pkey PRIMARY KEY (id),
  CONSTRAINT user_documents_user_id_document_id_key UNIQUE (user_id, document_id),
  CONSTRAINT user_documents_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id),
  CONSTRAINT user_documents_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR DELETE OR UPDATE ON public.user_documents FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
ALTER TABLE public.user_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can insert their own purchases" ON public.user_documents FOR INSERT WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users can update their own purchases" ON public.user_documents FOR UPDATE USING ((auth.uid() = user_id));
CREATE POLICY "Users can view their own purchases" ON public.user_documents FOR SELECT USING ((auth.uid() = user_id));
CREATE POLICY require_aal2_if_enrolled ON public.user_documents AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT mfa_ok() AS mfa_ok)) WITH CHECK ((SELECT mfa_ok() AS mfa_ok));
REVOKE ALL ON public.user_documents FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.user_documents TO anon;
GRANT ALL ON public.user_documents TO authenticated, service_role;

DROP POLICY documents_select_own_or_public ON public.documents;
CREATE POLICY documents_select_owned_purchased_or_public ON public.documents FOR SELECT TO authenticated
  USING (((auth.uid() = user_id) OR is_super_admin(auth.uid()) OR ((is_public = true) AND (COALESCE(price, (0)::numeric) = (0)::numeric))
    OR (EXISTS ( SELECT 1
   FROM user_documents ud
  WHERE ((ud.document_id = documents.id) AND (ud.user_id = auth.uid()))))));

DO $check$ BEGIN
  IF (SELECT md5(string_agg(policyname || cmd || coalesce(qual, '') || coalesce(with_check, '') || roles::text, '|' ORDER BY policyname))
      FROM pg_policies WHERE schemaname = 'public' AND tablename = 'documents') <> '0761649558c723060c54bd6eb2f786b5' THEN
    RAISE EXCEPTION 'cleanup-1 templates rollback: documents policies differ from production';
  END IF;
  IF (SELECT md5(string_agg(policyname || cmd || coalesce(qual, '') || coalesce(with_check, '') || roles::text, '|' ORDER BY policyname))
      FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_documents') <> '011b7348926bb2a92d6cdce473357b44' THEN
    RAISE EXCEPTION 'cleanup-1 templates rollback: user_documents policies differ from production';
  END IF;
  RAISE NOTICE 'cleanup-1 templates rollback: done (user_documents empty, documents.price back as 0)';
END $check$;
COMMIT;
