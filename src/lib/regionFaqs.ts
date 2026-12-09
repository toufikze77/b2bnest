// docs/region-followup: the Help page and the Knowledge base follow the company's country. UK companies (and visitors
// with no company) see the UK answers exactly as before; HMRC answers are hidden for companies set to the US or Other.
// The US answers are shown to US companies and to signed-out visitors.
import { lastReviewed, US_SALES_TAX_DISCLAIMER } from '@/lib/usSalesTax';

export interface Faq { question: string; answer: string }

const HMRC_INTEGRATION_TAIL = ', plus HMRC from its own page';

export const US_FAQS: Faq[] = [
  {
    question: 'Is the US sales tax in B2BNEST exact? (US)',
    answer: `No, it is an estimate. It uses the state's general rate from a table B2BNEST keeps (last reviewed ${lastReviewed}), plus any local rate you type in. B2BNEST does not look up rates by address, and it does not decide where you must collect tax or which items are taxable. ${US_SALES_TAX_DISCLAIMER}`,
  },
  {
    question: 'How do I set my state and local sales tax rate? (US)',
    answer: "An owner or admin opens Settings → Country & tax, chooses United States and the state, and can type the local (county or city) rate. With \"Apply this rate to new invoices and quotes\" ticked, new documents start with that rate. You can change the rate on any invoice or quote, or on a single line (for example 0 for an exempt item).",
  },
  {
    question: 'Can B2BNEST file or pay my sales tax? (US)',
    answer: "No. B2BNEST does not file returns, register you with a state or pay tax for you, and it does not give tax advice. Finance shows \"Sales tax collected (estimate)\" by month to help you prepare your own return or give the figures to your accountant.",
  },
  {
    question: 'What is the US set-up checklist? (US)',
    answer: "For a company set to the United States, Business Tools → Business Setup Checklist lists the usual steps for a sole proprietor or an LLC: choose a structure, register with your state, get an EIN from the IRS, get a state sales tax permit if you need one, open a business bank account and keep records. It links to IRS.gov, SBA.gov and your state's revenue page. It is general guidance, not legal or tax advice.",
  },
  {
    question: 'Are B2BNEST plans priced in US dollars?',
    answer: 'Not yet. B2BNEST plans are billed in GBP (£) wherever your company is based. Your bank or card provider may convert the amount and charge its own fee.',
  },
];

const isHmrcFaq = (f: Faq) => /\bHMRC\b/.test(f.question);

/**
 * The Help FAQs for a company's region. `showUkContent` (UK company or no company): the list is returned unchanged,
 * plus the US answers for visitors with no company. US / Other: no HMRC answers and no HMRC in the integrations answer;
 * US companies also get the US answers.
 */
export function faqsForRegion(faqs: Faq[], region: { showUkContent: boolean; isUS: boolean; organizationId: string | null }): Faq[] {
  if (region.showUkContent) return region.organizationId ? faqs : [...faqs, ...US_FAQS];
  const local = faqs.filter((f) => !isHmrcFaq(f)).map((f) => (f.answer.includes(HMRC_INTEGRATION_TAIL) ? { ...f, answer: f.answer.replace(HMRC_INTEGRATION_TAIL, '') } : f));
  return region.isUS ? [...local, ...US_FAQS] : local;
}

/** The plain line shown next to prices to anyone who may not expect pounds (docs/region-followup). */
export const GBP_BILLING_NOTE = 'Plans are billed in GBP (£).';

/**
 * Show GBP_BILLING_NOTE? Not to a UK company (what they see today is unchanged). Yes to a company set to the US or
 * Other. Signed out (no company): only when the browser's language is not British English.
 */
export function showGbpBillingNote(region: { isUK: boolean; organizationId: string | null }, browserLanguage?: string | null): boolean {
  if (region.organizationId) return !region.isUK;
  const lang = (browserLanguage ?? (typeof navigator !== 'undefined' ? navigator.language : '') ?? '').toLowerCase();
  return lang !== 'en-gb';
}

/** Knowledge base titles that are UK-only (HMRC, UK payroll). */
const UK_ONLY_ARTICLE = /\bHMRC\b|^Payroll Management$/;

export const US_SALES_TAX_ARTICLE = {
  title: 'US sales tax (estimate)',
  description: 'Set your state and local rate in Settings → Country & tax. B2BNEST estimates sales tax on invoices and quotes; it does not file or advise.',
  readTime: '3 min',
};

/**
 * Knowledge base for a region. UK company or no company: unchanged (plus the US sales tax article for visitors with no
 * company). US / Other: no HMRC or UK payroll articles; US companies get the US sales tax article in Financial Tools.
 */
export function kbForRegion<A extends { title: string }, C extends { id: string; articles: A[] }, P extends { title: string }>(
  categories: C[], popular: P[], region: { showUkContent: boolean; isUS: boolean; organizationId: string | null },
): { categories: C[]; popularArticles: P[] } {
  const addUs = region.isUS || !region.organizationId;
  const withUs = (c: C): C => (addUs && c.id === 'financial-tools' ? { ...c, articles: [...c.articles, US_SALES_TAX_ARTICLE as unknown as A] } : c);
  if (region.showUkContent) return { categories: categories.map(withUs), popularArticles: popular };
  return {
    categories: categories.map((c) => withUs({ ...c, articles: c.articles.filter((a) => !UK_ONLY_ARTICLE.test(a.title)) })),
    popularArticles: popular.filter((a) => !UK_ONLY_ARTICLE.test(a.title)),
  };
}
