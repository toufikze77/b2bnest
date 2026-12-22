# Security batch 1 (21 Dec 2026)

> **Superseded on 21 Dec 2026 by `docs/cleanup-1/`.** Paid templates are retired and the crypto data is wiped, so the
> SQL in this folder is no longer needed and was removed (none of it had been applied): `proposal-user-documents.sql`
> is replaced by `docs/cleanup-1/proposal-templates.sql` (which drops `user_documents` instead of tightening it), and
> `proposal-news-articles.sql` by `docs/cleanup-1/proposal-crypto.sql`. Their rollbacks, `fixture.sql`, `test.sql` and
> `run-test.sh` went with them. The `create-payment` deploy below no longer applies: the function is deleted. The rest
> of this file is kept as the record of what batch 1 found.


Three high-severity fixes in one change:

1. one-off template payments: the server now sets the price;
2. crypto: the last Coinbase code is removed;
3. Slack and other dead integrations are removed, and every integration is audited.

**Nothing here has been deployed, applied or deleted.** The owner's assistant reviews and applies each part after
approval, in the order below. Stripe is live, so follow the order exactly.

## 1. What changed

### 1a. `create-payment`: the server sets the price (critical)

Before: the browser sent `amount`, `currency` and `itemName`, and the function charged whatever it was sent. Anyone
could buy any template for 1p.

Now:

- The browser sends only `{ template_id, buyerInfo }`.
- A request that contains `amount`, `currency`, `itemName`, `price` or `unit_amount` is refused with 400
  `price_set_by_server`.
- The price comes from the server:
  - built-in templates: `supabase/functions/_shared/template-prices.ts`, a copy of the prices in
    `src/data/sampleTemplates.ts`. The test `src/test/templatePricesCopy.test.ts` fails if the two differ, so they stay
    in step;
  - catalogue templates: the published `template_catalog` row, read with the service role.
- These are refused:
  - an unknown template: 404 `unknown_template`;
  - a free template: 400 `free_template`;
  - a price below 50p or above £10,000: 400 `invalid_price`.
- The item name comes from the server. The currency is always GBP.
- A person whose plan already includes templates (owner, subscribed or on trial) is never charged. They get
  "Included in your plan" and the download.
- A suspended account is refused (403). If the access check fails, nothing is charged (503).
- These guards are kept:
  - demo accounts are read-only;
  - the verified-customer check;
  - CORS narrowing;
  - the `payments` row, which now holds the server's amount.
- The Stripe session carries `client_reference_id` (the user id) and metadata `type`, `template_id` and `user_id`.

### 1b. The purchase is recorded by `stripe-webhook`, not the browser

What was found:

- **Every `user_documents` insert:** the only one was `addPurchase` in `src/services/userDocumentService.ts`, called by
  `TemplateCard` after payment. No database function, trigger or Edge Function writes the table. The table has 0 rows
  in production.
- `addPurchase` could never work for the templates on sale. Their ids are `'1'` to `'19'`, but
  `user_documents.document_id` is a uuid that must point at a row in `documents`, and `documents` has 0 rows.
- The browser could also give itself any document for free, because the INSERT policy only checked
  `auth.uid() = user_id`.

What changed:

- On a verified `checkout.session.completed` (or `async_payment_succeeded`) with `metadata.type = template_purchase`,
  the webhook:
  - checks the session is paid, the metadata `user_id` matches `client_reference_id`, a `template_id` is present and
    the currency is GBP;
  - marks the `payments` row `completed`, with `template_id` and `user_id` in its metadata. That row is the purchase
    record;
  - also writes `user_documents`, only when the template is a real `documents` row. It does this once, whatever
    Stripe retries.
- The browser no longer inserts anything. `addPurchase` and `updateDownloadCount` are removed.
- After payment, the success page checks the person's own `payments` row every 2 seconds, up to 6 times:
  - once it is completed, it shows a Download button;
  - if it is still pending, it says: "Your payment went through, but we have not finished recording your purchase
    yet. This can take a minute. Refresh this page in a moment, or contact support with the transaction ID below."

The SQL proposal `proposal-user-documents.sql` removes the client INSERT and UPDATE policies. Nothing else needs them:
the guard in the file stops if any database function inserts into the table.

### 1d. Is paid template content protected? No.

Plainly:

- The built-in "paid" templates have no protected file. The download is a generic PDF or CSV that the browser builds
  from the template's title, description and tags (`src/lib/templateGenerator.ts`).
- The title, description, tags and price are in the public JavaScript bundle. Anyone, signed in or not, can read them.
  Someone who reads the code can build the same file without paying.
- There is no `public/templates` folder and no Storage bucket of paid files.
- `template_catalog` (0 rows today) holds workspace templates. A published row can be read by everyone, signed in or
  not.

So the fix above stops people **paying the wrong amount**. It does not stop people **getting the content without
paying**. There is no redesign in this batch. The options for the owner:

- **(a) Accept it.** The content is generic and the price is for convenience.
- **(b) Protect it.** Move real files into a private Storage bucket. A server function issues a short-lived signed
  link only after it finds a completed `payments` row for that person and template.
