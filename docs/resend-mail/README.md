# Document, trial and AI spend emails through Resend

Status: **code only. Nothing is deployed, no SQL, and no secret was changed.**

## Why

`send-document-email` sent invoices and quotes through the Microsoft 365 mailbox over SMTP. It failed in three ways:

- **7 Nov 2026:** it timed out.
- **9 Dec 2026:** SMTP 535 (the Microsoft licence had expired).
- **21 Dec 2026:** it timed out again after 20 seconds ("No answer from the mail server in time"). The user could not tell
  whether the invoice had gone.

Resend is already in use for the two-step sign-in codes (`send-2fa-email`), and the domain b2bnest.online has DKIM and SPF
verified (23 Nov 2026). Resend answers straight away with an id or an error, so "may or may not have been sent" becomes rare.

## What changed

The three senders below now send through one small module, `supabase/functions/_shared/mail-provider.ts`, which has two
providers:

- **`resendProvider`:** `fetch` to `https://api.resend.com/emails`.
  - It sends from, to, subject, html, text, reply_to, headers and attachments (the PDF as base64).
  - It sends an `Idempotency-Key` header. `npm:resend@2.0.0` has no option for that header; only much later versions do.
- **`smtpProvider`:** the existing SMTP code, unchanged (`sendSmtp`, `buildMixedMessage`, `buildAlternativeMessage`,
  `buildMessage`).

**Which provider is used:**

| `MAIL_PROVIDER` | `RESEND_API_KEY` | Provider |
| --- | --- | --- |
| `resend` | set | Resend |
| `resend` | not set | **none**: "not configured", nothing is sent |
| `smtp` | any | Microsoft 365 SMTP (`SMTP_*`; never the old Gmail settings) |
| not set (or anything else) | set | Resend |
| not set (or anything else) | not set | Microsoft 365 SMTP |

There is **no automatic fallback** from one provider to the other. After an "uncertain" result, a second provider could
deliver a second copy. To switch, change the secret; no code change is needed.

**Results.** The rules are the same as before:

| Provider's answer | Result | Stored reply |
| --- | --- | --- |
| Resend returns an id | `accepted_by_provider` | `resend:<id>` |
| Resend 401 or 403 (key or sending domain) | `failed`, nothing sent | `resend:401 invalid_api_key` |
| Resend 400 or 422 (recipient or content) | `failed`, nothing sent | `resend:422 validation_error` |
| Resend 429 (too many requests) | `failed`, nothing sent; retry later | `resend:429 rate_limit_exceeded` |
| Resend 5xx | `failed`, nothing sent | `resend:500 internal_server_error` |
| Resend 409 (this idempotency key was already used) | `uncertain` | `resend:409 …` |
| No answer within **25 seconds** (was 20), or the connection lost after the request left | `uncertain` | `resend: no answer in time` |
| SMTP | exactly as before (`describeFailure`) | the cleaned server reply |

**What is never stored or logged:** the API key, the email body, the PDF, a full email address, or Resend's error message
(it can repeat the recipient). Only the HTTP status and Resend's error name are kept.

### `send-document-email` (invoice or quote to the customer)

- **Unchanged:**
  - the recipient is the document's `client_email`, read as the caller;
  - `DOCUMENT_EMAIL_ENABLED` and `DOCUMENT_EMAIL_ALLOWED_USERS`;
  - email verification, the daily limits, the demo read-only guard, CORS, and `document_email_log`.
- **From:** `"B2BNEST on behalf of <business>" <notifications@b2bnest.online>` with Resend. This is the same display name as
  before, and the address is the verified sender from `send-2fa-email`. With SMTP it is still the `SMTP_FROM` (else
  `SMTP_USER`) address. The Phase 10 README records that as the same address.
- **Reply-To:** the signed-in owner's email, as before.
- **Idempotency:**
  - The browser sends a random `attempt_id` with each send. It reuses that id only to retry a send whose outcome was
    unknown, and starts a new one after any clear answer.
  - The server makes one when none is sent.
  - Resend gets `Idempotency-Key: doc-<document id>-<attempt id>`. A retry with the same key within Resend's window
    returns the first email instead of sending a second. People are still told to check before retrying.
  - The attempt id is stored in the log row's `provider_reply` (`… attempt=<id>`).
- **No schema change:** `document_email_log` needs no new column. The provider shows in `provider_reply` (`resend:` …),
  so there is no `proposal.sql`.
- The admin GET answer (`sender`) now shows the Resend sender address when Resend is in use.

### `trial-email-sender` (trial lifecycle emails)

