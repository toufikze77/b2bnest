#!/usr/bin/env bash
# docs/admin-tickets SQL tests on a DISPOSABLE local Postgres (port 55423, unix socket only). Never touches production.
# From the repo root:   PG_RUN_USER=postgres bash docs/admin-tickets/run-test.sh
# Base: the docs/support-loop base with docs/support-loop applied, plus fixture.sql, which makes feedback_requests and
# the 4-argument admin_support_overview match production as read on 24 Dec 2026 and adds the seed rows.
set -u
S=/tmp/hursock; PORT=55423
P="psql -h $S -p $PORT -U postgres -q -X"
base() {
  bash docs/us-region/run-test.sh --base-only
  for f in docs/us-region/proposal.sql docs/public-ai-help/proposal.sql docs/leads-ai-spend/fixture.sql docs/leads-ai-spend/proposal.sql \
           docs/business-details/proposal.sql docs/support-loop/fixture.sql docs/support-loop/proposal.sql docs/admin-tickets/fixture.sql; do
    $P -v ON_ERROR_STOP=1 -f $f >/dev/null 2>&1 || echo "FAIL|$f"
  done
}
NEW_FNS="'admin_support_overview(text,integer,integer,text,text,text,text)','admin_support_ticket(uuid)','admin_support_ticket_update(uuid,text,text,uuid,boolean)','admin_support_ticket_note(uuid,text)','admin_support_staff()','platform_ticket_before_insert()','platform_ticket_before_update()','platform_ticket_event_after_insert()'"
# Everything in public: functions (body and grants), constraints, columns, policies, table/sequence/index grants and
# RLS, and triggers. Each line is sorted by its own text, so the fingerprint does not depend on catalog order.
# With "others", what the proposal adds (new functions, the timeline table, the new columns, constraints, index,
# sequence and triggers) is left out, to prove nothing else changed.
snapshot() { local x="$1"; $P -At -c "select md5(string_agg(l, E'\\n' order by l)) from (
  select 'P ' || p.oid::regprocedure::text || md5(p.prosrc) || coalesce(p.proacl::text, '') l from pg_proc p
    where p.pronamespace = 'public'::regnamespace and ($x or p.oid::regprocedure::text not in ($NEW_FNS))
  union all select 'C ' || conrelid::regclass::text || conname || pg_get_constraintdef(oid) from pg_constraint
    where connamespace = 'public'::regnamespace and ($x or (conname not like 'feedback_requests_ticket_number%' and conname not like 'feedback_requests_assignee%' and conrelid::regclass::text <> 'platform_ticket_events'))
  union all select 'A ' || c.relname || '.' || a.attname || ':' || format_type(a.atttypid, a.atttypmod) from pg_class c
    join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    where c.relnamespace = 'public'::regnamespace and ($x or (c.relkind = 'r' and c.relname <> 'platform_ticket_events'
      and not (c.relname = 'feedback_requests' and a.attname in ('ticket_number', 'assignee_id', 'first_response_at', 'resolved_at', 'closed_at'))))
  union all select 'Q ' || tablename || policyname || coalesce(qual, '') || coalesce(with_check, '') from pg_policies where schemaname = 'public'
  union all select 'R ' || relname || relkind::text || coalesce(relacl::text, '') || relrowsecurity::text from pg_class
    where relnamespace = 'public'::regnamespace and relkind in ('r', 'S', 'i') and ($x or (relkind = 'r' and relname <> 'platform_ticket_events'))
  union all select 'T ' || tgrelid::regclass::text || tgname || tgenabled::text from pg_trigger
    where not tgisinternal and ($x or (tgname not like 'b0_platform_ticket_%' and tgname <> 'platform_ticket_event_first_response'))) t"; }
fp() { snapshot true; }
others() { snapshot false; }
rows() { $P -At -c "select md5(string_agg(concat_ws(',', id, user_id, type, title, description, category, priority, status, admin_response, created_at, updated_at), '|' order by id)) from public.feedback_requests"; }

base
f0=$(fp); o0=$(others); d0=$(rows)
echo "== apply, a second apply is refused, rollback restores the exact state"
$P -v ON_ERROR_STOP=1 -f docs/admin-tickets/proposal.sql >/dev/null 2>&1 && echo "PASS|apply" || { echo "FAIL|apply"; $P -v ON_ERROR_STOP=1 -f docs/admin-tickets/proposal.sql 2>&1 | grep ERROR | head -3; }
[ "$(others)" = "$o0" ] && echo "PASS|nothing else changed: other functions, constraints, columns, policies, grants, RLS and triggers identical" || echo "FAIL|something else changed"
[ "$(rows)" = "$d0" ] && echo "PASS|numbering changed no existing value (updated_at included)" || echo "FAIL|existing values changed"
$P -v ON_ERROR_STOP=1 -f docs/admin-tickets/proposal.sql 2>&1 | grep -q 'already exists' && echo "PASS|second apply refused" || echo "FAIL|second apply"
$P -v ON_ERROR_STOP=1 -f docs/admin-tickets/rollback.sql >/dev/null 2>&1 && echo "PASS|rollback" || { echo "FAIL|rollback"; $P -v ON_ERROR_STOP=1 -f docs/admin-tickets/rollback.sql 2>&1 | grep ERROR | head -3; }
[ "$(fp)" = "$f0" ] && echo "PASS|after rollback: schema exactly as before" || echo "FAIL|rollback left something"
[ "$(rows)" = "$d0" ] && echo "PASS|after rollback: data exactly as before" || echo "FAIL|rollback changed data"
$P -v ON_ERROR_STOP=1 -f docs/admin-tickets/rollback.sql 2>&1 | grep -q 'does not exist' && echo "PASS|rollback refused when not applied" || echo "FAIL|rollback twice"

