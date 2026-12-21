# Security batch 2: email abuse, lead form, support files, Gmail retired

Written 21 December 2026. **Nothing here has been deployed, no SQL has been applied and no secret has been changed.**
The code works before the SQL in this folder is applied: every limit falls back to a smaller in-memory limit, and the
logs say so.

## What changed

### 1. Share a project or task by email (`share-project`, `share-task`)

Before: anyone signed in could make B2BNEST send any text, to any address, with any link, from our Gmail account.

Now (shared code in `supabase/functions/_shared/share-email.ts` and `share-email-deps.ts`):

- The project or task is loaded **as the caller** (their own sign-in, so row security applies). If they can't see it,
  the answer is 403 and nothing is sent.
- "In-platform" shares only go to people in the same company (owner, active company member or project member).
- The name, description and link from the request are **ignored**. The name comes from the database and the link is
  built from `https://www.b2bnest.online` and the item's id.
- The personal message is plain text, at most 500 characters, escaped in the HTML. Over 500 is refused, not cut.
- The sender name comes from the caller's profile. Reply-To is the caller's verified email address.
- Footer: who sent it, that B2BNEST sent it on their behalf, and "report abuse to info@b2bnest.online".
- Sent with the shared mail provider (Resend). Gmail is gone. The project share log is kept.
- Limits (counted per recipient). Over any of them: 429 and nothing is sent.

| Limit | Default | Secret | Before the table exists (per server instance) |
| --- | --- | --- | --- |
| Per person per hour | 5 | `SHARE_EMAIL_HOURLY_LIMIT` | 3 |
| Per person per day | 20 | `SHARE_EMAIL_DAILY_LIMIT` | 5 |
| Per project or task per day | 3 | `SHARE_EMAIL_PER_ITEM_DAILY_LIMIT` | 2 |

- The share dialogs (`ShareProjectDialog.tsx`, `ShareTaskDialog.tsx`) now send only the id, method, recipient and
  message, stop at 500 characters and show the server's error text. They still list every profile; the server refuses
  anyone outside the company.

### 2. Workflow emails (`workflow-send-email`)

- **Kill switch:** `WORKFLOW_EMAIL_ENABLED` must be exactly `true`. Anything else, including not set, refuses with
  "Workflow emails are switched off at the moment. Nothing was sent." **Set it to `true` when you deploy, or workflow
  emails stop.**
- At most 5 recipients per step (was 10). One file, `_shared/workflow-email-limits.ts`, is read by the server, the
  screens and the guide.
- The account email must be verified (403 `email_not_verified`). Before, an unverified sender's emails went out with no
  reply address.
- Daily limits per person **and** per company, counted per recipient, in any 24 hours:

| Plan | Default | Secret |
| --- | --- | --- |
| Trial | 20 | `WORKFLOW_EMAIL_DAILY_LIMIT_TRIAL` |
| Business | 100 | `WORKFLOW_EMAIL_DAILY_LIMIT_BUSINESS` |
| Scale (and owner accounts) | 300 | `WORKFLOW_EMAIL_DAILY_LIMIT_SCALE` |

  Before the table exists: 10 per person and 20 per company, per server instance.
- Subject at most 200 characters, message at most 5,000 (was 10,000).
- Footer with the sender's name, "sent by B2BNEST on their behalf" and the abuse address.
- Sent with the shared provider. The probe, the plan/access check, the per-minute limit and run logging are kept.
- The Workflow guide, Help answers and run preview now say the new limits, that unverified emails can't send, and
  the new messages (troubleshooting rows for the daily limits, the verification message and the kill switch).
  The old "There is no monthly email allowance" sentence is gone.

### 3. `send-invitation-email` removed

- No live caller: nothing in `src`, no database function and no cron job calls it (checked in production on
  21 December 2026). Invitations go through `org_invite_member`, which writes one row to `onboarding_email_outbox`;
  `onboarding-email-sender` sends it.
- The folder, its `config.toml` entry and its mentions in the e2e test and docs are removed or annotated.
- Delete the live function **after** this is merged and deployed (see "Delete" below).

**Review of the live invite path (`svc.inviteMember` → `org_invite_member`):** owner or admin only, MFA guard, email
format check, seat limits, de-duplicates pending invitations, one outbox row per invitation. Two things to know:

- There is no daily cap beyond seats, so an admin could revoke and re-invite the same address repeatedly. Each
  re-invite sends one email. Worth a per-company daily cap in a later batch.
