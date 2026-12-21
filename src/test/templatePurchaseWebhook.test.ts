// docs/security-1: stripe-webhook records a paid template purchase exactly once, and only after Stripe says it is paid.
// The handler runs here with an in-memory store: no Stripe, no database.
import { describe, expect, it } from 'vitest';
import { makeHandler, type Store } from '../../supabase/functions/stripe-webhook/handler';
import { purchaseStore, templateSession } from '../../supabase/functions/stripe-webhook/template_purchase_fixture';

const post = (h: (r: Request) => Promise<Response>, event: unknown) =>
  h(new Request('http://x', { method: 'POST', headers: { 'stripe-signature': 't' }, body: JSON.stringify(event) }));
const ev = (id: string, object: unknown, type = 'checkout.session.completed') => ({ id, type, created: 1, data: { object } });

describe('stripe-webhook: template purchases', () => {
  it('records a paid purchase once, however often it is delivered', async () => {
    const store = purchaseStore();
    const h = makeHandler({ store: store as unknown as Store, stripe: {}, verify: async (b: string) => JSON.parse(b) });
    for (const id of ['evt_1', 'evt_1', 'evt_2']) expect((await post(h, ev(id, templateSession({})))).status).toBe(200);
    expect(store.purchases).toEqual([{ userId: 'u-1', templateId: '1' }]);
    expect(store.payments.get('cs_t')).toMatchObject({ status: 'completed', metadata: { template_id: '1', user_id: 'u-1' } });
  });

  it('records nothing for an unpaid session or a mismatched buyer', async () => {
    const store = purchaseStore();
    const h = makeHandler({ store: store as unknown as Store, stripe: {}, verify: async (b: string) => JSON.parse(b) });
    await post(h, ev('evt_1', templateSession({ payment_status: 'unpaid' })));
    await post(h, ev('evt_2', templateSession({ client_reference_id: 'someone-else' })));
    expect(store.purchases).toEqual([]);
    expect(store.payments.get('cs_t')?.status).toBe('pending');
  });
});
