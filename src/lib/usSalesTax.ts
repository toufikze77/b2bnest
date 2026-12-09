/**
 * US sales tax, first version: a table of STATE rates only, and the arithmetic to apply a rate to quotes and invoices.
 *
 * What this is NOT: a tax engine. B2BNEST shows an ESTIMATE. It never files, registers or advises, and it has no nexus,
 * product taxability or address lookup. Local (county, city, district) rates are typed in by the user; none is preloaded.
 *
 * Every rate below was read from the state's own revenue department (or, where noted, another official state source)
 * on the date in `lastReviewed`; the URL is in `source`. `confirmed: false` marks the rates that could not be read from
 * the state's revenue department itself (the PR lists them). Rates change: review this file at least once a year and
 * whenever a state announces a change, then update `lastReviewed`.
 *
 * `rate` is the state's own general rate in percent. Where every locality in the state must add a local part (Utah,
 * Virginia) the note says so, and the user enters that part as the local rate.
 */

export const US_SALES_TAX_TABLE_VERSION = 1;
/** The day every rate below was last checked against its source (ISO date). */
export const lastReviewed = '2026-12-09';

export const US_SALES_TAX_DISCLAIMER = 'Sales tax rates change and vary by location. Check with your state or a tax professional.';

export type UsStateCode =
  | 'AL' | 'AK' | 'AZ' | 'AR' | 'CA' | 'CO' | 'CT' | 'DE' | 'DC' | 'FL' | 'GA' | 'HI' | 'ID' | 'IL' | 'IN' | 'IA' | 'KS'
  | 'KY' | 'LA' | 'ME' | 'MD' | 'MA' | 'MI' | 'MN' | 'MS' | 'MO' | 'MT' | 'NE' | 'NV' | 'NH' | 'NJ' | 'NM' | 'NY' | 'NC'
  | 'ND' | 'OH' | 'OK' | 'OR' | 'PA' | 'RI' | 'SC' | 'SD' | 'TN' | 'TX' | 'UT' | 'VT' | 'VA' | 'WA' | 'WV' | 'WI' | 'WY';

export interface UsStateRate {
  code: UsStateCode;
  name: string;
  /** The state's general rate, percent. 0 where there is no statewide sales tax. */
  rate: number;
  /** Where the rate was read (official state source). */
  source: string;
  /** false: not read from the state's revenue department itself (see the note). */
  confirmed: boolean;
  note?: string;
}

const NO_STATE_TAX = 'No statewide sales tax. Some local areas may still charge one: enter it as the local rate.';

