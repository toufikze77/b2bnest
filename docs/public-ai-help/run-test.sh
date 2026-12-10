#!/usr/bin/env bash
# Public AI help tests on a DISPOSABLE local Postgres (port 55423, unix socket only). Never touches production.
# From the repo root:   PG_RUN_USER=postgres bash docs/public-ai-help/run-test.sh
set -u
S=/tmp/hursock; PORT=55423
P="psql -h $S -p $PORT -U postgres -q -X"
bash docs/us-region/run-test.sh --base-only
$P -v ON_ERROR_STOP=1 -f docs/us-region/proposal.sql >/dev/null || { echo "FAIL|us-region proposal"; exit 1; }
echo "== proposal"
$P -v ON_ERROR_STOP=1 -f docs/public-ai-help/proposal.sql >/dev/null && echo "PASS|proposal applies" || echo "FAIL|proposal"
$P -At -c "select case when relrowsecurity then 'PASS|RLS on' else 'FAIL|RLS off' end from pg_class where oid = 'public.public_help_ai_counters'::regclass"
$P -At -c "select case when not has_table_privilege('anon', 'public.public_help_ai_counters', 'select') and not has_table_privilege('authenticated', 'public.public_help_ai_counters', 'select') then 'PASS|no table access for anon or authenticated' else 'FAIL|table grants' end"
$P -v ON_ERROR_STOP=1 -f docs/demo-readonly/check-coverage.sql 2>&1 | grep -q 'DEMO_GUARD_OK' && echo "PASS|demo coverage check passes with the new table" || echo "FAIL|demo coverage"
$P -v ON_ERROR_STOP=1 -f docs/public-ai-help/test.sql 2>&1 | grep -E "PASS|FAIL|ERROR"
echo "== rollback"
$P -v ON_ERROR_STOP=1 -f docs/public-ai-help/rollback.sql >/dev/null && echo "PASS|rollback" || echo "FAIL|rollback"
$P -At -c "select case when to_regclass('public.public_help_ai_counters') is null and to_regprocedure('public.public_help_ai_take(text,text,integer,integer,integer,integer,integer)') is null then 'PASS|all gone' else 'FAIL|left over' end"
$P -v ON_ERROR_STOP=1 -f docs/public-ai-help/proposal.sql >/dev/null && echo "PASS|re-applies after rollback" || echo "FAIL|re-apply"
