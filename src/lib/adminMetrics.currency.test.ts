// US dollar prices (docs/phase11b): admin money is kept per currency and never added across currencies. The database
// does not record a subscription's currency yet, so today every row is GBP and the pages look exactly as before; once
// the admin revenue SQL adds `currency` (and `<figure>_by_currency` in the stats), they show each currency separately.
import { describe, expect, it } from 'vitest';
import { metricById } from '@/lib/adminMetrics';
import {
  createSources, currencyOrder, currencySymbol, fmtMoney, fmtMoneyByCurrency, rowCurrency, statByCurrency, sumByCurrency, type Rpc,
} from '@/lib/adminMetricsCore';

const day = () => new Date().toISOString().slice(0, 10);
function rpc(stats: Record<string, unknown>, rows: Record<string, unknown>[]): Rpc {
  return (async (fn: string) => {
    switch (fn) {
      case 'admin_overview_stats': return stats;
      case 'admin_list_subscriptions': return { total: rows.length, rows };
      case 'admin_analytics_series': return [{ day: day(), users: 0, projects: 0, documents: 0, ai: 0, social: 0, revenue: 0 }];
      default: throw new Error(`unexpected ${fn}`);
    }
  }) as Rpc;
}
const sub = (plan_key: string, value: number, currency?: string) => ({ status: 'active', plan_key, billing_interval: 'month', value, ...(currency ? { currency } : {}) });

describe('per-currency helpers', () => {
  it('a row without a currency is GBP; codes are lower-cased', () => {
    expect([rowCurrency({}), rowCurrency({ currency: null }), rowCurrency({ currency: '' }), rowCurrency({ currency: 'USD' })]).toEqual(['gbp', 'gbp', 'gbp', 'usd']);
  });

  it('sums per currency and never across currencies', () => {
    expect(sumByCurrency([{ value: 59 }, { value: 74, currency: 'usd' }, { value: 89, currency: 'gbp' }, { value: 24, currency: 'USD' }], 'value'))
      .toEqual({ gbp: 148, usd: 98 });
  });

  it('stats: the split figure once the database provides it, else the single figure as GBP', () => {
    expect(statByCurrency({ mrr: 148 }, 'mrr')).toEqual({ gbp: 148 });
    expect(statByCurrency({ mrr: 222, mrr_by_currency: { gbp: 148, USD: 74 } }, 'mrr')).toEqual({ gbp: 148, usd: 74 });
    expect(statByCurrency({}, 'mrr')).toEqual({ gbp: 0 });
  });

  it('formats each currency in its own style, side by side, GBP first; no combined total', () => {
    expect(fmtMoney(74, 'usd', 2)).toBe('$74.00');
    expect(fmtMoney(59, 'gbp', 2)).toBe('£59.00');
    expect(fmtMoneyByCurrency({ gbp: 148 })).toBe('£148');
    expect(fmtMoneyByCurrency({ usd: 74, gbp: 148 })).toBe('£148 and $74');
    expect(fmtMoneyByCurrency({ gbp: 0, usd: 74 })).toBe('£0 and $74');
    expect(fmtMoneyByCurrency({})).toBe('£0');
    expect(currencyOrder(['usd', 'gbp', 'eur', 'usd'])).toEqual(['gbp', 'eur', 'usd']);
  });
});

