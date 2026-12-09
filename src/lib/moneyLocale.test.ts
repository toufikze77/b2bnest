import { afterEach, describe, expect, it } from 'vitest';
import { currencySymbol, formatMoney, getMoneyLocale, setMoneyLocale } from './money';

afterEach(() => setMoneyLocale('en-GB'));

describe('money locale (docs/us-region)', () => {
  it('is en-GB by default, so UK formatting is unchanged', () => {
    expect(getMoneyLocale()).toBe('en-GB');
    expect(formatMoney(1234.5, 'USD', { cents: true })).toBe('US$1,234.50');
    expect(formatMoney(1234.5, 'GBP', { cents: true })).toBe('£1,234.50');
  });

  it('a US company switches to en-US: "$" for dollars', () => {
    setMoneyLocale('en-US');
    expect(formatMoney(1234.5, 'USD', { cents: true })).toBe('$1,234.50');
    expect(currencySymbol('USD')).toBe('$');
    expect(formatMoney(10, 'GBP')).toBe('£10');
  });

  it('anything else falls back to en-GB', () => {
    setMoneyLocale('fr-FR');
    expect(getMoneyLocale()).toBe('en-GB');
    setMoneyLocale(null);
    expect(getMoneyLocale()).toBe('en-GB');
  });
});
