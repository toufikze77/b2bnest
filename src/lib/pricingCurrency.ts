/**
 * Pricing currency (US dollar prices, docs/phase11b). Everything here only matters once USD_PRICING_ENABLED
 * (src/lib/plans.ts) is on; while it is off the Pricing page shows pounds exactly as before.
 *
 * The visitor's default comes from their browser only: a US language region (navigator.language "en-US") or a time zone
 * starting "America/" gives US dollars, anything else pounds. No IP lookup, no third-party call, no cookie. A choice the
 * visitor makes is remembered in localStorage, which can throw (private mode, blocked storage) or come back empty.
 */
import { PLANS, type Plan } from '@/lib/plans';

export type PriceCurrency = 'gbp' | 'usd';
export const isPriceCurrency = (v: unknown): v is PriceCurrency => v === 'gbp' || v === 'usd';
export const CURRENCY_STORAGE_KEY = 'b2bnest.pricingCurrency';

/** The region part of a language tag ("en-US" → "US"), or null. */
export function languageRegion(tag: string | null | undefined): string | null {
  if (!tag) return null;
  try {
    const region = new Intl.Locale(tag).region;
    if (region) return region.toUpperCase();
  } catch { /* not a valid tag: fall back to splitting it */ }
  const parts = tag.split(/[-_]/);
  return parts.length > 1 && /^[A-Za-z]{2}$/.test(parts[1]) ? parts[1].toUpperCase() : null;
}

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    return '';
  }
}

/** USD for a US language region or an "America/" time zone; GBP for everything else. */
export function defaultCurrencyFromBrowser(
  language: string | null | undefined = typeof navigator !== 'undefined' ? navigator.language : null,
  timeZone: string | null | undefined = browserTimeZone(),
): PriceCurrency {
  if (languageRegion(language) === 'US') return 'usd';
  if ((timeZone ?? '').startsWith('America/')) return 'usd';
  return 'gbp';
}

/** The visitor's remembered choice, or null when there is none or storage can't be read. */
export function readStoredCurrency(): PriceCurrency | null {
  try {
    const v = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
    return isPriceCurrency(v) ? v : null;
  } catch {
    return null;
  }
}

/** Remember the visitor's choice. Storage failures are ignored: the choice still applies on this page. */
export function storeCurrency(currency: PriceCurrency): void {
  try {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, currency);
  } catch { /* storage blocked or full */ }
}

/** The currency the Pricing page opens in: the remembered choice, else the browser default. */
export const initialCurrency = (): PriceCurrency => readStoredCurrency() ?? defaultCurrencyFromBrowser();

/** A plan's price in whole units of the currency. */
export const planPrice = (plan: Pick<Plan, 'monthly' | 'annual' | 'usdMonthly' | 'usdAnnual'>, currency: PriceCurrency, annual: boolean): number =>
  currency === 'usd' ? (annual ? plan.usdAnnual : plan.usdMonthly) : (annual ? plan.annual : plan.monthly);

/** "£19", "£590", "$24", "$1,140" (en-GB for pounds, en-US for dollars). */
export const formatPlanPrice = (amount: number, currency: PriceCurrency): string =>
  new Intl.NumberFormat(currency === 'usd' ? 'en-US' : 'en-GB', {
    style: 'currency', currency: currency.toUpperCase(), minimumFractionDigits: 0, maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);

/**
 * An amount in the currency's smallest unit (pence / cents) as "£59.00" or "$74.00". Pounds keep exactly the format the
 * billing screens have always used; any other currency is formatted with Intl.
 */
export const moneyText = (minor: number, currency: string | null | undefined = 'gbp'): string => {
  const c = (currency || 'gbp').toLowerCase();
  if (c === 'gbp') return `£${(minor / 100).toFixed(2)}`;
  try {
    return new Intl.NumberFormat(c === 'usd' ? 'en-US' : 'en-GB', { style: 'currency', currency: c.toUpperCase(), minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(minor / 100);
  } catch {
    return `${(minor / 100).toFixed(2)} ${c.toUpperCase()}`;
  }
};

export const CURRENCY_NAME: Record<PriceCurrency, string> = { gbp: 'pounds', usd: 'US dollars' };
/** "Your account is billed in pounds." */
export const billedInText = (currency: PriceCurrency) => `Your account is billed in ${CURRENCY_NAME[currency]}.`;
/** Shown under the prices once USD pricing is on. Deliberately not "VAT" or "sales tax". */
export const TAX_NOTE = 'Prices exclude any tax that applies.';

const joinAnd = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** Every plan's monthly price in this currency, from the catalogue: ["£19", "£59", "£89"] / ["$24", "$74", "$114"]. */
export const monthlyPrices = (currency: PriceCurrency): string[] =>
  PLANS.map((p) => formatPlanPrice(planPrice(p, currency, false), currency));

/**
 * The answer to "Which currency can I pay in?", shared by the homepage FAQ (and its JSON-LD), the Pricing page FAQ and
 * the Help FAQ for US companies. Amounts come from the plan catalogue (src/lib/plans.ts). Deliberately no "VAT" or
 * "sales tax", and nothing about conversion.
 */
export const CURRENCY_FAQ_ANSWER = (() => {
  const gbp = monthlyPrices('gbp');
  const named = joinAnd(PLANS.map((p, i) => (i === 0 ? `${p.name} is ${gbp[i]}` : `${p.name} ${gbp[i]}`)));
  return `You can pay in pounds (GBP) or US dollars (USD). ${named} a month, or ${joinAnd(monthlyPrices('usd'))} a month in US dollars. ` +
    `Paying annually gives you 2 months free. You choose the currency on the Pricing page, and your account stays in the currency it subscribes in. ${TAX_NOTE}`;
})();
