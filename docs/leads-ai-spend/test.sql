-- Leads and AI spend tests (DISPOSABLE local Postgres only). Run by docs/leads-ai-spend/run-test.sh after the fixture and
-- the proposal. One transaction, rolled back. Fictional people only.
-- S: platform super admin. C: an ordinary customer. M: the demo account.
\set ON_ERROR_STOP 1
BEGIN;
\i docs/phase37/test-helpers.sql
INSERT INTO auth.users (id, email) VALUES
  ('fd000000-0000-4000-8000-0000000000a5', 's@example.test'), ('fd000000-0000-4000-8000-0000000000c1', 'Ann@Example.test'),
  ('fd000000-0000-4000-8000-0000000000e6', 'm@example.test');
INSERT INTO public.profiles (id, email) SELECT id, email FROM auth.users WHERE id::text LIKE 'fd000000%' ON CONFLICT (id) DO NOTHING;
INSERT INTO public.user_roles (user_id, role) VALUES ('fd000000-0000-4000-8000-0000000000a5', 'super_admin'), ('fd000000-0000-4000-8000-0000000000c1', 'user');
INSERT INTO public.demo_readonly_users (user_id) VALUES ('fd000000-0000-4000-8000-0000000000e6');
CREATE FUNCTION pg_temp.as_user(u text, aal text DEFAULT 'aal1') RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated', 'aal', aal)::text, true) $$;
CREATE FUNCTION pg_temp.as_service() RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true) $$;
GRANT EXECUTE ON FUNCTION pg_temp.as_user(text, text), pg_temp.as_service() TO PUBLIC;
CREATE FUNCTION pg_temp.h(c text) RETURNS text LANGUAGE sql AS $$ SELECT repeat(c, 64) $$;
GRANT EXECUTE ON FUNCTION pg_temp.h(text) TO PUBLIC;

