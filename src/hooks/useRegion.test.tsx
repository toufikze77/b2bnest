import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let orgId: string | null = 'org-1';
let answer: { data: unknown; error: { message?: string; code?: string } | null } = { data: null, error: null };
const rpc = vi.fn(async (_fn: string, _args: Record<string, unknown>) => answer);
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (fn: string, args: Record<string, unknown>) => rpc(fn, args) } }));
vi.mock('@/contexts/OrganizationContext', () => ({ useOptionalActiveOrganization: () => (orgId ? { organizationId: orgId } : null) }));

import { NO_PROVIDER_REGION, RegionProvider, saveRegion, useRegion } from './useRegion';
import { getMoneyLocale, setMoneyLocale } from '@/lib/money';

function Probe() {
  const r = useRegion();
  return (
    <p data-testid="probe">
      {JSON.stringify({ country: r.country, isUK: r.isUK, isUS: r.isUS, isOther: r.isOther, showUk: r.showUkContent, rate: r.salesTaxRate, label: r.taxLabel, currency: r.defaultCurrency, available: r.available, loading: r.loading })}
    </p>
  );
}
const read = () => JSON.parse(screen.getByTestId('probe').textContent ?? '{}');
const show = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><RegionProvider><Probe /></RegionProvider></QueryClientProvider>,
);

beforeEach(() => { orgId = 'org-1'; answer = { data: null, error: null }; rpc.mockClear(); });
afterEach(() => setMoneyLocale('en-GB'));

describe('useRegion', () => {
  it('without a RegionProvider: the UK default, no company, nothing fetched', () => {
    render(<Probe />);
    expect(read()).toMatchObject({ country: 'GB', isUK: true, isUS: false, showUk: true, label: 'VAT', currency: 'GBP' });
    expect(NO_PROVIDER_REGION.organizationId).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('a company with no row stays UK (is_set false); it is never switched to US', async () => {
    answer = { data: { country_code: 'GB', is_set: false, can_manage: true }, error: null };
    show();
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('organization_region_get', { p_org: 'org-1' }));
    await waitFor(() => expect(read().loading).toBe(false));
    expect(read()).toMatchObject({ country: 'GB', isUK: true, showUk: true, label: 'VAT', rate: 0 });
    expect(getMoneyLocale()).toBe('en-GB');
  });

  it('a US company: sales tax label, state + local rate, USD and en-US money', async () => {
    answer = { data: { country_code: 'US', us_state: 'NY', us_local_rate: 4.875, is_set: true }, error: null };
    show();
    await waitFor(() => expect(read().isUS).toBe(true));
    expect(read()).toMatchObject({ isUK: false, showUk: false, label: 'Sales tax', rate: 8.875, currency: 'USD' });
    await waitFor(() => expect(getMoneyLocale()).toBe('en-US'));
  });

  it('another country: neutral "Tax", no UK content, no preset rate', async () => {
    answer = { data: { country_code: 'OTHER', is_set: true }, error: null };
    show();
    await waitFor(() => expect(read().isOther).toBe(true));
    expect(read()).toMatchObject({ isUK: false, isUS: false, showUk: false, label: 'Tax', rate: 0, currency: '' });
  });

  it('SQL not applied yet: UK default and available=false (the country cannot be chosen)', async () => {
    answer = { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.organization_region_get' } };
    show();
    await waitFor(() => expect(read().available).toBe(false));
    expect(read()).toMatchObject({ country: 'GB', isUK: true });
  });

  it('any other error: UK default, still available', async () => {
    answer = { data: null, error: { message: 'network down' } };
    show();
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    await waitFor(() => expect(read().loading).toBe(false));
    expect(read()).toMatchObject({ country: 'GB', available: true });
  });

  it('signed out or no company: UK content shown, nothing fetched', () => {
    orgId = null;
    show();
    expect(read()).toMatchObject({ country: 'GB', showUk: true });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('saveRegion', () => {
  it('sends the US fields only for the US', async () => {
    const call = vi.fn(async () => ({ data: { country_code: 'OTHER' }, error: null }));
    await saveRegion('org-1', { country: 'OTHER', usState: 'TX', usLocalRate: 2, salesTaxDefault: true }, call);
    expect(call).toHaveBeenCalledWith('organization_region_set', { p_org: 'org-1', p_country: 'OTHER', p_us_state: null, p_us_local_rate: 0, p_sales_tax_default: true });
    await saveRegion('org-1', { country: 'US', usState: 'TX', usLocalRate: 2, salesTaxDefault: false }, call);
    expect(call).toHaveBeenLastCalledWith('organization_region_set', { p_org: 'org-1', p_country: 'US', p_us_state: 'TX', p_us_local_rate: 2, p_sales_tax_default: false });
  });

  it('throws the database refusal', async () => {
    const call = vi.fn(async () => ({ data: null, error: { message: 'REGION_NOT_ALLOWED' } }));
    await expect(saveRegion('org-1', { country: 'US', usState: 'TX', usLocalRate: 0, salesTaxDefault: true }, call)).rejects.toMatchObject({ message: 'REGION_NOT_ALLOWED' });
  });
});
