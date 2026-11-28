-- Outlook Calendar sync tests (DISPOSABLE local Postgres only): after proposal.sql. One transaction, rolled back.
\set ON_ERROR_STOP 1
BEGIN;
\i docs/phase37/test-helpers.sql
INSERT INTO auth.users (id, email) VALUES ('cb100000-0000-4000-8000-000000000001', 'o1@example.test');
INSERT INTO public.todos (id, user_id, title, status, priority, due_date) VALUES
  ('cb200000-0000-4000-8000-000000000001', 'cb100000-0000-4000-8000-000000000001', 'Pay supplier', 'todo', 'high', '2026-12-01');
\echo '== the check'
SELECT pg_temp.ok((SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.calendar_event_links'::regclass AND conname = 'cel_provider')
  = 'CHECK ((provider = ANY (ARRAY[''google_calendar''::text, ''outlook_calendar''::text])))', 'cel_provider allows google_calendar and outlook_calendar');
\echo '== one link per calendar for the same task'
INSERT INTO public.calendar_event_links (user_id, task_id, provider, external_event_id, content_hash) VALUES
  ('cb100000-0000-4000-8000-000000000001', 'cb200000-0000-4000-8000-000000000001', 'google_calendar', 'g1', 'v1:a'),
  ('cb100000-0000-4000-8000-000000000001', 'cb200000-0000-4000-8000-000000000001', 'outlook_calendar', 'AAMkAG-outlook-id', 'v1:a');
SELECT pg_temp.ok((SELECT count(*) FROM public.calendar_event_links) = 2, 'a task can have a Google link and an Outlook link');
SELECT pg_temp.fails($q$INSERT INTO public.calendar_event_links (user_id, task_id, provider, external_event_id, content_hash) VALUES ('cb100000-0000-4000-8000-000000000001', 'cb200000-0000-4000-8000-000000000001', 'outlook_calendar', 'x', 'y')$q$,
  'duplicate key', 'still one link per person, task and calendar');
SELECT pg_temp.fails($q$INSERT INTO public.calendar_event_links (user_id, task_id, provider, external_event_id, content_hash) VALUES ('cb100000-0000-4000-8000-000000000001', 'cb200000-0000-4000-8000-000000000001', 'icloud_calendar', 'x', 'y')$q$,
  'cel_provider', 'other providers are still refused');
\echo '== nothing else changed'
SELECT pg_temp.ok((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.calendar_event_links'::regclass)
  AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'calendar_event_links')
  AND NOT has_table_privilege('authenticated', 'public.calendar_event_links', 'SELECT'), 'RLS on, no policies, no grants for signed-in users');
DELETE FROM public.todos WHERE id = 'cb200000-0000-4000-8000-000000000001';
SELECT pg_temp.ok((SELECT count(*) FROM public.calendar_event_links) = 0, 'both links cascade with the task');
ROLLBACK;
