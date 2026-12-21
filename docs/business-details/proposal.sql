-- =====================================================================================================================
-- Business details per company (the name and address at the top of quotes and invoices). PREPARED, NOT APPLIED.
-- Read docs/business-details/README.md first. One transaction. Same pattern as docs/us-region (organization_region).
--
-- New: table public.organization_business_details (one row per company that has saved its details; no row = nothing
--      saved, and the app falls back to the company's name with no address, as it does before this SQL), and two
--      functions:
--        organization_business_details_get(uuid)              -> jsonb  any active member of the company (reads)
--        organization_business_details_set(uuid, text, text)  -> jsonb  owner or admin only (writes + audit row)
-- People never read or write the table directly: RLS on, no policies, no grants to anon or authenticated. The functions
-- are SECURITY DEFINER with search_path '', the Phase 25 two-step guard line (require_aal2_if_enrolled), and explicit
-- membership checks; only authenticated may call them, never anon.
-- Demo read-only: the a0_demo_readonly_guard trigger on the new table, and organization_business_details_set refuses a
-- listed demo user before writing (as organization_region_set does). The row is deleted with its company.
-- Nothing else changes: no existing table, column, function, policy or grant. Quotes and invoices keep their own copy
-- in company_name / company_address; this table only fills NEW documents in the browser.
--
-- Production facts (21 Dec 2026, read read-only by the owner's assistant): 168 tables in public, md5 of the names sorted
-- and joined with ',' = f296a4ad30af4e33a80251fee5819aa9 (docs/us-region, docs/public-ai-help and docs/leads-ai-spend
-- applied); md5(prosrc) of require_aal2_if_enrolled() = 10b2ae7bd2f9a94ea20598f19b8aebf2 and of demo_readonly_guard()
-- = 087b5fe2695b95b8ba2ba6eb195ba995; the columns checked below. THE OWNER'S ASSISTANT RE-VERIFIES THESE BEFORE
-- APPLYING; anything else: refused. Rollback: rollback.sql.
-- =====================================================================================================================
BEGIN;

DO $$
DECLARE v text;
BEGIN
  IF to_regclass('public.organization_business_details') IS NOT NULL
     OR to_regprocedure('public.organization_business_details_get(uuid)') IS NOT NULL
     OR to_regprocedure('public.organization_business_details_set(uuid,text,text)') IS NOT NULL THEN
    RAISE EXCEPTION 'organization_business_details already exists (applied twice?)';
  END IF;
  IF (SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p')) <> 168
     OR (SELECT md5(string_agg(relname, ',' ORDER BY relname)) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p'))
        IS DISTINCT FROM 'f296a4ad30af4e33a80251fee5819aa9' THEN
    RAISE EXCEPTION 'the tables in public differ from production as read on 21 Dec 2026 (168 tables)';
  END IF;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = to_regprocedure('public.require_aal2_if_enrolled()')) IS DISTINCT FROM '10b2ae7bd2f9a94ea20598f19b8aebf2' THEN
    RAISE EXCEPTION 'require_aal2_if_enrolled() differs from the body this was written against (or is missing)';
  END IF;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = to_regprocedure('public.demo_readonly_guard()')) IS DISTINCT FROM '087b5fe2695b95b8ba2ba6eb195ba995' THEN
    RAISE EXCEPTION 'demo_readonly_guard() differs from the body this was written against (or is missing)';
  END IF;
  SELECT string_agg(c.relname || '.' || a.attname || ':' || format_type(a.atttypid, a.atttypmod), ',' ORDER BY c.relname, a.attname) INTO v
    FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
   WHERE c.relnamespace = 'public'::regnamespace AND NOT a.attisdropped AND a.attnum > 0
     AND ((c.relname = 'organization_members' AND a.attname IN ('organization_id', 'user_id', 'role', 'is_active'))
       OR (c.relname = 'organizations' AND a.attname IN ('id', 'closed_at'))
       OR (c.relname = 'demo_readonly_users' AND a.attname = 'user_id')
       OR (c.relname = 'audit_logs' AND a.attname IN ('user_id', 'action', 'resource_type', 'resource_id', 'details')));
  IF v IS DISTINCT FROM 'audit_logs.action:text,audit_logs.details:jsonb,audit_logs.resource_id:text,audit_logs.resource_type:text,audit_logs.user_id:uuid,'
     || 'demo_readonly_users.user_id:uuid,organization_members.is_active:boolean,organization_members.organization_id:uuid,organization_members.role:text,'
     || 'organization_members.user_id:uuid,organizations.closed_at:timestamp with time zone,organizations.id:uuid' THEN
    RAISE EXCEPTION 'the columns this reads differ from what it was written against (%)', v;
  END IF;
END $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. The table. Both values are trimmed by the setter; an empty value is stored as NULL ("not saved").
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE public.organization_business_details (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  business_name text,
  business_address text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT obd_name CHECK (business_name IS NULL OR (char_length(business_name) BETWEEN 1 AND 120 AND business_name = btrim(business_name))),
  CONSTRAINT obd_address CHECK (business_address IS NULL OR (char_length(business_address) BETWEEN 1 AND 500 AND business_address = btrim(business_address)))
);
COMMENT ON TABLE public.organization_business_details IS 'Per company: the business name and address that fill NEW quotes and invoices (each document keeps its own copy). Read and written only through organization_business_details_get / organization_business_details_set.';

ALTER TABLE public.organization_business_details ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organization_business_details FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.organization_business_details TO service_role;
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR UPDATE OR DELETE ON public.organization_business_details FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Read: any active member of an open company. No row: both values null, is_set false.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.organization_business_details_get(p_organization_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE r public.organization_business_details; v_role text;
BEGIN
  PERFORM public.require_aal2_if_enrolled();
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'BUSINESS_DETAILS_NOT_SIGNED_IN' USING ERRCODE = '42501'; END IF;
  SELECT m.role INTO v_role FROM public.organization_members m JOIN public.organizations o ON o.id = m.organization_id
   WHERE m.organization_id = p_organization_id AND m.user_id = auth.uid() AND m.is_active AND o.closed_at IS NULL;
  IF v_role IS NULL THEN RAISE EXCEPTION 'BUSINESS_DETAILS_NOT_MEMBER' USING ERRCODE = '42501'; END IF;
  SELECT * INTO r FROM public.organization_business_details x WHERE x.organization_id = p_organization_id;
  RETURN jsonb_build_object(
    'business_name', r.business_name,
    'business_address', r.business_address,
    'is_set', r.organization_id IS NOT NULL,
    'updated_at', r.updated_at,
    'can_manage', v_role IN ('owner', 'admin') AND NOT EXISTS (SELECT 1 FROM public.demo_readonly_users d WHERE d.user_id = auth.uid()));
END;
$function$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Write: owner or admin of an open company (the organization_region_set check), never a view-only demo user. Trims
--    both values; empty = cleared; name at most 120 characters, address at most 500. An audit row only when something
--    changes (the lengths, not the text). Returns the same answer as organization_business_details_get.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.organization_business_details_set(p_organization_id uuid, p_business_name text, p_business_address text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_old public.organization_business_details; v_name text; v_address text;
BEGIN
  PERFORM public.require_aal2_if_enrolled();
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'BUSINESS_DETAILS_NOT_SIGNED_IN' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.demo_readonly_users d WHERE d.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'This is a demo account. It is view only.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.organization_members m JOIN public.organizations o ON o.id = m.organization_id
                  WHERE m.organization_id = p_organization_id AND m.user_id = auth.uid() AND m.is_active AND m.role IN ('owner', 'admin') AND o.closed_at IS NULL) THEN
    RAISE EXCEPTION 'BUSINESS_DETAILS_NOT_ALLOWED' USING ERRCODE = '42501';
  END IF;
  -- Trim spaces and blank lines at both ends; Windows line endings become plain ones.
  v_name := NULLIF(btrim(replace(COALESCE(p_business_name, ''), E'\r', ''), E' \t\n'), '');
  v_address := NULLIF(btrim(replace(COALESCE(p_business_address, ''), E'\r', ''), E' \t\n'), '');
  IF (v_name IS NOT NULL AND (char_length(v_name) > 120 OR v_name ~ E'[\\n\\t]'))
     OR (v_address IS NOT NULL AND char_length(v_address) > 500) THEN
    RAISE EXCEPTION 'BUSINESS_DETAILS_BAD_REQUEST' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_old FROM public.organization_business_details x WHERE x.organization_id = p_organization_id FOR UPDATE;
  IF v_old.organization_id IS NOT NULL AND v_old.business_name IS NOT DISTINCT FROM v_name AND v_old.business_address IS NOT DISTINCT FROM v_address THEN
    RETURN public.organization_business_details_get(p_organization_id); -- no real change: nothing written, no audit row
  END IF;
  INSERT INTO public.organization_business_details AS cur (organization_id, business_name, business_address, created_at, updated_at, updated_by)
  VALUES (p_organization_id, v_name, v_address, now(), now(), auth.uid())
  ON CONFLICT (organization_id) DO UPDATE SET business_name = EXCLUDED.business_name, business_address = EXCLUDED.business_address,
    updated_at = now(), updated_by = auth.uid();
  INSERT INTO public.audit_logs (user_id, action, resource_type, resource_id, details)
  VALUES (auth.uid(), 'organization.business_details_set', 'organization_business_details', p_organization_id::text,
          jsonb_build_object('organization_id', p_organization_id, 'name_length', char_length(v_name), 'address_length', char_length(v_address),
                             'first_save', v_old.organization_id IS NULL));
  RETURN public.organization_business_details_get(p_organization_id);
END;
$function$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['organization_business_details_get(uuid)', 'organization_business_details_set(uuid,text,text)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, service_role', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', f);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE 'organization_business_details_%'
              AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
                   OR NOT p.prosecdef OR NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c = 'search_path=""'))) THEN
    RAISE EXCEPTION 'function privilege check failed';
  END IF;
  IF has_table_privilege('anon', 'public.organization_business_details', 'SELECT') OR has_table_privilege('authenticated', 'public.organization_business_details', 'SELECT')
     OR has_table_privilege('authenticated', 'public.organization_business_details', 'INSERT') OR has_table_privilege('authenticated', 'public.organization_business_details', 'UPDATE')
     OR NOT has_table_privilege('service_role', 'public.organization_business_details', 'INSERT')
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'organization_business_details')
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.organization_business_details'::regclass) THEN
    RAISE EXCEPTION 'organization_business_details privilege check failed';
  END IF;
END $$;

COMMIT;
