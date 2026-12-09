-- =====================================================================================================================
-- Region per company (UK / US / other) and the US sales tax setting. PREPARED, NOT APPLIED.
-- Read docs/us-region/README.md first. One transaction.
--
-- New: table public.organization_region (one row per company that has chosen; NO row = United Kingdom, which is how
--      every company behaves today, so nobody is switched), and two functions:
--        organization_region_get(uuid)  -> jsonb  any active member of the company (reads)
--        organization_region_set(uuid, text, text, numeric, boolean) -> jsonb  owner or admin only (writes + audit row)
-- People never read or write the table directly: RLS on, no policies, no grants to anon or authenticated. The functions
-- are SECURITY DEFINER with search_path '', the Phase 25 two-step guard line, and explicit membership checks.
-- Demo read-only: the a0_demo_readonly_guard trigger on the new table, and organization_region_set refuses a listed
-- demo user before writing. The row is deleted with its company (ON DELETE CASCADE).
-- Nothing else changes: no existing table, column, function, policy or grant.
--
-- Production facts (9 Dec 2026, read read-only by the owner's assistant): 162 tables in public, md5 of the names sorted
-- and joined with ',' = fd0ffb7473e6983da13b4b9542bc23a6; md5(prosrc) of require_aal2_if_enrolled() =
-- 10b2ae7bd2f9a94ea20598f19b8aebf2 and of demo_readonly_guard() = 087b5fe2695b95b8ba2ba6eb195ba995; the columns checked
-- below. THE OWNER'S ASSISTANT RE-VERIFIES THESE BEFORE APPLYING; anything else: refused. Rollback: rollback.sql.
-- =====================================================================================================================
BEGIN;

DO $$
DECLARE v text;
BEGIN
  IF to_regclass('public.organization_region') IS NOT NULL OR to_regprocedure('public.organization_region_get(uuid)') IS NOT NULL
     OR to_regprocedure('public.organization_region_set(uuid,text,text,numeric,boolean)') IS NOT NULL THEN
    RAISE EXCEPTION 'organization_region already exists (applied twice?)';
  END IF;
  IF (SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p')) <> 162
     OR (SELECT md5(string_agg(relname, ',' ORDER BY relname)) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p'))
        IS DISTINCT FROM 'fd0ffb7473e6983da13b4b9542bc23a6' THEN
    RAISE EXCEPTION 'the tables in public differ from production as read on 9 Dec 2026 (162 tables)';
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
-- 1. The table. us_state / us_local_rate only for US; the local rate is what the user typed (0 to 15%, 3 decimals).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE public.organization_region (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  country_code text NOT NULL,
  us_state text,
  us_local_rate numeric(6,3) NOT NULL DEFAULT 0,
  sales_tax_default boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT orr_country CHECK (country_code IN ('GB', 'US', 'OTHER')),
  CONSTRAINT orr_state CHECK (us_state IS NULL OR (country_code = 'US' AND us_state ~ '^[A-Z]{2}$')),
  CONSTRAINT orr_local_rate CHECK (us_local_rate BETWEEN 0 AND 15 AND (country_code = 'US' OR us_local_rate = 0))
);
COMMENT ON TABLE public.organization_region IS 'Per company: country (GB, US, OTHER) and the US sales tax setting (state, local rate typed by the user, default on new documents). No row = GB. Read and written only through organization_region_get / organization_region_set.';

ALTER TABLE public.organization_region ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organization_region FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.organization_region TO service_role;
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR UPDATE OR DELETE ON public.organization_region FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Read: any active member of an open company. No row: GB, is_set false.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.organization_region_get(p_org uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE r public.organization_region; v_role text;
BEGIN
  PERFORM public.require_aal2_if_enrolled();
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'REGION_NOT_SIGNED_IN' USING ERRCODE = '42501'; END IF;
  SELECT m.role INTO v_role FROM public.organization_members m JOIN public.organizations o ON o.id = m.organization_id
   WHERE m.organization_id = p_org AND m.user_id = auth.uid() AND m.is_active AND o.closed_at IS NULL;
  IF v_role IS NULL THEN RAISE EXCEPTION 'REGION_NOT_MEMBER' USING ERRCODE = '42501'; END IF;
  SELECT * INTO r FROM public.organization_region x WHERE x.organization_id = p_org;
  RETURN jsonb_build_object(
    'country_code', COALESCE(r.country_code, 'GB'),
    'us_state', r.us_state,
    'us_local_rate', COALESCE(r.us_local_rate, 0),
    'sales_tax_default', COALESCE(r.sales_tax_default, true),
    'is_set', r.organization_id IS NOT NULL,
    'updated_at', r.updated_at,
    'can_manage', v_role IN ('owner', 'admin') AND NOT EXISTS (SELECT 1 FROM public.demo_readonly_users d WHERE d.user_id = auth.uid()));
END;
$function$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Write: owner or admin of an open company, never a view-only demo user. Validates every value; writes an audit row
--    only when something changes. Returns the same answer as organization_region_get.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.organization_region_set(p_org uuid, p_country text, p_us_state text DEFAULT NULL, p_us_local_rate numeric DEFAULT 0, p_sales_tax_default boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_old public.organization_region; v_state text; v_rate numeric;
BEGIN
  PERFORM public.require_aal2_if_enrolled();
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'REGION_NOT_SIGNED_IN' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.demo_readonly_users d WHERE d.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'This is a demo account. It is view only.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.organization_members m JOIN public.organizations o ON o.id = m.organization_id
                  WHERE m.organization_id = p_org AND m.user_id = auth.uid() AND m.is_active AND m.role IN ('owner', 'admin') AND o.closed_at IS NULL) THEN
    RAISE EXCEPTION 'REGION_NOT_ALLOWED' USING ERRCODE = '42501';
  END IF;
  IF p_country IS NULL OR p_country NOT IN ('GB', 'US', 'OTHER') OR p_sales_tax_default IS NULL THEN
    RAISE EXCEPTION 'REGION_BAD_REQUEST' USING ERRCODE = '22023';
  END IF;
  v_state := CASE WHEN p_country = 'US' THEN NULLIF(upper(btrim(COALESCE(p_us_state, ''))), '') END;
  v_rate := CASE WHEN p_country = 'US' THEN COALESCE(p_us_local_rate, 0) ELSE 0 END;
  IF (v_state IS NOT NULL AND v_state !~ '^[A-Z]{2}$') OR v_rate < 0 OR v_rate > 15 OR v_rate <> round(v_rate, 3) THEN
    RAISE EXCEPTION 'REGION_BAD_REQUEST' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_old FROM public.organization_region x WHERE x.organization_id = p_org FOR UPDATE;
  IF v_old.organization_id IS NOT NULL AND v_old.country_code = p_country AND v_old.us_state IS NOT DISTINCT FROM v_state
     AND v_old.us_local_rate = v_rate AND v_old.sales_tax_default = p_sales_tax_default THEN
    RETURN public.organization_region_get(p_org); -- no real change: nothing written, no audit row
  END IF;
  INSERT INTO public.organization_region AS cur (organization_id, country_code, us_state, us_local_rate, sales_tax_default, updated_at, updated_by)
  VALUES (p_org, p_country, v_state, v_rate, p_sales_tax_default, now(), auth.uid())
  ON CONFLICT (organization_id) DO UPDATE SET country_code = EXCLUDED.country_code, us_state = EXCLUDED.us_state,
    us_local_rate = EXCLUDED.us_local_rate, sales_tax_default = EXCLUDED.sales_tax_default, updated_at = now(), updated_by = auth.uid();
  INSERT INTO public.audit_logs (user_id, action, resource_type, resource_id, details)
  VALUES (auth.uid(), 'organization.region_set', 'organization_region', p_org::text,
          jsonb_build_object('organization_id', p_org, 'country_code', p_country, 'us_state', v_state, 'us_local_rate', v_rate,
                             'sales_tax_default', p_sales_tax_default, 'previous_country_code', v_old.country_code));
  RETURN public.organization_region_get(p_org);
END;
$function$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['organization_region_get(uuid)', 'organization_region_set(uuid,text,text,numeric,boolean)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, service_role', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', f);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE 'organization_region_%'
              AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
                   OR NOT p.prosecdef OR NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c = 'search_path=""'))) THEN
    RAISE EXCEPTION 'function privilege check failed';
  END IF;
  IF has_table_privilege('anon', 'public.organization_region', 'SELECT') OR has_table_privilege('authenticated', 'public.organization_region', 'SELECT')
     OR has_table_privilege('authenticated', 'public.organization_region', 'INSERT') OR has_table_privilege('authenticated', 'public.organization_region', 'UPDATE')
     OR NOT has_table_privilege('service_role', 'public.organization_region', 'INSERT')
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'organization_region')
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.organization_region'::regclass) THEN
    RAISE EXCEPTION 'organization_region privilege check failed';
  END IF;
END $$;

COMMIT;
