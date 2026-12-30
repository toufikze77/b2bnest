/**
 * Pricing currency (US dollar and euro prices, docs/phase11b). Each extra currency only matters once its switch in
 * src/lib/plans.ts is on (USD_PRICING_ENABLED, EUR_PRICING_ENABLED); while a switch is off that currency is never shown,
 * offered or remembered, and the Pricing page looks exactly as it did before.
 *
 * The visitor's default comes from their browser only: a US language region (navigator.language "en-US") or a time zone
 * starting "America/" gives US dollars; once euros are on, an EU or EEA language region ("de-DE", "fr-FR", "en-IE")
 * gives euros; anything else pounds. No IP lookup, no third-party call, no cookie. A choice the visitor makes is
 * remembered in localStorage, which can throw (private mode, blocked storage) or come back empty.
 */
import { EUR_PRICING_ENABLED, PLANS, USD_PRICING_ENABLED, type Plan } from '@/lib/plans';

export type PriceCurrency = 'gbp' | 'usd' | 'eur';
export const isPriceCurrency = (v: unknown): v is PriceCurrency => v === 'gbp' || v === 'usd' || v === 'eur';
export const CURRENCY_STORAGE_KEY = 'b2bnest.pricingCurrency';

/** The currencies on sale now, in display order: pounds always, then each one whose switch is on. */
export const offeredCurrencies = (usdEnabled: boolean = USD_PRICING_ENABLED, eurEnabled: boolean = EUR_PRICING_ENABLED): PriceCurrency[] =>
  ['gbp', ...(usdEnabled ? ['usd' as const] : []), ...(eurEnabled ? ['eur' as const] : [])];
export const OFFERED_CURRENCIES: readonly PriceCurrency[] = offeredCurrencies();
export const isOfferedCurrency = (v: unknown): v is PriceCurrency => isPriceCurrency(v) && OFFERED_CURRENCIES.includes(v);

/** Label on the Pricing page's currency switch. */
export const CURRENCY_LABEL: Record<PriceCurrency, string> = { gbp: '£ GBP', usd: '$ USD', eur: '€ EUR' };

/** EU member states plus the EEA (Iceland, Liechtenstein, Norway), as ISO 3166 region codes. */
export const EU_EEA_REGIONS: ReadonlySet<string> = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL',
  'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO',
]);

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

/**
 * USD for a US language region or an "America/" time zone; EUR (only while euros are on) for an EU/EEA language region;
 * GBP for everything else.
 */
export function defaultCurrencyFromBrowser(
  language: string | null | undefined = typeof navigator !== 'undefined' ? navigator.language : null,
  timeZone: string | null | undefined = browserTimeZone(),
  eurEnabled: boolean = EUR_PRICING_ENABLED,
): PriceCurrency {
  const region = languageRegion(language);
  if (region === 'US') return 'usd';
  if (eurEnabled && region && EU_EEA_REGIONS.has(region)) return 'eur';
  if ((timeZone ?? '').startsWith('America/')) return 'usd';
  return 'gbp';
}

