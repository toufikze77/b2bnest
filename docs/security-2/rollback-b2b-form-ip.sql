-- docs/security-2: undo proposal-b2b-form-ip.sql. The form keeps working: it falls back to the per-instance count.
BEGIN;
DROP INDEX IF EXISTS public.b2b_form_submissions_ip_time;
ALTER TABLE public.b2b_form_submissions DROP COLUMN IF EXISTS ip_hash;
COMMIT;
