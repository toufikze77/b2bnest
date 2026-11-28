#!/usr/bin/env bash
# Outlook Calendar sync (cel_provider) tests on a DISPOSABLE local Postgres (port 55421, unix socket
# only). Never touches production. From the repo root:   PG_RUN_USER=postgres bash docs/outlook-calendar-sync/run-test.sh
set -u
D=/tmp/hocpg; S=/tmp/hocsock; PORT=55421; U=${PG_RUN_USER:-postgres}
R="setpriv --reuid=$U --regid=$(id -gn "$U") --clear-groups"
BIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
P="psql -h $S -p $PORT -U postgres -q -X"

fresh() {
  $R "$BIN/pg_ctl" -D $D stop >/dev/null 2>&1; rm -rf $D $S; mkdir -p $D $S; chown "$U" $D $S
  $R "$BIN/initdb" -U postgres -D $D >/dev/null 2>&1 && $R "$BIN/pg_ctl" -D $D -o "-p $PORT -k $S -c listen_addresses=''" -l $S/log start >/dev/null && sleep 2
  $P -v ON_ERROR_STOP=1 -f scripts/staging/00_supabase_shim.sql >/dev/null 2>&1 || echo "FAIL|shim"
  $P -v ON_ERROR_STOP=1 -c "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;" >/dev/null || echo "FAIL|default privileges"
  # Production as of 22 Nov 2026: the phase 3b chain (docs/ledger-auto-bills/run-test.sh) plus phase 3b, its two
  # follow-ups (#103 category map, #104 VAT registered) phase 3c-1 (docs/ledger-bank), phase 4 (docs/ledger-reports) and 3c-2 (docs/ledger-bank-post), applied.
  for f in docs/phase35/fixture.sql docs/phase36/fixture.sql docs/phase37/fixture.sql docs/phase31/fixture.sql docs/hmrc-p0/fixture.sql \
           docs/hmrc-p0/proposal.sql docs/hmrc-plan/proposal.sql docs/hmrc-p1-p2/proposal.sql docs/hmrc-p3/proposal.sql \
           docs/hmrc-p4/fixture.sql docs/demo-readonly/fixture.sql docs/demo-readonly/proposal.sql docs/hmrc-p4/proposal.sql docs/hmrc-p4b/fixture.sql \
           docs/hmrc-p4b/proposal.sql docs/hmrc-p4b/decision-b-function.sql docs/hmrc-p5/fixture.sql docs/hmrc-p5/proposal.sql docs/hmrc-p6/fixture.sql \
           docs/hmrc-p6/proposal.sql docs/hmrc-p7b/fixture.sql docs/hmrc-p7b/proposal.sql docs/hmrc-p7d/fixture.sql docs/ledger/fixture.sql \
           docs/ledger/proposal.sql docs/ledger-auto/fixture.sql docs/ledger-auto/proposal.sql docs/ledger-auto-bills/fixture.sql \
           docs/ledger-auto-bills/proposal.sql docs/ledger-auto-bills/followup-categories.sql docs/ledger-auto-bills/vat-registered.sql docs/ledger-bank/fixture.sql \
           docs/ledger-bank/proposal.sql docs/ledger-reports/fixture.sql \
           docs/ledger-reports/proposal.sql docs/ledger-bank-post/fixture.sql \
           docs/ledger-bank-post/proposal.sql docs/google-calendar-sync/fixture.sql docs/google-calendar-sync/proposal.sql; do
    $P -v ON_ERROR_STOP=1 -f $f >/dev/null 2>&1 || echo "FAIL|$f"
  done
}
fresh
[ "${1:-}" = "--base-only" ] && exit 0

echo "== production shape (28 Nov 2026: Google Calendar sync applied)"
$P -At -c "select case when md5(string_agg(relname, ',' order by relname)) = '4a7958cff0fe74fc9dabafdb82b0a135' and count(*) = 161
  then 'PASS|the 161 tables in public = production' else 'FAIL|table set ' || count(*) || ' ' || md5(string_agg(relname, ',' order by relname)) end from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','p')"
