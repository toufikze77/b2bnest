-- Leads and AI spend fixture (DISPOSABLE local Postgres only). The base copy has placeholder ai_credit_ledger,
-- ai_model_prices and admin_audit_logs tables; this gives them the production columns the proposal reads (read
-- 10 Dec 2026), and adds production's record_ai_usage (exact body) so the tests can show that a call with no user (the
-- public AI help) is priced and counted. Nothing here is part of the proposal.
\set ON_ERROR_STOP 1
BEGIN;
DROP TABLE public.ai_credit_ledger;
CREATE TABLE public.ai_credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  event text NOT NULL CHECK (event = ANY (ARRAY['reserve', 'refund', 'usage', 'reset', 'grant', 'topup', 'adjust'])),
  feature text CHECK (feature ~ '^[a-z][a-z0-9_]{0,39}$'),
  doc_type text CHECK (doc_type ~ '^[a-z][a-z0-9_]{0,59}$'),
  credits integer NOT NULL,
  balance_after integer,
  request_id uuid,
  model text CHECK (length(model) BETWEEN 1 AND 100),
  prompt_tokens integer CHECK (prompt_tokens BETWEEN 0 AND 2000000),
  completion_tokens integer CHECK (completion_tokens BETWEEN 0 AND 2000000),
  cost_usd_micros bigint CHECK (cost_usd_micros >= 0),
  plan_key text CHECK (length(plan_key) <= 60),
  topup_credits integer,
  topup_lots jsonb
);
ALTER TABLE public.ai_credit_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_credit_ledger FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ai_credit_ledger TO service_role;
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR UPDATE OR DELETE ON public.ai_credit_ledger FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();

DROP TABLE public.ai_model_prices;
CREATE TABLE public.ai_model_prices (model text PRIMARY KEY, input_usd_per_million numeric NOT NULL, output_usd_per_million numeric NOT NULL);
ALTER TABLE public.ai_model_prices ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR UPDATE OR DELETE ON public.ai_model_prices FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();
INSERT INTO public.ai_model_prices VALUES ('gpt-4o-mini', 0.15, 0.60); -- production's row

ALTER TABLE public.admin_audit_logs ADD COLUMN IF NOT EXISTS admin_id uuid, ADD COLUMN IF NOT EXISTS admin_email text, ADD COLUMN IF NOT EXISTS action text,
  ADD COLUMN IF NOT EXISTS target_type text, ADD COLUMN IF NOT EXISTS target_id text, ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'success', ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.record_ai_usage(p_user_id uuid, p_request_id uuid, p_feature text, p_doc_type text, p_model text, p_prompt_tokens integer, p_completion_tokens integer)
 RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
  v_in numeric;
  v_out numeric;
  v_cost bigint;
  v_plan text;
BEGIN
  IF COALESCE(auth.role(), current_user) NOT IN ('service_role', 'postgres', 'supabase_admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_feature IS NULL OR p_feature !~ '^[a-z][a-z0-9_]{0,39}$' THEN RAISE EXCEPTION 'Invalid feature'; END IF;
  IF p_doc_type IS NOT NULL AND p_doc_type !~ '^[a-z][a-z0-9_]{0,59}$' THEN RAISE EXCEPTION 'Invalid doc_type'; END IF;
  IF p_model IS NULL OR length(p_model) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid model'; END IF;
  IF p_prompt_tokens IS NULL OR p_prompt_tokens NOT BETWEEN 0 AND 2000000
     OR p_completion_tokens IS NULL OR p_completion_tokens NOT BETWEEN 0 AND 2000000 THEN
    RAISE EXCEPTION 'Invalid token count';
  END IF;

  SELECT m.input_usd_per_million, m.output_usd_per_million INTO v_in, v_out
    FROM public.ai_model_prices m WHERE m.model = p_model;
  IF FOUND THEN
    v_cost := round(p_prompt_tokens * v_in + p_completion_tokens * v_out)::bigint;
  END IF;

  SELECT s.plan_key INTO v_plan FROM public.subscribers s WHERE s.user_id = p_user_id;

  INSERT INTO public.ai_credit_ledger (user_id, event, feature, doc_type, credits, request_id, model,
                                       prompt_tokens, completion_tokens, cost_usd_micros, plan_key)
  VALUES (p_user_id, 'usage', p_feature, p_doc_type, 0, p_request_id, p_model,
          p_prompt_tokens, p_completion_tokens, v_cost, v_plan);

  RETURN json_build_object('success', true, 'cost_usd_micros', v_cost);
END;
$function$;
REVOKE ALL ON FUNCTION public.record_ai_usage(uuid, uuid, text, text, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_ai_usage(uuid, uuid, text, text, text, integer, integer) TO service_role;
COMMIT;
