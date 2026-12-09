// GENERATED COPY of the state rates in src/lib/usSalesTax.ts (docs/region-followup/README.md), for the Edge Functions,
// which are deployed on their own and cannot import from src/. Do not edit by hand: change src/lib/usSalesTax.ts, then
// regenerate (see the README). src/test/usSalesTaxCopy.test.ts fails if the two differ.

export const US_SALES_TAX_TABLE_VERSION = 1;
export const lastReviewed = "2026-12-09";
export const US_SALES_TAX_DISCLAIMER = "Sales tax rates change and vary by location. Check with your state or a tax professional.";

export interface UsStateRateCopy { code: string; name: string; rate: number; confirmed: boolean; note?: string }

export const US_STATE_RATES: readonly UsStateRateCopy[] = [
  { code: "AL", name: "Alabama", rate: 4, confirmed: true },
  { code: "AK", name: "Alaska", rate: 0, confirmed: true, note: "No statewide sales tax. Some local areas may still charge one: enter it as the local rate. Many Alaska boroughs and cities do. (Source: the State Assessor, Department of Commerce, Community, and Economic Development.)" },
  { code: "AZ", name: "Arizona", rate: 5.6, confirmed: true, note: "Arizona transaction privilege tax (TPT), retail rate. Counties and cities add their own." },
  { code: "AR", name: "Arkansas", rate: 6.5, confirmed: true },
  { code: "CA", name: "California", rate: 7.25, confirmed: true, note: "Statewide base rate (6% state, 1% local, 0.25% transportation). District taxes add more in many areas." },
  { code: "CO", name: "Colorado", rate: 2.9, confirmed: true },
  { code: "CT", name: "Connecticut", rate: 6.35, confirmed: true },
  { code: "DE", name: "Delaware", rate: 0, confirmed: true, note: "No state or local sales tax. Delaware charges sellers a gross receipts tax instead, which is not added to invoices." },
  { code: "DC", name: "District of Columbia", rate: 6, confirmed: true, note: "General rate. The rise to 7% is postponed; 6% applies through 30 September 2027." },
  { code: "FL", name: "Florida", rate: 6, confirmed: true, note: "Most counties add a discretionary sales surtax." },
  { code: "GA", name: "Georgia", rate: 4, confirmed: true },
  { code: "HI", name: "Hawaii", rate: 4, confirmed: true, note: "Hawaii has a general excise tax (GET) on the business, not a sales tax. 4% is the retail rate; each county adds a 0.5% surcharge." },
  { code: "ID", name: "Idaho", rate: 6, confirmed: true },
  { code: "IL", name: "Illinois", rate: 6.25, confirmed: true, note: "General merchandise rate." },
  { code: "IN", name: "Indiana", rate: 7, confirmed: true },
  { code: "IA", name: "Iowa", rate: 6, confirmed: true },
  { code: "KS", name: "Kansas", rate: 6.5, confirmed: true },
  { code: "KY", name: "Kentucky", rate: 6, confirmed: true },
  { code: "LA", name: "Louisiana", rate: 5, confirmed: true },
  { code: "ME", name: "Maine", rate: 5.5, confirmed: true },
  { code: "MD", name: "Maryland", rate: 6, confirmed: true },
  { code: "MA", name: "Massachusetts", rate: 6.25, confirmed: true },
  { code: "MI", name: "Michigan", rate: 6, confirmed: true },
  { code: "MN", name: "Minnesota", rate: 6.875, confirmed: true },
  { code: "MS", name: "Mississippi", rate: 7, confirmed: true },
  { code: "MO", name: "Missouri", rate: 4.225, confirmed: true },
  { code: "MT", name: "Montana", rate: 0, confirmed: true, note: "No statewide sales tax. Some local areas may still charge one: enter it as the local rate." },
  { code: "NE", name: "Nebraska", rate: 5.5, confirmed: true },
  { code: "NV", name: "Nevada", rate: 6.85, confirmed: true, note: "Minimum statewide rate. Many counties add more." },
  { code: "NH", name: "New Hampshire", rate: 0, confirmed: true, note: "No general sales tax. A separate meals and rooms (rentals) tax applies to restaurants, lodging and car rentals." },
  { code: "NJ", name: "New Jersey", rate: 6.625, confirmed: true },
  { code: "NM", name: "New Mexico", rate: 4.875, confirmed: true, note: "New Mexico has a gross receipts tax, charged to the business. 4.875% is the state part; counties and cities add theirs." },
  { code: "NY", name: "New York", rate: 4, confirmed: true },
  { code: "NC", name: "North Carolina", rate: 4.75, confirmed: true },
  { code: "ND", name: "North Dakota", rate: 5, confirmed: true },
  { code: "OH", name: "Ohio", rate: 5.75, confirmed: true },
  { code: "OK", name: "Oklahoma", rate: 4.5, confirmed: true },
  { code: "OR", name: "Oregon", rate: 0, confirmed: true, note: "No general sales tax." },
  { code: "PA", name: "Pennsylvania", rate: 6, confirmed: true, note: "Allegheny County adds 1% and Philadelphia adds 2%." },
  { code: "RI", name: "Rhode Island", rate: 7, confirmed: true },
  { code: "SC", name: "South Carolina", rate: 6, confirmed: true },
  { code: "SD", name: "South Dakota", rate: 4.2, confirmed: true },
  { code: "TN", name: "Tennessee", rate: 7, confirmed: true },
  { code: "TX", name: "Texas", rate: 6.25, confirmed: true },
  { code: "UT", name: "Utah", rate: 4.85, confirmed: true, note: "State part only. Every Utah locality adds at least 1.25% (statewide minimum 6.10%): enter it as the local rate." },
  { code: "VT", name: "Vermont", rate: 6, confirmed: true },
  { code: "VA", name: "Virginia", rate: 4.3, confirmed: true, note: "State part only. Every Virginia locality adds at least 1% (5.3% in total), and some regions more: enter it as the local rate." },
  { code: "WA", name: "Washington", rate: 6.5, confirmed: true },
  { code: "WV", name: "West Virginia", rate: 6, confirmed: true },
  { code: "WI", name: "Wisconsin", rate: 5, confirmed: true },
  { code: "WY", name: "Wyoming", rate: 4, confirmed: false, note: "Read from the Wyoming Legislature (W.S. 39-15-104), not from the Department of Revenue, whose pages did not state the rate." },
];

export const usStateRate = (code: string | null | undefined): UsStateRateCopy | undefined =>
  code ? US_STATE_RATES.find((s) => s.code === code) : undefined;
