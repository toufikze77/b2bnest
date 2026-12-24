-- docs/admin-tickets tests (DISPOSABLE local Postgres only): after fixture.sql (with its seed rows) and proposal.sql.
-- One transaction, rolled back. Run by run-test.sh.
\set ON_ERROR_STOP 1
BEGIN;
\i docs/phase37/test-helpers.sql
CREATE FUNCTION pg_temp.as_user(u text, aal text) RETURNS void LANGUAGE sql AS $f$
  SELECT set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated', 'aal', aal)::text, false) $f$;
GRANT EXECUTE ON FUNCTION pg_temp.as_user(text, text) TO PUBLIC;
CREATE FUNCTION pg_temp.ov(st text, src text, q text, who text, pri text, lim int DEFAULT 25, off int DEFAULT 0) RETURNS jsonb LANGUAGE sql AS $f$
  SELECT public.admin_support_overview(st, lim, off, src, q, who, pri) $f$;
GRANT EXECUTE ON FUNCTION pg_temp.ov(text, text, text, text, text, int, int) TO PUBLIC;
-- Ids: super a71..01, admin (not super) a71..02, the requester a71..03, a second super admin a71..04.

\echo '== shape and privileges'
DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['public.admin_support_overview(text,integer,integer,text,text,text,text)', 'public.admin_support_ticket(uuid)',
    'public.admin_support_ticket_update(uuid,text,text,uuid,boolean)', 'public.admin_support_ticket_note(uuid,text)', 'public.admin_support_staff()'] LOOP
    PERFORM pg_temp.ok(NOT has_function_privilege('anon', f, 'EXECUTE'), 'anon cannot call ' || f);
    PERFORM pg_temp.ok(has_function_privilege('authenticated', f, 'EXECUTE'), 'signed-in people can call ' || f || ' (checked inside)');
    PERFORM pg_temp.ok((SELECT prosecdef AND proconfig @> ARRAY['search_path=""'] FROM pg_proc WHERE oid = f::regprocedure), f || ': SECURITY DEFINER, empty search_path');
  END LOOP;
  FOREACH f IN ARRAY ARRAY['public.platform_ticket_before_insert()', 'public.platform_ticket_before_update()', 'public.platform_ticket_event_after_insert()'] LOOP
    PERFORM pg_temp.ok(NOT has_function_privilege('anon', f, 'EXECUTE') AND NOT has_function_privilege('authenticated', f, 'EXECUTE'), 'nobody in the browser can call ' || f);
    PERFORM pg_temp.ok((SELECT proconfig @> ARRAY['search_path=""'] FROM pg_proc WHERE oid = f::regprocedure), f || ': empty search_path');
  END LOOP;
  PERFORM pg_temp.ok(NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.platform_ticket_before_update()'::regprocedure), 'the update guard runs as the caller, so it sees who is updating');
  PERFORM pg_temp.ok((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.platform_ticket_events'::regclass)
    AND NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = 'public.platform_ticket_events'::regclass), 'timeline: RLS on and no policies');
  PERFORM pg_temp.ok(NOT has_table_privilege('anon', 'public.platform_ticket_events', 'SELECT,INSERT,UPDATE,DELETE')
    AND NOT has_table_privilege('authenticated', 'public.platform_ticket_events', 'SELECT,INSERT,UPDATE,DELETE'), 'timeline: no grants to anon or signed-in people');
  PERFORM pg_temp.ok(NOT has_sequence_privilege('authenticated', 'public.platform_ticket_seq', 'USAGE,SELECT,UPDATE')
    AND NOT has_sequence_privilege('anon', 'public.platform_ticket_seq', 'USAGE,SELECT,UPDATE')
    AND NOT has_sequence_privilege('service_role', 'public.platform_ticket_seq', 'USAGE,UPDATE'), 'nobody but the trigger can draw or reset numbers');
  PERFORM pg_temp.ok(md5((SELECT prosrc FROM pg_proc WHERE oid = 'public.admin_support_overview(text,integer,integer,text)'::regprocedure)) = 'e7d77a9f94768d169270ce6bb08d7a48'
    AND md5((SELECT prosrc FROM pg_proc WHERE oid = 'public.admin_support_overview(text,integer,integer)'::regprocedure)) = '7ae48122f9b1a3e0f92959d417ddb1c3', 'the 3- and 4-argument functions are unchanged');
END $$;

\echo '== backfill: oldest first, sequence continues, updated_at untouched'
DO $$ BEGIN
  PERFORM pg_temp.ok((SELECT string_agg(ticket_number, ',' ORDER BY created_at, id) FROM public.feedback_requests) = 'BN-000001,BN-000002,BN-000003,BN-000004', 'numbered BN-000001 to BN-000004 in created_at order');
  PERFORM pg_temp.ok((SELECT ticket_number FROM public.feedback_requests WHERE id = 'a7200000-0000-4000-8000-000000000003') = 'BN-000003'
    AND (SELECT ticket_number FROM public.feedback_requests WHERE id = 'a7200000-0000-4000-8000-000000000004') = 'BN-000004', 'a created_at tie is broken by id');
  PERFORM pg_temp.ok((SELECT updated_at FROM public.feedback_requests WHERE id = 'a7200000-0000-4000-8000-000000000002') = '2025-07-24 10:00:00+00', 'numbering did not touch updated_at');
  PERFORM pg_temp.ok((SELECT bool_and(assignee_id IS NULL AND first_response_at IS NULL AND resolved_at IS NULL AND closed_at IS NULL) FROM public.feedback_requests), 'old rows start with no owner and no times');
  PERFORM pg_temp.ok((SELECT last_value FROM public.platform_ticket_seq) = 4, 'the sequence carries on from 4');
END $$;

\echo '== numbering on insert, no reuse, never changed'
DO $$ DECLARE a text; b text; BEGIN
  INSERT INTO public.feedback_requests (user_id, type, title, description, category, ticket_number)
    VALUES ('a7100000-0000-4000-8000-000000000003', 'feedback', 'x', 'x', 'General', 'BN-000001') RETURNING ticket_number INTO a;
  PERFORM pg_temp.ok(a = 'BN-000005', 'a new row gets the next number, whatever was sent');
  DELETE FROM public.feedback_requests WHERE ticket_number = a;
  INSERT INTO public.feedback_requests (user_id, type, title, description, category)
    VALUES ('a7100000-0000-4000-8000-000000000003', 'feedback', 'y', 'y', 'General') RETURNING ticket_number INTO b;
  PERFORM pg_temp.ok(b = 'BN-000006', 'a deleted number is never handed out again');
  DELETE FROM public.feedback_requests WHERE ticket_number = b;
END $$;
SELECT pg_temp.fails($q$UPDATE public.feedback_requests SET ticket_number = 'BN-000099' WHERE id = 'a7200000-0000-4000-8000-000000000001'$q$,
  'PLATFORM_TICKET_NUMBER_IMMUTABLE', 'nobody can change a number, not even the database owner');
SELECT pg_temp.fails($q$UPDATE public.feedback_requests SET ticket_number = NULL WHERE id = 'a7200000-0000-4000-8000-000000000001'$q$,
  'PLATFORM_TICKET_NUMBER_IMMUTABLE', 'nor clear it');
SELECT pg_temp.fails($q$INSERT INTO public.platform_ticket_events (ticket_id, kind) VALUES ('a7200000-0000-4000-8000-000000000001', 'email')$q$,
  'check', 'an unknown event kind is refused');
DO $$ BEGIN
  PERFORM pg_temp.ok(public.platform_ticket_before_insert() IS NULL, 'unreachable');
EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.ok(SQLERRM LIKE '%trigger%', 'the trigger function cannot be called on its own');
END $$;

\echo '== the requester (a normal signed-in person)'
SET ROLE authenticated;
SELECT pg_temp.as_user('a7100000-0000-4000-8000-000000000003', 'aal1');
DO $$ DECLARE r record; BEGIN
  INSERT INTO public.feedback_requests (user_id, type, title, description, category, priority, status, ticket_number, assignee_id, first_response_at, resolved_at, closed_at)
    VALUES ('a7100000-0000-4000-8000-000000000003', 'feedback', 'From the app', 'Hello', 'General', 'medium', 'open', 'BN-999999',
            'a7100000-0000-4000-8000-000000000001', now(), now(), now())
    RETURNING ticket_number, assignee_id, first_response_at, resolved_at, closed_at INTO r;
  PERFORM pg_temp.ok(r.ticket_number = 'BN-000007', 'their insert gets the server number (BN-000007), not the one they sent');
  PERFORM pg_temp.ok(r.assignee_id IS NULL AND r.first_response_at IS NULL AND r.resolved_at IS NULL AND r.closed_at IS NULL, 'and cannot set an owner or any time');
  PERFORM pg_temp.ok((SELECT ticket_number FROM public.feedback_requests WHERE title = 'From the app') = 'BN-000007', 'they can read their own reference (the dialog shows it)');
END $$;
DO $$ DECLARE n int; BEGIN
  UPDATE public.feedback_requests SET assignee_id = 'a7100000-0000-4000-8000-000000000003', status = 'closed' WHERE title = 'From the app';
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM pg_temp.ok(n = 0, 'they cannot update their row at all (no policy), so not the owner or times either');
END $$;
SELECT pg_temp.fails($q$SELECT count(*) FROM public.platform_ticket_events$q$, 'permission denied', 'they cannot read the timeline (internal notes)');
SELECT pg_temp.fails($q$INSERT INTO public.platform_ticket_events (ticket_id, kind, body) VALUES ('a7200000-0000-4000-8000-000000000001', 'note', 'x')$q$, 'permission denied', 'nor write to it');
SELECT pg_temp.fails($q$SELECT nextval('public.platform_ticket_seq')$q$, 'permission denied', 'nor draw a number');
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket('a7200000-0000-4000-8000-000000000001')$q$, 'Not authorized', 'nor open a ticket through the admin function');
SELECT pg_temp.fails($q$SELECT pg_temp.ov('all', 'all', NULL, NULL, NULL)$q$, 'Not authorized', 'nor list tickets');
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket_note('a7200000-0000-4000-8000-000000000001', 'hi')$q$, 'Not authorized', 'nor add a note');
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket_update('a7200000-0000-4000-8000-000000000001', 'closed', NULL, NULL, false)$q$, 'Not authorized', 'nor change a ticket');
SELECT pg_temp.fails($q$SELECT public.admin_support_staff()$q$, 'Not authorized', 'nor list staff');
RESET ROLE;