export const US_STATE_RATES: readonly UsStateRate[] = [
  { code: 'AL', name: 'Alabama', rate: 4, confirmed: true, source: 'https://www.revenue.alabama.gov/faqs/what-are-the-state-sales-tax-rates' },
  { code: 'AK', name: 'Alaska', rate: 0, confirmed: true, source: 'https://www.commerce.alaska.gov/web/dcra/OfficeoftheStateAssessor/AlaskaSalesTaxInformation', note: `${NO_STATE_TAX} Many Alaska boroughs and cities do. (Source: the State Assessor, Department of Commerce, Community, and Economic Development.)` },
  { code: 'AZ', name: 'Arizona', rate: 5.6, confirmed: true, source: 'https://azdor.gov/sites/default/files/document/TPT_RATETABLE_12012026.pdf', note: 'Arizona transaction privilege tax (TPT), retail rate. Counties and cities add their own.' },
  { code: 'AR', name: 'Arkansas', rate: 6.5, confirmed: true, source: 'https://www.dfa.arkansas.gov/office/taxes/excise-tax-administration/sales-use-tax/sales-use-tax-rates/state-sales-use-tax-rates/' },
  { code: 'CA', name: 'California', rate: 7.25, confirmed: true, source: 'https://cdtfa.ca.gov/taxes-and-fees/sales-use-tax-rates.htm', note: 'Statewide base rate (6% state, 1% local, 0.25% transportation). District taxes add more in many areas.' },
  { code: 'CO', name: 'Colorado', rate: 2.9, confirmed: true, source: 'https://tax.colorado.gov/sites/tax/files/documents/DR1002_2024.pdf' },
  { code: 'CT', name: 'Connecticut', rate: 6.35, confirmed: true, source: 'https://portal.ct.gov/drs/sales-tax/tax-information' },
  { code: 'DE', name: 'Delaware', rate: 0, confirmed: true, source: 'https://revenue.delaware.gov/doing-business-in-delaware/step-4-gross-receipts-taxes', note: 'No state or local sales tax. Delaware charges sellers a gross receipts tax instead, which is not added to invoices.' },
  { code: 'DC', name: 'District of Columbia', rate: 6, confirmed: true, source: 'https://otr.cfo.dc.gov/release/notice-oct-1-2025-tax-changes', note: 'General rate. The rise to 7% is postponed; 6% applies through 30 September 2027.' },
  { code: 'FL', name: 'Florida', rate: 6, confirmed: true, source: 'https://floridarevenue.com/taxes/taxesfees/Pages/discretionary.aspx', note: 'Most counties add a discretionary sales surtax.' },
  { code: 'GA', name: 'Georgia', rate: 4, confirmed: true, source: 'https://dor.georgia.gov/taxes/business-taxes/sales-use-tax/tax-rates' },
  { code: 'HI', name: 'Hawaii', rate: 4, confirmed: true, source: 'https://tax.hawaii.gov/geninfo/get/', note: 'Hawaii has a general excise tax (GET) on the business, not a sales tax. 4% is the retail rate; each county adds a 0.5% surcharge.' },
  { code: 'ID', name: 'Idaho', rate: 6, confirmed: true, source: 'https://tax.idaho.gov/taxes/sales-use/online-guide/' },
  { code: 'IL', name: 'Illinois', rate: 6.25, confirmed: true, source: 'https://tax.illinois.gov/research/taxinformation/sales/rot/pio-101.html', note: 'General merchandise rate.' },
  { code: 'IN', name: 'Indiana', rate: 7, confirmed: true, source: 'https://www.in.gov/dor/i-am-a/business-corp/sales-tax/' },
  { code: 'IA', name: 'Iowa', rate: 6, confirmed: true, source: 'https://revenue.iowa.gov/taxes/tax-guidance/sales-use-excise-tax/sales-use-tax-guide' },
  { code: 'KS', name: 'Kansas', rate: 6.5, confirmed: true, source: 'https://www.ksrevenue.gov/faqs-taxsales.html' },
  { code: 'KY', name: 'Kentucky', rate: 6, confirmed: true, source: 'https://revenue.ky.gov/Business/Sales-Use-Tax/Pages/default.aspx' },
  { code: 'LA', name: 'Louisiana', rate: 5, confirmed: true, source: 'https://revenue.louisiana.gov/tax-education-and-faqs/faqs/sales-tax-reform/what-is-the-state-sales-tax-rate/' },
  { code: 'ME', name: 'Maine', rate: 5.5, confirmed: true, source: 'https://www.maine.gov/revenue/taxes/sales-use-service-provider-tax/rates-due-dates' },
  { code: 'MD', name: 'Maryland', rate: 6, confirmed: true, source: 'https://www.marylandtaxes.gov/business/sales-use/index.php' },
  { code: 'MA', name: 'Massachusetts', rate: 6.25, confirmed: true, source: 'https://www.mass.gov/guides/sales-and-use-tax' },
  { code: 'MI', name: 'Michigan', rate: 6, confirmed: true, source: 'https://www.michigan.gov/taxes/business-taxes/sales-use-tax' },
  { code: 'MN', name: 'Minnesota', rate: 6.875, confirmed: true, source: 'https://www.revenue.state.mn.us/guide/taxes-and-rates' },
  { code: 'MS', name: 'Mississippi', rate: 7, confirmed: true, source: 'https://www.dor.ms.gov/business/sales-use-tax/mississippi-sales-and-use-taxes' },
  { code: 'MO', name: 'Missouri', rate: 4.225, confirmed: true, source: 'https://dor.mo.gov/taxation/business/tax-types/sales-use/' },
  { code: 'MT', name: 'Montana', rate: 0, confirmed: true, source: 'https://revenue.mt.gov/taxes/general-sales-tax', note: NO_STATE_TAX },
  { code: 'NE', name: 'Nebraska', rate: 5.5, confirmed: true, source: 'https://revenue.nebraska.gov/businesses/nebraska-sales-and-use-tax' },
  { code: 'NV', name: 'Nevada', rate: 6.85, confirmed: true, source: 'https://tax.nv.gov/wp-content/uploads/2024/12/Components-of-Sales-Tax.pdf', note: 'Minimum statewide rate. Many counties add more.' },
  { code: 'NH', name: 'New Hampshire', rate: 0, confirmed: true, source: 'https://www.revenue.nh.gov/faq/does-new-hampshire-have-sales-tax', note: 'No general sales tax. A separate meals and rooms (rentals) tax applies to restaurants, lodging and car rentals.' },
  { code: 'NJ', name: 'New Jersey', rate: 6.625, confirmed: true, source: 'https://www.nj.gov/treasury/taxation/salestax.shtml' },
  { code: 'NM', name: 'New Mexico', rate: 4.875, confirmed: true, source: 'https://www.tax.newmexico.gov/businesses/gross-receipts-overview/', note: 'New Mexico has a gross receipts tax, charged to the business. 4.875% is the state part; counties and cities add theirs.' },
  { code: 'NY', name: 'New York', rate: 4, confirmed: true, source: 'https://www.tax.ny.gov/bus/st/rates.htm' },
  { code: 'NC', name: 'North Carolina', rate: 4.75, confirmed: true, source: 'https://www.ncdor.gov/taxes-forms/sales-and-use-tax/sales-and-use-tax-rates/historical-total-general-state-local-and-transit-sales-and-use-tax-rates' },
  { code: 'ND', name: 'North Dakota', rate: 5, confirmed: true, source: 'https://www.tax.nd.gov/sales-and-use-tax' },
  { code: 'OH', name: 'Ohio', rate: 5.75, confirmed: true, source: 'https://tax.ohio.gov/help-center/faqs/sales-and-use-general-information/' },
  { code: 'OK', name: 'Oklahoma', rate: 4.5, confirmed: true, source: 'https://oklahoma.gov/tax/businesses/sales-use-tax.html' },
  { code: 'OR', name: 'Oregon', rate: 0, confirmed: true, source: 'https://www.oregon.gov/dor/programs/businesses/pages/sales-tax.aspx', note: 'No general sales tax.' },
  { code: 'PA', name: 'Pennsylvania', rate: 6, confirmed: true, source: 'https://www.pa.gov/agencies/revenue/resources/tax-rates', note: 'Allegheny County adds 1% and Philadelphia adds 2%.' },
  { code: 'RI', name: 'Rhode Island', rate: 7, confirmed: true, source: 'https://tax.ri.gov/tax-sections/sales-excise-taxes/sales-use-tax' },
  { code: 'SC', name: 'South Carolina', rate: 6, confirmed: true, source: 'https://dor.sc.gov/sales-use-tax-index/sales-tax' },
  { code: 'SD', name: 'South Dakota', rate: 4.2, confirmed: true, source: 'https://dor.sd.gov/businesses/taxes/sales-use-tax/' },
  { code: 'TN', name: 'Tennessee', rate: 7, confirmed: true, source: 'https://www.tn.gov/revenue/taxes/sales-and-use-tax.html' },
  { code: 'TX', name: 'Texas', rate: 6.25, confirmed: true, source: 'https://comptroller.texas.gov/taxes/sales/' },
  { code: 'UT', name: 'Utah', rate: 4.85, confirmed: true, source: 'https://files.tax.utah.gov/tax/salestax/rate/26q4combined.pdf', note: 'State part only. Every Utah locality adds at least 1.25% (statewide minimum 6.10%): enter it as the local rate.' },
  { code: 'VT', name: 'Vermont', rate: 6, confirmed: true, source: 'https://tax.vermont.gov/business/sales-and-use-tax' },
  { code: 'VA', name: 'Virginia', rate: 4.3, confirmed: true, source: 'https://www.tax.virginia.gov/sites/default/files/vatax-pdf/2026-763-instructions.pdf', note: 'State part only. Every Virginia locality adds at least 1% (5.3% in total), and some regions more: enter it as the local rate.' },
  { code: 'WA', name: 'Washington', rate: 6.5, confirmed: true, source: 'https://dor.wa.gov/taxes-rates/retail-sales-tax' },
  { code: 'WV', name: 'West Virginia', rate: 6, confirmed: true, source: 'https://tax.wv.gov/Documents/TSD/tsd413.pdf' },
  { code: 'WI', name: 'Wisconsin', rate: 5, confirmed: true, source: 'https://www.revenue.wi.gov/DOR%20Publications/pb204.pdf' },
  { code: 'WY', name: 'Wyoming', rate: 4, confirmed: false, source: 'https://wyoleg.gov/Databook/Historical/2025%20Data%20Book.pdf', note: 'Read from the Wyoming Legislature (W.S. 39-15-104), not from the Department of Revenue, whose pages did not state the rate.' },
];

