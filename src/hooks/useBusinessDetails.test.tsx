// docs/business-details: the hook reads through organization_business_details_get and never throws. Supabase is mocked.
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ calls: [] as { fn: string; args: Record<string, unknown> }[], answer: null as unknown, error: null as unknown }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: async (fn: string, args: Record<string, unknown>) => { st.calls.push({ fn, args }); return { data: st.answer, error: st.error }; } },
}));

import { loadBusinessDetails, resetBusinessDetailsCache, saveBusinessDetails, useBusinessDetails } from './useBusinessDetails';

beforeEach(() => { st.calls.length = 0; st.answer = null; st.error = null; resetBusinessDetailsCache(); });

describe('useBusinessDetails', () => {
  it('reads one company once and shares the answer', async () => {
    st.answer = { business_name: 'Acme Ltd', business_address: '1 High St', is_set: true, can_manage: true };
    const a = renderHook(() => useBusinessDetails('org-1'));
    const b = renderHook(() => useBusinessDetails('org-1'));
    expect(a.result.current.loading).toBe(true);
    await waitFor(() => expect(a.result.current.loading).toBe(false));
    expect(a.result.current.details).toMatchObject({ businessName: 'Acme Ltd', canManage: true });
    expect(b.result.current.details?.businessAddress).toBe('1 High St');
    expect(st.calls).toEqual([{ fn: 'organization_business_details_get', args: { p_organization_id: 'org-1' } }]);
  });

  it('no company: nothing is read', () => {
    const h = renderHook(() => useBusinessDetails(null));
    expect(h.result.current).toMatchObject({ details: null, available: true, loading: false });
    expect(st.calls).toHaveLength(0);
  });

  it('before the SQL is applied: nothing saved and not available; other errors never throw', async () => {
    st.error = { code: 'PGRST202', message: 'Could not find the function' };
    expect(await loadBusinessDetails('org-1')).toEqual({ details: null, available: false });
    st.error = { message: 'BUSINESS_DETAILS_NOT_MEMBER' };
    expect(await loadBusinessDetails('org-1')).toEqual({ details: null, available: true });
    expect(await loadBusinessDetails('org-1', () => { throw new Error('offline'); })).toEqual({ details: null, available: true });
  });

  it('saving sends the three arguments and updates every reader; refusals are thrown', async () => {
    st.answer = { is_set: false, can_manage: true };
    const h = renderHook(() => useBusinessDetails('org-1'));
    await waitFor(() => expect(h.result.current.loading).toBe(false));
    st.answer = { business_name: 'Acme Ltd', business_address: 'Leeds', is_set: true, can_manage: true };
    await act(async () => { await h.result.current.save('Acme Ltd', 'Leeds'); });
    expect(st.calls.at(-1)).toEqual({ fn: 'organization_business_details_set', args: { p_organization_id: 'org-1', p_business_name: 'Acme Ltd', p_business_address: 'Leeds' } });
    expect(h.result.current.details?.businessName).toBe('Acme Ltd');
    st.error = { message: 'BUSINESS_DETAILS_NOT_ALLOWED' };
    await expect(saveBusinessDetails('org-1', 'x', '')).rejects.toMatchObject({ message: 'BUSINESS_DETAILS_NOT_ALLOWED' });
  });
});
