// If EUR_PRICING_ENABLED is ever turned off again (mocked here; the real switch is on since 30 Dec 2026): no € anywhere
// on the Pricing page.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.fn(async () => ({ data: { url: null }, error: null }));
vi.mock('@/lib/plans', async () => ({ ...(await vi.importActual<object>('@/lib/plans')), USD_PRICING_ENABLED: true, EUR_PRICING_ENABLED: false }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u', email: 'u@t.test' } }) }));
vi.mock('@/hooks/useSubscription', () => ({ useSubscription: () => ({ subscribed: false, subscription_tier: 'free', access: { state: 'trial_ended', daysLeft: 0 } }) }));
vi.mock('@/hooks/useBillingStatus', () => ({ useBillingStatus: () => ({ status: null }), poundsText: (p: number) => `£${p / 100}` }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: (...a: unknown[]) => invoke(...(a as [])) } } }));

import PricingPlans from './PricingPlans';
import { EUR_PRICING_ENABLED } from '@/lib/plans';
import { CURRENCY_STORAGE_KEY } from '@/lib/pricingCurrency';

const browser = (language: string, timeZone: string) => {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(language);
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone } as Intl.ResolvedDateTimeFormatOptions);
};

describe('Pricing page with euro pricing off', () => {
  beforeEach(() => { invoke.mockClear(); window.localStorage.clear(); });
  afterEach(() => vi.restoreAllMocks());

  it('the mocked switch is off', () => expect(EUR_PRICING_ENABLED).toBe(false));

  it('the currency switch is £ / $ only, even for a German browser with euros remembered; pounds shown, no €', () => {
    browser('de-DE', 'Europe/Berlin');
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'eur');
    const { container } = render(<MemoryRouter><PricingPlans /></MemoryRouter>);
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['£ GBP', '$ USD']);
    expect(screen.getByRole('radio', { name: '£ GBP' })).toHaveAttribute('aria-checked', 'true');
    for (const p of ['£19', '£59', '£89']) expect(screen.getByText(p)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/€|EUR|euro/);
  });

  it('checkout never asks for euros', async () => {
    browser('fr-FR', 'Europe/Paris');
    render(<MemoryRouter><PricingPlans /></MemoryRouter>);
    fireEvent.click(screen.getAllByRole('button', { name: 'Subscribe' })[1]);
    await waitFor(() => expect(invoke).toHaveBeenCalled());
    expect(invoke).toHaveBeenCalledWith('create-subscription-checkout', { body: { planId: 'professional', isAnnual: false, currency: 'gbp' } });
  });
});
