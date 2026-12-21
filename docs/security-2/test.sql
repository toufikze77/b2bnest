-- docs/security-2 SQL tests (DISPOSABLE cluster only; run-test.sh sets it up and prints PASS/FAIL lines).
\set ON_ERROR_STOP 0
CREATE TABLE t_results(n serial, name text, ok bool);
CREATE FUNCTION t_ok(_name text, _ok bool) RETURNS void LANGUAGE sql AS $$ INSERT INTO t_results(name, ok) VALUES (_name, coalesce(_ok, false)) $$;
\set M '''11111111-0000-4000-8000-00000000000d'''
\set S '''33333333-0000-4000-8000-00000000000b'''
\set K '''44444444-0000-4000-8000-00000000000e'''
\set L '''55555555-0000-4000-8000-00000000000f'''
\set X '''99999999-0000-4000-8000-00000000000c'''
\set PUB '''00000000-0000-0000-0000-0000000000a1/aaaaaaaa-0000-4000-8000-000000000001/screen.png'''
\set INT '''00000000-0000-0000-0000-0000000000a1/aaaaaaaa-0000-4000-8000-000000000001/staff-note.pdf'''
\set FORGED '''00000000-0000-0000-0000-0000000000a2/aaaaaaaa-0000-4000-8000-000000000002/secret.pdf'''
\set ODD '''00000000-0000-0000-0000-0000000000a1/not-a-uuid/odd.txt'''

-- ===== The base matches production
SELECT t_ok('fixture: b2b_form_submissions columns = production (21 Dec 2026)',
  (SELECT md5(string_agg(column_name || ':' || data_type, ',' ORDER BY ordinal_position)) FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'b2b_form_submissions') = '6ffe99bb5e977c82a7d23bd75bb8ca89');
SELECT t_ok('fixture: the read policy is the production rule',
  (SELECT qual LIKE '%support_attachments a%storage_path = objects.name%' AND qual NOT LIKE '%support_can_view_ticket%'
   FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'Support files: read if attachment visible'));
CREATE TABLE t_insert_policy AS SELECT with_check FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'Support files: upload into a visible ticket folder';

-- ===== Support attachments: BEFORE (the gap)
SELECT t_ok('before: O1 staff can read a file in O2''s folder through an O1 attachment row (the gap)', t_can_read(:M, :FORGED));

-- ===== Apply
\i docs/security-2/proposal-support-attachments.sql
SELECT t_ok('applied: new read policy present, old one gone',
  EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'Support files: read if ticket and attachment visible')
  AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'Support files: read if attachment visible'));
SELECT t_ok('applied: the INSERT policy is unchanged',
  (SELECT with_check FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'Support files: upload into a visible ticket folder')
  = (SELECT with_check FROM t_insert_policy));

SELECT t_ok('after: a member of ANOTHER company cannot read', NOT t_can_read(:X, :PUB));
SELECT t_ok('after: a member of the SAME company without ticket access cannot read', NOT t_can_read(:S, :PUB));
SELECT t_ok('after: another customer of the same company cannot read', NOT t_can_read(:L, :PUB));
SELECT t_ok('after: the ticket''s requester reads the public file', t_can_read(:K, :PUB));
SELECT t_ok('after: the requester still cannot read a staff-only file', NOT t_can_read(:K, :INT));
SELECT t_ok('after: staff read the public file', t_can_read(:M, :PUB));
SELECT t_ok('after: staff read the staff-only file', t_can_read(:M, :INT));
SELECT t_ok('after: the gap is closed (O1 staff cannot read the O2 file)', NOT t_can_read(:M, :FORGED));
SELECT t_ok('after: the O2 admin cannot read it either (no O2 attachment row for it)', NOT t_can_read(:X, :FORGED));
SELECT t_ok('after: a path whose ticket part is not a uuid is not readable, and raises no error', NOT t_can_read(:M, :ODD));

\o /dev/null
\i docs/security-2/proposal-support-attachments.sql
\o
SELECT t_ok('re-run left exactly one read policy',
  (SELECT count(*) FROM pg_policies WHERE schemaname = 'storage' AND cmd = 'SELECT' AND policyname LIKE 'Support files:%') = 1);

-- ===== Rollback
\i docs/security-2/rollback-support-attachments.sql
SELECT t_ok('rollback: old read policy back, new one gone',
  EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'Support files: read if attachment visible')
  AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'Support files: read if ticket and attachment visible'));
SELECT t_ok('rollback: behaves as before (the gap is back)', t_can_read(:M, :FORGED));
SELECT t_ok('rollback: the INSERT policy is unchanged',
  (SELECT with_check FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'Support files: upload into a visible ticket folder')
  = (SELECT with_check FROM t_insert_policy));

