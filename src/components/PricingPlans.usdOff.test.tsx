// USD_PRICING_ENABLED is false: the Pricing page looks and behaves exactly as before, whatever the browser says.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.fn(async () => ({ data: { url: null }, error: null }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u', email: 'u@t.test' } }) }));
vi.mock('@/hooks/useSubscription', () => ({ useSubscription: () => ({ subscribed: false, subscription_tier: 'free', access: { state: 'trial_ended', daysLeft: 0 } }) }));
vi.mock('@/hooks/useBillingStatus', () => ({ useBillingStatus: () => ({ status: null }), poundsText: (p: number) => `£${p / 100}` }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: (...a: unknown[]) => invoke(...(a as [])) } } }));

import PricingPlans from './PricingPlans';
import { USD_PRICING_ENABLED } from '@/lib/plans';
import { CURRENCY_STORAGE_KEY } from '@/lib/pricingCurrency';

describe('Pricing page with USD pricing off (today)', () => {
  beforeEach(() => { invoke.mockClear(); window.localStorage.clear(); });

  it('the switch is off', () => expect(USD_PRICING_ENABLED).toBe(false));

  it('no £/$ switch, no tax note, no dollars, even for a US browser with USD remembered', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US');
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'usd');
    const { container } = render(<MemoryRouter><PricingPlans /></MemoryRouter>);
    expect(screen.queryByRole('radiogroup', { name: 'Currency' })).toBeNull();
    expect(screen.queryByTestId('tax-note')).toBeNull();
    expect(screen.queryByTestId('billed-in')).toBeNull();
    expect(container.textContent).not.toMatch(/\$|USD|dollar/);
    for (const p of ['£19', '£59', '£89']) expect(screen.getByText(p)).toBeInTheDocument();
  });

  it('checkout sends exactly what it always sent: no currency', async () => {
    render(<MemoryRouter><PricingPlans /></MemoryRouter>);
    fireEvent.click(screen.getAllByRole('button', { name: 'Subscribe' })[1]);
    await waitFor(() => expect(invoke).toHaveBeenCalled());
    expect(invoke).toHaveBeenCalledWith('create-subscription-checkout', { body: { planId: 'professional', isAnnual: false } });
  });
});
