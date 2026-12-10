# Visitor leads and the AI spend alert

Status: **prepared, not applied.** Nothing here has been run against production.

## What it does

### Part A: visitor leads

- Before the first AI answer in the public help widget, a visitor gives a name and an email address.
  - The name is trimmed and must be 1 to 80 characters.
  - The email is lower-cased, checked for format and must be at most 254 characters.
- A separate, optional marketing box starts unticked: "Email me product news and offers. You can unsubscribe at any time."
- One row is kept per email address in `public_leads`. It records:
  - the marketing choice, with the consent text version (`lead-form-v1`), the time, the page and the language (`en-GB`);
  - the first question asked (no later questions, and no answers).
- A tick gives consent. Leaving the box unticked later never removes a consent already given.
  - Consent ends only by unsubscribing, or when an admin marks the lead "do not contact".
- A lead without consent may be contacted only about their own question. The admin list says this on each such row.
- Spam controls:
  - a hidden honeypot field;
  - at most 10 leads per IP address a day and 300 in total a day.
  - The IP limit uses the same hashed counters as the public AI help, so no raw IP address is stored.
  - The disposable-domain list was **skipped**.
- Names and emails are never sent to OpenAI or to any other third party. The Edge Function sends OpenAI only the question.
- Unsubscribing:
  - Each lead has a random token (`ld_` followed by 64 hex characters).
  - `/unsubscribe?token=ld_…` asks the visitor to confirm, then calls `lead_unsubscribe`. That sets `marketing_consent = false` and `unsubscribed_at`.
  - The answer is the same for any token, so the page reveals nothing.
  - **This PR sends no marketing email.**
- Retention: 24 months after the last contact (last seen or last contacted), set by `public_leads_retention_months()`.
  - `public_leads_purge()` runs on every new lead and once a day from pg_cron.
- "Became a customer": a lead whose email matches a user account is shown as a customer when an admin reads the list. The records are never merged.

**Admin pages**
- `/admin` has a Leads card: total, last 7 days, with consent, unsubscribed, became customers.
- `/admin/leads` has:
  - search and filters;
  - status (new, contacted, customer, do not contact);
  - delete, with a confirm step and an audit row;
  - two CSV exports, each audited:
    - "marketing list": consenting leads only, never "do not contact";
    - "all enquiries".
  - CSV cells that start with `=`, `+`, `-` or `@` are neutralised.

### Part B: AI spend

- Ledger coverage:
  - ai-assistant and generate-legal-document already wrote `usage` rows with cost.
  - **business-insights** recorded nothing. It now records its usage (`business_insights`).
  - The **public AI help** now records its usage (`public_help`, with no user).
  - **generate-template** calls `ai_reserve_generation` and `ai_record_provider_call`. Those functions do not exist in production (read on 10 Dec 2026), so it records nothing. That is not fixed here: it needs those functions applied first.
- `ai_spend_monthly` (view) sums cost by month.
- `ai_spend_month(month)` returns, for the calendar month in Europe/London:
  - US dollar micros, converted to GBP at the admin-set `gbp_per_usd` (default 0.80, labelled an estimate);
  - calls, by feature.
- Settings (`ai_spend_settings`, one row), changed in `/admin/ai`, validated and audited:
  - threshold (default £50);
  - warning at 80%;
  - alert email (shown masked; the address is not written to the audit log);
  - optional automatic pause of the public help at 100% (off by default).
- `/admin` and `/admin/ai` show a spend card: spend, percent, a bar, calls, features and last updated.
  - The banner is amber at the warning level and red at or over the limit.
- Alert emails come from the new Edge Function `ai-spend-check`, which pg_cron runs every 30 minutes.
  - It sends at most one email at 80% and one at 100% each month (`ai_spend_alerts`, keyed by month and level).
  - Each email uses the existing SMTP code.
  - A row is marked sent only after the mail server accepted the message.
  - A failure is recorded and retried on the next run, and the banner shows whatever happens to email.
  - When the limit is reached first, an unsent warning is superseded, so only the 100% email goes.

## Files

| File | Purpose |
| --- | --- |
| `proposal.sql` | Tables, view, functions and grants. Apply after `docs/public-ai-help/proposal.sql`. |
| `rollback.sql` | Undoes the proposal (and the two jobs). |
| `schedule.sql` | The two pg_cron jobs. Apply last. |
| `fixture.sql`, `test.sql`, `run-test.sh` | The local test (`PG_RUN_USER=postgres bash docs/leads-ai-spend/run-test.sh`). |

## Order for the owner

1. Apply `docs/public-ai-help/proposal.sql` if it is not applied yet. This proposal refuses to run without it.
2. Apply `proposal.sql`.
3. Deploy the Edge Functions:
   - `public-help-ai` (verify_jwt false, as before);
   - `business-insights` (verify_jwt false, unchanged);
   - `ai-spend-check` (verify_jwt false; it checks its own secret header).
4. Create a random secret of at least 32 characters. Store it in two places:
   - as the Edge Function secret `AI_SPEND_CRON_SECRET`;
   - in Vault, named `ai_spend_cron_secret`.
5. Apply `schedule.sql`.
6. In `/admin/ai`, type the alert email address and save.
