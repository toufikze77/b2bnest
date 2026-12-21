#!/usr/bin/env bash
# Business details (organization_business_details) tests on a DISPOSABLE local Postgres (port 55423, unix socket only).
# Never touches production. From the repo root:   PG_RUN_USER=postgres bash docs/business-details/run-test.sh
# Base: production as of 21 Dec 2026 = the docs/us-region base, plus docs/us-region, docs/public-ai-help and
# docs/leads-ai-spend applied (168 tables, the same names as production).
set -u
S=/tmp/hursock; PORT=55423
P="psql -h $S -p $PORT -U postgres -q -X"
base() {
  bash docs/us-region/run-test.sh --base-only
  for f in docs/us-region/proposal.sql docs/public-ai-help/proposal.sql docs/leads-ai-spend/fixture.sql docs/leads-ai-spend/proposal.sql; do
    $P -v ON_ERROR_STOP=1 -f $f >/dev/null 2>&1 || echo "FAIL|$f"
  done
}
base

echo "== production shape (21 Dec 2026)"
$P -At -c "select case when md5(string_agg(relname, ',' order by relname)) = 'f296a4ad30af4e33a80251fee5819aa9' and count(*) = 168
  then 'PASS|the 168 tables in public = production' else 'FAIL|table set' end from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','p')"
fp() { $P -At -c "select md5(concat_ws('|',
  (select string_agg(v, ',' order by v) from (select p.oid::regprocedure::text || md5(p.prosrc) || coalesce(p.proacl::text, '') as v from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname not like 'organization_business_details%' or ('$1' = 'all' and p.pronamespace = 'public'::regnamespace)) s),
  (select string_agg(v, ',' order by v) from (select conrelid::regclass::text || conname || pg_get_constraintdef(oid) as v from pg_constraint where connamespace = 'public'::regnamespace and (conrelid <> coalesce(to_regclass('public.organization_business_details'), 0) or '$1' = 'all')) s),
  (select string_agg(v, ',' order by v) from (select c.relname || '.' || a.attname || ':' || format_type(a.atttypid, a.atttypmod) as v from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped where c.relnamespace = 'public'::regnamespace and (c.relname not like 'organization_business_details%' or '$1' = 'all')) s),
  (select string_agg(v, ',' order by v) from (select tgrelid::regclass::text || tgname || tgfoid::regproc::text as v from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and not tgisinternal and (c.relname <> 'organization_business_details' or '$1' = 'all')) s),
  (select string_agg(v, ',' order by v) from (select tablename || policyname || coalesce(qual, '') || coalesce(with_check, '') as v from pg_policies where schemaname = 'public') s),
  (select string_agg(v, ',' order by v) from (select relname || coalesce(relacl::text, '') || relrowsecurity::text as v from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and (relname <> 'organization_business_details' or '$1' = 'all')) s)))"; }
f0=$(fp all); o0=$(fp others)

echo "== apply, then an empty rollback restores the exact state"
$P -v ON_ERROR_STOP=1 -f docs/business-details/proposal.sql >/dev/null 2>&1 || { echo "FAIL|apply"; $P -v ON_ERROR_STOP=1 -f docs/business-details/proposal.sql 2>&1 | grep ERROR | head -3; }
[ "$(fp others)" = "$o0" ] && echo "PASS|nothing else changed: functions, other constraints, columns, triggers, policies, grants and RLS identical" || echo "FAIL|something else changed"
$P -v ON_ERROR_STOP=1 -f docs/demo-readonly/check-coverage.sql 2>&1 | grep -q 'DEMO_GUARD_OK' && echo "PASS|demo coverage check passes with the new table" || echo "FAIL|demo coverage"
$P -v ON_ERROR_STOP=1 -f docs/business-details/proposal.sql 2>&1 | grep -q 'already exists' && echo "PASS|second apply refused" || echo "FAIL|second apply"
$P -v ON_ERROR_STOP=1 -f docs/business-details/rollback.sql >/dev/null 2>&1 || echo "FAIL|rollback"
[ "$(fp all)" = "$f0" ] && echo "PASS|empty rollback: exactly as before" || echo "FAIL|rollback left something"
$P -v ON_ERROR_STOP=1 -f docs/business-details/rollback.sql 2>&1 | grep -q 'does not exist' && echo "PASS|rollback refused when not applied" || echo "FAIL|rollback twice"

echo "== apply again and run the suite (one transaction, rolled back)"
$P -v ON_ERROR_STOP=1 -f docs/business-details/proposal.sql >/dev/null 2>&1 && echo "PASS|re-apply after rollback works" || echo "FAIL|re-apply"
$P -v ON_ERROR_STOP=1 -f docs/business-details/test.sql 2>&1 | sed -n 's/.*\(PASS|.*\)/\1/p; s/.*\(FAIL|.*\)/\1/p; /ERROR/p'
$P -At -c "select case when (select count(*) from public.organization_business_details) = 0 then 'PASS|the suite left nothing behind (rolled back)' else 'FAIL|suite rows left' end"

echo "== drift is refused before anything changes (fresh database)"
base
$P -c "CREATE TABLE public.zz_surprise (id int)" >/dev/null
$P -v ON_ERROR_STOP=1 -f docs/business-details/proposal.sql 2>&1 | grep -q 'tables in public differ' && echo "PASS|a changed table set is refused" || echo "FAIL|table drift"
$P -At -c "select case when to_regclass('public.organization_business_details') is null then 'PASS|nothing was applied by the refused run' else 'FAIL|partial apply' end"
BIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1); U=${PG_RUN_USER:-postgres}
setpriv --reuid=$U --regid=$(id -gn "$U") --clear-groups "$BIN/pg_ctl" -D /tmp/hurpg stop >/dev/null 2>&1
