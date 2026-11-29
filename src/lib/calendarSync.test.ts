// Google Calendar sync from the app: one task after a change, only when connected; "Sync now"; disconnect.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({
  rpc: vi.fn(async () => ({ data: [{ integration_name: 'google_calendar', is_connected: true }], error: null })),
  invoke: vi.fn(async () => ({ data: { success: true, created: 3, updated: 1, skipped: 4, deleted: 0, failed: 0 }, error: null })),
  session: { user: { id: 'u1' } } as { user: { id: string } } | null,
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: st.rpc,
    auth: { getSession: async () => ({ data: { session: st.session } }) },
    functions: { invoke: st.invoke },
  },
}));

import { failureNote, forgetCalendarLinks, GOOGLE_CALENDAR_SCOPE, repairDuplicatesNow, googleCalendarConnected, resetCalendarConnectionCache, syncNow, syncSummary, syncTaskToCalendar, SYNC_FAILED } from './calendarSync';
import { resetDemoMode, setDemoNow } from '@/lib/demoMode';

beforeEach(() => { resetCalendarConnectionCache(); st.session = { user: { id: 'u1' } }; });
afterEach(() => { resetDemoMode(); st.rpc.mockClear(); st.invoke.mockClear(); vi.restoreAllMocks(); });

describe('one task after a change', () => {
  it('connected: asks the function to sync just that task', async () => {
    await syncTaskToCalendar('t1');
    expect(st.invoke).toHaveBeenCalledWith('google-calendar-sync', { body: { action: 'sync_task', task_id: 't1' } });
  });
  it('not connected: no call at all (and the answer is remembered for a minute)', async () => {
    st.rpc.mockResolvedValue({ data: [{ integration_name: 'notion', is_connected: true }, { integration_name: 'google_calendar', is_connected: false }], error: null });
    await syncTaskToCalendar('t1');
    await syncTaskToCalendar('t2');
    expect(st.invoke).not.toHaveBeenCalled();
    expect(st.rpc).toHaveBeenCalledTimes(1);
    st.rpc.mockResolvedValue({ data: [{ integration_name: 'google_calendar', is_connected: true }], error: null });
  });
  it('demo, signed out or no task id: no call', async () => {
    setDemoNow(true);
    await syncTaskToCalendar('t1');
    resetDemoMode();
    st.session = null;
    await syncTaskToCalendar('t1');
    st.session = { user: { id: 'u1' } };
    await syncTaskToCalendar(undefined);
    expect(st.invoke).not.toHaveBeenCalled();
  });
  it('a failure is logged, never thrown, and never shown as an error', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    st.invoke.mockResolvedValueOnce({ data: null, error: { message: 'Edge Function returned a non-2xx status code' } } as never);
    await expect(syncTaskToCalendar('t1')).resolves.toBeUndefined();
    st.invoke.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(syncTaskToCalendar('t1')).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(2);
  });
  it('the connection check reads the safe RPC for this person', async () => {
    expect(await googleCalendarConnected('u9', 0)).toBe(true);
    expect(st.rpc).toHaveBeenCalledWith('get_user_integrations_safe', { p_user_id: 'u9' });
  });
});

