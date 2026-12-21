#!/usr/bin/env bash
# docs/security-1 SQL tests on a DISPOSABLE local Postgres (port 55423, unix socket only). Never touches production.
# From the repo root:   PG_RUN_USER=postgres bash docs/security-1/run-test.sh
# Base: production as of 21 Dec 2026 (the docs/business-details base), with user_documents and news_articles rebuilt
# exactly as production has them (fixture.sql; the policy and column fingerprints match production).
set -u
S=/tmp/hursock; PORT=55423
P="psql -h $S -p $PORT -U postgres -q -X"
base() {
  bash docs/us-region/run-test.sh --base-only
  for f in docs/us-region/proposal.sql docs/public-ai-help/proposal.sql docs/leads-ai-spend/fixture.sql docs/leads-ai-spend/proposal.sql docs/security-1/fixture.sql; do
    $P -v ON_ERROR_STOP=1 -f $f >/dev/null 2>&1 || echo "FAIL|$f"
  done
}
fp() { $P -At -c "select md5(concat_ws('|',
  (select string_agg(v, ',' order by v) from (select p.oid::regprocedure::text || md5(p.prosrc) || coalesce(p.proacl::text, '') as v from pg_proc p where p.pronamespace = 'public'::regnamespace) s),
  (select string_agg(v, ',' order by v) from (select conrelid::regclass::text || conname || pg_get_constraintdef(oid) as v from pg_constraint where connamespace = 'public'::regnamespace) s),
  (select string_agg(v, ',' order by v) from (select c.relname || '.' || a.attname || ':' || format_type(a.atttypid, a.atttypmod) as v from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','i')) s),
  (select string_agg(v, ',' order by v) from (select tgrelid::regclass::text || tgname || tgfoid::regproc::text as v from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and not tgisinternal) s),
  (select string_agg(v, ',' order by v) from (select tablename || policyname || permissive || roles::text || cmd || coalesce(qual, '') || coalesce(with_check, '') as v from pg_policies where schemaname = 'public') s),
  (select string_agg(v, ',' order by v) from (select relname || coalesce(relacl::text, '') || relrowsecurity::text as v from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r') s)))"; }
# Everything except the object a proposal is meant to change.
others() { $P -At -c "select md5(concat_ws('|',
  (select string_agg(v, ',' order by v) from (select p.oid::regprocedure::text || md5(p.prosrc) || coalesce(p.proacl::text, '') as v from pg_proc p where p.pronamespace = 'public'::regnamespace) s),
  (select string_agg(v, ',' order by v) from (select tablename || policyname || qual as v from pg_policies where schemaname = 'public' and tablename not in ('$1')) s),
  (select string_agg(v, ',' order by v) from (select relname || coalesce(relacl::text, '') || relrowsecurity::text as v from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname not in ('$1')) s),
  (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r')))"; }
run() { $P -v ON_ERROR_STOP=1 -f "$1" 2>&1; }

base
echo "== production shape"
$P -At -c "select case when md5(string_agg(policyname||cmd||coalesce(qual,'')||coalesce(with_check,'')||roles::text, '|' order by policyname)) = '011b7348926bb2a92d6cdce473357b44' then 'PASS|user_documents policies = production' else 'FAIL|user_documents policies' end from pg_policies where schemaname='public' and tablename='user_documents'"
$P -At -c "select case when md5(string_agg(policyname||cmd||coalesce(qual,'')||coalesce(with_check,'')||roles::text, '|' order by policyname)) = '5366f7603fc4dfc0afa5e7a584f3486b' then 'PASS|news_articles policies = production' else 'FAIL|news_articles policies' end from pg_policies where schemaname='public' and tablename='news_articles'"
f0=$(fp)

echo "== user_documents: apply, refuse a second apply, roll back exactly"
u0=$(others user_documents)
run docs/security-1/proposal-user-documents.sql | grep -q 'security-1 user_documents: OK' && echo "PASS|apply" || echo "FAIL|apply"
[ "$(others user_documents)" = "$u0" ] && echo "PASS|nothing else changed" || echo "FAIL|something else changed"
run docs/security-1/proposal-user-documents.sql | grep -q 'policies differ' && echo "PASS|second apply refused" || echo "FAIL|second apply"
run docs/security-1/rollback-user-documents.sql >/dev/null || echo "FAIL|rollback"
[ "$(fp)" = "$f0" ] && echo "PASS|rollback: exactly as before" || echo "FAIL|rollback left something"
run docs/security-1/rollback-user-documents.sql | grep -q 'already exist' && echo "PASS|rollback refused when not applied" || echo "FAIL|rollback twice"

echo "== news_articles: apply, refuse a second apply, roll back to an empty table"
n0=$(others news_articles)
run docs/security-1/proposal-news-articles.sql | grep -q 'news_articles: dropped' && echo "PASS|apply" || echo "FAIL|apply"
[ "$(others news_articles)" != "$n0" ] && [ "$($P -At -c "select count(*) from pg_class where relname='news_articles'")" = "0" ] && echo "PASS|only news_articles went" || echo "FAIL|news apply"
run docs/security-1/proposal-news-articles.sql | grep -q 'does not exist' && echo "PASS|second apply refused" || echo "FAIL|second apply"
$P -c "DELETE FROM public.news_articles" >/dev/null 2>&1
run docs/security-1/rollback-news-articles.sql >/dev/null || echo "FAIL|rollback"
$P -c "INSERT INTO public.news_articles (title, link, category) VALUES ('Crypto one', 'https://example.test/1', 'crypto'), ('Crypto two', 'https://example.test/2', 'crypto'), ('Markets', 'https://example.test/3', 'business')" >/dev/null
[ "$(fp)" = "$f0" ] && echo "PASS|rollback: the same table, policies, triggers, indexes and grants" || echo "FAIL|rollback differs"
run docs/security-1/rollback-news-articles.sql | grep -q 'already exists' && echo "PASS|rollback refused when the table exists" || echo "FAIL|rollback twice"

echo "== both applied: the suite (one transaction, rolled back)"
run docs/security-1/proposal-user-documents.sql >/dev/null; run docs/security-1/proposal-news-articles.sql >/dev/null
run docs/security-1/test.sql | sed -n 's/.*\(PASS|.*\)/\1/p; s/.*\(FAIL|.*\)/\1/p; /ERROR/p'

echo "== drift is refused before anything changes (fresh database)"
base
$P -c "CREATE POLICY zz ON public.user_documents FOR DELETE USING (true)" >/dev/null
run docs/security-1/proposal-user-documents.sql | grep -q 'policies differ' && echo "PASS|changed user_documents policies refused" || echo "FAIL|drift"
$P -At -c "select case when count(*) = 5 then 'PASS|nothing was applied by the refused run' else 'FAIL|partial apply' end from pg_policies where tablename='user_documents'"
$P -c "CREATE FUNCTION public.zz_news() RETURNS int LANGUAGE sql AS 'select count(*)::int from public.news_articles'" >/dev/null
run docs/security-1/proposal-news-articles.sql | grep -q 'mentions news_articles' && echo "PASS|a function using news_articles is refused" || echo "FAIL|news drift"
$P -At -c "select case when to_regclass('public.news_articles') is not null then 'PASS|the table is still there' else 'FAIL|dropped anyway' end"
BIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1); U=${PG_RUN_USER:-postgres}
setpriv --reuid=$U --regid=$(id -gn "$U") --clear-groups "$BIN/pg_ctl" -D /tmp/hurpg stop >/dev/null 2>&1
