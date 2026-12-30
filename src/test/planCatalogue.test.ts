import { describe, expect, it } from 'vitest';
import { EUR_PRICING_ENABLED, PLANS, SEAT_LIMITS_ENFORCED, SEAT_LIMITS_NOTE, USD_PRICING_ENABLED, limitText, planNameForTier } from '@/lib/plans';
import { EUR_PRICING_ENABLED as SERVER_EUR_PRICING_ENABLED, PLAN_CATALOG, USD_PRICING_ENABLED as SERVER_USD_PRICING_ENABLED, planFromAmount, planFromLookupKey } from '../../supabase/functions/_shared/plans.ts';

// The Pricing page (browser) and billing (server) must describe exactly the same plans.
describe('plan catalogue: browser and server agree', () => {
  it('same plans, in the same order, with the same names and stored tiers', () => {
    expect(PLANS.map((p) => [p.id, p.name, p.tier])).toEqual(Object.values(PLAN_CATALOG).map((p) => [p.key, p.name, p.tier]));
  });

  it.each(PLANS.map((p) => [p.id, p] as const))('%s: prices, AI credits and limits match', (id, plan) => {
    const s = PLAN_CATALOG[id];
    expect(plan.monthly * 100).toBe(s.prices.month.amount);
    expect(plan.annual * 100).toBe(s.prices.year.amount);
    expect(plan.aiCredits).toBe(s.aiCreditLimit);
    expect({ members: plan.users, admins: plan.admins }).toEqual(s.limits);
    expect(plan.usdMonthly * 100).toBe(s.usdPrices.month.amount);
    expect(plan.usdAnnual * 100).toBe(s.usdPrices.year.amount);
    expect(plan.eurMonthly * 100).toBe(s.eurPrices.month.amount);
    expect(plan.eurAnnual * 100).toBe(s.eurPrices.year.amount);
    if (plan.legacy || s.legacy) {
      expect(plan.legacy!.monthly * 100).toBe(s.legacy!.prices.month.amount);
      expect(plan.legacy!.annual * 100).toBe(s.legacy!.prices.year.amount);
      expect({ members: plan.legacy!.users, admins: plan.legacy!.admins }).toEqual(s.legacy!.limits);
    }
  });

  it('the owner decisions of 23 Oct 2026', () => {
    expect(PLANS.map((p) => [p.name, p.monthly, p.annual, p.users, p.admins, p.aiCredits])).toEqual([
      ['Solo', 19, 190, 1, 1, 250],
      ['Business', 59, 590, 50, 5, 1000],
      ['Scale', 89, 890, 100, 10, 5000],
    ]);
    expect(PLANS.filter((p) => p.popular).map((p) => p.name)).toEqual(['Business']);
    for (const p of PLANS) expect(p.annual).toBe(p.monthly * 10);
  });
});

describe('legacy prices', () => {
  it('existing Professional (£35/£350, 5 users) and Enterprise (£85/£850, 25 users) keep their price and user limit', () => {
    expect(PLANS.find((p) => p.id === 'professional')!.legacy).toEqual({ monthly: 35, annual: 350, users: 5, admins: 5 });
    expect(PLANS.find((p) => p.id === 'enterprise')!.legacy).toEqual({ monthly: 85, annual: 850, users: 25, admins: 10 });
    expect(PLANS.find((p) => p.id === 'starter')!.legacy).toBeUndefined();
  });

  it('the server resolves every legacy price to the right plan by lookup key or by amount', () => {
    expect(planFromLookupKey('b2bnest_professional_annual_gbp')).toMatchObject({ plan: { key: 'professional' }, legacy: true });
    expect(planFromAmount(3500, 'month')).toMatchObject({ plan: { key: 'professional' }, legacy: true });
    expect(planFromAmount(8500, 'month')).toMatchObject({ plan: { key: 'enterprise' }, legacy: true });
    expect(planFromAmount(85000, 'year')).toMatchObject({ plan: { key: 'enterprise' }, legacy: true });
  });

  it('stored tiers show the new display names', () => {
    expect(['Starter', 'Professional', 'Enterprise', 'free', null].map(planNameForTier)).toEqual(['Solo', 'Business', 'Scale', 'No plan', 'No plan']);
  });
});