- **Unchanged:** the same templates, claim and finish RPCs, and unsubscribe token.
- **List-Unsubscribe:** still sent, as a header (`List-Unsubscribe: <https://www.b2bnest.online/unsubscribe?token=…>`).
- **From:** `B2BNEST <notifications@b2bnest.online>` with Resend; `SMTP_FROM` with SMTP, as before. No Reply-To, as before.
- **Pacing:**
  - Emails go one at a time, with a 0.6-second pause between them (Resend's default limit is about 2 requests a second).
  - After a 429 the pause is 1.5 seconds longer, and that row is `failed`, so the database retries it later with backoff.
    It is never marked sent.
- **Rules:**
  - A row is marked sent only after the provider accepted it.
  - "Uncertain" is never resent automatically, as before.
  - Idempotency key: `trial-<row id>-<attempt number>`.

### `ai-spend-check` (the 80% and 100% alert)

- **Sending:**
  - The alert still goes only to the address saved in `ai_spend_settings`.
  - It is marked sent only after the provider accepted it. Otherwise it is "failed" and retried on the next run.
  - From: `B2BNEST <notifications@b2bnest.online>` with Resend; `SMTP_FROM` with SMTP, as before.
  - Idempotency key: `ai-spend-<month>-<level>`.
- **New failure codes** (shown on `/admin/ai`):
  - `resend_not_configured`;
  - `resend_auth_rejected`;
  - `rate_limited`;
  - `send_uncertain`;
  - `smtp_not_configured` and `send_failed` stay as before.

## Secrets

| Secret | State |
| --- | --- |
| `RESEND_API_KEY` | **Already exists** (used by `send-2fa-email`). With it set and `MAIL_PROVIDER` unset, these three functions switch to Resend as soon as they are deployed. |
| `MAIL_PROVIDER` | Optional. `resend` or `smtp`. Unset means Resend when `RESEND_API_KEY` is set. |
| `SMTP_*` | Unchanged. Still needed by the other senders, and for `MAIL_PROVIDER=smtp`. |

## Deploy

`supabase/config.toml` already has the right `verify_jwt` for all three, so no `--no-verify-jwt` flag is needed:

| Function | `verify_jwt` in config.toml |
| --- | --- |
| `send-document-email` | true |
| `trial-email-sender` | true |
| `ai-spend-check` | false |

```
npx.cmd supabase functions deploy send-document-email --project-ref gvftvswyrevummbvyhxa --use-api
npx.cmd supabase functions deploy trial-email-sender --project-ref gvftvswyrevummbvyhxa --use-api
npx.cmd supabase functions deploy ai-spend-check --project-ref gvftvswyrevummbvyhxa --use-api
```

## Rollback

Set `MAIL_PROVIDER=smtp`:

```
npx.cmd supabase secrets set MAIL_PROVIDER=smtp --project-ref gvftvswyrevummbvyhxa
```

All three go back to the Microsoft 365 mailbox, with the same messages as before. To return to Resend, remove the secret
(`npx.cmd supabase secrets unset MAIL_PROVIDER`) or set it to `resend`.

## Test after deploying (no customer emails)

1. Create a test invoice whose customer email is your own address. Email it. You should see the green "accepted" message.
   In the Resend dashboard, the email appears with the PDF attached and the business display name.
2. In `document_email_log`, the row should have `provider_reply` `resend:<id> attempt=<uuid>`.
3. Trial and spend emails: leave them to their schedules, or test with your own account only.

## Privacy policy and sub-processors (checked; nothing edited)

- **The live page** (`src/pages/PrivacyPolicy.tsx`) does not name Resend, nor Microsoft 365, as an email provider. It says
  "We share information with service providers who help us run the platform, only as needed for the feature you use"
  and names only Supabase and Stripe.
- **The unpublished draft processor table** (`docs/hmrc-p7/privacy-wording.md`) already lists "Resend: sending emails
  (two-step codes, documents, onboarding, support)". It was held back until the owner confirms which providers are live
  and that a data processing agreement is in place.
- **Resend already handles the sign-in codes,** so naming it is not new, but with this change it will also carry the
  invoices and quotes (with the PDF) sent to customers' own clients.
- **For the owner to decide:** whether to publish Resend in the policy, and whether the transfer outside the UK needs
  wording.

## Other SMTP senders (not changed; possible follow-up)

These six still send through the Microsoft 365 mailbox over SMTP (checked in each `index.ts`):

- `workflow-send-email`
- `onboarding-email-sender`
- `support-email-sender`
- `send-contact-email`
- `send-invitation-email` (removed on 21 Dec 2026, docs/security-2)
- `send-task-notification`

They could move to `_shared/mail-provider.ts` the same way. `send-2fa-email` already uses Resend and was not changed.
Supabase Auth emails are not affected.

Note: the draft processor table says Resend sends "onboarding" and "support" emails. Today those go over SMTP, so that
line needs correcting before it is published.