describe('MRR page', () => {
  it('today (no currency in the database): exactly as before, all GBP', async () => {
    const r = await metricById('mrr')!.load(createSources(rpc({ mrr: 148, arr: 1776, active_subscriptions: 2 }, [sub('professional', 59), sub('enterprise', 89)])), 30);
    const m = r.views.management!;
    expect(m.headlines[0]).toMatchObject({ label: 'Monthly recurring revenue', value: '£148' });
    expect(m.tables![0].rows.map((x) => [x.plan, x.mrr_text, x.share])).toEqual([['Solo', '£0.00', '0.0%'], ['Business', '£59.00', '39.9%'], ['Scale', '£89.00', '60.1%']]);
    expect(m.charts![0].series).toEqual([{ key: 'mrr', label: 'MRR (£)' }]);
    expect(m.notes!.join(' ')).not.toContain('never added together');
  });

  it('with USD rows: GBP and USD shown separately, shares within each currency, never one total', async () => {
    const stats = { mrr: 222, arr: 2664, active_subscriptions: 3, mrr_by_currency: { gbp: 148, usd: 74 }, arr_by_currency: { gbp: 1776, usd: 888 } };
    const r = await metricById('mrr')!.load(createSources(rpc(stats, [sub('professional', 59), sub('enterprise', 89), sub('professional', 74, 'usd')])), 30);
    const m = r.views.management!;
    expect(m.headlines[0].value).toBe('£148 and $74');
    expect(m.headlines.find((h) => h.label === 'Annual recurring revenue')!.value).toBe('£1,776 and $888');
    const rows = m.tables![0].rows.map((x) => [x.plan, x.mrr_text, x.share]);
    expect(rows).toEqual([
      ['Solo (GBP)', '£0.00', '0.0%'], ['Business (GBP)', '£59.00', '39.9%'], ['Scale (GBP)', '£89.00', '60.1%'],
      ['Business (USD)', '$74.00', '100.0%'],
    ]);
    // the chart has one series per currency; no bar adds pounds to dollars
    const chart = m.charts![0];
    expect(chart.series).toEqual([{ key: 'mrr_gbp', label: 'MRR (£)' }, { key: 'mrr_usd', label: 'MRR ($)' }]);
    expect(chart.data.find((d) => d.plan === 'Business')).toEqual({ plan: 'Business', mrr_gbp: 59, mrr_usd: 74 });
    expect(JSON.stringify(m)).not.toMatch(/£222|\$222|£133|£163/); // 148+74, 59+74, 89+74
    expect(m.notes!.join(' ')).toContain('never added together');
  });

  it('a USD row without split stats is never added to the GBP total', async () => {
    const r = await metricById('mrr')!.load(createSources(rpc({ mrr: 148, active_subscriptions: 3 }, [sub('professional', 59), sub('enterprise', 89), sub('starter', 24, 'usd')])), 30);
    const rows = r.views.management!.tables![0].rows;
    expect(rows.find((x) => x.plan === 'Solo (USD)')).toMatchObject({ mrr_text: '$24.00' });
    expect(rows.find((x) => x.plan === 'Solo (GBP)')).toMatchObject({ mrr_text: '£0.00' });
    expect(r.views.management!.headlines[0].value).toBe('£148');
  });
});

// Euro prices (dormant today): an EUR row is kept apart from GBP and USD, in € and en-IE style, never added to them.
describe('euro rows', () => {
  it('helpers: eur is its own currency, formatted €69.00 / €1,040; three currencies listed side by side', () => {
    expect(rowCurrency({ currency: 'EUR' })).toBe('eur');
    expect(sumByCurrency([{ value: 59 }, { value: 69, currency: 'eur' }, { value: 74, currency: 'usd' }, { value: 22, currency: 'EUR' }], 'value')).toEqual({ gbp: 59, eur: 91, usd: 74 });
    expect([fmtMoney(69, 'eur', 2), fmtMoney(1040, 'eur')]).toEqual(['€69.00', '€1,040']);
    expect(fmtMoneyByCurrency({ eur: 69, gbp: 148 })).toBe('£148 and €69');
    expect(fmtMoneyByCurrency({ usd: 74, eur: 69, gbp: 148 })).toBe('£148, €69 and $74');
    expect(statByCurrency({ mrr: 291, mrr_by_currency: { gbp: 148, usd: 74, EUR: 69 } }, 'mrr')).toEqual({ gbp: 148, usd: 74, eur: 69 });
    expect(currencySymbol('eur')).toBe('€');
  });

  it('MRR page: GBP, EUR and USD shown separately, one chart series each, never one total', async () => {
    const stats = { mrr: 291, active_subscriptions: 4, mrr_by_currency: { gbp: 148, usd: 74, eur: 69 }, arr_by_currency: { gbp: 1776, usd: 888, eur: 828 } };
    const r = await metricById('mrr')!.load(createSources(rpc(stats, [sub('professional', 59), sub('enterprise', 89), sub('professional', 74, 'usd'), sub('professional', 69, 'eur')])), 30);
    const m = r.views.management!;
    expect(m.headlines[0].value).toBe('£148, €69 and $74');
    expect(m.tables![0].rows.find((x) => x.plan === 'Business (EUR)')).toMatchObject({ mrr_text: '€69.00', share: '100.0%' });
    expect(m.charts![0].series).toEqual([{ key: 'mrr_gbp', label: 'MRR (£)' }, { key: 'mrr_eur', label: 'MRR (€)' }, { key: 'mrr_usd', label: 'MRR ($)' }]);
    expect(JSON.stringify(m)).not.toMatch(/£291|€291|\$291|£128|£217/); // 148+74+69, 59+69, 148+69
  });
});
