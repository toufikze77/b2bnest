// docs/region-followup: when top-ups can't be bought, the three packs show disabled "Not available yet" with a short
// line, instead of live Buy buttons that fail. The check is read-only ({ mode: 'status' }); only a clear "no" disables.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const st = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/hooks/useAiCredits', () => ({ useAiCredits: () => ({ credits: null, refetch: vi.fn() }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  functions: { invoke: (...a: unknown[]) => st.invoke(...a) },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
} }));

import AiTopupCard from './AiTopupCard';
import { TOPUP_NOT_AVAILABLE_LABEL, TOPUP_NOT_AVAILABLE_LINE, topupAvailability } from '@/lib/aiTopups';

const show = (offer: 'buy' | 'plan_first' | 'company' = 'buy') => render(<MemoryRouter><AiTopupCard offer={offer} /></MemoryRouter>);
const fnError = (status: number, body: unknown) => ({ data: null, error: { message: 'x', context: { status, json: async () => body } } });

beforeEach(() => { st.invoke.mockReset(); });

describe('topupAvailability', () => {
  it('only a clear answer changes the state', () => {
    expect(topupAvailability({ available: true }, null)).toBe('available');
    expect(topupAvailability({ available: false }, null)).toBe('unavailable');
    expect(topupAvailability(null, { error: 'topups_disabled' })).toBe('unavailable');
    expect(topupAvailability(null, { error: 'Unauthorized' })).toBe('unknown');
    expect(topupAvailability(undefined, null)).toBe('unknown');
    expect(topupAvailability({ available: 'no' }, null)).toBe('unknown');
  });
});

describe('Top-up card availability', () => {
  it('asks with the read-only status call, never a pack id', async () => {
    st.invoke.mockResolvedValue({ data: { available: true }, error: null });
    show();
    await waitFor(() => expect(st.invoke).toHaveBeenCalledWith('create-ai-topup-checkout', { body: { mode: 'status' } }));
    expect(st.invoke).toHaveBeenCalledTimes(1);
  });

  it('not available: three disabled "Not available yet" packs and the short line; no Buy button', async () => {
    st.invoke.mockResolvedValue({ data: { available: false, error: 'topups_disabled' }, error: null });
    show();
    expect(await screen.findByTestId('topup-not-available')).toHaveTextContent(TOPUP_NOT_AVAILABLE_LINE);
    const card = screen.getByTestId('ai-topup-card');
    const packs = within(card).getAllByRole('button', { name: new RegExp(TOPUP_NOT_AVAILABLE_LABEL) });
    expect(packs).toHaveLength(3);
    for (const b of packs) { expect(b).toBeDisabled(); expect(b).toHaveTextContent(TOPUP_NOT_AVAILABLE_LABEL); }
    expect(within(card).queryByRole('button', { name: /^Buy / })).toBeNull();
    expect(TOPUP_NOT_AVAILABLE_LINE).not.toMatch(/coming soon/i);
  });

  it('an older deployment answering 503 topups_disabled also shows "Not available yet"', async () => {
    st.invoke.mockResolvedValue(fnError(503, { error: 'topups_disabled', message: "Top-ups aren't available yet." }));
    show();
    expect(await screen.findByTestId('topup-not-available')).toBeInTheDocument();
  });

  it('available, or an unclear answer: the Buy buttons stay as today', async () => {
    for (const answer of [{ data: { available: true }, error: null }, fnError(500, { error: 'boom' })]) {
      st.invoke.mockReset(); st.invoke.mockResolvedValue(answer);
      const { unmount } = show();
      await waitFor(() => expect(st.invoke).toHaveBeenCalled());
      await new Promise((r) => setTimeout(r, 0));
      expect(screen.getAllByRole('button', { name: /^Buy / })).toHaveLength(3);
      for (const b of screen.getAllByRole('button', { name: /^Buy / })) expect(b).not.toBeDisabled();
      expect(screen.queryByTestId('topup-not-available')).toBeNull();
      unmount();
    }
  });

  it('no status call when the person can\'t buy (plan first, company)', () => {
    show('plan_first'); show('company');
    expect(st.invoke).not.toHaveBeenCalled();
  });
});