\echo '== anon'
SET ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', false);
SELECT pg_temp.fails($q$SELECT pg_temp.ov('all', 'all', NULL, NULL, NULL)$q$, 'permission denied', 'anon cannot call the list');
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket('a7200000-0000-4000-8000-000000000001')$q$, 'permission denied', 'anon cannot open a ticket');
SELECT pg_temp.fails($q$SELECT count(*) FROM public.platform_ticket_events$q$, 'permission denied', 'anon cannot read the timeline');
RESET ROLE;

\echo '== an admin who is not a super admin (can update rows from the browser today)'
SET ROLE authenticated;
SELECT pg_temp.as_user('a7100000-0000-4000-8000-000000000002', 'aal2');
SELECT pg_temp.fails($q$SELECT pg_temp.ov('all', 'all', NULL, NULL, NULL)$q$, 'Not authorized', 'is refused by the list, as by the older versions');
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket_note('a7200000-0000-4000-8000-000000000001', 'hi')$q$, 'Not authorized', 'and by notes');
SELECT pg_temp.fails($q$UPDATE public.feedback_requests SET assignee_id = 'a7100000-0000-4000-8000-000000000002' WHERE id = 'a7200000-0000-4000-8000-000000000002'$q$,
  'PLATFORM_TICKET_STAFF_FIELDS', 'cannot set the owner directly');
