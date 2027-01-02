// The marketing homepage (docs/homepage-rebuild/README.md): prices come only from src/lib/plans.ts, dollar figures only
// appear in the cost comparison, the title and description make no "free" claim beyond the trial, the tabs and FAQ work
// from the keyboard, the FAQ JSON-LD matches the visible FAQ, and the index.html fallback says the same as the hero.
import fs from 'node:fs';
import path from 'node:path';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/useAccess', () => ({ useAccess: () => ({ state: 'unknown', loading: false }) }));
vi.mock('@/components/ShareButton', () => ({ default: () => null }));
vi.mock('@/components/AIDocumentAssistant', () => ({ default: () => null }));
import Index from './Index';
import { PLANS } from '@/lib/plans';
import { AUDIENCE_ROUTES_LIVE, FEATURE_TABS, HERO_H1, HERO_SUB, HOME_FAQ, HOME_TITLE, HOME_DESCRIPTION, QUICK_TOOLS } from '@/lib/homepage';
import { OPEN_FREE_TOOL_IDS } from '@/lib/freeTools';

/** Renders the page and waits for the lazy below-the-fold chunk. */
const show = async () => {
  const r = render(<MemoryRouter><Index /></MemoryRouter>);
  await screen.findByRole('heading', { name: 'Questions people ask' }, { timeout: 5000 });
  return r;
};
const textOutsideComparison = (container: HTMLElement) => {
  const copy = container.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[data-section="cost-comparison"]').forEach((el) => el.remove());
  return copy.textContent ?? '';
};
// Pictographs, not the ©, ® and ™ signs (Unicode counts those too).
const EMOJI = /(?![©®™])\p{Extended_Pictographic}/u;

beforeEach(() => {
  document.title = '';
  document.head.querySelectorAll('script[data-seo-schema]').forEach((s) => s.remove());
});

/** The feature tabs' visible panel (the hero's screenshot tabs have their own, #hero-shot-panel). */
const featurePanel = () => screen.getAllByRole('tabpanel').find((p) => p.id !== 'hero-shot-panel')!;

