import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { PLAN_CATALOG } from "../_shared/plans.ts";
import { ApplyResult, ClaimResult, makeHandler, Store } from "./handler.ts";

// In-memory store with the same semantics as the SQL functions (atomic claim with lease).
function memStore() {
  const events = new Map<string, { status: string; lockedUntil: number; token: string | null }>();
  const subs = new Map<string, Record<string, unknown> & { at: number }>();
  const payments = new Map<string, string>([["cs_1", "pending"]]);
  let now = 0, n = 0;
  const own = (id: string, t: string) => { const e = events.get(id); if (!e || e.token !== t || e.status !== "processing") throw new Error("claim_lost"); };
  const s = {
    events, subs, payments, failNextApply: 0, applyCalls: 0, paymentCalls: 0,
    advance: (ms: number) => { now += ms; },
    async claim(id: string): Promise<ClaimResult> {
      const e = events.get(id); const token = `t${++n}`;
      if (!e) { events.set(id, { status: "processing", lockedUntil: now + 120_000, token }); return { result: "claimed", token }; }
      if (e.status === "completed") return { result: "completed" };
      if (e.status === "processing" && e.lockedUntil > now) return { result: "busy" };
      Object.assign(e, { status: "processing", lockedUntil: now + 120_000, token }); return { result: "claimed", token };
    },
    async complete(id: string, t: string) { own(id, t); Object.assign(events.get(id)!, { status: "completed", token: null }); },
    async release(id: string, t: string) { const e = events.get(id)!; if (e.token === t && e.status === "processing") Object.assign(e, { status: "failed", lockedUntil: 0, token: null }); },
    async applySubscriber(id: string, t: string, row: Record<string, unknown>, at: number): Promise<ApplyResult> {
      own(id, t); s.applyCalls++;
      if (s.failNextApply > 0) { s.failNextApply--; throw new Error("db unavailable"); }
      const cur = subs.get(row.email as string);
      if (cur && cur.at > at) return "stale";
      subs.set(row.email as string, { ...row, at }); return "applied";
    },
    async updatePaymentStatus(id: string, t: string, a: Record<string, unknown>) { own(id, t); s.paymentCalls++; if (payments.has(a.p_stripe_session_id as string)) payments.set(a.p_stripe_session_id as string, a.p_status as string); },
    // Phase 14: the owner's account already holds this customer (rule 2), so these tests keep their meaning.
    async subscribersForCustomer(c: string) { return c === "cus_1" ? [{ email: "owner@example.com", user_id: "u-owner" }] : []; },
    async subscriberByEmail() { return null; },
    async authEmail() { return null; },
  };
  return s;
}

const price = (lk: string) => ({ id: `price_${lk}`, lookup_key: lk, unit_amount: 0, recurring: { interval: "month" } });
function fakeStripe(lookup: { value: string }) {
  return {
    subscriptions: {
      retrieve: async (id: string) => ({ id, status: "active", customer: "cus_1", metadata: {}, items: { data: [{ price: price(lookup.value) }] } }),
      list: async () => ({ data: [] }),
    },
    customers: { retrieve: async () => ({ email: "owner@example.com", metadata: {} }) },
  };
}

const ev = (id: string, type: string, object: Record<string, unknown>, created = 1000) => ({ id, type, created, data: { object } });
const post = (h: (r: Request) => Promise<Response>, event: unknown) =>
  h(new Request("http://x", { method: "POST", headers: { "stripe-signature": "t" }, body: JSON.stringify(event) }));

function setup(lk = "b2bnest_professional_monthly_gbp") {
  const store = memStore(); const lookup = { value: lk };
  const h = makeHandler({ store: store as unknown as Store, stripe: fakeStripe(lookup), verify: async (b) => JSON.parse(b) });
  return { store, lookup, h };
}

