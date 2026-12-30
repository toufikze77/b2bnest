// The help assistant once EUR_PRICING_ENABLED is on: euros are a currency we offer, not "only pounds and dollars".
import { describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/plans', async () => ({ ...(await vi.importActual<object>('@/lib/plans')), USD_PRICING_ENABLED: true, EUR_PRICING_ENABLED: true }));

import { OTHER_CURRENCY_ANSWER, PRICING_LINK, answerQuestion, eurPriceLine } from './helpAssistant';
import { CURRENCY_FAQ_ANSWER } from '@/lib/pricingCurrency';
import { PLANS } from '@/lib/plans';

describe('help assistant with euros on', () => {
  it.each(['can I pay in euros', 'Do you accept EUR?', 'Are prices in €?', 'which currency are prices in'])('"%s" → the shared answer, naming euros', (q) => {
    const a = answerQuestion(q);
    expect(a.text).toBe(CURRENCY_FAQ_ANSWER);
    expect(a.text).toContain('euros (EUR)');
    expect(a.links).toEqual([PRICING_LINK]);
    expect(a.suggestions).toEqual(['What plans do you offer?', 'Is there a free trial?']);
  });

  it('another currency gets "pounds, US dollars and euros only"', () => {
    expect(answerQuestion('Can I pay in yen?').text).toBe(OTHER_CURRENCY_ANSWER);
    expect(OTHER_CURRENCY_ANSWER).toMatch(/^Plans are available in pounds \(GBP\), US dollars \(USD\) and euros \(EUR\) only, not in other currencies\./);
  });

  it('the plans answer lists euro prices from the catalogue', () => {
    const a = answerQuestion('what plans do you offer').text;
    expect(a).toContain('You can pay in pounds (GBP), US dollars (USD) or euros (EUR):');
    expect(a).toContain(eurPriceLine());
    for (const p of PLANS) expect(a).toContain(`${p.name} €${p.eurMonthly} a month or €${p.eurAnnual.toLocaleString('en-IE')} a year`);
  });
});
