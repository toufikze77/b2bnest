// docs/leads-ai-spend: unsubscribe links for leads (ld_ tokens) confirm first, then call lead_unsubscribe.
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn(async (..._a: unknown[]) => ({ data: null, error: null as unknown }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: null, loading: false }) }));

import Unsubscribe, { LEAD_CONFIRM_TITLE, LEAD_UNSUBSCRIBED_TEXT, UNSUBSCRIBE_FAILED, UNSUBSCRIBED_TITLE } from './Unsubscribe';

const LEAD = `ld_${'a'.repeat(64)}`;
const visit = (search: string) => render(<MemoryRouter initialEntries={[`/unsubscribe${search}`]}><Unsubscribe /></MemoryRouter>);

describe('/unsubscribe for leads', () => {
  beforeEach(() => { rpc.mockReset(); rpc.mockResolvedValue({ data: null, error: null }); });

  it('asks to confirm first: opening the link alone changes nothing', () => {
    visit(`?token=${LEAD}`);
    expect(screen.getByRole('heading', { level: 1, name: LEAD_CONFIRM_TITLE })).toBeInTheDocument();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('confirm: one call to lead_unsubscribe, then the confirmation', async () => {
    visit(`?token=${LEAD}`);
    fireEvent.click(screen.getByRole('button', { name: 'Unsubscribe' }));
    expect(await screen.findByRole('heading', { level: 1, name: UNSUBSCRIBED_TITLE })).toBeInTheDocument();
    expect(screen.getByText(LEAD_UNSUBSCRIBED_TEXT)).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('lead_unsubscribe', { _token: LEAD });
  });

  it('a server failure is said honestly', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } });
    visit(`?token=${LEAD}`);
    fireEvent.click(screen.getByRole('button', { name: 'Unsubscribe' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(UNSUBSCRIBE_FAILED);
  });

  it('trial-email tokens keep the old one-click flow', async () => {
    visit(`?token=${'d'.repeat(64)}`);
    await screen.findByRole('heading', { level: 1, name: UNSUBSCRIBED_TITLE });
    expect(rpc).toHaveBeenCalledWith('email_unsubscribe', { _token: 'd'.repeat(64) });
  });
});
