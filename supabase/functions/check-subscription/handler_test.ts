import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { checkSubscription, type CheckDeps } from "./handler.ts";
import { activeSub, fakeStripe, type FakeCustomer } from "../_shared/stripe_fake_test.ts";

const user = { id: "u-ana", email: "ana@example.test" };
function deps(customers: FakeCustomer[], subs: unknown[] = [], stored: string | null = null) {
  const f = fakeStripe({ customers, subscriptions: subs });
  const rows: Record<string, unknown>[] = [];
  const d: CheckDeps = { stripe: f.stripe, storedCustomerId: async () => stored, upsertSubscriber: async (row) => { rows.push(row); } };
  return { f, d, rows };
}

Deno.test("legitimate user: verified customer's subscription is synced onto the caller (unchanged fields)", async () => {
  const { d, rows } = deps([{ id: "cus_ana", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } }], [activeSub("sub_ana", "cus_ana")]);
  const r = await checkSubscription(user, d);
  assertEquals(r.status, 200);
  assertEquals(r.body.subscribed, true);
  assertEquals(r.body.plan_key, "starter");
  assertEquals(rows.length, 1);
  assertEquals([rows[0].email, rows[0].user_id, rows[0].stripe_customer_id, rows[0].stripe_subscription_id], ["ana@example.test", "u-ana", "cus_ana", "sub_ana"]);
});

Deno.test("a stored customer that still exists is used even without metadata (existing subscribers keep working)", async () => {
  const { d, rows } = deps([{ id: "cus_legacy", email: "ana@example.test" }], [activeSub("sub_l", "cus_legacy")], "cus_legacy");
  const r = await checkSubscription(user, d);
  assertEquals(r.body.subscribed, true);
  assertEquals(rows[0].stripe_customer_id, "cus_legacy");
});

Deno.test("no Stripe customer at all: free state written for the caller, no customer id (unchanged)", async () => {
  const { d, rows } = deps([]);
  const r = await checkSubscription(user, d);
  assertEquals(r.body, { subscribed: false, subscription_tier: "free" });
  assertEquals(rows.length, 1);
  assertEquals(rows[0].stripe_customer_id, null);
});

Deno.test("ANOTHER user's customer with the same email (and an active subscription) is never written onto the caller", async () => {
  const { d, rows } = deps([{ id: "cus_bob", email: "ana@example.test", metadata: { supabase_user_id: "u-bob" } }], [activeSub("sub_bob", "cus_bob")]);
  const r = await checkSubscription(user, d);
  assertEquals(r.status, 409);
  assertEquals(r.body.error, "billing_account_unverified");
  assertEquals(rows, []);
});

Deno.test("a same-email customer with no ownership metadata is not trusted: nothing written", async () => {
  const { d, rows } = deps([{ id: "cus_x", email: "ana@example.test" }], [activeSub("sub_x", "cus_x")]);
  const r = await checkSubscription(user, d);
  assertEquals(r.status, 409);
  assertEquals(rows, []);
});

Deno.test("ambiguous email (two customers): nothing written, never first-picked", async () => {
  const m = { metadata: { supabase_user_id: "u-ana" } };
  const { d, rows } = deps([{ id: "cus_a", email: "ana@example.test", ...m }, { id: "cus_b", email: "ana@example.test", ...m }], [activeSub("sub_b", "cus_b")]);
  const r = await checkSubscription(user, d);
  assertEquals(r.status, 409);
  assertEquals(rows, []);
});

Deno.test("stored id gone and no verified match: free state, the dead id is cleared", async () => {
  const { d, rows } = deps([], [], "cus_gone");
  const r = await checkSubscription(user, d);
  assertEquals(r.body.subscribed, false);
  assertEquals(rows[0].stripe_customer_id, null);
});

Deno.test("stored id gone but one verified customer exists: that one is used", async () => {
  const { d, rows } = deps([{ id: "cus_ana2", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } }], [activeSub("sub_2", "cus_ana2")], "cus_gone");
  const r = await checkSubscription(user, d);
  assertEquals(r.body.subscribed, true);
  assertEquals(rows[0].stripe_customer_id, "cus_ana2");
});

Deno.test("a stored customer whose metadata names ANOTHER user is refused: nothing written", async () => {
  const { d, rows } = deps([{ id: "cus_bob", email: "bob@example.test", metadata: { supabase_user_id: "u-bob" } }], [activeSub("sub_bob", "cus_bob")], "cus_bob");
  const r = await checkSubscription(user, d);
  assertEquals(r.status, 409);
  assertEquals(rows, []);
});

Deno.test("check never writes to Stripe", async () => {
  const { f, d } = deps([{ id: "cus_ana", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } }], [activeSub("sub_ana", "cus_ana")]);
  await checkSubscription(user, d);
  assertEquals(f.writes, []);
});

