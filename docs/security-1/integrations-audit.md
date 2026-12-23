# Integrations audit (21 Dec 2026)

> **Update 23 Dec 2026 (docs/cleanup-2):** the owner retired Gmail, Notion and Trello. Their code, `truelayer-integration`
> and `activate-trial` were removed from the repo; the live copies are for the owner to delete (docs/cleanup-2/README.md).
> The rows below are kept as the record of what was found on 21 Dec 2026.

Evidence for every integration B2BNEST has had, read on 21 Dec 2026 from three sources:

- this repo, after this change;
- the live Edge Function list (`list_edge_functions`, project gvftvswyrevummbvyhxa, read only);
- production tables (read only).

"Reachable" means a signed-in person can open a screen that starts the integration today. A component that nothing
imports does not count.

**Rule used:** only what is clearly dead was removed in this change: Slack, Coinbase, and the PayPal checkout
component. Everything that is still reachable, or that the owner hid "for now" on purpose, is listed as a decision for
the owner.

## Summary table

| Integration | Reachable in the UI today? | Edge Functions (live) | Tables and data in production | Verdict |
|---|---|---|---|---|
| **Slack** | **No.** The connect entry was in `ConnectionModal`/`useOAuthConnect` but no screen offered it. | `slack-commands`, `slack-interactions` (both `verify_jwt` false), `oauth-slack` (live only, no source) | `user_integrations`: 0 Slack rows. `integration_audit_logs`: 0 Slack rows. | **Removed in this change.** The owner deletes the 3 live functions and the Slack secrets. |
| **Coinbase (crypto)** | **No.** Crypto retired 30 Sep 2026. | `create-coinbase-charge` (`verify_jwt` false) | No crypto payments stored | **Removed in this change.** The owner deletes the live function and `COINBASE_COMMERCE_API_KEY`. |
| **PayPal** | **No.** `PayPalCheckout.tsx` was imported by nothing and used the PayPal "sandbox" client. | none | none | **Component removed in this change.** The `@paypal/paypal-js` package is still in `package.json`; removing it changes the lockfile, so it is left for a follow-up (decision). |
| X / Twitter | **Partly.** The connect card is hidden (owner, 28 Nov 2026); Workflow Studio lists "Post on X" as "not available yet" (disabled). | `oauth-twitter`, `oauth-twitter-request`, `store-twitter-credentials` (`verify_jwt` false); `workflow-twitter-post`; `twitter-feed` (live only, no source) | `user_integrations`: 0 rows | **Decision for the owner** (hidden "for now" on purpose). `twitter-feed`: delete (no source, no caller). |
| LinkedIn | **Partly.** Card hidden (28 Nov 2026); disabled workflow step. | `oauth-linkedin` (`verify_jwt` false), `workflow-linkedin-post` | 0 rows | **Decision for the owner.** |
| Facebook | **No.** Card hidden (28 Nov 2026). | `oauth-facebook` (`verify_jwt` false); `store-oauth-client` is used only by the hidden LinkedIn, Facebook and OneDrive cards | 0 rows | **Decision for the owner.** |
| OneDrive | **No.** Card hidden (28 Nov 2026). | `oauth-onedrive` (`verify_jwt` false) | 0 rows | **Decision for the owner.** |
| WhatsApp (Twilio) | **Yes:** `/integrations/whatsapp` (WhatsApp settings page, signed in). Its workflow step is disabled ("not available yet"). | `whatsapp-connect`, `whatsapp-disconnect`, `workflow-execute` (all `verify_jwt` false) | Tokens via `store_integration_tokens`; 0 WhatsApp rows in `user_integrations` | **Keep (reachable).** |
| Trello | **No.** `SyncToTrelloButton`/`ConnectIntegrationButton` are imported by nothing; the Trello entries in `ConnectionModal`/`useOAuthConnect` are never opened. | `trello-import` (`verify_jwt` false), `oauth-trello` (live only, no source) | 0 rows | **Dead, safe to remove.** Not removed here (see "Why not removed now"). `oauth-trello`: delete. |
| Notion | **No.** Same as Trello (`SyncToNotionButton` unused). | `notion-sync` (`verify_jwt` false), `oauth-notion` (live only, no source) | 0 rows | **Dead, safe to remove.** Not removed here. `oauth-notion`: delete. |
| Gmail / Outlook mail (Note Pro) | **No.** `note-pro/EmailIntegration.tsx` is imported by nothing. | `oauth-gmail-init`, `oauth-gmail-callback`, `oauth-outlook-init`, `sync-note-to-email` (all `verify_jwt` false) | 0 Gmail rows | **Dead, safe to remove** (Gmail parts). `oauth-outlook-init` is shared with the Outlook calendar flow: keep. |
| Google Calendar | **Yes:** Integration Hub. | `oauth-google-calendar`, `google-calendar-sync`, `get-oauth-config`, `sign-oauth-state` | `integration_audit_logs`: 462 rows, last 9 Dec 2026 | **Keep.** |
| Outlook Calendar | **Yes:** Integration Hub. | `oauth-outlook-calendar`, `oauth-outlook-init`, `outlook-calendar-sync` | `user_integrations`: 1 row; 2,621 audit rows, last 21 Dec 2026 | **Keep.** |
| iCloud Calendar | **Yes:** Integration Hub. | `oauth-icloud-calendar`, `calendar-feed`, `calendar-feed-manage` | `calendar_feeds` | **Keep.** |
| TrueLayer (open banking) | **No caller:** nothing in `src` calls `truelayer-integration`. Its data is still shown: `BusinessFinanceAssistant` reads `bank_accounts`/`bank_transactions`. | `truelayer-integration` (`verify_jwt` false) | `bank_accounts`: 2 rows, `bank_transactions`: 151 rows (last 4 Nov 2026) | **Decision for the owner.** Recommend deleting the function once bank linking through TrueLayer is confirmed retired; the stored rows stay and are still shown. |
| SumUp | **No.** Only a priced "SumUp Merchant Integration Service" template (id 13, £199) mentions it. | `create-sumup-checkout` (live only, no source, `verify_jwt` false) | none | **Delete the live function.** The template listing is a decision for the owner (below). |
| Firecrawl | **No.** Removed 28 Nov 2026. | none live | none | Already gone. |
| Zapier, Stripe connect, Make, ClickUp, Zoom, Teams, Google Meet, Calendly, Plaid, webhooks | **No.** Not offered (the Integration Hub test checks this). | none | Old placeholder rows only | Nothing to remove. |