/** The visitor's remembered choice, or null when there is none, it is not on sale, or storage can't be read. */
export function readStoredCurrency(): PriceCurrency | null {
  try {
    const v = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
    return isOfferedCurrency(v) ? v : null;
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

/**
 * The currency the Pricing page opens in: the remembered choice, else the browser default. Without a browser (the
 * build-time prerender, src/prerender/entry.tsx) it is always pounds: Node reports navigator.language "en-US", and the
 * static page must show what a signed-out visitor sees in pounds.
 */
export const initialCurrency = (): PriceCurrency =>
  typeof window === 'undefined' ? 'gbp' : readStoredCurrency() ?? defaultCurrencyFromBrowser();

/** A plan's price in whole units of the currency. */
export const planPrice = (
  plan: Pick<Plan, 'monthly' | 'annual' | 'usdMonthly' | 'usdAnnual' | 'eurMonthly' | 'eurAnnual'>,
  currency: PriceCurrency,
  annual: boolean,
): number => {
  if (currency === 'usd') return annual ? plan.usdAnnual : plan.usdMonthly;
  if (currency === 'eur') return annual ? plan.eurAnnual : plan.eurMonthly;
  return annual ? plan.annual : plan.monthly;
};

/** The Intl locale for each currency: en-GB for £, en-US for $, en-IE for € ("€69", "€1,040"). */
const LOCALE: Record<string, string> = { gbp: 'en-GB', usd: 'en-US', eur: 'en-IE' };
const localeFor = (currency: string) => LOCALE[currency] ?? 'en-GB';

/** "£19", "£590", "$24", "$1,140", "€69", "€1,040". */
export const formatPlanPrice = (amount: number, currency: PriceCurrency): string =>
  new Intl.NumberFormat(localeFor(currency), {
    style: 'currency', currency: currency.toUpperCase(), minimumFractionDigits: 0, maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);

/**
 * An amount in the currency's smallest unit (pence / cents) as "£59.00", "$74.00" or "€69.00". Pounds keep exactly the
 * format the billing screens have always used; any other currency is formatted with Intl.
 */
export const moneyText = (minor: number, currency: string | null | undefined = 'gbp'): string => {
  const c = (currency || 'gbp').toLowerCase();
  if (c === 'gbp') return `£${(minor / 100).toFixed(2)}`;
  try {
    return new Intl.NumberFormat(localeFor(c), { style: 'currency', currency: c.toUpperCase(), minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(minor / 100);
  } catch {
    return `${(minor / 100).toFixed(2)} ${c.toUpperCase()}`;
  }
};

export const CURRENCY_NAME: Record<PriceCurrency, string> = { gbp: 'pounds', usd: 'US dollars', eur: 'euros' };
/** "Your account is billed in pounds." */
export const billedInText = (currency: PriceCurrency) => `Your account is billed in ${CURRENCY_NAME[currency]}.`;
/**
 * Shown under the prices in every currency. Deliberately not "VAT" or "sales tax": no tax is charged today (Stripe Tax
 * is off) and B2BNEST does not handle EU VAT or OSS yet, so the plain factual line is the same for £, $ and €.
 */
export const TAX_NOTE = 'Prices exclude any tax that applies.';

const joinAnd = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const joinOr = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`);
const withCode = (c: PriceCurrency) => `${CURRENCY_NAME[c]} (${c.toUpperCase()})`;

/** "pounds (GBP) or US dollars (USD)", "pounds (GBP), US dollars (USD) or euros (EUR)". */
export const payableCurrenciesText = (currencies: readonly PriceCurrency[] = OFFERED_CURRENCIES) => joinOr(currencies.map(withCode));
/** "pounds (GBP) and US dollars (USD)" (for "… only"). */
export const offeredCurrenciesAndText = (currencies: readonly PriceCurrency[] = OFFERED_CURRENCIES) => joinAnd(currencies.map(withCode));

/** Every plan's monthly price in this currency, from the catalogue: ["£19", "£59", "£89"] / ["$24", "$74", "$114"]. */
export const monthlyPrices = (currency: PriceCurrency): string[] =>
  PLANS.map((p) => formatPlanPrice(planPrice(p, currency, false), currency));

/**
 * The answer to "Which currency can I pay in?", shared by the homepage FAQ (and its JSON-LD), the Pricing page FAQ, the
 * Help FAQ for US companies and the help assistant. Amounts come from the plan catalogue (src/lib/plans.ts). Names only
 * the currencies on sale. Deliberately no "VAT" or "sales tax", and nothing about conversion.
 */
export const currencyFaqAnswer = (currencies: readonly PriceCurrency[] = OFFERED_CURRENCIES): string => {
  const gbp = monthlyPrices('gbp');
  const named = joinAnd(PLANS.map((p, i) => (i === 0 ? `${p.name} is ${gbp[i]}` : `${p.name} ${gbp[i]}`)));
  const others = currencies.filter((c) => c !== 'gbp').map((c) => `${joinAnd(monthlyPrices(c))} a month in ${CURRENCY_NAME[c]}`);
  const prices = others.length === 0 ? `${named} a month.`
    : others.length === 1 ? `${named} a month, or ${others[0]}.`
      : `${named} a month, ${others.slice(0, -1).join(', ')}, or ${others[others.length - 1]}.`;
  return `You can pay in ${payableCurrenciesText(currencies)}. ${prices} ` +
    `Paying annually gives you 2 months free. You choose the currency on the Pricing page, and your account stays in the currency it subscribes in. ${TAX_NOTE}`;
};
export const CURRENCY_FAQ_ANSWER = currencyFaqAnswer();

/** The line under the homepage plan cards, which always show pounds. */
export const homePricesNote = (currencies: readonly PriceCurrency[] = OFFERED_CURRENCIES): string => {
  const others = currencies.filter((c) => c !== 'gbp').map((c) => (c === 'usd' ? 'US dollar' : 'euro'));
  return others.length === 0 ? 'Prices in pounds (GBP).' : `Prices shown in pounds (GBP). ${joinAnd(others).replace(/^./, (x) => x.toUpperCase())} prices are on the Pricing page.`;
};
export const HOME_PRICES_NOTE = homePricesNote();
