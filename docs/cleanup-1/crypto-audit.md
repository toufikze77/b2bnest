# Crypto audit (21 December 2026)

Owner decision: every cryptocurrency leftover is wiped, including data. This is the record of every file that came up in
a repo-wide search and the verdict for each one.

Search used, over `src`, `supabase/functions`, `public`, `index.html` and `package.json`:
`crypto`, `bitcoin`, `ethereum`, `coinbase`, `stake` / `staking`, `wallet`, `web3`, `blockchain`, `B2BN`, `metamask`,
`nft`, `defi`, `sumup`, `paypal`, `news_articles`, `get_user_staking_tier`.

**Finding:** the crypto screens themselves were already removed from the app in earlier work (the crypto retirement of
30 September 2026, `docs/crypto-retirement-2026-09-30.md`, and security batch 1). No staking screen, wallet-link code,
crypto news code, `get_user_staking_tier` caller or crypto copy was left in `src` or `supabase/functions`. What was left
was in the database, the generated types, the data export list, one npm package and some paid "service" listings.

## Changed or removed

| File | What it was | Verdict |
| --- | --- | --- |
| `package.json`, `package-lock.json` | `@paypal/paypal-js`, the package of the removed PayPal checkout; nothing imports it | **Removed** (`npm uninstall`) |
| `src/integrations/supabase/types.ts` | Types for `staking_tiers`, `user_stakes`, `staking_reward_pools`, `staking_rewards`, `staking_transactions`, `staking_wallet_links`, `news_articles`, `get_user_staking_tier`, `preview_user_emissions` | **Removed** by hand, to match `proposal-crypto.sql`. Regenerate the types only **after** the SQL is applied, or they come back |
| `supabase/functions/_shared/data-rights/tables.ts` | "Download my data" listed `user_stakes`, `staking_rewards`, `staking_transactions`, `staking_wallet_links` | **Removed** from the list (safe before and after the SQL) |
| `src/data/sampleTemplates.ts` | Paid "service" listings sold as templates (payment and merchant integration services, among others). The cryptocurrency service listing (id 11) was already gone | **Removed** with the paid templates (section A) |
| `docs/security-1/proposal-news-articles.sql` and its rollback | The earlier proposal to drop `news_articles` | **Removed**, replaced by `docs/cleanup-1/proposal-crypto.sql` (one file, not two) |
| `src/test/removedIntegrationsGuard.test.ts` | Guard against Slack and Coinbase coming back | **Extended**: crypto words, crypto wallet packages and the dropped tables now fail the build |

## Kept: not cryptocurrency

| File | What the match is | Verdict |
| --- | --- | --- |
| `supabase/functions/shared/crypto.ts` | AES encryption of stored OAuth tokens (Web Crypto) | Keep: encryption |
| `supabase/functions/shared/token-refresh.ts` | Refreshes OAuth tokens; imports `crypto.ts` | Keep: encryption |
| `supabase/functions/_shared/hmrc/crypto.ts` and the HMRC files that import it (`handlers.ts`, `token.ts`, `testCall.ts`, `vatObligations.ts`, `vatReads.ts`, `vatSubmit.ts`) | Encryption of HMRC tokens, request hashing | Keep: encryption (HMRC stays sandbox only) |
| `supabase/functions/calendar-feed/token.ts` | Signs calendar feed link tokens (`crypto.subtle`) | Keep: signing |
| `supabase/functions/_shared/oauth-state.ts` | Signs OAuth state (`crypto.subtle`) | Keep: signing |
| `supabase/functions/oauth-onedrive`, `oauth-twitter`, `oauth-twitter-request`, `workflow-twitter-post` | Import the token encryption helpers | Keep |
| `supabase/functions/send-2fa-email/index.ts` | "Cryptographically secure 6-digit code" (`crypto.getRandomValues`) | Keep: random numbers |
| `supabase/functions/b2b-form-submit/index.ts`, `public-help-ai/handler.ts` | Keyed hash of the IP address (`crypto.subtle`) | Keep: hashing |
| `send-document-email/handler.ts`, `hmrc-vat-submit/index.ts`, `trial-email-sender/mime.ts`, `_shared/ai-ledger.ts`, `workflow-send-email/smtp.ts` | `crypto.randomUUID()` for ids | Keep (`smtp.ts` is deleted in part C for other reasons) |
| `src/components/GiftCardManager.tsx` | `crypto.randomUUID()` for gift card ids; no wallet wording | Keep |
| `src/components/LoyaltyRewardsManager.tsx` | Loyalty points per pound spent | Keep: not crypto |
| `src/components/CouponGenerator.tsx`, `src/lib/coupons.ts` | `crypto.randomUUID()`; "Buy one get one" | Keep |
| `src/components/ReferralProgramBuilder.tsx` | `crypto.randomUUID()` for referral ids | Keep |
| `src/pages/admin/AdminDashboard.tsx` | The `Wallet` icon (lucide) next to "Total Revenue" | Keep: an icon for money in, not a crypto wallet |
| `src/data/workspaceTemplates.ts`, `src/lib/templateBlueprints.ts` | "stakeholders" | Keep |
| `BestPracticesGuide.tsx`, `PaywallGate.tsx`, `legalDocuments.ts`, `aiStudio.ts`, `roi.ts`, `usSalesTax.ts`, `documentActions.ts`, `Unsubscribe.tsx`, `BusinessTools.tsx`, `_shared/access.ts` | "mistake" | Keep |
| `src/integrations/supabase/previewAuthStorage.ts`, `src/lib/hmrcFraud.ts`, `src/lib/documentEmail.ts`, `src/lib/publicHelpAi.ts` | Web Crypto or "token" for sign-in and HMRC fraud headers | Keep |
| `src/test/noInventedClaims.test.ts`, `src/components/AIDocumentAssistant.test.tsx` | Tests that check crypto claims never appear | Keep: tests |
| `docs/crypto-retirement-2026-09-30.md` and other docs | History | Keep: documentation, not shipped |
| `public/` (brand images, `llms.txt`, `sitemap.xml`, `robots.txt`) | No crypto words or crypto images | Nothing to change |

## Database (proposal-crypto.sql, not applied)

Drops `staking_tiers` (4 rows), `user_stakes` (4 test rows of 21 Apr 2026), `staking_reward_pools` (1),
`staking_rewards`, `staking_transactions`, `staking_wallet_links` (0 each), `news_articles` (7,388), and the functions
`get_user_staking_tier(uuid)` and `preview_user_emissions(uuid)`. The second function was not in the brief; it is a
staking function that only reads these tables, so it goes too.

Checked in production on 21 Dec 2026: no view, cron job, realtime publication or other function uses any of them, and
the only foreign keys are among these tables and to `auth.users`. `data_rights_delete_account` does not name them
(`user_stakes` and `staking_rewards` are removed with an account by `ON DELETE CASCADE`; the other tables have no rows).

One related row is **not** deleted: `payments` holds a pending, never-paid row for a "Merchants Cryptocurrency
Integration Service" listing from 2025. `payments` is shared with subscriptions, so it is listed as an owner decision
in `README.md` rather than deleted here.

## Live Edge Functions (none of these is in the repo any more)

`create-coinbase-charge`, `slack-commands`, `slack-interactions`, `oauth-slack`, `create-sumup-checkout`,
`generate-directory-data`, `twitter-feed`, `send-2fa-code`, `send-invitation-email` and `create-payment` (removed in
part A). The delete commands and checks are in `README.md`.
