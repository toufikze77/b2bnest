#!/usr/bin/env bash
# Region follow-up ledger tests on a DISPOSABLE local Postgres (port 55423, unix socket only). Never touches production.
# From the repo root:   PG_RUN_USER=postgres bash docs/region-followup/run-test.sh
set -u
S=/tmp/hursock; PORT=55423
P="psql -h $S -p $PORT -U postgres -q -X"
bash docs/us-region/run-test.sh --base-only
$P -v ON_ERROR_STOP=1 -f docs/us-region/proposal.sql >/dev/null || { echo "FAIL|us-region proposal"; exit 1; }
# The chain's _ledger_auto_plan still carries its source comments; production's body has none. Load production's exact
# body (the one rollback.sql restores) so the proposal's md5 guard sees what production has.
sed -n '/^CREATE OR REPLACE FUNCTION/,/^\$function\$;/p' docs/region-followup/rollback.sql | $P -v ON_ERROR_STOP=1 >/dev/null || echo "FAIL|production body"
$P -At -c "select case when md5(prosrc) = '0832f99e94d54cad15d380145df2d628' then 'PASS|local _ledger_auto_plan = production' else 'FAIL|local body' end from pg_proc where oid = 'public._ledger_auto_plan(uuid,uuid)'::regprocedure"
echo "== proposal"
$P -v ON_ERROR_STOP=1 -f docs/region-followup/proposal.sql >/dev/null && echo "PASS|proposal applies" || echo "FAIL|proposal"
$P -v ON_ERROR_STOP=1 -f docs/region-followup/test.sql 2>&1 | grep -E "PASS|FAIL|ERROR"
echo "== rollback"
$P -v ON_ERROR_STOP=1 -f docs/region-followup/rollback.sql >/dev/null && echo "PASS|rollback restores production's function exactly" || echo "FAIL|rollback"
$P -At -c "select case when pg_get_constraintdef(oid) not like '%sales_tax_not_vat%' then 'PASS|lpi_reason back' else 'FAIL|lpi_reason' end from pg_constraint where conname='lpi_reason'"
echo "== proposal again after rollback"
$P -v ON_ERROR_STOP=1 -f docs/region-followup/proposal.sql >/dev/null && echo "PASS|re-applies" || echo "FAIL|re-apply"
