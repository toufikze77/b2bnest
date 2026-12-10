-- Visitor leads (name + email before the public AI help) and the AI spend alert. NOT APPLIED: the owner applies it after
-- review, in one transaction; rollback.sql undoes it. Apply AFTER docs/public-ai-help/proposal.sql (this file extends its
-- counters table). Local test: PG_RUN_USER=postgres bash docs/leads-ai-spend/run-test.sh
--
-- Part A, leads (docs/leads-ai-spend/README.md):
--   * public_leads: one row per lower-cased email. Name, email, the marketing choice and its record (text version, time,
--     page, language), the first question asked, first/last seen, the admin status, and the unsubscribe token.
--     No user_id: a lead who later signs up is matched by email when an admin reads the list (never merged).
--   * public_lead_visitors: which hashed browser id (HMAC, as in public_help_ai_counters) belongs to which lead, so the
--     Edge Function can require name + email before an AI answer. Deleted with the lead.
--   * Kept for LEAD_RETENTION_MONTHS (24) after the last contact (last seen or last contacted), then deleted by
--     public_leads_purge() (on every new lead, and daily from pg_cron: schedule.sql).
-- Part B, AI spend:
--   * ai_spend_settings (one row): threshold (GBP), warning percent, GBP per USD (an estimate), the alert email, and the
--     optional automatic pause of the public AI help. The alert email is NOT in this file: an admin types it in /admin/ai.
--   * ai_spend_alerts: one row per (month, level); an email is marked sent only after the mail server accepted it.
--   * ai_spend_monthly (view) and ai_spend_month(): every AI call's cost from ai_credit_ledger 'usage' rows, by calendar
--     month in Europe/London. The public AI help now writes its usage there too, with no user (user_id NULL).
--
-- Access: RLS on, no policies, no grants to anon or authenticated on any new table or the view. People reach the data only
-- through the SECURITY DEFINER functions below (search_path ''), which check the caller: the admin ones with the two-step
-- guard line and is_super_admin, like every other admin RPC; the Edge Function ones with the service role.
-- lead_unsubscribe(token) is the one public function: it answers the same for any token and reveals nothing.
-- Demo read-only: every new table carries the a0_demo_readonly_guard trigger (docs/demo-readonly).
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.public_leads') IS NOT NULL THEN RAISE EXCEPTION 'public_leads already exists'; END IF;
  IF to_regclass('public.public_help_ai_counters') IS NULL THEN RAISE EXCEPTION 'docs/public-ai-help/proposal.sql is not applied'; END IF;
  IF to_regprocedure('public.demo_readonly_guard()') IS NULL THEN RAISE EXCEPTION 'docs/demo-readonly is not applied'; END IF;
  IF to_regclass('public.ai_credit_ledger') IS NULL THEN RAISE EXCEPTION 'ai_credit_ledger (phase 35) is missing'; END IF;
  IF to_regprocedure('public.require_aal2_admin()') IS NULL OR to_regprocedure('public.is_super_admin(uuid)') IS NULL THEN
    RAISE EXCEPTION 'the admin guard functions are missing';
  END IF;
END $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Counters: two more kinds for lead submissions (per hashed IP, and the daily total). Same table, same daily pruning.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.public_help_ai_counters DROP CONSTRAINT phac_kind, DROP CONSTRAINT phac_key;
ALTER TABLE public.public_help_ai_counters
  ADD CONSTRAINT phac_kind CHECK (kind IN ('visitor', 'ip', 'total', 'lead_ip', 'lead_total')),
  ADD CONSTRAINT phac_key CHECK ((kind IN ('total', 'lead_total') AND key_hash = 'all') OR (kind NOT IN ('total', 'lead_total') AND key_hash ~ '^[0-9a-f]{64}$'));

-- ---------------------------------------------------------------------------------------------------------------------
-- Part A: leads
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.public_leads_retention_months() RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO '' AS $f$
  SELECT 24 -- LEAD_RETENTION_MONTHS in src/lib/leads.ts (src/test/leadsAiSpend.test.ts keeps them equal)
$f$;

