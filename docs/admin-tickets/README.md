# Admin tickets: platform ticketing in Admin, Support (24 Dec 2026)

`/admin/support` is now a small ticketing system for the B2BNEST team. Every contact form message and every in-app feedback item is a **platform ticket** with:

- a number (`BN-000123`);
- an owner;
- a status;
- a staff-only timeline of replies, internal notes and changes.

**Nothing in this folder has been applied, and nothing has been deployed.** The steps below are for the owner to run, in this order.

## Separate from the customer support desk

The customer support desk is what companies use for *their own* customers. Its tables are `support_tickets`, `support_messages`, `support_agents`, `support_email_outbox` and `support_customers`, and its references look like `T-00013`.

This change does not read, change or import any of those, or their pages and policies.

- Platform tickets live in `public.feedback_requests`.
- Their numbers start with `BN-` and have six digits, so the two kinds cannot be confused.
- `src/test/adminTicketsUi.test.tsx` fails the build if platform ticket code ever imports or names the customer desk.

## What production looked like (read only, 24 Dec 2026)

| Item | Value |
|---|---|
| `feedback_requests` columns | id, user_id, type, title, description, category, priority, status, admin_response, created_at, updated_at |
| Rows | 6, of which 1 is a contact message and 4 have a saved reply |
| Triggers | `a0_demo_readonly_guard`, `update_feedback_requests_updated_at` |
| Policies | admins (admin or owner) can view and update all rows; people can insert and view their own; restrictive `require_aal2_if_enrolled` |
| `admin_support_overview(text,integer,integer,text)` md5 | `e7d77a9f94768d169270ce6bb08d7a48` |
| `admin_support_overview(text,integer,integer)` md5 | `7ae48122f9b1a3e0f92959d417ddb1c3` |
| `require_aal2_admin()` md5 | `25c85041df1954badee597040374a6fd` |
| `is_super_admin(uuid)` md5 | `246e360cf6b2ed74a7ff7c96cbbf2351` |
| `platform_ticket_events`, `platform_ticket_seq` | do not exist |

`proposal.sql` refuses to run if any of these has changed.

## What `proposal.sql` does (one transaction)

1. **Guards.** It refuses a second run, any drift in the four function bodies above, a different column list, and different status or priority checks. It also refuses if the `updated_at` trigger, `profiles` or the `admin_audit_logs` columns are missing.
2. **Sequence.** It creates `platform_ticket_seq` and grants it to **nobody**.
3. **Columns.** It adds `ticket_number`, `assignee_id` (references `auth.users`, `ON DELETE SET NULL`), `first_response_at`, `resolved_at` and `closed_at`.
4. **Numbers for the 6 existing rows.** They are numbered `BN-000001` to `BN-000006`, oldest first (`created_at`, then `id`).
   - The `updated_at` trigger is paused for that one statement, so the rows keep their real "updated" times.
   - The sequence then carries on from 6.
   - After that the column becomes `NOT NULL`, `UNIQUE`, and is checked against `^BN-[0-9]{6,}$`.
5. **Insert trigger** (`b0_platform_ticket_insert`). Every insert takes its number from the sequence, through any path: the contact function, the feedback dialog, onboarding or a direct insert. It overwrites any number that was sent, and it always starts with no owner and no response time.
   - It is `SECURITY DEFINER` (owned by postgres), so **no role needs access to the sequence**.
   - I chose this over granting `USAGE` because a grant would let any signed-in person call `nextval` and burn numbers.
   - A trigger function cannot be called on its own, and `EXECUTE` is revoked anyway.
   - From `BN-1000000` the number simply grows, because `lpad` would cut it.
6. **Update trigger** (`b0_platform_ticket_update`, `SECURITY INVOKER` so it sees who is really updating).
   - A ticket number can **never** change, not even for postgres.
   - Owner and times change only through the functions below or the service role. An admin editing a row from the browser (the old Feedback Management screen can) is refused.
   - `resolved_at` and `closed_at` follow the status on every path:
     - **completed:** sets `resolved_at`;
     - **closed:** sets `closed_at`;
     - **reopened:** clears both.
7. **`platform_ticket_events`.** This is the staff-only timeline.
   - Kinds: `note`, `reply`, `status`, `assign`, `priority`.
   - It is deleted when its ticket is deleted.
   - RLS is on, with **no policies**, and **no grants to anon or authenticated**.
   - The service role gets `SELECT, INSERT` only, for `admin-support-respond`.
   - Events use `clock_timestamp()`, so several events written in one call keep their order.
   - The first `reply` event sets `first_response_at`.
