-- docs/security-2: b2b_form_submissions.ip_hash — so "10 submissions per IP per day" really counts per IP.
-- NOT APPLIED. Review, approve, then run once in the SQL editor.
--
-- Found on 21 Dec 2026: the old limit counted rows with user_id = null for the whole day, for everyone at once (the
-- table has no IP column), so it never limited one IP address. b2b-form-submit now stores a keyed hash of the first
-- x-forwarded-for address (never the address itself) and counts by it. Until this runs, the function counts per
-- instance in memory and stores leads without ip_hash.
BEGIN;

DO $guard$
BEGIN
  IF to_regclass('public.b2b_form_submissions') IS NULL THEN RAISE EXCEPTION 'security-2: b2b_form_submissions does not exist'; END IF;
  IF (SELECT md5(string_agg(column_name || ':' || data_type, ',' ORDER BY ordinal_position)) FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'b2b_form_submissions') <> '6ffe99bb5e977c82a7d23bd75bb8ca89' THEN
    RAISE EXCEPTION 'security-2: b2b_form_submissions columns differ from 21 Dec 2026 (already applied?); stop and re-read production';
  END IF;
END $guard$;

ALTER TABLE public.b2b_form_submissions ADD COLUMN ip_hash text CHECK (ip_hash IS NULL OR ip_hash ~ '^[0-9a-f]{64}$');
COMMENT ON COLUMN public.b2b_form_submissions.ip_hash IS
  'HMAC-SHA256 of the first x-forwarded-for address (never the address). For the 10-per-IP-per-day limit. docs/security-2.';
CREATE INDEX b2b_form_submissions_ip_time ON public.b2b_form_submissions (ip_hash, created_at) WHERE ip_hash IS NOT NULL;

DO $check$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'b2b_form_submissions' AND column_name = 'ip_hash')
    THEN RAISE EXCEPTION 'security-2: ip_hash missing'; END IF;
  RAISE NOTICE 'security-2 b2b_form_submissions.ip_hash: added';
END $check$;

COMMIT;
