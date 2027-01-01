-- docs/security-3 B2: rota pay rates and shifts. PROPOSAL, NOT APPLIED. The owner applies it.
-- Production read on 1 Jan 2027: rota_employees_select_org_members and rota_shifts_select_org_members let every active
-- member read the whole table, pay_rate_pence and contracted_hours included.
-- After this:
--   rota_employees: SELECT only for the company's owner, admin or manager. A member reads their own row through
--     public.rota_my_employee(org), which returns no pay or hours columns.
--   rota_shifts: SELECT for owner, admin or manager; a member sees only shifts on their own linked employee row
--     (draft and published: there is no existing "published only" rule for members; see README).
--   Leave policies that looked up rota_employees inside the policy now use a SECURITY DEFINER helper, so members keep
--     seeing their own holiday requests and allowances.
--   Writes are unchanged (owner/admin, plus the demo guard trigger).
-- Idempotent: safe to run twice.
BEGIN;

-- Owner, admin or manager of the company, active.
CREATE OR REPLACE FUNCTION public.rota_is_manager(p_org uuid, p_uid uuid DEFAULT auth.uid())
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT p_org IS NOT NULL AND p_uid IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.organization_members om
     WHERE om.organization_id = p_org AND om.user_id = p_uid
       AND om.role IN ('owner', 'admin', 'manager') AND om.is_active = true);
$$;

-- The employee row is linked to this user, belongs to p_org, and the user is an active member of p_org.
CREATE OR REPLACE FUNCTION public.rota_employee_is_self(p_employee uuid, p_org uuid, p_uid uuid DEFAULT auth.uid())
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT p_uid IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.rota_employees e
     WHERE e.id = p_employee AND e.organization_id = p_org AND e.user_id = p_uid)
    AND public.user_is_organization_member(p_org, p_uid);
$$;

-- A member's own employee row, without pay or hours.
CREATE OR REPLACE FUNCTION public.rota_my_employee(p_org uuid)
RETURNS TABLE(id uuid, organization_id uuid, user_id uuid, full_name text, email text, job_title text, color text, is_active boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  PERFORM public.require_aal2_if_enrolled();
  IF uid IS NULL THEN RAISE EXCEPTION 'AUTHENTICATION_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF NOT public.user_is_organization_member(p_org, uid) THEN RETURN; END IF;
  RETURN QUERY SELECT e.id, e.organization_id, e.user_id, e.full_name, e.email, e.job_title, e.color, e.is_active
    FROM public.rota_employees e WHERE e.organization_id = p_org AND e.user_id = uid LIMIT 1;
END $$;

REVOKE ALL ON FUNCTION public.rota_is_manager(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rota_employee_is_self(uuid, uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rota_my_employee(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rota_is_manager(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rota_employee_is_self(uuid, uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rota_my_employee(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS rota_employees_select_org_members ON public.rota_employees;
DROP POLICY IF EXISTS rota_employees_select_managers ON public.rota_employees;
CREATE POLICY rota_employees_select_managers ON public.rota_employees FOR SELECT TO authenticated
  USING (public.rota_is_manager(organization_id, (SELECT auth.uid())));

DROP POLICY IF EXISTS rota_shifts_select_org_members ON public.rota_shifts;
DROP POLICY IF EXISTS rota_shifts_select_manager_or_own ON public.rota_shifts;
CREATE POLICY rota_shifts_select_manager_or_own ON public.rota_shifts FOR SELECT TO authenticated
  USING (public.rota_is_manager(organization_id, (SELECT auth.uid()))
         OR public.rota_employee_is_self(employee_id, organization_id, (SELECT auth.uid())));

-- Same rule as before; the employee lookup moves into the helper (the old inline lookup ran under the member's RLS).
DROP POLICY IF EXISTS rlr_select_own_or_manager ON public.rota_leave_requests;
CREATE POLICY rlr_select_own_or_manager ON public.rota_leave_requests FOR SELECT TO authenticated
  USING (public.user_is_organization_admin(company_id, (SELECT auth.uid()))
         OR requester_user_id = (SELECT auth.uid())
         OR public.rota_employee_is_self(employee_id, company_id, (SELECT auth.uid())));
DROP POLICY IF EXISTS rla_select_own_or_manager ON public.rota_leave_allowances;
CREATE POLICY rla_select_own_or_manager ON public.rota_leave_allowances FOR SELECT TO authenticated
  USING (public.user_is_organization_admin(company_id, (SELECT auth.uid()))
         OR public.rota_employee_is_self(employee_id, company_id, (SELECT auth.uid())));

-- Nobody signed out reads these tables (RLS already refused; this removes the grant as well).
REVOKE ALL ON public.rota_employees, public.rota_shifts FROM anon;

COMMIT;