SELECT pg_temp.fails($q$UPDATE public.feedback_requests SET first_response_at = now() WHERE id = 'a7200000-0000-4000-8000-000000000002'$q$,
  'PLATFORM_TICKET_STAFF_FIELDS', 'cannot set a time directly');
SELECT pg_temp.fails($q$UPDATE public.feedback_requests SET ticket_number = 'BN-000123' WHERE id = 'a7200000-0000-4000-8000-000000000002'$q$,
  'PLATFORM_TICKET_NUMBER_IMMUTABLE', 'cannot change a number');
DO $$ BEGIN
  UPDATE public.feedback_requests SET status = 'completed', admin_response = 'Done' WHERE id = 'a7200000-0000-4000-8000-000000000002';
  PERFORM pg_temp.ok((SELECT resolved_at IS NOT NULL AND closed_at IS NULL FROM public.feedback_requests WHERE id = 'a7200000-0000-4000-8000-000000000002'),
    'a status change from the old admin screen still works, and resolved_at follows it');
  UPDATE public.feedback_requests SET status = 'open' WHERE id = 'a7200000-0000-4000-8000-000000000002';
  PERFORM pg_temp.ok((SELECT resolved_at IS NULL FROM public.feedback_requests WHERE id = 'a7200000-0000-4000-8000-000000000002'), 'reopening clears resolved_at');