-- ===== email_send_log
\i docs/security-2/proposal-email-send-log.sql
SELECT t_ok('email_send_log: row security on, no policies',
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.email_send_log'::regclass)
  AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'email_send_log'));
SELECT t_ok('email_send_log: anon and authenticated have no privilege at all',
  NOT has_table_privilege('authenticated', 'public.email_send_log', 'SELECT,INSERT,UPDATE,DELETE')
  AND NOT has_table_privilege('anon', 'public.email_send_log', 'SELECT,INSERT,UPDATE,DELETE'));
SELECT t_ok('email_send_log: service role can read and write, not update',
  has_table_privilege('service_role', 'public.email_send_log', 'SELECT') AND has_table_privilege('service_role', 'public.email_send_log', 'INSERT')
  AND NOT has_table_privilege('service_role', 'public.email_send_log', 'UPDATE'));
SET ROLE service_role;
INSERT INTO public.email_send_log(user_id, kind, recipient_count, organization_id) VALUES (:M, 'workflow_email', 3, '00000000-0000-0000-0000-0000000000a1');
RESET ROLE;
SELECT t_ok('email_send_log: the service role inserted a row', (SELECT count(*) FROM public.email_send_log) = 1);
SET ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"11111111-0000-4000-8000-00000000000d"}', false) \g /dev/null
INSERT INTO public.email_send_log(user_id, kind, recipient_count) VALUES ('11111111-0000-4000-8000-00000000000d', 'share_task', 1);
RESET ROLE;
SELECT t_ok('email_send_log: a signed-in person cannot write it', (SELECT count(*) FROM public.email_send_log) = 1);
INSERT INTO public.email_send_log(user_id, kind, recipient_count) VALUES (:M, 'spam', 1);
INSERT INTO public.email_send_log(user_id, kind, recipient_count) VALUES (:M, 'share_task', 0);
SELECT t_ok('email_send_log: unknown kind and zero recipients refused', (SELECT count(*) FROM public.email_send_log) = 1);
\o /dev/null
\i docs/security-2/proposal-email-send-log.sql
\o
SELECT t_ok('email_send_log: re-run refused, row kept', (SELECT count(*) FROM public.email_send_log) = 1);
DELETE FROM auth.users WHERE id = :L;
INSERT INTO public.email_send_log(user_id, kind, recipient_count) VALUES (:K, 'share_project', 1);
DELETE FROM public.support_customers WHERE user_id = :K;
DELETE FROM auth.users WHERE id = :K;
SELECT t_ok('email_send_log: rows go with the person (cascade)', NOT EXISTS (SELECT 1 FROM public.email_send_log WHERE user_id = :K));
\i docs/security-2/rollback-email-send-log.sql
SELECT t_ok('email_send_log: rollback removes it', to_regclass('public.email_send_log') IS NULL);

-- ===== b2b_form_submissions.ip_hash
\i docs/security-2/proposal-b2b-form-ip.sql
SELECT t_ok('ip_hash: added', EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'b2b_form_submissions' AND column_name = 'ip_hash'));
INSERT INTO public.b2b_form_submissions(company_name, contact_name, email, message, ip_hash) VALUES ('A', 'B', 'a@b.test', 'm', repeat('a', 64));
INSERT INTO public.b2b_form_submissions(company_name, contact_name, email, message, ip_hash) VALUES ('A', 'B', 'a@b.test', 'm', '203.0.113.7');
INSERT INTO public.b2b_form_submissions(company_name, contact_name, email, message) VALUES ('A', 'B', 'a@b.test', 'm');
SELECT t_ok('ip_hash: a hash or nothing is stored; a plain IP address is refused',
  (SELECT count(*) FROM public.b2b_form_submissions) = 2 AND NOT EXISTS (SELECT 1 FROM public.b2b_form_submissions WHERE ip_hash LIKE '%.%'));
\o /dev/null
\i docs/security-2/proposal-b2b-form-ip.sql
\o
SELECT t_ok('ip_hash: re-run refused (one column)', (SELECT count(*) FROM information_schema.columns WHERE table_name = 'b2b_form_submissions' AND column_name = 'ip_hash') = 1);
\i docs/security-2/rollback-b2b-form-ip.sql
SELECT t_ok('ip_hash: rollback restores production''s columns',
  (SELECT md5(string_agg(column_name || ':' || data_type, ',' ORDER BY ordinal_position)) FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'b2b_form_submissions') = '6ffe99bb5e977c82a7d23bd75bb8ca89'
  AND (SELECT count(*) FROM public.b2b_form_submissions) = 2);

SELECT (CASE WHEN ok THEN 'PASS|' ELSE 'FAIL|' END) || name FROM t_results ORDER BY n;
SELECT count(*) FILTER (WHERE ok) || ' PASS, ' || count(*) FILTER (WHERE NOT ok) || ' FAIL' FROM t_results;
