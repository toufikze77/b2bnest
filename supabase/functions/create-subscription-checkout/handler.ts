// Subscription checkout. Dependencies are injected so tests never touch Stripe or the database.
import { type BillingInterval, type Currency, currencyAvailable, EUR_PRICING_ENABLED, isCurrency, isPlanKey, PLAN_CATALOG, priceForNewSubscription, USD_PRICING_ENABLED } from "../_shared/plans.ts";
import { resolveOrCreateVerifiedCustomer, type StripeLike } from "../_shared/verified-customer.ts";

export interface CheckoutDeps {
  stripe: StripeLike;
  /** The caller is an active member of this company. */
  isActiveMember: (organizationId: string, userId: string) => Promise<boolean>;
  /** subscribers.stripe_customer_id for this user, if any. */
  storedCustomerId: (userId: string) => Promise<string | null>;
  log?: (step: string, details?: unknown) => void;
  /** Server switch for US dollar prices. Defaults to USD_PRICING_ENABLED in _shared/plans.ts (off). Tests override it. */
  usdEnabled?: boolean;
  /** Server switch for euro prices. Defaults to EUR_PRICING_ENABLED in _shared/plans.ts (off). Tests override it. */
  eurEnabled?: boolean;
  /**
   * Stripe Tax, OFF by default. index.ts sets it only when the function secret STRIPE_AUTOMATIC_TAX is exactly "true"
   * (automaticTaxFromEnv). Do NOT turn it on yet: the owner has not confirmed that B2BNEST LTD is VAT registered, and
   * charging VAT without a VAT registration number would be wrong. See docs/phase11b/README.md, "US dollar prices".
   */
  automaticTax?: boolean;
}
export type Result = { status: number; body: Record<string, unknown> };

/** Stripe Tax is on only when the secret is exactly "true" (not "TRUE", "1" or "yes"). */
export const automaticTaxFromEnv = (value: string | undefined | null): boolean => value === "true";

export const CURRENCY_NOT_AVAILABLE_MESSAGE = "Prices in US dollars aren't available yet. Nothing has been charged.";
export const EUR_NOT_AVAILABLE_MESSAGE = "Prices in euros aren't available yet. Nothing has been charged.";
const notAvailableMessage = (currency: Currency) => (currency === "eur" ? EUR_NOT_AVAILABLE_MESSAGE : CURRENCY_NOT_AVAILABLE_MESSAGE);

/**
 * The currency this Stripe customer is already billed in, if any. Stripe bills a customer in one currency only, so once
 * they have a subscription or an invoice their currency is fixed: the Customer's `currency`, else any earlier
 * subscription's, else any invoice's. null = no history, any currency can be used.
 */
export async function customerCurrency(
  stripe: StripeLike,
  customerId: string,
  subscriptions: { currency?: string | null }[],
): Promise<string | null> {
  const customer = await stripe.customers.retrieve(customerId);
  const fromCustomer = typeof customer?.currency === "string" && customer.currency ? customer.currency : null;
  if (fromCustomer) return fromCustomer.toLowerCase();
  const fromSub = subscriptions.find((s) => typeof s.currency === "string" && s.currency)?.currency;
  if (fromSub) return fromSub.toLowerCase();
  const invoices = await stripe.invoices.list({ customer: customerId, limit: 1 });
  const fromInvoice = invoices?.data?.[0]?.currency;
  return typeof fromInvoice === "string" && fromInvoice ? fromInvoice.toLowerCase() : null;
}

