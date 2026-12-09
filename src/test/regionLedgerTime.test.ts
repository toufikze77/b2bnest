// docs/region-followup: a non-UK company's invoice sales tax never posts to VAT; the time tracker shows the company
// currency for non-UK companies and is unchanged for the UK.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { AUTO_SALES_TAX_NOTE, invoicePosting, issueReason } from '@/lib/ledgerAuto';
import { CSV_COLUMNS, csvColumns, entriesCsv, errorText, formatPence, parseRate, rateLabel, rateRangeText, rateSymbol, type TimeEntry } from '@/lib/timeTracker';
import { setMoneyLocale } from '@/lib/money';

const taxed = { status: 'sent', currency: 'GBP', subtotal: '100.00', tax_amount: '8.25', total_amount: '108.25' };

describe('ledger: invoice tax by region', () => {
  it('GB (and the default) posts exactly as before, tax to VAT control', () => {
    const want = { lines: [{ account: 'debtors', debit: 10825, credit: 0 }, { account: 'sales', debit: 0, credit: 10000 }, { account: 'vat_control', debit: 0, credit: 825 }] };
    expect(invoicePosting(taxed)).toEqual(want);
    expect(invoicePosting(taxed, 'GB')).toEqual(want);
  });
  it('US and OTHER: a taxed invoice is not posted (sales_tax_not_vat); never a VAT line', () => {
    for (const c of ['US', 'OTHER'] as const) {
      expect(invoicePosting(taxed, c)).toEqual({ reason: 'sales_tax_not_vat' });
    }
  });
  it('US with no tax posts debtors and sales only', () => {
    const r = invoicePosting({ ...taxed, tax_amount: '0', total_amount: '100.00' }, 'US');
    expect(r).toEqual({ lines: [{ account: 'debtors', debit: 10000, credit: 0 }, { account: 'sales', debit: 0, credit: 10000 }] });
  });
  it('a USD invoice is still skipped as not GBP', () => {
    expect(invoicePosting({ ...taxed, currency: 'USD' }, 'US')).toEqual({ reason: 'currency_not_gbp' });
  });
  it('the new reason is in the SQL proposal, has plain words, and the note says nothing goes to VAT', () => {
    const sql = readFileSync('docs/region-followup/proposal.sql', 'utf8');
    expect(sql).toMatch(/'sales_tax_not_vat'/);
    expect(issueReason('sales_tax_not_vat')).toMatch(/isn't posted to the VAT account/);
    expect(AUTO_SALES_TAX_NOTE).toMatch(/not posted automatically/);
    expect(AUTO_SALES_TAX_NOTE).not.toMatch(/file|HMRC/i);
  });
});

describe('time tracker currency', () => {
  it('GBP (the default) is unchanged', () => {
    expect(formatPence(123456)).toBe('£1,234.56');
    expect(formatPence(123456, 'GBP')).toBe('£1,234.56');
    expect(rateSymbol()).toBe('£');
    expect(rateLabel()).toBe('Rate (£ an hour)');
    expect(rateRangeText()).toBe('Enter an hourly rate between £0 and £10,000.');
    expect(csvColumns()).toBe(CSV_COLUMNS);
    expect(parseRate('£45.50')).toBe(4550);
    expect(errorText({ message: 'pte_rate_range' })).toBe('Enter an hourly rate between £0 and £10,000.');
  });
  it('USD for a US company: $ everywhere, the stored number unchanged', () => {
    setMoneyLocale('en-US');
    try {
      expect(formatPence(123456, 'USD')).toBe('$1,234.56');
      expect(rateLabel('USD')).toBe('Rate ($ an hour)');
      expect(rateRangeText('USD', 'a default rate')).toBe('Enter a default rate between $0 and $10,000.');
      expect(parseRate('$45.50', rateSymbol('USD'))).toBe(4550);
      expect(errorText({ message: 'TIME_RATE_OUT_OF_RANGE' }, 'USD')).not.toMatch(/£/);
      const e: TimeEntry = { id: '1', user_id: 'u', project_id: null, company_id: null, description: 'Work', start_time: '2026-06-01T09:00:00Z', end_time: '2026-06-01T10:00:00Z', is_billable: true, hourly_rate_pence: 4500 } as TimeEntry;
      const csv = entriesCsv([e], new Map(), Date.parse('2026-06-01T12:00:00Z'), 'USD');
      expect(csv).toMatch(/Hourly rate \(USD\)/);
      expect(csv).toMatch(/Value \(USD\)/);
      expect(csv).not.toMatch(/GBP|£/);
    } finally { setMoneyLocale('en-GB'); }
  });
  it('no currency set: plain numbers, no symbol', () => {
    expect(formatPence(4550, '')).toBe('45.50');
    expect(rateLabel('')).toBe('Rate per hour');
    expect(rateRangeText('')).toBe('Enter an hourly rate between 0 and 10,000.');
  });
});