\echo '== leads: submit, one row per email, consent record'
SELECT pg_temp.as_service();
SET ROLE service_role;
DO $$
DECLARE r jsonb; l public.public_leads;
BEGIN
  r := public.public_lead_submit(pg_temp.h('1'), pg_temp.h('a'), '  Ann Example ', ' Ann@Example.TEST ', false, 'lead-form-v1', '/', 'en-GB', 10, 300);
  PERFORM pg_temp.ok(r = '{"ok": true}'::jsonb, 'a lead is accepted');
  SELECT * INTO l FROM public.public_leads;
  PERFORM pg_temp.ok(l.email = 'ann@example.test' AND l.name = 'Ann Example', 'email lower-cased and trimmed, name trimmed');
  PERFORM pg_temp.ok(NOT l.marketing_consent AND l.consent_text_version = 'lead-form-v1' AND l.consent_source = '/' AND l.consent_language = 'en-GB'
                     AND l.consent_at IS NOT NULL, 'the choice (no marketing) is recorded with the text version, page, language and time');
  PERFORM pg_temp.ok(l.status = 'new' AND l.unsubscribe_token ~ '^ld_[0-9a-f]{64}$', 'status new; a random unsubscribe token');
  r := public.public_lead_submit(pg_temp.h('2'), pg_temp.h('a'), 'Ann E', 'ann@example.test', true, 'lead-form-v1', '/pricing', 'en-GB', 10, 300);
  PERFORM pg_temp.ok((SELECT count(*) FROM public.public_leads) = 1, 'the same email again: still one row');
  SELECT * INTO l FROM public.public_leads;
  PERFORM pg_temp.ok(l.name = 'Ann E' AND l.marketing_consent AND l.consent_source = '/pricing', 'it updates the name and records the new consent');
  PERFORM pg_temp.ok(l.last_seen_at >= l.first_seen_at, 'last seen updated');
  r := public.public_lead_submit(pg_temp.h('3'), pg_temp.h('a'), 'Ann E', 'ann@example.test', false, 'lead-form-v1', '/', 'en-GB', 10, 300);
  PERFORM pg_temp.ok((SELECT marketing_consent AND consent_source = '/pricing' FROM public.public_leads), 'an unticked box later does not take consent back');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.public_lead_visitors WHERE lead_id = l.id) = 3, 'each browser (hashed) is linked to the lead');
  PERFORM pg_temp.ok(NOT EXISTS (SELECT 1 FROM public.public_leads WHERE email LIKE '%' || pg_temp.h('a') || '%')
                     AND NOT EXISTS (SELECT 1 FROM public.public_help_ai_counters WHERE key_hash !~ '^([0-9a-f]{64}|all)$'), 'only hashes in the counters');

  PERFORM pg_temp.fails($q$SELECT public.public_lead_submit(pg_temp.h('4'), pg_temp.h('b'), '', 'x@example.test', false, 'lead-form-v1', '/', 'en-GB', 10, 300)$q$, 'PHL_BAD_INPUT', 'an empty name is refused');
  PERFORM pg_temp.fails($q$SELECT public.public_lead_submit(pg_temp.h('4'), pg_temp.h('b'), repeat('n', 81), 'x@example.test', false, 'lead-form-v1', '/', 'en-GB', 10, 300)$q$, 'PHL_BAD_INPUT', 'a name over 80 characters is refused');
  PERFORM pg_temp.fails($q$SELECT public.public_lead_submit(pg_temp.h('4'), pg_temp.h('b'), 'X', 'not-an-email', false, 'lead-form-v1', '/', 'en-GB', 10, 300)$q$, 'PHL_BAD_INPUT', 'a bad email is refused');
  PERFORM pg_temp.fails($q$SELECT public.public_lead_submit(pg_temp.h('4'), pg_temp.h('b'), 'X', repeat('x', 250) || '@e.co', false, 'lead-form-v1', '/', 'en-GB', 10, 300)$q$, 'PHL_BAD_INPUT', 'a too-long email is refused');
  PERFORM pg_temp.fails($q$SELECT public.public_lead_submit(pg_temp.h('4'), pg_temp.h('b'), 'X', 'x@example.test', NULL, 'lead-form-v1', '/', 'en-GB', 10, 300)$q$, 'PHL_BAD_INPUT', 'the marketing choice must be given (true or false)');
  PERFORM pg_temp.fails($q$SELECT public.public_lead_submit(pg_temp.h('4'), pg_temp.h('b'), 'X', 'x@example.test', false, 'lead-form-v1', 'https://evil.test/', 'en-GB', 10, 300)$q$, 'PHL_BAD_INPUT', 'the source is a path on this site only');
  PERFORM pg_temp.fails($q$SELECT public.public_lead_submit('1.2.3.4', pg_temp.h('b'), 'X', 'x@example.test', false, 'lead-form-v1', '/', 'en-GB', 10, 300)$q$, 'PHL_BAD_KEY', 'a raw id or IP can not be passed');
END $$;

\echo '== leads: rate limits per hashed IP and per day'
DO $$
DECLARE r jsonb;
BEGIN
  FOR i IN 1..2 LOOP
    r := public.public_lead_submit(pg_temp.h('5'), pg_temp.h('c'), 'P' || i, 'p' || i || '@example.test', false, 'lead-form-v1', '/', 'en-GB', 2, 300);
  END LOOP;
  r := public.public_lead_submit(pg_temp.h('5'), pg_temp.h('c'), 'P3', 'p3@example.test', false, 'lead-form-v1', '/', 'en-GB', 2, 300);
  PERFORM pg_temp.ok(r = '{"ok": false, "reason": "ip_limit"}'::jsonb AND NOT EXISTS (SELECT 1 FROM public.public_leads WHERE email = 'p3@example.test'),
                     'over the per-IP limit: refused, nothing stored');
  r := public.public_lead_submit(pg_temp.h('6'), pg_temp.h('d'), 'Q', 'q@example.test', false, 'lead-form-v1', '/', 'en-GB', 10, 5);
  PERFORM pg_temp.ok(r = '{"ok": false, "reason": "daily_limit"}'::jsonb, 'over the daily total: refused');
END $$;

