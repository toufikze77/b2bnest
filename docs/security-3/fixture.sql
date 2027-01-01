-- docs/security-3 local fixture (DISPOSABLE cluster only, run-test.sh). Never run against production.
-- Tables, columns, grants, triggers, policies and helper functions mirror production as read on 1 Jan 2027.
-- Helpers are copied verbatim, except leave_access_ok(), which here returns true: its real body checks the plan or
-- trial through _access_state_for(), which is not under test (and is unchanged by the proposals).
\set ON_ERROR_STOP 1
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claims', true)::json->>'sub','')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims', true),''),'{}')::jsonb $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claims', true)::json->>'role','') $$;
CREATE TABLE auth.mfa_factors(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, status text);
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO anon, authenticated, service_role;

CREATE TYPE public.app_role AS ENUM ('owner','admin','moderator','user','manager','super_admin');
CREATE TABLE public.organizations(id uuid PRIMARY KEY, name text NOT NULL);
CREATE TABLE public.profiles(id uuid PRIMARY KEY);
CREATE TABLE public.organization_members(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid REFERENCES public.organizations(id),
  user_id uuid, role text DEFAULT 'member' CHECK (role = ANY (ARRAY['owner','admin','manager','member'])), is_active bool DEFAULT true,
  UNIQUE (organization_id, user_id));
CREATE TABLE public.user_roles(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, role public.app_role);
CREATE TABLE public.demo_readonly_users(user_id uuid PRIMARY KEY);

CREATE FUNCTION public.user_is_organization_member(org_id uuid, check_user_id uuid DEFAULT auth.uid()) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.organization_members om WHERE om.organization_id = org_id AND om.user_id = check_user_id AND om.is_active = true); $$;
CREATE FUNCTION public.user_is_organization_admin(org_id uuid, check_user_id uuid DEFAULT auth.uid()) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.organization_members om WHERE om.organization_id = org_id AND om.user_id = check_user_id
    AND om.role IN ('owner', 'admin') AND om.is_active = true); $$;
CREATE FUNCTION public.is_super_admin(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'super_admin'::public.app_role) $$;
CREATE FUNCTION public.mfa_ok() RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
begin
  if coalesce(auth.role(), current_user) in ('service_role','postgres','supabase_admin') then return true; end if;
  if coalesce(auth.jwt() ->> 'aal', '') = 'aal2' then return true; end if;
  if auth.uid() is null then return true; end if;
  return not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status::text = 'verified');
end; $$;
CREATE FUNCTION public.require_aal2_if_enrolled() RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
begin
  if not public.mfa_ok() then raise exception 'MFA_REQUIRED' using errcode = '42501'; end if;
end; $$;
CREATE FUNCTION public.leave_access_ok() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$ SELECT true $$;
CREATE FUNCTION public.demo_readonly_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NOT NULL AND EXISTS (SELECT 1 FROM public.demo_readonly_users d WHERE d.user_id = v_uid) THEN
    RAISE EXCEPTION 'This is a demo account. It is view only.' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END; $$;

CREATE TABLE public.rota_employees(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL, full_name text NOT NULL, email text, job_title text, color text,
  pay_rate_pence integer, contracted_hours numeric, is_active bool DEFAULT true, created_by uuid,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE public.rota_shifts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.rota_employees(id) ON DELETE CASCADE, shift_date date NOT NULL, start_time time, end_time time,
  break_minutes integer DEFAULT 0, role text, location text, notes text, status text DEFAULT 'draft' CHECK (status = ANY (ARRAY['draft','published'])),
  created_by uuid, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE public.rota_leave_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid REFERENCES public.organizations(id),
  employee_id uuid REFERENCES public.rota_employees(id) ON DELETE CASCADE, requester_user_id uuid, start_date date, end_date date, status text DEFAULT 'pending');
CREATE TABLE public.rota_leave_allowances(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid REFERENCES public.organizations(id),
  employee_id uuid REFERENCES public.rota_employees(id) ON DELETE CASCADE, leave_year int, days numeric);
CREATE TABLE public.documents(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, title text NOT NULL, description text, category text NOT NULL,
  subcategory text, tags text[], file_url text, file_name text, file_size integer, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
  preview_url text, thumbnail_url text, is_public boolean NOT NULL DEFAULT false);

-- Production grants.
GRANT SELECT ON public.rota_employees, public.rota_shifts, public.documents TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.rota_employees, public.rota_shifts, public.documents, public.rota_leave_requests, public.rota_leave_allowances TO authenticated;

ALTER TABLE public.rota_employees ENABLE ROW LEVEL SECURITY; ALTER TABLE public.rota_shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rota_leave_requests ENABLE ROW LEVEL SECURITY; ALTER TABLE public.rota_leave_allowances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR UPDATE OR DELETE ON public.rota_employees FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR UPDATE OR DELETE ON public.rota_shifts FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR UPDATE OR DELETE ON public.documents FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();

