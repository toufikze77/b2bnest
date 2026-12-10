-- Public AI help rollback (one transaction): removes the two functions and the counters table. The table holds only
-- hashed daily counts (no personal data that anyone needs back), so it is dropped. Switch the feature off first
-- (unset PUBLIC_HELP_AI_ENABLED): without the table the function answers "not available" and the widget falls back.
BEGIN;
DO $$
BEGIN
  IF to_regclass('public.public_help_ai_counters') IS NULL THEN RAISE EXCEPTION 'docs/public-ai-help is not applied'; END IF;
END $$;
DROP FUNCTION public.public_help_ai_take(text, text, integer, integer, integer, integer, integer);
DROP FUNCTION public.public_help_ai_done(text, integer, integer);
DROP TABLE public.public_help_ai_counters;
COMMIT;
