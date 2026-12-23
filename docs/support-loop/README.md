# Support loop: contact messages in Admin, Support, replies to support@, admin replies by email

Nothing in this change is deployed, no SQL is applied and no secret is changed. The commands below are for you to review and run.

## The problem (read from production on 23 Dec 2026)

- **Contact messages were never stored.** The `/contact` form calls `send-contact-email`. That function:
  - emails the team inbox (`CONTACT_EMAIL_TO`, now support@b2bnest.online) with Reply-To set to the address the person typed;
  - sends a confirmation to the person's own verified email.

  Nothing was written to the database, so `/admin/support` never showed these messages.
- **Admin, Support only lists `public.feedback_requests`**, the in-app feedback dialog (5 rows today).
  - "Respond" only saved `admin_response` and a status. It emailed nobody.
  - It offered "pending" and "resolved", which the table's status check refuses.
  - Its update runs under the table's row policies, which allow `admin` and `owner` but not `super_admin`. A super admin's save could therefore change nothing.
- **Replies to the confirmation went to the wrong mailbox.** The confirmation came from notifications@b2bnest.online with no Reply-To and said "Please do not reply". A reply therefore went to the notifications@ mailbox, not support@, and appeared nowhere in the app.

## What changed

### 1. Every contact message is stored (`send-contact-email`)

After the email to the team, the function writes one row to `public.feedback_requests` with the service role:

| Column | Value |
|---|---|
| `user_id` | the signed-in caller |
| `type` | `feedback` (the type check is unchanged, no SQL) |
| `category` | `contact` |
| `title` | the subject |
| `description` | `Name: ...`, then `Email (as typed): ...`, then the message, as plain text |
| `priority` | `medium` |
| `status` | `open` |

- **Duplicates.** The same user, subject and message within 10 minutes is stored once, so a double click or a retry after a timeout does not make two rows.
  - It is a check before the insert, not a database constraint.
  - Two requests in the very same instant could still both be stored. A unique index would need SQL and is not proposed.
- **A message is never lost.** The row is written whatever happened to the team email: sent, failed, uncertain, or email not set up. The answer to the browser is:

| Team email | Row stored | Answer |
|---|---|---|
| sent | yes or no | success (an insert failure is logged as `send-contact-email: storing the message failed`, with its code only) |
| failed or uncertain | yes | success, because the message reached Admin, Support |
| failed or uncertain | no | the same errors as before (502 or 504) |
| not set up | yes | success, with no confirmation email |
| not set up | no | the same 503 as before |

  This is a behaviour change: before, a failed team email was always an error, even though the person had typed a whole message.
- **The message is escaped on display.** The admin page shows it as text (React escapes it), never as HTML.

### 2. Replies to the confirmation reach support@

- The confirmation now has `Reply-To: support@b2bnest.online`.
- "Please do not reply" is gone. The footer now says: "You can reply to this email and it will reach our support team."
- A plain-text version was added.
- The sender stays notifications@b2bnest.online.

### 3. Admin Respond saves and emails the reply (`admin-support-respond`, new Edge Function)

The function works through these rules in order:

1. **Access.** It needs a valid sign-in and two-step sign-in (aal2). The caller must be an `admin` or `super_admin` in `public.user_roles`, which it checks itself with the service role. Anyone else gets 403.
2. **Validation.** It accepts only the real statuses (open, in progress, completed, closed) and a reply of up to 5,000 characters.
3. **Save first.** It saves `admin_response` and `status` before any email, so no email is ever sent for a reply that was not saved.
4. **Email,** when "Email this reply to the requester" is ticked (it is by default):
   - sent through `_shared/mail-provider.ts` (Resend);
   - From: "B2BNEST Support" &lt;notifications@b2bnest.online&gt;;
   - Reply-To: support@b2bnest.online;
   - Subject: "Re: &lt;title&gt;";
   - plain text plus simple HTML, with the admin's text and the title escaped;
   - footer: the support line, the abuse line (info@b2bnest.online) and the contact page link;
   - it goes only to the requester's **own verified account email**. If there is none, the reply is saved only, and the page says so.
5. **Rate limit:** at most 20 reply emails an hour and 100 a day per admin, and 10 a day per requester.
   - This uses the **in-memory fallback** of `_shared/email-quota.ts`, counted per function instance.
   - `public.email_send_log` only accepts the kinds `share_project`, `share_task`, `workflow_email` and `invite_email`. A new kind would need SQL, and `workflow_email` is not the right kind, so it is not used.
   - Because the counts are per instance, they reset when the function restarts, and two instances count separately.
6. **Audit:** one row in the existing `public.admin_audit_logs`, with `action = 'support.respond'`, `target_type = 'feedback_requests'`, the request id, the status and the email outcome. It never holds the reply text or an email address.

The page shows what happened:
- "Reply saved and emailed"; or
- "Reply saved" with the reason it was not emailed: you chose to save only, no reply text, no verified email, email not set up, limit reached, refused, or not confirmed; or
- "Reply not saved" with the reason.

### 4. Admin, Support shows the real statuses

- **Status filter:** All, Open, In progress, Completed, Closed.
- **Source filter:** All sources, Contact form, In-app feedback.
- **Stat cards:** Open, In progress, Completed, Closed, High priority.
- **Contact rows** show a "Contact form" badge and the typed email address ("Typed: ...").
- **The Respond dialog** shows the message, a Status choice and the email checkbox.

