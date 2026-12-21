// One-off template purchase (search results → TemplateCard → CheckoutModal → StripeCheckout). Dependencies are injected
// for tests.
//
// docs/security-1: the SERVER decides the price. The browser sends only { template_id, buyerInfo }; a request that also
// carries amount, currency or itemName is refused (400), so an old or tampered page can never set its own price. The
// price and the name on the Stripe page come from the server's own template list (built-in templates) or the published
// template_catalog row (catalogue templates). Everything is charged in GBP. A person whose plan (or trial) gives them
// access gets "included in your plan" and is never charged.
import { billingLinkError, isUnverified, resolveVerifiedCustomer, type StripeLike } from "../_shared/verified-customer.ts";
import { builtInTemplatePrice } from "../_shared/template-prices.ts";

/** What the server knows about a template it can sell. */
export interface PricedTemplate { id: string; title: string; pence: number }

/** The person's access, from public._access_state_for (the same rule as the app's my_access_state). */
export type AccessState = "owner" | "subscribed" | "trial" | "trial_ended" | "suspended";

export interface PaymentDeps {
  stripe: StripeLike;
  storedCustomerId: (userId: string) => Promise<string | null>;
  /** public.create_payment_record (best effort: a failure never blocks the payment). */
  recordPayment: (args: Record<string, unknown>) => Promise<void>;
  /** A published template_catalog row with a price, by id or slug (service role). null = none. */
  catalogTemplate: (id: string) => Promise<PricedTemplate | null>;
  /** The person's access state. Throws when it cannot be read. */
  accessState: (userId: string) => Promise<AccessState | null>;
  log?: (step: string, details?: unknown) => void;
}
export type Result = { status: number; body: Record<string, unknown> };

export const CURRENCY = "gbp";
/** 50p (Stripe's minimum is 30p) to £10,000. The dearest built-in template is £4,999.99. */
export const MIN_PENCE = 50;
export const MAX_PENCE = 1_000_000;
/** Fields only the server may set. */
export const REFUSED_FIELDS = ["amount", "currency", "itemName", "price", "unit_amount"] as const;
export const INCLUDED_MESSAGE = "This template is included in your plan. You can download it without paying.";

const clip = (v: unknown, n = 200): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);

/** The template's server price, or null when it is not for sale. Built-in ids win over catalogue rows. */
export async function priceFor(id: string, deps: Pick<PaymentDeps, "catalogTemplate">): Promise<PricedTemplate | null> {
  const builtIn = builtInTemplatePrice(id);
  if (builtIn) return { ...builtIn };
  return await deps.catalogTemplate(id);
}

export async function createPayment(user: { id: string; email: string }, payload: Record<string, unknown> | null, origin: string | null, deps: PaymentDeps): Promise<Result> {
  const log = deps.log ?? (() => {});
  const { stripe } = deps;
  const body = (payload && typeof payload === "object" && !Array.isArray(payload) ? payload : {}) as Record<string, unknown>;

  const sent = REFUSED_FIELDS.filter((f) => f in body);
  if (sent.length > 0) {
    log("Refused: the browser sent a price field", { fields: sent });
    return { status: 400, body: { error: "price_set_by_server", message: "The price is set by B2BNEST. Please refresh the page and try again." } };
  }
  const templateId = typeof body.template_id === "string" ? body.template_id.trim() : "";
  if (!templateId || templateId.length > 100) return { status: 400, body: { error: "template_required" } };

  const template = await priceFor(templateId, deps);
  if (!template) return { status: 404, body: { error: "unknown_template", message: "This template is not for sale." } };
  if (!Number.isInteger(template.pence) || template.pence === 0) {
    return { status: 400, body: { error: "free_template", message: "This template is free. Nothing to pay." } };
  }
  if (template.pence < MIN_PENCE || template.pence > MAX_PENCE) {
    log("Refused: template price outside the allowed range", { template: template.id, pence: template.pence });
    return { status: 400, body: { error: "invalid_price", message: "This template cannot be bought right now." } };
  }

  // Plans and trials include every template: never charge for one (the same rule the Template card shows).
  let access: AccessState | null;
  try {
    access = await deps.accessState(user.id);
  } catch (e) {
    log("Access state could not be read", { error: (e as Error).message });
    return { status: 503, body: { error: "access_unknown", message: "We could not check your plan. Nothing was charged. Please try again." } };
  }
  if (access === "suspended") return { status: 403, body: { error: "account_suspended" } };
  if (access === "owner" || access === "subscribed" || access === "trial") {
    return { status: 200, body: { included: true, message: INCLUDED_MESSAGE, template_id: template.id } };
  }

  const customerEmail = user.email ?? "";
  // The caller's own verified customer, if any. With none, Stripe takes the email (guest checkout, as before).
  // A same-email customer that isn't provably theirs is never used.
  const resolved = await resolveVerifiedCustomer(stripe, { id: user.id, email: customerEmail }, await deps.storedCustomerId(user.id));
  if ("reason" in resolved && isUnverified(resolved.reason)) {
    log("Billing account not verified", { reason: resolved.reason });
    return billingLinkError(resolved.reason);
  }
  const customerId: string | undefined = resolved.customerId ?? undefined;
  const metadata = { type: "template_purchase", template_id: template.id, user_id: user.id };

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    customer_email: customerId ? undefined : customerEmail,
    client_reference_id: user.id,
    metadata,
    line_items: [{ price_data: { currency: CURRENCY, product_data: { name: template.title }, unit_amount: template.pence }, quantity: 1 }],
    mode: "payment",
    success_url: `${origin}/payment-success?session_id={CHECKOUT_SESSION_ID}&template_id=${encodeURIComponent(template.id)}`,
    cancel_url: `${origin}/pricing`,
  });
  log("Stripe payment session created", { sessionId: session.id, template: template.id });

  const buyer = (body.buyerInfo && typeof body.buyerInfo === "object" ? body.buyerInfo : {}) as Record<string, unknown>;
  try {
    await deps.recordPayment({
      p_stripe_session_id: session.id, p_customer_email: customerEmail, p_amount: template.pence, p_item_name: template.title,
      p_user_id: user.id, p_customer_name: clip(buyer.fullName), p_company_name: clip(buyer.companyName),
      p_contact_number: clip(buyer.contactNumber, 50), p_currency: CURRENCY,
      p_metadata: { session_created_at: new Date().toISOString(), origin, stripe_customer_id: customerId || null, ...metadata },
    });
  } catch (e) {
    log("Error storing payment record", { error: (e as Error).message }); // continue: never fail the payment for this
  }
  return { status: 200, body: { id: session.id, url: session.url, status: session.status, amount: template.pence, currency: CURRENCY } };
}
