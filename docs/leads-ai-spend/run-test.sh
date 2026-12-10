#!/usr/bin/env bash
# Leads and AI spend tests on a DISPOSABLE local Postgres (port 55423, unix socket only). Never touches production.
# From the repo root:   PG_RUN_USER=postgres bash docs/leads-ai-spend/run-test.sh
set -u
S=/tmp/hursock; PORT=55423
P="psql -h $S -p $PORT -U postgres -q -X"
# Production's shape plus the public AI help proposal (it is applied before this one), then this fixture.
bash docs/public-ai-help/run-test.sh >/dev/null 2>&1
$P -v ON_ERROR_STOP=1 -f docs/leads-ai-spend/fixture.sql >/dev/null || { echo "FAIL|fixture"; exit 1; }
echo "== proposal"
$P -v ON_ERROR_STOP=1 -f docs/leads-ai-spend/proposal.sql >/dev/null && echo "PASS|proposal applies" || { echo "FAIL|proposal"; $P -v ON_ERROR_STOP=1 -f docs/leads-ai-spend/proposal.sql 2>&1 | grep ERROR | head -3; }
for t in public_leads public_lead_visitors ai_spend_settings ai_spend_alerts; do
  $P -At -c "select case when relrowsecurity then 'PASS|RLS on: $t' else 'FAIL|RLS off: $t' end from pg_class where oid = 'public.$t'::regclass"
  $P -At -c "select case when not has_table_privilege('anon', 'public.$t', 'select,insert,update,delete') and not has_table_privilege('authenticated', 'public.$t', 'select,insert,update,delete') then 'PASS|no table access for anon or authenticated: $t' else 'FAIL|table grants: $t' end"
done
$P -At -c "select case when not has_table_privilege('anon', 'public.ai_spend_monthly', 'select') and not has_table_privilege('authenticated', 'public.ai_spend_monthly', 'select') then 'PASS|no view access for anon or authenticated' else 'FAIL|view grants' end"
$P -At -c "select case when count(*) = 0 then 'PASS|every new SECURITY DEFINER function pins search_path to ''''' else 'FAIL|search_path: ' || string_agg(proname, ',') end
  from pg_proc where pronamespace = 'public'::regnamespace and prosecdef and (proname like '%lead%' or proname like '%ai_spend%' or proname = 'public_help_ai_paused')
   and not (proconfig @> array['search_path=\"\"'])"
$P -At -c "select case when count(*) = 0 then 'PASS|every admin_* function has the two-step guard line and the super admin check' else 'FAIL|guard: ' || string_agg(proname, ',') end
  from pg_proc where pronamespace = 'public'::regnamespace and (proname like 'admin_%lead%' or proname like 'admin_%ai_spend%')
   and not (prosrc like '%PERFORM public.require_aal2_admin(); -- phase25 mfa guard%' and prosrc like '%IF NOT public.is_super_admin(auth.uid()) THEN RAISE EXCEPTION ''Not authorized''; END IF;%')"
$P -v ON_ERROR_STOP=1 -f docs/demo-readonly/check-coverage.sql 2>&1 | grep -q 'DEMO_GUARD_OK' && echo "PASS|demo coverage check passes with the new tables" || echo "FAIL|demo coverage"
$P -v ON_ERROR_STOP=1 -f docs/leads-ai-spend/test.sql 2>&1 | grep -E "PASS|FAIL|ERROR"
echo "== rollback"
$P -v ON_ERROR_STOP=1 -f docs/leads-ai-spend/rollback.sql >/dev/null && echo "PASS|rollback" || echo "FAIL|rollback"
$P -At -c "select case when to_regclass('public.public_leads') is null and to_regclass('public.ai_spend_settings') is null and to_regclass('public.ai_spend_monthly') is null
  and to_regprocedure('public.ai_spend_month(date)') is null and pg_get_constraintdef((select oid from pg_constraint where conname = 'phac_kind')) like '%''total''::text])%'
  then 'PASS|all gone, the counters checks restored' else 'FAIL|left over' end"
$P -v ON_ERROR_STOP=1 -f docs/public-ai-help/test.sql 2>&1 | grep -c PASS | xargs -I{} echo "PASS|the public AI help tests still run after rollback ({} checks)"
$P -v ON_ERROR_STOP=1 -f docs/leads-ai-spend/proposal.sql >/dev/null && echo "PASS|re-applies after rollback" || echo "FAIL|re-apply"
$P -v ON_ERROR_STOP=1 -f docs/leads-ai-spend/proposal.sql 2>&1 | grep -q 'already exists' && echo "PASS|second apply refused" || echo "FAIL|second apply"
