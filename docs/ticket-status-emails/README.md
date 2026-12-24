# Ticket status emails (24 Dec 2026)

When a platform ticket (`BN-000123`) is marked **Completed** (resolved) or **Closed**, the requester now gets one short email saying so, whether or not a reply was written. **No SQL is needed.** Only the `admin-support-respond` Edge Function and the front end change.

## Why

In the owner's test on BN-000008, the ticket was closed and the requester got no email about it. Production (read only, 24 Dec 2026) shows two status events, `open` to `in_progress` and `in_progress` to `closed`, with a `reply` event only where reply text was written. There were two reasons:

- `admin-support-respond` sent nothing when the reply box was empty (`no_reply_text`).
- The status dropdown in the ticket view called `admin_support_ticket_update`, which changes the status but never emails.

## What changed

- **One path for status changes.** The ticket view's status control now calls `admin-support-respond` with no `response` key: a status-only call. The function:
  - checks the caller exactly as for replies (valid token, two-step sign-in, admin or super admin);
  - saves **only** the status, so a reply saved earlier is kept;
  - writes the timeline `status` event;
  - sends the notice;
  - writes the `support.respond` audit row.

  `admin_support_ticket_update` is still used for priority and owner only.
- **The notice.** It is sent only for a move **to** `completed` or `closed`. A move to `in_progress` or back to `open` sends nothing. It comes from "B2BNEST Support" <notifications@b2bnest.online>, Reply-To support@b2bnest.online, as plain text and simple HTML in the same look as the reply email. Anything the requester typed is escaped.
  - **Completed:** subject `Your request is resolved [BN-000123]`. Body: "We have marked your request BN-000123 (title) as resolved. If this did not solve it, reply to this email and we will look again."
  - **Closed:** subject `Your request is closed [BN-000123]`. Body: "Your request BN-000123 (title) is now closed. If you still need help, reply to this email or send a new message from our contact page."
  - Without a ticket number, the subject has no `[BN-…]` and the body names the title only.
- **One email, never two.** If the same save carries reply text and both boxes are ticked, the requester gets one email: the reply (`Re: title [BN-000123]`), ending with a line naming the new status.
  - If only the reply box is ticked, the reply goes alone, without the status line.
  - If only the status box is ticked, the notice goes alone.
- **Ticket view.**
  - **Confirm step:** choosing a new status no longer applies at once. A short panel asks to confirm, with the checkbox "Email the requester about this status change". It is ticked for Completed and Closed and hidden for other statuses. The button reads "Change status and email" when an email will go.
  - **Reply form:** the same checkbox appears when the reply moves the ticket to Completed or Closed.
  - **Reopen:** a "Reopen" button appears on Completed and Closed tickets. It moves the ticket back to Open and sends no email.
- **Timeline.** Status events for Completed and Closed read "Status changed to Closed, customer emailed", or give the reason. The reasons are:
  - box unticked;
  - no verified account email;
  - already told in the last hour;
  - email limit reached;
  - email sending not set up;
  - the email service refused it;
  - email not confirmed.

  Other status changes read as before.
- **Older front end.** Between deploying the function and Publish, the old Reply form sends only `email`, and that decides the notice too. So closing from the old form also tells the requester, once.

## Safety

- **Address.** The email goes only to the requester's own verified account email, as for replies. A contact ticket from someone without an account gets no email, and `no_email` is recorded.
- **Duplicates:**
  - No notice if the ticket already has that status. A status-only call with the same status saves nothing, sends nothing and writes no audit row.
  - At most one notice per ticket per status per hour. Before sending, the function looks for a timeline `status` event to the same status with `meta.emailed = true` in the last hour. If it finds one, it records `duplicate` and sends nothing.
  - Each notice also carries a provider idempotency key made of the ticket, the status and the hour. This backs the check up if the timeline table is missing, or the check itself fails.
- **Limits.** These are the existing ones: 20 an hour and 100 a day per admin, and 10 a day per requester, shared with reply emails. **They are counted in memory per function instance**, so a cold start or a second instance starts counting again. They slow down mistakes; they are not a hard guarantee.
- **Audit.** It is the existing `support.respond` action. `details` holds the status, the category, `emailed` and `not_sent`, plus `status_only` and `status_notice` (sent, or the reason). It never holds message text or email addresses.
- **Feature detection.** If `platform_ticket_events` is missing, the function still saves and emails, skips the hourly check (the idempotency key still applies) and returns `timeline: "not_available"`.

## Replies and reopening

The notice tells the person they can reply. **Replies arrive in the support@b2bnest.online mailbox only.** Nothing reads them into tickets, because there is no inbound email parsing. So when a requester replies to a resolved or closed ticket, staff reopen it by hand with **Reopen** in the ticket view, and answer from there or from the mailbox, keeping `[BN-…]` in the subject.

## Deploy (owner)

1. **Deploy the function first.** `verify_jwt` stays `true`, as in `supabase/config.toml`.
   ```powershell
   npx.cmd supabase functions deploy admin-support-respond --project-ref gvftvswyrevummbvyhxa --use-api
   ```
2. **Then Publish** the front end.

No SQL. No secrets change.

## Manual test list (after both steps)

Use a ticket from an account whose email you can read.

1. **Close a ticket with no text.** Choose Closed, leave the box ticked, then select "Change status and email".
   - **Email:** exactly one, `Your request is closed [BN-…]`.
   - **History:** "Status changed to Closed, customer emailed".
2. **Resolve with text.** Reopen the ticket, write a reply, choose Completed, leave both boxes ticked, then select Save and email.
   - **Email:** one, `Re: title [BN-…]`, ending with the resolved line.
   - **History:** one status line and one reply.
3. **Untick the box.** Reopen, choose Closed, untick the box, then select Change status.
   - **Email:** none.
   - **History:** "customer not emailed (box unticked)".
4. **Close the same ticket twice:**
   - **Choosing Closed on a closed ticket:** nothing to confirm, and nothing is sent.
   - **Reopen and close again within the hour, box ticked:** no second email. The history shows "customer not emailed (already told in the last hour)".
5. **Move to In progress:** no checkbox, and no email.

## Not verified here

- The function was not run under Deno or against production. Its logic is covered by vitest (`src/test/ticketStatusEmails.test.ts`, `supportLoop.test.ts` and `adminTicketsFunctions.test.ts`).
- PostgREST's `meta->>emailed` filter is written as documented for JSON columns. It was not exercised against the live API.
- The provider's handling of a repeated idempotency key (Resend keeps keys for 24 hours) was not tested live.
- Staff see the status "Completed"; the email calls it "resolved", as asked.
