import { assert, assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import {
  CURRENCIES, currencyAvailable, isCurrency, PLAN_CATALOG, planFromAmount, planFromLookupKey, priceForNewSubscription, PlanPriceNotConfigured,
  pricesFor, resolveStripePrice, USD_PRICING_ENABLED,
} from "./plans.ts";

Deno.test("new prices: Solo £19/£190, Business £59/£590, Scale £89/£890 (annual = 10 x monthly)", () => {
  const p = (k: keyof typeof PLAN_CATALOG) => [PLAN_CATALOG[k].name, PLAN_CATALOG[k].prices.month.amount, PLAN_CATALOG[k].prices.year.amount];
  assertEquals(p("starter"), ["Solo", 1900, 19000]);
  assertEquals(p("professional"), ["Business", 5900, 59000]);
  assertEquals(p("enterprise"), ["Scale", 8900, 89000]);
  for (const plan of Object.values(PLAN_CATALOG)) assertEquals(plan.prices.year.amount, plan.prices.month.amount * 10);
});

Deno.test("stored tier names and plan keys are unchanged", () => {
  assertEquals(Object.values(PLAN_CATALOG).map((p) => [p.key, p.tier]), [["starter", "Starter"], ["professional", "Professional"], ["enterprise", "Enterprise"]]);
});

Deno.test("limits: Solo 1/1, Business 50/5, Scale 100/10; legacy Business 5 users, legacy Scale 25 users", () => {
  assertEquals(PLAN_CATALOG.starter.limits, { members: 1, admins: 1 });
  assertEquals(PLAN_CATALOG.professional.limits, { members: 50, admins: 5 });
  assertEquals(PLAN_CATALOG.enterprise.limits, { members: 100, admins: 10 });
  assertEquals(PLAN_CATALOG.professional.legacy!.limits, { members: 5, admins: 5 });
  assertEquals(PLAN_CATALOG.enterprise.legacy!.limits, { members: 25, admins: 10 });
});

Deno.test("legacy lookup keys still resolve to Business / Scale, flagged legacy", () => {
  const pm = planFromLookupKey("b2bnest_professional_monthly_gbp")!;
  assertEquals([pm.plan.key, pm.interval, pm.legacy, pm.price.amount], ["professional", "month", true, 3500]);
  const ey = planFromLookupKey("b2bnest_enterprise_annual_gbp")!;
  assertEquals([ey.plan.key, ey.interval, ey.legacy, ey.price.amount], ["enterprise", "year", true, 85000]);
  const bm = planFromLookupKey("b2bnest_business_monthly_gbp")!;
  assertEquals([bm.plan.key, bm.legacy], ["professional", false]);
  assertEquals(planFromLookupKey("unknown"), null);
});

Deno.test("amount fallback: legacy 3500/35000 and 8500/85000 keep resolving to Business and Scale", () => {
  const r = (a: number, i: string) => { const x = planFromAmount(a, i); return x ? [x.plan.key, x.legacy] : null; };
  assertEquals(r(3500, "month"), ["professional", true]);
  assertEquals(r(35000, "year"), ["professional", true]);
  assertEquals(r(8500, "month"), ["enterprise", true]);
  assertEquals(r(85000, "year"), ["enterprise", true]);
  assertEquals(r(5900, "month"), ["professional", false]);
  assertEquals(r(89000, "year"), ["enterprise", false]);
  assertEquals(r(1900, "month"), ["starter", false]);
  assertEquals(r(3500, "year"), null); // wrong interval for that amount
  assertEquals(r(4200, "month"), null);
});

type FakePrice = { id: string; lookup_key: string; unit_amount: number; currency: string; recurring: { interval: string } };
function fakeStripe(prices: FakePrice[]) {
  const calls: string[] = [];
  return {
    calls,
    stripe: {
      prices: {
        list: async ({ lookup_keys }: { lookup_keys: string[] }) => { calls.push(`list:${lookup_keys[0]}`); return { data: prices.filter((p) => p.lookup_key === lookup_keys[0]) }; },
        create: async () => { calls.push("create"); throw new Error("must never create"); },
      },
      products: { create: async () => { calls.push("product.create"); }, search: async () => ({ data: [] }) },
    },
  };
}

Deno.test("new checkout uses today's price by lookup key; never a legacy price; never creates anything in Stripe", async () => {
  const { stripe, calls } = fakeStripe([
    { id: "price_legacy", lookup_key: "b2bnest_professional_monthly_gbp", unit_amount: 3500, currency: "gbp", recurring: { interval: "month" } },
    { id: "price_new", lookup_key: "b2bnest_business_monthly_gbp", unit_amount: 5900, currency: "gbp", recurring: { interval: "month" } },
  ]);
  const r = await priceForNewSubscription(stripe, "professional", "month");
  assertEquals(r, { ok: true, priceId: "price_new" });
  assertEquals(calls, ["list:b2bnest_business_monthly_gbp"]);
});

Deno.test("a price not yet created in Stripe: clear 503, nothing created, nothing charged", async () => {
  const { stripe, calls } = fakeStripe([]);
  const r = await priceForNewSubscription(stripe, "enterprise", "year");
  assertEquals(r.ok, false);
  if (!r.ok) { assertEquals(r.status, 503); assertEquals(r.body.error, "plan_not_available"); }
  assert(!calls.includes("create") && !calls.includes("product.create"));
  let thrown: unknown = null;
  try { await resolveStripePrice(stripe, "enterprise", "year"); } catch (e) { thrown = e; }
  assert(thrown instanceof PlanPriceNotConfigured);
});

Deno.test("a Stripe price whose amount, interval or currency differs from the catalogue is refused", async () => {
  for (const bad of [
    { unit_amount: 3500, currency: "gbp", recurring: { interval: "month" } },
    { unit_amount: 5900, currency: "gbp", recurring: { interval: "year" } },
    { unit_amount: 5900, currency: "usd", recurring: { interval: "month" } },
  ]) {
    const { stripe } = fakeStripe([{ id: "p", lookup_key: "b2bnest_business_monthly_gbp", ...bad }]);
    let thrown = false;
    try { await priceForNewSubscription(stripe, "professional", "month"); } catch { thrown = true; }
    assert(thrown, JSON.stringify(bad));
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// US dollar prices (owner decision 28 Dec 2026). Dormant: the server switch stays off until the owner turns it on.

Deno.test("USD prices: Solo $24/$240, Business $74/$740, Scale $114/$1,140 in cents, with the agreed lookup keys", () => {
  const u = (k: keyof typeof PLAN_CATALOG) => { const p = PLAN_CATALOG[k].usdPrices; return [p.month.amount, p.year.amount, p.month.lookupKey, p.year.lookupKey, p.month.currency, p.year.currency]; };
  assertEquals(u("starter"), [2400, 24000, "b2bnest_starter_monthly_usd", "b2bnest_starter_annual_usd", "usd", "usd"]);
  assertEquals(u("professional"), [7400, 74000, "b2bnest_business_monthly_usd", "b2bnest_business_annual_usd", "usd", "usd"]);
  assertEquals(u("enterprise"), [11400, 114000, "b2bnest_scale_monthly_usd", "b2bnest_scale_annual_usd", "usd", "usd"]);
  for (const plan of Object.values(PLAN_CATALOG)) assertEquals(plan.usdPrices.year.amount, plan.usdPrices.month.amount * 10);
});

Deno.test("GBP and legacy prices are exactly as before (amounts, lookup keys, currency gbp)", () => {
  const all = Object.values(PLAN_CATALOG).flatMap((p) => [...Object.values(p.prices), ...Object.values(p.legacy?.prices ?? {})])
    .map((x) => [x.lookupKey, x.amount, x.currency]);
  assertEquals(all, [
    ["b2bnest_starter_monthly_gbp", 1900, "gbp"], ["b2bnest_starter_annual_gbp", 19000, "gbp"],
    ["b2bnest_business_monthly_gbp", 5900, "gbp"], ["b2bnest_business_annual_gbp", 59000, "gbp"],
    ["b2bnest_professional_monthly_gbp", 3500, "gbp"], ["b2bnest_professional_annual_gbp", 35000, "gbp"],
    ["b2bnest_scale_monthly_gbp", 8900, "gbp"], ["b2bnest_scale_annual_gbp", 89000, "gbp"],
    ["b2bnest_enterprise_monthly_gbp", 8500, "gbp"], ["b2bnest_enterprise_annual_gbp", 85000, "gbp"],
  ]);
  for (const plan of Object.values(PLAN_CATALOG)) assertEquals(pricesFor(plan, "gbp"), plan.prices);
});

Deno.test("currency helpers and the server switch (on since 28 Dec 2026: GBP and USD on sale)", () => {
  assertEquals(USD_PRICING_ENABLED, true);
  assertEquals([...CURRENCIES], ["gbp", "usd", "eur"]);
  assertEquals(["gbp", "usd", "eur", "GBP", "jpy", "", null, 1].map(isCurrency), [true, true, true, false, false, false, false, false]);
  assertEquals([currencyAvailable("gbp"), currencyAvailable("usd")], [true, true]);
  assertEquals([currencyAvailable("gbp", false), currencyAvailable("usd", false)], [true, false]); // the switch still works
  assertEquals([currencyAvailable("gbp", true), currencyAvailable("usd", true)], [true, true]);
});

Deno.test("USD lookup keys resolve to the right plan, tier and limits, currency usd, not legacy", () => {
  const r = (k: string) => { const x = planFromLookupKey(k)!; return [x.plan.key, x.plan.tier, x.interval, x.currency, x.legacy, x.limits.members]; };
  assertEquals(r("b2bnest_starter_monthly_usd"), ["starter", "Starter", "month", "usd", false, 1]);
  assertEquals(r("b2bnest_business_annual_usd"), ["professional", "Professional", "year", "usd", false, 50]);
  assertEquals(r("b2bnest_scale_monthly_usd"), ["enterprise", "Enterprise", "month", "usd", false, 100]);
  assertEquals(planFromLookupKey("b2bnest_business_monthly_gbp")!.currency, "gbp");
});

Deno.test("amount fallback is currency-aware: no cross-currency match, either way", () => {
  const r = (a: number, i: string, c?: string | null) => { const x = planFromAmount(a, i, c); return x ? [x.plan.key, x.currency, x.legacy] : null; };
  // USD amounts only in USD
  assertEquals(r(7400, "month", "usd"), ["professional", "usd", false]);
  assertEquals(r(114000, "year", "usd"), ["enterprise", "usd", false]);
  assertEquals(r(2400, "month", "USD"), ["starter", "usd", false]);
  assertEquals(r(7400, "month", "gbp"), null);
  assertEquals(r(7400, "month"), null); // no currency means GBP
  // GBP and legacy amounts never resolve in USD
  for (const a of [1900, 5900, 8900, 3500, 8500]) assertEquals(r(a, "month", "usd"), null, String(a));
  for (const a of [19000, 59000, 89000, 35000, 85000]) assertEquals(r(a, "year", "usd"), null, String(a));
  // an unknown currency matches nothing
  assertEquals(r(5900, "month", "eur"), null);
});

Deno.test("legacy amount fallback unchanged without a currency, and with gbp or an empty currency", () => {
  for (const c of [undefined, null, "", "gbp", "GBP"]) {
    const r = (a: number, i: string) => { const x = planFromAmount(a, i, c); return x ? [x.plan.key, x.legacy] : null; };
    assertEquals([r(3500, "month"), r(35000, "year"), r(8500, "month"), r(85000, "year")],
      [["professional", true], ["professional", true], ["enterprise", true], ["enterprise", true]], String(c));
    assertEquals([r(1900, "month"), r(5900, "month"), r(89000, "year"), r(3500, "year")], [["starter", false], ["professional", false], ["enterprise", false], null]);
  }
});

const usdPrice = (lookup_key: string, unit_amount: number, interval = "month", currency = "usd") =>
  ({ id: `price_${lookup_key}`, lookup_key, unit_amount, currency, recurring: { interval } });

Deno.test("resolveStripePrice: a USD price that matches the catalogue is used", async () => {
  const { stripe, calls } = fakeStripe([usdPrice("b2bnest_business_monthly_usd", 7400), usdPrice("b2bnest_scale_annual_usd", 114000, "year")]);
  assertEquals((await resolveStripePrice(stripe, "professional", "month", "usd")).priceId, "price_b2bnest_business_monthly_usd");
  assertEquals(await priceForNewSubscription(stripe, "enterprise", "year", "usd"), { ok: true, priceId: "price_b2bnest_scale_annual_usd" });
  assertEquals(calls, ["list:b2bnest_business_monthly_usd", "list:b2bnest_scale_annual_usd"]);
});

Deno.test("resolveStripePrice: a USD price with the wrong amount, interval or currency is refused", async () => {
  for (const bad of [usdPrice("b2bnest_business_monthly_usd", 5900), usdPrice("b2bnest_business_monthly_usd", 7400, "year"),
    usdPrice("b2bnest_business_monthly_usd", 7400, "month", "gbp")]) {
    const { stripe } = fakeStripe([bad]);
    let thrown = false;
    try { await priceForNewSubscription(stripe, "professional", "month", "usd"); } catch { thrown = true; }
    assert(thrown, JSON.stringify(bad));
  }
  // and a GBP request never accepts a price whose currency is usd (the existing rule, unchanged)
  const { stripe } = fakeStripe([usdPrice("b2bnest_business_monthly_gbp", 5900, "month", "usd")]);
  let thrown = false;
  try { await priceForNewSubscription(stripe, "professional", "month"); } catch { thrown = true; }
  assert(thrown);
});

Deno.test("resolveStripePrice: a USD price not created yet gives the same 503 plan_not_available as GBP", async () => {
  const { stripe, calls } = fakeStripe([]);
  const usd = await priceForNewSubscription(stripe, "starter", "month", "usd");
  const gbp = await priceForNewSubscription(stripe, "starter", "month");
  assertEquals(usd, gbp);
  assertEquals(usd.ok ? null : [usd.status, usd.body.error], [503, "plan_not_available"]);
  assertEquals(calls, ["list:b2bnest_starter_monthly_usd", "list:b2bnest_starter_monthly_gbp"]);
});

Deno.test("default currency is GBP: callers that pass none get exactly today's lookups", async () => {
  const { stripe, calls } = fakeStripe([]);
  for (const k of ["starter", "professional", "enterprise"] as const) for (const i of ["month", "year"] as const) await priceForNewSubscription(stripe, k, i);
  assert(calls.every((c) => c.endsWith("_gbp")));
});

// subscribers.currency (admin revenue SQL applied 28 Dec 2026): the database accepts only gbp, usd or NULL.
import { subscriberCurrency } from "./plans.ts";
Deno.test("subscriberCurrency: the price's currency, lower-case, only gbp, usd or eur; else undefined (column left alone)", () => {
  assertEquals(subscriberCurrency({ currency: "gbp" }), "gbp");
  assertEquals(subscriberCurrency({ currency: "USD" }), "usd");
  assertEquals(subscriberCurrency({ currency: "usd" }, { currency: "gbp" }), "usd"); // the price wins
  assertEquals(subscriberCurrency({}, { currency: "gbp" }), "gbp"); // else the subscription's
  assertEquals(subscriberCurrency(null, null), undefined);
  assertEquals(subscriberCurrency({ currency: "EUR" }), "eur");
  assertEquals(subscriberCurrency({ currency: "jpy" }), undefined);
  assertEquals(subscriberCurrency({ currency: "" }, { currency: "" }), undefined);
});

// Euro prices (owner decision 30 Dec 2026): dormant until BOTH EUR switches are turned on.
import { EUR_PRICING_ENABLED } from "./plans.ts";
Deno.test("EUR: €22/€220, €69/€690, €104/€1,040 in cents, agreed lookup keys, currency eur; GBP and USD unchanged", () => {
  assertEquals(Object.values(PLAN_CATALOG).flatMap((p) => Object.values(p.eurPrices).map((pr) => [pr.lookupKey, pr.amount, pr.currency, pr.interval])), [
    ["b2bnest_starter_monthly_eur", 2200, "eur", "month"], ["b2bnest_starter_annual_eur", 22000, "eur", "year"],
    ["b2bnest_business_monthly_eur", 6900, "eur", "month"], ["b2bnest_business_annual_eur", 69000, "eur", "year"],
    ["b2bnest_scale_monthly_eur", 10400, "eur", "month"], ["b2bnest_scale_annual_eur", 104000, "eur", "year"],
  ]);
  for (const p of Object.values(PLAN_CATALOG)) {
    assertEquals(p.eurPrices.year.amount, p.eurPrices.month.amount * 10);
    assertEquals(pricesFor(p, "eur"), p.eurPrices);
    assertEquals([pricesFor(p, "gbp"), pricesFor(p, "usd")], [p.prices, p.usdPrices]);
  }
});

Deno.test("EUR switch: on since 30 Dec 2026; EUR only on sale while its own switch is on; USD's switch never opens EUR", () => {
  assertEquals(EUR_PRICING_ENABLED, true);
  assertEquals(currencyAvailable("eur"), true);
  assertEquals([currencyAvailable("eur", true, false), currencyAvailable("eur", false, true), currencyAvailable("eur", true, true)], [false, true, true]);
  assertEquals([currencyAvailable("usd", true, false), currencyAvailable("usd", false, true)], [true, false]); // and EUR's never opens USD
  assertEquals(currencyAvailable("gbp", false, false), true);
});

Deno.test("EUR lookup keys and amounts resolve to the right plan in EUR only (no cross-currency match)", () => {
  for (const p of Object.values(PLAN_CATALOG)) for (const pr of Object.values(p.eurPrices)) {
    assertEquals(planFromLookupKey(pr.lookupKey)?.plan.key, p.key);
    assertEquals(planFromLookupKey(pr.lookupKey)?.currency, "eur");
    assertEquals(planFromAmount(pr.amount, pr.interval, "eur")?.plan.key, p.key);
    assertEquals(planFromAmount(pr.amount, pr.interval, "EUR")?.currency, "eur");
  }
  assertEquals(planFromAmount(5900, "month", "eur"), null); // the GBP Business amount, in euros
  assertEquals(planFromAmount(6900, "month", "gbp"), null); // the EUR Business amount, in pounds
  assertEquals(planFromAmount(6900, "month", "usd"), null);
});

Deno.test("resolveStripePrice: the EUR price for a plan, refused if Stripe's currency or amount differs", async () => {
  const lister = (price: Record<string, unknown> | null) => ({ prices: { list: async () => ({ data: price ? [price] : [] }) } });
  const ok = await resolveStripePrice(lister({ id: "price_e", unit_amount: 6900, currency: "eur", recurring: { interval: "month" } }) as never, "professional", "month", "eur");
  assertEquals([ok.priceId, ok.definition.lookupKey], ["price_e", "b2bnest_business_monthly_eur"]);
  for (const bad of [{ unit_amount: 6900, currency: "gbp" }, { unit_amount: 5900, currency: "eur" }]) {
    let threw = false;
    try { await resolveStripePrice(lister({ id: "price_e", recurring: { interval: "month" }, ...bad }) as never, "professional", "month", "eur"); } catch { threw = true; }
    assert(threw, JSON.stringify(bad));
  }
});