describe('homepage content', () => {
  it('has one H1 and the sections in order, ending with the final CTA', async () => {
    await show();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(HERO_H1);
    expect(screen.getByRole('heading', { level: 2, name: 'Stop paying per user for five separate tools.' })).toBeInTheDocument();
    const final = screen.getByRole('heading', { name: 'Try everything for 14 days.' }).closest('section')!;
    expect(within(final).getByRole('link', { name: 'Start 14-day free trial' })).toHaveAttribute('href', '/auth?mode=signup');
    expect(within(final).getByRole('link', { name: 'Talk to us' })).toHaveAttribute('href', '/contact');
    expect(final).toHaveTextContent('No card needed. After 14 days you choose a plan.');
  });

  it('headings go in order (no level skipped)', async () => {
    const { container } = await show();
    const levels = [...container.querySelectorAll('h1, h2, h3, h4')].map((h) => Number(h.tagName[1]));
    for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
  });

  it('plan cards show the plans, seats and AI credits from the constants, monthly then annual', async () => {
    await show();
    for (const p of PLANS) {
      const card = screen.getByTestId(`plan-${p.id}`);
      expect(within(card).getByRole('heading', { name: p.name })).toBeInTheDocument();
      expect(within(card).getByTestId(`price-${p.id}`)).toHaveTextContent(`£${p.monthly}`);
      expect(within(card).getByTestId(`users-${p.id}`)).toHaveTextContent(String(p.users));
      expect(within(card).getByTestId(`credits-${p.id}`)).toHaveTextContent(p.aiCredits.toLocaleString('en-GB'));
      expect(within(card).getByRole('link', { name: `Start free trial (${p.name})` })).toHaveAttribute('href', '/auth?mode=signup');
    }
    fireEvent.click(screen.getByRole('switch', { name: 'Annual billing' }));
    for (const p of PLANS) expect(screen.getByTestId(`price-${p.id}`)).toHaveTextContent(`£${p.annual}`);
  });

  it('every pound figure outside the cost comparison and sample previews is a plan price', async () => {
    const { container } = await show();
    const copy = container.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('[data-section="cost-comparison"]').forEach((el) => el.remove());
    // Sample-data previews show made-up invoice amounts, clearly labelled.
    copy.querySelectorAll('[role="group"][aria-label*="sample data"], [role="tabpanel"]').forEach((el) => el.remove());
    const allowed = new Set(PLANS.flatMap((p) => [p.monthly, p.annual]));
    const figures = [...(copy.textContent ?? '').matchAll(/£\s?([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, '')));
    expect(figures.length).toBeGreaterThan(0);
    for (const n of figures) expect(allowed, `£${n}`).toContain(n);
  });

  it('who it is for: three plans with prices, plain cards until the /for routes exist', async () => {
    await show();
    const app = fs.readFileSync(path.resolve(__dirname, '../App.tsx'), 'utf8');
    expect(AUDIENCE_ROUTES_LIVE).toBe(/path="\/for\//.test(app));
    for (const [id, planId] of [['freelancers', 'starter'], ['teams', 'professional'], ['growing', 'enterprise']] as const) {
      const p = PLANS.find((x) => x.id === planId)!;
      const card = screen.getByTestId(`audience-${id}`);
      expect(card).toHaveTextContent(`${p.name} · £${p.monthly} a month`);
      if (!AUDIENCE_ROUTES_LIVE) expect(within(card).queryByRole('link')).toBeNull();
    }
  });

  it('has no dollar sign outside the cost comparison', async () => {
    const { container } = await show();
    expect(textOutsideComparison(container)).not.toContain('$');
    expect(container.querySelector('[data-section="cost-comparison"]')?.textContent).toContain('$');
  });

  it('makes no "free" claim in the title or description beyond "free trial"', async () => {
    await show();
    expect(document.title).toBe('B2BNEST: CRM, projects and invoicing in one workspace, from £19/month');
    expect(document.title).toBe(HOME_TITLE);
    expect(document.title).not.toMatch(/free/i);
    const description = document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '';
    expect(description).toBe(HOME_DESCRIPTION);
    expect(description.replace(/free trial/g, '')).not.toMatch(/free/i);
    expect(description.length).toBeLessThanOrEqual(155);
  });

  it('has no emoji, invented social proof, unbuilt features, coming-soon promises or HMRC filing claims', async () => {
    const { container } = await show();
    for (const h of container.querySelectorAll('h1, h2, h3, h4, button, a')) expect(h.textContent ?? '').not.toMatch(EMOJI);
    const text = container.textContent ?? '';
    expect(text).not.toMatch(EMOJI);
    expect(text).not.toMatch(/testimonial|trusted by|customers? (say|love)|as seen in|rated|\d+ (businesses|customers|teams|users) (use|trust)|most popular|bank-grade|uptime|ISO 27001|SOC ?2/i);
    expect(text).not.toMatch(/coming soon|client portal|payment links?/i);
    expect(text).not.toMatch(/(files?|submits?|sends?) (your )?(VAT|payroll)[^.]*to HMRC(?! only)/i);
    expect(HOME_FAQ.find((f) => /file tax returns/.test(f.q))?.a).toContain('does not send tax returns or payroll to any tax authority');
    expect(text).not.toMatch(/Free resources for UK small businesses/);
  });

  it('real screens are never labelled sample data; every drawn preview is', async () => {
    await show();
    const hero = screen.getByRole('group', { name: 'Product preview' });
    // One large shot (CRM) with a tab per screen; the Invoices and Projects shots load when chosen.
    expect(within(hero).getAllByRole('img')).toHaveLength(1);
    expect(within(hero).getAllByRole('tab').map((t) => t.textContent)).toEqual(['CRM', 'Invoices', 'Projects']);
    expect(within(hero).queryByText('Sample data')).toBeNull();
    // CRM tab (open first): the real pipeline screen, no label.
    expect(within(featurePanel()).getByRole('img', { name: /CRM, Sales Pipeline/ })).toBeInTheDocument();
    expect(within(featurePanel()).queryByText('Sample data')).toBeNull();
    // A tab with no real screen keeps the drawn preview and its label.
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Finance and cash flow' }), { button: 0, ctrlKey: false });
    expect(within(featurePanel()).getByText('Sample data')).toBeInTheDocument();
    expect(within(featurePanel()).queryByRole('img')).toBeNull();
    // Every shot is used in a tab, so the "See it" gallery is not shown.
    expect(screen.queryByRole('heading', { name: 'See it' })).toBeNull();
  });

  it('quick tools only link to tools that open without an account', async () => {
    await show();
    for (const t of QUICK_TOOLS) {
      expect(OPEN_FREE_TOOL_IDS as readonly string[]).toContain(t.id);
      expect(screen.getByRole('link', { name: t.name })).toHaveAttribute('href', `/business-tools?tool=${t.id}`);
    }
    expect(screen.getByRole('link', { name: 'Browse all tools' })).toHaveAttribute('href', '/business-tools');
  });

  it('the footer keeps the operator line and the legal, resources and social links', async () => {
    const { container } = await show();
    const footer = container.querySelector('footer')!;
    expect(footer).toHaveTextContent('B2BNEST LTD (Company No. 17653697). All rights reserved.');
    expect(footer).toHaveTextContent('Registered office: 66 Paul Street, London, England, EC2A 4NA');
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy');
    expect(screen.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: 'Business Resources' })).toHaveAttribute('href', '/business-resources');
    expect(screen.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', 'https://www.linkedin.com/company/b2bnest');
  });
});

describe('keyboard', () => {
  it('feature tabs: arrow keys move between tabs and show each panel', async () => {
    await show();
    const tabs = within(screen.getByRole('tablist', { name: 'Features' })).getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(FEATURE_TABS.map((t) => t.label));
    act(() => tabs[0].focus());
    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    // Radix moves focus on the next tick.
    await vi.waitFor(() => expect(document.activeElement).toBe(tabs[1]));
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    expect(featurePanel()).toHaveTextContent(FEATURE_TABS[1].heading);
    fireEvent.keyDown(tabs[1], { key: 'End' });
    await vi.waitFor(() => expect(document.activeElement).toBe(tabs[tabs.length - 1]));
    expect(featurePanel()).toHaveTextContent(FEATURE_TABS[tabs.length - 1].heading);
  });

  it('FAQ: questions are real buttons that toggle, and arrow keys move between them', async () => {
    await show();
    const faq = screen.getByRole('heading', { name: 'Questions people ask' }).closest('section')!;
    const triggers = within(faq).getAllByRole('button');
    expect(triggers).toHaveLength(HOME_FAQ.length);
    expect(triggers.every((b) => b.tagName === 'BUTTON')).toBe(true);
    expect(triggers[0]).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(triggers[0]);
    expect(triggers[0]).toHaveAttribute('aria-expanded', 'true');
    expect(within(faq).getByText(HOME_FAQ[0].a)).toBeVisible();
    act(() => triggers[0].focus());
    fireEvent.keyDown(triggers[0], { key: 'ArrowDown' });
    await vi.waitFor(() => expect(document.activeElement).toBe(triggers[1]));
  });
});

describe('FAQ JSON-LD', () => {
  it('has exactly the visible questions and answers', async () => {
    await show();
    const scripts = [...document.head.querySelectorAll('script[type="application/ld+json"][data-seo-schema]')]
      .map((s) => JSON.parse(s.textContent ?? '{}'));
    const faq = scripts.find((s) => s['@type'] === 'FAQPage');
    const jsonLd = faq.mainEntity.map((q: { name: string; acceptedAnswer: { text: string } }) => [q.name, q.acceptedAnswer.text]);
    const section = screen.getByRole('heading', { name: 'Questions people ask' }).closest('section')!;
    const triggers = within(section).getAllByRole('button');
    const visible = triggers.map((b) => {
      fireEvent.click(b);
      return [b.textContent, within(section).getByText(HOME_FAQ.find((f) => f.q === b.textContent)!.a).textContent];
    });
    expect(jsonLd).toEqual(visible);
    // Card, after 14 days, cancel, currency, users, separation, security, export, tax filing.
    expect(jsonLd).toHaveLength(9);
  });

  it('plan offers are the real plans in GBP', async () => {
    await show();
    const product = [...document.head.querySelectorAll('script[data-seo-schema]')]
      .map((s) => JSON.parse(s.textContent ?? '{}')).find((s) => s['@type'] === 'Product');
    const plans = product.offers.filter((o: { price: string }) => o.price !== '0');
    expect(plans.map((o: { name: string; price: string; priceCurrency: string }) => [o.name, o.price, o.priceCurrency]))
      .toEqual(PLANS.map((p) => [p.name, String(p.monthly), 'GBP']));
  });
});

describe('index.html static fallback (crawlers see it before React mounts)', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8');
  const root = html.slice(html.indexOf('<div id="root">'), html.indexOf('<script type="module"'));

  it('has the hero h1 and sub line, word for word', () => {
    expect(root.match(/<h1>([^<]*)<\/h1>/)?.[1]).toBe(HERO_H1);
    expect(root).toContain(HERO_SUB);
  });

  it('lists the three plan prices from the constants and links the key pages', () => {
    for (const p of PLANS) expect(root).toContain(`${p.name}: £${p.monthly} a month`);
    for (const href of ['/pricing', '/about', '/contact', '/privacy', '/terms']) expect(root).toContain(`href="${href}"`);
  });

  it('has the same title and description as the page, and no free-tool keywords', () => {
    expect(html).toContain(`<title>${HOME_TITLE}</title>`);
    expect(html).toContain(`<meta name="description" content="${HOME_DESCRIPTION}">`);
    expect(html).not.toMatch(/free CRM|free project management|free invoice generator|affordable SaaS|free AI-powered/i);
  });
});