CREATE TABLE public.public_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  name text NOT NULL,
  marketing_consent boolean NOT NULL DEFAULT false,
  consent_text_version text NOT NULL,
  consent_at timestamptz NOT NULL DEFAULT now(),
  consent_source text NOT NULL,
  consent_language text NOT NULL,
  unsubscribed_at timestamptz,
  unsubscribe_token text NOT NULL DEFAULT ('ld_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  status text NOT NULL DEFAULT 'new',
  first_question text,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  contacted_at timestamptz,
  status_changed_at timestamptz,
  CONSTRAINT pl_email_unique UNIQUE (email),
  CONSTRAINT pl_token_unique UNIQUE (unsubscribe_token),
  CONSTRAINT pl_email CHECK (email = lower(email) AND length(email) BETWEEN 6 AND 254 AND email ~ '^[^[:space:]@]{1,64}@[^[:space:]@]+\.[^[:space:]@]{2,}$'),
  CONSTRAINT pl_name CHECK (name = btrim(name) AND length(name) BETWEEN 1 AND 80),
  CONSTRAINT pl_version CHECK (consent_text_version ~ '^[a-z0-9-]{1,40}$'),
  CONSTRAINT pl_source CHECK (consent_source ~ '^/[A-Za-z0-9/_-]{0,100}$'),
  CONSTRAINT pl_language CHECK (consent_language ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  CONSTRAINT pl_token CHECK (unsubscribe_token ~ '^ld_[0-9a-f]{64}$'),
  CONSTRAINT pl_status CHECK (status IN ('new', 'contacted', 'customer', 'do_not_contact')),
  CONSTRAINT pl_question CHECK (first_question IS NULL OR length(first_question) BETWEEN 1 AND 300),
  CONSTRAINT pl_unsubscribed CHECK (unsubscribed_at IS NULL OR NOT marketing_consent OR unsubscribed_at <= consent_at)
);
COMMENT ON TABLE public.public_leads IS
  'Visitor leads from the homepage Help assistant (docs/leads-ai-spend). Admin only, through admin_* functions. Deleted 24 months after the last contact.';
CREATE INDEX pl_last_seen ON public.public_leads (last_seen_at);
ALTER TABLE public.public_leads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.public_leads FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.public_leads TO service_role;
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR UPDATE OR DELETE ON public.public_leads
  FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();

CREATE TABLE public.public_lead_visitors (
  visitor_hash text PRIMARY KEY,
  lead_id uuid NOT NULL REFERENCES public.public_leads (id) ON DELETE CASCADE,
  linked_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT plv_hash CHECK (visitor_hash ~ '^[0-9a-f]{64}$')
);
COMMENT ON TABLE public.public_lead_visitors IS
  'Which hashed browser id (HMAC; never the raw id) gave which lead, so the public AI help can require name + email. Deleted with the lead.';
CREATE INDEX plv_lead ON public.public_lead_visitors (lead_id);
ALTER TABLE public.public_lead_visitors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.public_lead_visitors FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.public_lead_visitors TO service_role;
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR UPDATE OR DELETE ON public.public_lead_visitors
  FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();

-- Deletes leads past the retention period. Service role, or the database itself (pg_cron runs as postgres).
CREATE FUNCTION public.public_leads_purge() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE v_n integer;
BEGIN
  IF COALESCE(auth.role(), current_user) NOT IN ('service_role', 'postgres', 'supabase_admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  DELETE FROM public.public_leads l
   WHERE GREATEST(l.last_seen_at, COALESCE(l.contacted_at, l.last_seen_at))
         < now() - make_interval(months => public.public_leads_retention_months());
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END $f$;

-- A visitor gives name + email (the Edge Function public-help-ai, service role). Rate limited per hashed IP and per day,
-- in the same counters table. One row per email: the same email again updates it (name, last seen, the visitor link).
-- A tick gives (or renews) marketing consent; an unticked box never takes back consent given earlier (only the
-- unsubscribe link or an admin's "do not contact" does).
CREATE FUNCTION public.public_lead_submit(p_visitor text, p_ip text, p_name text, p_email text, p_marketing boolean,
  p_consent_version text, p_source text, p_language text, p_ip_max integer, p_total_max integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE
  v_today date := (now() AT TIME ZONE 'UTC')::date;
  v_name text := btrim(COALESCE(p_name, ''));
  v_email text := lower(btrim(COALESCE(p_email, '')));
  v_ip integer; v_total integer; v_id uuid;
BEGIN
  IF COALESCE(auth.role(), current_user) NOT IN ('service_role', 'postgres', 'supabase_admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF p_visitor IS NULL OR p_visitor !~ '^[0-9a-f]{64}$' OR p_ip IS NULL OR p_ip !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'PHL_BAD_KEY'; END IF;
  IF p_ip_max IS NULL OR p_ip_max NOT BETWEEN 1 AND 1000 OR p_total_max IS NULL OR p_total_max NOT BETWEEN 1 AND 100000 THEN
    RAISE EXCEPTION 'PHL_BAD_LIMIT';
  END IF;
  IF length(v_name) NOT BETWEEN 1 AND 80 OR length(v_email) NOT BETWEEN 6 AND 254
     OR v_email !~ '^[^[:space:]@]{1,64}@[^[:space:]@]+\.[^[:space:]@]{2,}$' OR p_marketing IS NULL
     OR COALESCE(p_consent_version, '') !~ '^[a-z0-9-]{1,40}$' OR COALESCE(p_source, '') !~ '^/[A-Za-z0-9/_-]{0,100}$'
     OR COALESCE(p_language, '') !~ '^[a-z]{2}(-[A-Z]{2})?$' THEN
    RAISE EXCEPTION 'PHL_BAD_INPUT';
  END IF;

  DELETE FROM public.public_help_ai_counters c WHERE c.day < v_today - 1;
  PERFORM public.public_leads_purge();

  INSERT INTO public.public_help_ai_counters (day, kind, key_hash) VALUES (v_today, 'lead_total', 'all'), (v_today, 'lead_ip', p_ip)
    ON CONFLICT (day, kind, key_hash) DO NOTHING;
  SELECT c.count INTO v_total FROM public.public_help_ai_counters c WHERE c.day = v_today AND c.kind = 'lead_total' AND c.key_hash = 'all' FOR UPDATE;
  SELECT c.count INTO v_ip FROM public.public_help_ai_counters c WHERE c.day = v_today AND c.kind = 'lead_ip' AND c.key_hash = p_ip FOR UPDATE;
  IF v_ip >= p_ip_max THEN RETURN jsonb_build_object('ok', false, 'reason', 'ip_limit'); END IF;
  IF v_total >= p_total_max THEN RETURN jsonb_build_object('ok', false, 'reason', 'daily_limit'); END IF;
  UPDATE public.public_help_ai_counters c SET count = c.count + 1, last_at = now()
   WHERE c.day = v_today AND ((c.kind = 'lead_total' AND c.key_hash = 'all') OR (c.kind = 'lead_ip' AND c.key_hash = p_ip));

  INSERT INTO public.public_leads AS l (email, name, marketing_consent, consent_text_version, consent_at, consent_source, consent_language)
  VALUES (v_email, v_name, p_marketing, p_consent_version, now(), p_source, p_language)
  ON CONFLICT (email) DO UPDATE SET
    name = EXCLUDED.name,
    last_seen_at = now(),
    marketing_consent = l.marketing_consent OR EXCLUDED.marketing_consent,
    consent_text_version = CASE WHEN EXCLUDED.marketing_consent THEN EXCLUDED.consent_text_version ELSE l.consent_text_version END,
    consent_at = CASE WHEN EXCLUDED.marketing_consent THEN now() ELSE l.consent_at END,
    consent_source = CASE WHEN EXCLUDED.marketing_consent THEN EXCLUDED.consent_source ELSE l.consent_source END,
    consent_language = CASE WHEN EXCLUDED.marketing_consent THEN EXCLUDED.consent_language ELSE l.consent_language END
  RETURNING l.id INTO v_id;

  INSERT INTO public.public_lead_visitors (visitor_hash, lead_id) VALUES (p_visitor, v_id)
    ON CONFLICT (visitor_hash) DO UPDATE SET lead_id = EXCLUDED.lead_id, linked_at = now();
  RETURN jsonb_build_object('ok', true);
END $f$;

-- Before an AI answer (public-help-ai, service role): has this hashed browser given name + email? If so, note the visit
-- and keep the first question they asked (only the first; later questions are not stored).
CREATE FUNCTION public.public_lead_touch(p_visitor text, p_question text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE v_id uuid;
BEGIN
  IF COALESCE(auth.role(), current_user) NOT IN ('service_role', 'postgres', 'supabase_admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF p_visitor IS NULL OR p_visitor !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'PHL_BAD_KEY'; END IF;
  SELECT v.lead_id INTO v_id FROM public.public_lead_visitors v WHERE v.visitor_hash = p_visitor;
  IF v_id IS NULL THEN RETURN false; END IF;
  UPDATE public.public_leads l
     SET last_seen_at = now(),
         first_question = COALESCE(l.first_question, NULLIF(left(btrim(COALESCE(p_question, '')), 300), ''))
   WHERE l.id = v_id;
  RETURN FOUND;
END $f$;

-- The unsubscribe link (/unsubscribe?token=ld_...). Public: anyone holding the link may use it. The same (empty) answer
-- for a valid, unknown, repeated or malformed token, so it reveals nothing about who is on the list.
CREATE FUNCTION public.lead_unsubscribe(_token text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
BEGIN
  IF _token IS NULL OR _token !~ '^ld_[0-9a-f]{64}$' THEN RETURN; END IF;
  UPDATE public.public_leads l SET marketing_consent = false, unsubscribed_at = COALESCE(l.unsubscribed_at, now())
   WHERE l.unsubscribe_token = _token AND (l.marketing_consent OR l.unsubscribed_at IS NULL);
END $f$;

-- Admin: the Leads card on /admin.
CREATE FUNCTION public.admin_leads_summary() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
BEGIN
  PERFORM public.require_aal2_admin(); -- phase25 mfa guard
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  RETURN (
    SELECT jsonb_build_object(
      'total', count(*),
      'last_7_days', count(*) FILTER (WHERE l.first_seen_at >= now() - interval '7 days'),
      'marketing_consent', count(*) FILTER (WHERE l.marketing_consent),
      'unsubscribed', count(*) FILTER (WHERE l.unsubscribed_at IS NOT NULL AND NOT l.marketing_consent),
      'customers', count(*) FILTER (WHERE EXISTS (SELECT 1 FROM auth.users u WHERE lower(u.email) = l.email)))
    FROM public.public_leads l);
END $f$;

-- Admin: /admin/leads. Search (name or email), a filter, newest first, paged.
CREATE FUNCTION public.admin_list_leads(p_search text DEFAULT NULL, p_filter text DEFAULT 'all', p_limit integer DEFAULT 100, p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE
  v_search text := NULLIF(btrim(COALESCE(p_search, '')), '');
  v_filter text := COALESCE(p_filter, 'all');
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 100), 1), 500);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
BEGIN
  PERFORM public.require_aal2_admin(); -- phase25 mfa guard
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF v_filter NOT IN ('all', 'consent', 'no_consent', 'unsubscribed', 'became_customer', 'new', 'contacted', 'customer', 'do_not_contact') THEN
    RAISE EXCEPTION 'Invalid filter';
  END IF;
  IF length(v_search) > 100 THEN RAISE EXCEPTION 'Search too long'; END IF;
  RETURN (
    WITH x AS (
      SELECT l.*, EXISTS (SELECT 1 FROM auth.users u WHERE lower(u.email) = l.email) AS became_customer
        FROM public.public_leads l
       WHERE (v_search IS NULL OR strpos(lower(l.name), lower(v_search)) > 0 OR strpos(l.email, lower(v_search)) > 0)
    ), f AS (
      SELECT * FROM x WHERE CASE v_filter
        WHEN 'all' THEN true
        WHEN 'consent' THEN x.marketing_consent
        WHEN 'no_consent' THEN NOT x.marketing_consent
        WHEN 'unsubscribed' THEN x.unsubscribed_at IS NOT NULL AND NOT x.marketing_consent
        WHEN 'became_customer' THEN x.became_customer
        ELSE x.status = v_filter END
    )
    SELECT jsonb_build_object(
      'total', (SELECT count(*) FROM f),
      'rows', COALESCE((SELECT jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.name, 'email', p.email, 'marketing_consent', p.marketing_consent,
          'consent_at', p.consent_at, 'consent_text_version', p.consent_text_version, 'source', p.consent_source,
          'language', p.consent_language, 'unsubscribed_at', p.unsubscribed_at, 'status', p.status,
          'first_question', p.first_question, 'first_seen_at', p.first_seen_at, 'last_seen_at', p.last_seen_at,
          'contacted_at', p.contacted_at, 'became_customer', p.became_customer) ORDER BY p.first_seen_at DESC, p.id)
        FROM (SELECT * FROM f ORDER BY f.first_seen_at DESC, f.id LIMIT v_limit OFFSET v_offset) p), '[]'::jsonb)));
END $f$;

CREATE FUNCTION public.admin_set_lead_status(p_id uuid, p_status text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE v_old text;
BEGIN
  PERFORM public.require_aal2_admin(); -- phase25 mfa guard
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF p_status IS NULL OR p_status NOT IN ('new', 'contacted', 'customer', 'do_not_contact') THEN RAISE EXCEPTION 'Invalid status'; END IF;
  SELECT l.status INTO v_old FROM public.public_leads l WHERE l.id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found'; END IF;
  UPDATE public.public_leads l
     SET status = p_status, status_changed_at = now(),
         contacted_at = CASE WHEN p_status = 'contacted' THEN now() ELSE l.contacted_at END,
         -- "Do not contact" also ends marketing consent; ticking the box again later is a new consent.
         marketing_consent = CASE WHEN p_status = 'do_not_contact' THEN false ELSE l.marketing_consent END
   WHERE l.id = p_id;
  INSERT INTO public.admin_audit_logs (admin_id, admin_email, action, target_type, target_id, details, status)
  VALUES (auth.uid(), (SELECT p.email FROM public.profiles p WHERE p.id = auth.uid()), 'lead_status_changed', 'public_lead', p_id::text,
          jsonb_build_object('from', v_old, 'to', p_status), 'success');
  RETURN jsonb_build_object('ok', true, 'status', p_status);
END $f$;

-- Permanent. The audit row keeps only the lead's id (never the name or email, which are the point of deleting).
CREATE FUNCTION public.admin_delete_lead(p_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
BEGIN
  PERFORM public.require_aal2_admin(); -- phase25 mfa guard
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  DELETE FROM public.public_leads l WHERE l.id = p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lead not found'; END IF;
  INSERT INTO public.admin_audit_logs (admin_id, admin_email, action, target_type, target_id, details, status)
  VALUES (auth.uid(), (SELECT p.email FROM public.profiles p WHERE p.id = auth.uid()), 'lead_deleted', 'public_lead', p_id::text, '{}'::jsonb, 'success');
  RETURN jsonb_build_object('ok', true);
END $f$;

-- CSV exports. 'marketing': only people with marketing consent who are not "do not contact". 'all': every enquiry (for
-- answering their own question only). Each export writes an audit row with the kind and the row count.
CREATE FUNCTION public.admin_export_leads(p_kind text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE v_rows jsonb;
BEGIN
  PERFORM public.require_aal2_admin(); -- phase25 mfa guard
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('marketing', 'all') THEN RAISE EXCEPTION 'Invalid export'; END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'name', l.name, 'email', l.email, 'marketing_consent', l.marketing_consent, 'consent_at', l.consent_at,
      'consent_text_version', l.consent_text_version, 'source', l.consent_source, 'language', l.consent_language,
      'unsubscribed_at', l.unsubscribed_at, 'status', l.status, 'first_question', l.first_question,
      'first_seen_at', l.first_seen_at, 'last_seen_at', l.last_seen_at,
      'became_customer', EXISTS (SELECT 1 FROM auth.users u WHERE lower(u.email) = l.email)) ORDER BY l.first_seen_at, l.id), '[]'::jsonb)
    INTO v_rows
    FROM public.public_leads l
   WHERE p_kind = 'all' OR (l.marketing_consent AND l.status <> 'do_not_contact');
  INSERT INTO public.admin_audit_logs (admin_id, admin_email, action, target_type, target_id, details, status)
  VALUES (auth.uid(), (SELECT p.email FROM public.profiles p WHERE p.id = auth.uid()), 'leads_exported', 'public_lead', NULL,
          jsonb_build_object('kind', p_kind, 'rows', jsonb_array_length(v_rows)), 'success');
  RETURN v_rows;
END $f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Part B: AI spend
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE public.ai_spend_settings (
  id boolean PRIMARY KEY DEFAULT true,
  threshold_gbp numeric(10,2) NOT NULL DEFAULT 50,
  warn_percent integer NOT NULL DEFAULT 80,
  gbp_per_usd numeric(8,4) NOT NULL DEFAULT 0.80,
  alert_email text,
  auto_pause_public_help boolean NOT NULL DEFAULT false,
  public_help_paused_month date,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  CONSTRAINT ass_one_row CHECK (id),
  CONSTRAINT ass_threshold CHECK (threshold_gbp > 0 AND threshold_gbp <= 100000),
  CONSTRAINT ass_warn CHECK (warn_percent BETWEEN 1 AND 99),
  CONSTRAINT ass_rate CHECK (gbp_per_usd > 0 AND gbp_per_usd < 10),
  CONSTRAINT ass_email CHECK (alert_email IS NULL OR (alert_email = lower(alert_email) AND length(alert_email) BETWEEN 6 AND 254
                                AND alert_email ~ '^[^[:space:]@]{1,64}@[^[:space:]@]+\.[^[:space:]@]{2,}$')),
  CONSTRAINT ass_paused CHECK (public_help_paused_month IS NULL OR extract(day FROM public_help_paused_month) = 1)
);
COMMENT ON TABLE public.ai_spend_settings IS 'AI spend alert settings (docs/leads-ai-spend). One row. Admin only, through admin_* functions.';
ALTER TABLE public.ai_spend_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_spend_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.ai_spend_settings TO service_role;
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR UPDATE OR DELETE ON public.ai_spend_settings
  FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
INSERT INTO public.ai_spend_settings (id) VALUES (true);

CREATE TABLE public.ai_spend_alerts (
  month date NOT NULL,
  level text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  claimed_until timestamptz,
  spend_gbp numeric(12,2),
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT asa_pkey PRIMARY KEY (month, level),
  CONSTRAINT asa_month CHECK (extract(day FROM month) = 1),
  CONSTRAINT asa_level CHECK (level IN ('warning', 'limit')),
  CONSTRAINT asa_status CHECK (status IN ('pending', 'sent', 'failed', 'superseded')),
  CONSTRAINT asa_sent CHECK ((status = 'sent') = (sent_at IS NOT NULL)),
  CONSTRAINT asa_error CHECK (last_error IS NULL OR last_error ~ '^[a-z0-9_]{1,60}$'),
  CONSTRAINT asa_attempts CHECK (attempts >= 0)
);
COMMENT ON TABLE public.ai_spend_alerts IS
  'One row per month and level (warning, limit). Marked sent only after the mail server accepted the email; otherwise retried.';
ALTER TABLE public.ai_spend_alerts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_spend_alerts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.ai_spend_alerts TO service_role;
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR UPDATE OR DELETE ON public.ai_spend_alerts
  FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();

-- Every AI call's cost by calendar month (Europe/London) and feature. user_id may be NULL (the public AI help, or a
-- deleted account): it is not used here. Not readable by anon or authenticated.
CREATE VIEW public.ai_spend_monthly WITH (security_invoker = true) AS
  SELECT (date_trunc('month', l.created_at AT TIME ZONE 'Europe/London'))::date AS month,
         COALESCE(l.feature, 'other') AS feature,
         count(*) AS calls,
         COALESCE(sum(l.cost_usd_micros), 0)::bigint AS usd_micros,
         count(*) FILTER (WHERE l.cost_usd_micros IS NULL) AS unpriced_calls
    FROM public.ai_credit_ledger l
   WHERE l.event = 'usage'
   GROUP BY 1, 2;
REVOKE ALL ON public.ai_spend_monthly FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.ai_spend_monthly TO service_role;

CREATE FUNCTION public._mask_email(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO '' AS $f$
  SELECT CASE WHEN p IS NULL THEN NULL
    ELSE left(split_part(p, '@', 1), 2) || '•••@' || split_part(p, '@', 2) END
$f$;
REVOKE ALL ON FUNCTION public._mask_email(text) FROM PUBLIC, anon, authenticated;

-- The month's spend (internal: no caller check, so nobody but the functions below may run it). p_month: any day in the
-- month (default: this month in Europe/London). Amounts: usd_micros (exact, from the ledger) and gbp (an estimate at the
-- settings rate, rounded to the penny).
CREATE FUNCTION public._ai_spend_month(p_month date) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path TO '' AS $f$
DECLARE
  s public.ai_spend_settings;
  v_month date := date_trunc('month', COALESCE(p_month, (now() AT TIME ZONE 'Europe/London')::date))::date;
  v_from timestamptz := v_month::timestamp AT TIME ZONE 'Europe/London';
  v_to timestamptz := (v_month + interval '1 month')::timestamp AT TIME ZONE 'Europe/London';
  v_micros bigint; v_calls bigint; v_unpriced bigint; v_gbp numeric; v_pct numeric;
BEGIN
  SELECT * INTO s FROM public.ai_spend_settings WHERE id;
  SELECT COALESCE(sum(l.cost_usd_micros), 0), count(*), count(*) FILTER (WHERE l.cost_usd_micros IS NULL)
    INTO v_micros, v_calls, v_unpriced
    FROM public.ai_credit_ledger l WHERE l.event = 'usage' AND l.created_at >= v_from AND l.created_at < v_to;
  v_gbp := round(v_micros * s.gbp_per_usd / 1000000.0, 2);
  v_pct := round(v_gbp * 100 / s.threshold_gbp, 1);
  RETURN jsonb_build_object(
    'month', to_char(v_month, 'YYYY-MM'), 'from', v_from, 'to', v_to,
    'usd_micros', v_micros, 'gbp', v_gbp, 'gbp_per_usd', s.gbp_per_usd, 'estimate', true,
    'calls', v_calls, 'unpriced_calls', v_unpriced,
    'threshold_gbp', s.threshold_gbp, 'warn_percent', s.warn_percent, 'percent', v_pct,
    'level', CASE WHEN v_pct >= 100 THEN 'limit' WHEN v_pct >= s.warn_percent THEN 'warning' ELSE 'ok' END,
    'public_help_paused', s.public_help_paused_month = v_month,
    'by_feature', COALESCE((SELECT jsonb_agg(jsonb_build_object('feature', f.feature, 'calls', f.calls, 'usd_micros', f.micros,
                     'gbp', round(f.micros * s.gbp_per_usd / 1000000.0, 2)) ORDER BY f.micros DESC, f.feature)
        FROM (SELECT COALESCE(l.feature, 'other') AS feature, count(*) AS calls, COALESCE(sum(l.cost_usd_micros), 0) AS micros
                FROM public.ai_credit_ledger l WHERE l.event = 'usage' AND l.created_at >= v_from AND l.created_at < v_to
               GROUP BY 1) f), '[]'::jsonb),
    'updated_at', now());
END $f$;

-- The same for the service role or the database (the documented "ai_spend_month(month)"). Admins: admin_ai_spend_month.
CREATE FUNCTION public.ai_spend_month(p_month date DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
BEGIN
  IF COALESCE(auth.role(), current_user) NOT IN ('service_role', 'postgres', 'supabase_admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  RETURN public._ai_spend_month(p_month);
END $f$;

-- Admin: the "AI spend this month" card and banner, and the alert emails' state.
CREATE FUNCTION public.admin_ai_spend_month(p_month date DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE v jsonb; v_month date;
BEGIN
  PERFORM public.require_aal2_admin(); -- phase25 mfa guard
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  v := public._ai_spend_month(p_month);
  v_month := to_date(v ->> 'month', 'YYYY-MM');
  RETURN v || jsonb_build_object(
    'alert_email_set', (SELECT s.alert_email IS NOT NULL FROM public.ai_spend_settings s WHERE s.id),
    'alerts', COALESCE((SELECT jsonb_agg(jsonb_build_object('level', a.level, 'status', a.status, 'attempts', a.attempts,
                 'last_error', a.last_error, 'sent_at', a.sent_at) ORDER BY a.level DESC)
               FROM public.ai_spend_alerts a WHERE a.month = v_month), '[]'::jsonb));
END $f$;

CREATE FUNCTION public.admin_ai_spend_settings() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
BEGIN
  PERFORM public.require_aal2_admin(); -- phase25 mfa guard
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  RETURN (SELECT jsonb_build_object('threshold_gbp', s.threshold_gbp, 'warn_percent', s.warn_percent, 'gbp_per_usd', s.gbp_per_usd,
            'alert_email_masked', public._mask_email(s.alert_email), 'auto_pause_public_help', s.auto_pause_public_help,
            'public_help_paused_month', s.public_help_paused_month, 'updated_at', s.updated_at)
            FROM public.ai_spend_settings s WHERE s.id);
END $f$;

-- p_alert_email: NULL keeps the current address, '' removes it. Turning the automatic pause off also ends a pause.
CREATE FUNCTION public.admin_set_ai_spend_settings(p_threshold_gbp numeric, p_warn_percent integer, p_gbp_per_usd numeric,
  p_alert_email text DEFAULT NULL, p_auto_pause_public_help boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE
  o public.ai_spend_settings;
  v_email text := CASE WHEN p_alert_email IS NULL THEN NULL ELSE lower(btrim(p_alert_email)) END;
BEGIN
  PERFORM public.require_aal2_admin(); -- phase25 mfa guard
  IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF p_threshold_gbp IS NULL OR p_threshold_gbp <= 0 OR p_threshold_gbp > 100000 THEN RAISE EXCEPTION 'Threshold must be between £0.01 and £100,000'; END IF;
  IF p_warn_percent IS NULL OR p_warn_percent NOT BETWEEN 1 AND 99 THEN RAISE EXCEPTION 'Warning level must be between 1%% and 99%%'; END IF;
  IF p_gbp_per_usd IS NULL OR p_gbp_per_usd <= 0 OR p_gbp_per_usd >= 10 THEN RAISE EXCEPTION 'Rate must be above 0 and below 10'; END IF;
  IF p_auto_pause_public_help IS NULL THEN RAISE EXCEPTION 'Invalid pause setting'; END IF;
  IF v_email <> '' AND (length(v_email) NOT BETWEEN 6 AND 254 OR v_email !~ '^[^[:space:]@]{1,64}@[^[:space:]@]+\.[^[:space:]@]{2,}$') THEN
    RAISE EXCEPTION 'Enter a valid email address';
  END IF;
  SELECT * INTO o FROM public.ai_spend_settings WHERE id FOR UPDATE;
  UPDATE public.ai_spend_settings s SET
    threshold_gbp = round(p_threshold_gbp, 2), warn_percent = p_warn_percent, gbp_per_usd = round(p_gbp_per_usd, 4),
    alert_email = CASE WHEN v_email IS NULL THEN s.alert_email WHEN v_email = '' THEN NULL ELSE v_email END,
    auto_pause_public_help = p_auto_pause_public_help,
    public_help_paused_month = CASE WHEN p_auto_pause_public_help THEN s.public_help_paused_month END,
    updated_at = now(), updated_by = auth.uid()
   WHERE s.id;
  INSERT INTO public.admin_audit_logs (admin_id, admin_email, action, target_type, target_id, details, status)
  VALUES (auth.uid(), (SELECT p.email FROM public.profiles p WHERE p.id = auth.uid()), 'ai_spend_settings_changed', 'ai_spend_settings', NULL,
          jsonb_build_object(
            'threshold_gbp', jsonb_build_array(o.threshold_gbp, round(p_threshold_gbp, 2)),
            'warn_percent', jsonb_build_array(o.warn_percent, p_warn_percent),
            'gbp_per_usd', jsonb_build_array(o.gbp_per_usd, round(p_gbp_per_usd, 4)),
            'alert_email_changed', v_email IS NOT NULL AND v_email IS DISTINCT FROM COALESCE(o.alert_email, ''),
            'auto_pause_public_help', jsonb_build_array(o.auto_pause_public_help, p_auto_pause_public_help)), 'success');
  RETURN public.admin_ai_spend_settings();
END $f$;

-- The 30-minute check (Edge Function ai-spend-check, service role). Works out the highest level this month has reached
-- (limit at 100% of the threshold, warning at warn_percent), and claims that level's email for 5 minutes so two runs
-- can't both send it. A warning not yet sent when the limit is reached is "superseded" (one email, the limit one).
-- No alert email set: the level is marked failed ('no_alert_email') and tried again next run. Returns {due: null} when
-- there is nothing to send. Also turns on the automatic pause, when that setting is on and the limit is reached.
CREATE FUNCTION public.ai_spend_alert_due() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE
  v jsonb := public._ai_spend_month(NULL);
  v_month date := to_date(v ->> 'month', 'YYYY-MM');
  v_level text := v ->> 'level';
  s public.ai_spend_settings;
  v_claimed boolean;
BEGIN
  IF COALESCE(auth.role(), current_user) NOT IN ('service_role', 'postgres', 'supabase_admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF v_level = 'ok' THEN RETURN jsonb_build_object('due', NULL, 'spend', v); END IF;
  SELECT * INTO s FROM public.ai_spend_settings WHERE id FOR UPDATE;
  IF v_level = 'limit' AND s.auto_pause_public_help AND s.public_help_paused_month IS DISTINCT FROM v_month THEN
    UPDATE public.ai_spend_settings SET public_help_paused_month = v_month WHERE id;
    v := v || jsonb_build_object('public_help_paused', true);
  END IF;

  INSERT INTO public.ai_spend_alerts (month, level) VALUES (v_month, v_level) ON CONFLICT (month, level) DO NOTHING;
  IF v_level = 'limit' THEN
    INSERT INTO public.ai_spend_alerts (month, level, status) VALUES (v_month, 'warning', 'superseded')
      ON CONFLICT (month, level) DO UPDATE SET status = 'superseded', claimed_until = NULL
      WHERE public.ai_spend_alerts.status IN ('pending', 'failed');
  END IF;

  UPDATE public.ai_spend_alerts a SET claimed_until = now() + interval '5 minutes', attempts = a.attempts + 1
   WHERE a.month = v_month AND a.level = v_level AND a.status IN ('pending', 'failed')
     AND (a.claimed_until IS NULL OR a.claimed_until < now());
  v_claimed := FOUND;
  IF NOT v_claimed THEN RETURN jsonb_build_object('due', NULL, 'spend', v); END IF;
  IF s.alert_email IS NULL THEN
    UPDATE public.ai_spend_alerts a SET status = 'failed', last_error = 'no_alert_email', claimed_until = NULL
     WHERE a.month = v_month AND a.level = v_level;
    RETURN jsonb_build_object('due', NULL, 'spend', v, 'reason', 'no_alert_email');
  END IF;
  RETURN jsonb_build_object('due', jsonb_build_object('month', v_month, 'level', v_level, 'to', s.alert_email), 'spend', v);
END $f$;

-- After the send: p_ok true marks the email sent (only then); false records a short error code and frees it for the next run.
CREATE FUNCTION public.ai_spend_alert_finish(p_month date, p_level text, p_ok boolean, p_error text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
BEGIN
  IF COALESCE(auth.role(), current_user) NOT IN ('service_role', 'postgres', 'supabase_admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF p_ok IS NULL THEN RAISE EXCEPTION 'Invalid outcome'; END IF;
  UPDATE public.ai_spend_alerts a SET
    status = CASE WHEN p_ok THEN 'sent' ELSE 'failed' END,
    sent_at = CASE WHEN p_ok THEN now() END,
    last_error = CASE WHEN p_ok THEN NULL ELSE COALESCE(substring(lower(COALESCE(p_error, '')) FROM '^[a-z0-9_]{1,60}'), 'send_failed') END,
    spend_gbp = CASE WHEN p_ok THEN (public._ai_spend_month(p_month) ->> 'gbp')::numeric ELSE a.spend_gbp END,
    claimed_until = NULL
   WHERE a.month = p_month AND a.level = p_level AND a.status IN ('pending', 'failed');
END $f$;

-- public-help-ai asks this (service role): true while the automatic pause is on for the current month.
CREATE FUNCTION public.public_help_ai_paused() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
  SELECT COALESCE((SELECT s.public_help_paused_month = date_trunc('month', (now() AT TIME ZONE 'Europe/London'))::date
                     FROM public.ai_spend_settings s WHERE s.id), false)
$f$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Who may run what. Nothing is executable by PUBLIC; admin functions by authenticated (they check is_super_admin and
-- two-step sign-in inside); Edge Function ones by the service role only; the unsubscribe link by anyone.
-- ---------------------------------------------------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public._ai_spend_month(date) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.public_leads_retention_months(), public.public_leads_purge(),
  public.public_lead_submit(text, text, text, text, boolean, text, text, text, integer, integer), public.public_lead_touch(text, text),
  public.lead_unsubscribe(text), public.admin_leads_summary(), public.admin_list_leads(text, text, integer, integer),
  public.admin_set_lead_status(uuid, text), public.admin_delete_lead(uuid), public.admin_export_leads(text),
  public.ai_spend_month(date), public.admin_ai_spend_month(date), public.admin_ai_spend_settings(),
  public.admin_set_ai_spend_settings(numeric, integer, numeric, text, boolean), public.ai_spend_alert_due(),
  public.ai_spend_alert_finish(date, text, boolean, text), public.public_help_ai_paused()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_leads_retention_months(), public.public_leads_purge(),
  public.public_lead_submit(text, text, text, text, boolean, text, text, text, integer, integer), public.public_lead_touch(text, text),
  public.ai_spend_month(date), public.ai_spend_alert_due(), public.ai_spend_alert_finish(date, text, boolean, text),
  public.public_help_ai_paused()
  TO service_role;
GRANT EXECUTE ON FUNCTION public.lead_unsubscribe(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_leads_summary(), public.admin_list_leads(text, text, integer, integer),
  public.admin_set_lead_status(uuid, text), public.admin_delete_lead(uuid), public.admin_export_leads(text),
  public.admin_ai_spend_month(date), public.admin_ai_spend_settings(),
  public.admin_set_ai_spend_settings(numeric, integer, numeric, text, boolean)
  TO authenticated;

COMMIT;
