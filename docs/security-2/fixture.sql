-- docs/security-2 local fixture (DISPOSABLE cluster only, run-test.sh). Never run against production.
-- Base: the support-ticketing test environment (docs/support-ticketing-2026-10-15/test.sql set-up lines, applied by
-- run-test.sh) plus its proposal.sql, which created the two storage policies exactly as production has them.
-- Added here: public.b2b_form_submissions with production's columns (21 Dec 2026; the column fingerprint is checked),
-- and the people, tickets, attachments and files the tests use.
\set ON_ERROR_STOP 1
CREATE TABLE public.b2b_form_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_name text NOT NULL, contact_name text NOT NULL, email text NOT NULL,
  phone text, industry text, company_size text, message text NOT NULL, priority text DEFAULT 'medium', status text DEFAULT 'pending',
  ai_analysis jsonb, ai_score numeric, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), user_id uuid);
ALTER TABLE public.b2b_form_submissions ENABLE ROW LEVEL SECURITY;

-- People (from the support test set-up): M = O1 admin (staff), S = O1 plain member (no support access),
-- K = O1 customer and the ticket's requester, L = another O1 customer, X = O2 admin.
INSERT INTO support_settings(organization_id, support_name, portal_enabled) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'O1 support', true), ('00000000-0000-0000-0000-0000000000a2', 'O2 support', true);
INSERT INTO support_customers(organization_id, email, invited_by, user_id) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'k@client.test', '11111111-0000-4000-8000-00000000000d', '44444444-0000-4000-8000-00000000000e'),
  ('00000000-0000-0000-0000-0000000000a1', 'l@client.test', '11111111-0000-4000-8000-00000000000d', '55555555-0000-4000-8000-00000000000f');
-- T1: O1, raised by K. T2: O2.
INSERT INTO support_tickets(id, organization_id, reference, subject, description, requester_id, client_request_id) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'T-1', 'Printer', 'Offline', '44444444-0000-4000-8000-00000000000e', gen_random_uuid()),
  ('aaaaaaaa-0000-4000-8000-000000000002', '00000000-0000-0000-0000-0000000000a2', 'T-2', 'Other', 'Other company', '99999999-0000-4000-8000-00000000000c', gen_random_uuid());
INSERT INTO support_attachments(ticket_id, organization_id, storage_path, file_name, size_bytes, mime_type, is_internal, uploaded_by) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-0000000000a1',
   '00000000-0000-0000-0000-0000000000a1/aaaaaaaa-0000-4000-8000-000000000001/screen.png', 'screen.png', 10, 'image/png', false, '44444444-0000-4000-8000-00000000000e'),
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-0000000000a1',
   '00000000-0000-0000-0000-0000000000a1/aaaaaaaa-0000-4000-8000-000000000001/staff-note.pdf', 'staff-note.pdf', 10, 'application/pdf', true, '11111111-0000-4000-8000-00000000000d'),
  -- A row of O1's ticket whose path points into O2's folder: the old rule let O1 staff read that O2 file.
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-0000000000a1',
   '00000000-0000-0000-0000-0000000000a2/aaaaaaaa-0000-4000-8000-000000000002/secret.pdf', 'secret.pdf', 10, 'application/pdf', false, '11111111-0000-4000-8000-00000000000d'),
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-0000000000a1',
   '00000000-0000-0000-0000-0000000000a1/not-a-uuid/odd.txt', 'odd.txt', 10, 'text/plain', false, '11111111-0000-4000-8000-00000000000d');
INSERT INTO storage.objects(bucket_id, name) SELECT 'support-attachments', storage_path FROM support_attachments;

-- Reads storage.objects as a signed-in person (row security applies), then returns to the test runner's role.
CREATE FUNCTION public.t_can_read(_uid uuid, _path text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', _uid, 'role', 'authenticated')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT count(*) INTO n FROM storage.objects WHERE name = _path;
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claims', '', true);
  RETURN n > 0;
END $$;
