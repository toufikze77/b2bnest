// docs/business-details: the Settings card. Supabase is mocked: nothing is saved anywhere.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({
  calls: [] as { fn: string; args: Record<string, unknown> }[], role: 'owner', isDemo: false, missing: false,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/contexts/OrganizationContext', () => ({
  useOptionalActiveOrganization: () => ({ organizationId: 'org-1', organization: { organizationId: 'org-1', name: 'Acme', role: st.role }, memberships: [] }),
}));
vi.mock('@/contexts/demoModeState', () => ({ useDemoMode: () => ({ isDemo: st.isDemo }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      st.calls.push({ fn, args });
      if (st.missing) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
      const manage = !st.isDemo && (st.role === 'owner' || st.role === 'admin');
      if (fn === 'organization_business_details_set') {
        if (!manage) return { data: null, error: { message: 'BUSINESS_DETAILS_NOT_ALLOWED' } };
        return { data: { business_name: args.p_business_name, business_address: args.p_business_address, is_set: true, can_manage: true }, error: null };
      }
      return { data: { business_name: 'Acme Ltd', business_address: '1 High St', is_set: true, can_manage: manage }, error: null };
    },
  },
}));

import BusinessDetailsSettings, { BUSINESS_DETAILS_HELP } from './BusinessDetailsSettings';
import { resetBusinessDetailsCache } from '@/hooks/useBusinessDetails';

beforeEach(() => { st.calls.length = 0; st.role = 'owner'; st.isDemo = false; st.missing = false; resetBusinessDetailsCache(); });

const loaded = async () => waitFor(() => expect((screen.getByLabelText('Business name') as HTMLInputElement).value).toBe('Acme Ltd'));

describe('Business details card', () => {
  it.each(['owner', 'admin'])('an %s can save', async (role) => {
    st.role = role;
    render(<BusinessDetailsSettings />);
    expect(screen.getByText(BUSINESS_DETAILS_HELP)).toBeTruthy();
    await loaded();
    fireEvent.change(screen.getByLabelText('Business address'), { target: { value: '2 Park Row\nLeeds' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save business details' }));
    await waitFor(() => expect(st.calls.some((c) => c.fn === 'organization_business_details_set')).toBe(true));
    expect(st.calls.find((c) => c.fn === 'organization_business_details_set')?.args)
      .toEqual({ p_organization_id: 'org-1', p_business_name: 'Acme Ltd', p_business_address: '2 Park Row\nLeeds' });
  });

  it('a member sees the values read-only and cannot save', async () => {
    st.role = 'member';
    render(<BusinessDetailsSettings />);
    await loaded();
    expect(screen.getByTestId('business-details-readonly')).toBeTruthy();
    expect((screen.getByLabelText('Business name') as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Save business details' })).toBeNull();
  });

  it('the demo account sees the demo note and cannot save', async () => {
    st.isDemo = true; st.role = 'admin';
    render(<BusinessDetailsSettings />);
    await loaded();
    expect(screen.getByTestId('demo-readonly-note')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save business details' })).toBeNull();
  });

  it('before the SQL is applied it says so and offers no Save', async () => {
    st.missing = true;
    render(<BusinessDetailsSettings />);
    await waitFor(() => expect(screen.getByTestId('business-details-unavailable')).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Save business details' })).toBeNull();
  });
});
