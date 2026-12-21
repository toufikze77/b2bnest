-- docs/cleanup-1 (B): wipe the crypto leftovers from the database. NOT APPLIED. Review, then run once.
-- Supersedes docs/security-1/proposal-news-articles.sql (removed; this is the one file for news_articles).
--
-- Drops, with their rows, policies, triggers and indexes:
--   staking_tiers (4 rows), user_stakes (4 test rows, all 21 Apr 2026), staking_reward_pools (1 row),
--   staking_rewards, staking_transactions, staking_wallet_links (0 rows each), news_articles (7,388 rows of old news),
--   and the functions get_user_staking_tier(uuid) and preview_user_emissions(uuid), which only read those tables.
-- Checked in production on 21 Dec 2026: no view, cron job, publication or other function uses any of them; the only
-- foreign keys are between these tables and to auth.users. Nothing in src/ or supabase/functions uses them after this
-- change (src/test/removedIntegrationsGuard.test.ts). The data export list no longer names them.
--
-- THE ROWS CANNOT BE RESTORED BY THE ROLLBACK. Take the optional CSV export in README.md first if you may want them.
-- Every guard stops the whole script, before anything changes, if production differs from what was read.
\set ON_ERROR_STOP 1
BEGIN;

DO $guard$
DECLARE
  v_expected constant jsonb := '{
    "staking_tiers":        ["b2e7424e388c8908eeec72c6e63828fd", "f7aa1fa3ad3a1034bc3830e64476de61", 4],
    "user_stakes":          ["925cf9e4855c2f460aecd1bcfff9301a", "5486f2e15404b7352d75e04525115727", 4],
    "staking_reward_pools": ["4d0a8e58be44ffeb7d5f2bf5d1ef24fe", "992ae96bda2b36fd2a8fe6c5ec10552f", 1],
    "staking_rewards":      ["1e4df9ab44324b2614c6ed7de3bcd0fd", "b242a1d93fd0809b92161e1ba08024b0", 0],
    "staking_transactions": ["99730948b92694fc3f09ba10ab689c4c", "8fa3aab1931511b8b08cf2979dc27982", 0],
    "staking_wallet_links": ["e8cccb5c39de67697bab47ea90039f67", "116778eb29b160e8835fc6838072805c", 0],
    "news_articles":        ["289e2d497c52e8e4074a6cdbda9cbf7c", "5366f7603fc4dfc0afa5e7a584f3486b", 7388]
  }';
  v_t text; v_e jsonb; v_n bigint; v_cron boolean;
  v_set regclass[];
