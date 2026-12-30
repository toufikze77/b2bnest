// Euro prices (owner decision 30 Dec 2026, live since 30 Dec 2026): formatting, browser default and wording. The "off"
// versions are checked by passing the currencies or the switch in.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EUR_PRICING_ENABLED, PLANS } from '@/lib/plans';
import {
  CURRENCY_FAQ_ANSWER, CURRENCY_LABEL, CURRENCY_NAME, CURRENCY_STORAGE_KEY, EU_EEA_REGIONS, HOME_PRICES_NOTE, OFFERED_CURRENCIES, TAX_NOTE,
  billedInText, currencyFaqAnswer, defaultCurrencyFromBrowser, formatPlanPrice, homePricesNote, isPriceCurrency, moneyText,
  offeredCurrencies, offeredCurrenciesAndText, payableCurrenciesText, planPrice, readStoredCurrency,
} from '@/lib/pricingCurrency';

const ALL = ['gbp', 'usd', 'eur'] as const;

describe('euro formatting and catalogue', () => {
  it('formats euros en-IE style: €22, €1,040, €69.00', () => {
    expect([formatPlanPrice(22, 'eur'), formatPlanPrice(69, 'eur'), formatPlanPrice(1040, 'eur')]).toEqual(['€22', '€69', '€1,040']);
    expect([moneyText(6900, 'eur'), moneyText(104000, 'EUR')]).toEqual(['€69.00', '€1,040.00']);
    expect([moneyText(5900, 'gbp'), moneyText(7400, 'usd')]).toEqual(['£59.00', '$74.00']); // unchanged
  });

  it('planPrice reads the euro prices; annual = 10 x monthly', () => {
    expect(PLANS.map((p) => [planPrice(p, 'eur', false), planPrice(p, 'eur', true)])).toEqual([[22, 220], [69, 690], [104, 1040]]);
    for (const p of PLANS) expect(p.eurAnnual).toBe(p.eurMonthly * 10);
  });

  it('names, labels and the billed-in line', () => {
    expect([CURRENCY_NAME.eur, CURRENCY_LABEL.eur, billedInText('eur')]).toEqual(['euros', '€ EUR', 'Your account is billed in euros.']);
    expect(isPriceCurrency('eur')).toBe(true);
  });
});

describe('euros now the switch is on (since 30 Dec 2026)', () => {
  afterEach(() => { vi.restoreAllMocks(); window.localStorage.clear(); });

  it('offered, remembered and a browser default; off again, an EU browser would get pounds', () => {
    expect(EUR_PRICING_ENABLED).toBe(true);
    expect(OFFERED_CURRENCIES).toEqual(['gbp', 'usd', 'eur']);
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'eur');
    expect(readStoredCurrency()).toBe('eur');
    window.localStorage.clear();
    expect(defaultCurrencyFromBrowser('de-DE', 'Europe/Berlin')).toBe('eur');
    expect(defaultCurrencyFromBrowser('de-DE', 'Europe/Berlin', false)).toBe('gbp');
  });

  it('the shared texts name euros', () => {
    expect(CURRENCY_FAQ_ANSWER).toBe(currencyFaqAnswer(ALL));
    expect(HOME_PRICES_NOTE).toBe(homePricesNote(ALL));
    expect(payableCurrenciesText()).toBe('pounds (GBP), US dollars (USD) or euros (EUR)');
    expect(offeredCurrenciesAndText()).toBe('pounds (GBP), US dollars (USD) and euros (EUR)');
  });
});

describe('euros once the switch is on', () => {
  it('offered after pounds and dollars', () => {
    expect(offeredCurrencies(true, true)).toEqual(['gbp', 'usd', 'eur']);
    expect(offeredCurrencies(false, true)).toEqual(['gbp', 'eur']);
  });

  it('browser default: an EU/EEA language region gives euros; US still dollars; the UK and others pounds', () => {
    const d = (language: string, tz = 'Europe/Berlin') => defaultCurrencyFromBrowser(language, tz, true);
    expect(['de-DE', 'fr-FR', 'en-IE', 'it-IT', 'es-ES', 'nl-NL', 'pl-PL', 'nb-NO'].map((l) => d(l))).toEqual(Array(8).fill('eur'));
    expect([d('en-US'), d('en-GB', 'Europe/London'), d('de-CH'), d('en'), d('fr')]).toEqual(['usd', 'gbp', 'gbp', 'gbp', 'gbp']);
    expect(d('en-GB', 'America/Toronto')).toBe('usd'); // the America/ rule is unchanged
    expect(EU_EEA_REGIONS.has('GB')).toBe(false);
  });

  it('the FAQ answer names all three currencies and every price from the catalogue; no VAT, sales tax or conversion', () => {
    const a = currencyFaqAnswer(ALL);
    expect(a).toContain('You can pay in pounds (GBP), US dollars (USD) or euros (EUR).');
    for (const p of PLANS) for (const c of ALL) expect(a).toContain(formatPlanPrice(planPrice(p, c, false), c));
    expect(a).toContain('Solo is £19, Business £59 and Scale £89 a month, $24, $74 and $114 a month in US dollars, or €22, €69 and €104 a month in euros.');
    for (const s of ['2 months free', 'Pricing page', 'stays in the currency it subscribes in', TAX_NOTE]) expect(a).toContain(s);
    expect(a).not.toMatch(/VAT|sales tax|adaptive|conver|exchange/i);
  });

  it('with euros off again, the answer would name pounds and US dollars only', () => {
    const a = currencyFaqAnswer(['gbp', 'usd']);
    expect(a).toMatch(/^You can pay in pounds \(GBP\) or US dollars \(USD\)\./);
    expect(a).not.toMatch(/€|EUR|euro/i);
    expect(homePricesNote(['gbp', 'usd'])).toBe('Prices shown in pounds (GBP). US dollar prices are on the Pricing page.');
  });

  it('homepage note and "only" list name euros', () => {
    expect(homePricesNote(ALL)).toBe('Prices shown in pounds (GBP). US dollar and euro prices are on the Pricing page.');
    expect(offeredCurrenciesAndText(ALL)).toBe('pounds (GBP), US dollars (USD) and euros (EUR)');
  });

  it('the tax note is the same plain line for every currency (no VAT claim while EU VAT is not handled)', () => {
    expect(TAX_NOTE).toBe('Prices exclude any tax that applies.');
  });
});
