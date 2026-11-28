-- Apple (iCloud) Calendar feed tests (DISPOSABLE local Postgres only): after proposal.sql. One transaction, rolled back.
\set ON_ERROR_STOP 1
BEGIN;
\i docs/phase37/test-helpers.sql
INSERT INTO auth.users (id, email) VALUES ('cc100000-0000-4000-8000-000000000001', 'f1@example.test'), ('cc100000-0000-4000-8000-000000000002', 'f2@example.test');
\echo '== shape'
DO $$ BEGIN
  PERFORM pg_temp.ok((SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p')) = 162, '162 tables: one added');
  PERFORM pg_temp.ok((SELECT string_agg(attname || ':' || format_type(atttypid, atttypmod) || ':' || attnotnull, ',' ORDER BY attnum) FROM pg_attribute
    WHERE attrelid = 'public.calendar_feeds'::regclass AND attnum > 0 AND NOT attisdropped)
    = 'user_id:uuid:true,version:integer:true,enabled:boolean:true,created_at:timestamp with time zone:true,rotated_at:timestamp with time zone:false',
    'the columns as specified; no token column');
  PERFORM pg_temp.ok((SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.calendar_feeds'::regclass AND contype = 'f')
    = 'FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE', 'cascades with the person');
  PERFORM pg_temp.ok((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.calendar_feeds'::regclass)
    AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'calendar_feeds'), 'RLS on, no policies');
  PERFORM pg_temp.ok(NOT has_table_privilege('anon', 'public.calendar_feeds', 'SELECT,INSERT,UPDATE,DELETE')
    AND NOT has_table_privilege('authenticated', 'public.calendar_feeds', 'SELECT,INSERT,UPDATE,DELETE')
    AND has_table_privilege('service_role', 'public.calendar_feeds', 'SELECT') AND has_table_privilege('service_role', 'public.calendar_feeds', 'UPDATE'),
    'no grants for anon or authenticated; the service role reads and writes');
  PERFORM pg_temp.ok(EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.calendar_feeds'::regclass AND tgname = 'a0_demo_readonly_guard'), 'the demo guard trigger');
END $$;
\echo '== defaults, rotation, people cannot read or write it'
INSERT INTO public.calendar_feeds (user_id) VALUES ('cc100000-0000-4000-8000-000000000001');
SELECT pg_temp.ok((SELECT version = 1 AND enabled AND rotated_at IS NULL FROM public.calendar_feeds), 'a new link: version 1, on');
UPDATE public.calendar_feeds SET version = version + 1, rotated_at = now();
SELECT pg_temp.ok((SELECT version FROM public.calendar_feeds) = 2, 'regenerate raises the version');
SELECT pg_temp.fails($q$UPDATE public.calendar_feeds SET version = 0$q$, 'cf_version', 'the version stays positive');
SELECT pg_temp.fails($q$INSERT INTO public.calendar_feeds (user_id) VALUES ('cc100000-0000-4000-8000-000000000001')$q$, 'duplicate key', 'one link per person');
SELECT set_config('request.jwt.claims', '{"sub": "cc100000-0000-4000-8000-000000000001", "role": "authenticated", "aal": "aal1"}', false);
SET ROLE authenticated;
SELECT pg_temp.fails($q$SELECT * FROM public.calendar_feeds$q$, 'permission denied', 'a signed-in person cannot read even their own row');
SELECT pg_temp.fails($q$UPDATE public.calendar_feeds SET enabled = true$q$, 'permission denied', 'nor change it');
RESET ROLE;
SET ROLE anon;
SELECT pg_temp.fails($q$SELECT * FROM public.calendar_feeds$q$, 'permission denied', 'anon cannot read it');
RESET ROLE;
\echo '== cascade'
DELETE FROM auth.users WHERE id = 'cc100000-0000-4000-8000-000000000001';
SELECT pg_temp.ok((SELECT count(*) FROM public.calendar_feeds) = 0, 'deleting the person removes their link');
ROLLBACK;
