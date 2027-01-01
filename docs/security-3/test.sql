-- docs/security-3 SQL tests (DISPOSABLE cluster only; run-test.sh sets it up and prints PASS/FAIL lines).
\set ON_ERROR_STOP 0
CREATE TABLE t_results(n serial, name text, ok bool);
CREATE FUNCTION t_ok(_name text, _ok bool) RETURNS void LANGUAGE sql AS $$ INSERT INTO t_results(name, ok) VALUES (_name, coalesce(_ok, false)) $$;
\set A '''00000000-0000-0000-0000-00000000000a'''
\set B '''00000000-0000-0000-0000-00000000000b'''
\set OA '''a0000000-0000-4000-8000-000000000001'''
\set AA '''a0000000-0000-4000-8000-000000000002'''
\set MA '''a0000000-0000-4000-8000-000000000003'''
\set EA '''a0000000-0000-4000-8000-000000000004'''
\set FA '''a0000000-0000-4000-8000-000000000005'''
\set DA '''a0000000-0000-4000-8000-000000000006'''
\set XB '''b0000000-0000-4000-8000-000000000001'''
\set P1 '''c0000000-0000-4000-8000-000000000001'''
\set P2 '''c0000000-0000-4000-8000-000000000004'''
\set PA '''c0000000-0000-4000-8000-000000000002'''
\set SA '''c0000000-0000-4000-8000-000000000003'''
\set FINN '''e0000000-0000-4000-8000-000000000002'''
\set ELLIE '''e0000000-0000-4000-8000-000000000001'''

-- ===================== B2 rota: BEFORE (the gap)
SELECT t_ok('B2 before: member EA reads Finn''s pay rate (the gap)',
  t_count(:EA, $$SELECT pay_rate_pence FROM rota_employees WHERE full_name = 'Finn'$$) = 1);
SELECT t_ok('B2 before: member EA reads every shift of company A (the gap)',
  t_count(:EA, $$SELECT 1 FROM rota_shifts$$) = 4);

\i docs/security-3/proposal-rota.sql

-- Members
SELECT t_ok('B2 member: EA reads no rota_employees rows (no pay rate, no hours, not even their own)',
  t_count(:EA, $$SELECT 1 FROM rota_employees$$) = 0);
SELECT t_ok('B2 member: EA cannot read Finn''s pay rate', t_count(:EA, $$SELECT pay_rate_pence FROM rota_employees WHERE full_name = 'Finn'$$) = 0);
SELECT t_ok('B2 member: EA reads their own row through rota_my_employee',
  t_count(:EA, $$SELECT 1 FROM rota_my_employee('00000000-0000-0000-0000-00000000000a') WHERE full_name = 'Ellie'$$) = 1);
SELECT t_ok('B2 member: rota_my_employee has no pay or hours column',
  NOT EXISTS (SELECT 1 FROM unnest((SELECT proargnames FROM pg_proc WHERE proname = 'rota_my_employee')) a
              WHERE a IN ('pay_rate_pence', 'contracted_hours')));
SELECT t_ok('B2 member: EA sees only their own 2 shifts (draft and published)',
  t_count(:EA, $$SELECT 1 FROM rota_shifts$$) = 2
  AND t_count(:EA, $$SELECT 1 FROM rota_shifts WHERE employee_id <> 'e0000000-0000-4000-8000-000000000001'$$) = 0);
SELECT t_ok('B2 member: FA sees only their own shift', t_count(:FA, $$SELECT 1 FROM rota_shifts$$) = 1);
SELECT t_ok('B2 member: EA still sees their own holiday request, not Finn''s',
  t_count(:EA, $$SELECT 1 FROM rota_leave_requests$$) = 1
  AND t_count(:EA, $$SELECT 1 FROM rota_leave_requests WHERE employee_id = 'e0000000-0000-4000-8000-000000000002'$$) = 0);
SELECT t_ok('B2 member: EA still sees their own allowance, not Finn''s',
  t_count(:EA, $$SELECT days FROM rota_leave_allowances$$) = 1);
SELECT t_ok('B2 member: EA cannot write shifts (unchanged)',
  NOT t_write(:EA, $$UPDATE rota_shifts SET notes = 'x'$$));

-- Managers
SELECT t_ok('B2 owner: OA reads all 3 employees with pay', t_count(:OA, $$SELECT pay_rate_pence FROM rota_employees WHERE pay_rate_pence IS NOT NULL$$) = 3);
SELECT t_ok('B2 admin: AA reads all 3 employees with pay', t_count(:AA, $$SELECT pay_rate_pence FROM rota_employees$$) = 3);
SELECT t_ok('B2 manager: MA reads all 3 employees with pay', t_count(:MA, $$SELECT pay_rate_pence FROM rota_employees$$) = 3);
SELECT t_ok('B2 owner/admin/manager read all 4 company A shifts',
  t_count(:OA, $$SELECT 1 FROM rota_shifts$$) = 4 AND t_count(:AA, $$SELECT 1 FROM rota_shifts$$) = 4 AND t_count(:MA, $$SELECT 1 FROM rota_shifts$$) = 4);
