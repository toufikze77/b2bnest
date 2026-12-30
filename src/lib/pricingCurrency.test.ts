import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  billedInText, CURRENCY_STORAGE_KEY, defaultCurrencyFromBrowser, formatPlanPrice, initialCurrency, languageRegion, moneyText, planPrice,
  readStoredCurrency, storeCurrency, TAX_NOTE,
} from '@/lib/pricingCurrency';
import { PLANS } from '@/lib/plans';

afterEach(() => { vi.restoreAllMocks(); window.localStorage.clear(); });

describe('default currency from the browser only', () => {
  it('a US language region or an America/ time zone gives USD; an EU/EEA region EUR (on since 30 Dec 2026); everything else GBP', () => {
    expect(defaultCurrencyFromBrowser('en-US', 'Europe/London')).toBe('usd');
    expect(defaultCurrencyFromBrowser('es-US', 'Europe/Madrid')).toBe('usd');
    expect(defaultCurrencyFromBrowser('en-GB', 'America/New_York')).toBe('usd');
    expect(defaultCurrencyFromBrowser('fr-CA', 'America/Toronto')).toBe('usd');
    expect(defaultCurrencyFromBrowser('en-GB', 'Europe/London')).toBe('gbp');
    expect(defaultCurrencyFromBrowser('en', 'Asia/Tokyo')).toBe('gbp');
    expect(defaultCurrencyFromBrowser('de-DE', 'Europe/Berlin')).toBe('eur');
    expect(defaultCurrencyFromBrowser('de-DE', 'Europe/Berlin', false)).toBe('gbp');
    expect(defaultCurrencyFromBrowser(null, null)).toBe('gbp');
    expect(defaultCurrencyFromBrowser('', '')).toBe('gbp');
    expect(defaultCurrencyFromBrowser('not a tag!!', 'Australia/Sydney')).toBe('gbp');
  });

  it('reads the region from the language tag', () => {
    expect(['en-US', 'en_us', 'zh-Hant-US', 'en', 'en-GB', null].map(languageRegion)).toEqual(['US', 'US', 'US', null, 'GB', null]);
  });

  it('makes no network call and sets no cookie', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const before = document.cookie;
    defaultCurrencyFromBrowser('en-US', 'America/Chicago');
    initialCurrency();
    storeCurrency('usd');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(document.cookie).toBe(before);
  });
});

describe('remembering the choice', () => {
  it('stored in localStorage and read back', () => {
    expect(readStoredCurrency()).toBeNull();
    storeCurrency('usd');
    expect(window.localStorage.getItem(CURRENCY_STORAGE_KEY)).toBe('usd');
    expect(readStoredCurrency()).toBe('usd');
    expect(initialCurrency()).toBe('usd');
    storeCurrency('gbp');
    expect(initialCurrency()).toBe('gbp');
  });

  it('a junk or empty stored value is ignored', () => {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'jpy');
    expect(readStoredCurrency()).toBeNull();
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, '');
    expect(readStoredCurrency()).toBeNull();
  });

  it('storage that throws never breaks the page', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
    expect(readStoredCurrency()).toBeNull();
    expect(() => storeCurrency('usd')).not.toThrow();
    expect(['gbp', 'usd']).toContain(initialCurrency());
  });
});

describe('formatting', () => {
  it('Intl: en-GB for pounds, en-US for dollars', () => {
    expect(PLANS.map((p) => formatPlanPrice(planPrice(p, 'gbp', false), 'gbp'))).toEqual(['£19', '£59', '£89']);
    expect(PLANS.map((p) => formatPlanPrice(planPrice(p, 'gbp', true), 'gbp'))).toEqual(['£190', '£590', '£890']);
    expect(PLANS.map((p) => formatPlanPrice(planPrice(p, 'usd', false), 'usd'))).toEqual(['$24', '$74', '$114']);
    expect(PLANS.map((p) => formatPlanPrice(planPrice(p, 'usd', true), 'usd'))).toEqual(['$240', '$740', '$1,140']);
  });

  it('minor units: pounds keep the exact billing-screen format; dollars use Intl', () => {
    expect([moneyText(5900), moneyText(5900, 'gbp'), moneyText(5900, null), moneyText(123456, 'gbp')]).toEqual(['£59.00', '£59.00', '£59.00', '£1234.56']);
    expect([moneyText(7400, 'usd'), moneyText(114000, 'USD')]).toEqual(['$74.00', '$1,140.00']);
  });

  it('plain wording: the locked currency and the tax note (no "VAT" or "sales tax")', () => {
    expect(billedInText('gbp')).toBe('Your account is billed in pounds.');
    expect(billedInText('usd')).toBe('Your account is billed in US dollars.');
    expect(TAX_NOTE).toBe('Prices exclude any tax that applies.');
    expect(TAX_NOTE).not.toMatch(/VAT|sales tax/i);
  });
});
