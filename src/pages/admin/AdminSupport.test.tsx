// docs/support-loop: contact form messages in Admin, Support; real statuses; Respond saves and emails through
// admin-support-respond.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ROWS = [
  { id: 'r1', title: 'Invoices question', type: 'feedback', category: 'contact', priority: 'medium', status: 'open', created_at: '2026-12-23T10:00:00Z',
    admin_response: null, requester: 'Pat Person', user_id: 'u1', description: 'Name: Pat <img src=x onerror=alert(1)>\nEmail (as typed): pat@typed.example\n\nHello <b>team</b>' },
  { id: 'r2', title: 'Slow page', type: 'feedback', category: 'Performance', priority: 'high', status: 'in_progress', created_at: '2026-12-22T10:00:00Z',
    admin_response: null, requester: 'Sam', user_id: 'u2', description: 'It is slow' },
];
const COUNTS = { open: 3, in_progress: 1, completed: 2, closed: 4, high: 1 };
let legacy = false;
const rpc = vi.fn(async (_fn: string, args: Record<string, unknown>) => {
  if ('_source' in args) {
    if (legacy) throw { code: 'PGRST202', message: 'Could not find the function public.admin_support_overview(_limit, _offset, _source, _status)' };
    const rows = args._source === 'contact' ? ROWS.filter((r) => r.category === 'contact') : ROWS;
    return { rows, total: rows.length, ...COUNTS };
  }
  const totals: Record<string, number> = { in_progress: 1, completed: 2, closed: 4 };
  if (args._limit === 1) return { rows: [], total: totals[String(args._status)] ?? 0 };
  return { rows: ROWS.map(({ description: _d, user_id: _u, ...r }) => r), total: 2, open: 3, pending: 0, resolved: 4, urgent: 1 };
});
let reply: { data: unknown; error: unknown } = { data: { saved: true, email: { sent: true } }, error: null };
const invoke = vi.fn(async (..._a: unknown[]) => reply);
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) } } }));
vi.mock('@/lib/adminApi', () => ({ adminRpc: (fn: string, args: Record<string, unknown>) => rpc(fn, args), logAdminAction: async () => undefined }));
const toast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/components/admin/AdminPageHeader', () => ({ default: ({ title }: { title: string }) => <h1>{title}</h1> }));
vi.mock('@/components/admin/AdminStatCard', () => ({ default: ({ label, value }: { label: string; value: number }) => <div data-testid="stat">{label}: {value}</div> }));

import AdminSupport from './AdminSupport';

Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};
const pick = async (combo: HTMLElement, option: string) => {
  fireEvent.keyDown(combo, { key: 'Enter' });
  fireEvent.keyDown(await screen.findByRole('option', { name: option }), { key: 'Enter' });
};

beforeEach(() => { legacy = false; rpc.mockClear(); invoke.mockClear(); toast.mockClear(); reply = { data: { saved: true, email: { sent: true } }, error: null }; });

describe('Admin, Support', () => {
  it('shows contact form rows with the badge and the typed email address; other rows without', async () => {
    render(<AdminSupport />);
    const rows = await screen.findAllByTestId('support-row');
    expect(within(rows[0]).getByText('Contact form')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Typed: pat@typed.example')).toBeInTheDocument();
    expect(within(rows[1]).queryByText('Contact form')).toBeNull();
    expect(within(rows[1]).getByText('In progress')).toBeInTheDocument();
  });

  it('the status filter offers only the real statuses, and the cards match', async () => {
    render(<AdminSupport />);
    await screen.findAllByTestId('support-row');
    expect(screen.getAllByTestId('stat').map((s) => s.textContent)).toEqual(['Open: 3', 'In progress: 1', 'Completed: 2', 'Closed: 4', 'High priority: 1']);
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Status' }), { key: 'Enter' });
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual(['All statuses', 'Open', 'In progress', 'Completed', 'Closed']);
    fireEvent.keyDown(screen.getByRole('option', { name: 'In progress' }), { key: 'Enter' });
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('admin_support_overview', expect.objectContaining({ _status: 'in_progress' })));
  });

  it('"Contact form" filter asks the server for contact rows only', async () => {
    render(<AdminSupport />);
    await screen.findAllByTestId('support-row');
    await pick(screen.getByRole('combobox', { name: 'Source' }), 'Contact form');
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('admin_support_overview', expect.objectContaining({ _source: 'contact' })));
    await waitFor(() => expect(screen.getAllByTestId('support-row')).toHaveLength(1));
  });

  it('Respond: shows the message as text, emails by default, and says what happened', async () => {
    render(<AdminSupport />);
    const rows = await screen.findAllByTestId('support-row');
    fireEvent.click(within(rows[0]).getByRole('button', { name: 'Respond' }));
    const message = await screen.findByTestId('support-message');
    expect(message.textContent).toContain('Hello <b>team</b>'); // shown as text, not HTML
    expect(message.querySelector('img, b')).toBeNull();
    const box = screen.getByRole('checkbox', { name: 'Email this reply to the requester' });
    expect(box).toHaveAttribute('data-state', 'checked');
    fireEvent.change(screen.getByLabelText('Reply'), { target: { value: 'Thanks, all fixed.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save and email' }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('admin-support-respond', { body: { id: 'r1', response: 'Thanks, all fixed.', status: 'completed', email: true } }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Reply saved and emailed' })));
  });

  it('unticked: saved only; a reply that could not be emailed says why', async () => {
    reply = { data: { saved: true, email: { sent: false, reason: 'no_email' } }, error: null };
    render(<AdminSupport />);
    fireEvent.click(within((await screen.findAllByTestId('support-row'))[1]).getByRole('button', { name: 'Respond' }));
    fireEvent.change(await screen.findByLabelText('Reply'), { target: { value: 'Looking into it' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save and email' }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Reply saved', description: 'Not emailed: the requester has no verified email address.' })));
    expect(invoke.mock.calls[0][1]).toEqual({ body: expect.objectContaining({ id: 'r2', status: 'in_progress', email: true }) });

    toast.mockClear(); invoke.mockClear();
    fireEvent.click(within((await screen.findAllByTestId('support-row'))[1]).getByRole('button', { name: 'Respond' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Email this reply to the requester' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('admin-support-respond', { body: expect.objectContaining({ email: false }) }));
  });

  it('a refused save is shown as an error with the server message', async () => {
    reply = { data: null, error: { message: 'x', context: { json: async () => ({ error: 'not_authorized', message: 'Only admins can respond to support requests.' }) } } };
    render(<AdminSupport />);
    fireEvent.click(within((await screen.findAllByTestId('support-row'))[0]).getByRole('button', { name: 'Respond' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Save' }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Reply not saved', description: 'Only admins can respond to support requests.', variant: 'destructive' })));
  });

  it('before the SQL: the old function still lists rows, the badge shows, the cards use the real statuses, the source filter is off', async () => {
    legacy = true;
    render(<AdminSupport />);
    const rows = await screen.findAllByTestId('support-row');
    expect(within(rows[0]).getByText('Contact form')).toBeInTheDocument();
    expect(within(rows[0]).queryByText(/Typed:/)).toBeNull();
    expect(screen.getAllByTestId('stat').map((s) => s.textContent)).toEqual(['Open: 3', 'In progress: 1', 'Completed: 2', 'Closed: 4', 'High priority: 1']);
    expect(screen.getByRole('combobox', { name: 'Source' })).toBeDisabled();
    expect(screen.getByRole('note')).toHaveTextContent('database update');
  });
});
