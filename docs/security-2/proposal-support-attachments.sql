-- docs/security-2: support attachment files — reading one needs BOTH the matching support_attachments row AND the
-- reader being able to see that ticket. NOT APPLIED. Review, approve, then run once in the SQL editor.
--
-- Before: "Support files: read if attachment visible" allowed a read when a support_attachments row the reader can see
-- has that storage_path. It never looked at the ticket the path names.
-- After: the ticket id is the path's second segment and the company id the first, checked exactly as the INSERT
-- policy "Support files: upload into a visible ticket folder" does (support_can_view_ticket, and the ticket belongs
-- to that company), AND the attachment row must have this path and this ticket. The INSERT policy is not changed.
-- A path whose second segment is not a uuid is simply not readable (no cast error).
BEGIN;

DO $guard$
BEGIN
  IF to_regprocedure('public.support_can_view_ticket(uuid)') IS NULL THEN RAISE EXCEPTION 'security-2: support_can_view_ticket(uuid) is missing'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'
                 AND policyname = 'Support files: read if attachment visible' AND cmd = 'SELECT' AND roles = '{authenticated}'
                 AND qual NOT LIKE '%support_can_view_ticket%') THEN
    RAISE EXCEPTION 'security-2: the read policy is not as on 21 Dec 2026 (already applied?); stop and re-read production';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'
             AND policyname = 'Support files: read if ticket and attachment visible') THEN
    RAISE EXCEPTION 'security-2: the new policy already exists';
  END IF;
END $guard$;

DROP POLICY "Support files: read if attachment visible" ON storage.objects;

CREATE POLICY "Support files: read if ticket and attachment visible" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'support-attachments'
    AND CASE WHEN split_part(name, '/', 2) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
             THEN public.support_can_view_ticket(split_part(name, '/', 2)::uuid)
             ELSE false END
    AND EXISTS (SELECT 1 FROM public.support_tickets t
                WHERE t.id::text = split_part(objects.name, '/', 2) AND t.organization_id::text = split_part(objects.name, '/', 1))
    AND EXISTS (SELECT 1 FROM public.support_attachments a
                WHERE a.storage_path = objects.name AND a.ticket_id::text = split_part(objects.name, '/', 2))
  );

DO $check$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Support files: read if attachment visible')
    THEN RAISE EXCEPTION 'security-2: the old policy is still there'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'
                 AND policyname = 'Support files: upload into a visible ticket folder') THEN RAISE EXCEPTION 'security-2: the INSERT policy is gone'; END IF;
  RAISE NOTICE 'security-2 support attachments: read policy replaced';
END $check$;

COMMIT;
