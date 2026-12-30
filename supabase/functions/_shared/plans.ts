// B2BNEST plan catalogue — single source of truth for server-side billing.
// Amounts are in the currency's smallest unit (pence for GBP, cents for USD and EUR). src/lib/plans.ts (the Pricing page) must
// match; src/test/planCatalogue.test.ts fails if not.
//
// US dollar prices (owner decision, 28 Dec 2026), for new subscribers only and only once USD_PRICING_ENABLED is on:
//   Solo $24 / $240 · Business $74 / $740 · Scale $114 / $1,140 (annual = 10 x monthly).
// Euro prices (owner decision, 30 Dec 2026), for European customers (inbound only), and only once EUR_PRICING_ENABLED
// is on: Solo €22 / €220 · Business €69 / €690 · Scale €104 / €1,040, shown without VAT (Stripe Tax stays off). UK customers stay on GBP and
//   existing subscribers keep their currency and price. A Stripe customer billed once in a currency stays in it.
//
// Plans from 23 Oct 2026 (new sign-ups and any plan change):
//   Solo £19 / £190 · Business £59 / £590 · Scale £89 / £890
// Legacy prices, kept ONLY so existing subscribers keep paying what they pay today and keep resolving to the right plan:
//   Business (was Professional) £35 / £350 · Scale (was Enterprise) £85 / £850
// Plan keys and the stored tier names (subscribers.plan_key / subscription_tier) are unchanged: starter, professional,
// enterprise / Starter, Professional, Enterprise. Only the display names changed.
// Never accept an amount from the client; always resolve it from this table.

export type PlanKey = "starter" | "professional" | "enterprise";
export type BillingInterval = "month" | "year";
export type Currency = "gbp" | "usd" | "eur";
export const CURRENCIES: readonly Currency[] = ["gbp", "usd", "eur"];
export const isCurrency = (value: unknown): value is Currency => value === "gbp" || value === "usd" || value === "eur";

/**
 * Server switch for US dollar prices. Must match USD_PRICING_ENABLED in src/lib/plans.ts (planCatalogue.test.ts checks).
 * On since 28 Dec 2026. If set to false, a checkout that asks for USD is refused with 400 currency_not_available,
 * whatever the browser shows. Read only by create-subscription-checkout (docs/phase11b/README.md, "US dollar prices").
 */
export const USD_PRICING_ENABLED = true;

/**
 * Server switch for euro prices. Must match EUR_PRICING_ENABLED in src/lib/plans.ts (planCatalogue.test.ts checks).
 * OFF (dormant): a checkout that asks for EUR is refused with 400 currency_not_available. Turn it on only after the six
 * EUR prices exist in Stripe and the database accepts eur (docs/phase11b/README.md, "Euro prices").
 */
export const EUR_PRICING_ENABLED = false;

export interface PlanPriceDefinition {
  amount: number; // smallest unit of `currency` (pence / cents)
  currency: Currency;
  interval: BillingInterval;
  lookupKey: string; // stable Stripe Price lookup key (set when the price is created in the Stripe dashboard)
}

export interface PlanLimits {
  members: number; // total users, owners and admins included
  admins: number; // owners and admins together
}

export interface PlanDefinition {
  key: PlanKey;
  name: string; // display name
  tier: string; // value stored in subscribers.subscription_tier (unchanged)
  aiCreditLimit: number;
  limits: PlanLimits;
  prices: Record<BillingInterval, PlanPriceDefinition>; // sold to new subscribers (GBP)
  usdPrices: Record<BillingInterval, PlanPriceDefinition>; // sold to new subscribers billed in US dollars
  eurPrices: Record<BillingInterval, PlanPriceDefinition>; // sold to new subscribers billed in euros
  // Older prices still paid by existing subscribers. Never offered for a new checkout or a plan change.
  legacy?: { limits: PlanLimits; prices: Record<BillingInterval, PlanPriceDefinition> };
}

/** The default currency, and the only one for legacy prices. */
export const CURRENCY: Currency = "gbp";

