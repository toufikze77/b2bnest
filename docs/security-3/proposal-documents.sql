-- docs/security-3 B1: public.documents. PROPOSAL, NOT APPLIED. The owner applies it.
-- Production read on 1 Jan 2027: 0 rows, 0 with is_public. SELECT allowed is_public = true to every signed-in user of
-- every company; nothing in the app sets is_public (it was set once, by a September 2026 migration, for super-admin
-- rows that no longer exist). Insert/update/delete allowed any signed-in user on their own rows, so the HR, Financial,
-- Legal and Operations library uploads were admin-only in the browser alone.
-- After this:
--   SELECT: own rows, or super admin. The is_public read path is gone, and anon has no grant.
--   INSERT/UPDATE/DELETE: own rows; rows in the library categories (hr, financial, legal, operations) also need the
--     platform admin role in user_roles (owner, admin or super_admin: the same rule as the UI's canUpload).
--     Other categories (for example the onboarding import, "Imported") stay as they are. Super admin unchanged.
-- Idempotent.
BEGIN;

CREATE OR REPLACE FUNCTION public.documents_is_library_admin(p_uid uuid DEFAULT auth.uid())
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT p_uid IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.user_roles r WHERE r.user_id = p_uid AND r.role::text IN ('owner', 'admin', 'super_admin'));
$$;
CREATE OR REPLACE FUNCTION public.documents_is_library_category(p_category text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  SELECT lower(btrim(coalesce(p_category, ''))) IN ('hr', 'financial', 'legal', 'operations');
$$;
REVOKE ALL ON FUNCTION public.documents_is_library_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.documents_is_library_admin(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.documents_is_library_category(text) TO authenticated, service_role;

DROP POLICY IF EXISTS documents_select_own_or_public ON public.documents;
DROP POLICY IF EXISTS documents_select_own_or_super_admin ON public.documents;
CREATE POLICY documents_select_own_or_super_admin ON public.documents FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_super_admin(auth.uid()));

DROP POLICY IF EXISTS documents_insert_own_or_super_admin ON public.documents;
CREATE POLICY documents_insert_own_or_super_admin ON public.documents FOR INSERT TO authenticated
  WITH CHECK (public.is_super_admin(auth.uid())
    OR (auth.uid() = user_id AND (NOT public.documents_is_library_category(category) OR public.documents_is_library_admin(auth.uid()))));

DROP POLICY IF EXISTS documents_update_own_or_super_admin ON public.documents;
CREATE POLICY documents_update_own_or_super_admin ON public.documents FOR UPDATE TO authenticated
  USING (public.is_super_admin(auth.uid())
    OR (auth.uid() = user_id AND (NOT public.documents_is_library_category(category) OR public.documents_is_library_admin(auth.uid()))))
  WITH CHECK (public.is_super_admin(auth.uid())
    OR (auth.uid() = user_id AND (NOT public.documents_is_library_category(category) OR public.documents_is_library_admin(auth.uid()))));

DROP POLICY IF EXISTS documents_delete_own_or_super_admin ON public.documents;
CREATE POLICY documents_delete_own_or_super_admin ON public.documents FOR DELETE TO authenticated
  USING (public.is_super_admin(auth.uid())
    OR (auth.uid() = user_id AND (NOT public.documents_is_library_category(category) OR public.documents_is_library_admin(auth.uid()))));

REVOKE ALL ON public.documents FROM anon;
COMMIT;
