-- =====================================================================================================================
-- VAT registration number on UK quotes and invoices. PREPARED, NOT APPLIED. Read docs/vat-number/README.md first.
-- One transaction. Builds on docs/business-details (applied in production).
--
-- New:
--   * organization_business_details.vat_number   the company's saved number (fills NEW documents)
--   * invoices.company_vat_number                each invoice's own copy (printed in the seller block)
--   * quotes.company_vat_number                  each quote's own copy (printed only when the quote shows VAT)
--   All three: NULL or 'GB' followed by 9 or 12 digits, upper case, no spaces. Existing rows stay NULL, so every
--   document already saved prints exactly as before.
--   * organization_business_details_get(uuid): the same checks and answer as before, plus the key 'vat_number'.
--   * organization_business_details_set(uuid, text, text, text): NEW, alongside the unchanged 3-argument version.
--     Same checks (two-step guard, owner or admin of an open company, never the demo account), plus the VAT number:
--     trimmed, spaces removed, upper case, 'GB' added in front of 9 or 12 digits; anything else is refused with
--     BUSINESS_DETAILS_BAD_VAT_NUMBER. The audit row records whether a number is saved, never the number.
-- Not changed: hmrc_settings (its vat_number stays per person and is not read here), every policy and grant on
-- invoices and quotes, organization_business_details_set(uuid, text, text) (it keeps the saved VAT number as it is).
-- The format check is only a format check: nothing here asks HMRC whether the number is real.
--
-- Production facts (23 Dec 2026, read read-only by the owner's assistant):
--   md5(prosrc) organization_business_details_get(uuid)            = f838e466a1609fbba7bec7fd41a9a4bb
--   md5(prosrc) organization_business_details_set(uuid,text,text)  = 491a0ce5991947459d146ffb0accfbe2 (the
--     docs/business-details body without its two comment lines; that body itself, a2e137c4c47dc2b8673e677341ff75f7,
--     is also accepted)
--   md5(prosrc) require_aal2_if_enrolled() = 10b2ae7bd2f9a94ea20598f19b8aebf2; demo_readonly_guard() = 087b5fe2695b95b8ba2ba6eb195ba995
--   organization_business_details columns as checked below; invoices and quotes have company_name and company_address
--   and no company_vat_number. THE OWNER'S ASSISTANT RE-VERIFIES THESE BEFORE APPLYING; anything else: refused.
-- Rollback: rollback.sql (removes the three columns and the new function, and restores the previous get).
-- =====================================================================================================================
BEGIN;

DO $$
DECLARE v text;
BEGIN
  IF to_regprocedure('public.organization_business_details_set(uuid,text,text,text)') IS NOT NULL
     OR EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid IN (to_regclass('public.organization_business_details'), to_regclass('public.invoices'), to_regclass('public.quotes'))
                 AND attname IN ('vat_number', 'company_vat_number') AND NOT attisdropped) THEN
    RAISE EXCEPTION 'the VAT number columns or function already exist (applied twice?)';
  END IF;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = to_regprocedure('public.organization_business_details_get(uuid)')) IS DISTINCT FROM 'f838e466a1609fbba7bec7fd41a9a4bb' THEN
    RAISE EXCEPTION 'organization_business_details_get(uuid) differs from the body this was written against (or is missing)';
  END IF;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = to_regprocedure('public.organization_business_details_set(uuid,text,text)'))
     NOT IN ('491a0ce5991947459d146ffb0accfbe2', 'a2e137c4c47dc2b8673e677341ff75f7') THEN
    RAISE EXCEPTION 'organization_business_details_set(uuid,text,text) differs from the body this was written against (or is missing)';
  END IF;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = to_regprocedure('public.require_aal2_if_enrolled()')) IS DISTINCT FROM '10b2ae7bd2f9a94ea20598f19b8aebf2' THEN
    RAISE EXCEPTION 'require_aal2_if_enrolled() differs from the body this was written against (or is missing)';
  END IF;
  SELECT string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod), ',' ORDER BY a.attnum) INTO v
    FROM pg_attribute a WHERE a.attrelid = to_regclass('public.organization_business_details') AND a.attnum > 0 AND NOT a.attisdropped;
  IF v IS DISTINCT FROM 'organization_id:uuid,business_name:text,business_address:text,created_at:timestamp with time zone,updated_at:timestamp with time zone,updated_by:uuid' THEN
    RAISE EXCEPTION 'organization_business_details columns differ from what this was written against (%)', v;
  END IF;
  SELECT string_agg(c.relname || '.' || a.attname || ':' || format_type(a.atttypid, a.atttypmod), ',' ORDER BY c.relname, a.attname) INTO v
    FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
   WHERE c.relnamespace = 'public'::regnamespace AND c.relname IN ('invoices', 'quotes') AND a.attname IN ('company_name', 'company_address') AND NOT a.attisdropped;
  IF v IS DISTINCT FROM 'invoices.company_address:text,invoices.company_name:text,quotes.company_address:text,quotes.company_name:text' THEN
    RAISE EXCEPTION 'invoices / quotes seller columns differ from what this was written against (%)', v;
  END IF;
END $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. The columns. One format everywhere: GB + 9 digits (standard) or GB + 12 digits (branch traders).
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.organization_business_details ADD COLUMN vat_number text
  CONSTRAINT obd_vat_number CHECK (vat_number IS NULL OR vat_number ~ '^GB([0-9]{9}|[0-9]{12})$');