export const PLAN_CATALOG: Record<PlanKey, PlanDefinition> = {
  starter: {
    key: "starter",
    name: "Solo",
    tier: "Starter",
    aiCreditLimit: 250,
    limits: { members: 1, admins: 1 },
    prices: {
      month: { amount: 1900, currency: "gbp", interval: "month", lookupKey: "b2bnest_starter_monthly_gbp" },
      year: { amount: 19000, currency: "gbp", interval: "year", lookupKey: "b2bnest_starter_annual_gbp" },
    },
    usdPrices: {
      month: { amount: 2400, currency: "usd", interval: "month", lookupKey: "b2bnest_starter_monthly_usd" },
      year: { amount: 24000, currency: "usd", interval: "year", lookupKey: "b2bnest_starter_annual_usd" },
    },
    eurPrices: {
      month: { amount: 2200, currency: "eur", interval: "month", lookupKey: "b2bnest_starter_monthly_eur" },
      year: { amount: 22000, currency: "eur", interval: "year", lookupKey: "b2bnest_starter_annual_eur" },
    },
  },
  professional: {
    key: "professional",
    name: "Business",
    tier: "Professional",
    aiCreditLimit: 1000,
    limits: { members: 50, admins: 5 },
    prices: {
      month: { amount: 5900, currency: "gbp", interval: "month", lookupKey: "b2bnest_business_monthly_gbp" },
      year: { amount: 59000, currency: "gbp", interval: "year", lookupKey: "b2bnest_business_annual_gbp" },
    },
    usdPrices: {
      month: { amount: 7400, currency: "usd", interval: "month", lookupKey: "b2bnest_business_monthly_usd" },
      year: { amount: 74000, currency: "usd", interval: "year", lookupKey: "b2bnest_business_annual_usd" },
    },
    eurPrices: {
      month: { amount: 6900, currency: "eur", interval: "month", lookupKey: "b2bnest_business_monthly_eur" },
      year: { amount: 69000, currency: "eur", interval: "year", lookupKey: "b2bnest_business_annual_eur" },
    },
    legacy: {
      limits: { members: 5, admins: 5 },
      prices: {
        month: { amount: 3500, currency: "gbp", interval: "month", lookupKey: "b2bnest_professional_monthly_gbp" },
        year: { amount: 35000, currency: "gbp", interval: "year", lookupKey: "b2bnest_professional_annual_gbp" },
      },
    },
  },
  enterprise: {
    key: "enterprise",
    name: "Scale",
    tier: "Enterprise",
    aiCreditLimit: 5000,
    limits: { members: 100, admins: 10 },
    prices: {
      month: { amount: 8900, currency: "gbp", interval: "month", lookupKey: "b2bnest_scale_monthly_gbp" },
      year: { amount: 89000, currency: "gbp", interval: "year", lookupKey: "b2bnest_scale_annual_gbp" },
    },
    usdPrices: {
      month: { amount: 11400, currency: "usd", interval: "month", lookupKey: "b2bnest_scale_monthly_usd" },
      year: { amount: 114000, currency: "usd", interval: "year", lookupKey: "b2bnest_scale_annual_usd" },
    },
    eurPrices: {
      month: { amount: 10400, currency: "eur", interval: "month", lookupKey: "b2bnest_scale_monthly_eur" },
      year: { amount: 104000, currency: "eur", interval: "year", lookupKey: "b2bnest_scale_annual_eur" },
    },
    legacy: {
      limits: { members: 25, admins: 10 },
      prices: {
        month: { amount: 8500, currency: "gbp", interval: "month", lookupKey: "b2bnest_enterprise_monthly_gbp" },
        year: { amount: 85000, currency: "gbp", interval: "year", lookupKey: "b2bnest_enterprise_annual_gbp" },
      },
    },
  },
};

export const isPlanKey = (value: unknown): value is PlanKey =>
  typeof value === "string" && Object.prototype.hasOwnProperty.call(PLAN_CATALOG, value);

/** The prices a NEW subscriber pays in this currency. */
export const pricesFor = (plan: PlanDefinition, currency: Currency): Record<BillingInterval, PlanPriceDefinition> =>
  currency === "usd" ? plan.usdPrices : currency === "eur" ? plan.eurPrices : plan.prices;

/**
 * The value to store in subscribers.currency: the subscription price's currency (else the subscription's), lower-case,
 * when it is "gbp", "usd" or "eur". Anything else gives undefined: leave the column as it is, because the database
 * accepts only those or NULL (NULL means gbp, for rows written before the column existed).
 */
export const subscriberCurrency = (
  price?: { currency?: string | null } | null,
  subscription?: { currency?: string | null } | null,
): Currency | undefined => {
  const c = String(price?.currency || subscription?.currency || "").trim().toLowerCase();
  return isCurrency(c) ? c : undefined;
};

/** Is this currency on sale right now? GBP always; USD and EUR only while their own server switch is on. */
export const currencyAvailable = (
  currency: Currency,
  usdEnabled: boolean = USD_PRICING_ENABLED,
  eurEnabled: boolean = EUR_PRICING_ENABLED,
): boolean => currency === "gbp" || (currency === "usd" && usdEnabled) || (currency === "eur" && eurEnabled);

export interface ResolvedPrice {
  plan: PlanDefinition;
  interval: BillingInterval;
  currency: Currency;
  price: PlanPriceDefinition;
  legacy: boolean; // an older price kept for an existing subscriber
  limits: PlanLimits; // the limits that go with THIS price (legacy prices keep their old user limit)
}

