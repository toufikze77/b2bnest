# Cleanup 1: paid templates retired, crypto wiped, every email on Resend (21 December 2026)

Nothing here has been deployed, applied or changed in production. Production was only read (row counts, table and
policy fingerprints, function lists) to write the guards. Every command below is for the owner to review and run.

## What changed

### A. Paid templates are no longer provided

- Deleted the `create-payment` Edge Function (its only job was the template purchase; nothing else calls it),
  `_shared/template-prices.ts`, and the `template_purchase` handling in `stripe-webhook` (subscriptions and AI credit
  top-ups are untouched).
- Front end: the checkout modal, Stripe checkout, payment method picker, buyer form and purchase status screen are
  gone. Template cards, the preview and search results say "Free" and "Download free". The price filter, price fields
  in the category pages and the paid "service" listings in `sampleTemplates.ts` are removed.
- Kept: the free workspace templates (Template Centre, `UseWorkspaceTemplateDialog`, AI template generation,
  `template_applications`, `template_events`, `user_document_templates`), `template_catalog` (0 rows, but the admin
  page and `workspaceTemplateService` use it for free and custom workspace templates), `documents` and
  `user_favorites` (the four category upload pages, the onboarding import and search read `documents`). A workspace
  template's `plan: 'premium'` means "included in the plan", not a sale.
- Tests: the purchase tests are deleted; `src/test/paidTemplatesRetired.test.ts` checks that no purchase path, price
  or "buy" wording comes back.

### B. Crypto wiped

- The crypto pages and code had already gone in earlier work. What was left: the generated types for the staking
  tables and `news_articles`, five entries in the data export list (`_shared/data-rights/tables.ts`), the unused
  `@paypal/paypal-js` package and the paid crypto "integration service" listing. All removed. Encryption code is kept.
- Gift cards, loyalty, coupons and referrals were checked for "wallet": none is a crypto wallet. Details in
  [crypto-audit.md](crypto-audit.md).
- `src/test/removedIntegrationsGuard.test.ts` now also stops crypto words, crypto packages and the dropped tables
  from coming back.

### C. Every email goes through Resend

- `_shared/mail-provider.ts` is Resend only. The mail-server code is deleted (`workflow-send-email/smtp.ts`,
  `probe.ts`, `smtp_test.ts`, `trial-email-sender/mime.ts`), along with `resolveSmtp`, `classifySmtpError`, the
  `MAIL_PROVIDER` switch and every `SMTP_*` read. Without `RESEND_API_KEY` each sender answers **503 "Email sending
  isn't set up on the server yet. Nothing was sent."** and never falls back to anything.
- `onboarding-email-sender` and `support-email-sender` now send through the shared provider:
  - the same outbox handling as before: accepted, failed (retried by the database with backoff) or uncertain (never
    resent automatically);
  - one `Idempotency-Key` per outbox row (`onboarding-<row id>`, `support-<row id>`, so one per ticket message);
  - sender `"B2BNEST on behalf of <company or support desk>" <notifications@b2bnest.online>`. There is no Reply-To,
    because the outbox row does not say which person acted. Replies to support belong in the portal;
  - links are built from `https://www.b2bnest.online` only. `APP_ORIGIN` and `SUPPORT_PORTAL_URL` are no longer read;
  - the abuse/contact footer on invitations and on staff replies and status changes (not on the automatic
    acknowledgement, which no person sent).
- Invitation daily cap: at most `INVITE_EMAIL_DAILY_CAP` invitation emails per company per 24 hours (default 20),
  counted in `public.email_send_log` (kind `invite_email`). Until that table can hold invitation rows, a smaller
  per-instance count in memory is used. A row over the cap is finished as `failed` with reason `daily_cap`, so the
  database retries it with backoff. The outbox allows 5 attempts, so a busy company's extra invitations can run out
  of attempts and need sending again.
- `workflow-send-email`: the admin "Check email connection" now only reports whether Resend is set up. No mail
  server is contacted and no email is sent.
- `send-document-email`, `trial-email-sender`, `ai-spend-check`, `send-contact-email`, `send-task-notification`,
  `share-project` and `share-task` no longer carry an SMTP option. The AI spend admin card no longer has an "SMTP is
  not set up" message (production has no stored rows using it).
