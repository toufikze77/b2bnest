// EUR_PRICING_ENABLED switched on (as it will be after the owner's follow-up PR): the £ / $ / € switch and its rules.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let subscribed = false;
let billingStatus: Record<string, unknown> | null = null;
const invoke = vi.fn(async (..._a: unknown[]) => ({ data: { url: null } as Record<string, unknown>, error: null as unknown }));
vi.mock('@/lib/plans', async () => ({ ...(await vi.importActual<object>('@/lib/plans')), USD_PRICING_ENABLED: true, EUR_PRICING_ENABLED: true }));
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

describe('Pricing page with euro pricing on', () => {
  beforeEach(() => { subscribed = false; billingStatus = null; invoke.mockClear(); window.localStorage.clear(); });
  afterEach(() => vi.restoreAllMocks());

  it('a three-way £ / $ / € switch; a UK browser opens in pounds; the tax note is shown', () => {
    browser('en-GB', 'Europe/London');
    show();
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['£ GBP', '$ USD', '€ EUR']);
    expect(radio('£ GBP')).toHaveAttribute('aria-checked', 'true');
    for (const p of ['£19', '£59', '£89']) expect(screen.getByText(p)).toBeInTheDocument();
    expect(screen.getByTestId('tax-note')).toHaveTextContent('Prices exclude any tax that applies.');
  });

  it.each(['de-DE', 'fr-FR', 'en-IE', 'nl-NL', 'es-ES'])('an EU language region (%s) opens in euros', (language) => {
    browser(language, 'Europe/Berlin');
    show();
    expect(radio('€ EUR')).toHaveAttribute('aria-checked', 'true');
    for (const p of ['€22', '€69', '€104']) expect(screen.getByText(p)).toBeInTheDocument();
    expect(screen.queryByTestId('gbp-billing-note')).toBeNull();
  });

  it('a US browser still opens in dollars; a European time zone alone does not change pounds', () => {
    browser('en-US', 'Europe/Paris');
    const a = show();
    expect(radio('$ USD')).toHaveAttribute('aria-checked', 'true');
    a.unmount();
    browser('en-GB', 'Europe/Paris');
    show();
    expect(radio('£ GBP')).toHaveAttribute('aria-checked', 'true');
  });

  it('annual euro prices, formatted €220 / €690 / €1,040', () => {
    browser('de-DE', 'Europe/Berlin');
    show();
    fireEvent.click(screen.getByRole('switch', { name: 'Annual billing' }));
    for (const p of ['€220', '€690', '€1,040']) expect(screen.getByText(p)).toBeInTheDocument();
  });

  it('the visitor can pick euros; the choice is remembered and wins over the browser', () => {
    browser('en-GB', 'Europe/London');
    const first = show();
    fireEvent.click(radio('€ EUR'));
    expect(window.localStorage.getItem(CURRENCY_STORAGE_KEY)).toBe('eur');
    expect(screen.getByText('€69')).toBeInTheDocument();
    first.unmount();
    show();
    expect(radio('€ EUR')).toHaveAttribute('aria-checked', 'true');
  });

  it('checkout asks for euros', async () => {
    browser('de-DE', 'Europe/Berlin');
    show();
    fireEvent.click(screen.getAllByRole('button', { name: 'Subscribe' })[0]);
    await waitFor(() => expect(invoke).toHaveBeenCalled());
    expect(invoke).toHaveBeenCalledWith('create-subscription-checkout', { body: { planId: 'starter', isAnnual: false, currency: 'eur' } });
  });

  it('checkout answers that the account is locked to pounds: says so, shows pounds, hides the switch, no redirect', async () => {
    browser('de-DE', 'Europe/Berlin');
    invoke.mockResolvedValueOnce({ data: { url: 'https://checkout.stripe.test/s', currency: 'gbp', currencyLocked: true }, error: null });
    const href = window.location.href;
    show();
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'Subscribe' })[1]); });
    await waitFor(() => expect(screen.getByTestId('billed-in')).toHaveTextContent('Your account is billed in pounds.'));
    expect(screen.getByText('£59')).toBeInTheDocument();
    expect(screen.queryByText('€69')).toBeNull();
    expect(screen.queryByRole('radiogroup', { name: 'Currency' })).toBeNull();
    expect(window.location.href).toBe(href);
  });

  it('a subscriber billed in euros sees euros, not the switch', () => {
    browser('en-GB', 'Europe/London');
    subscribed = true;
    billingStatus = { currency: 'eur', currentPrice: 6900, currentInterval: 'month', currentLegacy: false };
    show();
    expect(screen.queryByRole('radiogroup', { name: 'Currency' })).toBeNull();
    expect(screen.getByTestId('billed-in')).toHaveTextContent('Your account is billed in euros.');
    expect(screen.getByText('€69')).toBeInTheDocument();
  });
});