- **(c) Stop selling the templates and "services"** (ids 10 and 12 to 19 are services priced £199 to £4,999.99).
- **(d) Restrict `template_catalog`** so only signed-in people can read it, if paid catalogue rows are planned.

### 2. Crypto removed (critical)

- `supabase/functions/create-coinbase-charge/` and its `config.toml` entry are deleted.
- References are updated in:
  - `src/test/edgeFunctions.test.ts`;
  - `_shared/cors_batch_a_test.ts`;
  - `_shared/demo-guard_test.ts`;
  - `docs/demo-readonly/README.md`;
  - `docs/hmrc-p7d/README.md`;
  - `roadmap.md`.
- The old audit notes (`docs/audit-and-fix-2026-10-16.md`, `docs/crypto-retirement-2026-09-30.md`) were not rewritten.
  Each has a new last line saying the function was removed on 21 Dec 2026.
- `src/components/checkout/PayPalCheckout.tsx` (imported by nothing) is deleted.

**Repo-wide search** for crypto, Coinbase, Solana, Web3, wallet, token-sale, presale and "Pay with Crypto". What is
left, and why:

- **Coinbase:** only the removal notes (in docs and in comments in two test files) and the guard test.
- **Solana, Web3, token-sale, presale, "Pay with Crypto":** none in `src`, `public` or `supabase/functions`.
- **"wallet":** only the `Wallet` icon on the admin revenue tile, and the old `staking_wallet_links` migration and
  schema baseline (history, not rewritten).
- **"crypto":** only `crypto.randomUUID()` and `crypto.subtle` (the Web Crypto API), and the crypto-retirement notes.
- **Production:** `staking_rewards`, `staking_transactions`, `staking_wallet_links` (0 rows), `user_stakes` (4 rows) and
  the function `get_user_staking_tier`. Only "Download my data" reads them (their types are still in the generated
  `types.ts`, which is not edited by hand). Left as a decision for the owner (see
  below).
- **`news_articles`:** 7,388 rows of old crypto news. No function, view, cron job, foreign key or app code uses it.
  `proposal-news-articles.sql` drops it.

### 3. Slack and dead integrations (high)

Removed:

- `supabase/functions/slack-commands/` and `slack-interactions/`, with their tests and list entries;
- `oauth-slack` has no source in the repo (live only), so it is in the delete list below;
- all front-end Slack code and wording:
  - `ConnectionModal.tsx` and `useOAuthConnect.tsx`: the Slack entry and type;
  - `helpAssistant.ts`: the "slack" keyword;
  - `ProjectManagement.tsx`: the automation action `'slack'` is now `'in_app'`;
  - `BusinessTools.tsx`: the description is now "Connect your Google, Outlook or iCloud calendar";
  - `shared/token-refresh.ts`: `'slack'` removed from the provider type.

There is no Slack route in the router and no Slack callback in `public/`.

**Privacy Policy wording changed** (`src/pages/PrivacyPolicy.tsx`):

- before: "(for example Google, Microsoft or Slack)"
- after: "(for example Google or Microsoft)"

Nothing else in the legal text changed. Slack was never offered, so the new sentence is accurate.

Every other integration is audited in [integrations-audit.md](integrations-audit.md). Only what is clearly dead was
removed. Anything still reachable, or hidden "for now" on purpose, is left as a decision for the owner.

## 2. SQL files to approve

Neither file has been applied. Each runs in one transaction and first checks that production still looks exactly as it
did on 21 Dec 2026. If it does not, it stops and changes nothing.

| File | What it does | Rollback |
|---|---|---|
| `proposal-user-documents.sql` | Drops the "Users can insert their own purchases" and "Users can update their own purchases" policies. Revokes INSERT and UPDATE on `user_documents` from `anon` and `authenticated`. Reading your own purchases is unchanged. | `rollback-user-documents.sql` |
| `proposal-news-articles.sql` | Drops the unused `news_articles` table and its policies. | `rollback-news-articles.sql` recreates the **empty** table exactly as production has it. |

**The rows in `news_articles` are not kept by the rollback.** If the owner wants a copy of the 7,388 old crypto news
rows, export the table from the Supabase dashboard before applying.

The `user_documents` UPDATE policy is dropped as well, because nothing in the app updates the table any more
(`updateDownloadCount` is removed). If the owner prefers to keep it, delete those lines from the proposal before
applying (decision below).

**Test:** both proposals and both rollbacks are tested on a disposable local Postgres built from production's shape:

```bash
PG_RUN_USER=postgres bash docs/security-1/run-test.sh
```

Result: 30 PASS, 0 FAIL.

## 3. Deploy order

Run from the repo root on Windows, after the PR is merged:

1. Deploy the two functions together:

   ```powershell
   npx.cmd supabase functions deploy create-payment --project-ref gvftvswyrevummbvyhxa --use-api
   npx.cmd supabase functions deploy stripe-webhook --project-ref gvftvswyrevummbvyhxa --use-api
   ```

   Both keep `verify_jwt = false` from `supabase/config.toml`. `stripe-webhook` checks the Stripe signature itself, and
   `create-payment` checks the sign-in itself.

