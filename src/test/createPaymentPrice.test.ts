// docs/security-1: create-payment decides the price on the server. The handler runs here with an in-memory Stripe:
// nothing is sent to Stripe or the database. (The Deno tests in supabase/functions/create-payment cover the same rules.)
import { describe, expect, it } from 'vitest';
import { createPayment, type AccessState, type PaymentDeps } from '../../supabase/functions/create-payment/handler';
import { fakeStripe } from '../../supabase/functions/_shared/stripe_fake_test';

const user = { id: 'u-1', email: 'buyer@example.test' };
const setup = (access: AccessState | null = 'trial_ended') => {
  const f = fakeStripe({ customers: [] });
  const recorded: Record<string, unknown>[] = [];
  const deps: PaymentDeps = {
    stripe: f.stripe, storedCustomerId: async () => null, recordPayment: async (a) => { recorded.push(a); },
    catalogTemplate: async (id) => (id === 'kit' ? { id: 'c-1', title: 'Kit', pence: 0 } : null),
    accessState: async () => access,
  };
  const charged = () => f.writes.filter((w) => w.op === 'checkout.sessions.create').map((w) => w.params.line_items[0].price_data);
  return { deps, recorded, charged };
};

describe('create-payment: the server sets the price', () => {
  it('refuses a price, currency or name sent by the browser', async () => {
    for (const extra of [{ amount: 50 }, { currency: 'usd' }, { itemName: 'x' }]) {
      const s = setup();
      const r = await createPayment(user, { template_id: '5', ...extra }, 'https://app.test', s.deps);
      expect(r.status).toBe(400);
      expect(s.charged()).toEqual([]);
    }
  });

  it('charges the server price in GBP with the server title', async () => {
    const s = setup();
    const r = await createPayment(user, { template_id: '5' }, 'https://app.test', s.deps);
    expect(r.status).toBe(200);
    expect(s.charged()).toEqual([{ currency: 'gbp', product_data: { name: 'Business Plan Template - Comprehensive' }, unit_amount: 4999 }]);
    expect(s.recorded[0]).toMatchObject({ p_amount: 4999, p_currency: 'gbp' });
  });

  it('refuses unknown and zero-price templates', async () => {
    for (const id of ['999', '2', 'kit']) {
      const s = setup();
      const r = await createPayment(user, { template_id: id }, 'https://app.test', s.deps);
      expect([400, 404]).toContain(r.status);
      expect(s.charged()).toEqual([]);
    }
  });

  it('does not charge a person whose plan or trial includes templates', async () => {
    const s = setup('subscribed');
    const r = await createPayment(user, { template_id: '5' }, 'https://app.test', s.deps);
    expect(r.body).toMatchObject({ included: true });
    expect(s.charged()).toEqual([]);
  });
});
