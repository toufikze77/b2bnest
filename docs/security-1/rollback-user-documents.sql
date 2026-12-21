-- docs/security-1 (1b) rollback: puts back exactly what proposal-user-documents.sql removed. Run only if that was applied.
\set ON_ERROR_STOP 1
BEGIN;
DO $guard$
BEGIN
  IF (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_documents'
      AND policyname IN ('Users can insert their own purchases', 'Users can update their own purchases')) <> 0 THEN
    RAISE EXCEPTION 'security-1 rollback: the policies already exist (proposal not applied?)';
  END IF;
END $guard$;
CREATE POLICY "Users can insert their own purchases" ON public.user_documents FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own purchases" ON public.user_documents FOR UPDATE USING (auth.uid() = user_id);
GRANT INSERT, UPDATE ON public.user_documents TO authenticated;
COMMIT;
