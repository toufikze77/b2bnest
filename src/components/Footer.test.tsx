import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

let access: { state: string; loading: boolean } = { state: 'unknown', loading: false };
vi.mock('@/hooks/useAccess', () => ({ useAccess: () => access }));
vi.mock('./ShareButton', () => ({ default: () => null }));
import Footer from './Footer';

const show = () => render(<MemoryRouter><Footer /></MemoryRouter>);

// The Marketing Materials page itself is public; only its footer link is for platform owners (server state 'owner':
// owner role or a master account). Phase 12b replaced the two hard-coded emails with this.
describe('Footer: Marketing Materials link', () => {
  it.each(['trial', 'trial_ended', 'subscribed', 'unknown'])('hidden for %s', (state) => {
    access = { state, loading: false };
    show();
    expect(screen.queryByRole('button', { name: 'Marketing Materials' })).toBeNull();
  });

  it('hidden while loading', () => {
    access = { state: 'owner', loading: true };
    show();
    expect(screen.queryByRole('button', { name: 'Marketing Materials' })).toBeNull();
  });

  it('shown for owners (owner role or master account)', () => {
    access = { state: 'owner', loading: false };
    show();
    expect(screen.getByRole('button', { name: 'Marketing Materials' })).toBeInTheDocument();
  });
});

describe('Footer: Privacy Policy and Terms are real links (Google OAuth verification)', () => {
  it('links to /privacy and /terms with an href, and names B2BNEST', () => {
    access = { state: 'unknown', loading: false };
    const { container } = show();
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy');
    expect(screen.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute('href', '/terms');
    expect(container.textContent).toContain('B2BNEST');
  });
});

describe('Footer: every page link is a real link to its route (crawlable, opens in a new tab)', () => {
  it.each([
    ['Business Tools', '/business-tools'], ['AI Studio', '/ai-studio'], ['Pricing', '/pricing'],
    ['Help Center', '/help'], ['Contact Us', '/contact'], ['Knowledge Base', '/knowledge-base'],
    ['About Us', '/about'], ['Business Resources', '/business-resources'], ['Blog', '/blog'],
  ])('%s links to %s', (name, href) => {
    access = { state: 'unknown', loading: false };
    show();
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
    expect(screen.queryByRole('button', { name })).toBeNull();
  });
});

describe('Footer: social links (moved from the homepage hero)', () => {
  it('links to LinkedIn and X in a new tab', () => {
    access = { state: 'unknown', loading: false };
    show();
    const li = screen.getByRole('link', { name: 'LinkedIn' });
    expect(li).toHaveAttribute('href', 'https://www.linkedin.com/company/b2bnest');
    expect(li).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: 'X @B2BNEST' })).toHaveAttribute('href', 'https://twitter.com/B2BNEST');
  });
});