## SQL (proposal only, NOT applied): `docs/support-loop/proposal.sql`

The old overview function, `admin_support_overview(_status, _limit, _offset)`, returns neither the message nor the requester id, and cannot filter by source. The proposal **adds** a 4-argument `admin_support_overview(_status, _limit, _offset, _source)`:

- It returns the message (`description`), `user_id`, and counts for the four real statuses.
- It checks the same things as the old function: super admins only, behind the same two-step guard (`require_aal2_admin`).
- It refuses unknown statuses and sources.
- It runs with an empty `search_path`, and anon cannot call it.
- **The 3-argument function is not changed**, and no table, policy or grant changes.

**Guards.** It refuses to run unless these match what was read on 23 Dec 2026:
- the bodies of the 3-argument function, `require_aal2_admin` and `is_super_admin`;
- the `feedback_requests` columns and status check;
- the new function does not exist yet.

`rollback.sql` drops only the new function and checks the old one is still the reviewed one. **No data is lost** by applying or rolling back.

**Before the SQL is applied, the page still works:**
- it falls back to the 3-argument function;
- the Contact form badge shows;
- the cards show the real statuses, read with three small count calls;
- the Source filter is disabled, with the note "Filtering by source and showing the message need a database update (docs/support-loop) that has not been applied yet.";
- the typed email and the message are not shown.

**Local test:** `PG_RUN_USER=postgres bash docs/support-loop/run-test.sh` runs on a disposable Postgres. `fixture.sql` rebuilds `feedback_requests` and the 3-argument function exactly as in production; the copied body has the same md5.
- Result: 28 PASS, 0 FAIL.
- Covered: apply; nothing else changed; a second apply refused; rollback restores the exact state; rollback refused when not applied; re-apply; the suite (privileges, non-admins and admins refused, no two-step refused, counts, filters, paging, bad values refused); a drifted function refused with nothing applied.

## Deploy (PowerShell, from the repository root)

Both functions have `verify_jwt = true` in `supabase/config.toml`, so **do not** add `--no-verify-jwt`. Both need a signed-in caller, and the deploy uses the setting in `config.toml`.

```powershell
npx.cmd supabase functions deploy admin-support-respond --project-ref gvftvswyrevummbvyhxa --use-api
npx.cmd supabase functions deploy send-contact-email --project-ref gvftvswyrevummbvyhxa --use-api
```

- **No new secrets.** They use the existing `RESEND_API_KEY` and `CONTACT_EMAIL_TO`, plus Supabase's own `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
- To check the names exist without showing values: `npx.cmd supabase secrets list --project-ref gvftvswyrevummbvyhxa`.
- **Order:**
  1. Deploy `admin-support-respond` **before** this PR's front end goes live. Otherwise "Respond" answers "Reply not saved" and nothing changes. It doesn't half-save.
  2. `send-contact-email` can go before or after.
  3. The SQL is optional and can be applied at any time; the page detects it.
- **To apply the SQL:**
  1. Review `proposal.sql` and `rollback.sql`.
  2. Run the local test.
  3. Paste `proposal.sql` into the Supabase SQL editor and run it once. It is one transaction and refuses on any drift.
- **Rollback:**
  - SQL: run `rollback.sql`.
  - Functions: redeploy the previous version from `main`.
  - Delete `admin-support-respond` only if you decide to; nothing in this change deletes it.

## Manual test after deploying

1. **Send a message.** Signed in, go to `/contact`, send a message with a subject and an address you can read. You should see the success message.
2. **The team email:** support@ receives "[B2BNest Contact] &lt;subject&gt;", and replying to it goes to the typed address.
3. **The confirmation:** your account email receives "We received your message". Its footer says you can reply, with no "do not reply", and its Reply-To is support@b2bnest.online.
4. **In Admin:** `/admin/support` shows the message with the "Contact form" badge. After the SQL, it also shows the typed email and the message, and Source, Contact form filters to it.
5. **Respond:** write a reply, keep "Email this reply to the requester" ticked, choose Completed and click "Save and email". The page says "Reply saved and emailed", and the row shows Completed.
6. **The reply arrives:** the account email receives "Re: &lt;subject&gt;" from "B2BNEST Support", with the reply text and the footer.
7. **Reply to it:** reply from your mail program. The reply should arrive in the **support@b2bnest.online mailbox**.
8. **Save only:** respond again with the box unticked. The page says "Reply saved" and "Not emailed: you chose to save only".
9. **Audit log:** Admin, Audit logs has a `support.respond` row for each save.
10. **Refused for others:** with an account that is not an admin, calling the function answers 403. The page itself is only reachable by super admins.

## What this does not do (be clear with customers and the team)

- **Customer email replies land in the support@ mailbox, not in the admin page.** There is no inbound email parsing. A person replying to the confirmation or to an admin reply reaches support@b2bnest.online as a normal email, and the conversation continues there. `/admin/support` shows the first message and your replies made from the page, never their email replies.
- **Possible next step:** Resend inbound email, a webhook that receives mail sent to an address, could add those replies to the request's thread. It is not used yet. It needs a receiving address and domain records, a signed webhook, and somewhere to store the messages (new SQL).
- The duplicate check and the reply rate limit are best effort, as described above.
- Replies are emailed only to the requester's verified account email, never to the address typed in the form. The typed address is shown so you can write to it yourself from support@ if it differs.