\echo '== leads: the AI help requires a lead; the first question is kept, later ones are not'
DO $$
BEGIN
  PERFORM pg_temp.ok(public.public_lead_touch(pg_temp.h('9'), 'hello') = false, 'an unknown browser has no lead');
  PERFORM pg_temp.ok(public.public_lead_touch(pg_temp.h('1'), '  Does it do invoices?  '), 'a known browser does');
  PERFORM pg_temp.ok(public.public_lead_touch(pg_temp.h('2'), 'A second question'), 'another of their browsers too');
  PERFORM pg_temp.ok((SELECT first_question FROM public.public_leads WHERE email = 'ann@example.test') = 'Does it do invoices?', 'only the first question is stored');
END $$;
RESET ROLE;

\echo '== unsubscribe: public, same answer for every token'
DO $$
DECLARE v_token text := (SELECT unsubscribe_token FROM public.public_leads WHERE email = 'ann@example.test');
BEGIN
  PERFORM set_config('pg_temp_token.v', v_token, true);
END $$;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SET ROLE anon;
DO $$
BEGIN
  PERFORM public.lead_unsubscribe(current_setting('pg_temp_token.v'));
  PERFORM public.lead_unsubscribe(current_setting('pg_temp_token.v'));
  PERFORM public.lead_unsubscribe('ld_' || repeat('0', 64));
  PERFORM public.lead_unsubscribe('nonsense');
  PERFORM public.lead_unsubscribe(NULL);
  PERFORM pg_temp.ok(true, 'anon can use the link; valid, repeated, unknown and malformed tokens all return the same (nothing)');
  PERFORM pg_temp.fails($q$SELECT * FROM public.public_leads$q$, 'permission denied', 'anon cannot read leads');
  PERFORM pg_temp.fails($q$SELECT * FROM public.ai_spend_settings$q$, 'permission denied', 'anon cannot read the spend settings');
  PERFORM pg_temp.fails($q$SELECT * FROM public.ai_spend_monthly$q$, 'permission denied', 'anon cannot read the spend view');
  PERFORM pg_temp.fails($q$SELECT public.public_lead_submit(pg_temp.h('1'), pg_temp.h('a'), 'X', 'x@example.test', false, 'lead-form-v1', '/', 'en-GB', 10, 300)$q$, 'permission denied', 'anon cannot add a lead directly (only the Edge Function)');
  PERFORM pg_temp.fails($q$SELECT public.ai_spend_month(NULL)$q$, 'permission denied', 'anon cannot read the spend');
  PERFORM pg_temp.fails($q$SELECT public.admin_list_leads()$q$, 'permission denied', 'anon cannot list leads');
END $$;
RESET ROLE;
DO $$
BEGIN
  PERFORM pg_temp.ok((SELECT NOT marketing_consent AND unsubscribed_at IS NOT NULL FROM public.public_leads WHERE email = 'ann@example.test'),
                     'the link turned marketing off and recorded when');
END $$;

\echo '== no direct table access for signed-in people; admin functions are for super admins with two-step sign-in'
SELECT pg_temp.as_user('fd000000-0000-4000-8000-0000000000c1', 'aal2');
SET ROLE authenticated;
DO $$
BEGIN
  PERFORM pg_temp.fails($q$SELECT * FROM public.public_leads$q$, 'permission denied', 'a customer cannot read leads');
  PERFORM pg_temp.fails($q$SELECT * FROM public.public_lead_visitors$q$, 'permission denied', 'nor the browser links');
  PERFORM pg_temp.fails($q$SELECT * FROM public.ai_spend_alerts$q$, 'permission denied', 'nor the alerts');
  PERFORM pg_temp.fails($q$UPDATE public.ai_spend_settings SET threshold_gbp = 1$q$, 'permission denied', 'nor change the settings');
  PERFORM pg_temp.fails($q$SELECT public.admin_leads_summary()$q$, 'Not authorized', 'a customer cannot call the admin summary');
  PERFORM pg_temp.fails($q$SELECT public.admin_list_leads()$q$, 'Not authorized', 'nor the list');
  PERFORM pg_temp.fails($q$SELECT public.admin_export_leads('all')$q$, 'Not authorized', 'nor the export');
  PERFORM pg_temp.fails($q$SELECT public.admin_ai_spend_month()$q$, 'Not authorized', 'nor the spend card');
  PERFORM pg_temp.fails($q$SELECT public.admin_set_ai_spend_settings(1, 80, 0.8)$q$, 'Not authorized', 'nor the settings');
  PERFORM pg_temp.fails($q$SELECT public.ai_spend_alert_due()$q$, 'permission denied', 'nor the cron check');
  PERFORM pg_temp.fails($q$SELECT public._ai_spend_month(NULL)$q$, 'permission denied', 'nor the internal spend function');
