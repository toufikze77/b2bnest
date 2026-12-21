-- docs/cleanup-1 rollback for proposal-crypto.sql. NOT APPLIED. Run only if the drop must be undone.
--
-- Recreates the six staking tables, news_articles and the two staking functions EXACTLY as production had them on
-- 21 Dec 2026 (columns, keys, checks, indexes, triggers, row security, policies, grants), but EMPTY.
-- THE DROPPED ROWS ARE NOT RESTORED: 4 staking tiers, 4 test stakes, 1 reward pool and 7,388 news articles. Take the
-- optional CSV export in README.md before applying the proposal if you may want them back; then load them with \copy.
\set ON_ERROR_STOP 1
BEGIN;

DO $guard$ BEGIN
  IF to_regclass('public.staking_tiers') IS NOT NULL OR to_regclass('public.user_stakes') IS NOT NULL
     OR to_regclass('public.staking_reward_pools') IS NOT NULL OR to_regclass('public.staking_rewards') IS NOT NULL
     OR to_regclass('public.staking_transactions') IS NOT NULL OR to_regclass('public.staking_wallet_links') IS NOT NULL
     OR to_regclass('public.news_articles') IS NOT NULL
     OR to_regprocedure('public.get_user_staking_tier(uuid)') IS NOT NULL OR to_regprocedure('public.preview_user_emissions(uuid)') IS NOT NULL THEN
    RAISE EXCEPTION 'cleanup-1 crypto rollback: a crypto table or function already exists (proposal not applied?); nothing changed';
  END IF;
END $guard$;

CREATE TABLE public.staking_tiers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  min_stake_amount numeric NOT NULL,
  apy_percentage numeric NOT NULL DEFAULT 0,
  monthly_credits integer NOT NULL DEFAULT 0,
  perks jsonb NOT NULL DEFAULT '[]'::jsonb,
  badge_color text NOT NULL DEFAULT 'gray'::text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT staking_tiers_pkey PRIMARY KEY (id),
  CONSTRAINT staking_tiers_name_key UNIQUE (name)
);

CREATE TABLE public.staking_wallet_links (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  wallet_address text NOT NULL,
  chain_id integer NOT NULL DEFAULT 1,
  signature text NOT NULL,
  signed_message text NOT NULL,
  verified_at timestamp with time zone NOT NULL DEFAULT now(),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT staking_wallet_links_pkey PRIMARY KEY (id),
  CONSTRAINT staking_wallet_links_user_id_wallet_address_chain_id_key UNIQUE (user_id, wallet_address, chain_id)
);
CREATE INDEX idx_wallet_links_user ON public.staking_wallet_links USING btree (user_id, is_active);

CREATE TABLE public.user_stakes (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  amount numeric NOT NULL,
  lock_period_days integer NOT NULL DEFAULT 30,
  apy_percentage numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active'::text,
  staked_at timestamp with time zone NOT NULL DEFAULT now(),
  unlocks_at timestamp with time zone NOT NULL,
  unstaked_at timestamp with time zone,
  wallet_address text,
  transaction_hash text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  wallet_link_id uuid,
  last_claim_at timestamp with time zone,
  accrued_rewards numeric NOT NULL DEFAULT 0,
  CONSTRAINT user_stakes_pkey PRIMARY KEY (id),
  CONSTRAINT user_stakes_amount_check CHECK ((amount > (0)::numeric)),
  CONSTRAINT user_stakes_lock_period_days_check CHECK ((lock_period_days >= 0)),
  CONSTRAINT user_stakes_status_check CHECK ((status = ANY (ARRAY['active'::text, 'unstaked'::text, 'pending'::text]))),
  CONSTRAINT user_stakes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT user_stakes_wallet_link_id_fkey FOREIGN KEY (wallet_link_id) REFERENCES public.staking_wallet_links(id) ON DELETE SET NULL
);
CREATE INDEX idx_user_stakes_status ON public.user_stakes USING btree (status);
CREATE INDEX idx_user_stakes_user_id ON public.user_stakes USING btree (user_id);

