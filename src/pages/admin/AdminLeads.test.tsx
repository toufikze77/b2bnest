// docs/leads-ai-spend: /admin/leads reads and changes leads only through the admin_* functions.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/lib/adminApi', () => ({ adminRpc: (...a: unknown[]) => rpc(...a) }));
const toast = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
import AdminLeads from './AdminLeads';

const ROWS = [
  { id: 'l1', name: 'Ann Example', email: 'ann@example.test', marketing_consent: true, consent_at: '2026-12-01T10:00:00Z', consent_text_version: 'lead-form-v1',
    source: '/pricing', language: 'en-GB', unsubscribed_at: null, status: 'new', first_question: 'Does it do invoices?', first_seen_at: '2026-12-01T10:00:00Z',
    last_seen_at: '2026-12-02T10:00:00Z', became_customer: true },
  { id: 'l2', name: 'Bo Example', email: 'bo@example.test', marketing_consent: false, consent_at: '2026-12-03T10:00:00Z', consent_text_version: 'lead-form-v1',
    source: '/', language: 'en-GB', unsubscribed_at: null, status: 'contacted', first_question: null, first_seen_at: '2026-12-03T10:00:00Z',
    last_seen_at: '2026-12-03T10:00:00Z', became_customer: false },
];

beforeEach(() => {
  rpc.mockReset(); toast.mockReset();
  rpc.mockImplementation(async (fn: string) => {
    if (fn === 'admin_list_leads') return { total: 2, rows: ROWS };
    if (fn === 'admin_export_leads') return [ROWS[0]];
    return { ok: true };
  });
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});
const show = async () => {
  render(<MemoryRouter><AdminLeads /></MemoryRouter>);
  await waitFor(() => expect(screen.getAllByTestId('lead-row')).toHaveLength(2));
};

describe('/admin/leads', () => {
  it('lists leads with consent status, source, first question and "became a customer"', async () => {
    await show();
    expect(rpc).toHaveBeenCalledWith('admin_list_leads', { p_search: null, p_filter: 'all', p_limit: 100, p_offset: 0 });
    const [ann, bo] = screen.getAllByTestId('lead-row');
    expect(ann).toHaveTextContent('Marketing: yes');
    expect(ann).toHaveTextContent('Became a customer');
    expect(ann).toHaveTextContent('Does it do invoices?');
    expect(ann).toHaveTextContent('/pricing');
    expect(bo).toHaveTextContent('No marketing: their question only');
  });

  it('search and filter go to the database function', async () => {
    await show();
    fireEvent.change(screen.getByLabelText('Search name or email'), { target: { value: ' ann ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('admin_list_leads', { p_search: 'ann', p_filter: 'all', p_limit: 100, p_offset: 0 }));
    fireEvent.change(screen.getByLabelText('Show'), { target: { value: 'consent' } });
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('admin_list_leads', { p_search: 'ann', p_filter: 'consent', p_limit: 100, p_offset: 0 }));
  });

  it('status change: admin_set_lead_status', async () => {
    await show();
    fireEvent.change(screen.getByLabelText('Status for Ann Example'), { target: { value: 'do_not_contact' } });
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('admin_set_lead_status', { p_id: 'l1', p_status: 'do_not_contact' }));
  });

  it('two exports: marketing (consent only) and all enquiries', async () => {
    await show();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Export for marketing (consent only)' })); });
    expect(rpc).toHaveBeenCalledWith('admin_export_leads', { p_kind: 'marketing' });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Export all enquiries' })); });
    expect(rpc).toHaveBeenCalledWith('admin_export_leads', { p_kind: 'all' });
  });

  it('delete asks to confirm (permanent) before calling admin_delete_lead; cancel does nothing', async () => {
    await show();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Bo Example' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Delete this lead permanently?');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(rpc).not.toHaveBeenCalledWith('admin_delete_lead', expect.anything());
    fireEvent.click(screen.getByRole('button', { name: 'Delete Bo Example' }));
    await act(async () => { fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete permanently' })); });
    expect(rpc).toHaveBeenCalledWith('admin_delete_lead', { p_id: 'l2' });
  });

  it('not applied yet (or not allowed): says so instead of an empty list', async () => {
    rpc.mockRejectedValue(new Error('Not authorized'));
    render(<MemoryRouter><AdminLeads /></MemoryRouter>);
    expect(await screen.findByText(/Leads are not available yet/)).toBeInTheDocument();
  });
});
