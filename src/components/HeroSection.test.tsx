// Google OAuth verification: the signed-out homepage must describe the app in visible text and link the Privacy Policy
// and Terms with real links (not only after sign-in).
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/SmartSearch', () => ({ default: () => null }));
import HeroSection from './HeroSection';

describe('HeroSection (homepage, signed out)', () => {
  it('says what B2BNEST does and links /privacy and /terms', () => {
    render(<MemoryRouter><HeroSection onSearch={() => {}} /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Business Operations Hub');
    expect(screen.getByText(/CRM, projects, invoicing, payroll, cash flow/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy');
    expect(screen.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute('href', '/terms');
  });
});
