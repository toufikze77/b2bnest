import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { createPayment, INCLUDED_MESSAGE, type AccessState, type PaymentDeps, type PricedTemplate } from "./handler.ts";
import { fakeStripe, type FakeCustomer } from "../_shared/stripe_fake_test.ts";

const user = { id: "u-ana", email: "ana@example.test" };
const ORIGIN = "https://www.b2bnest.online";
// Template "1" is the built-in NDA: £19.99 on the server (supabase/functions/_shared/template-prices.ts).
const body = { template_id: "1", buyerInfo: { fullName: "Ana", companyName: "Ana Ltd", contactNumber: "0100" } };
const NDA = "Comprehensive Non-Disclosure Agreement (NDA)";
function deps(customers: FakeCustomer[], stored: string | null = null, opts: { access?: AccessState | null | Error; catalog?: Record<string, PricedTemplate> } = {}) {
  const f = fakeStripe({ customers });
  const recorded: Record<string, unknown>[] = [];
  const d: PaymentDeps = {
    stripe: f.stripe, storedCustomerId: async () => stored, recordPayment: async (a) => { recorded.push(a); },
    catalogTemplate: async (id) => opts.catalog?.[id] ?? null,
    accessState: async () => { if (opts.access instanceof Error) throw opts.access; return opts.access === undefined ? "trial_ended" : opts.access; },
  };
  return { f, d, recorded };
}
const sessions = (f: ReturnType<typeof fakeStripe>) => f.writes.filter((w) => w.op === "checkout.sessions.create").map((w) => w.params);
const EXPECTED = (who: { customer?: string; customer_email?: string }) => ({
  customer: who.customer, customer_email: who.customer_email,
  client_reference_id: "u-ana", metadata: { type: "template_purchase", template_id: "1", user_id: "u-ana" },
  line_items: [{ price_data: { currency: "gbp", product_data: { name: NDA }, unit_amount: 1999 }, quantity: 1 }],
  mode: "payment", success_url: `${ORIGIN}/payment-success?session_id={CHECKOUT_SESSION_ID}&template_id=1`, cancel_url: `${ORIGIN}/pricing`,
});

Deno.test("regression: no customer yet → guest checkout by email, exactly today's parameters, nothing created", async () => {
  const { f, d, recorded } = deps([]);
  const r = await createPayment(user, body, ORIGIN, d);
  assertEquals(r.status, 200);
  assertEquals(sessions(f), [EXPECTED({ customer_email: "ana@example.test" })]);
  assertEquals(f.writes.filter((w) => w.op === "customers.create"), []);
  assertEquals(recorded.length, 1);
});

Deno.test("legitimate user: their verified customer is used, exactly today's parameters", async () => {
  const { f, d } = deps([{ id: "cus_ana", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } }]);
  const r = await createPayment(user, body, ORIGIN, d);
  assertEquals(r.status, 200);
  assertEquals(sessions(f), [EXPECTED({ customer: "cus_ana" })]);
});

Deno.test("a stored customer that still exists is used", async () => {
  const { f, d } = deps([{ id: "cus_legacy", email: "ana@example.test" }], "cus_legacy");
  await createPayment(user, body, ORIGIN, d);
  assertEquals(sessions(f)[0].customer, "cus_legacy");
});

Deno.test("ANOTHER user's customer with the same email is never used: clear error, no session", async () => {
  const { f, d, recorded } = deps([{ id: "cus_bob", email: "ana@example.test", metadata: { supabase_user_id: "u-bob" } }]);
  const r = await createPayment(user, body, ORIGIN, d);
  assertEquals(r.status, 409);
  assertEquals(r.body.error, "billing_account_unverified");
  assertEquals(f.writes, []);
  assertEquals(recorded, []);
});

Deno.test("a same-email customer without ownership metadata is not used", async () => {
  const { f, d } = deps([{ id: "cus_x", email: "ana@example.test" }]);
  const r = await createPayment(user, body, ORIGIN, d);
  assertEquals(r.status, 409);
  assertEquals(f.writes, []);
});

Deno.test("ambiguous email: refused, never first-picked", async () => {
  const m = { metadata: { supabase_user_id: "u-ana" } };
  const { f, d } = deps([{ id: "a", email: "ana@example.test", ...m }, { id: "b", email: "ana@example.test", ...m }]);
  const r = await createPayment(user, body, ORIGIN, d);
  assertEquals(r.status, 409);
  assertEquals(f.writes, []);
});