- `src/test/resendMail.test.ts` is now also the guard: no `smtp`, `nodemailer`, `denomailer`, `connectTls`,
  `office365.com`, `MAIL_PROVIDER` or Gmail sending setting anywhere in `supabase/functions`, `src`, `scripts`,
  `index.html`, `supabase/config.toml` or `package.json`, outside the tests and one allow-listed comment.
- **Privacy Policy wording changed** (Information sharing): emails our service sends are delivered by Resend, which
  receives the recipient's address and the email; sign-up and password-reset emails are sent by Supabase. "Last
  updated" is now 21 December 2026. Microsoft stays where it is still used (Outlook Calendar). There is no separate
  policy change log in the app, so nothing else needed updating.

### Grep report (every hit, and what happened to it)

| Where | Hit | Outcome |
|---|---|---|
| `_shared/mail-provider.ts` | SMTP provider, `MAIL_PROVIDER`, mail-server imports | Removed. Resend only |
| `_shared/share-email-deps.ts`, `send-contact-email`, `send-task-notification`, `trial-email-sender`, `ai-spend-check`, `workflow-send-email/index.ts` | `{ smtpSend: sendSmtp }` | Removed |
| `send-document-email` | `sendSmtp`, `SmtpConfig`, `describeFailure` | Removed. Resend only |
| `onboarding-email-sender`, `support-email-sender` | `smtpOnly`, `resolveSmtp`, `sendSmtp`, `SmtpStageError` | Rewritten on the shared provider |
| `workflow-send-email/smtp.ts`, `probe.ts`, `smtp_test.ts`, `trial-email-sender/mime.ts` | the mail-server client (`connectTls`, `smtp.office365.com`) | Deleted |
| `workflow-send-email/handler.ts`, `request.ts`, `test_deps.ts` | `resolveSmtp`, `classifySmtpError`, `SMTP_USER` | Removed; tests use a fake Resend |
| `src/components/workflows/EmailConnectionCheck.tsx` | "SMTP code", "signs in to the mail server" | Now "is Resend set up" |
| `src/lib/workflowGuide.ts` | troubleshooting rows quoting mail-server errors | Now quote the Resend errors |
| `src/lib/aiSpend.ts` | `smtp_not_configured` label | Removed (0 stored rows) |
| `EmailDocumentDialog.tsx`, `documentEmail.ts`, `scripts/flatten-function.mjs` | comments naming `SMTP_FROM` or `smtp.ts` | Reworded |
| `oauth-gmail-init`, `oauth-gmail-callback`, `sync-note-to-email` | `GMAIL_CLIENT_ID` / `GMAIL_CLIENT_SECRET`, Gmail API | **Kept, owner decision 4.** Note Pro saves a draft in the person's own Gmail; it never sends for B2BNEST |
| `send-2fa-email` | Resend through `npm:resend` | Already Resend. Left as it is (its sender line is the one the shared module reuses) |
| `sync-note-to-email` (Outlook) | Microsoft Graph draft | Kept: a draft in the person's own mailbox, not B2BNEST mail |
| `public-work-request`, `ai-assistant`, `business-insights` | none (no mail sending) | Nothing to do |

## SQL to approve (in this order, each once, in the SQL editor)

Every file stops with an error, changing nothing, if production differs from what was checked on 21 December 2026.
Each has a rollback. `bash docs/cleanup-1/run-test.sh` runs them all on a disposable local Postgres and prints the
totals: **50 PASS, 0 FAIL**.

1. `docs/security-2/proposal-email-send-log.sql` (from security batch 2, if not yet applied), then
   [proposal-invite-cap.sql](proposal-invite-cap.sql): lets `email_send_log` hold `invite_email` rows with no person
   (every other kind still needs one). Rollback: [rollback-invite-cap.sql](rollback-invite-cap.sql) (deletes only the
   invitation counts).
2. [proposal-templates.sql](proposal-templates.sql), **after the new front end is live**: drops `user_documents`
   (0 rows) and `documents.price` (no priced rows), and replaces the documents read policy with one that gives exactly
   the same readers (own, super admin, or public). Supersedes `docs/security-1/proposal-user-documents.sql` (deleted).
   Rollback: [rollback-templates.sql](rollback-templates.sql).
