// US dollar pricing is live: every place that describes B2BNEST's own prices names both currencies, with amounts that
// come from the plan catalogue (src/lib/plans.ts). The homepage SEO title and meta stay on "from £19" (UK first).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EUR_PRICING_ENABLED, PLANS } from '@/lib/plans';
import { CURRENCY_FAQ_ANSWER, TAX_NOTE, formatPlanPrice, monthlyPrices, HOME_PRICES_NOTE } from '@/lib/pricingCurrency';
import { HOME_FAQ, HOME_TITLE } from '@/lib/homepage';
import { answerQuestion, usdPriceLine } from '@/lib/helpAssistant';
import { US_FAQS } from '@/lib/regionFaqs';

const read = (f: string) => fs.readFileSync(path.resolve(__dirname, '../..', f), 'utf8');
const gbp = (n: number) => formatPlanPrice(n, 'gbp');
const usd = (n: number) => formatPlanPrice(n, 'usd');

/** Names both currencies and every plan's monthly price in each, straight from the catalogue. */
const expectBothCurrencies = (text: string) => {
  expect(text).toMatch(/GBP|pounds|£/);
  expect(text).toMatch(/USD|US dollars|\$/);
  for (const p of PLANS) {
    expect(text).toContain(gbp(p.monthly));
    expect(text).toContain(usd(p.usdMonthly));
  }
};

describe('the shared currency answer', () => {
  it('annual is 10 x monthly in both currencies, so "2 months free" is true', () => {
    for (const p of PLANS) {
      expect(p.annual).toBe(p.monthly * 10);
      expect(p.usdAnnual).toBe(p.usdMonthly * 10);
    }
  });

  it('names all three currencies and every price set from the catalogue (euros on since 30 Dec 2026)', () => {
    expect(monthlyPrices('gbp')).toEqual(PLANS.map((p) => gbp(p.monthly)));
    expect(monthlyPrices('usd')).toEqual(PLANS.map((p) => usd(p.usdMonthly)));
    expect(monthlyPrices('eur')).toEqual(PLANS.map((p) => formatPlanPrice(p.eurMonthly, 'eur')));
    expectBothCurrencies(CURRENCY_FAQ_ANSWER);
    for (const p of PLANS) expect(CURRENCY_FAQ_ANSWER).toContain(formatPlanPrice(p.eurMonthly, 'eur'));
    expect(CURRENCY_FAQ_ANSWER).toContain('pounds (GBP), US dollars (USD) or euros (EUR)');
  });

  it('says 2 months free, the Pricing page, the currency stays, and the tax note; no VAT, sales tax or conversion', () => {
    for (const s of ['2 months free', 'Pricing page', 'stays in the currency it subscribes in', TAX_NOTE]) expect(CURRENCY_FAQ_ANSWER).toContain(s);
    expect(CURRENCY_FAQ_ANSWER).not.toMatch(/VAT|sales tax|adaptive|conver|exchange/i);
  });
});

describe('every place that describes B2BNEST prices', () => {
  it('homepage FAQ (and so its JSON-LD) uses the shared answer', () => {
    const f = HOME_FAQ.find((x) => x.q === 'Which currency are prices in?');
    expect(f?.a).toBe(CURRENCY_FAQ_ANSWER);
  });

  it('homepage plans note: prices shown in pounds, US dollar and euro prices on the Pricing page (the shared note)', () => {
    expect(HOME_PRICES_NOTE).toBe('Prices shown in pounds (GBP). US dollar and euro prices are on the Pricing page.');
    expect(read('src/components/home/HomeSections.tsx')).toContain('{HOME_PRICES_NOTE}');
  });

  it('help assistant price answer lists both currencies and every price from the catalogue', () => {
    const a = answerQuestion('How much does it cost?').text;
    expectBothCurrencies(a);
    for (const p of PLANS) {
      expect(a).toContain(gbp(p.annual));
      expect(a).toContain(usd(p.usdAnnual));
    }
    expect(a).toContain(usdPriceLine());
    expect(a).not.toContain('priced in pounds:');
  });

  it('Help FAQ for US companies: yes, with the shared answer', () => {
    const f = US_FAQS.find((x) => x.question === 'Are B2BNEST plans priced in US dollars?');
    expect(f?.answer).toBe(`Yes. ${CURRENCY_FAQ_ANSWER}`);
  });

  it('llms.txt lists the GBP, USD and EUR prices of every plan, matching the catalogue', () => {
    const txt = read('public/llms.txt');
    expect(txt).toContain('## Pricing (GBP, USD and EUR)');
    expect(txt).toContain('Plans can be paid in pounds (GBP), US dollars (USD) or euros (EUR)');
    expect(txt).not.toContain('billed in GBP');
    for (const p of PLANS) {
      const eur = (n: number) => formatPlanPrice(n, 'eur');
      expect(txt).toContain(`- ${p.name}: ${gbp(p.monthly)}/month or ${gbp(p.annual)}/year (${usd(p.usdMonthly)}/month or ${usd(p.usdAnnual)}/year; ${eur(p.eurMonthly)}/month or ${eur(p.eurAnnual)}/year)`);
    }
  });

  // llms.txt is a static file, so it is updated in the PR that turns euros on. Until then it must not mention them,
  // and once the switch is on this fails until it lists the euro prices too.
  it('llms.txt mentions euros if and only if euro pricing is on', () => {
    const txt = read('public/llms.txt');
    if (EUR_PRICING_ENABLED) {
      expect(txt).toContain('## Pricing (GBP, USD and EUR)');
      for (const p of PLANS) expect(txt).toContain(`${formatPlanPrice(p.eurMonthly, 'eur')}/month or ${formatPlanPrice(p.eurAnnual, 'eur')}/year`);
    } else {
      expect(txt).not.toMatch(/€|\bEUR\b|euro/i);
    }
  });

  it('SEO stays UK first: homepage title "from £19", no dollars', () => {
    expect(HOME_TITLE).toContain(`from ${gbp(PLANS[0].monthly)}/month`);
    expect(HOME_TITLE).not.toContain('$');
  });
});
