// docs/leads-ai-spend: the "AI spend this month" card and the red/amber banner on the Platform overview.
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/lib/adminApi', async (orig) => ({ ...(await orig<typeof import('@/lib/adminApi')>()), adminRpc: (...a: unknown[]) => rpc(...a) }));
import AdminDashboard from '@/pages/admin/AdminDashboard';
import type { AiSpendMonth } from '@/lib/aiSpend';

const spend = (over: Partial<AiSpendMonth> = {}): AiSpendMonth => ({
  month: '2026-12', gbp: 12.5, gbp_per_usd: 0.8, calls: 1234, unpriced_calls: 0, threshold_gbp: 50, warn_percent: 80, percent: 25, level: 'ok',
  by_feature: [{ feature: 'ai_assistant', calls: 1000, usd_micros: 10_000_000, gbp: 8 }, { feature: 'public_help', calls: 234, usd_micros: 5_625_000, gbp: 4.5 }],
  updated_at: '2026-12-10T12:00:00Z', public_help_paused: false, alert_email_set: true, alerts: [], ...over,
});
const leads = { total: 12, last_7_days: 3, marketing_consent: 5, unsubscribed: 1, customers: 2 };

function stub(s: AiSpendMonth | Error) {
  rpc.mockImplementation(async (fn: string) => {
    if (fn === 'admin_ai_spend_month') { if (s instanceof Error) throw s; return s; }
    if (fn === 'admin_leads_summary') return leads;
    if (fn === 'admin_overview_stats') return {};
    return null;
  });
}
beforeEach(() => { rpc.mockReset(); });

describe('Platform overview: AI spend and leads', () => {
  it('below 80%: no banner; the card shows spend (estimate), %, calls, rate, features, link', async () => {
    stub(spend());
    render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
    const card = await screen.findByTestId('ai-spend-card');
    expect(screen.queryByTestId('ai-spend-banner')).toBeNull();
    expect(card).toHaveTextContent('£12.50 estimate');
    expect(card).toHaveTextContent('25% of £50');
    expect(card).toHaveTextContent('1,234 AI calls · converted at £0.80 per $1');
    expect(card).toHaveTextContent('AI assistant£8.00 · 1,000 calls');
    expect(card).toHaveTextContent('Homepage AI help (signed-out visitors)£4.50 · 234 calls');
    expect(card).toHaveTextContent('Last updated');
    expect(screen.getByRole('link', { name: 'AI spend details and settings' })).toHaveAttribute('href', '/admin/ai');
  });

  it('80%: amber banner', async () => {
    stub(spend({ gbp: 40, percent: 80, level: 'warning' }));
    render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
    const b = await screen.findByTestId('ai-spend-banner');
    expect(b).toHaveAttribute('data-tone', 'warning');
    expect(b).toHaveTextContent('AI spend warning. AI spend this month is £40.00 (estimate): 80% of the £50 threshold.');
  });

  it('100%: red banner, even when the alert email could not be sent', async () => {
    stub(spend({ gbp: 55, percent: 110, level: 'limit', alerts: [{ level: 'limit', status: 'failed', attempts: 3, last_error: 'resend_not_configured', sent_at: null }] }));
    render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
    const b = await screen.findByTestId('ai-spend-banner');
    expect(b).toHaveAttribute('data-tone', 'limit');
    expect(b).toHaveTextContent('AI spend over the threshold.');
    expect(screen.getByTestId('ai-spend-card')).toHaveTextContent('email sending (Resend) is not set up');
  });

  it('the Leads card: the five counts and a link to /admin/leads', async () => {
    stub(spend());
    render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
    const card = await screen.findByTestId('leads-card');
    await waitFor(() => expect(card).toHaveTextContent('Total12'));
    for (const t of ['Last 7 days3', 'With marketing consent5', 'Unsubscribed1', 'Became customers2']) expect(card).toHaveTextContent(t);
    expect(screen.getByRole('link', { name: 'Open leads' })).toHaveAttribute('href', '/admin/leads');
  });

  it('SQL not applied (or no access): the cards say so; no banner', async () => {
    rpc.mockImplementation(async (fn: string) => { if (fn === 'admin_overview_stats') return {}; throw new Error('x'); });
    render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
    expect(await screen.findAllByText(/Not available yet: the database changes for this card are not applied/)).toHaveLength(2);
    expect(screen.queryByTestId('ai-spend-banner')).toBeNull();
  });
});
