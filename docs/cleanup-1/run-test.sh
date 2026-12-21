#!/usr/bin/env bash
# docs/cleanup-1 SQL tests on a DISPOSABLE local Postgres (port 55423, unix socket only). Never touches production.
# From the repo root:   PG_RUN_USER=postgres bash docs/cleanup-1/run-test.sh
# Base: the docs/security-1 base (production as of 21 Dec 2026), then fixture.sql, which rebuilds every table these
# proposals touch exactly as production has them (the column and policy fingerprints are checked below).
# Prints one PASS| or FAIL| line per check and the totals at the end.
set -u
S=/tmp/hursock; PORT=55423
P="psql -h $S -p $PORT -U postgres -q -X"
OUT=$(mktemp)
say() { echo "$1" | tee -a "$OUT"; }
ok() { if [ "$2" = "t" ]; then say "PASS|$1"; else say "FAIL|$1"; fi; }
q() { $P -At -c "$1" 2>/dev/null; }
run() { $P -v ON_ERROR_STOP=1 -f "$1" 2>&1; }
# What a signed-in person (or anon when $1 is empty) can read from documents: the titles, sorted.
reads() {
  if [ -z "$1" ]; then $P -At -c "begin" -c "set local role anon" -c "select coalesce(string_agg(title, ',' order by title), '-') from public.documents" -c "rollback" 2>&1 | tail -1
  else $P -At -c "begin" -c "set local role authenticated" -c "select set_config('request.jwt.claims', '{\"sub\":\"$1\",\"role\":\"authenticated\"}', true)" \
    -c "select coalesce(string_agg(title, ',' order by title), '-') from public.documents" -c "rollback" 2>&1 | tail -1; fi
}
A=c1000000-0000-4000-8000-00000000000a; B=c1000000-0000-4000-8000-00000000000b
fp() { q "select md5(concat_ws('|',
  (select string_agg(v, ',' order by v) from (select p.oid::regprocedure::text || md5(p.prosrc) || coalesce(p.proacl::text, '') as v from pg_proc p where p.pronamespace = 'public'::regnamespace) s),
  (select string_agg(v, ',' order by v) from (select conrelid::regclass::text || conname || pg_get_constraintdef(oid) as v from pg_constraint where connamespace = 'public'::regnamespace) s),
  (select string_agg(v, ',' order by v) from (select c.relname || '.' || a.attname || ':' || format_type(a.atttypid, a.atttypmod) as v from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','i')) s),
  (select string_agg(v, ',' order by v) from (select tgrelid::regclass::text || tgname || tgfoid::regproc::text as v from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and not tgisinternal) s),
  (select string_agg(v, ',' order by v) from (select tablename || policyname || permissive || roles::text || cmd || coalesce(qual, '') || coalesce(with_check, '') as v from pg_policies where schemaname = 'public') s),
  (select string_agg(v, ',' order by v) from (select relname || coalesce(relacl::text, '') || relrowsecurity::text as v from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r') s)))"; }
# Everything outside the objects a proposal is meant to change ($1: a regex of table names it may touch).
others() { q "select md5(concat_ws('|',
  (select string_agg(v, ',' order by v) from (select p.oid::regprocedure::text || md5(p.prosrc) as v from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname !~ 'staking|emissions') s),
  (select string_agg(v, ',' order by v) from (select tablename || policyname || coalesce(qual, '') as v from pg_policies where schemaname = 'public' and tablename !~ '$1') s),
  (select string_agg(v, ',' order by v) from (select relname || coalesce(relacl::text, '') || relrowsecurity::text as v from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname !~ '$1') s)))"; }
base() {
  bash docs/us-region/run-test.sh --base-only
  for f in docs/us-region/proposal.sql docs/public-ai-help/proposal.sql docs/leads-ai-spend/fixture.sql docs/leads-ai-spend/proposal.sql docs/cleanup-1/fixture.sql; do
    $P -v ON_ERROR_STOP=1 -f $f >/dev/null 2>&1 || say "FAIL|load $f"
  done
}
same_md5() { # table, column fingerprint, policy fingerprint
  ok "$1 columns and policies = production (21 Dec 2026)" "$(q "select (select md5(string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod), ',' order by a.attnum)) from pg_attribute a where a.attrelid = 'public.$1'::regclass and a.attnum > 0 and not a.attisdropped) = '$2' and (select md5(string_agg(policyname || cmd || coalesce(qual, '') || coalesce(with_check, '') || roles::text, '|' order by policyname)) from pg_policies where schemaname = 'public' and tablename = '$1') = '$3'")"
}

base
echo "== the local copy matches production"
same_md5 documents b7a160c94e273af68b7f9c19edceed5c 0761649558c723060c54bd6eb2f786b5
same_md5 user_documents 9690daf68e8321e61fd987565f225781 011b7348926bb2a92d6cdce473357b44
same_md5 staking_tiers b2e7424e388c8908eeec72c6e63828fd f7aa1fa3ad3a1034bc3830e64476de61
same_md5 user_stakes 925cf9e4855c2f460aecd1bcfff9301a 5486f2e15404b7352d75e04525115727
same_md5 staking_reward_pools 4d0a8e58be44ffeb7d5f2bf5d1ef24fe 992ae96bda2b36fd2a8fe6c5ec10552f
same_md5 staking_rewards 1e4df9ab44324b2614c6ed7de3bcd0fd b242a1d93fd0809b92161e1ba08024b0
same_md5 staking_transactions 99730948b92694fc3f09ba10ab689c4c 8fa3aab1931511b8b08cf2979dc27982
same_md5 staking_wallet_links e8cccb5c39de67697bab47ea90039f67 116778eb29b160e8835fc6838072805c
same_md5 news_articles 289e2d497c52e8e4074a6cdbda9cbf7c 5366f7603fc4dfc0afa5e7a584f3486b
f0=$(fp)
ra0=$(reads $A); rb0=$(reads $B); rn0=$(reads "")
ok "before: A reads both own documents, B only the public one, anon none" "$( [ "$ra0" = "A private,A public" ] && [ "$rb0" = "A public" ] && [ "$rn0" = "-" ] && echo t)"

echo "== templates: apply, same readers, refuse a second apply, roll back"
t0=$(others 'documents|user_documents')
run docs/cleanup-1/proposal-templates.sql | grep -q 'cleanup-1 templates: done'; ok "templates: applies" "$([ $? = 0 ] && echo t)"
ok "templates: user_documents dropped, documents.price dropped" "$(q "select to_regclass('public.user_documents') is null and not exists (select 1 from pg_attribute where attrelid = 'public.documents'::regclass and attname = 'price' and not attisdropped)")"
ok "templates: user_favorites still there, still pointing at documents" "$(q "select exists (select 1 from pg_constraint where conname = 'user_favorites_document_id_fkey')")"
ok "templates: exactly the same people read each document (A, B, anon)" "$( [ "$(reads $A)" = "$ra0" ] && [ "$(reads $B)" = "$rb0" ] && [ "$(reads "")" = "$rn0" ] && echo t)"
ok "templates: nothing outside documents and user_documents changed" "$([ "$(others 'documents|user_documents')" = "$t0" ] && echo t)"
run docs/cleanup-1/proposal-templates.sql | grep -q 'does not exist'; ok "templates: a second apply is refused" "$([ $? = 0 ] && echo t)"
run docs/cleanup-1/rollback-templates.sql | grep -q 'templates rollback: done'; ok "templates rollback: runs" "$([ $? = 0 ] && echo t)"
ok "templates rollback: tables, columns, policies, triggers and grants exactly as before" "$([ "$(fp)" = "$f0" ] && echo t)"
ok "templates rollback: same readers again" "$( [ "$(reads $A)" = "$ra0" ] && [ "$(reads $B)" = "$rb0" ] && [ "$(reads "")" = "$rn0" ] && echo t)"
run docs/cleanup-1/rollback-templates.sql | grep -q 'already exists'; ok "templates rollback: refused when not applied" "$([ $? = 0 ] && echo t)"

echo "== crypto: apply, refuse a second apply, roll back to empty tables"
c0=$(others 'staking|user_stakes|news_articles')
run docs/cleanup-1/proposal-crypto.sql | grep -q 'cleanup-1 crypto: dropped'; ok "crypto: applies" "$([ $? = 0 ] && echo t)"
ok "crypto: the 7 tables and 2 functions are gone" "$(q "select count(*) = 0 from pg_class where relnamespace = 'public'::regnamespace and relname ~ '^(staking_|user_stakes|news_articles)' and relkind = 'r'")"
ok "crypto: the 2 functions are gone" "$(q "select to_regprocedure('public.get_user_staking_tier(uuid)') is null and to_regprocedure('public.preview_user_emissions(uuid)') is null")"
ok "crypto: nothing else changed" "$([ "$(others 'staking|user_stakes|news_articles')" = "$c0" ] && echo t)"
ok "crypto: auth.users untouched (2 test people)" "$(q "select count(*) >= 2 from auth.users where id in ('$A', '$B')")"
run docs/cleanup-1/proposal-crypto.sql | grep -q 'does not exist'; ok "crypto: a second apply is refused" "$([ $? = 0 ] && echo t)"
run docs/cleanup-1/rollback-crypto.sql | grep -q 'recreated EMPTY'; ok "crypto rollback: runs" "$([ $? = 0 ] && echo t)"
ok "crypto rollback: tables, functions, policies, triggers and grants exactly as before" "$([ "$(fp)" = "$f0" ] && echo t)"
ok "crypto rollback: the rows are NOT back (as documented)" "$(q "select (select count(*) from public.news_articles) = 0 and (select count(*) from public.user_stakes) = 0")"
run docs/cleanup-1/rollback-crypto.sql | grep -q 'already exists'; ok "crypto rollback: refused when not applied" "$([ $? = 0 ] && echo t)"

echo "== invite cap: email_send_log (docs/security-2) learns 'invite_email'"
run docs/cleanup-1/proposal-invite-cap.sql | grep -q 'does not exist. Apply docs/security-2'; ok "invite cap: refused before security-2 creates the table" "$([ $? = 0 ] && echo t)"
run docs/security-2/proposal-email-send-log.sql >/dev/null
e0=$(fp)
ins() { $P -v ON_ERROR_STOP=1 -c "INSERT INTO public.email_send_log (user_id, kind, recipient_count, organization_id) VALUES ($1, '$2', 1, gen_random_uuid())" >/dev/null 2>&1 && echo t || echo f; }
ok "invite cap: before, an invite_email row is refused (the sender falls back to memory)" "$([ "$(ins null invite_email)" = f ] && echo t)"
run docs/cleanup-1/proposal-invite-cap.sql | grep -q 'cleanup-1 invite cap: done'; ok "invite cap: applies" "$([ $? = 0 ] && echo t)"
ok "invite cap: an invite_email row with no person is accepted" "$([ "$(ins null invite_email)" = t ] && echo t)"
ok "invite cap: every other kind still needs a person" "$([ "$(ins null workflow_email)" = f ] && [ "$(ins null share_task)" = f ] && [ "$(ins "'$A'" workflow_email)" = t ] && echo t)"
ok "invite cap: unknown kinds still refused" "$([ "$(ins "'$A'" spam)" = f ] && echo t)"
ok "invite cap: browsers still cannot read it" "$(q "select not has_table_privilege('authenticated', 'public.email_send_log', 'SELECT') and not has_table_privilege('anon', 'public.email_send_log', 'SELECT')")"
run docs/cleanup-1/proposal-invite-cap.sql | grep -q 'already applied\|columns differ'; ok "invite cap: a second apply is refused" "$([ $? = 0 ] && echo t)"
run docs/cleanup-1/rollback-invite-cap.sql | grep -q 'invite cap rollback: done'; ok "invite cap rollback: runs (deletes the invite counts)" "$([ $? = 0 ] && echo t)"
ok "invite cap rollback: the table is exactly as security-2 made it" "$([ "$(fp)" = "$e0" ] && echo t)"
ok "invite cap rollback: the other counts are kept" "$(q "select count(*) = 1 from public.email_send_log where kind = 'workflow_email'")"
run docs/cleanup-1/rollback-invite-cap.sql | grep -q 'not applied'; ok "invite cap rollback: refused when not applied" "$([ $? = 0 ] && echo t)"
$P -c "ALTER TABLE public.email_send_log ADD COLUMN zz text" >/dev/null
run docs/cleanup-1/proposal-invite-cap.sql | grep -q 'columns differ'; ok "invite cap: a changed table stops it" "$([ $? = 0 ] && echo t)"

echo "== drift is refused before anything changes (fresh database each time)"
base
$P -c "INSERT INTO public.user_stakes (user_id, amount, unlocks_at) VALUES ('$A', 5, now() + interval '30 days')" >/dev/null
run docs/cleanup-1/proposal-crypto.sql | grep -q 'has 5 rows'; ok "crypto: a new stake stops it" "$([ $? = 0 ] && echo t)"
ok "crypto: nothing was dropped by the refused run" "$(q "select to_regclass('public.news_articles') is not null and to_regprocedure('public.get_user_staking_tier(uuid)') is not null")"
$P -c "DELETE FROM public.user_stakes WHERE amount = 5" >/dev/null
$P -c "CREATE FUNCTION public.zz_news() RETURNS bigint LANGUAGE sql AS 'select count(*) from public.news_articles'" >/dev/null
run docs/cleanup-1/proposal-crypto.sql | grep -q 'another database function'; ok "crypto: a function using the news table stops it" "$([ $? = 0 ] && echo t)"
$P -c "DROP FUNCTION public.zz_news()" >/dev/null
$P -c "CREATE VIEW public.zz_tiers AS SELECT name FROM public.staking_tiers" >/dev/null
run docs/cleanup-1/proposal-crypto.sql | grep -q 'a view depends'; ok "crypto: a view on a staking table stops it" "$([ $? = 0 ] && echo t)"
$P -c "DROP VIEW public.zz_tiers" >/dev/null
$P -c "UPDATE public.documents SET price = 9.99 WHERE title = 'A public'" >/dev/null
run docs/cleanup-1/proposal-templates.sql | grep -q 'a document has a price'; ok "templates: a priced document stops it" "$([ $? = 0 ] && echo t)"
ok "templates: nothing was changed by the refused run" "$(q "select to_regclass('public.user_documents') is not null and exists (select 1 from pg_policies where policyname = 'documents_select_owned_purchased_or_public')")"
$P -c "UPDATE public.documents SET price = 0" >/dev/null
$P -c "CREATE POLICY zz ON public.user_documents FOR DELETE USING (true)" >/dev/null
run docs/cleanup-1/proposal-templates.sql | grep -q 'policies differ'; ok "templates: changed user_documents policies stop it" "$([ $? = 0 ] && echo t)"

BIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1); U=${PG_RUN_USER:-postgres}
setpriv --reuid=$U --regid=$(id -gn "$U") --clear-groups "$BIN/pg_ctl" -D /tmp/hurpg stop >/dev/null 2>&1
echo "$(grep -c '^PASS|' "$OUT") PASS, $(grep -c '^FAIL|' "$OUT") FAIL"
rm -f "$OUT"