describe('limits wording', () => {
  it('plain facts, and says they are not applied while enforcement is off', () => {
    expect(limitText(PLANS[1])).toBe('50 users, up to 5 admins');
    expect(limitText(PLANS[0])).toBe('1 user (you are the admin)');
    expect(SEAT_LIMITS_ENFORCED).toBe(false);
    expect(SEAT_LIMITS_NOTE).toMatch(/aren't applied yet/);
  });
});

describe('public SEO copy matches the catalogue', () => {
  it('index.html FAQ and llms.txt name today\'s plans and prices, not the old ones', async () => {
    const fs = await import('node:fs');
    for (const file of ['index.html', 'public/llms.txt']) {
      const text = fs.readFileSync(file, 'utf8');
      for (const p of PLANS) expect(text, file).toContain(p.name);
      for (const p of PLANS) expect(text, file).toContain(`£${p.monthly}`);
      expect(text, file).not.toMatch(/Professional is £35|Enterprise £85|Professional: £35|Enterprise: £85/);
    }
  });
});

// Phase 19 (owner decision 28 Oct 2026): Workflow Studio is in Business and Scale, not Solo. The Pricing list, the
// Pricing FAQ and the server rule must say the same thing.
import { WORKFLOWS_FAQ_ANSWER } from '@/components/PricingPlans';
import { WORKFLOW_PLAN_KEYS, workflowsIncluded as serverRule } from '../../supabase/functions/_shared/workflow-access.ts';
describe('workflows by plan', () => {
  it('Business and Scale list Workflow Studio; Solo does not; the server rule agrees for every plan', () => {
    const lists = Object.fromEntries(PLANS.map((p) => [p.id, p.features.join(' | ')]));
    expect(lists.starter).not.toMatch(/workflow/i);
    expect(lists.professional).toMatch(/Workflow Studio/);
    expect(lists.enterprise).toMatch(/Workflow Studio/);
    for (const p of PLANS) {
      expect(serverRule({ state: 'subscribed', plan_key: p.id }), p.id).toBe(/workflow/i.test(p.features.join(' ')));
    }
    expect([...WORKFLOW_PLAN_KEYS]).toEqual(['professional', 'enterprise']);
    expect(WORKFLOWS_FAQ_ANSWER).toMatch(/^Business and Scale include Workflow Studio\. Solo doesn't\./);
  });
});

// Phase 22: the prices Admin uses for MRR/ARR/Value (docs/phase22/proposal.sql → public.plan_prices) are the catalogue's.
import fs from 'node:fs';
import path from 'node:path';
describe('Admin price table (docs/phase22) matches the catalogue', () => {
  it('every current and legacy price, with its lookup key, plan and interval', () => {
    const sql = fs.readFileSync(path.resolve(__dirname, '../../docs/phase22/proposal.sql'), 'utf8');
    const rows = [...sql.matchAll(/\('(b2bnest_[a-z_]+)',\s*'(\w+)',\s*'(month|year)',\s*(\d+),\s*(true|false)\)/g)]
      .map((m) => ({ lookupKey: m[1], plan: m[2], interval: m[3], amount: Number(m[4]), legacy: m[5] === 'true' }));
    const expected = Object.values(PLAN_CATALOG).flatMap((p) => (['month', 'year'] as const).flatMap((i) => [
      { lookupKey: p.prices[i].lookupKey, plan: p.key, interval: i, amount: p.prices[i].amount, legacy: false },
      ...(p.legacy ? [{ lookupKey: p.legacy.prices[i].lookupKey, plan: p.key, interval: i, amount: p.legacy.prices[i].amount, legacy: true }] : []),
    ]));
    const sort = (a: { lookupKey: string }, b: { lookupKey: string }) => a.lookupKey.localeCompare(b.lookupKey);
    expect(rows.sort(sort)).toEqual(expected.sort(sort));
    expect(rows).toHaveLength(10);
  });
});

// US dollar prices (owner decision 28 Dec 2026): dormant until the owner turns BOTH switches on.
describe('US dollar prices', () => {
  it('the owner decisions: $24/$240, $74/$740, $114/$1,140, annual = 10 x monthly; GBP unchanged', () => {
    expect(PLANS.map((p) => [p.name, p.usdMonthly, p.usdAnnual, p.monthly, p.annual])).toEqual([
      ['Solo', 24, 240, 19, 190], ['Business', 74, 740, 59, 590], ['Scale', 114, 1140, 89, 890],
    ]);
    for (const p of PLANS) expect(p.usdAnnual).toBe(p.usdMonthly * 10);
  });

  it('the server uses the agreed USD lookup keys and the browser and server agree on every USD amount', () => {
    expect(Object.values(PLAN_CATALOG).flatMap((p) => [p.usdPrices.month.lookupKey, p.usdPrices.year.lookupKey])).toEqual([
      'b2bnest_starter_monthly_usd', 'b2bnest_starter_annual_usd', 'b2bnest_business_monthly_usd', 'b2bnest_business_annual_usd',
      'b2bnest_scale_monthly_usd', 'b2bnest_scale_annual_usd',
    ]);
    for (const p of PLANS) {
      const s = PLAN_CATALOG[p.id];
      expect([s.usdPrices.month.amount, s.usdPrices.year.amount, s.usdPrices.month.currency]).toEqual([p.usdMonthly * 100, p.usdAnnual * 100, 'usd']);
      expect(planFromLookupKey(s.usdPrices.month.lookupKey)).toMatchObject({ plan: { key: p.id }, currency: 'usd', legacy: false });
      expect(planFromAmount(p.usdMonthly * 100, 'month', 'usd')).toMatchObject({ plan: { key: p.id }, currency: 'usd' });
      expect(planFromAmount(p.usdMonthly * 100, 'month', 'gbp')).toBeNull();
    }
  });

  it('both switches are on (US dollar prices live since 28 Dec 2026), and they always match', () => {
    expect(USD_PRICING_ENABLED).toBe(true);
    expect(SERVER_USD_PRICING_ENABLED).toBe(USD_PRICING_ENABLED);
  });

  // The admin revenue figures are worked out in the database (_subscriber_monthly_value, from public.plan_prices). Until
  // the database records a subscription's currency, a USD subscription would be counted at the GBP list price. So
  // neither switch may be turned on before the admin revenue SQL is applied and the generated types are refreshed.
  it('USD cannot be switched on while the database still has no currency column', () => {
    const types = fs.readFileSync(path.resolve(__dirname, '../integrations/supabase/types.ts'), 'utf8');
    const rowOf = (table: string) => {
      const start = types.indexOf(`      ${table}: {\n        Row: {`);
      return start < 0 ? '' : types.slice(start, types.indexOf('        }', start + 1));
    };
    expect(rowOf('subscribers'), 'subscribers table not found in the generated types').not.toBe('');
    expect(rowOf('subscribers')).toMatch(/\bstripe_price_id:/); // the parser really reads the Row block
    expect(rowOf('plan_prices')).toMatch(/\bamount_pence:/);
    const dbHasCurrency = /\bcurrency:/.test(rowOf('subscribers')) && /\bcurrency:/.test(rowOf('plan_prices'));
    // The admin revenue SQL was applied on 28 Dec 2026 (docs/phase11b/README.md): both columns now exist.
    expect(dbHasCurrency).toBe(true);
    if (USD_PRICING_ENABLED || SERVER_USD_PRICING_ENABLED) {
      expect(dbHasCurrency, 'Apply the admin revenue SQL (docs/phase11b/README.md) and regenerate types.ts before enabling USD').toBe(true);
    }
  });
});

// Euro prices (owner decision 30 Dec 2026): both EUR switches on since 30 Dec 2026, after the six Stripe EUR prices and
// the euro SQL (docs/phase11b/README.md, "Euro prices").
describe('euro prices', () => {
  it('the owner decisions: €22/€220, €69/€690, €104/€1,040, annual = 10 x monthly; GBP and USD unchanged', () => {
    expect(PLANS.map((p) => [p.name, p.eurMonthly, p.eurAnnual, p.usdMonthly, p.usdAnnual, p.monthly, p.annual])).toEqual([
      ['Solo', 22, 220, 24, 240, 19, 190], ['Business', 69, 690, 74, 740, 59, 590], ['Scale', 104, 1040, 114, 1140, 89, 890],
    ]);
    for (const p of PLANS) expect(p.eurAnnual).toBe(p.eurMonthly * 10);
  });

  it('the server uses the agreed EUR lookup keys and the browser and server agree on every EUR amount', () => {
    expect(Object.values(PLAN_CATALOG).flatMap((p) => [p.eurPrices.month.lookupKey, p.eurPrices.year.lookupKey])).toEqual([
      'b2bnest_starter_monthly_eur', 'b2bnest_starter_annual_eur', 'b2bnest_business_monthly_eur', 'b2bnest_business_annual_eur',
      'b2bnest_scale_monthly_eur', 'b2bnest_scale_annual_eur',
    ]);
    for (const p of PLANS) {
      const s = PLAN_CATALOG[p.id];
      expect([s.eurPrices.month.amount, s.eurPrices.year.amount, s.eurPrices.month.currency, s.eurPrices.year.currency]).toEqual([p.eurMonthly * 100, p.eurAnnual * 100, 'eur', 'eur']);
      expect(planFromLookupKey(s.eurPrices.year.lookupKey)).toMatchObject({ plan: { key: p.id }, currency: 'eur', legacy: false });
      expect(planFromAmount(p.eurMonthly * 100, 'month', 'eur')).toMatchObject({ plan: { key: p.id }, currency: 'eur' });
      expect(planFromAmount(p.eurMonthly * 100, 'month', 'gbp')).toBeNull();
      expect(planFromAmount(p.eurMonthly * 100, 'month', 'usd')).toBeNull();
    }
  });

  it('both EUR switches are on (euro prices live since 30 Dec 2026), and they always match', () => {
    expect(EUR_PRICING_ENABLED).toBe(true);
    expect(SERVER_EUR_PRICING_ENABLED).toBe(EUR_PRICING_ENABLED);
  });

  // The database step widens the currency CHECK constraints to eur; the generated types keep currency as a plain
  // string, so they accept eur without regenerating. This fails if a regeneration ever narrows it to a gbp/usd union.
  it('the generated types accept eur for subscribers.currency and plan_prices.currency', () => {
    const types = fs.readFileSync(path.resolve(__dirname, '../integrations/supabase/types.ts'), 'utf8');
    for (const table of ['subscribers', 'plan_prices']) {
      const start = types.indexOf(`      ${table}: {\n        Row: {`);
      expect(start, `${table} not found in the generated types`).toBeGreaterThan(-1);
      const block = types.slice(start, types.indexOf('      Relationships', start));
      const kinds = [...block.matchAll(/\bcurrency\??: ([^\n]+)/g)].map((m) => m[1].trim());
      expect(kinds.length, `${table}.currency in Row, Insert and Update`).toBe(3);
      for (const k of kinds) expect(k).toMatch(/^string( \| null)?$/);
    }
  });
});