Deno.test("1. account update fails → 500 and not completed; the retry succeeds", async () => {
  const { store, h } = setup(); store.failNextApply = 1;
  const e = ev("evt_1", "customer.subscription.updated", { id: "sub_1" });
  const r1 = await post(h, e); await r1.body?.cancel();
  assertEquals(r1.status, 500); assertEquals(store.events.get("evt_1")!.status, "failed"); assertEquals(store.subs.size, 0);
  const r2 = await post(h, e); await r2.body?.cancel();
  assertEquals(r2.status, 200); assertEquals(store.events.get("evt_1")!.status, "completed");
  assertEquals(store.subs.get("owner@example.com")!.plan_key, "professional");
});

Deno.test("2. simultaneous duplicate deliveries → applied once, the other gets a retryable 409", async () => {
  const { store, h } = setup();
  const e = ev("evt_2", "customer.subscription.updated", { id: "sub_1" });
  const [a, b] = await Promise.all([post(h, e), post(h, e)]);
  const codes = [a.status, b.status].sort(); await a.body?.cancel(); await b.body?.cancel();
  assertEquals(codes, [200, 409]); assertEquals(store.applyCalls, 1);
});

Deno.test("3. processing stops partway → lease expires, reclaimed, no duplicate records or credits", async () => {
  const { store, h } = setup();
  // Simulate a crash after claiming: event left 'processing', nothing written.
  await store.claim("evt_3");
  const e = ev("evt_3", "checkout.session.completed", { id: "cs_1", mode: "payment", payment_intent: "pi_1" });
  const busy = await post(h, e); await busy.body?.cancel(); assertEquals(busy.status, 409);
  store.advance(121_000);
  const r = await post(h, e); await r.body?.cancel(); assertEquals(r.status, 200);
  const again = await post(h, e); await again.body?.cancel(); assertEquals(again.status, 200);
  assertEquals(store.payments.size, 1); assertEquals(store.payments.get("cs_1"), "completed"); assertEquals(store.paymentCalls, 1);
  // Subscription path: credit LIMIT is an absolute value, so a failed-then-retried sync can't double it.
  const s = setup(); s.store.failNextApply = 1;
  const se = ev("evt_3b", "invoice.paid", { subscription: "sub_1" });
  await (await post(s.h, se)).body?.cancel(); await (await post(s.h, se)).body?.cancel();
  assertEquals(s.store.subs.get("owner@example.com")!.ai_credits_limit, PLAN_CATALOG.professional.aiCreditLimit);
  assertEquals(s.store.events.get("evt_3b")!.status, "completed");
  assertEquals(s.store.subs.size, 1);
});

Deno.test("4. already-completed event is acknowledged and ignored", async () => {
  const { store, h } = setup();
  const e = ev("evt_4", "customer.subscription.updated", { id: "sub_1" });
  await (await post(h, e)).body?.cancel();
  const r = await post(h, e); const b = await r.json();
  assertEquals(r.status, 200); assertEquals(b.duplicate, true); assertEquals(store.applyCalls, 1);
});

Deno.test("5. an older event cannot restore an outdated plan", async () => {
  const { store, lookup, h } = setup("b2bnest_enterprise_monthly_gbp");
  await (await post(h, ev("evt_new", "customer.subscription.updated", { id: "sub_1" }, 2000))).body?.cancel();
  lookup.value = "b2bnest_starter_monthly_gbp"; // older event's view of the subscription
  const r = await post(h, ev("evt_old", "customer.subscription.updated", { id: "sub_1" }, 1000)); await r.body?.cancel();
  assertEquals(r.status, 200); assertEquals(store.events.get("evt_old")!.status, "completed");
  assertEquals(store.subs.get("owner@example.com")!.plan_key, "enterprise");
});

Deno.test("bad signature → 400, nothing claimed", async () => {
  const store = memStore();
  const h = makeHandler({ store: store as unknown as Store, stripe: {}, verify: async () => { throw new Error("bad"); } });
  const r = await post(h, {}); await r.body?.cancel();
  assertEquals(r.status, 400); assertEquals(store.events.size, 0);
});