const BY_CODE = new Map(US_STATE_RATES.map((s) => [s.code, s]));

export const isUsStateCode = (v: unknown): v is UsStateCode => typeof v === 'string' && BY_CODE.has(v as UsStateCode);
export const usState = (code: string | null | undefined): UsStateRate | undefined => (code ? BY_CODE.get(code as UsStateCode) : undefined);

/** The highest local rate the app accepts (percent). Above this is almost certainly a typing mistake. */
export const MAX_LOCAL_RATE = 15;

/** A local rate typed by the user: a number from 0 to MAX_LOCAL_RATE with up to 3 decimals, else null. */
export function parseLocalRate(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined || input === '') return 0;
  const s = String(input).trim();
  if (!/^\d{1,2}(\.\d{1,3})?$/.test(s)) return null;
  const n = Number(s);
  return n >= 0 && n <= MAX_LOCAL_RATE ? n : null;
}

/** State rate plus the local rate, in percent, to 3 decimals (e.g. TX 6.25 + 2 = 8.25). Unknown state: the local rate. */
export function combinedRate(state: string | null | undefined, localRate: number | null | undefined): number {
  const st = usState(state);
  if (!st) return 0; // no state chosen: nothing to estimate
  const s = st.rate;
  const l = Number.isFinite(localRate as number) ? Math.max(0, Number(localRate)) : 0;
  return Math.round((s + l) * 1000) / 1000;
}

