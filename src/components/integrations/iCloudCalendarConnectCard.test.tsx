// Apple (iCloud) Calendar card: the private subscribe link (docs/icloud-calendar-feed/README.md). No Client ID/Secret,
// no Sign in with Apple, and nothing written to user_integrations from the browser.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const URL1 = 'https://gvftvswyrevummbvyhxa.supabase.co/functions/v1/calendar-feed?u=u1&v=1&t=tok1';
const URL2 = 'https://gvftvswyrevummbvyhxa.supabase.co/functions/v1/calendar-feed?u=u1&v=2&t=tok2';
const on = (url: string) => ({ enabled: true, url, webcalUrl: url.replace('https://', 'webcal://') });

const st = vi.hoisted(() => ({
  toastSuccess: vi.fn(), toastError: vi.fn(), invoke: vi.fn(), from: vi.fn(), rpc: vi.fn(),
  answers: {} as Record<string, unknown>,
}));
vi.mock('sonner', () => ({ toast: { success: st.toastSuccess, error: st.toastError } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: st.invoke }, from: st.from, rpc: st.rpc } }));

import ICloudCalendarConnectCard from './iCloudCalendarConnectCard';
import { FEED_ADD, FEED_FAILED, FEED_REGENERATE_CONFIRM, FEED_WARNING } from '@/lib/calendarFeed';

let href = '';
const realLocation = window.location;
beforeEach(() => {
  st.answers = { status: { enabled: false }, get: on(URL1), regenerate: on(URL2), disable: { enabled: false } };
  st.invoke.mockImplementation(async (_fn: string, { body }: { body: { action: string } }) => {
    const a = st.answers[body.action];
    return a instanceof Error ? { data: null, error: a } : { data: a, error: null };
  });
  href = '';
  Object.defineProperty(window, 'location', { configurable: true, value: { set href(v: string) { href = v; }, get href() { return href; } } });
});
afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: realLocation });
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

const actions = () => st.invoke.mock.calls.map(([fn, o]) => `${fn}:${(o as { body: { action: string } }).body.action}`);

describe('ICloudCalendarConnectCard', () => {
  it('not connected: reads the status, then "Add to Apple Calendar" makes the link and opens webcal://', async () => {
    render(<ICloudCalendarConnectCard userId="u1" />);
    expect(screen.getByText('Apple (iCloud) Calendar')).toBeInTheDocument();
    expect(screen.getByText('Your B2BNEST tasks appear in Apple Calendar. No password needed.')).toBeInTheDocument();
    expect(screen.getByText('Updates arrive within about an hour.')).toBeInTheDocument();
    await waitFor(() => expect(actions()).toEqual(['calendar-feed-manage:status']));
    fireEvent.click(screen.getByRole('button', { name: FEED_ADD }));
    await waitFor(() => expect(href).toBe(on(URL1).webcalUrl));
    expect(actions()).toEqual(['calendar-feed-manage:status', 'calendar-feed-manage:get']);
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByText(FEED_WARNING)).toBeInTheDocument();
    expect(st.from).not.toHaveBeenCalled();
    expect(st.rpc).not.toHaveBeenCalled();
    expect(screen.queryByLabelText(/client (id|secret)/i)).toBeNull();
  });

  it('"Copy link" copies the https link (made first when needed)', async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    render(<ICloudCalendarConnectCard userId="u1" />);
    await waitFor(() => expect(actions()).toEqual(['calendar-feed-manage:status']));
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(URL1));
    expect(actions()).toContain('calendar-feed-manage:get');
    expect(st.toastSuccess).toHaveBeenCalledWith('Link copied. Keep it private.');
  });

  it('connected: "Regenerate link" asks first ("Old link stops working"), then uses the new link', async () => {
    st.answers.status = on(URL1);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<ICloudCalendarConnectCard userId="u1" />);
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate link' }));
    expect(confirm).toHaveBeenCalledWith(FEED_REGENERATE_CONFIRM);
    expect(FEED_REGENERATE_CONFIRM).toContain('Old link stops working');
    expect(actions()).not.toContain('calendar-feed-manage:regenerate');
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate link' }));
    await waitFor(() => expect(actions()).toContain('calendar-feed-manage:regenerate'));
    fireEvent.click(screen.getAllByRole('button', { name: FEED_ADD })[0]);
    await waitFor(() => expect(href).toBe(on(URL2).webcalUrl));
    expect(actions()).not.toContain('calendar-feed-manage:get');
  });

  it('connected: "Turn off" disables the link and the card goes back to not connected', async () => {
    st.answers.status = on(URL1);
    render(<ICloudCalendarConnectCard userId="u1" />);
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    await waitFor(() => expect(actions()).toContain('calendar-feed-manage:disable'));
    await waitFor(() => expect(screen.queryByText('Connected')).toBeNull());
    expect(screen.queryByText(FEED_WARNING)).toBeNull();
  });

  it('a failure shows "Could not create the link. Please try again." and opens nothing', async () => {
    st.answers.get = new Error('Edge Function returned a non-2xx status code');
    render(<ICloudCalendarConnectCard userId="u1" />);
    await waitFor(() => expect(actions()).toEqual(['calendar-feed-manage:status']));
    fireEvent.click(screen.getByRole('button', { name: FEED_ADD }));
    await waitFor(() => expect(st.toastError).toHaveBeenCalledWith(FEED_FAILED));
    expect(href).toBe('');
    expect(screen.queryByText('Connected')).toBeNull();
  });
});
