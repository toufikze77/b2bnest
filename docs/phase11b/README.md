# Phase 11b: Solo / Business / Scale plans and seat limits — PREPARED, NOT APPLIED

Nothing in this folder has been applied to production, and nothing has been created or changed in Stripe. The code in
the PR (catalogue, Pricing page, billing functions) is not deployed either. Each step below needs its own approval.

## Plans (owner decisions, 23 Oct 2026)

| Plan (key, stored tier) | Monthly | Annual | Users | Admins | AI credits / month |
|---|---|---|---|---|---|
| Solo (`starter`, `Starter`) | £19 | £190 | 1 | 1 (the user) | 250 |
| Business (`professional`, `Professional`) | £59 | £590 | 50 | 5 | 1,000 |
| Scale (`enterprise`, `Enterprise`) | £89 | £890 | 100 | 10 | 5,000 |
| Business, earlier price (existing subscribers only) | £35 | £350 | 5 | 5 | 1,000 |
| Scale, earlier price (existing subscribers only) | £85 | £850 | 25 | 10 | 5,000 |

AI credit amounts are unchanged. Owners and admins count together against the admin limit, and towards the user limit.

## Files

| File | What it is | Writes? |
|---|---|---|
| `proposal.sql` | `platform_plans.admin_limit`, 5 plan rows, `platform_plan_prices` (new table, explicit grants), seat functions extended for admins. Caps stay off. | yes |
| `rollback.sql` | Undoes `proposal.sql`; restores the live definitions read on 2026-10-23 verbatim. Refuses while caps are on. | yes |
| `live-functions-2026-10-23.sql` | The live definitions (read-only `pg_get_functiondef`), used by `rollback.sql` and the tests | — |
| `mapping.sql` | Which plan row each active subscriber maps to | read-only |
| `data-step.sql` / `data-step-rollback.sql` | Records the earlier-price Stripe ids in `platform_plan_prices` | yes |
| `precheck.sql` | Per billing pool: users/admins vs limits, and which pools would already be over | read-only |
| `enable-caps.sql` / `enable-caps-rollback.sql` | Switches `_seat_caps_enabled()` on / off (keeps `SET search_path = ''`) | yes |
| `test.sql`, `run-test.sh` | Throwaway Postgres 16 test (`PG_RUN_USER=postgres bash docs/phase11b/run-test.sh`) | local only |

## Order (each step separately approved)

1. **Stripe dashboard (owner):** create the four new prices below. Until they exist, choosing Business or Scale shows
   "This plan can't be bought yet. Nothing has been charged." and no checkout is created.
2. **`mapping.sql`** (read-only), then **`proposal.sql`**.
3. **`data-step.sql`**, BEFORE anyone subscribes at a new price: every Business/Scale price id in use today is an earlier
   price. Check each id from `mapping.sql` in Stripe first (£35/£350 or £85/£850). Read-only on 2026-10-23: 2 Business
   subscribers share 1 price id, 3 Scale subscribers share 1 price id, 1 Solo subscriber.
4. **Deploy the code** (Pricing page and billing functions). New checkouts use the new prices; existing subscriptions are
   never touched.
5. **`precheck.sql`** (read-only), then **`enable-caps.sql`** on the date you set. Then set `SEAT_LIMITS_ENFORCED = true`
   (or `SEAT_LIMITS_FROM`) in `src/lib/plans.ts` so the Pricing page and Members & roles say the limits apply.

Rollback at any point: `enable-caps-rollback.sql` (if caps were switched on), then `data-step-rollback.sql`
(optional; the table goes anyway), then `rollback.sql`.

## Stripe: prices the owner must create (I can't create them)

All recurring, currency **GBP**, on a product per plan. Set the **lookup key** exactly as listed (the code finds prices
by lookup key and refuses any price whose amount, interval or currency differs). Metadata on product and price:
`plan_key` = the plan key below. The code doesn't read metadata (only the lookup key); the earlier prices carry
`b2bnest_plan` with the same value, so adding that too keeps them consistent.