SELECT t_ok('B2 admin can still write shifts (unchanged)', t_write(:AA, $$UPDATE rota_shifts SET notes = 'x'$$));
SELECT t_ok('B2 manager write rule unchanged (owner/admin only, as before)', NOT t_write(:MA, $$UPDATE rota_shifts SET notes = 'x'$$));
SELECT t_ok('B2 admin still sees every holiday request', t_count(:AA, $$SELECT 1 FROM rota_leave_requests$$) = 2);

-- Other company and signed-out
SELECT t_ok('B2 other company: XB reads none of company A''s employees or shifts',
  t_count(:XB, $$SELECT 1 FROM rota_employees WHERE organization_id = '00000000-0000-0000-0000-00000000000a'$$) = 0
  AND t_count(:XB, $$SELECT 1 FROM rota_shifts WHERE organization_id = '00000000-0000-0000-0000-00000000000a'$$) = 0);
SELECT t_ok('B2 other company: rota_my_employee(A) returns nothing for XB',
  t_count(:XB, $$SELECT 1 FROM rota_my_employee('00000000-0000-0000-0000-00000000000a')$$) = 0);
SELECT t_ok('B2 other company: XB reads their own company in full', t_count(:XB, $$SELECT pay_rate_pence FROM rota_employees$$) = 1);
SELECT t_ok('B2 member: rota_my_employee(B) returns nothing for EA',
  t_count(:EA, $$SELECT 1 FROM rota_my_employee('00000000-0000-0000-0000-00000000000b')$$) = 0);
SELECT t_ok('B2 signed out: anon has no read grant on rota_employees or rota_shifts',
  NOT has_table_privilege('anon', 'public.rota_employees', 'SELECT') AND NOT has_table_privilege('anon', 'public.rota_shifts', 'SELECT'));
SELECT t_ok('B2 signed out: anon cannot run the helpers',
  NOT has_function_privilege('anon', 'public.rota_my_employee(uuid)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.rota_is_manager(uuid,uuid)', 'EXECUTE'));
SELECT t_ok('B2 helpers are SECURITY DEFINER with an empty search_path',
  (SELECT bool_and(prosecdef AND proconfig @> ARRAY['search_path=""']) FROM pg_proc
    WHERE proname IN ('rota_is_manager', 'rota_employee_is_self', 'rota_my_employee')));

-- Demo account
SELECT t_ok('B2 demo: the demo member reads only their own shift', t_count(:DA, $$SELECT 1 FROM rota_shifts$$) = 1);
SELECT t_ok('B2 demo: the demo member cannot read pay rates', t_count(:DA, $$SELECT 1 FROM rota_employees$$) = 0);
SELECT t_ok('B2 demo: still view only (the guard refuses writes, even as a manager would)',
  NOT t_write(:DA, $$INSERT INTO rota_shifts(organization_id, employee_id, shift_date) VALUES ('00000000-0000-0000-0000-00000000000a','e0000000-0000-4000-8000-000000000003','2027-01-09')$$));

-- MFA still applies
INSERT INTO auth.mfa_factors(user_id, status) VALUES (:OA::uuid, 'verified');
SELECT t_ok('B2 MFA: an enrolled owner without aal2 reads nothing (restrictive policy unchanged)', t_count(:OA, $$SELECT 1 FROM rota_employees$$) = 0);
DELETE FROM auth.mfa_factors;

\o /dev/null
\i docs/security-3/proposal-rota.sql
\o
SELECT t_ok('B2 re-run: one SELECT policy per table',
  (SELECT count(*) FROM pg_policies WHERE tablename = 'rota_employees' AND cmd = 'SELECT') = 1
  AND (SELECT count(*) FROM pg_policies WHERE tablename = 'rota_shifts' AND cmd = 'SELECT') = 1);

\i docs/security-3/rollback-rota.sql
SELECT t_ok('B2 rollback: the old behaviour is back (EA reads Finn''s pay)',
  t_count(:EA, $$SELECT pay_rate_pence FROM rota_employees WHERE full_name = 'Finn'$$) = 1);
SELECT t_ok('B2 rollback: leave read rule still works for EA', t_count(:EA, $$SELECT 1 FROM rota_leave_requests$$) = 1);
SELECT t_ok('B2 rollback: helpers removed, anon grant restored',
  NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname IN ('rota_is_manager', 'rota_employee_is_self', 'rota_my_employee'))
  AND has_table_privilege('anon', 'public.rota_shifts', 'SELECT'));
\i docs/security-3/proposal-rota.sql