2. **Straight after**, publish the front end.

   Between steps 1 and 2, the old checkout page still sends `amount`. The new function refuses that with 400, so for
   those minutes nobody can buy a template, but nobody is charged the wrong amount. Do the two steps back to back.

3. Apply `proposal-user-documents.sql` (SQL editor), after the front end is live. The old page used the INSERT policy,
   and the new page does not.

4. Apply `proposal-news-articles.sql` whenever approved. It does not depend on the deploy.

5. Delete the live functions and unset the secrets (sections 4 and 5).

**Check after deploying** (all should hold):

- Signed in as a person without a plan, buy the cheapest template. Stripe shows the server's price and title in GBP.
- After paying, the success page shows Download within a few seconds.
- In `payments`, the row is `completed`, and its metadata has `template_id` and `user_id`.
- Signed in as an owner or subscriber, the same button says "Included in your plan" and opens no Stripe page.

## 4. Functions to delete

Each command deletes one live function. None of these has a caller in the app.

**Removed in this change:**

```powershell
npx.cmd supabase functions delete create-coinbase-charge --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete slack-commands --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete slack-interactions --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete oauth-slack --project-ref gvftvswyrevummbvyhxa
```

**Live only, with no source in the repo and no caller** (see integrations-audit.md):

```powershell
npx.cmd supabase functions delete create-sumup-checkout --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete generate-directory-data --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete twitter-feed --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete send-2fa-code --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete oauth-notion --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete oauth-trello --project-ref gvftvswyrevummbvyhxa
```

**Recommended, but a decision for the owner:**

```powershell
npx.cmd supabase functions delete truelayer-integration --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete oauth-gmail-callback --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete oauth-gmail-init --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete activate-trial --project-ref gvftvswyrevummbvyhxa
```

`truelayer-integration`, `oauth-gmail-callback`, `oauth-gmail-init` and `activate-trial` still have source in the repo.
If they are deleted live, remove their folders and `config.toml` entries in a follow-up so a later deploy does not
bring them back.

**How to verify each delete:** the function's URL must answer 404.

```powershell
curl.exe -s -o NUL -w "%{http_code}\n" https://gvftvswyrevummbvyhxa.supabase.co/functions/v1/create-coinbase-charge
```

Repeat with each name. `404` means it is gone. Anything else (401, 400, 200, 500) means it is still deployed. Also
check that `npx.cmd supabase functions list --project-ref gvftvswyrevummbvyhxa` no longer shows it.

## 5. Secrets to remove

First list the names (the list shows names and digests, not values):

```powershell
npx.cmd supabase secrets list --project-ref gvftvswyrevummbvyhxa
```

Then unset the ones that only the deleted functions used:

```powershell
npx.cmd supabase secrets unset COINBASE_COMMERCE_API_KEY SLACK_BOT_TOKEN SLACK_SIGNING_SECRET --project-ref gvftvswyrevummbvyhxa
```

If the list shows any other `COINBASE_*` or `SLACK_*` name (for example `SLACK_CLIENT_ID` or `SLACK_CLIENT_SECRET`, used
by `oauth-slack`), unset it too, after `oauth-slack` is deleted. Also revoke the Slack app and the Coinbase Commerce API
key in their own dashboards.

## 6. Rollback

| Part | How to undo |
|---|---|
| `create-payment` / `stripe-webhook` | `git revert` the merge commit, then redeploy both functions with the commands in section 3, and publish the front end again. The old page and the old functions must go back together. |
| Front end | Publish the previous build, together with the function rollback above. |
| `user_documents` policies | Run `rollback-user-documents.sql`. |
| `news_articles` | Run `rollback-news-articles.sql` (empty table). Restore rows from the export, if one was taken. |
| Deleted functions | A deleted function cannot be restored from the dashboard. For the ones that had source here, check out the commit before this change and deploy them again. The live-only ones (`create-sumup-checkout`, `generate-directory-data`, `twitter-feed`, `send-2fa-code`, `oauth-slack`, `oauth-notion`, `oauth-trello`) have no source to redeploy. |
| Secrets | Set them again from the provider's dashboard (new keys). |

## 7. Decisions for the owner

1. Paid template content is not protected: choose (a), (b), (c) or (d) above.
2. Keep selling the "services" templates (ids 10 and 12 to 19)?
3. Drop the `user_documents` UPDATE policy too (included in the proposal)?
4. Delete `truelayer-integration`, `oauth-gmail-callback` with `oauth-gmail-init`, and `activate-trial`?
5. X/Twitter, LinkedIn, Facebook and OneDrive are hidden "for now": keep or remove?
6. Trello, Notion and Gmail are dead in the UI: remove their code in a later batch?
7. Drop the `staking_*` and `user_stakes` tables and `get_user_staking_tier` in a later batch?
8. Remove the unused `@paypal/paypal-js` package (it changes the lockfile)?
9. Onboarding says "Connect Gmail…", but Gmail cannot be connected: change the wording?
10. `onboarding-email-sender` has a personal email address as its display name in the Supabase dashboard: rename it.