ALTER TABLE public.invoices ADD COLUMN company_vat_number text
  CONSTRAINT invoices_company_vat_number CHECK (company_vat_number IS NULL OR company_vat_number ~ '^GB([0-9]{9}|[0-9]{12})$');
ALTER TABLE public.quotes ADD COLUMN company_vat_number text
  CONSTRAINT quotes_company_vat_number CHECK (company_vat_number IS NULL OR company_vat_number ~ '^GB([0-9]{9}|[0-9]{12})$');
COMMENT ON COLUMN public.organization_business_details.vat_number IS 'The company''s UK VAT registration number (GB + 9 or 12 digits). Fills NEW quotes and invoices. Format checked only, never verified with HMRC.';
COMMENT ON COLUMN public.invoices.company_vat_number IS 'The seller''s VAT registration number printed on this invoice (its own copy).';
COMMENT ON COLUMN public.quotes.company_vat_number IS 'The seller''s VAT registration number for this quote (its own copy; printed only when the quote shows VAT).';

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Read: exactly as before, plus 'vat_number'.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.organization_business_details_get(p_organization_id uuid)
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
    'vat_number', r.vat_number,
    'is_set', r.organization_id IS NOT NULL,
    'updated_at', r.updated_at,
    'can_manage', v_role IN ('owner', 'admin') AND NOT EXISTS (SELECT 1 FROM public.demo_readonly_users d WHERE d.user_id = auth.uid()));
END;
$function$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Write, with the VAT number. The 3-argument version stays as it is (and keeps a saved number untouched).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.organization_business_details_set(p_organization_id uuid, p_business_name text, p_business_address text, p_vat_number text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_old public.organization_business_details; v_name text; v_address text; v_vat text;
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
  v_name := NULLIF(btrim(replace(COALESCE(p_business_name, ''), E'\r', ''), E' \t\n'), '');
  v_address := NULLIF(btrim(replace(COALESCE(p_business_address, ''), E'\r', ''), E' \t\n'), '');
  IF (v_name IS NOT NULL AND (char_length(v_name) > 120 OR v_name ~ E'[\\n\\t]'))
     OR (v_address IS NOT NULL AND char_length(v_address) > 500) THEN
    RAISE EXCEPTION 'BUSINESS_DETAILS_BAD_REQUEST' USING ERRCODE = '22023';
  END IF;
  -- The VAT number: spaces removed, upper case; 9 or 12 digits get 'GB' in front. Empty = no number.
  v_vat := NULLIF(upper(regexp_replace(COALESCE(p_vat_number, ''), '\s', '', 'g')), '');
  IF v_vat ~ '^([0-9]{9}|[0-9]{12})$' THEN v_vat := 'GB' || v_vat; END IF;
  IF v_vat IS NOT NULL AND v_vat !~ '^GB([0-9]{9}|[0-9]{12})$' THEN
    RAISE EXCEPTION 'BUSINESS_DETAILS_BAD_VAT_NUMBER' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_old FROM public.organization_business_details x WHERE x.organization_id = p_organization_id FOR UPDATE;
  IF v_old.organization_id IS NOT NULL AND v_old.business_name IS NOT DISTINCT FROM v_name AND v_old.business_address IS NOT DISTINCT FROM v_address
     AND v_old.vat_number IS NOT DISTINCT FROM v_vat THEN
    RETURN public.organization_business_details_get(p_organization_id); -- no real change: nothing written, no audit row
  END IF;
  INSERT INTO public.organization_business_details AS cur (organization_id, business_name, business_address, vat_number, created_at, updated_at, updated_by)
  VALUES (p_organization_id, v_name, v_address, v_vat, now(), now(), auth.uid())
  ON CONFLICT (organization_id) DO UPDATE SET business_name = EXCLUDED.business_name, business_address = EXCLUDED.business_address,
    vat_number = EXCLUDED.vat_number, updated_at = now(), updated_by = auth.uid();
  INSERT INTO public.audit_logs (user_id, action, resource_type, resource_id, details)
  VALUES (auth.uid(), 'organization.business_details_set', 'organization_business_details', p_organization_id::text,
          jsonb_build_object('organization_id', p_organization_id, 'name_length', char_length(v_name), 'address_length', char_length(v_address),
                             'vat_number_set', v_vat IS NOT NULL, 'vat_number_changed', v_old.vat_number IS DISTINCT FROM v_vat,
                             'first_save', v_old.organization_id IS NULL));
  RETURN public.organization_business_details_get(p_organization_id);
END;
$function$;

DO $$
DECLARE f text;
BEGIN
  REVOKE ALL ON FUNCTION public.organization_business_details_set(uuid, text, text, text) FROM PUBLIC, anon, service_role;
  GRANT EXECUTE ON FUNCTION public.organization_business_details_set(uuid, text, text, text) TO authenticated;
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE 'organization_business_details_%'
              AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
                   OR NOT p.prosecdef OR NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c = 'search_path=""'))) THEN
    RAISE EXCEPTION 'function privilege check failed';
  END IF;
  IF (SELECT count(*) FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE 'organization_business_details_%') <> 3 THEN
    RAISE EXCEPTION 'expected exactly three organization_business_details functions';
  END IF;
  IF has_table_privilege('authenticated', 'public.organization_business_details', 'SELECT')
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'organization_business_details') THEN
    RAISE EXCEPTION 'organization_business_details privilege check failed';
  END IF;
END $$;

COMMIT;