END $$;
RESET ROLE;
SELECT pg_temp.as_user('fd000000-0000-4000-8000-0000000000a5', 'aal1');
SET ROLE authenticated;
DO $$ BEGIN
  PERFORM pg_temp.fails($q$SELECT public.admin_list_leads()$q$, 'MFA_REQUIRED', 'a super admin without two-step sign-in is refused');
END $$;
RESET ROLE;

\echo '== admin: summary, list, search, filters, became a customer'
SELECT pg_temp.as_user('fd000000-0000-4000-8000-0000000000a5', 'aal2');
SET ROLE authenticated;
DO $$
DECLARE s jsonb; l jsonb;
BEGIN
  s := public.admin_leads_summary();
  PERFORM pg_temp.ok(s = '{"total": 3, "last_7_days": 3, "marketing_consent": 0, "unsubscribed": 1, "customers": 1}'::jsonb, 'the Leads card counts: ' || s::text);
  l := public.admin_list_leads(NULL, 'all', 100, 0);
  PERFORM pg_temp.ok((l ->> 'total')::int = 3 AND jsonb_array_length(l -> 'rows') = 3, 'the list has every lead');
  PERFORM pg_temp.ok((SELECT (r ->> 'became_customer')::boolean FROM jsonb_array_elements(l -> 'rows') r WHERE r ->> 'email' = 'ann@example.test'),
                     'Ann signed up with the same email (any case): "became a customer", matched by email only');
  PERFORM pg_temp.ok((SELECT r ->> 'first_question' FROM jsonb_array_elements(l -> 'rows') r WHERE r ->> 'email' = 'ann@example.test') = 'Does it do invoices?', 'the first question is shown');
  PERFORM pg_temp.ok(NOT (l::text LIKE '%unsubscribe_token%' OR l::text LIKE '%ld\_%'), 'the list never shows the unsubscribe token');
  PERFORM pg_temp.ok((public.admin_list_leads('ANN', 'all', 100, 0) ->> 'total')::int = 1, 'search by name or email, any case');
  PERFORM pg_temp.ok((public.admin_list_leads(NULL, 'unsubscribed', 100, 0) ->> 'total')::int = 1, 'filter: unsubscribed');
  PERFORM pg_temp.ok((public.admin_list_leads(NULL, 'became_customer', 100, 0) ->> 'total')::int = 1, 'filter: became a customer');
  PERFORM pg_temp.ok((public.admin_list_leads(NULL, 'all', 1, 1) -> 'rows' ->> 0) IS NOT NULL AND jsonb_array_length(public.admin_list_leads(NULL, 'all', 1, 1) -> 'rows') = 1, 'paged');
  PERFORM pg_temp.fails($q$SELECT public.admin_list_leads(NULL, 'everything')$q$, 'Invalid filter', 'an unknown filter is refused');
END $$;

\echo '== admin: status, exports (marketing vs all), delete; each writes an audit row'
RESET ROLE;
SELECT set_config('t.p1', (SELECT id::text FROM public.public_leads WHERE email = 'p1@example.test'), false),
       set_config('t.p2', (SELECT id::text FROM public.public_leads WHERE email = 'p2@example.test'), false);
SET ROLE authenticated;
DO $$
DECLARE e jsonb;
BEGIN
  PERFORM public.admin_set_lead_status(current_setting('t.p1')::uuid, 'contacted');
  PERFORM pg_temp.fails(format($q$SELECT public.admin_set_lead_status(%L, 'won')$q$, current_setting('t.p1')), 'Invalid status', 'only the four statuses');
  e := public.admin_export_leads('marketing');
  PERFORM pg_temp.ok(jsonb_array_length(e) = 0, 'marketing export: nobody (Ann unsubscribed, the others never ticked)');
  e := public.admin_export_leads('all');
  PERFORM pg_temp.ok(jsonb_array_length(e) = 3 AND NOT e::text LIKE '%ld\_%', 'all enquiries export: everyone, without tokens');
  PERFORM public.admin_delete_lead(current_setting('t.p2')::uuid);
  PERFORM pg_temp.fails(format($q$SELECT public.admin_delete_lead(%L)$q$, current_setting('t.p2')), 'Lead not found', 'deleting again says not found');
