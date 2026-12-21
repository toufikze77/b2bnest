// docs/cleanup-1: templates are no longer sold. The Template Centre keeps its free workspace templates; every part that
// priced, sold or recorded a template purchase is gone, and this test fails if one comes back.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p: string) => fs.existsSync(path.join(ROOT, p));

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p, out); }
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}
const SELF = 'src/test/paidTemplatesRetired.test.ts';
const CODE = [...walk('src'), ...walk('supabase/functions')].filter((f) => f !== SELF && !f.endsWith('integrations/supabase/types.ts'));

describe('no template purchase path exists', () => {
  it('the purchase function, its price list and the checkout screens are deleted', () => {
    for (const p of [
      'supabase/functions/create-payment', 'supabase/functions/_shared/template-prices.ts',
      'supabase/functions/stripe-webhook/template_purchase_fixture.ts', 'supabase/functions/stripe-webhook/template_purchase_test.ts',
      'src/components/checkout/TemplatePurchaseStatus.tsx', 'src/components/checkout/CheckoutModal.tsx',
      'src/components/checkout/StripeCheckout.tsx', 'src/components/checkout/PaymentMethodSelector.tsx',
      'src/components/checkout/BuyerInformationForm.tsx',
    ]) expect(exists(p), p).toBe(false);
    expect(read('supabase/config.toml')).not.toContain('[functions.create-payment]');
  });

  it('no code calls create-payment, records a template purchase or reads user_documents', () => {
    for (const f of CODE) {
      const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
      expect(s, f).not.toMatch(/invoke\(\s*['"]create-payment['"]/);
      expect(s, f).not.toMatch(/template_purchase|recordTemplatePurchase|TemplatePurchaseStatus/);
      expect(s, f).not.toMatch(/from\(\s*['"]user_documents['"]\s*\)/);
    }
  });

  it('the Stripe webhook still handles subscriptions and AI top-ups, and nothing for templates', () => {
    const h = read('supabase/functions/stripe-webhook/handler.ts');
    expect(h).toContain('isTopupSession');
    expect(h).toContain('customer.subscription.updated');
    expect(h).not.toMatch(/template/i);
  });

  it('templates carry no price, and no screen offers to buy one', () => {
    expect(read('src/types/template.ts')).not.toMatch(/\bprice\b|currency|priceRange/);
    expect(read('src/data/sampleTemplates.ts')).not.toMatch(/\bprice:/);
    expect(read('src/pages/PaymentSuccess.tsx')).not.toMatch(/template/i);
    for (const f of CODE.filter((x) => x.endsWith('.tsx'))) {
      expect(fs.readFileSync(path.join(ROOT, f), 'utf8'), f).not.toMatch(/Buy Now|Buy template|Purchase template/i);
    }
    for (const f of ['FinancialForms', 'HumanResources', 'Operations', 'LegalDocuments']) {
      expect(read(`src/pages/categories/${f}.tsx`), f).not.toMatch(/htmlFor="price"/);
    }
  });

  it('the subscription return page still creates the subscription invoice', () => {
    expect(read('src/pages/PaymentSuccess.tsx')).toContain("invoke('create-subscription-invoice'");
  });
});
