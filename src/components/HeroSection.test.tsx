// The homepage hero: one H1, one action, a sample-data product panel, and no search, social or legal links (those live in
// the footer, which keeps real /privacy and /terms links for Google's verification check).
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import HeroSection from './HeroSection';
import { PLANS } from '@/lib/plans';
import { HERO_H1, HERO_H1_ACCENT, HERO_SUB } from '@/lib/homepage';

const solo = PLANS.find((p) => p.id === 'starter')!;
const show = () => render(<MemoryRouter><HeroSection /></MemoryRouter>);

describe('HeroSection (homepage, signed out)', () => {
  it('has the H1, the sub line with the Solo price, and the two actions', () => {
    show();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Run your whole business from one workspace.');
    expect(HERO_H1).toBe('Run your whole business from one workspace.');
    expect(screen.getByText(HERO_SUB)).toBeInTheDocument();
    expect(HERO_SUB).toContain(`from £${solo.monthly} a month`);
    expect(screen.getByRole('link', { name: 'Start 14-day free trial' })).toHaveAttribute('href', '/auth?mode=signup');
    expect(screen.getByRole('link', { name: 'See pricing' })).toHaveAttribute('href', '/pricing');
  });

  it('sets the headline in the serif display face, with its last words on their own line in italic blue', () => {
    show();
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.className).toMatch(/font-display/);
    const accent = within(h1).getByText(HERO_H1_ACCENT);
    expect(accent.tagName).toBe('SPAN');
    expect(accent.className).toMatch(/\bblock\b/);
    expect(accent.className).toMatch(/\bitalic\b/);
    expect(accent.className).toMatch(/text-primary/);
  });

  it('shows the two chips (no UK-only wording) and the sample-data panel with CRM, Invoices and Projects tabs', () => {
    show();
    const chips = within(screen.getByRole('list', { name: 'At a glance' })).getAllByRole('listitem').map((li) => li.textContent);
    expect(chips).toEqual(['No card needed', 'Invoices with tax built in']);
    const preview = screen.getByRole('group', { name: 'Product preview with sample data' });
    expect(within(preview).getAllByRole('tab').map((t) => t.textContent)).toEqual(['CRM', 'Invoices', 'Projects']);
    expect(within(preview).getByText('Sample data')).toBeInTheDocument();
    expect(within(preview).getByText('Nest AI')).toBeInTheDocument();
    expect(within(preview).queryByRole('img')).toBeNull();
  });

  it('has no social, legal or search controls, and no emoji', () => {
    const { container } = show();
    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(screen.queryByRole('link', { name: /linkedin|privacy|terms|@B2BNEST/i })).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(container.textContent).not.toMatch(/(?![©®™])\p{Extended_Pictographic}/u);
  });
});
