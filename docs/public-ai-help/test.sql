-- Public AI help tests (DISPOSABLE local Postgres only; run by docs/public-ai-help/run-test.sh). One transaction,
-- rolled back. Keys are made-up hex strings, never real hashes of anything.
\set ON_ERROR_STOP 1
BEGIN;
\i docs/phase37/test-helpers.sql
CREATE FUNCTION pg_temp.k(n int) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT lpad(to_hex(n), 64, '0') $$;
-- Limits used here: visitor 5, ip 20, total 500, no gap, 30 s in flight (the function's own defaults).
CREATE FUNCTION pg_temp.take(v int, ip int, gap int DEFAULT 0, tot int DEFAULT 500) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.public_help_ai_take(pg_temp.k(v), pg_temp.k(ip), 5, 20, tot, gap, 30) $$;
CREATE FUNCTION pg_temp.done(v int) RETURNS void LANGUAGE sql AS $$ SELECT public.public_help_ai_done(pg_temp.k(v), 100, 50) $$;
GRANT EXECUTE ON FUNCTION pg_temp.take(int, int, int, int), pg_temp.done(int), pg_temp.k(int) TO service_role, anon, authenticated;

DO $$
DECLARE r jsonb; n int;
BEGIN
  -- Only the service role can call it or see the table.
  SET LOCAL ROLE anon;
  PERFORM pg_temp.fails($q$SELECT public.public_help_ai_take(lpad('1', 64, '0'), lpad('2', 64, '0'), 5, 20, 500, 0, 30)$q$, 'permission denied', 'anon can not take');
  PERFORM pg_temp.fails($q$SELECT count(*) FROM public.public_help_ai_counters$q$, 'permission denied', 'anon can not read the counters');
  RESET ROLE;
  SET LOCAL ROLE authenticated;
  PERFORM pg_temp.fails($q$SELECT public.public_help_ai_done(lpad('1', 64, '0'), 1, 1)$q$, 'permission denied', 'a signed-in person can not call done');
  PERFORM pg_temp.fails($q$SELECT count(*) FROM public.public_help_ai_counters$q$, 'permission denied', 'a signed-in person can not read the counters');
  RESET ROLE;
  SET LOCAL ROLE service_role;

  -- Bad keys and limits are refused.
  PERFORM pg_temp.fails($q$SELECT public.public_help_ai_take('1.2.3.4', lpad('2', 64, '0'), 5, 20, 500, 0, 30)$q$, 'PHA_BAD_KEY', 'a raw IP is refused as a key');
  PERFORM pg_temp.fails($q$SELECT public.public_help_ai_take(lpad('1', 64, '0'), lpad('2', 64, '0'), 0, 20, 500, 0, 30)$q$, 'PHA_BAD_LIMIT', 'a zero limit is refused');

  -- One in flight per visitor; done frees it.
  r := pg_temp.take(1, 100); PERFORM pg_temp.ok((r->>'ok')::boolean AND (r->>'visitor_left')::int = 4, 'first question counted, 4 left');
  r := pg_temp.take(1, 100); PERFORM pg_temp.ok(r->>'reason' = 'busy', 'a second question while the first is answered: busy');
  PERFORM pg_temp.done(1);
  -- Visitor limit 5.
  FOR n IN 2..5 LOOP r := pg_temp.take(1, 100); PERFORM pg_temp.done(1); END LOOP;
  PERFORM pg_temp.ok((r->>'ok')::boolean, 'fifth question allowed');
  r := pg_temp.take(1, 100); PERFORM pg_temp.ok(r->>'reason' = 'visitor_limit', 'sixth: visitor_limit');
  -- IP limit 20: visitors 2..5 on the same IP add 15 more (5 + 15 = 20), then a new visitor on that IP is refused.
  FOR n IN 2..4 LOOP FOR i IN 1..5 LOOP r := pg_temp.take(n, 100); PERFORM pg_temp.done(n); END LOOP; END LOOP;
  PERFORM pg_temp.ok((r->>'ok')::boolean, '20th question from one IP allowed');
  r := pg_temp.take(9, 100); PERFORM pg_temp.ok(r->>'reason' = 'ip_limit', '21st from that IP: ip_limit, even for a new visitor');
  r := pg_temp.take(9, 101); PERFORM pg_temp.ok((r->>'ok')::boolean, 'the same visitor on another IP is fine'); PERFORM pg_temp.done(9);
  -- Daily total (a small cap for the test): 21 counted so far.
  r := pg_temp.take(10, 102, 0, 21); PERFORM pg_temp.ok(r->>'reason' = 'daily_limit', 'daily total reached: daily_limit');
  r := pg_temp.take(10, 102, 0, 22); PERFORM pg_temp.ok((r->>'ok')::boolean, 'under the total: allowed'); PERFORM pg_temp.done(10);
  -- Minimum gap.
  r := pg_temp.take(10, 102, 60); PERFORM pg_temp.ok(r->>'reason' = 'too_soon', 'a question within the gap: too_soon');

  -- Counts and tokens.
  PERFORM pg_temp.ok((SELECT count FROM public.public_help_ai_counters WHERE kind = 'total') = 22, 'the total counts every question taken');
  PERFORM pg_temp.ok((SELECT model_input_units = 2200 AND model_output_units = 1100 FROM public.public_help_ai_counters WHERE kind = 'total'), 'tokens added to the total');
  PERFORM pg_temp.ok(NOT EXISTS (SELECT 1 FROM public.public_help_ai_counters WHERE kind <> 'total' AND key_hash !~ '^[0-9a-f]{64}$'), 'only hashes are stored');

  -- Old rows go on the next write; yesterday stays.
  INSERT INTO public.public_help_ai_counters (day, kind, key_hash, count) VALUES
    ((now() AT TIME ZONE 'UTC')::date - 2, 'visitor', pg_temp.k(77), 3), ((now() AT TIME ZONE 'UTC')::date - 1, 'visitor', pg_temp.k(78), 3);
  r := pg_temp.take(11, 103); PERFORM pg_temp.done(11);
  PERFORM pg_temp.ok(NOT EXISTS (SELECT 1 FROM public.public_help_ai_counters WHERE key_hash = pg_temp.k(77)), 'rows from two days ago are deleted on write');
  PERFORM pg_temp.ok(EXISTS (SELECT 1 FROM public.public_help_ai_counters WHERE key_hash = pg_temp.k(78)), 'yesterday is kept');
  -- The table refuses a raw value even from the service role.
  PERFORM pg_temp.fails($q$INSERT INTO public.public_help_ai_counters (day, kind, key_hash) VALUES (current_date, 'ip', '203.0.113.9')$q$, 'phac_key', 'a raw IP can not be stored');
  RESET ROLE;
END $$;
ROLLBACK;
