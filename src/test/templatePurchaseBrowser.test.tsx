// docs/security-1: the browser sends only the template id, never a price, and never records a purchase itself.
// Supabase is mocked: nothing is sent, charged or written.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ invokes: [] as { fn: string; body: unknown }[], answer: { data: { url: null } as unknown, error: null as unknown } }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: async (fn: string, opts: { body: unknown }) => { st.invokes.push({ fn, body: opts.body }); return st.answer; } } },
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));

import StripeCheckout from '@/components/checkout/StripeCheckout';
import TemplatePurchaseStatus, { PURCHASE_SLOW_MESSAGE } from '@/components/checkout/TemplatePurchaseStatus';

beforeEach(() => { st.invokes.length = 0; st.answer = { data: { url: null }, error: null }; });

describe('checkout: the browser never sets the price', () => {
  it('sends only the template id and the buyer details', async () => {
    const buyer = { fullName: 'Ana', companyName: 'Ana Ltd', email: 'ana@example.test', contactNumber: '0100' };
    render(<StripeCheckout templateId="5" amount={0.01} currency="GBP" itemName="Cheap" onSuccess={vi.fn()} onError={vi.fn()} onCancel={vi.fn()} buyerInfo={buyer} />);
    fireEvent.click(screen.getByRole('button', { name: /Pay with Stripe/ }));
    await waitFor(() => expect(st.invokes).toHaveLength(1));
    expect(st.invokes[0]).toEqual({ fn: 'create-payment', body: { template_id: '5', buyerInfo: buyer } });
  });

  it('"included in your plan": no Stripe page, the template is handed over', async () => {
    st.answer = { data: { included: true, message: 'Included' }, error: null };
    const onSuccess = vi.fn();
    render(<StripeCheckout templateId="5" amount={49.99} currency="GBP" itemName="Plan" onSuccess={onSuccess} onError={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Pay with Stripe/ }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith({ included: true, message: 'Included' }));
  });
});

describe('after Stripe: wait for the server record', () => {
  it('offers the download once the server has recorded the purchase', async () => {
    let n = 0;
    const read = vi.fn(async () => (++n < 3 ? { status: 'pending', templateId: '1' } : { status: 'completed', templateId: '1' }));
    render(<TemplatePurchaseStatus sessionId="cs_1" templateId="1" read={read} intervalMs={0} />);
    expect(screen.getByTestId('purchase-waiting')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('purchase-recorded')).toBeTruthy());
    expect(screen.getByRole('button', { name: /Download your template/ })).toBeTruthy();
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('says plainly when the record is slow, and never offers the download', async () => {
    const read = vi.fn(async () => null);
    render(<TemplatePurchaseStatus sessionId="cs_1" templateId="1" read={read} intervalMs={0} />);
    await waitFor(() => expect(screen.getByTestId('purchase-slow').textContent).toBe(PURCHASE_SLOW_MESSAGE));
    expect(screen.queryByRole('button', { name: /Download/ })).toBeNull();
  });

  it('a completed payment for a different template does not count', async () => {
    const read = vi.fn(async () => ({ status: 'completed', templateId: '9' }));
    render(<TemplatePurchaseStatus sessionId="cs_1" templateId="1" read={read} intervalMs={0} />);
    await waitFor(() => expect(screen.getByTestId('purchase-slow')).toBeTruthy());
  });
});

describe('guard: nothing in src/ writes user_documents', () => {
  it('no insert, upsert or update of user_documents from the browser', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) && !p.endsWith('types.ts')) files.push(p); } };
    walk(join(__dirname, '..'));
    const writers = files.filter((p) => /from\(\s*['"]user_documents['"]\s*\)\s*\.\s*(insert|upsert|update)/.test(readFileSync(p, 'utf8').replace(/\s+/g, ' ')));
    expect(writers).toEqual([]);
  });
});
