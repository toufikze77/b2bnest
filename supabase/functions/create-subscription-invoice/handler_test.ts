import { assert, assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { type InvoiceDeps, recordSubscriptionPurchase } from "./handler.ts";
import { activeSub, fakeStripe, type FakeCustomer } from "../_shared/stripe_fake_test.ts";

const user = { id: "u-ana", email: "ana@example.test" };
const ANA: FakeCustomer = { id: "cus_ana", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } };
const session = (over: Record<string, unknown> = {}) => ({
  id: "cs_1", payment_status: "paid", customer: "cus_ana", subscription: "sub_ana", amount_total: 1200, invoice: "in_1",
  client_reference_id: "u-ana", metadata: { supabase_user_id: "u-ana" }, ...over,
});
function deps(customers: FakeCustomer[], sessions: unknown[], opts: { stored?: string | null; subs?: unknown[] } = {}) {
  const f = fakeStripe({ customers, sessions, subscriptions: opts.subs ?? [activeSub("sub_ana", "cus_ana"), activeSub("sub_bob", "cus_bob")] });
  const inserted: Record<string, unknown>[] = [];
  const d: InvoiceDeps = {
    stripe: f.stripe, storedCustomerId: async () => opts.stored ?? null,
    findExpense: async (_u, tag) => inserted.find((e) => String(e.description).includes(tag)) ?? null,
    insertExpense: async (row) => { const e = { id: `exp_${inserted.length + 1}`, ...row }; inserted.push(e); return e; },
  };
  return { f, d, inserted };
}

Deno.test("legitimate user: the paid session is recorded once as an expense (unchanged fields), idempotent", async () => {
  const { d, inserted } = deps([ANA], [session()]);
  const r = await recordSubscriptionPurchase(user, "cs_1", d);
  assertEquals(r.status, 200);
  assertEquals(inserted.length, 1);
  assertEquals([inserted[0].user_id, inserted[0].category, inserted[0].amount, inserted[0].status], ["u-ana", "Software subscription", 12, "paid"]);
  assert(String(inserted[0].description).includes("ref:cs_1"));
  const again = await recordSubscriptionPurchase(user, "cs_1", d);
  assertEquals(again.status, 200);
  assertEquals(inserted.length, 1);
});

Deno.test("a session owned by ANOTHER user is refused even when the customer email matches the caller", async () => {
  // Bob's session whose customer has Ana's email (the old check compared emails only).
  const bobsCustomer: FakeCustomer = { id: "cus_bob", email: "ana@example.test", metadata: { supabase_user_id: "u-bob" } };
  const s = session({ id: "cs_bob", customer: "cus_bob", subscription: "sub_bob", client_reference_id: "u-bob", metadata: { supabase_user_id: "u-bob" } });
  const { d, inserted } = deps([bobsCustomer], [s]);
  const r = await recordSubscriptionPurchase(user, "cs_bob", d);
  assertEquals(r.status, 403);
  assertEquals(inserted, []);
});

Deno.test("a session with no owner at all is refused", async () => {
  const { d, inserted } = deps([ANA], [session({ client_reference_id: null, metadata: {} })]);
  const r = await recordSubscriptionPurchase(user, "cs_1", d);
  assertEquals(r.status, 403);
  assertEquals(inserted, []);
});

Deno.test("session says it is the caller's but its customer is not the caller's verified customer: refused", async () => {
  const other: FakeCustomer = { id: "cus_other", email: "ana@example.test", metadata: { supabase_user_id: "u-bob" } };
  const { d, inserted } = deps([ANA, other], [session({ customer: "cus_other" })], { stored: "cus_ana" });
  const r = await recordSubscriptionPurchase(user, "cs_1", d);
  assertEquals(r.status, 403);
  assertEquals(inserted, []);
});

Deno.test("metadata mismatch: the session's customer belongs to another user (no stored id): refused", async () => {
  const bobs: FakeCustomer = { id: "cus_bob", email: "ana@example.test", metadata: { supabase_user_id: "u-bob" } };
  const { d, inserted } = deps([bobs], [session({ customer: "cus_bob", subscription: "sub_bob" })]);
  const r = await recordSubscriptionPurchase(user, "cs_1", d);
  assertEquals(r.status, 403);
  assertEquals(inserted, []);
});