8. **Functions.** All are `SECURITY DEFINER` with an empty `search_path`, for super admins only after `require_aal2_admin()`. Anon cannot call them.
   - `admin_support_overview(_status, _limit, _offset, _source, _search, _assignee, _priority)`: the list. It adds the number, owner and owner name, requester email, `first_response_at`, resolved and closed times, and the `unassigned_open` count.
     - **Search:** matches the ticket number, title, message or requester email, in any case. It is cut to 200 characters, and `%`, `_` and `\` are taken literally.
     - **Owner filter:** `all`, `me`, `unassigned` or a user id.
   - `admin_support_ticket(_id)`: one ticket with its events, oldest first.
   - `admin_support_ticket_update(_id, _status, _priority, _assignee, _set_assignee)`.
     - `NULL` leaves a field as it is. To remove the owner, pass `_set_assignee = true` with `_assignee = NULL`.
     - **Only super admins can own a ticket**, because only they can open Admin, Support. An admin who is not a super admin is refused as an owner.
     - It writes one event per real change and one `admin_audit_logs` row (`support.ticket_update`) with the number and the changes, never any message text.
   - `admin_support_ticket_note(_id, _body)`: 1 to 5,000 characters, trimmed. It writes a `note` event and an audit row (`support.ticket_note`) with the number and **length only**.
   - `admin_support_staff()`: the super admins, for the owner picker. This is one function more than the brief listed; the picker needs it.
9. **Checks before commit.** Anon can call nothing new. The timeline cannot be read or written from the browser and has no policies. The sequence cannot be used from the browser. Every row has a number. Both older overview functions are unchanged.

**Not changed:** both older `admin_support_overview` functions, and every grant and policy on `feedback_requests`.

### The feedback dialog's reference: which route and why

After sending, the in-app dialog shows "Thanks. Your reference is BN-000123".

- **How:** it picks the row's `id` itself (`crypto.randomUUID()`), inserts, then reads `ticket_number` back with a second query on that id. The existing "Users can view their own feedback/requests" policy already allows that read.
- **Why I chose this over a new `my_feedback_reference` function:** it adds no new privileged code and widens nothing. A person can only ever read their own row, and the number is set by the trigger, never by the browser.
- **Why not `.insert().select('ticket_number')`:** before the SQL is applied that one request fails as a whole, so the app would have to insert again. With a separate read, a missing column only means no number is shown. The message is never sent twice.
- `send-contact-email` uses the same pattern with the service role.

## Rollback (`rollback.sql`)

It drops everything above and restores `feedback_requests`, its triggers, grants and policies, and both older functions exactly.

**It deletes the ticket numbers, owners and the whole timeline (internal notes too).** If the timeline has any rows it refuses. To drop them anyway, export them first, then add this line straight after `BEGIN;`:

```sql
SELECT set_config('admin_tickets.discard_events', 'yes', true);
```

## Local test

```bash
PG_RUN_USER=postgres bash docs/admin-tickets/run-test.sh
```

This uses a disposable local Postgres. Result: **132 PASS, 0 FAIL.** It covers:

- **Apply and rollback:**
  - apply, then a refused second apply;
  - nothing else changes (functions, constraints, columns, policies, grants, RLS, triggers), and numbering changes no existing value, `updated_at` included;
  - rollback restores the schema **and the data** exactly;
  - rollback is refused when not applied, and refused while notes exist (and the refusal changes nothing); with the discard line it is exact again.
- **Numbering:**
  - backfill in `created_at` order, with ties broken by `id`;
  - sequential numbers, and no reuse after a delete;
  - a number can never be changed or cleared;
  - **two sessions inserting 200 rows each at the same time:** 400 different numbers in one unbroken run.
- **Access:**
  - **as a normal signed-in person:** their insert gets the server number however they try to set one. They cannot set an owner or times, cannot update at all, and cannot read or write the timeline or draw a number. They can read their own reference.
  - every new function is refused for anon, a normal person, an admin who is not a super admin, and a super admin without two-step sign-in;
  - an admin editing from the browser cannot set an owner, times or a number, but can still change a status, and `resolved_at` follows.
- **Search and filters:** search by number, words, typed email and account email; `%`, `_` and `\` are literal; owner, priority, status and source filters work, and so does paging.
- **Ticket changes:**
  - owner checks (no admins who are not super admins, no requesters), handover and removing the owner;
  - events per change, nothing added for a no-op change, and the audit rows hold no message text;
  - note length limits, and notes are never reachable by the requester;
  - the service role's reply sets `first_response_at` once;
  - deleting a ticket removes its timeline.
- **A fingerprint check:** the test proves its own fingerprint notices a change.

## Order to deploy (owner)

1. **SQL.** Open `proposal.sql` and check the production facts above still hold (the guards check them too). Paste all of it into the Supabase SQL editor and run it once. It is one transaction: if any guard fails, nothing is applied.
   - **Check afterwards:** `select ticket_number, created_at from public.feedback_requests order by created_at;` should show `BN-000001` to `BN-000006`, oldest first.
2. **Edge Functions.** Both work before and after the SQL; deploy them second so the emails carry numbers straight away.
   ```powershell
   npx.cmd supabase functions deploy admin-support-respond --project-ref gvftvswyrevummbvyhxa --use-api
   npx.cmd supabase functions deploy send-contact-email --project-ref gvftvswyrevummbvyhxa --use-api
   ```
3. **Publish** the front end. It works before and after the SQL:
   - **no SQL:** the old list;
   - **support-loop only:** no numbers, with a note pointing here;
   - **both:** full tickets.

No secrets change.

## What changed in the app and the emails

- **Admin, Support.** The ticket number column comes first, in monospace, with a copy button.
  - **Search:** by ticket number, words or email.
  - **Filters:** status, source, priority, and owner (All, Me, Unassigned).
  - **Cards:** Unassigned sits next to Open, plus the five existing cards.
  - **Deep links:** `/admin/support/BN-000123` and `/admin/support?ticket=BN-000123` open the ticket.
- **Ticket view** (side panel). It replaces the Respond dialog.
  - **Header:** number, status, priority, owner, requester, created time and first response.
  - **Body:** the message, shown as text, then the history:
    - replies are blue, marked "Reply to customer, emailed" or "saved, not emailed";
    - internal notes are yellow, marked "Internal note, not sent to the customer".
  - **Composer:** "Reply to customer" is the previous flow, with the same checkbox, buttons and messages. "Internal note" is new.
  - It can be used with the keyboard (Escape closes it) and works at 390px and 1440px.
- **Admin sidebar** shows the number of unassigned open tickets on Support. The dashboard's Support Tickets card adds "N unassigned".
- **`send-contact-email`** now stores the message *before* emailing, so both emails can carry the number. A failed store still sends the emails as before.
  - Team email subject: `[B2BNest Contact] <subject> [BN-000123]`, with a "Reference" line in the body.
  - Confirmation subject: `We received your message [BN-000123]`, with "Your reference: BN-000123" in the body.
  - Without a number, both are exactly as before.
- **`admin-support-respond`.**
  - Subject: `Re: <title> [BN-000123]`, with the reference in the body.
  - It adds a `reply` event (the exact text saved and, if sent, emailed) and a `status` event when the status changed.
  - **Feature detection:** if `ticket_number` is missing it reads the row as before. If the events table is missing it skips the timeline silently. The answer gains `timeline: "saved" | "not_available" | "failed" | "nothing"`; nothing else changes.
- **Demo read-only allow-list.** `platform_ticket_events` is added, with its reason, in `docs/demo-readonly/tables.json`, `proposal.sql` and `check-coverage.sql`. It has no grants, so a demo account cannot reach it. This keeps `check-coverage.sql` clean in production.

## Email replies: what to tell the team

- Customer replies to any of these emails still land in the **support@b2bnest.online mailbox**, not in Admin, Support. **No inbound email parsing exists yet.**
- When answering from the mailbox, keep `[BN-000123]` in the subject, so the thread can be matched to its ticket by hand.
- Add a short internal note in the ticket if something important was agreed by email.

## Not verified here

- **Not run:**
  - the SQL against production;
  - the Edge Functions under Deno (Deno is not installed here; their logic is tested with vitest);
  - PostgREST's exact error codes for a missing column or table. The functions accept `42703`, `42P01`, `PGRST204` and `PGRST205`.
- Existing replies made before this change have no `first_response_at`. The ticket view says "Answered before ticket numbers (time not recorded)". The two closed rows have no `closed_at` for the same reason.