| Product (suggested name) | Price | Interval | Lookup key | metadata `plan_key` |
|---|---|---|---|---|
| B2BNEST Business | £59.00 | month | `b2bnest_business_monthly_gbp` | `professional` |
| B2BNEST Business | £590.00 | year | `b2bnest_business_annual_gbp` | `professional` |
| B2BNEST Scale | £89.00 | month | `b2bnest_scale_monthly_gbp` | `enterprise` |
| B2BNEST Scale | £890.00 | year | `b2bnest_scale_annual_gbp` | `enterprise` |

Solo keeps its existing prices and lookup keys (`b2bnest_starter_monthly_gbp` £19, `b2bnest_starter_annual_gbp` £190);
please confirm both exist and are active, because the code no longer creates a missing price.
Do **not** archive or edit the earlier prices (`b2bnest_professional_*`, `b2bnest_enterprise_*`): existing
subscriptions renew on them.

## US dollar prices (owner decisions, 28 Dec 2026): LIVE since 28 Dec 2026

**US dollar prices are on.** Both switches were turned on on 28 Dec 2026:

- `USD_PRICING_ENABLED` in `src/lib/plans.ts` (the Pricing page);
- `USD_PRICING_ENABLED` in `supabase/functions/_shared/plans.ts` (the server; the browser switch is not enough on its own).

`src/test/planCatalogue.test.ts` fails if the two differ, or if the database types have no currency column. To turn USD
off again, set both back to `false` in one PR and redeploy the functions listed below: the server then refuses a USD
checkout with `400 currency_not_available` again (still tested). Existing USD subscribers would keep their price.

**The decisions:**

- New USD prices for the same plans:
  - Solo $24 / $240;
  - Business $74 / $740;
  - Scale $114 / $1,140.

  Annual is 10 x monthly. In cents: 2400 / 24000, 7400 / 74000, 11400 / 114000.
- UK customers stay on GBP (£19 / £59 / £89).
- Existing subscribers are not touched: they keep their currency and price.
- Stripe pays out in GBP; nothing to build for that.
- Stripe bills a customer in one currency only. Once a customer has a subscription or an invoice, checkout uses that
  currency and ignores the request, and the reply says which (`currency`, `currencyLocked`). The page then says "Your
  account is billed in pounds." A plan change always stays in the subscription's own currency.

### Done

- **Admin revenue SQL: applied on 28 Dec 2026** (reviewed and applied by the owner, separately). Checked read-only on
  production the same day:
  - `subscribers.currency`: nullable, where NULL means GBP, and a check allows only `gbp`, `usd` or NULL;
  - `plan_prices.currency`: not null, default `gbp`; it holds the six USD rows;
  - `_subscriber_monthly_value` takes a 7th `_currency` argument and returns `currency`;
  - `admin_list_subscriptions` returns `currency` per row;
  - `admin_overview_stats` returns `mrr_by_currency`, `arr_by_currency` and `total_revenue_by_currency`.

  The admin pages (`src/lib/adminMetrics.ts`, the Admin dashboard and Subscriptions pages) show each currency
  separately ("£148 and $74"), never added together.
- **Types and currency writes:** `src/integrations/supabase/types.ts` has the new columns and argument (edited by hand
  to match production; regenerating it should give the same result). `check-subscription` and `stripe-webhook` send
  `subscribers.currency` from the subscription price's currency, lower-case `gbp` or `usd`; any other currency is not
  sent, so the database check is never violated.
- **Edge Functions deployed** on 28 Dec 2026 with the switch off (checked read-only: all five updated that day),
  keeping `verify_jwt` as in `supabase/config.toml`:
  - `create-subscription-checkout` (`verify_jwt = true`);
  - `change-subscription-plan` (`verify_jwt = true`);
  - `check-subscription` (`verify_jwt = true`);
  - `stripe-webhook` (`verify_jwt = false`: Stripe signs the request instead);
  - `create-subscription-invoice` (`verify_jwt = true`).
- **Both switches turned on** (28 Dec 2026). After this change merges, redeploy `create-subscription-checkout`, the
  only function that reads the server switch (see "Still to do").
- **Webhook currency SQL: applied on 28 Dec 2026** and verified. `apply_stripe_subscriber_state` now copies
  `p_row->>'currency'`, so `stripe-webhook` and `check-subscription` both fill `subscribers.currency`.
