#!/usr/bin/env bash
# VAT number (docs/vat-number) tests on a DISPOSABLE local Postgres (port 55423, unix socket only). Never touches
# production. From the repo root:   PG_RUN_USER=postgres bash docs/vat-number/run-test.sh
# Base: the docs/business-details test base with docs/business-details/proposal.sql applied (as production is), plus
# fixture.sql (production's seller columns on the stub quotes table).
set -u
S=/tmp/hursock; PORT=55423
P="psql -h $S -p $PORT -U postgres -q -X"
base() {
  bash docs/us-region/run-test.sh --base-only
  for f in docs/us-region/proposal.sql docs/public-ai-help/proposal.sql docs/leads-ai-spend/fixture.sql docs/leads-ai-spend/proposal.sql \
           docs/business-details/proposal.sql docs/vat-number/fixture.sql; do
    $P -v ON_ERROR_STOP=1 -f $f >/dev/null 2>&1 || echo "FAIL|$f"
  done
}
base
fp() { $P -At -c "select md5(concat_ws('|',
  (select string_agg(v, ',' order by v) from (select p.oid::regprocedure::text || md5(p.prosrc) || coalesce(p.proacl::text, '') as v from pg_proc p where p.pronamespace = 'public'::regnamespace) s),
  (select string_agg(v, ',' order by v) from (select conrelid::regclass::text || conname || pg_get_constraintdef(oid) as v from pg_constraint where connamespace = 'public'::regnamespace) s),
  (select string_agg(v, ',' order by v) from (select c.relname || '.' || a.attname || ':' || format_type(a.atttypid, a.atttypmod) as v from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped where c.relnamespace = 'public'::regnamespace) s),
  (select string_agg(v, ',' order by v) from (select tgrelid::regclass::text || tgname as v from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and not tgisinternal) s),
  (select string_agg(v, ',' order by v) from (select tablename || policyname || coalesce(qual, '') || coalesce(with_check, '') as v from pg_policies where schemaname = 'public') s),
  (select string_agg(v, ',' order by v) from (select relname || coalesce(relacl::text, '') || relrowsecurity::text as v from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r') s)))"; }
f0=$(fp)
$P -At -c "select case when md5(prosrc) = 'f838e466a1609fbba7bec7fd41a9a4bb' then 'PASS|the base get body = production' else 'FAIL|base get body' end from pg_proc where oid = to_regprocedure('public.organization_business_details_get(uuid)')"

echo "== apply, then the rollback restores the exact state"
$P -v ON_ERROR_STOP=1 -f docs/vat-number/proposal.sql >/dev/null 2>&1 && echo "PASS|apply" || { echo "FAIL|apply"; $P -v ON_ERROR_STOP=1 -f docs/vat-number/proposal.sql 2>&1 | grep ERROR | head -3; }
$P -v ON_ERROR_STOP=1 -f docs/vat-number/proposal.sql 2>&1 | grep -q 'already exist' && echo "PASS|second apply refused" || echo "FAIL|second apply"
$P -v ON_ERROR_STOP=1 -f docs/demo-readonly/check-coverage.sql 2>&1 | grep -q 'DEMO_GUARD_OK' && echo "PASS|demo coverage check still passes" || echo "FAIL|demo coverage"
$P -v ON_ERROR_STOP=1 -f docs/vat-number/rollback.sql >/dev/null 2>&1 && echo "PASS|rollback" || { echo "FAIL|rollback"; $P -v ON_ERROR_STOP=1 -f docs/vat-number/rollback.sql 2>&1 | grep ERROR | head -3; }
[ "$(fp)" = "$f0" ] && echo "PASS|after rollback: functions, constraints, columns, triggers, policies, grants and RLS exactly as before" || echo "FAIL|rollback left something"
$P -v ON_ERROR_STOP=1 -f docs/vat-number/rollback.sql 2>&1 | grep -q 'does not exist' && echo "PASS|rollback refused when not applied" || echo "FAIL|rollback twice"

echo "== apply again and run the suite (one transaction, rolled back)"
$P -v ON_ERROR_STOP=1 -f docs/vat-number/proposal.sql >/dev/null 2>&1 && echo "PASS|re-apply after rollback works" || echo "FAIL|re-apply"
$P -v ON_ERROR_STOP=1 -f docs/vat-number/test.sql 2>&1 | sed -n 's/.*\(PASS|.*\)/\1/p; s/.*\(FAIL|.*\)/\1/p; /ERROR/p'

echo "== drift is refused before anything changes (fresh database)"
base
$P -c "CREATE OR REPLACE FUNCTION public.require_aal2_if_enrolled() RETURNS void LANGUAGE plpgsql AS \$\$ BEGIN NULL; END \$\$" >/dev/null
$P -v ON_ERROR_STOP=1 -f docs/vat-number/proposal.sql 2>&1 | grep -q 'require_aal2_if_enrolled() differs' && echo "PASS|a changed two-step guard is refused" || echo "FAIL|guard drift"
$P -At -c "select case when to_regprocedure('public.organization_business_details_set(uuid,text,text,text)') is null and not exists (select 1 from pg_attribute where attrelid = 'public.invoices'::regclass and attname = 'company_vat_number') then 'PASS|nothing was applied by the refused run' else 'FAIL|partial apply' end"
BIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1); U=${PG_RUN_USER:-postgres}
setpriv --reuid=$U --regid=$(id -gn "$U") --clear-groups "$BIN/pg_ctl" -D /tmp/hurpg stop >/dev/null 2>&1