Deno.test("stored id gone and no verified match → guest checkout (no one else's customer)", async () => {
  const { f, d } = deps([], "cus_gone");
  const r = await createPayment(user, body, ORIGIN, d);
  assertEquals(r.status, 200);
  assertEquals(sessions(f), [EXPECTED({ customer_email: "ana@example.test" })]);
});

Deno.test("security-1: a price, currency or item name from the browser is refused before Stripe", async () => {
  for (const extra of [{ amount: 50 }, { amount: 1999 }, { currency: "usd" }, { itemName: "Cheap" }, { unit_amount: 1 }, { price: 0.5 }]) {
    const { f, d, recorded } = deps([]);
    const r = await createPayment(user, { ...body, ...extra }, ORIGIN, d);
    assertEquals(r.status, 400, JSON.stringify(extra));
    assertEquals(r.body.error, "price_set_by_server");
    assertEquals([f.reads, f.writes, recorded], [[], [], []]);
  }
});

Deno.test("security-1: the old request shape (amount, no template) is refused", async () => {
  const { f, d } = deps([]);
  const r = await createPayment(user, { amount: 1999, currency: "gbp", itemName: "NDA template" }, ORIGIN, d);
  assertEquals(r.status, 400);
  assertEquals(f.writes, []);
});

Deno.test("security-1: the server's price and title are charged, in GBP, and recorded with the template", async () => {
  const { f, d, recorded } = deps([]);
  const r = await createPayment(user, { template_id: "5" }, ORIGIN, d);
  assertEquals(r.status, 200);
  const s = sessions(f)[0] as Record<string, any>;
  assertEquals(s.line_items[0].price_data, { currency: "gbp", product_data: { name: "Business Plan Template - Comprehensive" }, unit_amount: 4999 });
  assertEquals(s.metadata, { type: "template_purchase", template_id: "5", user_id: "u-ana" });
  assertEquals(recorded[0].p_amount, 4999);
  assertEquals(recorded[0].p_currency, "gbp");
  assertEquals((recorded[0].p_metadata as Record<string, unknown>).template_id, "5");
});

Deno.test("security-1: unknown, missing or free templates are refused and nothing is charged", async () => {
  for (const [payload, status, code] of [
    [{ template_id: "999" }, 404, "unknown_template"], [{}, 400, "template_required"], [{ template_id: "2" }, 400, "free_template"],
    [{ template_id: "x".repeat(101) }, 400, "template_required"],
  ] as const) {
    const { f, d, recorded } = deps([]);
    const r = await createPayment(user, payload as Record<string, unknown>, ORIGIN, d);
    assertEquals([r.status, r.body.error], [status, code]);
    assertEquals([f.writes, recorded], [[], []]);
  }
});

Deno.test("security-1: a catalogue template is sold at its own price; out of range or zero is refused", async () => {
  const catalog = {
    "kit": { id: "c-1", title: "Sales kit", pence: 2500 }, "zero": { id: "c-2", title: "Free kit", pence: 0 },
    "huge": { id: "c-3", title: "Huge", pence: 5_000_000 }, "tiny": { id: "c-4", title: "Tiny", pence: 10 },
  };
  const ok = deps([], null, { catalog });
  assertEquals((await createPayment(user, { template_id: "kit" }, ORIGIN, ok.d)).status, 200);
  assertEquals((sessions(ok.f)[0] as Record<string, any>).line_items[0].price_data.unit_amount, 2500);
  for (const [id, code] of [["zero", "free_template"], ["huge", "invalid_price"], ["tiny", "invalid_price"]]) {
    const x = deps([], null, { catalog });
    const r = await createPayment(user, { template_id: id }, ORIGIN, x.d);
    assertEquals([r.status, r.body.error], [400, code]);
    assertEquals(x.f.writes, []);
  }
});

Deno.test("security-1: a person with a plan or trial is not charged: 'included in your plan'", async () => {
  for (const access of ["subscribed", "trial", "owner"] as const) {
    const { f, d, recorded } = deps([], null, { access });
    const r = await createPayment(user, body, ORIGIN, d);
    assertEquals(r, { status: 200, body: { included: true, message: INCLUDED_MESSAGE, template_id: "1" } });
    assertEquals([f.reads, f.writes, recorded], [[], [], []]);
  }
});

Deno.test("security-1: access unknown or account suspended: nothing is charged", async () => {
  const a = deps([], null, { access: new Error("db down") });
  assertEquals((await createPayment(user, body, ORIGIN, a.d)).status, 503);
  const b = deps([], null, { access: "suspended" });
  assertEquals((await createPayment(user, body, ORIGIN, b.d)).status, 403);
  assertEquals([a.f.writes, b.f.writes], [[], []]);
});
