import { assert, assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { automaticTaxFromEnv, type CheckoutDeps, startCheckout } from "./handler.ts";
import { activeSub, fakeStripe, type FakeCustomer } from "../_shared/stripe_fake_test.ts";

const user = { id: "u-ana", email: "ana@example.test" };
const ORIGIN = "https://www.b2bnest.online";
function deps(customers: FakeCustomer[] = [], opts: { stored?: string | null; member?: boolean; subs?: unknown[]; invoices?: unknown[]; usdEnabled?: boolean; eurEnabled?: boolean; automaticTax?: boolean; missingLookupKeys?: string[] } = {}) {
  const f = fakeStripe({ customers, subscriptions: opts.subs ?? [], invoices: opts.invoices ?? [], missingLookupKeys: opts.missingLookupKeys });
  const d: CheckoutDeps = {
    stripe: f.stripe, isActiveMember: async () => opts.member ?? true, storedCustomerId: async () => opts.stored ?? null,
    ...(opts.usdEnabled === undefined ? {} : { usdEnabled: opts.usdEnabled }),
    ...(opts.eurEnabled === undefined ? {} : { eurEnabled: opts.eurEnabled }),
    ...(opts.automaticTax === undefined ? {} : { automaticTax: opts.automaticTax }),
  };
  return { f, d };
}
const sessionCreates = (f: ReturnType<typeof fakeStripe>) => f.writes.filter((w) => w.op === "checkout.sessions.create");
const customerCreates = (f: ReturnType<typeof fakeStripe>) => f.writes.filter((w) => w.op === "customers.create");

// The exact parameters today's code sends to Stripe for a new subscriber (Solo, monthly).
const EXPECTED_SESSION = (customer: string) => ({
  customer,
  mode: "subscription",
  line_items: [{ price: "price_b2bnest_starter_monthly_gbp", quantity: 1 }],
  allow_promotion_codes: false,
  success_url: `${ORIGIN}/payment-success?session_id={CHECKOUT_SESSION_ID}&create_invoice=true`,
  cancel_url: `${ORIGIN}/pricing`,
  client_reference_id: "u-ana",
  subscription_data: { metadata: { supabase_user_id: "u-ana", b2bnest_plan: "starter", b2bnest_interval: "month", organization_id: "" } },
  metadata: { supabase_user_id: "u-ana", b2bnest_plan: "starter", b2bnest_interval: "month", organization_id: "" },
  adaptive_pricing: { enabled: false },
});

Deno.test("regression: a new user gets exactly today's Stripe calls (one customer with ownership metadata, the same session)", async () => {
  const { f, d } = deps();
  const r = await startCheckout(user, { planId: "starter", isAnnual: false }, ORIGIN, d);
  assertEquals(r.status, 200);
  assertEquals(customerCreates(f).map((w) => w.params), [{ email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } }]);
  assertEquals(sessionCreates(f).map((w) => w.params), [EXPECTED_SESSION("cus_new_1")]);
});

Deno.test("an existing customer verified as this user's is reused, nothing created; same session parameters", async () => {
  const { f, d } = deps([{ id: "cus_ana", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } }]);
  const r = await startCheckout(user, { planId: "starter" }, ORIGIN, d);
  assertEquals(r.status, 200);
  assertEquals(customerCreates(f), []);
  assertEquals(sessionCreates(f).map((w) => w.params), [EXPECTED_SESSION("cus_ana")]);
});

Deno.test("a stored customer that still exists is kept even without metadata (existing subscribers keep working)", async () => {
  const { f, d } = deps([{ id: "cus_legacy", email: "ana@example.test" }], { stored: "cus_legacy" });
  const r = await startCheckout(user, { planId: "starter" }, ORIGIN, d);
  assertEquals(r.status, 200);
  assertEquals(sessionCreates(f)[0].params.customer, "cus_legacy");
  assertEquals(customerCreates(f), []);
});

Deno.test("a customer with the same email OWNED BY SOMEONE ELSE is never used: clear error, nothing created or charged", async () => {
  const { f, d } = deps([{ id: "cus_bob", email: "ana@example.test", metadata: { supabase_user_id: "u-bob" } }]);
  const r = await startCheckout(user, { planId: "starter" }, ORIGIN, d);
  assertEquals(r.status, 409);
  assertEquals(r.body.error, "billing_account_unverified");
  assertEquals(f.writes, []);
});

