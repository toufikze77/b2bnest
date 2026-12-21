// docs/security-1: create-payment charges the price in supabase/functions/_shared/template-prices.ts, a copy of
// src/data/sampleTemplates.ts (Edge Functions cannot import from src/). This fails if the copy and the app differ in any
// template id, title or price, or if a template is not priced in GBP, so the price shown and the price charged agree.
import { describe, expect, it } from 'vitest';
import { sampleTemplates } from '@/data/sampleTemplates';
import { TEMPLATE_PRICES, builtInTemplatePrice } from '../../supabase/functions/_shared/template-prices';

describe('template prices: the Edge Function copy matches the app', () => {
  it('same templates, in the same order, with the same title and price in pence', () => {
    expect(TEMPLATE_PRICES.map((t) => ({ ...t }))).toEqual(
      sampleTemplates.map((t) => ({ id: t.id, title: t.title, pence: Math.round(t.price * 100) })),
    );
  });

  it('every built-in template is priced in GBP, so the server can charge GBP', () => {
    expect(sampleTemplates.filter((t) => t.currency !== 'GBP').map((t) => t.id)).toEqual([]);
  });

  it('looks a template up by id only', () => {
    expect(builtInTemplatePrice('1')?.pence).toBe(1999);
    expect(builtInTemplatePrice('nope')).toBeUndefined();
  });
});
