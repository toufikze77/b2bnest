/**
 * The organisation's region (docs/us-region/README.md): which country's tax content a company sees.
 *   GB    - VAT, HMRC (sandbox only) and GOV.UK content, as before.
 *   US    - US sales tax (an estimate from src/lib/usSalesTax.ts) and US content.
 *   OTHER - neutral: a manual tax rate, no UK- or US-specific content.
 * A company with no saved choice is GB: that is how every existing company behaves today, so nobody is switched.
 */
import { isUsStateCode, parseLocalRate, type UsStateCode } from '@/lib/usSalesTax';

export type CountryCode = 'GB' | 'US' | 'OTHER';
export const COUNTRY_CODES: readonly CountryCode[] = ['GB', 'US', 'OTHER'];
export const DEFAULT_COUNTRY: CountryCode = 'GB';

export const COUNTRY_LABELS: Record<CountryCode, string> = {
  GB: 'United Kingdom',
  US: 'United States',
  OTHER: 'Another country',
};

export const isCountryCode = (v: unknown): v is CountryCode => typeof v === 'string' && (COUNTRY_CODES as readonly string[]).includes(v);

/** Default currency and number format for a region (only a default: the account and each document can still choose). */
export const REGION_DEFAULTS: Record<CountryCode, { currency: string; locale: string }> = {
  GB: { currency: 'GBP', locale: 'en-GB' },
  US: { currency: 'USD', locale: 'en-US' },
  OTHER: { currency: '', locale: 'en-GB' },
};

export interface RegionSettings {
  country: CountryCode;
  usState: UsStateCode | null;
  /** Local (county/city/district) rate typed by the user, percent. */
  usLocalRate: number;
  /** Pre-fill new quotes and invoices with the state + local rate. */
  salesTaxDefault: boolean;
  /** false: the company never chose (the GB default applies). */
  isSet: boolean;
  /** The caller may change it (owner or admin, not view only). */
  canManage: boolean;
}

export const DEFAULT_REGION: RegionSettings = {
  country: DEFAULT_COUNTRY, usState: null, usLocalRate: 0, salesTaxDefault: true, isSet: false, canManage: false,
};

/** What organization_region_get returns, read defensively: anything unexpected falls back to the GB default. */
export function regionFromRpc(data: unknown): RegionSettings {
  if (!data || typeof data !== 'object') return DEFAULT_REGION;
  const d = data as Record<string, unknown>;
  const country = isCountryCode(d.country_code) ? d.country_code : DEFAULT_COUNTRY;
  const local = parseLocalRate(d.us_local_rate as number | string | null | undefined);
  return {
    country,
    usState: country === 'US' && isUsStateCode(d.us_state) ? d.us_state : null,
    usLocalRate: country === 'US' && local !== null ? local : 0,
    salesTaxDefault: d.sales_tax_default !== false,
    isSet: d.is_set === true,
    canManage: d.can_manage === true,
  };
}

/** The friendly words for the database's refusal codes. */
export function regionErrorMessage(err: { message?: string; code?: string } | null | undefined): string {
  const m = err?.message ?? '';
  if (/REGION_NOT_ALLOWED/.test(m)) return 'Only an owner or admin of this company can change its country.';
  if (/REGION_BAD_REQUEST/.test(m)) return 'Check the country, state and local rate, then try again.';
  if (/demo account/i.test(m)) return 'This is a demo account. It is view only.';
  if (isMissingRegionRpc(err)) return 'Choosing a country needs a database update that has not been applied yet.';
  return 'The country could not be saved. Please try again.';
}

/** Before docs/us-region/proposal.sql is applied the two functions do not exist. */
export const isMissingRegionRpc = (err: { message?: string; code?: string } | null | undefined) =>
  !!err && (err.code === 'PGRST202' || err.code === '42883' || /organization_region_(get|set)/.test(err.message ?? '') && /(not find|does not exist)/i.test(err.message ?? ''));

/**
 * UK content (docs/us-region/README.md): shown to signed-out visitors and to companies based in the UK; hidden for
 * companies set to US or Other. The set-up checklist has a US version and is hidden for Other.
 */
export const UK_ONLY_TOOLS: readonly string[] = ['hmrc-integration', 'cost-calculator', 'compliance'];
export function toolShownForRegion(id: string, region: { showUkContent: boolean; isUS: boolean }): boolean {
  if (region.showUkContent) return true;
  if (UK_ONLY_TOOLS.includes(id)) return false;
  if (id === 'setup-checklist') return region.isUS;
  return true;
}

/**
 * docs/region-followup: the currency reports, expenses, dashboard widgets and CSVs use. A UK company, or no company,
 * keeps today's account currency (Settings) unchanged. A US company is always USD. An other-country company uses the
 * account currency it chose, else its region default (none: plain numbers). Amounts are never converted.
 */
export function companyCurrency(region: { organizationId: string | null; isUS: boolean; isOther: boolean; defaultCurrency: string }, accountCurrency: string): string {
  const account = (accountCurrency || '').trim().toUpperCase();
  if (!region.organizationId) return account;
  if (region.isUS) return 'USD';
  if (region.isOther) return account || (region.defaultCurrency || '').trim().toUpperCase();
  return account;
}

/**
 * docs/region-followup: expenses have no currency column, so an expense typed in while the account was in GBP is now
 * shown as the same number in the company currency. Shown only to a non-UK company whose currency isn't GBP.
 */
export function storedExpensesNote(region: { organizationId: string | null; isUS: boolean; isOther: boolean }, currency: string): string | null {
  if (!region.organizationId || !(region.isUS || region.isOther)) return null;
  const cur = (currency || '').trim().toUpperCase();
  if (!cur || cur === 'GBP') return null;
  return `Expenses don't store a currency. Any expense entered while your currency was pounds (GBP) is shown as the same number in ${cur}; nothing is converted. Edit it if the amount needs changing.`;
}