END $$;
RESET ROLE;

\echo '== a super admin without two-step sign-in'
SET ROLE authenticated;
SELECT pg_temp.as_user('a7100000-0000-4000-8000-000000000001', 'aal1');
SELECT pg_temp.fails($q$SELECT pg_temp.ov('all', 'all', NULL, NULL, NULL)$q$, 'MFA_REQUIRED', 'the list is refused');
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket('a7200000-0000-4000-8000-000000000001')$q$, 'MFA_REQUIRED', 'a ticket is refused');
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket_note('a7200000-0000-4000-8000-000000000001', 'hi')$q$, 'MFA_REQUIRED', 'a note is refused');
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket_update('a7200000-0000-4000-8000-000000000001', 'open', NULL, NULL, false)$q$, 'MFA_REQUIRED', 'a change is refused');
RESET ROLE;

\echo '== a super admin with two-step sign-in: list, search and filters'
SET ROLE authenticated;
SELECT pg_temp.as_user('a7100000-0000-4000-8000-000000000001', 'aal2');
DO $$ DECLARE r jsonb; BEGIN
  r := pg_temp.ov('all', 'all', NULL, NULL, NULL);
  PERFORM pg_temp.ok((r->>'total')::int = 5, 'all five rows');
  PERFORM pg_temp.ok(r->'rows'->0 ? 'ticket_number' AND r->'rows'->0 ? 'assignee_id' AND r->'rows'->0 ? 'assignee_name' AND r->'rows'->0 ? 'first_response_at'
    AND r->'rows'->0 ? 'requester_email', 'rows carry the number, owner, owner name, first response and requester email');
  PERFORM pg_temp.ok((r->>'open')::int = 3 AND (r->>'in_progress')::int = 1 AND (r->>'closed')::int = 1 AND (r->>'unassigned_open')::int = 3
    AND (r->>'contact_open')::int = 0 AND (r->>'high')::int = 1, 'the old counts plus unassigned_open');
  r := pg_temp.ov('all', 'all', 'BN-000002', NULL, NULL);
  PERFORM pg_temp.ok((r->>'total')::int = 1 AND r->'rows'->0->>'title' = 'Crash', 'search by ticket number');
  r := pg_temp.ov('all', 'all', '  bn-000002 ', NULL, NULL);
  PERFORM pg_temp.ok((r->>'total')::int = 1, 'any case, spaces trimmed');
  r := pg_temp.ov('all', 'all', 'pat@typed', NULL, NULL);
  PERFORM pg_temp.ok((r->>'total')::int = 1 AND r->'rows'->0->>'title' = 'Invoices', 'search in the message (the typed email of a contact message)');
  r := pg_temp.ov('all', 'all', 'PERSON@example', NULL, NULL);
  PERFORM pg_temp.ok((r->>'total')::int = 5, 'search by requester account email');
  r := pg_temp.ov('all', 'all', 'crash', NULL, NULL);
  PERFORM pg_temp.ok((r->>'total')::int = 1, 'search by words in the title');
  r := pg_temp.ov('all', 'all', '%', NULL, NULL);
  PERFORM pg_temp.ok((r->>'total')::int = 1 AND r->'rows'->0->>'title' = 'Calendar 100% broken', '% is literal, not "anything"');
  r := pg_temp.ov('all', 'all', '_', NULL, NULL);
  PERFORM pg_temp.ok((r->>'total')::int = 1 AND r->'rows'->0->>'title' = 'Export a_b format', '_ is literal, not "any character"');
  r := pg_temp.ov('all', 'all', '\', NULL, NULL);
  PERFORM pg_temp.ok((r->>'total')::int = 0, 'a backslash is literal and does not break the query');
  r := pg_temp.ov('all', 'all', repeat('x', 5000), NULL, NULL);
  PERFORM pg_temp.ok((r->>'total')::int = 0, 'a very long search is cut, not refused');
  r := pg_temp.ov('all', 'all', '', NULL, NULL);
  PERFORM pg_temp.ok((r->>'total')::int = 5, 'an empty search is no filter');
  r := pg_temp.ov('all', 'all', NULL, NULL, 'high');
  PERFORM pg_temp.ok((r->>'total')::int = 2, 'priority filter');
  r := pg_temp.ov('open', 'feedback', NULL, 'unassigned', 'low');
  PERFORM pg_temp.ok((r->>'total')::int = 1 AND r->'rows'->0->>'title' = 'Export a_b format', 'status, source, owner and priority together');
  r := pg_temp.ov(NULL, NULL, NULL, NULL, NULL, 2, 1);
  PERFORM pg_temp.ok((r->>'total')::int = 5 AND jsonb_array_length(r->'rows') = 2, 'paging');
END $$;
SELECT pg_temp.fails($q$SELECT pg_temp.ov('all', 'all', NULL, 'bob', NULL)$q$, 'SUPPORT_BAD_ASSIGNEE', 'an owner filter that is not me, unassigned or an id is refused');
SELECT pg_temp.fails($q$SELECT pg_temp.ov('all', 'all', NULL, NULL, 'urgent')$q$, 'SUPPORT_BAD_PRIORITY', 'an unknown priority is refused');
SELECT pg_temp.fails($q$SELECT pg_temp.ov('pending', 'all', NULL, NULL, NULL)$q$, 'SUPPORT_BAD_STATUS', 'an unknown status is refused');

\echo '== changes, owner, notes and the timeline'
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket_update('a7200000-0000-4000-8000-000000000002', NULL, NULL, 'a7100000-0000-4000-8000-000000000002', true)$q$,
  'SUPPORT_BAD_ASSIGNEE', 'an admin who is not a super admin cannot own a ticket');
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket_update('a7200000-0000-4000-8000-000000000002', NULL, NULL, 'a7100000-0000-4000-8000-000000000003', true)$q$,
  'SUPPORT_BAD_ASSIGNEE', 'nor the requester');
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket_update('a7200000-0000-4000-8000-000000000002', 'pending', NULL, NULL, false)$q$, 'SUPPORT_BAD_STATUS', 'a bad status is refused');
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket_update('a7200000-0000-4000-8000-000000000002', NULL, 'urgent', NULL, false)$q$, 'SUPPORT_BAD_PRIORITY', 'a bad priority is refused');
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket_update('a7200000-0000-4000-8000-0000000000ff', 'open', NULL, NULL, false)$q$, 'SUPPORT_NOT_FOUND', 'a missing ticket is refused');
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket('a7200000-0000-4000-8000-0000000000ff')$q$, 'SUPPORT_NOT_FOUND', 'opening a missing ticket says so');
DO $$ DECLARE r jsonb; BEGIN
  r := public.admin_support_ticket_update('a7200000-0000-4000-8000-000000000002', 'in_progress', 'medium', 'a7100000-0000-4000-8000-000000000001', true);
  PERFORM pg_temp.ok(r->'ticket'->>'status' = 'in_progress' AND r->'ticket'->>'priority' = 'medium' AND r->'ticket'->>'assignee_name' = 'Sam Super', 'status, priority and owner changed');
  PERFORM pg_temp.ok((SELECT string_agg(e->>'kind', ',' ORDER BY e->>'kind') FROM jsonb_array_elements(r->'events') e) = 'assign,priority,status', 'one event per change');
  PERFORM pg_temp.ok((SELECT e->'meta'->>'to' FROM jsonb_array_elements(r->'events') e WHERE e->>'kind' = 'status') = 'in_progress'
    AND (SELECT e->>'actor_name' FROM jsonb_array_elements(r->'events') e WHERE e->>'kind' = 'status') = 'Sam Super', 'events say from, to and who');
  r := public.admin_support_ticket_update('a7200000-0000-4000-8000-000000000002', 'in_progress', NULL, 'a7100000-0000-4000-8000-000000000001', true);
  PERFORM pg_temp.ok(jsonb_array_length(r->'events') = 3, 'a "change" to the same values adds nothing');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.admin_audit_logs WHERE action = 'support.ticket_update' AND target_id = 'a7200000-0000-4000-8000-000000000002') = 1, 'one audit row for the real change');
  PERFORM pg_temp.ok((SELECT details->>'ticket_number' = 'BN-000002' AND details->'changes' ? 'assign' AND details::text NOT LIKE '%crashed%'
    FROM public.admin_audit_logs WHERE action = 'support.ticket_update'), 'the audit row has the number and changes, no message text');
  r := pg_temp.ov('all', 'all', NULL, 'me', NULL);
  PERFORM pg_temp.ok((r->>'total')::int = 1 AND r->'rows'->0->>'title' = 'Crash' AND r->'rows'->0->>'assignee_name' = 'Sam Super', 'owner filter "me"');
  r := pg_temp.ov('all', 'all', NULL, 'a7100000-0000-4000-8000-000000000001', NULL);
  PERFORM pg_temp.ok((r->>'total')::int = 1, 'owner filter by id');
  r := pg_temp.ov('all', 'all', NULL, 'unassigned', NULL);
  PERFORM pg_temp.ok((r->>'total')::int = 4 AND (r->>'unassigned_open')::int = 2, 'unassigned filter and count');
  r := public.admin_support_ticket_update('a7200000-0000-4000-8000-000000000002', 'completed', NULL, 'a7100000-0000-4000-8000-000000000004', true);
  PERFORM pg_temp.ok(r->'ticket'->>'assignee_name' = 'Sue Second' AND r->'ticket'->>'resolved_at' IS NOT NULL, 'hand over to another super admin; completing sets resolved_at');
  r := public.admin_support_ticket_update('a7200000-0000-4000-8000-000000000002', 'closed', NULL, NULL, true);
  PERFORM pg_temp.ok(r->'ticket'->>'assignee_id' IS NULL AND r->'ticket'->>'closed_at' IS NOT NULL AND r->'ticket'->>'resolved_at' IS NOT NULL, 'remove the owner; closing sets closed_at and keeps resolved_at');
  r := public.admin_support_ticket_update('a7200000-0000-4000-8000-000000000002', NULL, 'low', NULL, false);
  PERFORM pg_temp.ok(r->'ticket'->>'status' = 'closed' AND r->'ticket'->>'priority' = 'low', 'NULL leaves the status alone; _set_assignee false leaves the owner alone');
