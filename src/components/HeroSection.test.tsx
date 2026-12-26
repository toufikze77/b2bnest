// The homepage hero: one H1, one action, the Business price from the plans, and nothing else (no search, social or
// legal links; those live in the footer, which keeps real /privacy and /terms links for Google's verification check).
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import HeroSection from './HeroSection';
import { PLANS } from '@/lib/plans';
import { HERO_H1 } from '@/lib/homepage';

const business = PLANS.find((p) => p.id === 'professional')!;

describe('HeroSection (homepage, signed out)', () => {
  it('has the new H1, the trial button and the pricing link', () => {
    render(<MemoryRouter><HeroSection /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(HERO_H1);
    expect(HERO_H1).toBe('Run your whole team in one workspace, for one flat price.');
    expect(screen.getByText('For businesses of 10 to 50 people')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start 14-day free trial' })).toHaveAttribute('href', '/auth?mode=signup');
    expect(screen.getByRole('link', { name: 'See pricing' })).toHaveAttribute('href', '/pricing');
    expect(screen.getByText('No card needed · UK company · VAT-ready invoices')).toBeInTheDocument();
  });

  it('states the Business price and team size from the plans', () => {
    render(<MemoryRouter><HeroSection /></MemoryRouter>);
    expect(screen.getByText(
      `Quotes, projects, invoices, contacts and notes in one place. Business is £${business.monthly} a month for up to ${business.users} team members, not per user.`,
    )).toBeInTheDocument();
  });

  it('has no social, legal or search controls, and no emoji', () => {
    const { container } = render(<MemoryRouter><HeroSection /></MemoryRouter>);
    const hero = within(container);
    expect(hero.getAllByRole('link')).toHaveLength(2);
    expect(hero.queryByRole('link', { name: /linkedin|privacy|terms|@B2BNEST/i })).toBeNull();
    expect(hero.queryByText(/Legal & Compliance/)).toBeNull();
    expect(hero.queryByRole('searchbox')).toBeNull();
    expect(container.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