Deno.test("a customer with the same email and NO ownership metadata is not guessed: clear error, nothing written", async () => {
  const { f, d } = deps([{ id: "cus_dash", email: "ana@example.test" }]);
  const r = await startCheckout(user, { planId: "starter" }, ORIGIN, d);
  assertEquals([r.status, r.body.error], [409, "billing_account_unverified"]);
  assertEquals(f.writes, []);
});

Deno.test("two customers with this email (ambiguous): clear error, nothing written", async () => {
  const m = { supabase_user_id: "u-ana" };
  const { f, d } = deps([{ id: "c1", email: "ana@example.test", metadata: m }, { id: "c2", email: "ana@example.test", metadata: m }]);
  const r = await startCheckout(user, { planId: "starter" }, ORIGIN, d);
  assertEquals([r.status, r.body.error], [409, "billing_account_unverified"]);
  assertEquals(f.writes, []);
});

Deno.test("stored id gone and no email match: a NEW customer with ownership metadata", async () => {
  const { f, d } = deps([], { stored: "cus_deleted" });
  const r = await startCheckout(user, { planId: "starter" }, ORIGIN, d);
  assertEquals(r.status, 200);
  assertEquals(customerCreates(f).map((w) => w.params.metadata), [{ supabase_user_id: "u-ana" }]);
});

Deno.test("a stored customer whose metadata names ANOTHER user is refused", async () => {
  const { f, d } = deps([{ id: "cus_x", email: "ana@example.test", metadata: { supabase_user_id: "u-bob" } }], { stored: "cus_x" });
  const r = await startCheckout(user, { planId: "starter" }, ORIGIN, d);
  assertEquals([r.status, r.body.error], [409, "billing_account_unverified"]);
  assertEquals(f.writes, []);
});

Deno.test("the duplicate-subscription guard still runs on the verified customer", async () => {
  const { f, d } = deps([{ id: "cus_ana", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } }], { subs: [activeSub("sub_1", "cus_ana")] });
  const r = await startCheckout(user, { planId: "starter" }, ORIGIN, d);
  assertEquals([r.status, r.body.error], [409, "already_subscribed"]);
  assertEquals(sessionCreates(f), []);
});

Deno.test("company path: a non-member is refused before Stripe is touched", async () => {
  const { f, d } = deps([], { member: false });
  const r = await startCheckout(user, { planId: "starter", organizationId: "org-1" }, ORIGIN, d);
  assertEquals(r.status, 403);
  assertEquals([f.writes.length, f.reads.length], [0, 0]);
});

Deno.test("company path: an active member's checkout records the company only as metadata", async () => {
  const { f, d } = deps();
  const r = await startCheckout(user, { planId: "starter", organizationId: "org-1" }, ORIGIN, d);
  assertEquals(r.status, 200);
  assert(sessionCreates(f)[0].params.metadata.organization_id === "org-1");
});

// ---------------------------------------------------------------------------------------------------------------------
// US dollar prices (live since 28 Dec 2026) and optional Stripe Tax (off)

