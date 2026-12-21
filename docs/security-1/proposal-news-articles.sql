-- docs/security-1 (2d): drop public.news_articles. NOT APPLIED. Review, then run once.
--
-- The news feed was retired with the crypto content (docs/crypto-retirement-2026-09-30.md). No cron job fills the table,
-- and nothing in src/ or supabase/functions reads or writes it (checked 21 Dec 2026). It still holds 7,388 rows
-- (4,711 about crypto), readable by anyone. Nothing is archived: the rows are dropped with the table, together with its
-- two policies, two triggers and indexes. rollback-news-articles.sql recreates the EMPTY table.
\set ON_ERROR_STOP 1
BEGIN;

DO $guard$
DECLARE v_cron boolean;
BEGIN
  IF to_regclass('public.news_articles') IS NULL THEN RAISE EXCEPTION 'security-1: public.news_articles does not exist (already dropped?)'; END IF;
  IF (SELECT md5(string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod), ',' ORDER BY a.attnum)) FROM pg_attribute a
      WHERE a.attrelid = 'public.news_articles'::regclass AND a.attnum > 0 AND NOT a.attisdropped) <> '289e2d497c52e8e4074a6cdbda9cbf7c' THEN
    RAISE EXCEPTION 'security-1: news_articles columns differ from 21 Dec 2026; stop and re-read production';
  END IF;
  IF (SELECT md5(string_agg(policyname || cmd || coalesce(qual, '') || coalesce(with_check, '') || roles::text, '|' ORDER BY policyname))
      FROM pg_policies WHERE schemaname = 'public' AND tablename = 'news_articles') IS DISTINCT FROM '5366f7603fc4dfc0afa5e7a584f3486b' THEN
    RAISE EXCEPTION 'security-1: news_articles policies differ from 21 Dec 2026; stop and re-read production';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc WHERE prosrc ILIKE '%news_articles%' AND pronamespace NOT IN ('pg_catalog'::regnamespace, 'information_schema'::regnamespace)) THEN
    RAISE EXCEPTION 'security-1: a database function mentions news_articles; review it first';
  END IF;
  IF to_regclass('cron.job') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM cron.job WHERE command ILIKE ''%news%'')' INTO v_cron;
    IF v_cron THEN RAISE EXCEPTION 'security-1: a cron job mentions news; review it first'; END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_depend d JOIN pg_rewrite r ON r.oid = d.objid WHERE d.refobjid = 'public.news_articles'::regclass AND r.ev_class <> 'public.news_articles'::regclass)
     OR EXISTS (SELECT 1 FROM pg_constraint WHERE confrelid = 'public.news_articles'::regclass) THEN
    RAISE EXCEPTION 'security-1: a view or foreign key depends on news_articles; review it first';
  END IF;
END $guard$;

DROP TABLE public.news_articles; -- RESTRICT: refuses if anything else still depends on it

DO $check$ BEGIN
  IF to_regclass('public.news_articles') IS NOT NULL THEN RAISE EXCEPTION 'security-1: still there'; END IF;
  RAISE NOTICE 'security-1 news_articles: dropped';
END $check$;
COMMIT;