END $$;
RESET ROLE;
DO $$ BEGIN
  PERFORM pg_temp.ok((SELECT count(*) FROM public.admin_audit_logs WHERE action = 'lead_status_changed' AND target_id = current_setting('t.p1')
                      AND details = '{"from": "new", "to": "contacted"}'::jsonb) = 1, 'a status change is audited (from, to; no name or email)');
  PERFORM pg_temp.ok((SELECT contacted_at IS NOT NULL FROM public.public_leads WHERE id = current_setting('t.p1')::uuid), '"contacted" records when');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.admin_audit_logs WHERE action = 'leads_exported') = 2, 'each export is audited (kind and row count)');
  PERFORM pg_temp.ok(NOT EXISTS (SELECT 1 FROM public.public_leads WHERE id = current_setting('t.p2')::uuid), 'delete is permanent');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.admin_audit_logs WHERE action = 'lead_deleted' AND target_id = current_setting('t.p2') AND details = '{}'::jsonb) = 1,
                     'the delete is audited by id only');
  PERFORM pg_temp.ok(NOT EXISTS (SELECT 1 FROM public.public_lead_visitors v WHERE NOT EXISTS (SELECT 1 FROM public.public_leads l WHERE l.id = v.lead_id)),
                     'the browser links go with the lead');
  PERFORM pg_temp.ok(NOT EXISTS (SELECT 1 FROM public.admin_audit_logs WHERE details::text LIKE '%example.test%'), 'no audit row holds a lead''s email');
END $$;

\echo '== marketing export: consent and not "do not contact"'
SELECT pg_temp.as_service();
SET ROLE service_role;
SELECT public.public_lead_submit(pg_temp.h('7'), pg_temp.h('e'), 'Bo', 'bo@example.test', true, 'lead-form-v1', '/', 'en-GB', 10, 300);
SELECT public.public_lead_submit(pg_temp.h('8'), pg_temp.h('e'), 'Cy', 'cy@example.test', true, 'lead-form-v1', '/', 'en-GB', 10, 300);
RESET ROLE;
SELECT set_config('t.cy', (SELECT id::text FROM public.public_leads WHERE email = 'cy@example.test'), false);
SELECT pg_temp.as_user('fd000000-0000-4000-8000-0000000000a5', 'aal2');
SET ROLE authenticated;
DO $$ BEGIN
  PERFORM public.admin_set_lead_status(current_setting('t.cy')::uuid, 'do_not_contact');
  PERFORM pg_temp.ok((SELECT array_agg(r ->> 'email') FROM jsonb_array_elements(public.admin_export_leads('marketing')) r) = ARRAY['bo@example.test'],
                     'only Bo: Cy is "do not contact" (which also ends consent)');
END $$;
RESET ROLE;

\echo '== retention: 24 months after the last contact'
DO $$ BEGIN
  PERFORM pg_temp.as_service(); -- pg_cron runs it as the database; here as the service role
  PERFORM pg_temp.ok(public.public_leads_retention_months() = 24, 'the retention constant is 24 months');
  UPDATE public.public_leads SET first_seen_at = now() - interval '25 months', last_seen_at = now() - interval '25 months' WHERE email = 'bo@example.test';
  UPDATE public.public_leads SET first_seen_at = now() - interval '30 months', last_seen_at = now() - interval '30 months', contacted_at = now() - interval '1 month'
   WHERE email = 'p1@example.test';
  PERFORM pg_temp.ok(public.public_leads_purge() = 1, 'one lead purged');
  PERFORM pg_temp.ok(NOT EXISTS (SELECT 1 FROM public.public_leads WHERE email = 'bo@example.test')
                     AND EXISTS (SELECT 1 FROM public.public_leads WHERE email = 'p1@example.test'), 'Bo (silent for 25 months) went; P1 (contacted last month) stays');