END $$;
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket_note('a7200000-0000-4000-8000-000000000002', '   ')$q$, 'SUPPORT_NOTE_LENGTH', 'an empty note is refused');
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket_note('a7200000-0000-4000-8000-000000000002', repeat('n', 5001))$q$, 'SUPPORT_NOTE_LENGTH', 'a note over 5,000 characters is refused');
SELECT pg_temp.fails($q$SELECT public.admin_support_ticket_note('a7200000-0000-4000-8000-0000000000ff', 'x')$q$, 'SUPPORT_NOT_FOUND', 'a note on a missing ticket is refused');
DO $$ DECLARE r jsonb; BEGIN
  r := public.admin_support_ticket_note('a7200000-0000-4000-8000-000000000002', '  Called them, waiting on logs  ');
  PERFORM pg_temp.ok((SELECT e->>'body' FROM jsonb_array_elements(r->'events') e WHERE e->>'kind' = 'note') = 'Called them, waiting on logs', 'the note is in the timeline, trimmed');
  PERFORM pg_temp.ok((SELECT e->>'kind' FROM jsonb_array_elements(r->'events') WITH ORDINALITY x(e, i) ORDER BY i DESC LIMIT 1) = 'note', 'events come oldest first');
  PERFORM pg_temp.ok((SELECT details = jsonb_build_object('ticket_number', 'BN-000002', 'length', 28) FROM public.admin_audit_logs WHERE action = 'support.ticket_note'),
    'the audit row records the number and length only');
  PERFORM pg_temp.ok(public.admin_support_staff() = '[{"id": "a7100000-0000-4000-8000-000000000001", "name": "Sam Super"}, {"id": "a7100000-0000-4000-8000-000000000004", "name": "Sue Second"}]'::jsonb,
    'the owner picker lists the super admins only');