-- Production policies (verbatim, 1 Jan 2027).
CREATE POLICY require_aal2_if_enrolled ON public.rota_employees AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mfa_ok())) WITH CHECK ((SELECT mfa_ok()));
CREATE POLICY rota_employees_select_org_members ON public.rota_employees FOR SELECT TO authenticated USING (user_is_organization_member(organization_id, auth.uid()));
CREATE POLICY rota_employees_insert_admins ON public.rota_employees FOR INSERT TO authenticated WITH CHECK (user_is_organization_admin(organization_id, auth.uid()));
CREATE POLICY rota_employees_update_admins ON public.rota_employees FOR UPDATE TO authenticated USING (user_is_organization_admin(organization_id, auth.uid())) WITH CHECK (user_is_organization_admin(organization_id, auth.uid()));
CREATE POLICY rota_employees_delete_admins ON public.rota_employees FOR DELETE TO authenticated USING (user_is_organization_admin(organization_id, auth.uid()));
CREATE POLICY require_aal2_if_enrolled ON public.rota_shifts AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mfa_ok())) WITH CHECK ((SELECT mfa_ok()));
CREATE POLICY rota_shifts_select_org_members ON public.rota_shifts FOR SELECT TO authenticated USING (user_is_organization_member(organization_id, auth.uid()));
CREATE POLICY rota_shifts_insert_admins ON public.rota_shifts FOR INSERT TO authenticated WITH CHECK (user_is_organization_admin(organization_id, auth.uid()));
CREATE POLICY rota_shifts_update_admins ON public.rota_shifts FOR UPDATE TO authenticated USING (user_is_organization_admin(organization_id, auth.uid())) WITH CHECK (user_is_organization_admin(organization_id, auth.uid()));
CREATE POLICY rota_shifts_delete_admins ON public.rota_shifts FOR DELETE TO authenticated USING (user_is_organization_admin(organization_id, auth.uid()));
CREATE POLICY leave_access ON public.rota_leave_requests AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT leave_access_ok())) WITH CHECK ((SELECT leave_access_ok()));
CREATE POLICY rlr_select_own_or_manager ON public.rota_leave_requests FOR SELECT TO authenticated
  USING (user_is_organization_admin(company_id, (SELECT auth.uid())) OR (requester_user_id = (SELECT auth.uid()))
         OR (EXISTS (SELECT 1 FROM rota_employees e WHERE e.id = rota_leave_requests.employee_id
                     AND e.user_id = (SELECT auth.uid()) AND user_is_organization_member(e.organization_id, (SELECT auth.uid())))));
CREATE POLICY leave_access ON public.rota_leave_allowances AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT leave_access_ok())) WITH CHECK ((SELECT leave_access_ok()));
CREATE POLICY rla_select_own_or_manager ON public.rota_leave_allowances FOR SELECT TO authenticated
  USING (user_is_organization_admin(company_id, (SELECT auth.uid()))
         OR (EXISTS (SELECT 1 FROM rota_employees e WHERE e.id = rota_leave_allowances.employee_id
                     AND e.user_id = (SELECT auth.uid()) AND user_is_organization_member(e.organization_id, (SELECT auth.uid())))));
CREATE POLICY require_aal2_if_enrolled ON public.documents AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mfa_ok())) WITH CHECK ((SELECT mfa_ok()));
CREATE POLICY documents_select_own_or_public ON public.documents FOR SELECT TO authenticated USING ((auth.uid() = user_id) OR is_super_admin(auth.uid()) OR (is_public = true));
CREATE POLICY documents_insert_own_or_super_admin ON public.documents FOR INSERT TO authenticated WITH CHECK ((auth.uid() = user_id) OR is_super_admin(auth.uid()));
CREATE POLICY documents_update_own_or_super_admin ON public.documents FOR UPDATE TO authenticated USING ((auth.uid() = user_id) OR is_super_admin(auth.uid())) WITH CHECK ((auth.uid() = user_id) OR is_super_admin(auth.uid()));
CREATE POLICY documents_delete_own_or_super_admin ON public.documents FOR DELETE TO authenticated USING ((auth.uid() = user_id) OR is_super_admin(auth.uid()));

-- People. Company A: OA owner, AA admin, MA manager, EA and FA members (each linked to an employee row), DA demo member.
-- Company B: XB admin. P1 plain signed-in user, PA platform admin (user_roles admin), SA super admin.
INSERT INTO organizations VALUES ('00000000-0000-0000-0000-00000000000a','A'),('00000000-0000-0000-0000-00000000000b','B');
INSERT INTO profiles VALUES ('a0000000-0000-4000-8000-000000000001'),('a0000000-0000-4000-8000-000000000002'),('a0000000-0000-4000-8000-000000000003'),
 ('a0000000-0000-4000-8000-000000000004'),('a0000000-0000-4000-8000-000000000005'),('a0000000-0000-4000-8000-000000000006'),('b0000000-0000-4000-8000-000000000001');