END $$;

\echo '== AI spend: Europe/London months (BST and GMT), USD to GBP, every feature, calls with no user'
DO $$
DECLARE m jsonb;
BEGIN
  DELETE FROM public.ai_credit_ledger;
  INSERT INTO public.ai_credit_ledger (created_at, user_id, event, feature, credits, cost_usd_micros) VALUES
    ('2026-03-31 22:59:59+00', NULL, 'usage', 'ai_assistant', 0, 1000000),     -- 23:59:59 BST, 31 March: March
    ('2026-03-31 23:00:00+00', NULL, 'usage', 'ai_assistant', 0, 2000000),     -- 00:00 BST, 1 April: April
    ('2026-10-31 23:59:59+00', NULL, 'usage', 'legal_document', 0, 4000000),   -- 23:59:59 GMT, 31 October: October
    ('2026-11-01 00:00:00+00', NULL, 'usage', 'legal_document', 0, 8000000),   -- 00:00 GMT, 1 November: November
    ('2026-03-31 23:30:00+00', NULL, 'reserve', 'ai_assistant', -1, NULL);     -- not a usage row: not a cost
  PERFORM pg_temp.ok((public.ai_spend_month('2026-03-15') ->> 'usd_micros')::bigint = 1000000, 'March (BST): the last second of 31 March London time is March');
  PERFORM pg_temp.ok((public.ai_spend_month('2026-04-01') ->> 'usd_micros')::bigint = 2000000, 'April: 23:00 UTC on 31 March is already 1 April in London');
  PERFORM pg_temp.ok((public.ai_spend_month('2026-10-31') ->> 'usd_micros')::bigint = 4000000, 'October (GMT again): 23:59:59 UTC on 31 October is October');
  PERFORM pg_temp.ok((public.ai_spend_month('2026-11-30') ->> 'usd_micros')::bigint = 8000000, 'November starts at midnight UTC (= GMT)');
  m := public.ai_spend_month('2026-11-01');
  PERFORM pg_temp.ok((m ->> 'gbp')::numeric = 6.40 AND (m ->> 'gbp_per_usd')::numeric = 0.80 AND (m ->> 'estimate')::boolean,
                     '$8.00 at 0.80 = £6.40, shown as an estimate');
  PERFORM pg_temp.ok((m ->> 'calls')::int = 1 AND (m ->> 'month') = '2026-11', 'calls counted; the month named');
  PERFORM pg_temp.ok((SELECT sum(calls) FROM public.ai_spend_monthly) = 4 AND (SELECT usd_micros FROM public.ai_spend_monthly WHERE month = '2026-04-01') = 2000000,
                     'the monthly view sums the same months');
  DELETE FROM public.ai_credit_ledger;
  PERFORM pg_temp.as_service();
  PERFORM public.record_ai_usage(NULL, gen_random_uuid(), 'public_help', NULL, 'gpt-4o-mini', 4500, 250);
  PERFORM public.record_ai_usage('fd000000-0000-4000-8000-0000000000c1', gen_random_uuid(), 'business_insights', NULL, 'gpt-4o-mini', 1000, 1000);
  m := public.ai_spend_month(NULL);
  PERFORM pg_temp.ok((m ->> 'usd_micros')::bigint = 825 + 750 AND (m ->> 'calls')::int = 2,
                     'the public AI help (no user) and business insights are priced by the ledger and counted this month');
  PERFORM pg_temp.ok((SELECT array_agg(f ->> 'feature' ORDER BY f ->> 'feature') FROM jsonb_array_elements(m -> 'by_feature') f) = ARRAY['business_insights', 'public_help'],
                     'per feature');
END $$;