const ana = (extra: Partial<FakeCustomer> = {}): FakeCustomer => ({ id: "cus_ana", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" }, ...extra });
const cancelledSub = (currency: string) => ({ id: "sub_old", customer: "cus_ana", status: "canceled", currency, items: { data: [] } });

Deno.test("default (no currency, no tax secret): the session is byte-for-byte today's, and the response says gbp", async () => {
  for (const payload of [{ planId: "starter", isAnnual: false }, { planId: "starter", currency: "gbp" }, { planId: "starter", currency: null }]) {
    const { f, d } = deps();
    const r = await startCheckout(user, payload, ORIGIN, d);
    assertEquals(r.status, 200);
    assertEquals(sessionCreates(f).map((w) => w.params), [EXPECTED_SESSION("cus_new_1")]);
    assertEquals(JSON.stringify(sessionCreates(f)[0].params), JSON.stringify(EXPECTED_SESSION("cus_new_1")));
    assertEquals([r.body.currency, r.body.currencyLocked], ["gbp", false]);
  }
});

Deno.test("USD is on by default now: a USD checkout uses the USD price", async () => {
  const { f, d } = deps();
  const r = await startCheckout(user, { planId: "professional", currency: "usd" }, ORIGIN, d);
  assertEquals([r.status, r.body.currency], [200, "usd"]);
  assertEquals(sessionCreates(f)[0].params.line_items, [{ price: "price_b2bnest_business_monthly_usd", quantity: 1 }]);
});

Deno.test("if the server switch is turned off again, USD is refused with 400 currency_not_available; nothing touched", async () => {
  const { f, d } = deps([], { usdEnabled: false });
  const r = await startCheckout(user, { planId: "professional", currency: "usd" }, ORIGIN, d);
  assertEquals([r.status, r.body.error], [400, "currency_not_available"]);
  assertEquals([f.writes.length, f.reads.length], [0, 0]);
});

Deno.test("an unknown currency is refused before Stripe is touched", async () => {
  for (const currency of ["jpy", "USD", "EUR", 1, {}]) {
    const { f, d } = deps([], { usdEnabled: true });
    const r = await startCheckout(user, { planId: "starter", currency }, ORIGIN, d);
    assertEquals([r.status, r.body.error], [400, "invalid_currency"], String(currency));
    assertEquals(f.writes, []);
  }
});

Deno.test("USD allowed when the server switch is on: USD price, same session otherwise, response says usd", async () => {
  const { f, d } = deps([], { usdEnabled: true });
  const r = await startCheckout(user, { planId: "professional", isAnnual: true, currency: "usd" }, ORIGIN, d);
  assertEquals(r.status, 200);
  const params = sessionCreates(f)[0].params;
  assertEquals(params.line_items, [{ price: "price_b2bnest_business_annual_usd", quantity: 1 }]);
  assertEquals(params.automatic_tax, undefined);
  assertEquals([r.body.currency, r.body.currencyLocked], ["usd", false]);
});

Deno.test("a customer whose Stripe currency is gbp is forced to GBP even when USD is asked for", async () => {
  const { f, d } = deps([ana({ currency: "gbp" })], { usdEnabled: true });
  const r = await startCheckout(user, { planId: "starter", currency: "usd" }, ORIGIN, d);
  assertEquals(r.status, 200);
  assertEquals(sessionCreates(f)[0].params.line_items[0].price, "price_b2bnest_starter_monthly_gbp");
  assertEquals([r.body.currency, r.body.currencyLocked], ["gbp", true]);
});

Deno.test("GBP history from an earlier (cancelled) subscription or an invoice also forces GBP", async () => {
  for (const history of [{ subs: [cancelledSub("gbp")] }, { invoices: [{ id: "in_1", customer: "cus_ana", currency: "gbp" }] }]) {
    const { f, d } = deps([ana()], { usdEnabled: true, ...history });
    const r = await startCheckout(user, { planId: "enterprise", currency: "usd" }, ORIGIN, d);
    assertEquals(r.status, 200, JSON.stringify(history));
    assertEquals(sessionCreates(f)[0].params.line_items[0].price, "price_b2bnest_scale_monthly_gbp");
    assertEquals([r.body.currency, r.body.currencyLocked], ["gbp", true]);
  }
});

Deno.test("USD history forces USD for a GBP request (switch on, the default), and is refused (not switched) if it is turned off", async () => {
  const on = deps([ana({ currency: "usd" })]);
  const r = await startCheckout(user, { planId: "starter" }, ORIGIN, on.d);
  assertEquals([r.status, r.body.currency, r.body.currencyLocked], [200, "usd", true]);
  assertEquals(sessionCreates(on.f)[0].params.line_items[0].price, "price_b2bnest_starter_monthly_usd");

  const off = deps([ana({ currency: "usd" })], { usdEnabled: false });
  const r2 = await startCheckout(user, { planId: "starter" }, ORIGIN, off.d);
  assertEquals([r2.status, r2.body.error, r2.body.currency], [400, "currency_not_available", "usd"]);
  assertEquals(sessionCreates(off.f), []);
});

Deno.test("a customer billed in another currency (jpy) is never switched: clear 409, no session", async () => {
  const { f, d } = deps([ana({ currency: "jpy" })], { usdEnabled: true, eurEnabled: true });
  const r = await startCheckout(user, { planId: "starter" }, ORIGIN, d);
  assertEquals([r.status, r.body.error], [409, "currency_not_supported"]);
  assertEquals(sessionCreates(f), []);
});

Deno.test("a missing USD price gives the same 503 plan_not_available as a missing GBP price; nothing created", async () => {
  const usd = deps([], { usdEnabled: true, missingLookupKeys: ["b2bnest_business_monthly_usd"] });
  const r = await startCheckout(user, { planId: "professional", currency: "usd" }, ORIGIN, usd.d);
  const gbp = deps([], { missingLookupKeys: ["b2bnest_business_monthly_gbp"] });
  const r2 = await startCheckout(user, { planId: "professional" }, ORIGIN, gbp.d);
  assertEquals([r.status, r.body.error, r.body.message], [503, "plan_not_available", r2.body.message]);
  assertEquals([r2.status, r2.body.error], [503, "plan_not_available"]);
  assertEquals([sessionCreates(usd.f), sessionCreates(gbp.f)], [[], []]);
});

Deno.test("Stripe Tax: on only when STRIPE_AUTOMATIC_TAX is exactly \"true\"", () => {
  assertEquals([undefined, null, "", "false", "TRUE", "True", "1", "yes", " true", "true"].map(automaticTaxFromEnv),
    [false, false, false, false, false, false, false, false, false, true]);
});

Deno.test("Stripe Tax on: the four tax fields are added, nothing else changes", async () => {
  const { f, d } = deps([], { automaticTax: true });
  const r = await startCheckout(user, { planId: "starter" }, ORIGIN, d);
  assertEquals(r.status, 200);
  assertEquals(sessionCreates(f)[0].params, {
    ...EXPECTED_SESSION("cus_new_1"),
    automatic_tax: { enabled: true },
    billing_address_collection: "required",
    tax_id_collection: { enabled: true },
    customer_update: { address: "auto", name: "auto" },
  });
});

Deno.test("Stripe Tax off (explicitly false): identical to today's session", async () => {
  const { f, d } = deps([], { automaticTax: false });
  await startCheckout(user, { planId: "starter" }, ORIGIN, d);
  assertEquals(JSON.stringify(sessionCreates(f)[0].params), JSON.stringify(EXPECTED_SESSION("cus_new_1")));
});

Deno.test("Adaptive Pricing is always off: GBP and USD, Stripe Tax on or off, new or existing customer", async () => {
  for (const currency of ["gbp", "usd"] as const) {
    for (const automaticTax of [undefined, false, true]) {
      for (const customers of [[], [{ id: "cus_ana", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } }]]) {
        const { f, d } = deps(customers, { automaticTax });
        const r = await startCheckout(user, { planId: "professional", isAnnual: true, currency }, ORIGIN, d);
        const label = `${currency} tax=${automaticTax} customers=${customers.length}`;
        assertEquals([r.status, r.body.currency], [200, currency], label);
        const params = sessionCreates(f)[0].params;
        assertEquals(params.adaptive_pricing, { enabled: false }, label);
        assertEquals(params.line_items, [{ price: `price_b2bnest_business_annual_${currency}`, quantity: 1 }], label);
      }
    }
  }
});

Deno.test("a brand-new customer has no history to read: no extra Stripe reads", async () => {
  const { f, d } = deps();
  await startCheckout(user, { planId: "starter" }, ORIGIN, d);
  assert(!f.reads.some((r) => r.startsWith("invoices.list") || r.startsWith("customers.retrieve")));
});

Deno.test("index.ts passes the tax switch only from STRIPE_AUTOMATIC_TAX via automaticTaxFromEnv", async () => {
  const src = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
  assert(src.includes('automaticTax: automaticTaxFromEnv(Deno.env.get("STRIPE_AUTOMATIC_TAX"))'));
  assert(!/usdEnabled/.test(src), "the USD switch comes from _shared/plans.ts only");
  assert(!/eurEnabled/.test(src), "the EUR switch comes from _shared/plans.ts only");
});

// Euro prices (owner decision 30 Dec 2026): dormant. The server refuses EUR until its own switch is on.
Deno.test("EUR is refused with 400 currency_not_available if the EUR switch is turned off; nothing touched", async () => {
  const { f, d } = deps([], { eurEnabled: false });
  const r = await startCheckout(user, { planId: "professional", currency: "eur" }, ORIGIN, d);
  assertEquals([r.status, r.body.error, r.body.message], [400, "currency_not_available", "Prices in euros aren't available yet. Nothing has been charged."]);
  assertEquals([f.writes.length, f.reads.length], [0, 0]);
});

Deno.test("the USD switch never opens EUR, and the EUR switch never opens USD", async () => {
  const a = deps([], { usdEnabled: true, eurEnabled: false });
  assertEquals((await startCheckout(user, { planId: "starter", currency: "eur" }, ORIGIN, a.d)).body.error, "currency_not_available");
  const b = deps([], { usdEnabled: false, eurEnabled: true });
  assertEquals((await startCheckout(user, { planId: "starter", currency: "usd" }, ORIGIN, b.d)).body.error, "currency_not_available");
});

Deno.test("EUR allowed when its switch is on: EUR price, Adaptive Pricing off, response says eur", async () => {
  for (const automaticTax of [undefined, true]) {
    const { f, d } = deps([], { eurEnabled: true, automaticTax });
    const r = await startCheckout(user, { planId: "professional", isAnnual: true, currency: "eur" }, ORIGIN, d);
    assertEquals([r.status, r.body.currency, r.body.currencyLocked], [200, "eur", false]);
    const params = sessionCreates(f)[0].params;
    assertEquals(params.line_items, [{ price: "price_b2bnest_business_annual_eur", quantity: 1 }]);
    assertEquals(params.adaptive_pricing, { enabled: false });
  }
});

Deno.test("a customer already billed in EUR stays in EUR whatever is asked; GBP history forces GBP over an EUR request", async () => {
  const eurLocked = deps([ana({ currency: "eur" })], { eurEnabled: true });
  const r = await startCheckout(user, { planId: "starter", currency: "usd" }, ORIGIN, eurLocked.d);
  assertEquals([r.status, r.body.currency, r.body.currencyLocked], [200, "eur", true]);
  assertEquals(sessionCreates(eurLocked.f)[0].params.line_items[0].price, "price_b2bnest_starter_monthly_eur");

  for (const history of [{ subs: [cancelledSub("gbp")] }, { invoices: [{ id: "in_1", customer: "cus_ana", currency: "gbp" }] }]) {
    const { f, d } = deps([ana()], { eurEnabled: true, ...history });
    const g = await startCheckout(user, { planId: "enterprise", currency: "eur" }, ORIGIN, d);
    assertEquals([g.status, g.body.currency, g.body.currencyLocked], [200, "gbp", true], JSON.stringify(history));
    assertEquals(sessionCreates(f)[0].params.line_items[0].price, "price_b2bnest_scale_monthly_gbp");
  }
});

Deno.test("EUR history if the EUR switch is turned off: refused (not switched to GBP), with the EUR message", async () => {
  const { f, d } = deps([ana({ currency: "eur" })], { eurEnabled: false });
  const r = await startCheckout(user, { planId: "starter" }, ORIGIN, d);
  assertEquals([r.status, r.body.error, r.body.currency, r.body.currencyLocked], [400, "currency_not_available", "eur", true]);
  assertEquals(r.body.message, "Prices in euros aren't available yet. Nothing has been charged.");
  assertEquals(sessionCreates(f), []);
});

Deno.test("a missing EUR price in Stripe: 503 plan_not_available, no session, nothing charged", async () => {
  const eur = deps([], { eurEnabled: true, missingLookupKeys: ["b2bnest_business_monthly_eur"] });
  const r = await startCheckout(user, { planId: "professional", currency: "eur" }, ORIGIN, eur.d);
  assertEquals([r.status, r.body.error, r.body.currency], [503, "plan_not_available", "eur"]);
  assertEquals(sessionCreates(eur.f), []);
});

// The live server switch (on since 30 Dec 2026): EUR is on sale with no override.
Deno.test("EUR with the real server switch (on): checkout for the EUR price, Adaptive Pricing off", async () => {
  const { f, d } = deps();
  const r = await startCheckout(user, { planId: "starter", currency: "eur" }, ORIGIN, d);
  assertEquals([r.status, r.body.currency, r.body.currencyLocked], [200, "eur", false]);
  assertEquals(sessionCreates(f)[0].params.line_items, [{ price: "price_b2bnest_starter_monthly_eur", quantity: 1 }]);
  assertEquals(sessionCreates(f)[0].params.adaptive_pricing, { enabled: false });
});
