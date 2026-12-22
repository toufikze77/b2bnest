-- docs/cleanup-1, LOCAL TEST ONLY (never run in production). The local base has stub copies of the tables these
-- proposals change; this rebuilds them exactly as production has them (read on 21 Dec 2026) and adds rows that match
-- production's counts: 4 tiers, 4 stakes of 21 Apr 2026, 1 pool, 7,388 news articles, 0 purchases.
\set ON_ERROR_STOP 1
DROP TABLE IF EXISTS public.user_documents, public.user_favorites, public.documents, public.staking_rewards,
  public.staking_transactions, public.user_stakes, public.staking_wallet_links, public.staking_reward_pools,
  public.staking_tiers, public.news_articles CASCADE;
DROP FUNCTION IF EXISTS public.get_user_staking_tier(uuid);
DROP FUNCTION IF EXISTS public.preview_user_emissions(uuid);

CREATE TABLE public.documents (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL,
  description text,
  category text NOT NULL,
  subcategory text,
  tags text[],
  price numeric(10,2) DEFAULT 0,
  file_url text,
  file_name text,
  file_size integer,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  preview_url text,
  thumbnail_url text,
  is_public boolean NOT NULL DEFAULT false,
  CONSTRAINT documents_pkey PRIMARY KEY (id),
  CONSTRAINT documents_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR DELETE OR UPDATE ON public.documents FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY documents_delete_own_or_super_admin ON public.documents FOR DELETE TO authenticated USING (((auth.uid() = user_id) OR is_super_admin(auth.uid())));
CREATE POLICY documents_insert_own_or_super_admin ON public.documents FOR INSERT TO authenticated WITH CHECK (((auth.uid() = user_id) OR is_super_admin(auth.uid())));
CREATE POLICY documents_select_owned_purchased_or_public ON public.documents FOR SELECT TO authenticated USING (true); -- replaced below, after user_documents exists
CREATE POLICY documents_update_own_or_super_admin ON public.documents FOR UPDATE TO authenticated USING (((auth.uid() = user_id) OR is_super_admin(auth.uid()))) WITH CHECK (((auth.uid() = user_id) OR is_super_admin(auth.uid())));
CREATE POLICY require_aal2_if_enrolled ON public.documents AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mfa_ok() AS mfa_ok)) WITH CHECK ((SELECT mfa_ok() AS mfa_ok));
REVOKE ALL ON public.documents FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.documents TO anon;
GRANT ALL ON public.documents TO authenticated, service_role;

CREATE TABLE public.user_favorites (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  document_id uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT user_favorites_pkey PRIMARY KEY (id),
  CONSTRAINT user_favorites_user_id_document_id_key UNIQUE (user_id, document_id),
  CONSTRAINT user_favorites_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id),
  CONSTRAINT user_favorites_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);
ALTER TABLE public.user_favorites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own favorites" ON public.user_favorites FOR ALL USING ((auth.uid() = user_id));
CREATE POLICY "Users can view their own favorites" ON public.user_favorites FOR SELECT USING ((auth.uid() = user_id));
CREATE POLICY require_aal2_if_enrolled ON public.user_favorites AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mfa_ok() AS mfa_ok)) WITH CHECK ((SELECT mfa_ok() AS mfa_ok));

CREATE TABLE public.user_documents (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  document_id uuid NOT NULL,
  purchased_at timestamp with time zone NOT NULL DEFAULT now(),
  download_count integer NOT NULL DEFAULT 0,
  last_downloaded_at timestamp with time zone,
  CONSTRAINT user_documents_pkey PRIMARY KEY (id),
  CONSTRAINT user_documents_user_id_document_id_key UNIQUE (user_id, document_id),
  CONSTRAINT user_documents_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id),
  CONSTRAINT user_documents_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR DELETE OR UPDATE ON public.user_documents FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
ALTER TABLE public.user_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can insert their own purchases" ON public.user_documents FOR INSERT WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users can update their own purchases" ON public.user_documents FOR UPDATE USING ((auth.uid() = user_id));
CREATE POLICY "Users can view their own purchases" ON public.user_documents FOR SELECT USING ((auth.uid() = user_id));
CREATE POLICY require_aal2_if_enrolled ON public.user_documents AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mfa_ok() AS mfa_ok)) WITH CHECK ((SELECT mfa_ok() AS mfa_ok));
REVOKE ALL ON public.user_documents FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.user_documents TO anon;
GRANT ALL ON public.user_documents TO authenticated, service_role;

DROP POLICY documents_select_owned_purchased_or_public ON public.documents;
CREATE POLICY documents_select_owned_purchased_or_public ON public.documents FOR SELECT TO authenticated
  USING (((auth.uid() = user_id) OR is_super_admin(auth.uid()) OR ((is_public = true) AND (COALESCE(price, (0)::numeric) = (0)::numeric))
    OR (EXISTS ( SELECT 1
   FROM user_documents ud
  WHERE ((ud.document_id = documents.id) AND (ud.user_id = auth.uid()))))));

-- The crypto tables and functions: the rollback file recreates them exactly as production had them.
\i docs/cleanup-1/rollback-crypto.sql

-- Rows matching production's counts. Two people: A owns things, B is another signed-in person.
INSERT INTO auth.users (id, email) VALUES
  ('c1000000-0000-4000-8000-00000000000a', 'a@example.test'), ('c1000000-0000-4000-8000-00000000000b', 'b@example.test')
  ON CONFLICT (id) DO NOTHING;
INSERT INTO public.documents (id, user_id, title, category, is_public) VALUES
  ('d1000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-00000000000a', 'A private', 'Legal', false),
  ('d1000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-00000000000a', 'A public', 'Legal', true);
INSERT INTO public.staking_tiers (name, min_stake_amount, sort_order) VALUES ('Bronze', 100, 1), ('Silver', 1000, 2), ('Gold', 5000, 3), ('Platinum', 20000, 4);
INSERT INTO public.staking_reward_pools (name, total_budget, end_date, emission_per_second) VALUES ('Test pool', 1000, now() + interval '30 days', 0.001);
INSERT INTO public.user_stakes (user_id, amount, unlocks_at, created_at)
  SELECT 'c1000000-0000-4000-8000-00000000000a', 100 * g, '2026-05-21', '2026-04-21 20:07:00+00' FROM generate_series(1, 4) g;
INSERT INTO public.news_articles (title, link, category)
  SELECT 'Article ' || g, 'https://example.test/' || g, CASE WHEN g % 3 = 0 THEN 'business' ELSE 'crypto' END FROM generate_series(1, 7388) g;