## Live functions with no source in the repo

None of these has a caller in `src` or in another function, so none can be removed by a code change. The owner
deletes them:

| Function | `verify_jwt` | Last deployed | What it was | Recommendation |
|---|---|---|---|---|
| `create-sumup-checkout` | **false** | 21 Jul 2025 | SumUp payment | Delete |
| `generate-directory-data` | true | 21 Nov 2025 | Old directory generator | Delete |
| `twitter-feed` | true | 6 Jul 2025 | Old X feed | Delete |
| `send-2fa-code` | true | 13 Jul 2025 | Old version with no source in the repo and no caller; the app calls `send-2fa-email` | Delete |
| `oauth-slack` | true | 21 Nov 2025 | Slack OAuth callback | Delete (with Slack) |
| `oauth-notion` | true | 21 Nov 2025 | Notion OAuth callback | Delete |
| `oauth-trello` | true | 21 Nov 2025 | Trello OAuth callback | Delete |

## The three you asked about

- **`truelayer-integration`.** No app code calls it. The two bank accounts and 151 transactions it stored (last on
  4 Nov 2026) are still shown in the finance screen, which reads the tables directly and does not need the function.
  Deleting the function does not remove or hide that data. Recommendation: **delete**, unless TrueLayer bank linking is
  coming back.
- **`oauth-gmail-callback`.** Its only partner, `oauth-gmail-init`, is called only from `note-pro/EmailIntegration.tsx`,
  which no screen imports. There are no Gmail rows in `user_integrations`. Nothing depends on it. Recommendation:
  **delete** it together with `oauth-gmail-init`. Delete `sync-note-to-email` too if Note Pro email sync is not coming
  back.
- **`activate-trial`.** The app stopped calling it in Phase 12; trials are set by the database (`my_access_state`,
  docs/phase12/README.md: "Retire later"). It refuses a second trial, so it is low risk, but nothing needs it.
  Recommendation: **delete**.

## Why Trello, Notion and Gmail were not removed now

They are dead in the UI, but removing them also means:

- deleting 6 more live functions;
- removing their entries from the CORS and demo-guard lists and the `verify_jwt` list;
- deciding what happens to `shared/token-refresh.ts` (used by the calendar sync too).

That is a change of its own. This batch is kept to the highest-severity items.

## Other findings

- **`staking_*` and `user_stakes`.** These crypto leftover tables are still in production:
  - `staking_rewards`, `staking_transactions` and `staking_wallet_links` have 0 rows;
  - `user_stakes` has 4 rows;
  - the function `get_user_staking_tier` exists.

  Nothing in `src` or the Edge Functions uses them, except "Download my data", which exports them while they exist.
  Decision for the owner: drop them in a later batch.
- **Templates sold as "services".** The built-in template list includes paid "services" (ids 10 and 12 to 19,
  £199 to £4,999.99), for example "Stripe Payment Integration Service" and "SumUp Merchant Integration Service". These
  are now charged at their listed price on the server. Whether they should be on sale at all is a decision for the
  owner.
- **Onboarding wording.** The onboarding page says "Connect Gmail, Google Calendar, Outlook, WhatsApp and more", but Gmail
  cannot be connected today. Not changed here (decision for the owner).
- **A function's display name.** `onboarding-email-sender` has a personal email address as its display name in the
  Supabase dashboard. Its slug is fine. Rename it in the dashboard.