\echo '== alerts: warning once, limit once, a failed send retries, nothing is marked sent unless it was'
DO $$
DECLARE d jsonb; v_month date := date_trunc('month', (now() AT TIME ZONE 'Europe/London'))::date;
BEGIN
  DELETE FROM public.ai_credit_ledger;
  UPDATE public.ai_spend_settings SET threshold_gbp = 10, warn_percent = 80, gbp_per_usd = 0.80, alert_email = NULL;
  PERFORM pg_temp.as_service();
  PERFORM pg_temp.ok((public.ai_spend_alert_due() -> 'due') = 'null'::jsonb, 'no spend: nothing due');
  INSERT INTO public.ai_credit_ledger (user_id, event, feature, credits, cost_usd_micros) VALUES (NULL, 'usage', 'ai_assistant', 0, 10000000); -- $10 = £8 = 80%
  d := public.ai_spend_alert_due();
  PERFORM pg_temp.ok(d -> 'due' = 'null'::jsonb AND d ->> 'reason' = 'no_alert_email', 'no alert email set: nothing sent');
  PERFORM pg_temp.ok((SELECT status = 'failed' AND last_error = 'no_alert_email' AND sent_at IS NULL FROM public.ai_spend_alerts WHERE level = 'warning'),
                     'recorded as failed (so the next run tries again), never as sent');
  UPDATE public.ai_spend_settings SET alert_email = 'alerts@example.test';
  d := public.ai_spend_alert_due();
  PERFORM pg_temp.ok(d -> 'due' ->> 'level' = 'warning' AND d -> 'due' ->> 'to' = 'alerts@example.test', '80%: the warning is due');
  PERFORM pg_temp.ok((public.ai_spend_alert_due() -> 'due') = 'null'::jsonb, 'a second run while the first is sending gets nothing (claimed)');
  PERFORM public.ai_spend_alert_finish(v_month, 'warning', false, 'smtp_not_configured');
  PERFORM pg_temp.ok((SELECT status = 'failed' AND sent_at IS NULL AND last_error = 'smtp_not_configured' FROM public.ai_spend_alerts WHERE level = 'warning'),
                     'a failed send: failed, not sent');
  PERFORM public.ai_spend_alert_finish(v_month, 'warning', false, 'Bad <b>error</b> with spaces');
  PERFORM pg_temp.ok((SELECT last_error FROM public.ai_spend_alerts WHERE level = 'warning') = 'bad', 'error codes are kept short and plain');
  d := public.ai_spend_alert_due();
  PERFORM pg_temp.ok(d -> 'due' ->> 'level' = 'warning', 'the next run retries the warning');
  PERFORM public.ai_spend_alert_finish(v_month, 'warning', true);
  PERFORM pg_temp.ok((SELECT status = 'sent' AND sent_at IS NOT NULL AND spend_gbp = 8.00 FROM public.ai_spend_alerts WHERE level = 'warning'), 'sent, with the spend at the time');
  PERFORM pg_temp.ok((public.ai_spend_alert_due() -> 'due') = 'null'::jsonb, 'the warning never goes twice in a month');
  PERFORM public.ai_spend_alert_finish(v_month, 'warning', false, 'late');
  PERFORM pg_temp.ok((SELECT status FROM public.ai_spend_alerts WHERE level = 'warning') = 'sent', 'a late failure report can not undo a sent email');
  INSERT INTO public.ai_credit_ledger (user_id, event, feature, credits, cost_usd_micros) VALUES (NULL, 'usage', 'public_help', 0, 2500000); -- £10 = 100%
  d := public.ai_spend_alert_due();
  PERFORM pg_temp.ok(d -> 'due' ->> 'level' = 'limit' AND (d -> 'spend' ->> 'percent')::numeric = 100, '100%: the limit email is due');
  PERFORM public.ai_spend_alert_finish(v_month, 'limit', true);
  PERFORM pg_temp.ok((public.ai_spend_alert_due() -> 'due') = 'null'::jsonb AND (SELECT count(*) FROM public.ai_spend_alerts) = 2,
                     'the limit email never goes twice; one row per level per month');
  PERFORM pg_temp.fails(format($q$INSERT INTO public.ai_spend_alerts (month, level) VALUES (%L, 'limit')$q$, v_month), 'duplicate key', 'the table itself refuses a second row');
END $$;