CREATE TABLE public.staking_reward_pools (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  total_budget numeric NOT NULL,
  emitted_amount numeric NOT NULL DEFAULT 0,
  start_date timestamp with time zone NOT NULL DEFAULT now(),
  end_date timestamp with time zone NOT NULL,
  emission_per_second numeric NOT NULL,
  reward_token text NOT NULL DEFAULT 'B2BN'::text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT staking_reward_pools_pkey PRIMARY KEY (id)
);

CREATE TABLE public.staking_rewards (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  stake_id uuid,
  reward_type text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  description text,
  claimed boolean NOT NULL DEFAULT false,
  claimed_at timestamp with time zone,
  earned_at timestamp with time zone NOT NULL DEFAULT now(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT staking_rewards_pkey PRIMARY KEY (id),
  CONSTRAINT staking_rewards_reward_type_check CHECK ((reward_type = ANY (ARRAY['credits'::text, 'tokens'::text, 'revenue_share'::text, 'bonus'::text]))),
  CONSTRAINT staking_rewards_stake_id_fkey FOREIGN KEY (stake_id) REFERENCES public.user_stakes(id) ON DELETE CASCADE,
  CONSTRAINT staking_rewards_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);
CREATE INDEX idx_staking_rewards_user_id ON public.staking_rewards USING btree (user_id);

CREATE TABLE public.staking_transactions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  stake_id uuid,
  tx_type text NOT NULL,
  status text NOT NULL DEFAULT 'pending'::text,
  amount numeric NOT NULL DEFAULT 0,
  wallet_address text,
  chain_id integer,
  tx_hash text,
  block_number bigint,
  error_message text,
  submitted_at timestamp with time zone,
  confirmed_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT staking_transactions_pkey PRIMARY KEY (id),
  CONSTRAINT staking_transactions_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'submitted'::text, 'confirmed'::text, 'failed'::text]))),
  CONSTRAINT staking_transactions_tx_type_check CHECK ((tx_type = ANY (ARRAY['stake'::text, 'unstake'::text, 'claim'::text]))),
  CONSTRAINT staking_transactions_stake_id_fkey FOREIGN KEY (stake_id) REFERENCES public.user_stakes(id) ON DELETE SET NULL
);
CREATE INDEX idx_staking_tx_stake ON public.staking_transactions USING btree (stake_id);
CREATE INDEX idx_staking_tx_user ON public.staking_transactions USING btree (user_id, created_at DESC);

CREATE TABLE public.news_articles (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  content text,
  link text NOT NULL,
  published_at timestamp with time zone,
  source text NOT NULL DEFAULT 'Reuters'::text,
  category text,
  image_url text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT news_articles_pkey PRIMARY KEY (id),
  CONSTRAINT news_articles_link_key UNIQUE (link)
);
CREATE INDEX idx_news_articles_category ON public.news_articles USING btree (category);
CREATE INDEX idx_news_articles_published_at ON public.news_articles USING btree (published_at DESC);
CREATE INDEX idx_news_articles_source ON public.news_articles USING btree (source);

-- Triggers (demo read-only guard on every table; updated_at where production has it).
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR DELETE OR UPDATE ON public.staking_tiers FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
CREATE TRIGGER update_staking_tiers_updated_at BEFORE UPDATE ON public.staking_tiers FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR DELETE OR UPDATE ON public.staking_wallet_links FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
CREATE TRIGGER update_wallet_links_updated_at BEFORE UPDATE ON public.staking_wallet_links FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR DELETE OR UPDATE ON public.user_stakes FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
CREATE TRIGGER update_user_stakes_updated_at BEFORE UPDATE ON public.user_stakes FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR DELETE OR UPDATE ON public.staking_reward_pools FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
CREATE TRIGGER update_reward_pools_updated_at BEFORE UPDATE ON public.staking_reward_pools FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR DELETE OR UPDATE ON public.staking_rewards FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR DELETE OR UPDATE ON public.staking_transactions FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
CREATE TRIGGER update_staking_tx_updated_at BEFORE UPDATE ON public.staking_transactions FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR DELETE OR UPDATE ON public.news_articles FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
CREATE TRIGGER update_news_articles_updated_at BEFORE UPDATE ON public.news_articles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Row security and policies, as production had them.
ALTER TABLE public.staking_tiers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage staking tiers" ON public.staking_tiers FOR ALL USING (is_admin_or_owner(auth.uid())) WITH CHECK (is_admin_or_owner(auth.uid()));
CREATE POLICY "Anyone can view active staking tiers" ON public.staking_tiers FOR SELECT USING ((is_active = true));

