// The homepage hero: one H1, one action, a sample-data preview, and no search, social or legal links (those live in
// the footer, which keeps real /privacy and /terms links for Google's verification check).
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import HeroSection from './HeroSection';
import { PLANS } from '@/lib/plans';
import { HERO_H1, HERO_SUB } from '@/lib/homepage';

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

  it('shows the two chips (no UK-only wording) and the real CRM screen with Invoices and Projects tabs, never labelled sample data', () => {
    show();
    const chips = within(screen.getByRole('list', { name: 'At a glance' })).getAllByRole('listitem').map((li) => li.textContent);
    expect(chips).toEqual(['No card needed', 'Invoices with tax built in']);
    // crm, invoices and projects are all in PRODUCT_SHOTS (src/lib/productShots.ts): one large shot with a tab each.
    const preview = screen.getByRole('group', { name: 'Product preview' });
    expect(within(preview).getAllByRole('tab').map((t) => t.textContent)).toEqual(['CRM', 'Invoices', 'Projects']);
    expect(within(preview).getAllByRole('img').map((i) => i.getAttribute('src'))).toEqual(['/screenshots/crm.webp']);
    expect(within(preview).queryByText('Sample data')).toBeNull();
  });

  it('without the real shots, the layered preview is drawn and every card says sample data', () => {
    render(<MemoryRouter><HeroSection shots={[]} /></MemoryRouter>);
    const preview = screen.getByRole('group', { name: 'Product preview with sample data' });
    expect(within(preview).getAllByText('Sample data').length).toBe(3);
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
