-- docs/cleanup-1 (A): retire the paid-template tables. NOT APPLIED. Review, then run once, AFTER the new front end is
-- live (the old upload form sends documents.price; the new one does not).
-- Supersedes docs/security-1/proposal-user-documents.sql (removed): the table it tightened is dropped here instead.
--
-- What it does:
--   1. public.user_documents (the "purchased templates" table, 0 rows) is dropped with its policies and trigger.
--   2. public.documents keeps working for the document library and the onboarding import, without the price:
--      its read policy no longer looks at purchases or prices, and the price column is dropped.
--      Old rule: own, super admin, (public AND price 0), or bought.  New rule: own, super admin, or public.
--      With no priced rows (checked below), the people who can read each row are exactly the same.
-- What it does NOT do:
--   * public.payments is kept. Its 8 rows (all pending, none paid, Aug 2025 to Jul 2026) are 3 subscription checkouts
--     and 5 old service listings; none is a template purchase (metadata type is empty on all 8). Subscriptions still
--     write to it, so nothing is deleted (see README.md, "Owner decisions").
--   * template_applications, template_events, user_document_templates and template_catalog are kept: they are the free
--     workspace templates.
--   * user_favorites (0 rows, points at documents) is kept: the favourites button still uses it.
-- Every guard stops the whole script, before anything changes, if production differs from what was read on 21 Dec 2026.
\set ON_ERROR_STOP 1
BEGIN;

DO $guard$
BEGIN
  IF to_regclass('public.user_documents') IS NULL THEN RAISE EXCEPTION 'cleanup-1: public.user_documents does not exist (already dropped?); nothing changed'; END IF;
  IF (SELECT md5(string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod), ',' ORDER BY a.attnum)) FROM pg_attribute a
      WHERE a.attrelid = 'public.user_documents'::regclass AND a.attnum > 0 AND NOT a.attisdropped) <> '9690daf68e8321e61fd987565f225781' THEN
    RAISE EXCEPTION 'cleanup-1: user_documents columns differ from 21 Dec 2026; stop and re-read production';
  END IF;
  IF (SELECT md5(string_agg(policyname || cmd || coalesce(qual, '') || coalesce(with_check, '') || roles::text, '|' ORDER BY policyname))
      FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_documents') IS DISTINCT FROM '011b7348926bb2a92d6cdce473357b44' THEN
    RAISE EXCEPTION 'cleanup-1: user_documents policies differ from 21 Dec 2026; stop and re-read production';
  END IF;
  IF EXISTS (SELECT 1 FROM public.user_documents) THEN RAISE EXCEPTION 'cleanup-1: user_documents has rows (it had 0); stop and look'; END IF;

  IF (SELECT md5(string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod), ',' ORDER BY a.attnum)) FROM pg_attribute a
      WHERE a.attrelid = 'public.documents'::regclass AND a.attnum > 0 AND NOT a.attisdropped) <> 'b7a160c94e273af68b7f9c19edceed5c' THEN
    RAISE EXCEPTION 'cleanup-1: documents columns differ from 21 Dec 2026 (price already dropped?); stop and re-read production';
  END IF;
  IF (SELECT md5(string_agg(policyname || cmd || coalesce(qual, '') || coalesce(with_check, '') || roles::text, '|' ORDER BY policyname))
      FROM pg_policies WHERE schemaname = 'public' AND tablename = 'documents') IS DISTINCT FROM '0761649558c723060c54bd6eb2f786b5' THEN
    RAISE EXCEPTION 'cleanup-1: documents policies differ from 21 Dec 2026; stop and re-read production';
  END IF;
  IF EXISTS (SELECT 1 FROM public.documents WHERE coalesce(price, 0) <> 0) THEN
    RAISE EXCEPTION 'cleanup-1: a document has a price; dropping the column would change who can read it. Stop and decide';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.pronamespace NOT IN ('pg_catalog'::regnamespace, 'information_schema'::regnamespace)
             AND p.prosrc ~* 'user_documents') THEN
    RAISE EXCEPTION 'cleanup-1: a database function mentions user_documents; review it first';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE contype = 'f' AND confrelid = 'public.user_documents'::regclass) THEN
    RAISE EXCEPTION 'cleanup-1: a foreign key points at user_documents; review it first';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_depend d JOIN pg_rewrite r ON r.oid = d.objid
             WHERE (d.refobjid = 'public.user_documents'::regclass AND r.ev_class <> 'public.user_documents'::regclass)
                OR (d.refobjid = 'public.documents'::regclass AND r.ev_class <> 'public.documents'::regclass
                    AND d.refobjsubid = (SELECT attnum FROM pg_attribute WHERE attrelid = 'public.documents'::regclass AND attname = 'price'))) THEN
    RAISE EXCEPTION 'cleanup-1: a view uses user_documents or documents.price; review it first';
  END IF;
END $guard$;

-- 1. The read policy stops depending on purchases and prices (it must go before user_documents can be dropped).
DROP POLICY documents_select_owned_purchased_or_public ON public.documents;
CREATE POLICY documents_select_own_or_public ON public.documents FOR SELECT TO authenticated
  USING (((auth.uid() = user_id) OR is_super_admin(auth.uid()) OR (is_public = true)));

-- 2. The purchases table goes (RESTRICT: refuses if anything else still depends on it), then the price column.
DROP TABLE public.user_documents;
ALTER TABLE public.documents DROP COLUMN price;

DO $check$ BEGIN
  IF to_regclass('public.user_documents') IS NOT NULL THEN RAISE EXCEPTION 'cleanup-1: user_documents still there'; END IF;
  IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'public.documents'::regclass AND attname = 'price' AND NOT attisdropped) THEN
    RAISE EXCEPTION 'cleanup-1: documents.price still there';
  END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'documents') <> 5 THEN
    RAISE EXCEPTION 'cleanup-1: documents should still have 5 policies';
  END IF;
  RAISE NOTICE 'cleanup-1 templates: done';
END $check$;
COMMIT;
