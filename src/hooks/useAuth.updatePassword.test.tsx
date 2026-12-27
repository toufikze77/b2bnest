// Demo read-only and password changes (docs/demo-readonly/README.md). The Supabase client is mocked: nothing is sent,
// and the fictional password below is never logged or stored.
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({
  updateUser: vi.fn(async (_a: unknown) => ({ data: {}, error: null as null | { code?: string; message?: string } })),
  signOut: vi.fn(async (_o?: unknown) => ({ error: null as null | { message: string } })),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      updateUser: (a: unknown) => st.updateUser(a),
      signOut: (o?: unknown) => st.signOut(o),
    },
  },
}));

import { AuthProvider, useAuth } from './useAuth';
import { DEMO_READONLY_MESSAGE, resetDemoMode, setDemoNow } from '@/lib/demoMode';
import { hasRecoveryMark, markRecovery } from '@/lib/passwordRecovery';

const PW = 'fictional-new-password-1';
const hook = () => renderHook(() => useAuth(), { wrapper: ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider> }).result;

beforeEach(() => {
  resetDemoMode(); sessionStorage.clear();
  st.updateUser.mockReset(); st.updateUser.mockResolvedValue({ data: {}, error: null });
  st.signOut.mockReset(); st.signOut.mockResolvedValue({ error: null });
});

describe('updatePassword for the demo login', () => {
  it('a plain demo session (no recovery link, e.g. Settings) is refused with the demo message', async () => {
    setDemoNow(true);
    markRecovery(); // even a leftover mark does not open Settings: only the reset page passes { recovery: true }
    const r = hook();
    let out: Awaited<ReturnType<typeof r.current.updatePassword>> | undefined;
    await act(async () => { out = await r.current.updatePassword(PW); });
    expect(out?.error).toEqual({ message: DEMO_READONLY_MESSAGE });
    expect(st.updateUser).not.toHaveBeenCalled();
    expect(st.signOut).not.toHaveBeenCalled();
    await act(async () => { out = await r.current.updatePassword(PW, { recovery: false }); });
    expect(out?.error).toEqual({ message: DEMO_READONLY_MESSAGE });
    expect(st.updateUser).not.toHaveBeenCalled();
  });

  it('a demo recovery session changes the password, then signs out other sessions and clears the mark', async () => {
    setDemoNow(true);
    markRecovery();
    const r = hook();
    let out: Awaited<ReturnType<typeof r.current.updatePassword>> | undefined;
    await act(async () => { out = await r.current.updatePassword(PW, { recovery: true }); });
    expect(out).toEqual({ error: null, othersSignedOut: true });
    expect(st.updateUser).toHaveBeenCalledWith({ password: PW });
    expect(st.signOut).toHaveBeenCalledTimes(1);
    expect(st.signOut).toHaveBeenCalledWith({ scope: 'others' });
    expect(st.updateUser.mock.invocationCallOrder[0]).toBeLessThan(st.signOut.mock.invocationCallOrder[0]);
    expect(hasRecoveryMark()).toBe(false);
  });

  it('a demo recovery whose sign-out of other sessions fails still reports the change, and says so', async () => {
    setDemoNow(true);
    st.signOut.mockResolvedValue({ error: { message: 'network' } });
    const r = hook();
    let out: Awaited<ReturnType<typeof r.current.updatePassword>> | undefined;
    await act(async () => { out = await r.current.updatePassword(PW, { recovery: true }); });
    expect(out).toEqual({ error: null, othersSignedOut: false });
  });

  it('a refused change in a demo recovery session signs nobody out', async () => {
    setDemoNow(true);
    st.updateUser.mockResolvedValue({ data: {}, error: { code: 'weak_password', message: 'Password is too weak' } });
    const r = hook();
    let out: Awaited<ReturnType<typeof r.current.updatePassword>> | undefined;
    await act(async () => { out = await r.current.updatePassword(PW, { recovery: true }); });
    expect(out?.error).toEqual({ code: 'weak_password', message: 'Password is too weak' });
    expect(st.signOut).not.toHaveBeenCalled();
  });
});

describe('updatePassword for everyone else (unchanged)', () => {
  it.each([undefined, { recovery: true }])('calls updateUser and nothing else (opts %o)', async (opts) => {
    const r = hook();
    let out: Awaited<ReturnType<typeof r.current.updatePassword>> | undefined;
    await act(async () => { out = await r.current.updatePassword(PW, opts); });
    expect(out).toEqual({ error: null });
    expect(st.updateUser).toHaveBeenCalledWith({ password: PW });
    expect(st.signOut).not.toHaveBeenCalled();
  });

  it('passes Supabase errors straight through', async () => {
    st.updateUser.mockResolvedValue({ data: {}, error: { code: 'session_not_found', message: 'Session not found' } });
    const r = hook();
    let out: Awaited<ReturnType<typeof r.current.updatePassword>> | undefined;
    await act(async () => { out = await r.current.updatePassword(PW, { recovery: true }); });
    expect(out?.error).toEqual({ code: 'session_not_found', message: 'Session not found' });
  });
});