\echo '== alerts: a jump straight past 100% sends one email (the limit), and can pause the public AI help'
DO $$
DECLARE d jsonb; v_month date := date_trunc('month', (now() AT TIME ZONE 'Europe/London'))::date;
BEGIN
  DELETE FROM public.ai_spend_alerts;
  UPDATE public.ai_spend_settings SET auto_pause_public_help = true;
  PERFORM pg_temp.ok(NOT public.public_help_ai_paused(), 'not paused yet');
  d := public.ai_spend_alert_due();
  PERFORM pg_temp.ok(d -> 'due' ->> 'level' = 'limit', 'the limit email is due');
  PERFORM pg_temp.ok((SELECT status FROM public.ai_spend_alerts WHERE level = 'warning') = 'superseded', 'the unsent warning is superseded (one email, not two)');
  PERFORM pg_temp.ok(public.public_help_ai_paused() AND (SELECT public_help_paused_month = v_month FROM public.ai_spend_settings), 'automatic pause on: paused for this month');
  UPDATE public.ai_spend_settings SET public_help_paused_month = (v_month - interval '1 month')::date;
  PERFORM pg_temp.ok(NOT public.public_help_ai_paused(), 'a pause from last month has ended');
  UPDATE public.ai_spend_settings SET auto_pause_public_help = false, public_help_paused_month = NULL;
END $$;

\echo '== admin: the spend card and the settings (validated, audited, email masked)'
SELECT pg_temp.as_user('fd000000-0000-4000-8000-0000000000a5', 'aal2');
SET ROLE authenticated;
DO $$
DECLARE m jsonb; s jsonb;
BEGIN
  m := public.admin_ai_spend_month();
  PERFORM pg_temp.ok(m ->> 'level' = 'limit' AND (m ->> 'alert_email_set')::boolean AND jsonb_array_length(m -> 'alerts') = 2, 'the card: level, alerts');
  PERFORM pg_temp.ok(NOT m::text LIKE '%alerts@example.test%', 'the card never shows the alert address');
  s := public.admin_ai_spend_settings();
  PERFORM pg_temp.ok(s ->> 'alert_email_masked' = 'al•••@example.test' AND NOT s::text LIKE '%alerts@%', 'the settings show the address masked');
  s := public.admin_set_ai_spend_settings(50, 80, 0.79, NULL, false);
  PERFORM pg_temp.ok((s ->> 'threshold_gbp')::numeric = 50 AND (s ->> 'gbp_per_usd')::numeric = 0.79 AND s ->> 'alert_email_masked' = 'al•••@example.test',
                     'saved; a blank address keeps the current one');
  s := public.admin_set_ai_spend_settings(50, 80, 0.80, ' Owner@Example.TEST ', false);
  PERFORM pg_temp.ok(s ->> 'alert_email_masked' = 'ow•••@example.test', 'a new address is stored lower-cased');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.admin_audit_logs WHERE action = 'ai_spend_settings_changed') = 2
                     AND NOT EXISTS (SELECT 1 FROM public.admin_audit_logs WHERE details::text LIKE '%example.test%'),
                     'each change is audited, without the address');
  PERFORM pg_temp.fails($q$SELECT public.admin_set_ai_spend_settings(0, 80, 0.8)$q$, 'Threshold', 'a zero threshold is refused');
  PERFORM pg_temp.fails($q$SELECT public.admin_set_ai_spend_settings(50, 100, 0.8)$q$, 'Warning level', 'a 100% warning is refused');
  PERFORM pg_temp.fails($q$SELECT public.admin_set_ai_spend_settings(50, 80, 0)$q$, 'Rate', 'a zero rate is refused');
  PERFORM pg_temp.fails($q$SELECT public.admin_set_ai_spend_settings(50, 80, 0.8, 'not-an-email')$q$, 'valid email', 'a bad address is refused');
  s := public.admin_set_ai_spend_settings(50, 80, 0.80, '', false);
  PERFORM pg_temp.ok(s -> 'alert_email_masked' = 'null'::jsonb, 'an empty address removes it');
END $$;
RESET ROLE;

\echo '== demo account: read-only'
SELECT pg_temp.as_user('fd000000-0000-4000-8000-0000000000e6', 'aal2');
SET ROLE authenticated;
DO $$ BEGIN
  PERFORM pg_temp.fails($q$SELECT public.admin_list_leads()$q$, 'Not authorized', 'the demo account is not an admin');
END $$;
RESET ROLE;
ROLLBACK;