- `onboarding-email-sender` is service-role only and off by default (`ONBOARDING_EMAIL_ENABLED`). It builds the link
  from `APP_ORIGIN` or `https://www.b2bnest.online`. It still sends with Microsoft 365 SMTP, not the shared provider.
  Its live display name is a personal email address; that should be changed to a company name.

### 4. Lead form (`b2b-form-submit`)

- **AI cap:** `B2B_FORM_AI_DAILY_CAP` (default 100) AI scores per UTC day, counted from stored submissions that have
  an AI analysis. Over the cap, or if counting fails, the lead is still stored, without an AI score.
- **Bot friction:** a hidden "website" field (honeypot) and a minimum of 3 seconds on the page (`elapsed_ms`, measured
  by the page). Either one answers with a normal-looking success and stores nothing.
- **10 per IP per day**, using the **first** `x-forwarded-for` address. Before, the "per IP" check actually counted
  all anonymous submissions together. The IP is stored only as a keyed hash in a new column `ip_hash`
  (`proposal-b2b-form-ip.sql`), keyed with `B2B_FORM_IP_HASH_SECRET` if set, else the service-role key. Before the
  column exists, a per-instance memory count is used. If the limiter itself fails, the lead is stored without AI.
- CORS narrowing is kept.
- **Turnstile (not added):** the stronger next step. It needs a Cloudflare Turnstile site key (front end), a secret key
  (Edge Function secret), the Turnstile script on `/b2b-form` and a server check of the token. Cloudflare is a new
  processor, so the privacy notice would need a line.

### 5. Support attachments (`proposal-support-attachments.sql`)

Replaces the storage policy "Support files: read if attachment visible" with
"Support files: read if ticket and attachment visible". A read now needs all of:

- the path's first folder is a company id and the second is a ticket id (checked as UUIDs before casting);
- `support_can_view_ticket(ticket id)` is true and the ticket belongs to that company;
- a `support_attachments` row with that exact path and that ticket id, visible to the reader.

The INSERT policy is unchanged. Today there are 0 attachment rows and 0 files, and the old policy was already narrowed
by the attachment table's own row security; the gap it closes is an attachment row whose path points into another
company's or ticket's folder.

### 6. Gmail retired

- `send-task-notification` and `send-contact-email` now use the shared provider.
- Every Gmail SMTP path and every read of `GMAIL_USER` / `GMAIL_APP_PASSWORD` is deleted. A test
  (`src/test/gmailRetired.test.ts`) fails if they come back.
- `send-task-notification`: the task title, description, priority, due date and status, and the project name, come
  from the database. Only the comment comes from the caller: plain text, at most 500 characters (over: 400). The old
  status must be a known status. Errors no longer return internal messages.
- `send-contact-email`: goes to `CONTACT_EMAIL_TO` (default `info@b2bnest.online`) with Reply-To set to the address
  typed in the form. The "we received your message" confirmation now goes **only** to the signed-in caller's own
  verified email; before, it went to any typed address, which could be used to send our email to strangers.
- Gmail OAuth (the Note Pro "send to Gmail" integration) is a separate feature and is untouched.

## SQL files (for the owner's assistant to review, then apply after approval)

| File | What it does | Rollback |
| --- | --- | --- |
| `proposal-email-send-log.sql` | Creates `public.email_send_log` (who, kind, recipient count, company, item, time). Row security on with no policies; only the service role can read, insert and delete. | `rollback-email-send-log.sql` |
| `proposal-b2b-form-ip.sql` | Adds `b2b_form_submissions.ip_hash` (64 hex characters) and a partial index. Stops if the table's columns are not the ones checked on 21 December 2026. | `rollback-b2b-form-ip.sql` |
| `proposal-support-attachments.sql` | Replaces the support files read policy (section 5). | `rollback-support-attachments.sql` |

`email_send_log` has two columns beyond the brief, `organization_id` and `subject_id`; they are what the per-company
and per-item limits count. Apply order does not matter; each file can be applied on its own.

Local test (a fresh PostgreSQL, never production):

```
PG_RUN_USER=postgres bash docs/security-2/run-test.sh
```

It applies all three proposals and checks them, including another company, the same company without ticket access,
and the ticket's own people. Result: **32 PASS, 0 FAIL**. It also applies each rollback.

## Secrets