// US dollar prices: a USD subscription maps to the right plan, tier and AI limit, and never to a GBP plan.
Deno.test("a USD subscription (lookup key) syncs the right plan, tier and AI limit, and reports usd", async () => {
  const ana = { id: "cus_ana", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } };
  const { d, rows } = deps([ana], [activeSub("sub_ana", "cus_ana", "b2bnest_business_annual_usd")]);
  const r = await checkSubscription(user, d);
  assertEquals([r.body.plan_key, r.body.subscription_tier, r.body.billing_interval, r.body.currency], ["professional", "Professional", "year", "usd"]);
  assertEquals([rows[0].plan_key, rows[0].ai_credits_limit], ["professional", 1000]);
});

Deno.test("a USD price with no lookup key resolves by amount in USD only; a GBP subscription still reports gbp", async () => {
  const ana = { id: "cus_ana", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } };
  const noKey = (unit_amount: number, currency: string) => ({ ...activeSub("sub_ana", "cus_ana"), items: { data: [{ price: { id: "price_x", unit_amount, currency, recurring: { interval: "month" } } }] } });
  const usd = deps([ana], [noKey(11400, "usd")]);
  assertEquals((await checkSubscription(user, usd.d)).body.plan_key, "enterprise");
  // 5900 is the GBP Business amount: in USD it must not match anything (no cross-currency guess).
  const wrong = deps([ana], [noKey(5900, "usd")]);
  assertEquals((await checkSubscription(user, wrong.d)).body.plan_key, null);
  const gbp = deps([ana], [activeSub("sub_ana", "cus_ana")]);
  assertEquals((await checkSubscription(user, gbp.d)).body.currency, "gbp");
});

// subscribers.currency (admin revenue SQL applied 28 Dec 2026): written from the subscription price's currency.
Deno.test("subscribers.currency is written from the price: gbp for a GBP subscription, usd for a USD one", async () => {
  const ana = { id: "cus_ana", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } };
  const gbp = deps([ana], [activeSub("sub_ana", "cus_ana", "b2bnest_business_monthly_gbp")]);
  await checkSubscription(user, gbp.d);
  assertEquals(gbp.rows[0].currency, "gbp");
  const usd = deps([ana], [activeSub("sub_ana", "cus_ana", "b2bnest_scale_annual_usd")]);
  const r = await checkSubscription(user, usd.d);
  assertEquals([usd.rows[0].currency, r.body.currency], ["usd", "usd"]);
});

Deno.test("subscribers.currency: upper-case is lower-cased; an unsupported currency is not written (the column only takes gbp/usd/eur)", async () => {
  const ana = { id: "cus_ana", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } };
  const withPrice = (currency: string) => ({ ...activeSub("sub_ana", "cus_ana"), items: { data: [{ price: { id: "price_x", lookup_key: "b2bnest_starter_monthly_gbp", unit_amount: 1900, currency, recurring: { interval: "month" } } }] } });
  const upper = deps([ana], [withPrice("GBP")]);
  await checkSubscription(user, upper.d);
  assertEquals(upper.rows[0].currency, "gbp");
  const jpy = deps([ana], [withPrice("jpy")]);
  await checkSubscription(user, jpy.d);
  assertEquals("currency" in jpy.rows[0], false);
});

Deno.test("no subscription: the free state does not touch subscribers.currency", async () => {
  const { d, rows } = deps([{ id: "cus_ana", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } }]);
  await checkSubscription(user, d);
  assertEquals("currency" in rows[0], false);
});

// Euro prices: an EUR subscription syncs the right plan and writes subscribers.currency = "eur".
Deno.test("an EUR subscription (lookup key) syncs the right plan, tier and AI limit, reports and writes eur", async () => {
  const ana = { id: "cus_ana", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } };
  const { d, rows } = deps([ana], [activeSub("sub_ana", "cus_ana", "b2bnest_business_annual_eur")]);
  const r = await checkSubscription(user, d);
  assertEquals([r.body.plan_key, r.body.subscription_tier, r.body.billing_interval, r.body.currency], ["professional", "Professional", "year", "eur"]);
  assertEquals([rows[0].currency, rows[0].ai_credits_limit], ["eur", 1000]);
});

Deno.test("an EUR price with no lookup key resolves by amount in EUR only", async () => {
  const ana = { id: "cus_ana", email: "ana@example.test", metadata: { supabase_user_id: "u-ana" } };
  const noKey = (unit_amount: number, currency: string) => ({ ...activeSub("sub_ana", "cus_ana"), items: { data: [{ price: { id: "price_x", unit_amount, currency, recurring: { interval: "month" } } }] } });
  assertEquals((await checkSubscription(user, deps([ana], [noKey(10400, "eur")]).d)).body.plan_key, "enterprise");
  assertEquals((await checkSubscription(user, deps([ana], [noKey(5900, "eur")]).d)).body.plan_key, null);
});