describe('homepage copy fixes (fix/homepage-copy-2)', () => {
  it('has no trust section, no company section and no "Who runs" question', async () => {
    const { container } = await show();
    for (const name of [/Trust and control/i, /Security and control/i, /Who runs/i]) {
      expect(screen.queryByRole('heading', { name })).toBeNull();
    }
    expect(container.textContent).not.toMatch(/Who runs/i);
    expect(HOME_FAQ.some((f) => /Who runs/i.test(f.q))).toBe(false);
  });

  it('moves security and roles into the FAQ, and keeps the data-separation answer', async () => {
    await show();
    const faq = screen.getByRole('heading', { name: 'Questions people ask' }).closest('section')!;
    const q = within(faq).getByRole('button', { name: 'How do I keep my account secure?' });
    fireEvent.click(q);
    expect(within(faq).getByText(/two-step sign-in with an authenticator app or an emailed code/)).toBeInTheDocument();
    expect(within(faq).getByText(/admins, managers or members/)).toBeInTheDocument();
    expect(HOME_FAQ.find((f) => f.q === 'Is my data kept separate from other companies?')?.a)
      .toBe("Yes. Each company's records are kept separate by database access rules: people only see the companies they belong to.");
  });

  it('is international: no "UK company" or UK-only wording on the page, title, description or fallback', async () => {
    const { container } = await show();
    const ukOnly = /UK company|\bUK\b|HMRC|\bVAT\b|England/;
    // The footer keeps the operator's registered office (England), so check the page without it.
    const page = container.cloneNode(true) as HTMLElement;
    page.querySelector('footer')?.remove();
    expect(page.textContent).not.toMatch(ukOnly);
    expect(document.title).not.toMatch(ukOnly);
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content'))
      .toBe('Run your business from one workspace: CRM, projects, quotes, invoices and an AI assistant. 14-day free trial, no card needed.');
    const html = fs.readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8');
    const head = html.slice(0, html.indexOf('</head>'));
    const root = html.slice(html.indexOf('<div id="root">'), html.indexOf('<script type="module"'));
    expect(head).not.toMatch(/UK company|\bUK\b/);
    expect(root).not.toMatch(ukOnly);
  });

  it('sector chips include Hospitality, in order, and not Trades', async () => {
    await show();
    const chips = within(screen.getByRole('list', { name: 'Example sectors' })).getAllByRole('listitem').map((li) => li.textContent);
    expect(chips).toEqual(['Agencies', 'Consultancies', 'Hospitality', 'Recruiters', 'IT services']);
    expect(chips).not.toContain('Trades');
  });

  it('makes no promise that the AI never changes anything, on the page or in the static files', async () => {
    const { container } = await show();
    const promise = /never changes|suggests but never|only suggests|never edits/i;
    expect(container.textContent).not.toMatch(promise);
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).not.toMatch(promise);
    for (const f of ['index.html', 'public/llms.txt']) {
      expect(fs.readFileSync(path.resolve(__dirname, '../..', f), 'utf8'), f).not.toMatch(promise);
    }
  });
});