-- ===================== B1 documents: BEFORE (the gap)
SELECT t_ok('B1 before: another signed-in user reads P1''s HR row because it is marked public (the gap)',
  t_count(:P2, $$SELECT 1 FROM documents WHERE category = 'hr'$$) = 1);
SELECT t_ok('B1 before: a plain user can add an HR document (UI check only)',
  t_write(:P1, $$INSERT INTO documents(user_id, title, category) VALUES ('c0000000-0000-4000-8000-000000000001','x','hr')$$));

\i docs/security-3/proposal-documents.sql

SELECT t_ok('B1: another user cannot read P1''s rows, public flag or not', t_count(:P2, $$SELECT 1 FROM documents$$) = 0);
SELECT t_ok('B1: P1 reads their own rows', t_count(:P1, $$SELECT 1 FROM documents$$) = 2);
SELECT t_ok('B1: super admin reads all', t_count(:SA, $$SELECT 1 FROM documents$$) = 2);
SELECT t_ok('B1: anon has no grant on documents', NOT has_table_privilege('anon', 'public.documents', 'SELECT'));
SELECT t_ok('B1: no SELECT policy mentions is_public', NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'documents' AND qual LIKE '%is_public%'));
SELECT t_ok('B1: a plain user cannot add an HR document',
  NOT t_write(:P1, $$INSERT INTO documents(user_id, title, category) VALUES ('c0000000-0000-4000-8000-000000000001','x','hr')$$));
SELECT t_ok('B1: nor with different case or spaces (" HR ")',
  NOT t_write(:P1, $$INSERT INTO documents(user_id, title, category) VALUES ('c0000000-0000-4000-8000-000000000001','x',' HR ')$$));
SELECT t_ok('B1: nor Financial, Legal or Operations library rows',
  NOT t_write(:P1, $$INSERT INTO documents(user_id, title, category) VALUES ('c0000000-0000-4000-8000-000000000001','x','financial')$$)
  AND NOT t_write(:P1, $$INSERT INTO documents(user_id, title, category) VALUES ('c0000000-0000-4000-8000-000000000001','x','legal')$$)
  AND NOT t_write(:P1, $$INSERT INTO documents(user_id, title, category) VALUES ('c0000000-0000-4000-8000-000000000001','x','operations')$$));
SELECT t_ok('B1: a plain user can still import their own non-library documents (onboarding import)',
  t_write(:P1, $$INSERT INTO documents(user_id, title, category) VALUES ('c0000000-0000-4000-8000-000000000001','x','Imported')$$));
SELECT t_ok('B1: a plain user cannot move their own row into the HR category',
  NOT t_write(:P1, $$UPDATE documents SET category = 'hr' WHERE id = 'd0000000-0000-4000-8000-000000000002'$$));
SELECT t_ok('B1: a plain user can no longer change or delete an HR row they hold',
  NOT t_write(:P1, $$UPDATE documents SET title = 'y' WHERE id = 'd0000000-0000-4000-8000-000000000001'$$)
  AND NOT t_write(:P1, $$DELETE FROM documents WHERE id = 'd0000000-0000-4000-8000-000000000001'$$));
SELECT t_ok('B1: nobody can add a row for someone else',
  NOT t_write(:PA, $$INSERT INTO documents(user_id, title, category) VALUES ('c0000000-0000-4000-8000-000000000001','x','hr')$$));
SELECT t_ok('B1: a platform admin adds their own HR document',
  t_write(:PA, $$INSERT INTO documents(user_id, title, category) VALUES ('c0000000-0000-4000-8000-000000000002','x','hr')$$));
SELECT t_ok('B1: super admin rule unchanged', t_write(:SA, $$UPDATE documents SET title = 'z' WHERE id = 'd0000000-0000-4000-8000-000000000001'$$));
SELECT t_ok('B1: helper is SECURITY DEFINER with an empty search_path',
  (SELECT prosecdef AND proconfig @> ARRAY['search_path=""'] FROM pg_proc WHERE proname = 'documents_is_library_admin'));
\o /dev/null
\i docs/security-3/proposal-documents.sql
\o
SELECT t_ok('B1 re-run: one policy per command', (SELECT count(*) FROM pg_policies WHERE tablename = 'documents' AND policyname <> 'require_aal2_if_enrolled') = 4);
\i docs/security-3/rollback-documents.sql
SELECT t_ok('B1 rollback: old behaviour back (the gap)', t_count(:P2, $$SELECT 1 FROM documents WHERE category = 'hr'$$) = 1);

SELECT CASE WHEN ok THEN 'PASS|' ELSE 'FAIL|' END || name FROM t_results ORDER BY n;
SELECT count(*) FILTER (WHERE ok) || ' PASS, ' || count(*) FILTER (WHERE NOT ok) || ' FAIL' FROM t_results;