Deno.test("6. expired claim taken over: the old worker can neither write nor complete", async () => {
  const store = memStore(); const lookup = { value: "b2bnest_starter_monthly_gbp" };
  let releaseOld!: () => void; const gate = new Promise<void>((r) => { releaseOld = r; });
  let first = true;
  const stripe = fakeStripe(lookup);
  const slow = { ...stripe, customers: { retrieve: async () => { if (first) { first = false; await gate; } return { email: "owner@example.com", metadata: {} }; } } };
  const h = makeHandler({ store: store as unknown as Store, stripe: slow, verify: async (b) => JSON.parse(b) });
  const e = ev("evt_6", "customer.subscription.updated", { id: "sub_1" });
  const oldRun = post(h, e);                       // old worker claims, then stalls mid-processing
  await new Promise((r) => setTimeout(r, 5));
  store.advance(121_000);                          // its lease expires
  lookup.value = "b2bnest_enterprise_monthly_gbp";
  const fresh = await post(h, e); await fresh.body?.cancel();
  assertEquals(fresh.status, 200);                 // new worker takes over and completes
  lookup.value = "b2bnest_starter_monthly_gbp";
  releaseOld();
  const old = await oldRun; await old.body?.cancel();
  assertEquals(old.status, 500);                   // fenced out: claim_lost
  assertEquals(store.subs.get("owner@example.com")!.plan_key, "enterprise");
  assertEquals(store.events.get("evt_6")!.status, "completed");
  assertEquals(store.applyCalls, 1);
});

Deno.test("7. equal event timestamps are applied (later-processed sync wins)", async () => {
  const { store, lookup, h } = setup("b2bnest_starter_monthly_gbp");
  await (await post(h, ev("evt_a", "customer.subscription.updated", { id: "sub_1" }, 1500))).body?.cancel();
  lookup.value = "b2bnest_professional_monthly_gbp";
  await (await post(h, ev("evt_b", "invoice.paid", { subscription: "sub_1" }, 1500))).body?.cancel();
  assertEquals(store.subs.get("owner@example.com")!.plan_key, "professional");
});

Deno.test("8. identical payload: DB write fails once, byte-identical redelivery succeeds", async () => {
  const { store, h } = setup(); store.failNextApply = 1;
  const body = JSON.stringify(ev("evt_8", "invoice.paid", { subscription: "sub_1" }, 1700));
  const send = () => h(new Request("http://x", { method: "POST", headers: { "stripe-signature": "t" }, body }));
  const r1 = await send(); await r1.body?.cancel();
  assertEquals(r1.status, 500); assertEquals(store.events.get("evt_8")!.status, "failed"); assertEquals(store.subs.size, 0);
  const r2 = await send(); await r2.body?.cancel();
  assertEquals(r2.status, 200); assertEquals(store.events.get("evt_8")!.status, "completed");
  assertEquals(store.applyCalls, 2); assertEquals(store.subs.size, 1);
  assertEquals(store.subs.get("owner@example.com")!.ai_credits_limit, PLAN_CATALOG.professional.aiCreditLimit);
});

Deno.test("9. live endpoint rejects a test-mode event before any database write", async () => {
  const store = memStore(); const lookup = { value: "b2bnest_starter_monthly_gbp" };
  const h = makeHandler({ store: store as unknown as Store, stripe: fakeStripe(lookup), verify: async (b) => JSON.parse(b), expectedLivemode: true });
  const r = await post(h, { ...ev("evt_9", "invoice.paid", { subscription: "sub_1" }), livemode: false }); await r.body?.cancel();
  assertEquals(r.status, 400); assertEquals(store.events.size, 0); assertEquals(store.applyCalls, 0);
  const ok = await post(h, { ...ev("evt_9b", "invoice.paid", { subscription: "sub_1" }), livemode: true }); await ok.body?.cancel();
  assertEquals(ok.status, 200);
});

// ---- Phase 11b: legacy and new prices both keep the right plan (never the "Starter" fallback) ----
function setupPrice(p: { lookup_key: string | null; unit_amount: number; interval: string }) {
  const store = memStore();
  const stripe = {
    subscriptions: {
      retrieve: async (id: string) => ({ id, status: "active", customer: "cus_1", metadata: {}, items: { data: [{ price: { id: "price_x", lookup_key: p.lookup_key, unit_amount: p.unit_amount, recurring: { interval: p.interval } } }] } }),
      list: async () => ({ data: [] }),
    },
    customers: { retrieve: async () => ({ email: "owner@example.com", metadata: {} }) },
  };
  return { store, h: makeHandler({ store: store as unknown as Store, stripe, verify: async (b) => JSON.parse(b) }) };
}