export async function startCheckout(user: { id: string; email: string }, payload: Record<string, unknown> | null, origin: string, deps: CheckoutDeps): Promise<Result> {
  const log = deps.log ?? (() => {});
  const { stripe } = deps;
  const planId = payload?.planId;
  const isAnnual = payload?.isAnnual === true;
  const organizationId = typeof payload?.organizationId === "string" ? payload.organizationId : null;

  if (!isPlanKey(planId)) return { status: 400, body: { error: "Invalid plan selected" } };
  const interval: BillingInterval = isAnnual ? "year" : "month";
  const plan = PLAN_CATALOG[planId];

  // Currency: GBP unless the page asks for USD or EUR, each only while its server switch is on (never only a browser hide).
  const usdEnabled = deps.usdEnabled ?? USD_PRICING_ENABLED;
  const eurEnabled = deps.eurEnabled ?? EUR_PRICING_ENABLED;
  const requestedCurrency = payload?.currency ?? "gbp";
  if (!isCurrency(requestedCurrency)) return { status: 400, body: { error: "invalid_currency" } };
  if (!currencyAvailable(requestedCurrency, usdEnabled, eurEnabled)) {
    return { status: 400, body: { error: "currency_not_available", message: notAvailableMessage(requestedCurrency) } };
  }

  // If an organization was supplied, the caller must be an active member of it.
  if (organizationId && !(await deps.isActiveMember(organizationId, user.id))) return { status: 403, body: { error: "Forbidden" } };

  // The caller's own customer: the stored one, or the one email match marked as theirs, or a NEW one when they have
  // none. A same-email customer that isn't provably theirs is never reused: stop with a clear error instead.
  const resolvedCustomer = await resolveOrCreateVerifiedCustomer(stripe, user, await deps.storedCustomerId(user.id));
  if (!resolvedCustomer.ok) {
    log("Billing account not verified", { reason: resolvedCustomer.body.reason });
    return { status: resolvedCustomer.status, body: resolvedCustomer.body };
  }
  const customer = { id: resolvedCustomer.customerId };

  // Duplicate-subscription guard: never let one customer open a second live subscription.
  const liveStatuses = ["active", "trialing", "past_due", "unpaid", "incomplete"];
  const subscriptions = await stripe.subscriptions.list({ customer: customer.id, status: "all", limit: 20 });
  const live = subscriptions.data.find((s: { status: string }) => liveStatuses.includes(s.status));
  if (live) {
    log("Existing live subscription found — directing to portal", { status: live.status });
    return { status: 409, body: { error: "already_subscribed", message: "This account already has an active subscription. Use Manage billing to change or cancel your plan." } };
  }

  // A customer already billed in a currency stays in it: use THAT currency and ignore the request. A brand-new
  // customer (created just now) has no history, so there is nothing to look up.
  const billedIn = resolvedCustomer.source === "created" ? null : await customerCurrency(stripe, customer.id, subscriptions.data);
  const locked: Currency | null = billedIn && isCurrency(billedIn) ? billedIn : null;
  if (billedIn && !locked) {
    log("Customer billed in an unsupported currency", { currency: billedIn });
    return { status: 409, body: { error: "currency_not_supported", message: "Your account is billed in a currency we don't offer. Please contact support." } };
  }
  const currency: Currency = locked ?? requestedCurrency;
  if (!currencyAvailable(currency, usdEnabled, eurEnabled)) {
    return { status: 400, body: { error: "currency_not_available", message: notAvailableMessage(currency), currency, currencyLocked: true } };
  }

  // New sign-ups always get today's price for the plan in that currency (never a legacy price). If the owner hasn't
  // created that price in Stripe yet, stop here: no session is created and nothing is charged.
  const resolvedPrice = await priceForNewSubscription(stripe, planId, interval, currency);
  if (!resolvedPrice.ok) {
    log("Price not configured", { planId, interval, currency });
    return { status: resolvedPrice.status, body: { ...resolvedPrice.body, currency, currencyLocked: !!locked } };
  }
  const { priceId } = resolvedPrice;
  log("Resolved stable price", { planId, interval, currency, priceId });

  const metadata = { supabase_user_id: user.id, b2bnest_plan: plan.key, b2bnest_interval: interval, organization_id: organizationId ?? "" };
  const session = await stripe.checkout.sessions.create({
    customer: customer.id,
    mode: "subscription",
    line_items: [{ price: priceId, quantity: 1 }],
    allow_promotion_codes: false,
    success_url: `${origin}/payment-success?session_id={CHECKOUT_SESSION_ID}&create_invoice=true`,
    cancel_url: `${origin}/pricing`,
    client_reference_id: user.id,
    subscription_data: { metadata },
    metadata,
    // Always charge our fixed prices. Adaptive Pricing is on for the Stripe account and would otherwise offer a currency
    // switch on the checkout page (for example a converted £60.18 plus a conversion fee instead of £59).
    adaptive_pricing: { enabled: false },
    // Stripe Tax: only when STRIPE_AUTOMATIC_TAX is exactly "true". Off by default and NOT to be turned on until the
    // owner has confirmed VAT registration with an accountant (charging VAT without a VAT number would be wrong).
    ...(deps.automaticTax
      ? {
        automatic_tax: { enabled: true },
        billing_address_collection: "required",
        tax_id_collection: { enabled: true },
        customer_update: { address: "auto", name: "auto" },
      }
      : {}),
  });
  log("Checkout session created", { sessionId: session.id, currency });
  return { status: 200, body: { url: session.url, sessionId: session.id, currency, currencyLocked: !!locked } };
}
