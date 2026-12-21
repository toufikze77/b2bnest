-- docs/security-2: undo proposal-support-attachments.sql. Puts back the read policy exactly as production had it on
-- 21 Dec 2026 (docs/support-ticketing-2026-10-15/proposal.sql).
BEGIN;
DROP POLICY IF EXISTS "Support files: read if ticket and attachment visible" ON storage.objects;
CREATE POLICY "Support files: read if attachment visible" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'support-attachments' AND EXISTS (SELECT 1 FROM public.support_attachments a WHERE a.storage_path = objects.name));
COMMIT;
