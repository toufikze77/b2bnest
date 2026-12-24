// docs/support-loop + docs/admin-tickets: Admin, Support is the platform ticket list. Ticket numbers, owners, search,
// filters, deep links and a ticket view with replies and internal notes; and the same page before each SQL update.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ROWS = [
  { id: 'r1', ticket_number: 'BN-000003', title: 'Invoices question', type: 'feedback', category: 'contact', priority: 'medium', status: 'open', created_at: '2026-12-23T10:00:00Z',
    admin_response: null, requester: 'Pat Person', requester_email: 'pat@acme.example', user_id: 'u1', assignee_id: null, assignee_name: null, first_response_at: null,
    description: 'Name: Pat <img src=x onerror=alert(1)>\nEmail (as typed): pat@typed.example\n\nHello <b>team</b>' },
  { id: 'r2', ticket_number: 'BN-000002', title: 'Slow page', type: 'feedback', category: 'Performance', priority: 'high', status: 'in_progress', created_at: '2026-12-22T10:00:00Z',
    admin_response: null, requester: 'Sam', requester_email: null, user_id: 'u2', assignee_id: 's1', assignee_name: 'Sam Super', first_response_at: '2026-12-22T11:00:00Z',
    description: 'It is slow' },
];
const COUNTS = { open: 3, in_progress: 1, completed: 2, closed: 4, high: 1 };
const EVENTS = [
  { id: 'e1', kind: 'status', body: null, meta: { from: 'open', to: 'in_progress' }, created_at: '2026-12-22T10:30:00Z', actor_id: 's1', actor_name: 'Sam Super' },
  { id: 'e2', kind: 'reply', body: 'We are on it <b>now</b>', meta: { emailed: true }, created_at: '2026-12-22T11:00:00Z', actor_id: 's1', actor_name: 'Sam Super' },
  { id: 'e3', kind: 'note', body: 'Customer is on the old plan <i>x</i>', meta: {}, created_at: '2026-12-22T12:00:00Z', actor_id: 's1', actor_name: 'Sam Super' },
];
let level: 'tickets' | 'standard' | 'legacy' = 'tickets';
const missing = { code: 'PGRST202', message: 'Could not find the function public.admin_support_overview' };
const rpc = vi.fn(async (fn: string, args: Record<string, unknown>) => {
  if (fn === 'admin_support_staff') return [{ id: 's1', name: 'Sam Super' }, { id: 's2', name: 'Sue Second' }];
  if (fn === 'admin_support_ticket') return { ticket: ROWS.find((r) => r.id === args._id), events: args._id === 'r2' ? EVENTS : [] };
  if (fn === 'admin_support_ticket_note') return { ticket: ROWS[0], events: [{ ...EVENTS[2], id: 'n1', body: String(args._body) }] };
  if (fn === 'admin_support_ticket_update') return { ticket: { ...ROWS[0], assignee_id: args._assignee, assignee_name: 'Sue Second' }, events: [] };
  if ('_search' in args) {
    if (level !== 'tickets') throw missing;
    let rows = args._source === 'contact' ? ROWS.filter((r) => r.category === 'contact') : ROWS;
    if (args._search) rows = rows.filter((r) => r.ticket_number === args._search);
    return { rows, total: rows.length, ...COUNTS, unassigned_open: 2 };
  }
  if ('_source' in args) {
    if (level === 'legacy') throw missing;
    const rows = (args._source === 'contact' ? ROWS.filter((r) => r.category === 'contact') : ROWS)
      .map(({ ticket_number: _t, assignee_id: _a, assignee_name: _n, first_response_at: _f, requester_email: _e, ...r }) => r);
    return { rows, total: rows.length, ...COUNTS };
  }
  const totals: Record<string, number> = { in_progress: 1, completed: 2, closed: 4 };
  if (args._limit === 1) return { rows: [], total: totals[String(args._status)] ?? 0 };
  return { rows: ROWS.map(({ description: _d, user_id: _u, ticket_number: _t, assignee_id: _a, ...r }) => r), total: 2, open: 3, pending: 0, resolved: 4, urgent: 1 };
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
const renderAt = (url = '/admin/support') => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/admin/support" element={<AdminSupport />} />
      <Route path="/admin/support/:ticket" element={<AdminSupport />} />
    </Routes>
  </MemoryRouter>,
);
const openRow = async (i: number) => {
  fireEvent.click(within((await screen.findAllByTestId('support-row'))[i]).getByRole('button', { name: /^Open/ }));
  return screen.findByTestId('ticket-view');
};
const lastOverview = () => [...rpc.mock.calls].reverse().find(([fn]) => fn === 'admin_support_overview')?.[1];

beforeEach(() => {
  level = 'tickets'; rpc.mockClear(); invoke.mockClear(); toast.mockClear();
  reply = { data: { saved: true, email: { sent: true } }, error: null };
});

describe('Admin, Support: platform tickets', () => {
  it('the ticket number comes first, in monospace, with a copy button', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    renderAt();
    const rows = await screen.findAllByTestId('support-row');
    expect(screen.getAllByRole('columnheader')[0]).toHaveTextContent('Ticket');
    const number = within(rows[0]).getByTestId('ticket-number');
    expect(number).toHaveTextContent('BN-000003');
    expect(number.className).toContain('font-mono');
    fireEvent.click(within(rows[0]).getByRole('button', { name: 'Copy ticket number BN-000003' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('BN-000003'));
    expect(within(rows[1]).getByText('Sam Super')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Unassigned')).toBeInTheDocument();
  });

  it('cards: Unassigned next to Open, and the five existing cards', async () => {
    renderAt();
    await screen.findAllByTestId('support-row');
    expect(screen.getAllByTestId('stat').map((s) => s.textContent)).toEqual(['Open: 3', 'Unassigned: 2', 'In progress: 1', 'Completed: 2', 'Closed: 4', 'High priority: 1']);
  });

  it('search and filters call the 7-argument function with the right arguments', async () => {
    renderAt();
    await screen.findAllByTestId('support-row');
    expect(lastOverview()).toEqual({ _status: 'all', _limit: 25, _offset: 0, _source: 'all', _search: null, _assignee: 'all', _priority: 'all' });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search tickets' }), { target: { value: ' BN-000002 ' } });
    await waitFor(() => expect(lastOverview()).toMatchObject({ _search: 'BN-000002' }));
    await waitFor(() => expect(screen.getAllByTestId('support-row')).toHaveLength(1));
    await pick(screen.getByRole('combobox', { name: 'Priority' }), 'High');
    await waitFor(() => expect(lastOverview()).toMatchObject({ _priority: 'high', _search: 'BN-000002' }));
    await pick(screen.getByRole('combobox', { name: 'Owner' }), 'Me');
    await waitFor(() => expect(lastOverview()).toMatchObject({ _assignee: 'me' }));
    await pick(screen.getByRole('combobox', { name: 'Owner' }), 'Unassigned');
    await waitFor(() => expect(lastOverview()).toMatchObject({ _assignee: 'unassigned' }));
    await pick(screen.getByRole('combobox', { name: 'Status' }), 'In progress');
    await waitFor(() => expect(lastOverview()).toMatchObject({ _status: 'in_progress', _offset: 0 }));
    await pick(screen.getByRole('combobox', { name: 'Source' }), 'Contact form');
    await waitFor(() => expect(lastOverview()).toMatchObject({ _source: 'contact' }));
  });

  it('the ticket view: header, message as text, replies and internal notes look different, history in order', async () => {
    renderAt();
    const view = await openRow(1);
    expect(within(view).getByTestId('ticket-number')).toHaveTextContent('BN-000002');
    expect(within(view).getByText('Sam')).toBeInTheDocument();
    expect(within(view).getByText('First response')).toBeInTheDocument();
    const reply = await within(view).findByTestId('event-reply');
    const note = within(view).getByTestId('event-note');
    expect(reply).toHaveTextContent('Reply to customer, emailed');
    expect(reply.textContent).toContain('We are on it <b>now</b>');
    expect(reply.querySelector('b')).toBeNull();
    expect(note).toHaveTextContent('Internal note, not sent to the customer');
    expect(note.className).toContain('bg-yellow-50');
    expect(reply.className).not.toContain('yellow');
    expect(note.querySelector('i')).toBeNull();
    expect(within(view).getByTestId('event-change')).toHaveTextContent('Sam Super changed the status from Open to In progress');
    const items = within(within(view).getByRole('list', { name: 'Ticket history' })).getAllByRole('listitem');
    expect(items.map((i) => i.getAttribute('data-testid'))).toEqual(['event-change', 'event-reply', 'event-note']);
  });

  it('an internal note goes through admin_support_ticket_note, never through the email function', async () => {
    renderAt();
    const view = await openRow(0);
    fireEvent.mouseDown(within(view).getByRole('tab', { name: 'Internal note' }));
    fireEvent.change(await within(view).findByRole('textbox', { name: 'Internal note' }), { target: { value: 'Check their plan' } });
    fireEvent.click(within(view).getByRole('button', { name: 'Add internal note' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('admin_support_ticket_note', { _id: 'r1', _body: 'Check their plan' }));
    expect(invoke).not.toHaveBeenCalled();
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Internal note added' })));
  });

  it('changing the owner calls admin_support_ticket_update with _set_assignee', async () => {
    renderAt();
    const view = await openRow(0);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('admin_support_staff', {}));
    await pick(within(view).getByRole('combobox', { name: 'Owner' }), 'Sue Second');
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('admin_support_ticket_update', { _id: 'r1', _status: null, _priority: null, _assignee: 's2', _set_assignee: true }));
    await pick(within(view).getByRole('combobox', { name: 'Priority' }), 'High');
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('admin_support_ticket_update', { _id: 'r1', _status: null, _priority: 'high', _assignee: null, _set_assignee: false }));
  });

  it('Reply to customer: the same flow and messages as before (text only, emails by default, says what happened)', async () => {
    renderAt();
    const view = await openRow(0);
    const message = within(view).getByTestId('support-message');
    expect(message.textContent).toContain('Hello <b>team</b>');
    expect(message.querySelector('img, b')).toBeNull();
    expect(within(view).getByRole('checkbox', { name: 'Email this reply to the requester' })).toHaveAttribute('data-state', 'checked');
    expect(within(view).getByText(/with BN-000003 in the subject/)).toBeInTheDocument();
    fireEvent.change(within(view).getByLabelText('Reply'), { target: { value: 'Thanks, all fixed.' } });
    fireEvent.click(within(view).getByRole('button', { name: 'Save and email' }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('admin-support-respond', { body: { id: 'r1', response: 'Thanks, all fixed.', status: 'completed', email: true, notify: true } }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Reply saved and emailed' })));
  });

  it('unticked: saved only; a reply that could not be emailed says why; a refused save shows the server message', async () => {
    reply = { data: { saved: true, email: { sent: false, reason: 'no_email' } }, error: null };
    renderAt();
    let view = await openRow(1);
    fireEvent.change(within(view).getByLabelText('Reply'), { target: { value: 'Looking into it' } });
    fireEvent.click(within(view).getByRole('button', { name: 'Save and email' }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Reply saved', description: 'Not emailed: the requester has no verified email address.' })));
    expect(invoke.mock.calls[0][1]).toEqual({ body: expect.objectContaining({ id: 'r2', status: 'in_progress', email: true }) });

    invoke.mockClear(); toast.mockClear();
    view = await openRow(1);
    fireEvent.click(within(view).getByRole('checkbox', { name: 'Email this reply to the requester' }));
    fireEvent.click(within(view).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('admin-support-respond', { body: expect.objectContaining({ email: false }) }));

    reply = { data: null, error: { message: 'x', context: { json: async () => ({ error: 'not_authorized', message: 'Only admins can respond to support requests.' }) } } };
    toast.mockClear();
    view = await openRow(0);
    fireEvent.click(within(view).getByRole('button', { name: 'Save and email' }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Reply not saved', description: 'Only admins can respond to support requests.', variant: 'destructive' })));
  });

  it('deep link /admin/support/BN-000002 opens that ticket', async () => {
    renderAt('/admin/support/BN-000002');
    const view = await screen.findByTestId('ticket-view');
    expect(rpc).toHaveBeenCalledWith('admin_support_overview', expect.objectContaining({ _search: 'BN-000002', _limit: 5 }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('admin_support_ticket', { _id: 'r2' }));
    expect(within(view).getByTestId('ticket-number')).toHaveTextContent('BN-000002');
  });

  it('deep link ?ticket=bn-000003 (any case) opens that ticket; an unknown number says so', async () => {
    renderAt('/admin/support?ticket=bn-000003');
    expect(within(await screen.findByTestId('ticket-view')).getByTestId('ticket-number')).toHaveTextContent('BN-000003');
  });

  it('an unknown number in a link says so and opens nothing', async () => {
    renderAt('/admin/support/BN-000999');
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'BN-000999 not found' })));
    expect(screen.queryByTestId('ticket-view')).toBeNull();
  });
});

describe('Admin, Support before the SQL updates', () => {
  it('without docs/admin-tickets: the 4-argument list, no numbers, notes or owners, and a note saying why', async () => {
    level = 'standard';
    renderAt();
    const rows = await screen.findAllByTestId('support-row');
    expect(screen.queryByRole('columnheader', { name: 'Ticket' })).toBeNull();
    expect(within(rows[0]).getByText('Contact form')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Typed: pat@typed.example')).toBeInTheDocument();
    expect(screen.getAllByTestId('stat').map((s) => s.textContent)).toEqual(['Open: 3', 'In progress: 1', 'Completed: 2', 'Closed: 4', 'High priority: 1']);
    expect(screen.getAllByRole('note').some((n) => /docs\/admin-tickets/.test(n.textContent ?? ''))).toBe(true);
    expect(screen.getByRole('searchbox', { name: 'Search tickets' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Owner' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Source' })).not.toBeDisabled();
    const view = await openRow(0);
    expect(within(view).queryByRole('combobox', { name: 'Owner' })).toBeNull();
    fireEvent.mouseDown(within(view).getByRole('tab', { name: 'Internal note' }));
    expect(await within(view).findAllByText(/needs the database update in docs\/admin-tickets|need the database update in docs\/admin-tickets/)).not.toHaveLength(0);
    expect(within(view).queryByRole('button', { name: 'Add internal note' })).toBeNull();
    expect(rpc).not.toHaveBeenCalledWith('admin_support_ticket', expect.anything());
    fireEvent.mouseDown(within(view).getByRole('tab', { name: 'Reply to customer' }));
    fireEvent.change(await within(view).findByLabelText('Reply'), { target: { value: 'Thanks' } });
    fireEvent.click(within(view).getByRole('button', { name: 'Save and email' }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('admin-support-respond', { body: { id: 'r1', response: 'Thanks', status: 'completed', email: true, notify: true } }));
  });

  it('without either update: the old function still lists rows, the cards use the real statuses, the source filter is off', async () => {
    level = 'legacy';
    renderAt();
    const rows = await screen.findAllByTestId('support-row');
    expect(within(rows[0]).getByText('Contact form')).toBeInTheDocument();
    expect(within(rows[0]).queryByText(/Typed:/)).toBeNull();
    expect(screen.getAllByTestId('stat').map((s) => s.textContent)).toEqual(['Open: 3', 'In progress: 1', 'Completed: 2', 'Closed: 4', 'High priority: 1']);
    expect(screen.getByRole('combobox', { name: 'Source' })).toBeDisabled();
    expect(screen.getAllByRole('note').some((n) => /docs\/support-loop/.test(n.textContent ?? ''))).toBe(true);
  });

  it('a link to a ticket before docs/admin-tickets explains why it cannot open', async () => {
    level = 'standard';
    renderAt('/admin/support/BN-000002');
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Cannot open BN-000002', description: expect.stringContaining('docs/admin-tickets') })));
  });

  // docs/ticket-status-emails
  it('the status dropdown now goes through admin-support-respond, never admin_support_ticket_update; Closed is emailed by default', async () => {
    reply = { data: { saved: true, status: 'closed', notice: { sent: true } }, error: null };
    renderAt();
    const view = await openRow(0);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('admin_support_ticket', { _id: 'r1' }));
    await pick(within(view).getByRole('combobox', { name: 'Ticket status' }), 'Closed');
    const panel = within(view).getByTestId('status-change');
    expect(within(panel).getByRole('checkbox', { name: 'Email the requester about this status change' })).toHaveAttribute('data-state', 'checked');
    expect(invoke).not.toHaveBeenCalled();
    fireEvent.click(within(panel).getByRole('button', { name: 'Change status and email' }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('admin-support-respond', { body: { id: 'r1', status: 'closed', notify: true } }));
    expect(invoke.mock.calls[0][1]).not.toHaveProperty('body.response');
    expect(rpc).not.toHaveBeenCalledWith('admin_support_ticket_update', expect.anything());
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Status changed to Closed', description: expect.stringMatching(/requester was emailed/) })));
  });

  it('the checkbox is ticked for Completed, hidden for In progress; unticking sends notify: false', async () => {
    reply = { data: { saved: true, notice: { sent: false, reason: 'not_requested' } }, error: null };
    renderAt();
    const view = await openRow(0);
    await pick(within(view).getByRole('combobox', { name: 'Ticket status' }), 'In progress');
    expect(within(within(view).getByTestId('status-change')).queryByRole('checkbox')).toBeNull();
    await pick(within(view).getByRole('combobox', { name: 'Ticket status' }), 'Completed');
    const box = within(within(view).getByTestId('status-change')).getByRole('checkbox', { name: 'Email the requester about this status change' });
    expect(box).toHaveAttribute('data-state', 'checked');
    fireEvent.click(box);
    fireEvent.click(within(view).getByRole('button', { name: 'Change status' }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('admin-support-respond', { body: { id: 'r1', status: 'completed', notify: false } }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: 'Not emailed: you chose not to.' })));
  });

  it('In progress sends notify: false and says no email goes out for that status', async () => {
    reply = { data: { saved: true, status: 'in_progress', email: { sent: false, reason: 'no_reply_text' } }, error: null };
    renderAt();
    const view = await openRow(0);
    await pick(within(view).getByRole('combobox', { name: 'Ticket status' }), 'In progress');
    fireEvent.click(within(view).getByRole('button', { name: 'Change status' }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('admin-support-respond', { body: { id: 'r1', status: 'in_progress', notify: false } }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: 'No email is sent for this status.' })));
  });

  it('Reopen on a closed ticket: back to Open, no email', async () => {
    const before = ROWS[1].status;
    ROWS[1].status = 'closed';
    try {
      reply = { data: { saved: true, status: 'open' }, error: null };
      renderAt();
      const view = await openRow(1);
      expect(within(view).getByText(/arrive in the support@ mailbox/)).toBeInTheDocument();
      fireEvent.click(await within(view).findByRole('button', { name: 'Reopen' }));
      await waitFor(() => expect(invoke).toHaveBeenCalledWith('admin-support-respond', { body: { id: 'r2', status: 'open', notify: false } }));
    } finally {
      ROWS[1].status = before;
    }
  });

  it('the reply form shows the status checkbox when the reply resolves the ticket, and sends one request', async () => {
    renderAt();
    const view = await openRow(0);
    const box = within(view).getAllByRole('checkbox', { name: 'Email the requester about this status change' });
    expect(box).toHaveLength(1);
    fireEvent.click(box[0]);
    fireEvent.click(within(view).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('admin-support-respond', { body: { id: 'r1', response: '', status: 'completed', email: true, notify: false } }));
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('the timeline says whether the customer was told about Completed or Closed, and why not', async () => {
    EVENTS.push(
      { id: 'e8', kind: 'status', body: null, meta: { from: 'in_progress', to: 'closed', emailed: true } as never, created_at: '2026-12-22T13:00:00Z', actor_id: 's1', actor_name: 'Sam Super' },
      { id: 'e9', kind: 'status', body: null, meta: { from: 'open', to: 'completed', emailed: false, not_sent: 'no_email' } as never, created_at: '2026-12-22T14:00:00Z', actor_id: 's1', actor_name: 'Sam Super' },
    );
    try {
      renderAt();
      const view = await openRow(1);
      expect(await within(view).findByText(/^Status changed to Closed, customer emailed · Sam Super/)).toBeInTheDocument();
      expect(within(view).getByText(/^Status changed to Completed, customer not emailed \(no verified account email\)/)).toBeInTheDocument();
      expect(within(view).getByText(/^Sam Super changed the status from Open to In progress/)).toBeInTheDocument();
    } finally {
      EVENTS.splice(3);
    }
  });
});