$P -At -c "select case when pg_get_constraintdef(oid) = 'CHECK ((provider = ''google_calendar''::text))' then 'PASS|cel_provider = production' else 'FAIL|cel_provider ' || pg_get_constraintdef(oid) end from pg_constraint where conname = 'cel_provider'"
fp() { $P -At -c "select md5(concat_ws('|',
  (select string_agg(v, ',' order by v) from (select p.oid::regprocedure::text || md5(p.prosrc) || coalesce(p.proacl::text, '') as v from pg_proc p where p.pronamespace = 'public'::regnamespace) s),
  (select string_agg(v, ',' order by v) from (select conrelid::regclass::text || conname || pg_get_constraintdef(oid) as v from pg_constraint where connamespace = 'public'::regnamespace) s),
  (select string_agg(v, ',' order by v) from (select c.relname || '.' || a.attname || ':' || format_type(a.atttypid, a.atttypmod) as v from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped where c.relnamespace = 'public'::regnamespace) s),
  (select string_agg(v, ',' order by v) from (select tgrelid::regclass::text || tgname || tgfoid::regproc::text as v from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and not tgisinternal) s),
  (select string_agg(v, ',' order by v) from (select tablename || policyname || coalesce(qual, '') || coalesce(with_check, '') as v from pg_policies where schemaname = 'public') s),
  (select string_agg(v, ',' order by v) from (select relname || coalesce(relacl::text, '') || relrowsecurity::text as v from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r') s)))"; }
others() { $P -At -c "select md5(concat_ws('|',
  (select string_agg(v, ',' order by v) from (select p.oid::regprocedure::text || md5(p.prosrc) || coalesce(p.proacl::text, '') as v from pg_proc p where p.pronamespace = 'public'::regnamespace) s),
  (select string_agg(v, ',' order by v) from (select conrelid::regclass::text || conname || pg_get_constraintdef(oid) as v from pg_constraint where connamespace = 'public'::regnamespace and conname <> 'cel_provider') s),
  (select string_agg(v, ',' order by v) from (select c.relname || '.' || a.attname || ':' || format_type(a.atttypid, a.atttypmod) as v from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped where c.relnamespace = 'public'::regnamespace) s),
  (select string_agg(v, ',' order by v) from (select tgrelid::regclass::text || tgname || tgfoid::regproc::text as v from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and not tgisinternal) s),
  (select string_agg(v, ',' order by v) from (select tablename || policyname || coalesce(qual, '') || coalesce(with_check, '') as v from pg_policies where schemaname = 'public') s),
  (select string_agg(v, ',' order by v) from (select relname || coalesce(relacl::text, '') || relrowsecurity::text as v from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r') s)))"; }
f0=$(fp); o0=$(others)

echo "== apply, then an empty rollback restores the exact state"
$P -v ON_ERROR_STOP=1 -f docs/outlook-calendar-sync/proposal.sql >/dev/null 2>&1 || { echo "FAIL|apply"; $P -v ON_ERROR_STOP=1 -f docs/outlook-calendar-sync/proposal.sql 2>&1 | grep ERROR | head -3; }
[ "$(others)" = "$o0" ] && echo "PASS|nothing but cel_provider changed: functions, other constraints, columns, triggers, policies, grants and RLS identical" || echo "FAIL|something else changed"
$P -v ON_ERROR_STOP=1 -f docs/demo-readonly/check-coverage.sql 2>&1 | grep -q 'DEMO_GUARD_OK' && echo "PASS|demo coverage check still passes" || echo "FAIL|demo coverage"
$P -v ON_ERROR_STOP=1 -f docs/outlook-calendar-sync/proposal.sql 2>&1 | grep -q 'applied twice' && echo "PASS|second apply refused" || echo "FAIL|second apply"
$P -v ON_ERROR_STOP=1 -f docs/outlook-calendar-sync/rollback.sql >/dev/null 2>&1 || { echo "FAIL|rollback"; $P -v ON_ERROR_STOP=1 -f docs/outlook-calendar-sync/rollback.sql 2>&1 | grep ERROR | head -3; }
[ "$(fp)" = "$f0" ] && echo "PASS|empty rollback: exactly as before" || echo "FAIL|rollback left something"
$P -v ON_ERROR_STOP=1 -f docs/outlook-calendar-sync/rollback.sql 2>&1 | grep -q 'not applied' && echo "PASS|rollback refused when not applied" || echo "FAIL|rollback twice"

echo "== apply again and run the suite (one transaction, rolled back)"
$P -v ON_ERROR_STOP=1 -f docs/outlook-calendar-sync/proposal.sql >/dev/null 2>&1 && echo "PASS|re-apply after rollback works" || echo "FAIL|re-apply"
$P -v ON_ERROR_STOP=1 -f docs/outlook-calendar-sync/test.sql 2>&1 | sed -n 's/.*\(PASS|.*\)/\1/p; s/.*\(FAIL|.*\)/\1/p; /ERROR/p'
$P -v ON_ERROR_STOP=1 -f docs/google-calendar-sync/test.sql 2>&1 | grep -E 'FAIL\||ERROR' | grep -v 'only google_calendar for now' | head -3
$P -v ON_ERROR_STOP=1 -f docs/google-calendar-sync/test.sql 2>&1 | grep -q 'only google_calendar for now' && echo "PASS|the Google suite still runs (its 'only google_calendar' check still refuses a third provider)" || echo "FAIL|google suite"

echo "== rollback refuses while Outlook links exist"
$P -v ON_ERROR_STOP=1 >/dev/null 2>&1 <<'SQL' || echo "FAIL|links setup"
INSERT INTO auth.users (id, email) VALUES ('cb100000-0000-4000-8000-000000000009', 'o9@example.test');
INSERT INTO public.todos (id, user_id, title, status, priority, due_date) VALUES ('cb200000-0000-4000-8000-000000000009', 'cb100000-0000-4000-8000-000000000009', 'T', 'todo', 'low', '2026-12-09');
INSERT INTO public.calendar_event_links (user_id, task_id, provider, external_event_id, content_hash) VALUES ('cb100000-0000-4000-8000-000000000009', 'cb200000-0000-4000-8000-000000000009', 'outlook_calendar', 'e', 'h');
SQL
$P -v ON_ERROR_STOP=1 -f docs/outlook-calendar-sync/rollback.sql 2>&1 | grep -q 'Outlook links' && echo "PASS|rollback refused while an Outlook link exists, and says why" || echo "FAIL|rollback with links"
$P -At -c "select case when pg_get_constraintdef(oid) like '%outlook_calendar%' then 'PASS|the refused rollback changed nothing' else 'FAIL|partial rollback' end from pg_constraint where conname = 'cel_provider'"

echo "== drift is refused before anything changes (fresh database)"
fresh
$P -c "CREATE TABLE public.zz_surprise (id int)" >/dev/null
$P -v ON_ERROR_STOP=1 -f docs/outlook-calendar-sync/proposal.sql 2>&1 | grep -q 'tables in public differ' && echo "PASS|a changed table set is refused" || echo "FAIL|table drift"
$P -At -c "select case when pg_get_constraintdef(oid) = 'CHECK ((provider = ''google_calendar''::text))' then 'PASS|nothing was applied by the refused run' else 'FAIL|partial apply' end from pg_constraint where conname = 'cel_provider'"
$R "$BIN/pg_ctl" -D $D stop >/dev/null 2>&1