for (const [label, p, key, tier, credits] of [
  ["legacy Professional £35 by lookup key", { lookup_key: "b2bnest_professional_monthly_gbp", unit_amount: 3500, interval: "month" }, "professional", "Professional", 1000],
  ["legacy Professional £350/yr with NO lookup key (amount fallback)", { lookup_key: null, unit_amount: 35000, interval: "year" }, "professional", "Professional", 1000],
  ["legacy Enterprise £85 with NO lookup key (amount fallback)", { lookup_key: null, unit_amount: 8500, interval: "month" }, "enterprise", "Enterprise", 5000],
  ["new Business £59", { lookup_key: "b2bnest_business_monthly_gbp", unit_amount: 5900, interval: "month" }, "professional", "Professional", 1000],
  ["new Scale £890/yr with NO lookup key", { lookup_key: null, unit_amount: 89000, interval: "year" }, "enterprise", "Enterprise", 5000],
] as const) {
  Deno.test(`11b: ${label} → ${key}`, async () => {
    const { store, h } = setupPrice(p);
    const r = await post(h, ev(`evt_${label}`, "customer.subscription.updated", { id: "sub_1" })); await r.body?.cancel();
    assertEquals(r.status, 200);
    const row = store.subs.get("owner@example.com")!;
    assertEquals([row.plan_key, row.subscription_tier, row.ai_credits_limit], [key, tier, credits]);
  });
}

// US dollar prices: the webhook maps a USD subscription to the right plan, tier and limits (by lookup key or, without
// one, by amount in the SAME currency only).
Deno.test("USD subscription: synced to the right plan and tier by its USD lookup key", async () => {
  const { store, h } = setup("b2bnest_scale_monthly_usd");
  const r = await post(h, ev("evt_usd_1", "customer.subscription.updated", { id: "sub_1", customer: "cus_1" }));
  assertEquals(r.status, 200);
  const row = store.subs.get("owner@example.com")!;
  assertEquals([row.plan_key, row.subscription_tier, row.billing_interval], ["enterprise", "Enterprise", "month"]);
});

Deno.test("USD price without a lookup key: matched by amount in USD only, never a GBP plan", async () => {
  for (const [unit_amount, currency, plan] of [[7400, "usd", "professional"], [5900, "usd", null], [7400, "gbp", null]] as const) {
    const store = memStore();
    const stripe = {
      subscriptions: {
        retrieve: async (id: string) => ({ id, status: "active", customer: "cus_1", metadata: {}, items: { data: [{ price: { id: "price_x", unit_amount, currency, recurring: { interval: "month" } } }] } }),
        list: async () => ({ data: [] }),
      },
      customers: { retrieve: async () => ({ email: "owner@example.com", metadata: {} }) },
    };
    const h = makeHandler({ store: store as unknown as Store, stripe, verify: async (b) => JSON.parse(b) });
    await post(h, ev(`evt_${unit_amount}_${currency}`, "customer.subscription.updated", { id: "sub_1", customer: "cus_1" }));
    assertEquals(store.subs.get("owner@example.com")!.plan_key, plan, `${unit_amount} ${currency}`);
  }
});

Deno.test("every USD lookup key in the catalogue resolves in the webhook (no USD subscriber falls back to Solo)", async () => {
  for (const p of Object.values(PLAN_CATALOG)) for (const pr of Object.values(p.usdPrices)) {
    const { store, h } = setup(pr.lookupKey);
    await post(h, ev(`evt_${pr.lookupKey}`, "customer.subscription.updated", { id: "sub_1", customer: "cus_1" }));
    assertEquals([store.subs.get("owner@example.com")!.plan_key, store.subs.get("owner@example.com")!.subscription_tier], [p.key, p.tier]);
  }
});