Deno.test("ambiguous email (two customers, nothing stored): refused, never first-picked", async () => {
  const twin: FakeCustomer = { id: "cus_twin", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } };
  const { d, inserted } = deps([ANA, twin], [session()]);
  const r = await recordSubscriptionPurchase(user, "cs_1", d);
  assertEquals(r.status, 403);
  assertEquals(inserted, []);
});

Deno.test("stored id gone: the session's customer still counts when it is the one verified customer", async () => {
  const { d, inserted } = deps([ANA], [session()], { stored: "cus_gone" });
  const r = await recordSubscriptionPurchase(user, "cs_1", d);
  assertEquals(r.status, 200);
  assertEquals(inserted.length, 1);
});

Deno.test("an unpaid session is not recorded (unchanged)", async () => {
  const { d, inserted } = deps([ANA], [session({ payment_status: "unpaid" })]);
  const r = await recordSubscriptionPurchase(user, "cs_1", d);
  assertEquals(r.status, 500);
  assertEquals(inserted, []);
});

Deno.test("an unknown session id is a 404, nothing recorded", async () => {
  const { d, inserted } = deps([ANA], []);
  const r = await recordSubscriptionPurchase(user, "cs_nope", d);
  assertEquals(r.status, 404);
  assertEquals(inserted, []);
});

Deno.test("the invoice step never writes to Stripe", async () => {
  const { f, d } = deps([ANA], [session()]);
  await recordSubscriptionPurchase(user, "cs_1", d);
  assertEquals(f.writes, []);
});

// US dollar prices: the expense names the right plan and the real currency (never assumed GBP).
Deno.test("a USD subscription is recorded with the right plan and (USD) in the description; a GBP one says (GBP)", async () => {
  const usd = deps([ANA], [session({ amount_total: 7400 })], { subs: [activeSub("sub_ana", "cus_ana", "b2bnest_business_monthly_usd")] });
  await recordSubscriptionPurchase(user, "cs_1", usd.d);
  assertEquals(usd.inserted[0].amount, 74);
  assert(String(usd.inserted[0].description).startsWith("B2BNEST Business (Monthly) · Invoice B2B-0001 (USD) "), String(usd.inserted[0].description));
  const gbp = deps([ANA], [session()]);
  await recordSubscriptionPurchase(user, "cs_1", gbp.d);
  assert(String(gbp.inserted[0].description).startsWith("B2BNEST Solo (Monthly) · Invoice B2B-0001 (GBP) "), String(gbp.inserted[0].description));
});

Deno.test("a USD price without a lookup key never resolves to a GBP plan name by amount", async () => {
  const sub = { ...activeSub("sub_ana", "cus_ana"), items: { data: [{ price: { id: "price_x", unit_amount: 5900, currency: "usd", recurring: { interval: "month" } } }] } };
  const { d, inserted } = deps([ANA], [session()], { subs: [sub] });
  await recordSubscriptionPurchase(user, "cs_1", d);
  assert(String(inserted[0].description).startsWith("B2BNEST Subscription Plan"), String(inserted[0].description));
});

// Euro prices: the expense names the right plan and (EUR); an EUR amount never resolves to a GBP plan name.
Deno.test("an EUR subscription is recorded with the right plan and (EUR) in the description", async () => {
  const eur = deps([ANA], [session({ amount_total: 6900 })], { subs: [activeSub("sub_ana", "cus_ana", "b2bnest_business_monthly_eur")] });
  await recordSubscriptionPurchase(user, "cs_1", eur.d);
  assertEquals(eur.inserted[0].amount, 69);
  assert(String(eur.inserted[0].description).startsWith("B2BNEST Business (Monthly) · Invoice B2B-0001 (EUR) "), String(eur.inserted[0].description));
});

Deno.test("an EUR price without a lookup key never resolves to a GBP plan name by amount", async () => {
  const sub = { ...activeSub("sub_ana", "cus_ana"), items: { data: [{ price: { id: "price_x", unit_amount: 5900, currency: "eur", recurring: { interval: "month" } } }] } };
  const { d, inserted } = deps([ANA], [session()], { subs: [sub] });
  await recordSubscriptionPurchase(user, "cs_1", d);
  assert(String(inserted[0].description).startsWith("B2BNEST Subscription Plan"), String(inserted[0].description));
});