INSERT INTO organization_members(organization_id,user_id,role) VALUES
 ('00000000-0000-0000-0000-00000000000a','a0000000-0000-4000-8000-000000000001','owner'),
 ('00000000-0000-0000-0000-00000000000a','a0000000-0000-4000-8000-000000000002','admin'),
 ('00000000-0000-0000-0000-00000000000a','a0000000-0000-4000-8000-000000000003','manager'),
 ('00000000-0000-0000-0000-00000000000a','a0000000-0000-4000-8000-000000000004','member'),
 ('00000000-0000-0000-0000-00000000000a','a0000000-0000-4000-8000-000000000005','member'),
 ('00000000-0000-0000-0000-00000000000a','a0000000-0000-4000-8000-000000000006','member'),
 ('00000000-0000-0000-0000-00000000000b','b0000000-0000-4000-8000-000000000001','admin');
INSERT INTO demo_readonly_users VALUES ('a0000000-0000-4000-8000-000000000006');
INSERT INTO user_roles(user_id, role) VALUES ('c0000000-0000-4000-8000-000000000002','admin'),('c0000000-0000-4000-8000-000000000003','super_admin');
INSERT INTO rota_employees(id, organization_id, user_id, full_name, pay_rate_pence, contracted_hours) VALUES
 ('e0000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-00000000000a','a0000000-0000-4000-8000-000000000004','Ellie',1250,30),
 ('e0000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-00000000000a','a0000000-0000-4000-8000-000000000005','Finn',1500,37.5),
 ('e0000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-00000000000a','a0000000-0000-4000-8000-000000000006','Demo person',1100,20),
 ('e0000000-0000-4000-8000-000000000009','00000000-0000-0000-0000-00000000000b','b0000000-0000-4000-8000-000000000001','Xavier',2000,40);
INSERT INTO rota_shifts(organization_id, employee_id, shift_date, status) VALUES
 ('00000000-0000-0000-0000-00000000000a','e0000000-0000-4000-8000-000000000001','2027-01-04','published'),
 ('00000000-0000-0000-0000-00000000000a','e0000000-0000-4000-8000-000000000001','2027-01-05','draft'),
 ('00000000-0000-0000-0000-00000000000a','e0000000-0000-4000-8000-000000000002','2027-01-04','published'),
 ('00000000-0000-0000-0000-00000000000a','e0000000-0000-4000-8000-000000000003','2027-01-04','published'),
 ('00000000-0000-0000-0000-00000000000b','e0000000-0000-4000-8000-000000000009','2027-01-04','published');
INSERT INTO rota_leave_requests(company_id, employee_id, requester_user_id, start_date, end_date) VALUES
 ('00000000-0000-0000-0000-00000000000a','e0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002','2027-02-01','2027-02-02'),
 ('00000000-0000-0000-0000-00000000000a','e0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000005','2027-02-01','2027-02-02');
INSERT INTO rota_leave_allowances(company_id, employee_id, leave_year, days) VALUES
 ('00000000-0000-0000-0000-00000000000a','e0000000-0000-4000-8000-000000000001',2027,25),
 ('00000000-0000-0000-0000-00000000000a','e0000000-0000-4000-8000-000000000002',2027,28);
-- P1 owns an HR row marked public (the gap) and an imported row.
INSERT INTO documents(id, user_id, title, category, is_public) VALUES
 ('d0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','Disciplinary notes','hr',true),
 ('d0000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000001','My list','Imported',false);

-- Runs one statement as a signed-in person (RLS applies) and returns the number of rows, or -1 if refused.
CREATE FUNCTION public.t_count(_uid uuid, _sql text) RETURNS int LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', _uid, 'role', 'authenticated')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  BEGIN
    EXECUTE 'SELECT count(*) FROM (' || _sql || ') q' INTO n;
  EXCEPTION WHEN OTHERS THEN n := -1;
  END;
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claims', '', true);
  RETURN n;
END $$;
-- Runs a write as a signed-in person; true if it changed at least one row.
CREATE FUNCTION public.t_write(_uid uuid, _sql text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE n int := 0;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', _uid, 'role', 'authenticated')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  BEGIN
    EXECUTE _sql; GET DIAGNOSTICS n = ROW_COUNT;
    RAISE EXCEPTION 't_rollback';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 't_rollback' THEN n := 0; END IF;
  END;
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claims', '', true);
  RETURN n > 0;
END $$;
