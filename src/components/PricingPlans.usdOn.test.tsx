// USD_PRICING_ENABLED switched on (as it will be after the owner's later PR): the £/$ switch and its rules.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let subscribed = false;
let billingStatus: Record<string, unknown> | null = null;
const invoke = vi.fn(async (..._a: unknown[]) => ({ data: { url: null } as Record<string, unknown>, error: null as unknown }));
vi.mock('@/lib/plans', async () => ({ ...(await vi.importActual<object>('@/lib/plans')), USD_PRICING_ENABLED: true }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u', email: 'u@t.test' } }) }));
vi.mock('@/hooks/useSubscription', () => ({ useSubscription: () => ({ subscribed, subscription_tier: subscribed ? 'professional' : 'free', access: { state: 'trial_ended', daysLeft: 0 } }) }));
vi.mock('@/hooks/useBillingStatus', () => ({ useBillingStatus: () => ({ status: billingStatus }), poundsText: (p: number) => `£${(p / 100).toFixed(2)}` }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) } } }));

import PricingPlans from './PricingPlans';
import { CURRENCY_STORAGE_KEY } from '@/lib/pricingCurrency';

const browser = (language: string, timeZone: string) => {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(language);
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone } as Intl.ResolvedDateTimeFormatOptions);
};
const show = () => render(<MemoryRouter><PricingPlans variant="paywall" /></MemoryRouter>);
const radio = (name: string) => screen.getByRole('radio', { name });

describe('Pricing page with USD pricing on', () => {
  beforeEach(() => { subscribed = false; billingStatus = null; invoke.mockClear(); window.localStorage.clear(); });
  afterEach(() => vi.restoreAllMocks());

  it('a UK browser opens in pounds; the tax note is shown', () => {
    browser('en-GB', 'Europe/London');
    show();
    expect(radio('£ GBP')).toHaveAttribute('aria-checked', 'true');
    for (const p of ['£19', '£59', '£89']) expect(screen.getByText(p)).toBeInTheDocument();
    expect(screen.getByTestId('tax-note')).toHaveTextContent('Prices exclude any tax that applies.');
  });

  it('a US language region opens in dollars', () => {
    browser('en-US', 'Europe/London');
    show();
    expect(radio('$ USD')).toHaveAttribute('aria-checked', 'true');
    for (const p of ['$24', '$74', '$114']) expect(screen.getByText(p)).toBeInTheDocument();
    expect(screen.queryByTestId('gbp-billing-note')).toBeNull();
  });

  it('an America/ time zone opens in dollars, annual prices formatted en-US', () => {
    browser('en-GB', 'America/Los_Angeles');
    show();
    fireEvent.click(screen.getByRole('switch', { name: 'Annual billing' }));
    for (const p of ['$240', '$740', '$1,140']) expect(screen.getByText(p)).toBeInTheDocument();
  });

  it('the visitor\'s choice is remembered and wins over the browser default', () => {
    browser('en-US', 'America/New_York');
    const first = show();
    fireEvent.click(radio('£ GBP'));
    expect(window.localStorage.getItem(CURRENCY_STORAGE_KEY)).toBe('gbp');
    expect(screen.getByText('£59')).toBeInTheDocument();
    first.unmount();
    show();
    expect(radio('£ GBP')).toHaveAttribute('aria-checked', 'true');
  });

  it('checkout asks for the chosen currency', async () => {
    browser('en-US', 'America/New_York');
    show();
    fireEvent.click(screen.getAllByRole('button', { name: 'Subscribe' })[0]);
    await waitFor(() => expect(invoke).toHaveBeenCalled());
    expect(invoke).toHaveBeenCalledWith('create-subscription-checkout', { body: { planId: 'starter', isAnnual: false, currency: 'usd' } });
  });

  it('checkout answers with a locked currency: says so plainly, shows that currency, hides the switch, does not redirect', async () => {
    browser('en-US', 'America/New_York');
    invoke.mockResolvedValueOnce({ data: { url: 'https://checkout.stripe.test/s', currency: 'gbp', currencyLocked: true }, error: null });
    const href = window.location.href;
    show();
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'Subscribe' })[1]); });
    await waitFor(() => expect(screen.getByTestId('billed-in')).toHaveTextContent('Your account is billed in pounds.'));
    expect(screen.getByText('£59')).toBeInTheDocument();
    expect(screen.queryByText('$74')).toBeNull();
    expect(screen.queryByRole('radiogroup', { name: 'Currency' })).toBeNull();
    expect(window.location.href).toBe(href);
  });

  it('a subscriber sees their own currency (USD), not the switch', () => {
    browser('en-GB', 'Europe/London');
    subscribed = true;
    billingStatus = { currency: 'usd', currentPrice: 7400, currentInterval: 'month', currentLegacy: false };
    show();
    expect(screen.queryByRole('radiogroup', { name: 'Currency' })).toBeNull();
    expect(screen.getByTestId('billed-in')).toHaveTextContent('Your account is billed in US dollars.');
    expect(screen.getByText('$74')).toBeInTheDocument();
  });

  it('a GBP subscriber sees pounds even with a US browser', () => {
    browser('en-US', 'America/New_York');
    subscribed = true;
    billingStatus = { currency: 'gbp', currentPrice: 5900, currentInterval: 'month', currentLegacy: false };
    show();
    expect(screen.getByText('£59')).toBeInTheDocument();
    expect(screen.getByTestId('billed-in')).toHaveTextContent('Your account is billed in pounds.');
  });
});