echo "== apply again and run the suite (one transaction, rolled back)"
$P -v ON_ERROR_STOP=1 -f docs/admin-tickets/proposal.sql >/dev/null 2>&1 && echo "PASS|re-apply after rollback works" || echo "FAIL|re-apply"
$P -v ON_ERROR_STOP=1 -f docs/admin-tickets/test.sql 2>&1 | sed -n 's/.*\(PASS|.*\)/\1/p; s/.*\(FAIL|.*\)/\1/p; /ERROR/p'

echo "== two sessions inserting at the same time"
ins() { for i in $(seq 1 200); do
    echo "INSERT INTO public.feedback_requests (user_id, type, title, description, category) VALUES ('a7100000-0000-4000-8000-000000000003', 'feedback', 'load-$1-$i', 'x', 'load');"
  done | $P -v ON_ERROR_STOP=1 >/dev/null 2>&1 || echo "FAIL|session $1"; }
ins a & ins b & wait
$P -At -c "select case when count(*) = 400 and count(distinct ticket_number) = 400
  and max(substr(ticket_number, 4)::int) - min(substr(ticket_number, 4)::int) = 399
  then 'PASS|400 rows from two sessions: 400 different numbers in one unbroken run (' || min(ticket_number) || ' to ' || max(ticket_number) || ')' else 'FAIL|concurrent numbering ' || count(*) || ' ' || count(distinct ticket_number) end
  from public.feedback_requests where category = 'load'"
$P -At -c "select case when count(*) filter (where title like 'load-a-%') = 200 and count(*) filter (where title like 'load-b-%') = 200 then 'PASS|each session stored all 200 of its rows' else 'FAIL|lost rows' end from public.feedback_requests where category = 'load'"
$P -c "delete from public.feedback_requests where category = 'load'" >/dev/null

echo "== rollback refuses to drop a timeline that has rows, unless told to"
$P -c "insert into public.platform_ticket_events (ticket_id, kind, body) select id, 'note', 'keep me' from public.feedback_requests limit 1" >/dev/null
$P -v ON_ERROR_STOP=1 -f docs/admin-tickets/rollback.sql 2>&1 | grep -q 'the timeline has rows' && echo "PASS|rollback refused while notes exist" || echo "FAIL|rollback dropped notes"
$P -At -c "select case when to_regclass('public.platform_ticket_events') is not null and (select count(*) from public.platform_ticket_events) = 1 then 'PASS|the refused rollback changed nothing' else 'FAIL|partial rollback' end"
sed "s/^BEGIN;\$/BEGIN;\nSELECT set_config('admin_tickets.discard_events', 'yes', true);/" docs/admin-tickets/rollback.sql > /tmp/admin-tickets-rollback-discard.sql
$P -v ON_ERROR_STOP=1 -f /tmp/admin-tickets-rollback-discard.sql >/dev/null 2>&1 && echo "PASS|rollback with the discard line" || echo "FAIL|rollback with discard"
[ "$(fp)" = "$f0" ] && [ "$(rows)" = "$d0" ] && echo "PASS|after that rollback: schema and data exactly as before" || echo "FAIL|state differs"

echo "== drift is refused before anything changes"
$P -c "CREATE OR REPLACE FUNCTION public.admin_support_overview(_status text, _limit integer, _offset integer, _source text) RETURNS jsonb LANGUAGE sql AS 'select null::jsonb'" >/dev/null
[ "$(fp)" != "$f0" ] && echo "PASS|the fingerprint notices a changed function (so the checks above mean something)" || echo "FAIL|fingerprint blind"
$P -v ON_ERROR_STOP=1 -f docs/admin-tickets/proposal.sql 2>&1 | grep -q 'differs from what was reviewed' && echo "PASS|a changed 4-argument function is refused" || echo "FAIL|drift"
$P -At -c "select case when to_regclass('public.platform_ticket_events') is null and to_regclass('public.platform_ticket_seq') is null
  and not exists (select 1 from information_schema.columns where table_name = 'feedback_requests' and column_name = 'ticket_number') then 'PASS|nothing was applied by the refused run' else 'FAIL|partial apply' end"
BIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1); U=${PG_RUN_USER:-postgres}
setpriv --reuid=$U --regid=$(id -gn "$U") --clear-groups "$BIN/pg_ctl" -D /tmp/hurpg stop >/dev/null 2>&1