// ---------------------------------------------------------------------------------------------------------------------
// Arithmetic. Everything in cents (integers): no floating-point sums. Tax is rounded half up to the cent PER LINE when a
// line has its own rate, and once on the taxable total when the whole document uses one rate.
// ---------------------------------------------------------------------------------------------------------------------

export const toCents = (amount: number): number => (Number.isFinite(amount) ? Math.round(amount * 100 + Number.EPSILON * Math.sign(amount)) : 0);
export const fromCents = (cents: number): number => cents / 100;

/** amountCents x rate%, rounded half up (away from zero) to the cent. */
export function taxCents(amountCents: number, ratePercent: number): number {
  if (!Number.isFinite(amountCents) || !Number.isFinite(ratePercent) || ratePercent <= 0) return 0;
  const exact = (amountCents * ratePercent) / 100;
  return Math.sign(exact) * Math.round(Math.abs(exact) + 1e-9);
}

export interface SalesTaxLineIn {
  quantity: number;
  rate: number;
  /** This line's own tax rate (percent), overriding the document rate. null/undefined: the document rate applies. */
  taxRate?: number | null;
}

export interface SalesTaxLineOut { net: number; taxRate: number; tax: number; gross: number }
export interface SalesTaxTotals {
  lines: SalesTaxLineOut[];
  subtotal: number;
  tax: number;
  total: number;
  /** One rate for the whole document (no line overrides) or 'mixed'. */
  mode: 'document' | 'mixed';
}

/** Line net in cents: quantity x unit price, rounded to the cent. */
export const lineNetCents = (quantity: number, unit: number) => {
  const q = Number(quantity); const u = Number(unit);
  return Number.isFinite(q) && Number.isFinite(u) ? Math.round(q * u * 100 + Number.EPSILON) : 0;
};

/**
 * Totals for a quote or invoice. With no line override the tax is the document rate on the subtotal, rounded once.
 * With any override each line's tax is rounded to the cent and the line taxes are summed. Results in dollars (2 dp).
 */
export function calculateSalesTax(lines: SalesTaxLineIn[], documentRate: number): SalesTaxTotals {
  const docRate = Number.isFinite(documentRate) && documentRate > 0 ? documentRate : 0;
  const hasOverride = lines.some((l) => l.taxRate !== null && l.taxRate !== undefined && Number.isFinite(l.taxRate));
  const nets = lines.map((l) => lineNetCents(l.quantity, l.rate));
  const rates = lines.map((l) => (hasOverride && l.taxRate !== null && l.taxRate !== undefined && Number.isFinite(l.taxRate) ? Math.max(0, Number(l.taxRate)) : docRate));
  const lineTax = nets.map((n, i) => taxCents(n, rates[i]));
  const subtotal = nets.reduce((a, b) => a + b, 0);
  const tax = hasOverride ? lineTax.reduce((a, b) => a + b, 0) : taxCents(subtotal, docRate);
  return {
    lines: nets.map((n, i) => ({ net: fromCents(n), taxRate: rates[i], tax: fromCents(lineTax[i]), gross: fromCents(n + lineTax[i]) })),
    subtotal: fromCents(subtotal),
    tax: fromCents(tax),
    total: fromCents(subtotal + tax),
    mode: hasOverride ? 'mixed' : 'document',
  };
}

/** Sales tax collected per calendar month (YYYY-MM), from saved documents. An estimate: no return is prepared. */
export function salesTaxByMonth(docs: { date: string | null | undefined; tax: number | null | undefined; currency?: string | null }[]) {
  const out = new Map<string, Map<string, number>>();
  for (const d of docs) {
    const month = typeof d.date === 'string' && /^\d{4}-\d{2}/.test(d.date) ? d.date.slice(0, 7) : null;
    const tax = toCents(Number(d.tax ?? 0));
    if (!month || !tax) continue;
    const cur = (d.currency || '').trim().toUpperCase();
    const m = out.get(month) ?? new Map<string, number>();
    m.set(cur, (m.get(cur) ?? 0) + tax);
    out.set(month, m);
  }
  return [...out.entries()].sort(([a], [b]) => b.localeCompare(a))
    .map(([month, m]) => ({ month, totals: [...m.entries()].map(([currency, cents]) => ({ currency, amount: fromCents(cents) })) }));
}
