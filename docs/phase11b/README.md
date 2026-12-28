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

## US dollar prices (owner decisions, 28 Dec 2026): DORMANT

**Nothing about US dollars is visible or accepted until BOTH switches are turned on.** Until then the site looks and behaves
exactly as before: pounds only, no £/$ switch, and the server refuses a checkout that asks for USD with
`400 currency_not_available`. The two switches are:

- `USD_PRICING_ENABLED` in `src/lib/plans.ts` (the Pricing page);
- `USD_PRICING_ENABLED` in `supabase/functions/_shared/plans.ts` (the server; the browser switch is not enough on its own).

`src/test/planCatalogue.test.ts` fails if the two differ, or if either is on while the database has no currency column.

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

### Owner checklist (in this order)

1. **Create the six USD prices in the Stripe dashboard** (this code never creates, changes or deletes anything in
   Stripe).
   - Each is a recurring price on the EXISTING plan product, currency **USD**, tax behaviour **exclusive**.
   - Use the same metadata as the GBP prices (`plan_key`, and `b2bnest_plan` with the same value).
   - Use exactly these lookup keys. The code refuses any price whose amount, interval or currency differs from the
     catalogue; a missing price gives the same `503 plan_not_available` as a missing GBP price, and nothing is charged.

   | Product | Price | Interval | Lookup key | metadata `plan_key` |
   |---|---|---|---|---|
   | B2BNEST Solo | $24.00 | month | `b2bnest_starter_monthly_usd` | `starter` |
   | B2BNEST Solo | $240.00 | year | `b2bnest_starter_annual_usd` | `starter` |
   | B2BNEST Business | $74.00 | month | `b2bnest_business_monthly_usd` | `professional` |
   | B2BNEST Business | $740.00 | year | `b2bnest_business_annual_usd` | `professional` |
   | B2BNEST Scale | $114.00 | month | `b2bnest_scale_monthly_usd` | `enterprise` |
   | B2BNEST Scale | $1,140.00 | year | `b2bnest_scale_annual_usd` | `enterprise` |

2. **Leave Stripe Tax OFF** until you have checked VAT registration with an accountant.
   - It has not been confirmed that B2BNEST LTD is VAT registered, and charging VAT without a VAT registration number
     would be wrong.
   - The code is ready but off. Only when the function secret `STRIPE_AUTOMATIC_TAX` is exactly `true` does checkout add
     `automatic_tax: { enabled: true }`, `billing_address_collection: "required"`, `tax_id_collection: { enabled: true }`
     and `customer_update: { address: "auto", name: "auto" }`. Unset, the Checkout Session is identical to today's
     (tested).
   - When ready: set the head office address and the tax registrations in Stripe (Settings, Tax), then set the
     function secret `STRIPE_AUTOMATIC_TAX=true` and redeploy `create-subscription-checkout`.

3. **Deploy, apply the admin revenue SQL, then turn the switches on.**
   1. Deploy these Edge Functions (keep `verify_jwt` as it is in `supabase/config.toml`):
      - `create-subscription-checkout` (`verify_jwt = true`);
      - `change-subscription-plan` (`verify_jwt = true`);
      - `check-subscription` (`verify_jwt = true`);
      - `stripe-webhook` (`verify_jwt = false`: Stripe signs the request instead);
      - `create-subscription-invoice` (`verify_jwt = true`). The brief named four functions; this fifth one also
        changed, so a USD price without a lookup key never resolves to a GBP plan name.

      With the server switch still off these deploys change nothing for customers: GBP checkouts send Stripe the same
      session as before.
   2. **The admin revenue SQL: APPLIED on 28 Dec 2026** (reviewed and applied by the owner, separately). It was required
      before either switch could be turned on. Without it, a $74 Business subscription would have been counted as £59
      and added to the pound totals. Checked read-only on production the same day:
      - `subscribers.currency`: nullable, where NULL means GBP, and a check allows only `gbp`, `usd` or NULL;
      - `plan_prices.currency`: not null, default `gbp`; it holds the six USD rows, with no Stripe price ids yet;
      - `_subscriber_monthly_value` takes a 7th `_currency` argument and returns `currency`;
      - `admin_list_subscriptions` returns `currency` per row;
      - `admin_overview_stats` returns `mrr_by_currency`, `arr_by_currency` and `total_revenue_by_currency`.

      The admin pages (`src/lib/adminMetrics.ts`, the Admin dashboard and Subscriptions pages) read these and show each
      currency separately ("£148 and $74"), never added together.

      Follow-up code (feat/usd-pricing, second PR):
      - `src/integrations/supabase/types.ts` now has the new columns and argument. It was edited by hand to match
        production, because the type generator was not available; regenerating it later should give the same result.
      - `check-subscription` and `stripe-webhook` now send `subscribers.currency` from the subscription price's
        currency, lower-case `gbp` or `usd`. Any other currency is not sent, so the check above is never violated.

      **Still open, and needs SQL:**
      - `stripe-webhook` saves through the database function `apply_stripe_subscriber_state`, which copies a fixed
        list of fields from the row and does not read `currency` yet. Until that function also copies
        `p_row->>'currency'`, only `check-subscription` (run when a customer opens the app or Billing) fills the
        column; the webhook's value is ignored.
      - The daily payments chart (`admin_analytics_series`) is not split by currency yet. The totals are.
   3. Turn on `USD_PRICING_ENABLED` in BOTH places in one small PR.

### What changes once the switches are on

- **Pricing page:** a small £ / $ switch.
  - The default comes from the browser only: a `US` language region or an `America/` time zone gives USD, anything else
    GBP. There is no IP lookup, no third-party call and no cookie.
  - The visitor's choice is remembered in `localStorage` (failures are ignored).
  - Prices use `Intl.NumberFormat` (`en-GB` for £, `en-US` for $), with "Prices exclude any tax that applies." under them.
  - A subscriber sees their own currency, not the switch.
- **Settings, Billing and the plan-change preview:** show the subscription's real currency. They do so already: every
  subscription today is GBP.
- **Unchanged while the switch is off:** the homepage, meta tags, JSON-LD and `public/llms.txt` stay on GBP
  ("from £19").
- **AI top-ups:** unchanged. They stay GBP only (`currency_mismatch`).
- **Expenses:** `create-subscription-invoice` records the payment in the customer's own expenses. The `expenses` table
  has no currency column, so the currency is named in the description ("(USD)"), as it always has been.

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
