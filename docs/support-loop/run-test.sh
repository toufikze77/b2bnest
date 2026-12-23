#!/usr/bin/env bash
# docs/support-loop SQL tests on a DISPOSABLE local Postgres (port 55423, unix socket only). Never touches production.
# From the repo root:   PG_RUN_USER=postgres bash docs/support-loop/run-test.sh
# Base: the docs/business-details base (production as of 21 Dec 2026) with docs/business-details applied, plus
# fixture.sql, which rebuilds feedback_requests and the 3-argument admin_support_overview exactly as in production.
set -u
S=/tmp/hursock; PORT=55423
P="psql -h $S -p $PORT -U postgres -q -X"
base() {
  bash docs/us-region/run-test.sh --base-only
  for f in docs/us-region/proposal.sql docs/public-ai-help/proposal.sql docs/leads-ai-spend/fixture.sql docs/leads-ai-spend/proposal.sql \
           docs/business-details/proposal.sql docs/support-loop/fixture.sql; do
    $P -v ON_ERROR_STOP=1 -f $f >/dev/null 2>&1 || echo "FAIL|$f"
  done
}
fp() { $P -At -c "select md5(concat_ws('|',
  (select string_agg(p.oid::regprocedure::text || md5(p.prosrc) || coalesce(p.proacl::text, ''), ',' order by p.oid::regprocedure::text) from pg_proc p where p.pronamespace = 'public'::regnamespace),
  (select string_agg(conrelid::regclass::text || conname || pg_get_constraintdef(oid), ',' order by 1) from pg_constraint where connamespace = 'public'::regnamespace),
  (select string_agg(c.relname || '.' || a.attname || ':' || format_type(a.atttypid, a.atttypmod), ',' order by 1) from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped where c.relnamespace = 'public'::regnamespace),
  (select string_agg(tablename || policyname || coalesce(qual, '') || coalesce(with_check, ''), ',' order by 1) from pg_policies where schemaname = 'public'),
  (select string_agg(relname || coalesce(relacl::text, '') || relrowsecurity::text, ',' order by 1) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r')))"; }
others() { $P -At -c "select md5(concat_ws('|',
  (select string_agg(p.oid::regprocedure::text || md5(p.prosrc) || coalesce(p.proacl::text, ''), ',' order by p.oid::regprocedure::text) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.oid::regprocedure::text <> 'admin_support_overview(text,integer,integer,text)'),
  (select string_agg(conrelid::regclass::text || conname || pg_get_constraintdef(oid), ',' order by 1) from pg_constraint where connamespace = 'public'::regnamespace),
  (select string_agg(c.relname || '.' || a.attname || ':' || format_type(a.atttypid, a.atttypmod), ',' order by 1) from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped where c.relnamespace = 'public'::regnamespace),
  (select string_agg(tablename || policyname || coalesce(qual, '') || coalesce(with_check, ''), ',' order by 1) from pg_policies where schemaname = 'public'),
  (select string_agg(relname || coalesce(relacl::text, '') || relrowsecurity::text, ',' order by 1) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r')))"; }

base
f0=$(fp); o0=$(others)
echo "== apply, a second apply is refused, rollback restores the exact state"
$P -v ON_ERROR_STOP=1 -f docs/support-loop/proposal.sql >/dev/null 2>&1 && echo "PASS|apply" || { echo "FAIL|apply"; $P -v ON_ERROR_STOP=1 -f docs/support-loop/proposal.sql 2>&1 | grep ERROR | head -3; }
[ "$(others)" = "$o0" ] && echo "PASS|nothing else changed: other functions, constraints, columns, policies, grants and RLS identical" || echo "FAIL|something else changed"
$P -v ON_ERROR_STOP=1 -f docs/support-loop/proposal.sql 2>&1 | grep -q 'already exists' && echo "PASS|second apply refused" || echo "FAIL|second apply"
$P -v ON_ERROR_STOP=1 -f docs/support-loop/rollback.sql >/dev/null 2>&1 && echo "PASS|rollback" || echo "FAIL|rollback"
[ "$(fp)" = "$f0" ] && echo "PASS|after rollback: exactly as before" || echo "FAIL|rollback left something"
$P -v ON_ERROR_STOP=1 -f docs/support-loop/rollback.sql 2>&1 | grep -q 'does not exist' && echo "PASS|rollback refused when not applied" || echo "FAIL|rollback twice"

echo "== apply again and run the suite (one transaction, rolled back)"
$P -v ON_ERROR_STOP=1 -f docs/support-loop/proposal.sql >/dev/null 2>&1 && echo "PASS|re-apply after rollback works" || echo "FAIL|re-apply"
$P -v ON_ERROR_STOP=1 -f docs/support-loop/test.sql 2>&1 | sed -n 's/.*\(PASS|.*\)/\1/p; s/.*\(FAIL|.*\)/\1/p; /ERROR/p'

echo "== drift is refused before anything changes"
$P -v ON_ERROR_STOP=1 -f docs/support-loop/rollback.sql >/dev/null 2>&1
$P -c "CREATE OR REPLACE FUNCTION public.admin_support_overview(_status text, _limit integer, _offset integer) RETURNS jsonb LANGUAGE sql AS 'select null::jsonb'" >/dev/null
$P -v ON_ERROR_STOP=1 -f docs/support-loop/proposal.sql 2>&1 | grep -q 'differs from what was reviewed' && echo "PASS|a changed 3-argument function is refused" || echo "FAIL|drift"
$P -At -c "select case when to_regprocedure('public.admin_support_overview(text,integer,integer,text)') is null then 'PASS|nothing was applied by the refused run' else 'FAIL|partial apply' end"
BIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1); U=${PG_RUN_USER:-postgres}
setpriv --reuid=$U --regid=$(id -gn "$U") --clear-groups "$BIN/pg_ctl" -D /tmp/hurpg stop >/dev/null 2>&1