function* allPrices(): Generator<ResolvedPrice> {
  for (const plan of Object.values(PLAN_CATALOG)) {
    for (const interval of ["month", "year"] as BillingInterval[]) {
      yield { plan, interval, currency: "gbp", price: plan.prices[interval], legacy: false, limits: plan.limits };
      if (plan.legacy) yield { plan, interval, currency: "gbp", price: plan.legacy.prices[interval], legacy: true, limits: plan.legacy.limits };
      yield { plan, interval, currency: "usd", price: plan.usdPrices[interval], legacy: false, limits: plan.limits };
      yield { plan, interval, currency: "eur", price: plan.eurPrices[interval], legacy: false, limits: plan.limits };
    }
  }
}

export const planFromLookupKey = (lookupKey?: string | null): ResolvedPrice | null => {
  if (!lookupKey) return null;
  for (const r of allPrices()) if (r.price.lookupKey === lookupKey) return r;
  return null;
};

// Fallback used only when a Stripe price has no lookup key. Covers the current AND the legacy amounts, so an
// existing Business/Scale subscriber on £35/£350 or £85/£850 never falls back to the wrong plan.
// Currency-aware: an amount only matches prices in the SAME currency, so a USD amount can never resolve to a GBP plan
// (or the reverse). A missing currency means GBP (every price before USD was GBP); any other currency matches nothing.
export const planFromAmount = (amount?: number | null, interval?: string | null, currency?: string | null): ResolvedPrice | null => {
  if (typeof amount !== "number") return null;
  const cur = (currency || CURRENCY).toLowerCase();
  for (const r of allPrices()) {
    if (r.currency === cur && r.price.amount === amount && (!interval || interval === r.interval)) return r;
  }
  return null;
};

/** The price for a NEW subscription or a plan change has not been created in Stripe yet. Nothing is charged. */
export class PlanPriceNotConfigured extends Error {
  constructor(public readonly lookupKey: string) {
    super(`plan_price_not_configured:${lookupKey}`);
  }
}
/** The one Stripe call price resolution needs (kept narrow so tests can pass a fake). */
export interface StripePriceLister {
  prices: {
    list: (params: { lookup_keys: string[]; active: boolean; limit: number }) => Promise<{
      data: { id: string; unit_amount: number | null; currency?: string | null; recurring?: { interval?: string | null } | null }[];
    }>;
  };
}

export const PLAN_NOT_AVAILABLE_MESSAGE = "This plan can't be bought yet. Nothing has been charged. Please try again later.";

/**
 * Find the Stripe Price for a plan/interval/currency by its lookup key. Prices are created by the owner in the Stripe
 * dashboard (see docs/phase11b/README.md); this code never creates or changes anything in Stripe. A missing price throws
 * PlanPriceNotConfigured, and a price whose amount, interval or currency differs from the catalogue is refused.
 */
export async function resolveStripePrice(
  stripe: StripePriceLister,
  planKey: PlanKey,
  interval: BillingInterval,
  currency: Currency = CURRENCY,
): Promise<{ priceId: string; definition: PlanPriceDefinition; plan: PlanDefinition }> {
  const plan = PLAN_CATALOG[planKey];
  const definition = pricesFor(plan, currency)[interval];

  const existing = await stripe.prices.list({ lookup_keys: [definition.lookupKey], active: true, limit: 1 });
  const price = existing.data[0];
  if (!price) throw new PlanPriceNotConfigured(definition.lookupKey);
  // Defensive: never charge an amount or currency that differs from the catalogue.
  if (price.unit_amount !== definition.amount || price.recurring?.interval !== interval || (price.currency ?? CURRENCY) !== definition.currency) {
    throw new Error(
      `Stripe price ${price.id} (${definition.lookupKey}) does not match the catalogue ` +
        `(${price.unit_amount} ${price.currency} ${price.recurring?.interval} vs ${definition.amount} ${definition.currency} ${interval}).`,
    );
  }
  return { priceId: price.id, definition, plan };
}

/** The price a NEW checkout or a plan change uses: always today's price in that currency, never a legacy one. */
export async function priceForNewSubscription(
  stripe: StripePriceLister,
  planKey: PlanKey,
  interval: BillingInterval,
  currency: Currency = CURRENCY,
): Promise<{ ok: true; priceId: string } | { ok: false; status: 503; body: { error: "plan_not_available"; message: string } }> {
  try {
    return { ok: true, priceId: (await resolveStripePrice(stripe, planKey, interval, currency)).priceId };
  } catch (e) {
    if (e instanceof PlanPriceNotConfigured) return { ok: false, status: 503, body: { error: "plan_not_available", message: PLAN_NOT_AVAILABLE_MESSAGE } };
    throw e;
  }
}
