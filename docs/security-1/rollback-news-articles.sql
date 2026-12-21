-- docs/security-1 (2d) rollback: recreates public.news_articles EMPTY, exactly as production had it on 21 Dec 2026
-- (columns, keys, indexes, triggers, row security, policies, grants). The dropped rows are not restored.
\set ON_ERROR_STOP 1
BEGIN;
DO $guard$ BEGIN
  IF to_regclass('public.news_articles') IS NOT NULL THEN RAISE EXCEPTION 'security-1 rollback: public.news_articles already exists'; END IF;
END $guard$;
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
COMMIT;