BEGIN
  FOR v_t, v_e IN SELECT * FROM jsonb_each(v_expected) LOOP
    IF to_regclass('public.' || v_t) IS NULL THEN RAISE EXCEPTION 'cleanup-1: public.% does not exist (already dropped?); nothing changed', v_t; END IF;
    IF (SELECT md5(string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod), ',' ORDER BY a.attnum)) FROM pg_attribute a
        WHERE a.attrelid = ('public.' || v_t)::regclass AND a.attnum > 0 AND NOT a.attisdropped) <> v_e->>0 THEN
      RAISE EXCEPTION 'cleanup-1: % columns differ from 21 Dec 2026; stop and re-read production', v_t;
    END IF;
    IF (SELECT md5(string_agg(policyname || cmd || coalesce(qual, '') || coalesce(with_check, '') || roles::text, '|' ORDER BY policyname))
        FROM pg_policies WHERE schemaname = 'public' AND tablename = v_t) IS DISTINCT FROM v_e->>1 THEN
      RAISE EXCEPTION 'cleanup-1: % policies differ from 21 Dec 2026; stop and re-read production', v_t;
    END IF;
    EXECUTE format('SELECT count(*) FROM public.%I', v_t) INTO v_n;
    IF v_n <> (v_e->>2)::bigint THEN
      RAISE EXCEPTION 'cleanup-1: % has % rows, expected %; something wrote to it since 21 Dec 2026, stop and look', v_t, v_n, v_e->>2;
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM public.user_stakes WHERE created_at >= '2026-04-22') THEN
    RAISE EXCEPTION 'cleanup-1: a stake newer than the 21 Apr 2026 test rows exists; stop and look';
  END IF;

  IF to_regprocedure('public.get_user_staking_tier(uuid)') IS NULL OR to_regprocedure('public.preview_user_emissions(uuid)') IS NULL
     OR (SELECT md5(prosrc) FROM pg_proc WHERE oid = to_regprocedure('public.get_user_staking_tier(uuid)')) <> 'f330e4220086014d6af1f247e182e96b'
     OR (SELECT md5(prosrc) FROM pg_proc WHERE oid = to_regprocedure('public.preview_user_emissions(uuid)')) <> '24a1f6c225e3a2a61cfab7c268eb599c' THEN
    RAISE EXCEPTION 'cleanup-1: the staking functions differ from 21 Dec 2026; stop and re-read production';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.pronamespace NOT IN ('pg_catalog'::regnamespace, 'information_schema'::regnamespace)
             AND p.oid NOT IN (to_regprocedure('public.get_user_staking_tier(uuid)'), to_regprocedure('public.preview_user_emissions(uuid)'))
             AND p.prosrc ~* '(staking_|user_stakes|news_articles|get_user_staking_tier|preview_user_emissions)') THEN
    RAISE EXCEPTION 'cleanup-1: another database function mentions the staking or news tables; review it first';
  END IF;

  v_set := ARRAY['public.staking_tiers', 'public.user_stakes', 'public.staking_reward_pools', 'public.staking_rewards',
                 'public.staking_transactions', 'public.staking_wallet_links', 'public.news_articles']::regclass[];
  IF EXISTS (SELECT 1 FROM pg_depend d JOIN pg_rewrite r ON r.oid = d.objid
             WHERE d.refobjid = ANY (v_set) AND NOT (r.ev_class = ANY (v_set))) THEN
    RAISE EXCEPTION 'cleanup-1: a view depends on a staking or news table; review it first';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND confrelid = ANY (v_set) AND NOT (conrelid = ANY (v_set))) THEN
    RAISE EXCEPTION 'cleanup-1: a table outside the set has a foreign key to a staking or news table; review it first';
  END IF;
  IF to_regclass('cron.job') IS NOT NULL THEN
    EXECUTE $q$SELECT EXISTS (SELECT 1 FROM cron.job WHERE command ~* '(staking|user_stakes|news_articles)')$q$ INTO v_cron;
    IF v_cron THEN RAISE EXCEPTION 'cleanup-1: a cron job mentions the staking or news tables; review it first'; END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_publication_tables WHERE schemaname = 'public'
             AND tablename IN ('staking_tiers', 'user_stakes', 'staking_reward_pools', 'staking_rewards', 'staking_transactions', 'staking_wallet_links', 'news_articles')) THEN
    RAISE EXCEPTION 'cleanup-1: a staking or news table is in a publication (realtime); review it first';
  END IF;
END $guard$;

DROP FUNCTION public.get_user_staking_tier(uuid);
DROP FUNCTION public.preview_user_emissions(uuid);
-- RESTRICT (the default): refuses if anything outside this list still depends on one of them.
DROP TABLE public.staking_rewards, public.staking_transactions, public.user_stakes, public.staking_wallet_links,
  public.staking_reward_pools, public.staking_tiers, public.news_articles;

DO $check$ BEGIN
  IF to_regclass('public.staking_tiers') IS NOT NULL OR to_regclass('public.user_stakes') IS NOT NULL
     OR to_regclass('public.staking_reward_pools') IS NOT NULL OR to_regclass('public.staking_rewards') IS NOT NULL
     OR to_regclass('public.staking_transactions') IS NOT NULL OR to_regclass('public.staking_wallet_links') IS NOT NULL
     OR to_regclass('public.news_articles') IS NOT NULL
     OR to_regprocedure('public.get_user_staking_tier(uuid)') IS NOT NULL OR to_regprocedure('public.preview_user_emissions(uuid)') IS NOT NULL THEN
    RAISE EXCEPTION 'cleanup-1: something is still there';
  END IF;
  RAISE NOTICE 'cleanup-1 crypto: dropped';
END $check$;
COMMIT;
