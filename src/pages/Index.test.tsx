// The homepage for teams of 10 to 50 (docs/homepage-rebuild/README.md): prices come only from src/lib/plans.ts, dollar
// figures appear only in the cost comparison, the title and description make no "free" claim beyond the trial, and the
// static crawler fallback in index.html says the same as the page.
import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/useAccess', () => ({ useAccess: () => ({ state: 'unknown', loading: false }) }));
vi.mock('@/components/ShareButton', () => ({ default: () => null }));
vi.mock('@/components/AIDocumentAssistant', () => ({ default: () => null }));
import Index from './Index';
import { PLANS } from '@/lib/plans';
import { HERO_H1, HERO_SUB, TRUST_LINE } from '@/lib/homepage';

const show = () => render(<MemoryRouter><Index /></MemoryRouter>);
/** Page text without the cost comparison section. */
const textOutsideComparison = (container: HTMLElement) => {
  const copy = container.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[data-section="cost-comparison"]').forEach((el) => el.remove());
  return copy.textContent ?? '';
};
// Pictographs, not the ©, ® and ™ signs (Unicode counts those too).
const EMOJI = /(?![©®™])\p{Extended_Pictographic}/u;

beforeEach(() => { document.title = ''; });

describe('homepage', () => {
  it('has one H1, the hero copy and the trial line', () => {
    show();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(HERO_H1);
    expect(screen.getByText(HERO_SUB)).toBeInTheDocument();
    expect(screen.getAllByText(TRUST_LINE).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('heading', { name: 'Try it with your team for 14 days.' })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Explore our free business tools/i);
  });

  it('shows the three plans from the constants, monthly then annual', () => {
    show();
    for (const p of PLANS) {
      const card = screen.getByTestId(`plan-${p.id}`);
      expect(within(card).getByRole('heading', { name: p.name })).toBeInTheDocument();
      expect(within(card).getByTestId(`price-${p.id}`)).toHaveTextContent(`£${p.monthly}`);
      expect(within(card).getByRole('link', { name: `Start free trial (${p.name})` })).toHaveAttribute('href', '/auth?mode=signup');
    }
    fireEvent.click(screen.getByRole('switch', { name: 'Annual billing' }));
    for (const p of PLANS) expect(screen.getByTestId(`price-${p.id}`)).toHaveTextContent(`£${p.annual}`);
  });

  it('every pound figure outside the cost comparison is a plan price', () => {
    const { container } = show();
    const allowed = new Set(PLANS.flatMap((p) => [p.monthly, p.annual]));
    const figures = [...textOutsideComparison(container).matchAll(/£\s?([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, '')));
    expect(figures.length).toBeGreaterThan(0);
    for (const n of figures) expect(allowed, `£${n}`).toContain(n);
  });

  it('has no dollar sign outside the cost comparison', () => {
    const { container } = show();
    expect(textOutsideComparison(container)).not.toContain('$');
    expect(container.querySelector('[data-section="cost-comparison"]')?.textContent).toContain('$');
  });

  it('makes no "free" claim in the title or meta description, apart from the trial', () => {
    show();
    expect(document.title).toBe('B2BNEST: one workspace for teams of 10 to 50, from £59 a month');
    expect(document.title).not.toMatch(/free/i);
    const description = document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '';
    expect(description).toContain('14-day free trial');
    expect(description.replace(/14-day free trial/g, '')).not.toMatch(/free/i);
    expect(description.length).toBeLessThanOrEqual(155);
  });

  it('has no emoji in headings or badges, and no invented social proof', () => {
    const { container } = show();
    for (const h of container.querySelectorAll('h1, h2, h3, h4')) expect(h.textContent ?? '').not.toMatch(EMOJI);
    expect(container.textContent).not.toMatch(EMOJI);
    expect(container.textContent).not.toMatch(/testimonial|trusted by|customers? (say|love)|as seen in|\d+ (businesses|customers|teams) use/i);
  });

  it('names the operator and does not mention HMRC', () => {
    const { container } = show();
    expect(container.textContent).toContain('B2BNEST LTD (Company No. 17653697). Registered office: 66 Paul Street, London, England, EC2A 4NA.');
    expect(container.textContent).not.toMatch(/HMRC/);
  });

  it('keeps the UK resources link and the footer legal links', () => {
    show();
    expect(screen.getByRole('link', { name: 'Browse resources' })).toHaveAttribute('href', '/business-resources');
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy');
    expect(screen.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute('href', '/terms');
  });
});

describe('index.html static fallback (crawlers see it before React mounts)', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8');
  const root = html.slice(html.indexOf('<div id="root">'), html.indexOf('<script type="module"'));

  it('has the hero h1 and promise, word for word', () => {
    expect(root.match(/<h1>([^<]*)<\/h1>/)?.[1]).toBe(HERO_H1);
    expect(root).toContain(HERO_SUB);
  });

  it('lists the three plan prices from the constants and links the key pages', () => {
    for (const p of PLANS) expect(root).toContain(`${p.name}: £${p.monthly} a month`);
    for (const href of ['/pricing', '/about', '/contact', '/privacy', '/terms']) expect(root).toContain(`href="${href}"`);
  });

  it('has the same title and description as the page, with no free-tool keywords', () => {
    expect(html).toContain('<title>B2BNEST: one workspace for teams of 10 to 50, from £59 a month</title>');
    expect(html).not.toMatch(/free CRM|free project management|free invoice generator|affordable SaaS|free AI-powered/i);
  });
});
