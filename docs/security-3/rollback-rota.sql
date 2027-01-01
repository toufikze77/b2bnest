-- docs/security-3 B2 rollback: puts back the production policies read on 1 Jan 2027 (verbatim) and removes the helpers.
BEGIN;
DROP POLICY IF EXISTS rota_employees_select_managers ON public.rota_employees;
DROP POLICY IF EXISTS rota_employees_select_org_members ON public.rota_employees;
CREATE POLICY rota_employees_select_org_members ON public.rota_employees FOR SELECT TO authenticated
  USING (user_is_organization_member(organization_id, auth.uid()));
DROP POLICY IF EXISTS rota_shifts_select_manager_or_own ON public.rota_shifts;
DROP POLICY IF EXISTS rota_shifts_select_org_members ON public.rota_shifts;
CREATE POLICY rota_shifts_select_org_members ON public.rota_shifts FOR SELECT TO authenticated
  USING (user_is_organization_member(organization_id, auth.uid()));
DROP POLICY IF EXISTS rlr_select_own_or_manager ON public.rota_leave_requests;
CREATE POLICY rlr_select_own_or_manager ON public.rota_leave_requests FOR SELECT TO authenticated
  USING (user_is_organization_admin(company_id, (SELECT auth.uid())) OR (requester_user_id = (SELECT auth.uid()))
         OR (EXISTS (SELECT 1 FROM rota_employees e WHERE e.id = rota_leave_requests.employee_id
                     AND e.user_id = (SELECT auth.uid()) AND user_is_organization_member(e.organization_id, (SELECT auth.uid())))));
DROP POLICY IF EXISTS rla_select_own_or_manager ON public.rota_leave_allowances;
CREATE POLICY rla_select_own_or_manager ON public.rota_leave_allowances FOR SELECT TO authenticated
  USING (user_is_organization_admin(company_id, (SELECT auth.uid()))
         OR (EXISTS (SELECT 1 FROM rota_employees e WHERE e.id = rota_leave_allowances.employee_id
                     AND e.user_id = (SELECT auth.uid()) AND user_is_organization_member(e.organization_id, (SELECT auth.uid())))));
GRANT SELECT ON public.rota_employees, public.rota_shifts TO anon; -- production had this grant (RLS refused anon anyway)
DROP FUNCTION IF EXISTS public.rota_my_employee(uuid);
DROP FUNCTION IF EXISTS public.rota_employee_is_self(uuid, uuid, uuid);
DROP FUNCTION IF EXISTS public.rota_is_manager(uuid, uuid);
COMMIT;
