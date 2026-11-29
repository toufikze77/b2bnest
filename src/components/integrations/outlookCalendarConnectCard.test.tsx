// Outlook Calendar card: one-click Connect with B2BNEST's Microsoft app, and the return to the Integrations tab.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ toastSuccess: vi.fn(), toastError: vi.fn(), invoke: vi.fn(), initiateOAuth: vi.fn(async () => {}), connected: true }));
vi.mock('sonner', () => ({ toast: { success: st.toastSuccess, error: st.toastError } }));
vi.mock('@/hooks/useOAuthConnect', () => ({ useOAuthConnect: () => ({ initiateOAuth: st.initiateOAuth }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: async () => ({ data: [{ integration_name: 'outlook_calendar', is_connected: st.connected, metadata: { email: 'p@example.test' } }], error: null }),
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    functions: { invoke: st.invoke },
    from: () => ({ delete: () => ({ eq: () => ({ eq: async () => ({ error: null }) }) }) }),
  },
}));

import OutlookCalendarConnectCard from './OutlookCalendarConnectCard';
import { OUTLOOK_CALENDAR_SCOPE, OUTLOOK_NOT_SET_UP } from '@/lib/calendarSync';

function Loc() { const l = useLocation(); return <div data-testid="loc">{l.search}</div>; }

describe('OutlookCalendarConnectCard', () => {
  it('back from Microsoft: one "Outlook Calendar connected" message, then only ?tool=integrations stays', async () => {
    render(<MemoryRouter initialEntries={['/business-tools?tool=integrations&outlook_connected=true']}><OutlookCalendarConnectCard userId="u1" /><Loc /></MemoryRouter>);
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('?tool=integrations'));
    expect(st.toastSuccess).toHaveBeenCalledWith('Outlook Calendar connected. Your tasks with a due date will appear in it.');
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByText('p@example.test')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fix duplicates' })).toBeInTheDocument();
  });
  it('Connect goes straight to Microsoft with the platform client id (no Client ID/Secret form)', async () => {
    st.connected = false;
    st.invoke.mockResolvedValueOnce({ data: { clientId: 'ms-app-id', scope: '' }, error: null });
    render(<MemoryRouter><OutlookCalendarConnectCard userId="u1" /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Connect' }));
    await waitFor(() => expect(st.initiateOAuth).toHaveBeenCalledWith({ provider: 'outlook_calendar', redirectPath: '/business-tools?tool=integrations', scope: OUTLOOK_CALENDAR_SCOPE, clientId: 'ms-app-id' }));
    expect(st.invoke).toHaveBeenCalledWith('get-oauth-config', { body: { provider: 'outlook' } });
    expect(screen.queryByLabelText(/client secret/i)).toBeNull();
  });
  it('next to Connect: the privacy notice with a link to the Privacy Policy calendar section', async () => {
    st.connected = false;
    render(<MemoryRouter><OutlookCalendarConnectCard userId="u1" /></MemoryRouter>);
    await screen.findByRole('button', { name: 'Connect' });
    expect(screen.getByTestId('calendar-privacy-note')).toHaveTextContent('B2BNEST creates and updates only the events it adds for your tasks. See our Privacy Policy.');
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy#calendars');
  });
  it('no Microsoft app configured: a clear message, no redirect', async () => {
    st.connected = false; st.initiateOAuth.mockClear();
    st.invoke.mockResolvedValueOnce({ data: { google: 'x' }, error: null });
    render(<MemoryRouter><OutlookCalendarConnectCard userId="u1" /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Connect' }));
    await waitFor(() => expect(st.toastError).toHaveBeenCalledWith(OUTLOOK_NOT_SET_UP));
    expect(st.initiateOAuth).not.toHaveBeenCalled();
  });
});