3. [proposal-crypto.sql](proposal-crypto.sql): drops the 6 staking tables, `news_articles` (7,388 rows),
   `get_user_staking_tier` and `preview_user_emissions`. Supersedes `docs/security-1/proposal-news-articles.sql`
   (deleted). Rollback: [rollback-crypto.sql](rollback-crypto.sql) recreates them **empty**: it cannot bring rows
   back. If you might want them, export first (below).

### Optional: export the crypto data before step 3

Run from your own computer with the database connection string from the dashboard (Project Settings, Database) in
`DB_URL`. Do not paste the string into a file or chat.

```bash
for t in staking_tiers user_stakes staking_reward_pools staking_rewards staking_transactions staking_wallet_links news_articles; do
  psql "$DB_URL" -c "\copy public.$t TO '$t.csv' CSV HEADER"
done
```

To restore after the rollback: `psql "$DB_URL" -c "\copy public.<table> FROM '<table>.csv' CSV HEADER"`, parent tables
first (`staking_tiers`, `staking_reward_pools`, then the others). `user_stakes` holds 4 rows from 21 April 2026 that
point at real accounts.

## Deploy order and commands

1. Merge the PR so Vercel publishes the new front end (no purchase UI, new connection check, new Privacy Policy).
2. Set the Resend secret check: `RESEND_API_KEY` must already be set (it is used today). Optional:
   `supabase secrets set INVITE_EMAIL_DAILY_CAP=20 --project-ref gvftvswyrevummbvyhxa` (20 is the default anyway).
3. Deploy the changed functions. Every one has its `verify_jwt` in `supabase/config.toml`, so no `--no-verify-jwt`
   flag is needed:

```bash
P=gvftvswyrevummbvyhxa
for f in onboarding-email-sender support-email-sender send-document-email trial-email-sender ai-spend-check \
         workflow-send-email send-contact-email send-task-notification share-project share-task \
         stripe-webhook data-export account-delete company-close; do
  supabase functions deploy "$f" --project-ref "$P" --use-api
done
```

   `stripe-webhook`: template purchase removed. `data-export`, `account-delete`, `company-close`: the dropped tables
   left the data rights list, so deploy these **before** step 4's crypto SQL (otherwise they would ask for tables that
   no longer exist).
4. Apply the SQL above.
5. Delete the retired live functions (none is in the repo; `create-payment` was the template purchase):

```bash
for f in create-coinbase-charge slack-commands slack-interactions oauth-slack create-sumup-checkout \
         generate-directory-data twitter-feed send-2fa-code send-invitation-email create-payment; do
  supabase functions delete "$f" --project-ref "$P"
done
```

   Check each now answers 404:

```bash
for f in create-coinbase-charge slack-commands slack-interactions oauth-slack create-sumup-checkout \
         generate-directory-data twitter-feed send-2fa-code send-invitation-email create-payment; do
  printf '%s ' "$f"; curl -s -o /dev/null -w '%{http_code}\n' -X OPTIONS "https://$P.supabase.co/functions/v1/$f"
done
```

6. Unset the retired secrets (each command is safe to run if the secret is not there):

```bash
supabase secrets unset --project-ref "$P" COINBASE_COMMERCE_API_KEY \
  SLACK_CLIENT_ID SLACK_CLIENT_SECRET SLACK_SIGNING_SECRET SLACK_BOT_TOKEN \
  SUMUP_API_KEY \
  GMAIL_USER GMAIL_APP_PASSWORD GMAIL_FROM \
  SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASSWORD SMTP_FROM MAIL_PROVIDER APP_ORIGIN SUPPORT_PORTAL_URL
supabase secrets list --project-ref "$P"   # names only; check nothing starting COINBASE_, SLACK_, SUMUP_, SMTP_ is left
```

   The Coinbase, Slack and SumUp names above are the ones the removed code read (from git history); `secrets list`
   shows any other `COINBASE_*`, `SLACK_*` or `SUMUP_*` name to add. `GMAIL_CLIENT_ID` and `GMAIL_CLIENT_SECRET` are **not** in the list: see owner decision 4.
7. Microsoft 365, for `notifications@b2bnest.online` (Microsoft 365 admin centre, Users, that mailbox):
   - Mail, Manage email apps: turn **Authenticated SMTP** off;
   - reset its password and do not store the new one anywhere B2BNEST reads;
   - require multi-factor sign-in for it;
   - keep the mailbox for receiving only (replies to notifications still arrive there).

   Before this, check owner decision 2 (Supabase Auth emails).

