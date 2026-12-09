// docs/region-followup: Help FAQs, the knowledge base and the GBP billing line per region.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { faqsForRegion, GBP_BILLING_NOTE, kbForRegion, showGbpBillingNote, US_FAQS, US_SALES_TAX_ARTICLE } from '@/lib/regionFaqs';

const r = vi.hoisted(() => ({ region: { isUK: true, isUS: false, isOther: false, showUkContent: true, organizationId: 'org-1' as string | null } }));
vi.mock('@/hooks/useRegion', () => ({ useRegion: () => r.region }));
import GbpBillingNote from '@/components/billing/GbpBillingNote';

const UK = { isUK: true, isUS: false, showUkContent: true, organizationId: 'org-1' };
const US = { isUK: false, isUS: true, showUkContent: false, organizationId: 'org-1' };
const OTHER = { isUK: false, isUS: false, showUkContent: false, organizationId: 'org-1' };
const OUT = { isUK: true, isUS: false, showUkContent: true, organizationId: null };

const faqs = [
  { question: 'How do I connect HMRC?', answer: 'In Integrations.' },
  { question: 'Which integrations are there?', answer: 'Google and Outlook, plus HMRC from its own page.' },
  { question: 'How do I invite people?', answer: 'Settings.' },
];

describe('faqsForRegion', () => {
  it('UK company: exactly the same list (same object)', () => {
    expect(faqsForRegion(faqs, UK)).toBe(faqs);
  });
  it('signed out: everything, plus the US answers', () => {
    expect(faqsForRegion(faqs, OUT)).toEqual([...faqs, ...US_FAQS]);
  });
  it('US: no HMRC answers, HMRC removed from the integrations answer, US answers added', () => {
    const out = faqsForRegion(faqs, US);
    expect(out.some((f) => /HMRC/.test(f.question + f.answer))).toBe(false);
    expect(out.slice(-US_FAQS.length)).toEqual(US_FAQS);
  });
  it('Other: neutral, no HMRC and no US answers', () => {
    const out = faqsForRegion(faqs, OTHER);
    expect(out.some((f) => /HMRC/.test(f.question + f.answer))).toBe(false);
    expect(out.some((f) => US_FAQS.includes(f))).toBe(false);
  });
  it('the US answers call sales tax an estimate and never claim filing', () => {
    const text = US_FAQS.map((f) => `${f.question} ${f.answer}`).join(' ');
    expect(text).toMatch(/estimate/i);
    expect(text).not.toMatch(/coming soon/i);
    expect(text).not.toMatch(/\bwe (file|submit)\b|files your|submits your/i);
  });
});

describe('kbForRegion', () => {
  const cats = [{ id: 'financial-tools', articles: [{ title: 'HMRC VAT returns' }, { title: 'Invoices' }] }, { id: 'hr', articles: [{ title: 'Payroll Management' }, { title: 'Leave' }] }];
  const popular = [{ title: 'HMRC VAT returns' }, { title: 'Invoices' }];
  it('UK company: unchanged', () => {
    const out = kbForRegion(cats, popular, UK);
    expect(out.categories).toEqual(cats);
    expect(out.popularArticles).toBe(popular);
  });
  it('US: no HMRC or UK payroll, the US sales tax article added', () => {
    const out = kbForRegion(cats, popular, US);
    const titles = out.categories.flatMap((c) => c.articles.map((a) => a.title));
    expect(titles).not.toContain('HMRC VAT returns');
    expect(titles).not.toContain('Payroll Management');
    expect(titles).toContain(US_SALES_TAX_ARTICLE.title);
    expect(out.popularArticles.map((a) => a.title)).toEqual(['Invoices']);
  });
  it('Other: no UK-only articles and no US article', () => {
    const titles = kbForRegion(cats, popular, OTHER).categories.flatMap((c) => c.articles.map((a) => a.title));
    expect(titles).toEqual(['Invoices', 'Leave']);
  });
});

describe('GBP billing line', () => {
  beforeEach(() => { r.region = { ...UK, isOther: false }; });
  it('rules: UK company never; US/Other always; signed out only when the browser is not en-GB', () => {
    expect(showGbpBillingNote(UK, 'en-US')).toBe(false);
    expect(showGbpBillingNote(US, 'en-GB')).toBe(true);
    expect(showGbpBillingNote(OTHER, 'en-GB')).toBe(true);
    expect(showGbpBillingNote(OUT, 'en-GB')).toBe(false);
    expect(showGbpBillingNote(OUT, 'en-US')).toBe(true);
  });
  it('renders the exact line for a US company and nothing for a UK company', () => {
    const { unmount } = render(<GbpBillingNote />);
    expect(screen.queryByTestId('gbp-billing-note')).toBeNull();
    unmount();
    r.region = { ...US, isOther: false };
    render(<GbpBillingNote />);
    expect(screen.getByTestId('gbp-billing-note')).toHaveTextContent(GBP_BILLING_NOTE);
    expect(GBP_BILLING_NOTE).toBe('Plans are billed in GBP (£).');
  });
});