- **Stripe Tax left OFF:** `STRIPE_AUTOMATIC_TAX` stays unset (see below).

### Still to do

1. **Redeploy `create-subscription-checkout` after the switch PR merges** (keep `verify_jwt = true`). It is the only
   function that reads the server switch (`USD_PRICING_ENABLED` and `currencyAvailable` in `_shared/plans.ts`); until
   it is redeployed the live server still refuses USD. The other billing functions bundle the same file but never read
   the switch (a plan change always stays in the subscription's own currency), so they need no redeploy.
2. **The six USD prices must exist in the Stripe dashboard** (this code never creates, changes or deletes anything in
   Stripe). If one is missing, a USD checkout for it gets `503 plan_not_available` and nothing is charged.
   - Each is a recurring price on the EXISTING plan product, currency **USD**, tax behaviour **exclusive**.
   - Use the same metadata as the GBP prices (`plan_key`, and `b2bnest_plan` with the same value).
   - Use exactly these lookup keys. The code refuses any price whose amount, interval or currency differs from the
     catalogue.

   | Product | Price | Interval | Lookup key | metadata `plan_key` |
   |---|---|---|---|---|
   | B2BNEST Solo | $24.00 | month | `b2bnest_starter_monthly_usd` | `starter` |
   | B2BNEST Solo | $240.00 | year | `b2bnest_starter_annual_usd` | `starter` |
   | B2BNEST Business | $74.00 | month | `b2bnest_business_monthly_usd` | `professional` |
   | B2BNEST Business | $740.00 | year | `b2bnest_business_annual_usd` | `professional` |
   | B2BNEST Scale | $114.00 | month | `b2bnest_scale_monthly_usd` | `enterprise` |
   | B2BNEST Scale | $1,140.00 | year | `b2bnest_scale_annual_usd` | `enterprise` |

3. **Needs SQL (not done yet):** the daily payments chart (`admin_analytics_series`) is not split by currency yet. The
   totals are.

### Stripe Tax: leave OFF

**Leave Stripe Tax OFF** until you have checked VAT registration with an accountant.

- It has not been confirmed that B2BNEST LTD is VAT registered, and charging VAT without a VAT registration number
  would be wrong.
- The code is ready but off. Only when the function secret `STRIPE_AUTOMATIC_TAX` is exactly `true` does checkout add
  `automatic_tax: { enabled: true }`, `billing_address_collection: "required"`, `tax_id_collection: { enabled: true }`
  and `customer_update: { address: "auto", name: "auto" }`. Unset, the Checkout Session is identical to today's
  (tested).
- When ready: set the head office address and the tax registrations in Stripe (Settings, Tax), then set the
  function secret `STRIPE_AUTOMATIC_TAX=true` and redeploy `create-subscription-checkout`.

### What changed when the switches went on

- **Pricing page:** a small £ / $ switch.
  - The default comes from the browser only: a `US` language region or an `America/` time zone gives USD, anything else
    GBP. There is no IP lookup, no third-party call and no cookie.
  - The visitor's choice is remembered in `localStorage` (failures are ignored).
  - Prices use `Intl.NumberFormat` (`en-GB` for £, `en-US` for $), with "Prices exclude any tax that applies." under them.
  - A subscriber sees their own currency, not the switch.
- **Settings, Billing and the plan-change preview:** show the subscription's real currency. They do so already: every
  subscription today is GBP.
- **Unchanged:** the homepage, meta tags, JSON-LD and `public/llms.txt` stay on GBP ("from £19").
- **AI top-ups:** unchanged. They stay GBP only (`currency_mismatch`).
- **Expenses:** `create-subscription-invoice` records the payment in the customer's own expenses. The `expenses` table
  has no currency column, so the currency is named in the description ("(USD)"), as it always has been.

## Euro prices (owner decisions, 30 Dec 2026): DORMANT, both switches off

**Euro prices are built but off.** Both switches ship `false`:

- `EUR_PRICING_ENABLED` in `src/lib/plans.ts` (the Pricing page);
- `EUR_PRICING_ENABLED` in `supabase/functions/_shared/plans.ts` (the server; the browser switch is not enough on its own).

`src/test/planCatalogue.test.ts` fails if the two differ. While the server switch is off, `create-subscription-checkout`
refuses a EUR checkout with `400 currency_not_available` ("Prices in euros aren't available yet. Nothing has been
charged.") before it touches Stripe. While the browser switch is off there is no € anywhere: the Pricing page has only
the £ / $ switch, a stored or browser-default `eur` is ignored, and every currency text (FAQ, homepage note, help
assistant, AI assistants) is word for word what it is today (tested).

**The decisions:**

- New EUR prices for the same plans:
  - Solo €22 / €220;
  - Business €69 / €690;
  - Scale €104 / €1,040.

  Annual is 10 x monthly. In cents: 2200 / 22000, 6900 / 69000, 10400 / 104000.
- For European customers who find B2BNEST themselves (inbound only). Prices are shown without VAT.
- **EU VAT is not handled.** There is no OSS registration and Stripe Tax stays OFF (`STRIPE_AUTOMATIC_TAX` stays unset):
  it has not been confirmed that B2BNEST LTD is VAT registered. The tax note stays the same for every currency:
  "Prices exclude any tax that applies." Check EU VAT and OSS with an accountant before relying on EUR sales.
- AI top-ups stay GBP only (an EUR top-up is refused with `currency_mismatch`, tested).
- GBP and USD prices and behaviour are unchanged. Existing subscribers keep their currency and price.
- The locked currency rule applies as for USD: a customer already billed in GBP or USD stays in it, and a customer
  billed in EUR stays in EUR. A plan change always stays in the subscription's own currency.

### Order (each step separately approved)

1. **Create the six EUR prices in Stripe** (this code never creates, changes or deletes anything in Stripe). Each is a
   recurring price on the EXISTING plan product, currency **EUR**, tax behaviour **exclusive**, with the same metadata
   as the GBP prices (`plan_key`, and `b2bnest_plan` with the same value). Use exactly these lookup keys: the code
   refuses any price whose amount, interval or currency differs from the catalogue, and a missing one gives
   `503 plan_not_available` with nothing charged.

   | Product | Price | Currency | Interval | Lookup key | metadata `plan_key` |
   |---|---|---|---|---|---|
   | B2BNEST Solo | €22.00 | EUR | month | `b2bnest_starter_monthly_eur` | `starter` |
   | B2BNEST Solo | €220.00 | EUR | year | `b2bnest_starter_annual_eur` | `starter` |
   | B2BNEST Business | €69.00 | EUR | month | `b2bnest_business_monthly_eur` | `professional` |
   | B2BNEST Business | €690.00 | EUR | year | `b2bnest_business_annual_eur` | `professional` |
   | B2BNEST Scale | €104.00 | EUR | month | `b2bnest_scale_monthly_eur` | `enterprise` |
   | B2BNEST Scale | €1,040.00 | EUR | year | `b2bnest_scale_annual_eur` | `enterprise` |

2. **The database step (the owner writes, reviews and applies it; this PR has no SQL):**
   - widen the currency CHECK constraints on `subscribers.currency` and `plan_prices.currency` to `gbp`, `usd` or `eur`
     (`subscribers.currency` stays nullable, NULL = GBP);
   - add the six EUR rows to `plan_prices` (same lookup keys and amounts as the table above).

   Until it is applied, `subscribers.currency = 'eur'` would break the check, so the switches must stay off.
   `src/integrations/supabase/types.ts` already types both columns as plain `string`, so it accepts `eur` without
   regenerating (a test fails if a regeneration ever narrows it).
3. **Deploy the Edge Functions from this PR** (switches still off, so no customer sees a change), keeping `verify_jwt`
   as in `supabase/config.toml`:
   - `create-subscription-checkout` (`verify_jwt = true`): reads the server switch, refuses EUR while off;
   - `change-subscription-plan` (`verify_jwt = true`): EUR subscriptions stay in EUR;
   - `check-subscription` (`verify_jwt = true`): maps EUR prices to plans, writes `subscribers.currency = 'eur'`;
   - `stripe-webhook` (`verify_jwt = false`: Stripe signs the request instead): the same, from webhooks;
   - `create-subscription-invoice` (`verify_jwt = true`): EUR plan names and "(EUR)" in the expense description;
   - `ai-assistant` and `public-help-ai` (`verify_jwt = false`): their wording follows the server switch.
4. **Flip both switches to `true` in one small follow-up PR**, then redeploy `create-subscription-checkout` (the only
   function that reads the server switch), `ai-assistant` and `public-help-ai`. That PR also updates `public/llms.txt`
   with the euro prices: it is a static file, and `src/test/currencyWording.test.tsx` fails until it matches the switch.
   After the deploy, do one test checkout in EUR and check that Adaptive Pricing stays off and the price is in EUR.

### What changes when the switches go on

- **Pricing page:** a £ / $ / € switch.
  - The default comes from the browser only: a `US` language region or an `America/` time zone gives USD; an EU or EEA
    language region (for example `de-DE`, `fr-FR`, `en-IE`, `nb-NO`) gives EUR; anything else GBP. The US check comes
    first. There is no IP lookup, no third-party call and no cookie. The list includes EU countries that do not use
    the euro (for example Poland, Sweden, Denmark) and the EEA countries Iceland, Liechtenstein and Norway; a visitor
    there can still pick £ or $.
  - Prices use `Intl.NumberFormat` with `en-IE` for € ("€69", "€1,040"), with the same tax note under them.
- **Wording:** "pounds (GBP), US dollars (USD) or euros (EUR)" in the homepage and Pricing FAQ, the homepage plans
  note, the help assistant, `ai-assistant` and `public-help-ai`, all built from the catalogue.
- **Admin:** EUR figures are kept separate ("£148, €69 and $74"), never added to GBP or USD. The daily payments chart is
  still not split by currency (as for USD).
- **Unchanged:** index.html titles, meta tags and JSON-LD stay on "from £19". AI top-ups stay GBP only.

## How limits are counted (proposal.sql)

- One allowance per paying owner, shared by every company that owner bills for; a person in several of those companies
  counts once. Support customers never count. Pending invitations reserve a seat (admin invitations reserve an admin seat);
  the invited person uses that reservation when they join.
- Over the limit: nobody is removed. Deactivations, demotions and other role changes are never blocked.
- A new or re-activated owner/admin, or a member **promoted** to admin, needs a free admin seat (only while caps are on).
- A pool with no active paid plan keeps today's fallback: the `free` plan row if one exists. There is none, so free
  pools have no limit. Companies without a billing owner still can't add members (unchanged).

## Test results (throwaway Postgres 16, 2026-10-23)

`test.sql`: 57 passed, 0 failed. `run-test.sh` also: rollback carries the live definitions verbatim (pass); two
simultaneous adds with one user seat left → exactly one succeeds (pass); two simultaneous admin adds with one admin seat
left → exactly one succeeds (pass). Covered: search_path and grants, plan rows, data step, caps off/on, Solo user cap,
pooled counting, re-activation, invitation and admin-invitation reservations, admin cap, promotion/demotion, legacy
limits, free fallback, support customers, nobody removed, precheck, rollback refused while caps on, rollback = live
baseline (definitions, ACLs, search_path), re-apply after rollback.

## Decisions for the owner

1. **Admin promotion is checked** against the admin limit while caps are on. Today no role change is ever checked; without
   this, the admin limit could be bypassed by promoting. Demotions are never blocked.
2. **Legacy limits:** existing Business (£35) keep 5 users, existing Scale (£85) keep 25 users; their admin caps are the
   new plans' (5 and 10). The legacy Business row therefore has 5 users and 5 admins.
3. **Free plan:** no `free` row, so free pools stay unlimited even with caps on. Add a `free` row if you want a limit.
4. **Admin stats:** `admin_overview_stats` / `admin_list_subscriptions` join `platform_plans` on the tier, so once the rows
   exist, MRR counts legacy subscribers at the new price (£59/£89 instead of £35/£85). Not changed here.
5. The 3 Enterprise subscribers come from the 29 Sep Stripe test-mode run (roadmap); their limits follow whatever you
   decide for them.

## Not verified

Production behaviour of any of this, Stripe (no access; nothing created), the dashboard SQL editor run of these files,
and that the live `free`/`platform_plans` state is unchanged at the time you apply.