### The `onboarding-email-sender` display name

Its dashboard display name is currently a personal email address instead of the function's name. `supabase/config.toml`
does not set a name (it only holds `verify_jwt`), so the repo is not the cause. Fix either way:

- in the dashboard: Edge Functions, `onboarding-email-sender`, Details, set the name to `onboarding-email-sender`; or
- redeploy with the CLI (step 3), then check `supabase functions list --project-ref "$P"`. If the name still shows
  the address, use the dashboard option: the CLI may keep an existing name.

## Manual test list (after deploying, with your own test accounts only)

1. **Invite**: as a company admin, invite a test address you own. Within one run of the scheduled job the email
   arrives from "B2BNEST on behalf of <company>" <notifications@b2bnest.online>, the link starts with
   `https://www.b2bnest.online/join?token=`, and the footer names info@b2bnest.online.
2. **Invite cap**: with `INVITE_EMAIL_DAILY_CAP=2`, invite three addresses; the third outbox row shows `failed` with
   `daily_cap`. Set the cap back afterwards.
3. **Support reply**: as staff, reply publicly to a test ticket. The customer gets "B2BNEST on behalf of <support
   desk>", a link to `https://www.b2bnest.online/support/portal?org=…&ticket=…`, no reply text, and the footer.
4. **Workflow email**: run a workflow with one email step to yourself. It arrives with Reply-To set to your account
   email. The admin "Check email connection" says Resend is set up and sends nothing.
5. **Quote**: email a quote PDF to your own address from the quotes page. It arrives with the PDF attached and
   Reply-To set to your account email.
6. **Not set up**: not in production. Locally, without `RESEND_API_KEY`, each sender answers 503 "Email sending isn't
   set up on the server yet. Nothing was sent." (covered by the Deno tests).
7. **Templates**: the Template Centre shows "Free" everywhere, there is no Buy or price, and a free workspace template
   still applies.

## Rollback

| Change | How to undo |
|---|---|
| Front end | Revert the PR in GitHub; Vercel republishes |
| Changed functions | Revert the PR, then redeploy the same list (step 3) from `main` |
| `proposal-invite-cap.sql` | `rollback-invite-cap.sql` (invitation counts deleted; the sender falls back to the in-memory count) |
| `proposal-templates.sql` | `rollback-templates.sql` (empty `user_documents`, `price` back as the last column, old policy) |
| `proposal-crypto.sql` | `rollback-crypto.sql` recreates empty tables and functions; rows only from your CSV export |
| Deleted live functions | Not restorable from this repo: the code was removed in earlier PRs. Recover from git history if ever needed |
| Unset secrets | `supabase secrets set NAME=value`, using the value from where you keep it (not from B2BNEST) |
| Microsoft 365 changes | Turn Authenticated SMTP back on in the admin centre (nothing in B2BNEST uses it any more) |

## Owner decisions

1. **support@ in Resend**: system mail comes from `notifications@b2bnest.online`, which Resend already sends for. Is
   `support@b2bnest.online` verified in Resend? I did not assume it. If yes and you want support emails from it, it
   is a one-line change in `_shared/outbox-mail.ts` for the support sender.
2. **Supabase Auth emails** (sign-up confirmation, password reset): I could not check whether Supabase Auth uses
   custom SMTP with the Microsoft 365 mailbox (Authentication, Emails, SMTP settings in the dashboard). If it does,
   switch it to Resend's SMTP (Resend's dashboard shows the settings) **before** turning Authenticated SMTP off, or
   sign-up emails will stop.
3. **The pending crypto payment**: `payments` has one pending row for "Merchants Cryptocurrency Integration Service"
   (plus 7 other pending rows, none a template purchase). Kept, because deleting payment records is your call.
4. **Note Pro Gmail drafts**: `oauth-gmail-init`, `oauth-gmail-callback` and `sync-note-to-email` save a draft in the
   person's own Gmail (and Outlook) mailbox. They never send for B2BNEST, so they are kept, and `GMAIL_CLIENT_ID` /
   `GMAIL_CLIENT_SECRET` must stay set for them (unless `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` are set, which they
   fall back to). Nobody has connected Gmail or Outlook in production. Retire them in a later PR if you prefer.
5. **`template_catalog`**: kept (0 rows, but the admin templates page writes to it for free workspace templates).
