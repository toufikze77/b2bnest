// docs/region-followup: the Edge Functions use a generated copy of the US state rates (they are deployed on their own and
// cannot import from src/). This fails if the copy and src/lib/usSalesTax.ts differ in any rate, name, note, version,
// review date or the disclaimer, so the AI assistant can only quote the rates the app uses.
import { describe, expect, it } from 'vitest';
import * as app from '@/lib/usSalesTax';
import * as copy from '../../supabase/functions/_shared/us-sales-tax-rates';

describe('US sales tax: the Edge Function copy matches the app table', () => {
  it('same version, review date and disclaimer', () => {
    expect(copy.US_SALES_TAX_TABLE_VERSION).toBe(app.US_SALES_TAX_TABLE_VERSION);
    expect(copy.lastReviewed).toBe(app.lastReviewed);
    expect(copy.US_SALES_TAX_DISCLAIMER).toBe(app.US_SALES_TAX_DISCLAIMER);
  });

  it('same states, in the same order, with the same name, rate, confirmed flag and note', () => {
    const pick = (s: { code: string; name: string; rate: number; confirmed: boolean; note?: string }) => ({ code: s.code, name: s.name, rate: s.rate, confirmed: s.confirmed, note: s.note ?? null });
    expect(copy.US_STATE_RATES.map(pick)).toEqual(app.US_STATE_RATES.map(pick));
    expect(copy.usStateRate('TX')?.rate).toBe(app.usState('TX')?.rate);
    expect(copy.usStateRate('ZZ')).toBeUndefined();
  });
});