| Secret | Needed? | Default if not set |
| --- | --- | --- |
| `RESEND_API_KEY` | Must already be set (it is used by the Resend senders) | none: emails answer 503 |
| `WORKFLOW_EMAIL_ENABLED` | **Set to `true`** | off: workflow emails refused |
| `SHARE_EMAIL_DAILY_LIMIT`, `SHARE_EMAIL_HOURLY_LIMIT`, `SHARE_EMAIL_PER_ITEM_DAILY_LIMIT` | Optional | 20, 5, 3 |
| `WORKFLOW_EMAIL_DAILY_LIMIT_TRIAL`, `_BUSINESS`, `_SCALE` | Optional | 20, 100, 300 |
| `B2B_FORM_AI_DAILY_CAP` | Optional | 100 |
| `B2B_FORM_IP_HASH_SECRET` | Optional (recommended) | the service-role key |
| `CONTACT_EMAIL_TO` | Optional | `info@b2bnest.online` |

## Deploy (in this order)

1. Publish the front end first. The new lead form sends `elapsed_ms`; the old page does not, so after the function is
   deployed the old page's submissions would be quietly dropped. The share dialogs and the 5-recipient and
   500-character limits also come with the front end.
2. Set `WORKFLOW_EMAIL_ENABLED` to `true` (and any optional secrets).
3. Deploy the six functions. All six have `verify_jwt` set in `supabase/config.toml` (`false` for share-project,
   share-task and b2b-form-submit, which check the caller themselves; `true` for the others), so **no
   `--no-verify-jwt` flag is needed**:

```
npx.cmd supabase functions deploy share-project --project-ref gvftvswyrevummbvyhxa --use-api
npx.cmd supabase functions deploy share-task --project-ref gvftvswyrevummbvyhxa --use-api
npx.cmd supabase functions deploy workflow-send-email --project-ref gvftvswyrevummbvyhxa --use-api
npx.cmd supabase functions deploy b2b-form-submit --project-ref gvftvswyrevummbvyhxa --use-api
npx.cmd supabase functions deploy send-task-notification --project-ref gvftvswyrevummbvyhxa --use-api
npx.cmd supabase functions deploy send-contact-email --project-ref gvftvswyrevummbvyhxa --use-api
```

4. Apply the SQL after approval (any order).
5. Test each email once, to your own address: share a project, share a task, run a workflow email, a task
   notification, the contact form, and one lead form submission.

## Delete `send-invitation-email`

After the deploy above:

```
npx.cmd supabase functions delete send-invitation-email --project-ref gvftvswyrevummbvyhxa
curl.exe -s -o NUL -w "%{http_code}\n" https://gvftvswyrevummbvyhxa.supabase.co/functions/v1/send-invitation-email
```

The second command should print `404`.

## Delete the Gmail secrets (last)

Order: **deploy, test every email above, then delete**. Deleting first would not break the new code (it no longer
reads them), but keeping them until the tests pass makes a rollback possible.

```
npx.cmd supabase secrets unset GMAIL_USER GMAIL_APP_PASSWORD --project-ref gvftvswyrevummbvyhxa
```

If `npx.cmd supabase secrets list --project-ref gvftvswyrevummbvyhxa` also shows `GMAIL_FROM`, unset it too. Then
revoke the app password in the Google account.

## Rollback

- **Functions:** redeploy each from the commit before this change (`git checkout <previous commit> -- supabase/functions/<name>`
  then the deploy command above). The old Gmail code needs the Gmail secrets, so roll back before deleting them.
- **`MAIL_PROVIDER=smtp` is NOT a way back to Gmail.** It switches the shared provider to Microsoft 365 (`SMTP_*`
  secrets). After this change no function can send through Gmail.
- **Workflow emails only:** set `WORKFLOW_EMAIL_ENABLED` to anything but `true` to stop them at once.
- **SQL:** run the matching `rollback-*.sql`. The functions keep working without the table or column (memory limits).
- **send-invitation-email:** once deleted, it can only come back by restoring the folder from git and deploying it;
  nothing calls it.

## Decisions

- The share dialogs still list every profile; the server refuses people outside the company (a narrower list is a
  front-end change for later).
- Limits are reserved before sending, so a failed send still counts. This is the safer choice against abuse.
- The contact confirmation goes only to the signed-in caller's verified email.
- Invite re-sends have no daily cap yet; `onboarding-email-sender` is not on the shared provider yet.
- Some code comments still mention Gmail, only to say it is refused.
- The workflow kill switch is off unless set: safer, but it must be set on deploy.