ALTER TABLE public.staking_wallet_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users delete own wallet links" ON public.staking_wallet_links FOR DELETE USING ((auth.uid() = user_id));
CREATE POLICY "Users insert own wallet links" ON public.staking_wallet_links FOR INSERT WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users update own wallet links" ON public.staking_wallet_links FOR UPDATE USING ((auth.uid() = user_id));
CREATE POLICY "Users view own wallet links" ON public.staking_wallet_links FOR SELECT USING ((auth.uid() = user_id));
CREATE POLICY require_aal2_if_enrolled ON public.staking_wallet_links AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mfa_ok() AS mfa_ok)) WITH CHECK ((SELECT mfa_ok() AS mfa_ok));

ALTER TABLE public.user_stakes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can view all stakes" ON public.user_stakes FOR SELECT USING (is_admin_or_owner(auth.uid()));
CREATE POLICY "Users can create their own stakes" ON public.user_stakes FOR INSERT WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users can update their own stakes" ON public.user_stakes FOR UPDATE USING ((auth.uid() = user_id));
CREATE POLICY "Users can view their own stakes" ON public.user_stakes FOR SELECT USING ((auth.uid() = user_id));
CREATE POLICY require_aal2_if_enrolled ON public.user_stakes AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mfa_ok() AS mfa_ok)) WITH CHECK ((SELECT mfa_ok() AS mfa_ok));

ALTER TABLE public.staking_reward_pools ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view active reward pools" ON public.staking_reward_pools FOR SELECT USING ((is_active = true));
CREATE POLICY "Only admins manage reward pools" ON public.staking_reward_pools FOR ALL USING (is_admin_or_owner(auth.uid())) WITH CHECK (is_admin_or_owner(auth.uid()));

ALTER TABLE public.staking_rewards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage all rewards" ON public.staking_rewards FOR ALL USING (is_admin_or_owner(auth.uid())) WITH CHECK (is_admin_or_owner(auth.uid()));
CREATE POLICY "Users can update their own rewards" ON public.staking_rewards FOR UPDATE USING ((auth.uid() = user_id));
CREATE POLICY "Users can view their own rewards" ON public.staking_rewards FOR SELECT USING ((auth.uid() = user_id));
CREATE POLICY require_aal2_if_enrolled ON public.staking_rewards AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mfa_ok() AS mfa_ok)) WITH CHECK ((SELECT mfa_ok() AS mfa_ok));

ALTER TABLE public.staking_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users insert own staking tx" ON public.staking_transactions FOR INSERT WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users update own staking tx" ON public.staking_transactions FOR UPDATE USING ((auth.uid() = user_id));
CREATE POLICY "Users view own staking tx" ON public.staking_transactions FOR SELECT USING ((auth.uid() = user_id));
CREATE POLICY require_aal2_if_enrolled ON public.staking_transactions AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mfa_ok() AS mfa_ok)) WITH CHECK ((SELECT mfa_ok() AS mfa_ok));

ALTER TABLE public.news_articles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "News articles are viewable by everyone" ON public.news_articles FOR SELECT USING (true);
CREATE POLICY "Only admins can manage news articles" ON public.news_articles FOR ALL USING ((EXISTS ( SELECT 1
   FROM user_roles
  WHERE ((user_roles.user_id = auth.uid()) AND (user_roles.role = ANY (ARRAY['admin'::app_role, 'owner'::app_role]))))));

-- Grants as production had them: anon may read, authenticated and service_role have all table privileges.
REVOKE ALL ON public.staking_tiers, public.staking_wallet_links, public.user_stakes, public.staking_reward_pools,
  public.staking_rewards, public.staking_transactions, public.news_articles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.staking_tiers, public.staking_wallet_links, public.user_stakes, public.staking_reward_pools,
  public.staking_rewards, public.staking_transactions, public.news_articles TO anon;
