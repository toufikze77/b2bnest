-- Public AI help (homepage Help assistant, signed-out visitors). NOT APPLIED: the owner applies it after review, in one
-- transaction; rollback.sql undoes it. Local test: PG_RUN_USER=postgres bash docs/public-ai-help/run-test.sh
--
-- What it stores: per UTC day, a count of AI questions for
--   * each visitor:  key_hash = HMAC-SHA256(PUBLIC_HELP_AI_HASH_SECRET, "visitor:" || the browser's random id), hex;
--   * each IP:       key_hash = HMAC-SHA256(PUBLIC_HELP_AI_HASH_SECRET, "ip:" || the address), hex;
--   * everything:    key_hash = 'all' (with the day's prompt and answer token totals, for cost checks).
-- Never a raw IP, a raw visitor id, a question or an answer. The secret lives only in the Edge Function, so the hashes
-- can't be reversed from the database alone. Rows older than yesterday (UTC) are deleted on every write.
--
-- Access: RLS on with no policies, and no grants to anon or authenticated: only the service role (the Edge Function
-- public-help-ai) reads or writes, and only through the two functions below.
-- Demo read-only: the table carries the a0_demo_readonly_guard trigger like every other table (docs/demo-readonly).
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.public_help_ai_counters') IS NOT NULL THEN RAISE EXCEPTION 'public_help_ai_counters already exists'; END IF;
  IF to_regprocedure('public.demo_readonly_guard()') IS NULL THEN RAISE EXCEPTION 'docs/demo-readonly is not applied'; END IF;
END $$;

CREATE TABLE public.public_help_ai_counters (
  day date NOT NULL,
  kind text NOT NULL,
  key_hash text NOT NULL,
  count integer NOT NULL DEFAULT 0,
  last_at timestamptz,
  in_flight_until timestamptz,
  model_input_units bigint NOT NULL DEFAULT 0,  -- model prompt tokens (the column name avoids "token": it is a count, not a secret)
  model_output_units bigint NOT NULL DEFAULT 0, -- model answer tokens
  CONSTRAINT phac_pkey PRIMARY KEY (day, kind, key_hash),
  CONSTRAINT phac_kind CHECK (kind IN ('visitor', 'ip', 'total')),
  CONSTRAINT phac_key CHECK ((kind = 'total' AND key_hash = 'all') OR (kind <> 'total' AND key_hash ~ '^[0-9a-f]{64}$')),
  CONSTRAINT phac_counts CHECK (count >= 0 AND model_input_units >= 0 AND model_output_units >= 0)
);
COMMENT ON TABLE public.public_help_ai_counters IS
  'Public AI help (docs/public-ai-help): daily question counts per hashed visitor, hashed IP and in total. No raw IPs, ids or questions. Rows older than yesterday (UTC) are deleted on write.';
ALTER TABLE public.public_help_ai_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.public_help_ai_counters FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.public_help_ai_counters TO service_role;
CREATE TRIGGER a0_demo_readonly_guard BEFORE INSERT OR UPDATE OR DELETE ON public.public_help_ai_counters
  FOR EACH ROW EXECUTE FUNCTION public.demo_readonly_guard();

-- Takes one AI question for a visitor, or says why not. All limits are checked and counted in one transaction, with
-- the rows locked in a fixed order, so concurrent requests can't go past a limit.
--   ok:true                 counted; the visitor is "in flight" until public_help_ai_done (or p_in_flight_seconds).
--   reason 'busy'           this visitor already has a question being answered.
--   reason 'too_soon'       less than p_min_gap_seconds since this visitor's last question.
--   reason 'visitor_limit' / 'ip_limit' / 'daily_limit'.
CREATE FUNCTION public.public_help_ai_take(p_visitor text, p_ip text, p_visitor_max integer, p_ip_max integer, p_total_max integer,
                                           p_min_gap_seconds integer, p_in_flight_seconds integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_day date := (now() AT TIME ZONE 'UTC')::date;
  v public.public_help_ai_counters; i public.public_help_ai_counters; t public.public_help_ai_counters;
BEGIN
  IF p_visitor !~ '^[0-9a-f]{64}$' OR p_ip !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'PHA_BAD_KEY' USING ERRCODE = '22023'; END IF;
  IF p_visitor_max NOT BETWEEN 1 AND 1000 OR p_ip_max NOT BETWEEN 1 AND 10000 OR p_total_max NOT BETWEEN 1 AND 100000
     OR p_min_gap_seconds NOT BETWEEN 0 AND 3600 OR p_in_flight_seconds NOT BETWEEN 1 AND 300 THEN
    RAISE EXCEPTION 'PHA_BAD_LIMIT' USING ERRCODE = '22023';
  END IF;

  -- Housekeeping: keep today and yesterday only (UTC).
  DELETE FROM public.public_help_ai_counters c WHERE c.day < v_day - 1;

  INSERT INTO public.public_help_ai_counters (day, kind, key_hash) VALUES
    (v_day, 'total', 'all'), (v_day, 'ip', p_ip), (v_day, 'visitor', p_visitor)
  ON CONFLICT (day, kind, key_hash) DO NOTHING;
  -- Fixed lock order: total, ip, visitor.
  SELECT * INTO t FROM public.public_help_ai_counters c WHERE c.day = v_day AND c.kind = 'total' AND c.key_hash = 'all' FOR UPDATE;
  SELECT * INTO i FROM public.public_help_ai_counters c WHERE c.day = v_day AND c.kind = 'ip' AND c.key_hash = p_ip FOR UPDATE;
  SELECT * INTO v FROM public.public_help_ai_counters c WHERE c.day = v_day AND c.kind = 'visitor' AND c.key_hash = p_visitor FOR UPDATE;

  IF v.in_flight_until IS NOT NULL AND v.in_flight_until > now() THEN RETURN jsonb_build_object('ok', false, 'reason', 'busy'); END IF;
  IF v.last_at IS NOT NULL AND now() - v.last_at < make_interval(secs => p_min_gap_seconds) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'too_soon');
  END IF;
  IF v.count >= p_visitor_max THEN RETURN jsonb_build_object('ok', false, 'reason', 'visitor_limit'); END IF;
  IF i.count >= p_ip_max THEN RETURN jsonb_build_object('ok', false, 'reason', 'ip_limit'); END IF;
  IF t.count >= p_total_max THEN RETURN jsonb_build_object('ok', false, 'reason', 'daily_limit'); END IF;

  UPDATE public.public_help_ai_counters c SET count = c.count + 1, last_at = now()
   WHERE c.day = v_day AND ((c.kind = 'total' AND c.key_hash = 'all') OR (c.kind = 'ip' AND c.key_hash = p_ip));
  UPDATE public.public_help_ai_counters c SET count = c.count + 1, last_at = now(), in_flight_until = now() + make_interval(secs => p_in_flight_seconds)
   WHERE c.day = v_day AND c.kind = 'visitor' AND c.key_hash = p_visitor;
  RETURN jsonb_build_object('ok', true, 'visitor_left', p_visitor_max - v.count - 1);
END;
$function$;

-- Ends a visitor's question (answered or not) and adds the tokens the model reported to the day's total.
CREATE FUNCTION public.public_help_ai_done(p_visitor text, p_prompt_tokens integer, p_completion_tokens integer)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_day date := (now() AT TIME ZONE 'UTC')::date;
BEGIN
  IF p_visitor !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'PHA_BAD_KEY' USING ERRCODE = '22023'; END IF;
  UPDATE public.public_help_ai_counters c SET in_flight_until = NULL
   WHERE c.day IN (v_day, v_day - 1) AND c.kind = 'visitor' AND c.key_hash = p_visitor;
  UPDATE public.public_help_ai_counters c
     SET model_input_units = c.model_input_units + GREATEST(COALESCE(p_prompt_tokens, 0), 0),
         model_output_units = c.model_output_units + GREATEST(COALESCE(p_completion_tokens, 0), 0)
   WHERE c.day = v_day AND c.kind = 'total' AND c.key_hash = 'all';
END;
$function$;

REVOKE ALL ON FUNCTION public.public_help_ai_take(text, text, integer, integer, integer, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.public_help_ai_done(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_help_ai_take(text, text, integer, integer, integer, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.public_help_ai_done(text, integer, integer) TO service_role;

COMMIT;
