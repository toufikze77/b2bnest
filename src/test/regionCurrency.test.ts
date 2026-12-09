// docs/region-followup: reports, expenses, dashboard widgets and CSVs use the company currency; nothing is converted.
import { describe, it, expect } from 'vitest';
import { companyCurrency, storedExpensesNote } from '@/lib/region';
import { financeReportCsvFor } from '@/lib/financeSummary';
import { formatMoney, setMoneyLocale } from '@/lib/money';

const none = { organizationId: null, isUS: false, isOther: false, defaultCurrency: 'GBP' };
const gb = { organizationId: 'org-1', isUS: false, isOther: false, defaultCurrency: 'GBP' };
const us = { organizationId: 'org-1', isUS: true, isOther: false, defaultCurrency: 'USD' };
const other = { organizationId: 'org-1', isUS: false, isOther: true, defaultCurrency: '' };

describe('companyCurrency', () => {
  it('UK company or no company: the account currency exactly as before', () => {
    for (const r of [none, gb]) {
      expect(companyCurrency(r, 'GBP')).toBe('GBP');
      expect(companyCurrency(r, 'eur ')).toBe('EUR');
      expect(companyCurrency(r, '')).toBe('');
    }
  });
  it('US company: always USD, whatever the old account setting says', () => {
    for (const a of ['GBP', '', 'EUR']) expect(companyCurrency(us, a)).toBe('USD');
  });
  it('other country: the chosen currency, else the region default (none: plain numbers)', () => {
    expect(companyCurrency(other, 'EUR')).toBe('EUR');
    expect(companyCurrency(other, '')).toBe('');
    expect(companyCurrency({ ...other, defaultCurrency: 'cad' }, '')).toBe('CAD');
  });
});

describe('storedExpensesNote', () => {
  it('only a non-UK company whose currency is not GBP; never converts', () => {
    expect(storedExpensesNote(none, 'USD')).toBeNull();
    expect(storedExpensesNote(gb, 'GBP')).toBeNull();
    expect(storedExpensesNote(other, 'GBP')).toBeNull();
    expect(storedExpensesNote(other, '')).toBeNull();
    const n = storedExpensesNote(us, 'USD');
    expect(n).toMatch(/USD/);
    expect(n).toMatch(/nothing is converted/);
  });
});

describe('report labels for a US company', () => {
  it('the CSV and money labels say USD and $, never GBP or £', () => {
    setMoneyLocale('en-US');
    try {
      const cur = companyCurrency(us, 'GBP');
      const inv = [{ id: '1', status: 'paid', currency: 'USD', total_amount: 120, issue_date: '2026-11-02', paid_at: '2026-11-03', due_date: null, client_name: 'A' }];
      const csv = financeReportCsvFor(inv as never, [], [{ amount: 20, date: '2026-11-04' }] as never, cur, cur, new Date('2026-11-10T12:00:00Z'));
      expect(csv).toMatch(/USD/);
      expect(csv).not.toMatch(/GBP|£/);
      expect(formatMoney(100, cur, { cents: true })).toBe('$100.00');
    } finally { setMoneyLocale('en-GB'); }
  });
});