GRANT ALL ON public.staking_tiers, public.staking_wallet_links, public.user_stakes, public.staking_reward_pools,
  public.staking_rewards, public.staking_transactions, public.news_articles TO authenticated, service_role;

-- The two staking functions, as production had them (security definer, MFA guard first). Byte for byte: the line
-- "  SELECT " in get_user_staking_tier ends with a space, as in production; the check at the end compares the bodies.
CREATE FUNCTION public.get_user_staking_tier(_user_id uuid)
 RETURNS TABLE(tier_id uuid, tier_name text, total_staked numeric, monthly_credits integer, apy_percentage numeric, badge_color text, perks jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
SELECT public.require_aal2_if_enrolled(); -- phase25 mfa guard

  WITH user_total AS (
    SELECT COALESCE(SUM(amount), 0) AS total
    FROM public.user_stakes
    WHERE user_id = _user_id AND status = 'active'
  )
  SELECT 
    st.id,
    st.name,
    ut.total,
    st.monthly_credits,
    st.apy_percentage,
    st.badge_color,
    st.perks
  FROM public.staking_tiers st, user_total ut
  WHERE st.is_active = true AND st.min_stake_amount <= ut.total
  ORDER BY st.min_stake_amount DESC
  LIMIT 1;
$function$;

CREATE FUNCTION public.preview_user_emissions(_user_id uuid)
 RETURNS TABLE(pool_id uuid, pool_name text, user_weighted_stake numeric, total_weighted_stake numeric, user_share_percent numeric, pool_remaining numeric, emission_per_second numeric, user_emission_per_day numeric, user_pending_since_last_claim numeric, next_claim_available_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_pool RECORD;
  v_user_weight NUMERIC := 0;
  v_total_weight NUMERIC := 0;
  v_last_claim TIMESTAMPTZ;
  v_seconds_since NUMERIC;
  v_share NUMERIC := 0;
BEGIN
  PERFORM public.require_aal2_if_enrolled(); -- phase25 mfa guard
  SELECT * INTO v_pool
  FROM public.staking_reward_pools
  WHERE is_active = true AND now() BETWEEN start_date AND end_date
  ORDER BY start_date DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT COALESCE(SUM(amount * apy_percentage), 0) INTO v_user_weight
  FROM public.user_stakes
  WHERE user_id = _user_id AND status = 'active';

  SELECT COALESCE(SUM(amount * apy_percentage), 0) INTO v_total_weight
  FROM public.user_stakes
  WHERE status = 'active';

  IF v_total_weight > 0 THEN
    v_share := v_user_weight / v_total_weight;
  END IF;

  SELECT COALESCE(MAX(last_claim_at), MIN(staked_at)) INTO v_last_claim
  FROM public.user_stakes
  WHERE user_id = _user_id AND status = 'active';

  v_seconds_since := EXTRACT(EPOCH FROM (now() - COALESCE(v_last_claim, now())));

  RETURN QUERY SELECT
    v_pool.id,
    v_pool.name,
    v_user_weight,
    v_total_weight,
    ROUND(v_share * 100, 4),
    GREATEST(v_pool.total_budget - v_pool.emitted_amount, 0),
    v_pool.emission_per_second,
    ROUND(v_pool.emission_per_second * v_share * 86400, 6),
    ROUND(v_pool.emission_per_second * v_share * v_seconds_since, 6),
    COALESCE(v_last_claim, now()) + interval '7 days';
END;
$function$;

REVOKE ALL ON FUNCTION public.get_user_staking_tier(uuid), public.preview_user_emissions(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_staking_tier(uuid), public.preview_user_emissions(uuid) TO authenticated, service_role;

DO $check$ BEGIN
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'public.get_user_staking_tier(uuid)'::regprocedure) <> 'f330e4220086014d6af1f247e182e96b'
     OR (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'public.preview_user_emissions(uuid)'::regprocedure) <> '24a1f6c225e3a2a61cfab7c268eb599c' THEN
    RAISE EXCEPTION 'cleanup-1 crypto rollback: a function body differs from production';
  END IF;
  RAISE NOTICE 'cleanup-1 crypto rollback: tables and functions recreated EMPTY';
END $check$;
COMMIT;
