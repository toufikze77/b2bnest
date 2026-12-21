-- docs/security-1, LOCAL TEST ONLY (never run in production). The local base has stub copies of user_documents and
-- news_articles; this rebuilds both exactly as production has them (read on 21 Dec 2026): columns, keys, indexes,
-- triggers, row security, policies and grants. user_documents is empty in production; news_articles gets 3 rows here.
DROP TABLE IF EXISTS public.user_documents CASCADE;
DROP TABLE IF EXISTS public.news_articles CASCADE;

CREATE TABLE public.user_documents (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id),
  document_id uuid NOT NULL REFERENCES public.documents(id),
  purchased_at timestamptz NOT NULL DEFAULT now(),
  download_count integer NOT NULL DEFAULT 0,
  last_downloaded_at timestamptz,
  CONSTRAINT user_documents_user_id_document_id_key UNIQUE (user_id, document_id)
);
ALTER TABLE public.user_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can insert their own purchases" ON public.user_documents FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own purchases" ON public.user_documents FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can view their own purchases" ON public.user_documents FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY require_aal2_if_enrolled ON public.user_documents AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.mfa_ok())) WITH CHECK ((SELECT public.mfa_ok()));
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR DELETE OR UPDATE ON public.user_documents FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
REVOKE ALL ON public.user_documents FROM anon, authenticated;
GRANT SELECT ON public.user_documents TO anon;
GRANT ALL ON public.user_documents TO authenticated, service_role;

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
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR DELETE OR UPDATE ON public.news_articles FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
CREATE TRIGGER update_news_articles_updated_at BEFORE UPDATE ON public.news_articles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
ALTER TABLE public.news_articles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "News articles are viewable by everyone" ON public.news_articles FOR SELECT USING (true);
CREATE POLICY "Only admins can manage news articles" ON public.news_articles FOR ALL USING (EXISTS (SELECT 1 FROM public.user_roles
  WHERE user_roles.user_id = auth.uid() AND user_roles.role = ANY (ARRAY['admin'::public.app_role, 'owner'::public.app_role])));
REVOKE ALL ON public.news_articles FROM anon, authenticated;
GRANT SELECT ON public.news_articles TO anon;
GRANT ALL ON public.news_articles TO authenticated, service_role;
INSERT INTO public.news_articles (title, link, category) VALUES
  ('Crypto one', 'https://example.test/1', 'crypto'), ('Crypto two', 'https://example.test/2', 'crypto'), ('Markets', 'https://example.test/3', 'business');
