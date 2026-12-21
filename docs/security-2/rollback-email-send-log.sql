-- docs/security-2: undo proposal-email-send-log.sql. The functions keep working afterwards: they fall back to the
-- smaller per-instance limit in memory (and log it). The counts in the table are lost.
BEGIN;
DROP TABLE IF EXISTS public.email_send_log;
COMMIT;