// subscribers.currency (admin revenue SQL applied 28 Dec 2026): the webhook row carries the price's currency.
function currencySetup(currency: string | undefined, lookupKey = "b2bnest_business_monthly_gbp") {
  const store = memStore();
  const stripe = {
    subscriptions: {
      retrieve: async (id: string) => ({ id, status: "active", customer: "cus_1", metadata: {},
        items: { data: [{ price: { id: `price_${lookupKey}`, lookup_key: lookupKey, unit_amount: 0, recurring: { interval: "month" }, ...(currency === undefined ? {} : { currency }) } }] } }),
      list: async () => ({ data: [] }),
    },
    customers: { retrieve: async () => ({ email: "owner@example.com", metadata: {} }) },
  };
  const h = makeHandler({ store: store as unknown as Store, stripe, verify: async (b) => JSON.parse(b) });
  return { store, h };
}

Deno.test("subscribers.currency: gbp for a GBP price, usd for a USD price, lower-cased", async () => {
  for (const [currency, key, expected] of [["gbp", "b2bnest_business_monthly_gbp", "gbp"], ["usd", "b2bnest_business_monthly_usd", "usd"], ["USD", "b2bnest_scale_annual_usd", "usd"]] as const) {
    const { store, h } = currencySetup(currency, key);
    await post(h, ev(`evt_cur_${currency}_${key}`, "customer.subscription.updated", { id: "sub_1", customer: "cus_1" }));
    assertEquals(store.subs.get("owner@example.com")!.currency, expected, `${currency} ${key}`);
  }
});

Deno.test("subscribers.currency: an unsupported or missing currency is not sent (never violates the gbp/usd/eur check)", async () => {
  for (const currency of ["jpy", undefined]) {
    const { store, h } = currencySetup(currency);
    await post(h, ev(`evt_cur_${currency}`, "customer.subscription.updated", { id: "sub_1", customer: "cus_1" }));
    const row = store.subs.get("owner@example.com")!;
    assertEquals(["currency" in row, row.plan_key], [false, "professional"], String(currency));
  }
});

// Euro prices: the webhook maps an EUR subscription to the right plan and writes subscribers.currency = "eur".
Deno.test("every EUR lookup key in the catalogue resolves in the webhook (no EUR subscriber falls back to Solo)", async () => {
  for (const p of Object.values(PLAN_CATALOG)) for (const pr of Object.values(p.eurPrices)) {
    const { store, h } = setup(pr.lookupKey);
    await post(h, ev(`evt_${pr.lookupKey}`, "customer.subscription.updated", { id: "sub_1", customer: "cus_1" }));
    assertEquals([store.subs.get("owner@example.com")!.plan_key, store.subs.get("owner@example.com")!.subscription_tier], [p.key, p.tier]);
  }
});

Deno.test("EUR price without a lookup key: matched by amount in EUR only, never a GBP or USD plan", async () => {
  for (const [unit_amount, currency, plan] of [[6900, "eur", "professional"], [5900, "eur", null], [6900, "gbp", null], [6900, "usd", null]] as const) {
    const store = memStore();
    const stripe = {
      subscriptions: {
        retrieve: async (id: string) => ({ id, status: "active", customer: "cus_1", metadata: {}, items: { data: [{ price: { id: "price_x", unit_amount, currency, recurring: { interval: "month" } } }] } }),
        list: async () => ({ data: [] }),
      },
      customers: { retrieve: async () => ({ email: "owner@example.com", metadata: {} }) },
    };
    const h = makeHandler({ store: store as unknown as Store, stripe, verify: async (b) => JSON.parse(b) });
    await post(h, ev(`evt_eur_${unit_amount}_${currency}`, "customer.subscription.updated", { id: "sub_1", customer: "cus_1" }));
    assertEquals(store.subs.get("owner@example.com")!.plan_key, plan, `${unit_amount} ${currency}`);
  }
});

Deno.test("subscribers.currency: eur for an EUR price (lower-cased)", async () => {
  for (const currency of ["eur", "EUR"]) {
    const { store, h } = currencySetup(currency, "b2bnest_scale_monthly_eur");
    await post(h, ev(`evt_cur_eur_${currency}`, "customer.subscription.updated", { id: "sub_1", customer: "cus_1" }));
    assertEquals(store.subs.get("owner@example.com")!.currency, "eur");
  }
});
