-- =====================================================================================================================
-- VAT number rollback (docs/vat-number/proposal.sql). Drops the 4-argument organization_business_details_set, restores
-- organization_business_details_get to its docs/business-details body (no 'vat_number' key), and drops the three
-- columns. SAVED VAT NUMBERS ARE LOST, on the company and on every quote and invoice that copied one: those documents
-- then print without the VAT line. Run the backup query in README.md first. Audit rows stay in audit_logs.
-- =====================================================================================================================
BEGIN;
DO $$
BEGIN
  IF to_regprocedure('public.organization_business_details_set(uuid,text,text,text)') IS NULL THEN
    RAISE EXCEPTION 'organization_business_details_set(uuid,text,text,text) does not exist (not applied?)';
  END IF;
END $$;
DROP FUNCTION public.organization_business_details_set(uuid, text, text, text);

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
    'is_set', r.organization_id IS NOT NULL,
    'updated_at', r.updated_at,
    'can_manage', v_role IN ('owner', 'admin') AND NOT EXISTS (SELECT 1 FROM public.demo_readonly_users d WHERE d.user_id = auth.uid()));
END;
$function$;

ALTER TABLE public.quotes DROP COLUMN company_vat_number;
ALTER TABLE public.invoices DROP COLUMN company_vat_number;
ALTER TABLE public.organization_business_details DROP COLUMN vat_number;

DO $$
BEGIN
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = to_regprocedure('public.organization_business_details_get(uuid)')) IS DISTINCT FROM 'f838e466a1609fbba7bec7fd41a9a4bb' THEN
    RAISE EXCEPTION 'organization_business_details_get(uuid) was not restored to its previous body';
  END IF;
END $$;
COMMIT;
