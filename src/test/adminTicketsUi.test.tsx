// docs/admin-tickets: the in-app feedback dialog shows the ticket number the database gave the message, and the
// platform ticketing code stays apart from the customer support desk.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const inserted: Record<string, unknown>[] = [];
let readBack: { data: unknown; error: unknown } = { data: { ticket_number: 'BN-000123' }, error: null };
const toast = vi.fn();
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/components/ui/use-toast', () => ({ toast: (...a: unknown[]) => toast(...a) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      insert: async (row: Record<string, unknown>) => { inserted.push(row); return { error: null }; },
      select: (cols: string) => ({ eq: (k: string, v: string) => ({ maybeSingle: async () => (cols === 'ticket_number' && k === 'id' && v === inserted[0]?.id ? readBack : { data: null, error: null }) }) }),
    }),
  },
}));

import SupportFeedbackDialog from '@/components/SupportFeedbackDialog';

const send = async () => {
  const onOpenChange = vi.fn();
  render(<MemoryRouter><SupportFeedbackDialog open onOpenChange={onOpenChange} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: /I found a bug/ }));
  fireEvent.change(screen.getByPlaceholderText('Tell us more...'), { target: { value: 'It broke' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send Feedback' }));
  return onOpenChange;
};

beforeEach(() => { inserted.length = 0; toast.mockClear(); readBack = { data: { ticket_number: 'BN-000123' }, error: null }; });

describe('in-app feedback dialog', () => {
  it('after sending, shows "Thanks. Your reference is BN-000123", read back from the person\'s own row', async () => {
    const onOpenChange = await send();
    expect(await screen.findByRole('status')).toHaveTextContent('Thanks. Your reference is BN-000123');
    expect(inserted).toHaveLength(1);
    expect(inserted[0].id).toMatch(/^[0-9a-f-]{36}$/);
    expect(inserted[0]).not.toHaveProperty('ticket_number'); // the browser never sets a number
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' }).find((b) => !b.querySelector('svg'))!);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('before the SQL (no column): sent once, the old thank-you, the dialog closes', async () => {
    readBack = { data: null, error: { code: '42703', message: 'column feedback_requests.ticket_number does not exist' } };
    const onOpenChange = await send();
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: 'Thank you!', description: 'Your feedback has been sent to our team.' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(inserted).toHaveLength(1);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('a value that is not a BN number is never shown', async () => {
    readBack = { data: { ticket_number: '<b>x</b>' }, error: null };
    await send();
    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(screen.queryByText(/Your reference/)).toBeNull();
  });
});

// ------------------------------------------------------------------------------------- separate from the customer desk
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const PLATFORM = [
  'src/pages/admin/AdminSupport.tsx', 'src/lib/supportAdmin.ts', 'src/components/SupportFeedbackDialog.tsx', 'src/hooks/useUnassignedTickets.ts',
  ...walk('src/components/admin/support'),
  ...walk('supabase/functions/admin-support-respond'), ...walk('supabase/functions/send-contact-email'),
  'docs/admin-tickets/proposal.sql',
].filter((f) => !/\.test\.tsx?$/.test(f));
const DESK = /support_tickets|support_messages|support_agents|support_email_outbox|support_customers|supportService|components\/support\/|pages\/Support(Desk|Portal)|\bT-\d{5}\b/;

describe('platform tickets stay apart from the customer support desk', () => {
  it('no platform ticket file imports or names the customer desk (support_tickets, supportService, its pages)', () => {
    expect(PLATFORM.length).toBeGreaterThan(8);
    // Comment lines may say "separate from support_tickets"; code may not touch it.
    const code = (f: string) => readFileSync(f, 'utf8').split('\n').filter((l) => !/^\s*(\/\/|--|\*|\/\*)/.test(l)).join('\n');
    expect(PLATFORM.filter((f) => DESK.test(code(f)))).toEqual([]);
  });

  it('the guard catches a desk import and leaves the platform names alone', () => {
    for (const bad of ["import { x } from '@/services/supportService'", "from('support_tickets')", "import TicketThread from '@/components/support/TicketThread'", 'T-00013'])
      expect(DESK.test(bad), bad).toBe(true);
    for (const fine of ["from('feedback_requests')", 'platform_ticket_events', 'BN-000123', 'admin_support_ticket']) expect(DESK.test(fine), fine).toBe(false);
  });

  it('platform ticket numbers look nothing like desk references', () => {
    expect(readFileSync('docs/admin-tickets/proposal.sql', 'utf8')).toMatch(/'BN-' \|\|/);
    expect(readFileSync('src/lib/supportAdmin.ts', 'utf8')).toMatch(/\^BN-\[0-9\]\{6,\}\$/);
  });
});