END $$;
RESET ROLE;

\echo '== the requester still cannot see notes; the service role (admin-support-respond) adds replies'
SET ROLE authenticated;
SELECT pg_temp.as_user('a7100000-0000-4000-8000-000000000003', 'aal2');
DO $$ BEGIN
  PERFORM pg_temp.ok(NOT EXISTS (SELECT 1 FROM public.feedback_requests f WHERE to_jsonb(f)::text LIKE '%waiting on logs%'), 'no note text is reachable from their own rows');
END $$;
SELECT pg_temp.fails($q$SELECT body FROM public.platform_ticket_events WHERE kind = 'note'$q$, 'permission denied', 'notes stay unreadable to them after a note exists');
RESET ROLE;
SET ROLE service_role;
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', false);
DO $$ BEGIN
  INSERT INTO public.platform_ticket_events (ticket_id, actor_id, kind, body, meta)
    VALUES ('a7200000-0000-4000-8000-000000000003', 'a7100000-0000-4000-8000-000000000001', 'reply', 'Thanks, fixed', '{"emailed": true}');
  PERFORM pg_temp.ok((SELECT first_response_at IS NOT NULL FROM public.feedback_requests WHERE id = 'a7200000-0000-4000-8000-000000000003'), 'the first reply sets first_response_at');
  PERFORM set_config('t.first', (SELECT first_response_at::text FROM public.feedback_requests WHERE id = 'a7200000-0000-4000-8000-000000000003'), true);
  INSERT INTO public.platform_ticket_events (ticket_id, actor_id, kind, body, meta, created_at)
    VALUES ('a7200000-0000-4000-8000-000000000003', 'a7100000-0000-4000-8000-000000000001', 'reply', 'Again', '{}', now() + interval '1 hour');
  PERFORM pg_temp.ok((SELECT first_response_at::text FROM public.feedback_requests WHERE id = 'a7200000-0000-4000-8000-000000000003') = current_setting('t.first'), 'a later reply leaves it');
  UPDATE public.feedback_requests SET status = 'completed', admin_response = 'Thanks, fixed' WHERE id = 'a7200000-0000-4000-8000-000000000003';
  PERFORM pg_temp.ok((SELECT resolved_at IS NOT NULL FROM public.feedback_requests WHERE id = 'a7200000-0000-4000-8000-000000000003'), 'the service role can save status as today');
END $$;
SELECT pg_temp.fails($q$SELECT nextval('public.platform_ticket_seq')$q$, 'permission denied', 'the service role cannot draw numbers either');
RESET ROLE;
DO $$ BEGIN
  DELETE FROM public.feedback_requests WHERE id = 'a7200000-0000-4000-8000-000000000003';
  PERFORM pg_temp.ok(NOT EXISTS (SELECT 1 FROM public.platform_ticket_events WHERE ticket_id = 'a7200000-0000-4000-8000-000000000003'), 'deleting a ticket deletes its timeline');
END $$;
ROLLBACK;
