import { describe, expect, it } from 'vitest';
import {
  US_SALES_TAX_DISCLAIMER, US_SALES_TAX_TABLE_VERSION, US_STATE_RATES, calculateSalesTax, combinedRate, isUsStateCode,
  lastReviewed, parseLocalRate, salesTaxByMonth, taxCents, usState,
} from './usSalesTax';

const ALL = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD',
  'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
];
const NO_STATE_TAX = ['AK', 'DE', 'MT', 'NH', 'OR'];

describe('US state rates table', () => {
  it('has every state and DC exactly once, a version and a lastReviewed date', () => {
    expect(US_STATE_RATES.map((s) => s.code).sort()).toEqual([...ALL].sort());
    expect(new Set(US_STATE_RATES.map((s) => s.code)).size).toBe(51);
    expect(US_SALES_TAX_TABLE_VERSION).toBeGreaterThanOrEqual(1);
    expect(lastReviewed).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Number.isNaN(new Date(lastReviewed).getTime())).toBe(false);
  });

  it('no-sales-tax states are 0 with a note', () => {
    for (const code of NO_STATE_TAX) {
      const s = usState(code)!;
      expect(s.rate, code).toBe(0);
      expect(s.note, code).toBeTruthy();
    }
    expect(US_STATE_RATES.filter((s) => s.rate === 0).map((s) => s.code).sort()).toEqual([...NO_STATE_TAX].sort());
  });

  it('every state has an https source on an official .gov or state site, and a plausible state rate', () => {
    for (const s of US_STATE_RATES) {
      expect(s.source, s.code).toMatch(/^https:\/\//);
      // Official state sites end in .gov or .us; Florida's Department of Revenue is floridarevenue.com.
      expect(new URL(s.source).hostname, s.code).toMatch(/\.(gov|us)$|^floridarevenue\.com$/);
      expect(s.rate, s.code).toBeGreaterThanOrEqual(0);
      expect(s.rate, s.code).toBeLessThan(10);
      expect(typeof s.confirmed).toBe('boolean');
    }
  });

  it('local rates are never preloaded: the table has state rates only', () => {
    const keys = new Set(US_STATE_RATES.flatMap((s) => Object.keys(s)));
    expect([...keys].sort()).toEqual(['code', 'confirmed', 'name', 'note', 'rate', 'source']);
    expect(combinedRate('CA', 0)).toBe(7.25);
  });

  it('the disclaimer wording is exact', () => {
    expect(US_SALES_TAX_DISCLAIMER).toBe('Sales tax rates change and vary by location. Check with your state or a tax professional.');
  });

  it('isUsStateCode accepts only the 51 codes', () => {
    expect(isUsStateCode('TX')).toBe(true);
    expect(isUsStateCode('tx')).toBe(false);
    expect(isUsStateCode('PR')).toBe(false);
    expect(isUsStateCode(null)).toBe(false);
  });
});

describe('local rate and combined rate', () => {
  it('parses an optional local rate typed by the person', () => {
    expect(parseLocalRate('')).toBe(0);
    expect(parseLocalRate(null)).toBe(0);
    expect(parseLocalRate('2.5')).toBe(2.5);
    expect(parseLocalRate('1.125')).toBe(1.125);
    expect(parseLocalRate('-1')).toBeNull();
    expect(parseLocalRate('16')).toBeNull();
    expect(parseLocalRate('abc')).toBeNull();
    expect(parseLocalRate('1.2345')).toBeNull();
  });

  it('adds the local rate to the state rate (3 decimal places); no state is 0', () => {
    expect(combinedRate('NY', 4.875)).toBe(8.875);
    expect(combinedRate('MN', 0.5)).toBe(7.375);
    expect(combinedRate(null, 2)).toBe(0);
    expect(combinedRate('ZZ', 2)).toBe(0);
  });
});

describe('calculateSalesTax', () => {
  it('rounds half up to the cent', () => {
    expect(taxCents(1000, 7.25)).toBe(73); // 72.5 cents
    expect(taxCents(999, 7.25)).toBe(72); // 72.43 cents
    expect(taxCents(0, 7.25)).toBe(0);
  });

  it('per document: the document rate is applied once to the subtotal', () => {
    const r = calculateSalesTax([{ quantity: 3, rate: 3.33 }, { quantity: 1, rate: 0.01 }], 7.25);
    expect(r.mode).toBe('document');
    expect(r.subtotal).toBe(10);
    expect(r.tax).toBe(0.73);
    expect(r.total).toBe(10.73);
  });

  it('per line: with any line override, each line is rounded and the lines are summed', () => {
    const r = calculateSalesTax([{ quantity: 3, rate: 3.33, taxRate: 7.25 }, { quantity: 1, rate: 0.01 }], 7.25);
    expect(r.mode).toBe('mixed');
    expect(r.lines.map((l) => l.tax)).toEqual([0.72, 0]);
    expect(r.tax).toBe(0.72);
    expect(r.total).toBe(10.72);
  });

  it('a 0% override makes one line exempt; other lines keep the document rate', () => {
    const r = calculateSalesTax([{ quantity: 1, rate: 100, taxRate: 0 }, { quantity: 2, rate: 50 }], 6);
    expect(r.lines.map((l) => l.taxRate)).toEqual([0, 6]);
    expect(r.tax).toBe(6);
    expect(r.total).toBe(206);
  });

  it('no rate means no tax; amounts are always 2 decimal places', () => {
    const r = calculateSalesTax([{ quantity: 1.5, rate: 33.333 }], 0);
    expect(r.tax).toBe(0);
    expect(r.subtotal).toBe(50);
    for (const n of [r.subtotal, r.tax, r.total]) expect(Math.round(n * 100) / 100).toBe(n);
  });
});

describe('salesTaxByMonth', () => {
  it('sums tax per month and currency, newest first, skipping zero and undated rows', () => {
    const out = salesTaxByMonth([
      { date: '2026-11-03T10:00:00Z', tax: 7.25, currency: 'usd' },
      { date: '2026-11-20', tax: 0.1, currency: 'USD' },
      { date: '2026-12-01', tax: 1, currency: 'USD' },
      { date: '2026-12-02', tax: 2, currency: 'GBP' },
      { date: '2026-12-02', tax: 0, currency: 'USD' },
      { date: null, tax: 5, currency: 'USD' },
    ]);
    expect(out).toEqual([
      { month: '2026-12', totals: [{ currency: 'USD', amount: 1 }, { currency: 'GBP', amount: 2 }] },
      { month: '2026-11', totals: [{ currency: 'USD', amount: 7.35 }] },
    ]);
  });
});
