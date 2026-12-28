// USD_PRICING_ENABLED is on (live since 28 Dec 2026). Uses the REAL switch, not a mock: the £/$ switch is shown.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.fn(async () => ({ data: { url: null }, error: null }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u', email: 'u@t.test' } }) }));
vi.mock('@/hooks/useSubscription', () => ({ useSubscription: () => ({ subscribed: false, subscription_tier: 'free', access: { state: 'trial_ended', daysLeft: 0 } }) }));
vi.mock('@/hooks/useBillingStatus', () => ({ useBillingStatus: () => ({ status: null }), poundsText: (p: number) => `£${p / 100}` }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: (...a: unknown[]) => invoke(...(a as [])) } } }));

import PricingPlans from './PricingPlans';
import { USD_PRICING_ENABLED } from '@/lib/plans';
import { CURRENCY_STORAGE_KEY } from '@/lib/pricingCurrency';

const browser = (language: string, timeZone: string) => {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(language);
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone } as Intl.ResolvedDateTimeFormatOptions);
};

describe('Pricing page with USD pricing live', () => {
  beforeEach(() => { invoke.mockClear(); window.localStorage.clear(); });
  afterEach(() => vi.restoreAllMocks());

  it('the switch is on', () => expect(USD_PRICING_ENABLED).toBe(true));

  it('a UK browser sees pounds, the £/$ switch and the tax note', () => {
    browser('en-GB', 'Europe/London');
    render(<MemoryRouter><PricingPlans /></MemoryRouter>);
    expect(screen.getByRole('radiogroup', { name: 'Currency' })).toBeInTheDocument();
    expect(screen.getByTestId('tax-note')).toHaveTextContent('Prices exclude any tax that applies.');
    for (const p of ['£19', '£59', '£89']) expect(screen.getByText(p)).toBeInTheDocument();
  });

  it('a US browser sees dollars, and checkout asks for USD', async () => {
    browser('en-US', 'America/New_York');
    render(<MemoryRouter><PricingPlans /></MemoryRouter>);
    for (const p of ['$24', '$74', '$114']) expect(screen.getByText(p)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Subscribe' })[1]);
    await waitFor(() => expect(invoke).toHaveBeenCalled());
    expect(invoke).toHaveBeenCalledWith('create-subscription-checkout', { body: { planId: 'professional', isAnnual: false, currency: 'usd' } });
  });

  it('a remembered choice wins over the browser', () => {
    browser('en-US', 'America/New_York');
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'gbp');
    render(<MemoryRouter><PricingPlans /></MemoryRouter>);
    expect(screen.getByText('£59')).toBeInTheDocument();
    expect(screen.queryByText('$74')).toBeNull();
  });
});
