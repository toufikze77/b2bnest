-- docs/security-3 B1 rollback: the production policies read on 1 Jan 2027 (verbatim).
BEGIN;
DROP POLICY IF EXISTS documents_select_own_or_super_admin ON public.documents;
DROP POLICY IF EXISTS documents_select_own_or_public ON public.documents;
CREATE POLICY documents_select_own_or_public ON public.documents FOR SELECT TO authenticated
  USING ((auth.uid() = user_id) OR is_super_admin(auth.uid()) OR (is_public = true));
DROP POLICY IF EXISTS documents_insert_own_or_super_admin ON public.documents;
CREATE POLICY documents_insert_own_or_super_admin ON public.documents FOR INSERT TO authenticated
  WITH CHECK ((auth.uid() = user_id) OR is_super_admin(auth.uid()));
DROP POLICY IF EXISTS documents_update_own_or_super_admin ON public.documents;
CREATE POLICY documents_update_own_or_super_admin ON public.documents FOR UPDATE TO authenticated
  USING ((auth.uid() = user_id) OR is_super_admin(auth.uid())) WITH CHECK ((auth.uid() = user_id) OR is_super_admin(auth.uid()));
DROP POLICY IF EXISTS documents_delete_own_or_super_admin ON public.documents;
CREATE POLICY documents_delete_own_or_super_admin ON public.documents FOR DELETE TO authenticated
  USING ((auth.uid() = user_id) OR is_super_admin(auth.uid()));
GRANT SELECT ON public.documents TO anon; -- production had this grant (RLS refused anon anyway)
DROP FUNCTION IF EXISTS public.documents_is_library_admin(uuid);
DROP FUNCTION IF EXISTS public.documents_is_library_category(text);
COMMIT;