describe('Sync now', () => {
  it('shows "Synced 3, updated 1, removed 0" (the function now returns success and the counts)', async () => {
    expect(await syncNow()).toEqual({ ok: true, counts: { created: 3, updated: 1, skipped: 4, deleted: 0, failed: 0 }, remaining: 0, text: 'Synced 3, updated 1, removed 0' });
    expect(st.invoke).toHaveBeenCalledWith('google-calendar-sync', { body: { action: 'sync_tasks' } });
    expect(syncSummary({ created: 0, updated: 0, skipped: 0, deleted: 2, failed: 1 })).toBe('Synced 0, updated 0, removed 2, 1 failed');
  });
  it('an error says so', async () => {
    st.invoke.mockResolvedValueOnce({ data: null, error: { message: 'boom' } } as never);
    expect(await syncNow()).toEqual({ ok: false, text: SYNC_FAILED });
    st.invoke.mockResolvedValueOnce({ data: null, error: { message: 'x', context: { json: async () => ({ error: 'Google Calendar not connected' }) } } } as never);
    expect(await syncNow()).toEqual({ ok: false, text: 'Google Calendar is not connected.' });
  });
  it('Google refused the saved sign-in: "Please reconnect Google Calendar" (reconnect flag in the body, or in the error)', async () => {
    st.invoke.mockResolvedValueOnce({ data: null, error: { message: 'x', context: { json: async () => ({ error: 'Google Calendar needs to be reconnected', reconnect: true }) } } } as never);
    expect(await syncNow()).toEqual({ ok: false, text: 'Please reconnect Google Calendar', reconnect: true });
    st.invoke.mockResolvedValueOnce({ data: { error: 'Google Calendar needs to be reconnected', reconnect: true }, error: null } as never);
    expect(await syncNow()).toEqual({ ok: false, text: 'Please reconnect Google Calendar', reconnect: true });
  });
  it('a big first sync that ran out of time: "Synced N so far, M remain – press Sync now again"', async () => {
    st.invoke.mockResolvedValueOnce({ data: { success: true, created: 168, updated: 0, skipped: 0, deleted: 0, failed: 0, more: true, remaining: 32 }, error: null } as never);
    expect(await syncNow()).toEqual({ ok: true, counts: { created: 168, updated: 0, skipped: 0, deleted: 0, failed: 0 }, remaining: 32,
      text: 'Synced 168 so far, 32 remain – press Sync now again' });
    st.invoke.mockResolvedValueOnce({ data: { success: true, created: 32, updated: 0, skipped: 168, deleted: 0, failed: 0, more: false, remaining: 0 }, error: null } as never);
    expect((await syncNow()).text).toBe('Synced 32, updated 0, removed 0');
  });
  it('failures say what Google said, with advice for a rate limit', async () => {
    st.invoke.mockResolvedValueOnce({ data: { success: true, created: 0, updated: 0, skipped: 0, deleted: 0, failed: 198, failures: { rateLimitExceeded: 198 }, firstError: 'rateLimitExceeded' }, error: null } as never);
    expect((await syncNow()).text).toBe('Synced 0, updated 0, removed 0. 198 failed (Google said: rateLimitExceeded). Wait a minute and press Sync now again.');
    st.invoke.mockResolvedValueOnce({ data: { success: true, created: 2, updated: 0, skipped: 0, deleted: 0, failed: 1, firstError: 'insufficientPermissions' }, error: null } as never);
    expect((await syncNow()).text).toBe('Synced 2, updated 0, removed 0. 1 failed (Google said: insufficientPermissions).');
    expect(failureNote(0, 'x')).toBe('');
    st.invoke.mockResolvedValueOnce({ data: { success: true, created: 0, updated: 3, skipped: 0, deleted: 0, failed: 2, failures: { invalid: 2 }, firstError: 'invalid' }, error: null } as never);
    expect((await syncNow()).text).toBe('Synced 0, updated 3, removed 0. 2 failed (Google said: invalid).');
  });
  it('Fix duplicates: "Removed N duplicate events"', async () => {
    st.invoke.mockResolvedValueOnce({ data: { success: true, removed: 4, failed: 0, relinked: 2 }, error: null } as never);
    expect(await repairDuplicatesNow()).toEqual({ ok: true, text: 'Removed 4 duplicate events' });
    expect(st.invoke).toHaveBeenLastCalledWith('google-calendar-sync', { body: { action: 'repair_duplicates' } });
    st.invoke.mockResolvedValueOnce({ data: { success: true, removed: 1, failed: 0 }, error: null } as never);
    expect((await repairDuplicatesNow()).text).toBe('Removed 1 duplicate event');
    st.invoke.mockResolvedValueOnce({ data: null, error: { message: 'boom' } } as never);
    expect((await repairDuplicatesNow()).ok).toBe(false);
  });
  it('the Google scope is the narrowest one: events on calendars the person owns', () => {
    expect(GOOGLE_CALENDAR_SCOPE).toBe('https://www.googleapis.com/auth/calendar.events.owned');
  });
});

describe('disconnect', () => {
  it('asks the function to forget the links (the events stay in Google)', async () => {
    await forgetCalendarLinks();
    expect(st.invoke).toHaveBeenCalledWith('google-calendar-sync', { body: { action: 'forget_links' } });
  });
});

describe('both calendars', () => {
  it('a task change reaches every connected calendar (one RPC), and only those', async () => {
    st.rpc.mockResolvedValueOnce({ data: [{ integration_name: 'google_calendar', is_connected: true }, { integration_name: 'outlook_calendar', is_connected: true }], error: null });
    await syncTaskToCalendar('t1');
    expect(st.invoke).toHaveBeenCalledWith('google-calendar-sync', { body: { action: 'sync_task', task_id: 't1' } });
    expect(st.invoke).toHaveBeenCalledWith('outlook-calendar-sync', { body: { action: 'sync_task', task_id: 't1' } });
    expect(st.rpc).toHaveBeenCalledTimes(1);
    resetCalendarConnectionCache(); st.invoke.mockClear();
    st.rpc.mockResolvedValueOnce({ data: [{ integration_name: 'outlook_calendar', is_connected: true }], error: null });
    await syncTaskToCalendar('t2');
    expect(st.invoke).toHaveBeenCalledTimes(1);
    expect(st.invoke).toHaveBeenCalledWith('outlook-calendar-sync', { body: { action: 'sync_task', task_id: 't2' } });
  });
  it('Outlook: Sync now, Fix duplicates and Disconnect call outlook-calendar-sync and speak of Outlook', async () => {
    st.invoke.mockResolvedValueOnce({ data: { success: true, created: 1, updated: 0, skipped: 0, deleted: 0, failed: 2, firstError: 'TooManyRequests' }, error: null } as never);
    expect((await syncNow('outlook_calendar')).text).toBe('Synced 1, updated 0, removed 0. 2 failed (Outlook said: TooManyRequests). Wait a minute and press Sync now again.');
    expect(st.invoke).toHaveBeenLastCalledWith('outlook-calendar-sync', { body: { action: 'sync_tasks' } });
    st.invoke.mockResolvedValueOnce({ data: null, error: { message: 'x', context: { json: async () => ({ error: 'Outlook Calendar needs to be reconnected', reconnect: true }) } } } as never);
    expect(await syncNow('outlook_calendar')).toEqual({ ok: false, text: 'Please reconnect Outlook Calendar', reconnect: true });
    st.invoke.mockResolvedValueOnce({ data: { success: true, removed: 2, failed: 0 }, error: null } as never);
    expect((await repairDuplicatesNow('outlook_calendar')).text).toBe('Removed 2 duplicate events');
    expect(st.invoke).toHaveBeenLastCalledWith('outlook-calendar-sync', { body: { action: 'repair_duplicates' } });
    await forgetCalendarLinks('outlook_calendar');
    expect(st.invoke).toHaveBeenLastCalledWith('outlook-calendar-sync', { body: { action: 'forget_links' } });
  });
});
