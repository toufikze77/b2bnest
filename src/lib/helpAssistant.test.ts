import { describe, expect, it } from 'vitest';
import { OTHER_CURRENCY_ANSWER, PRICING_LINK, answerQuestion } from './helpAssistant';
import { CURRENCY_FAQ_ANSWER } from '@/lib/pricingCurrency';
import { PLANS } from '@/lib/plans';


describe('Phase 39: top-ups and the free tier', () => {
  it('"Can I buy top-ups?" → top-ups are not available yet', () => {
    expect(answerQuestion('Can I buy top-ups?').text).toBe('Top-ups are not available yet.');
    expect(answerQuestion('can I top up my AI credits').text).toBe('Top-ups are not available yet.');
  });
  it('the free tools stay free after the trial; saving needs a free account', () => {
    const a = answerQuestion('What happens to the free tools after my trial?').text;
    expect(a).toMatch(/stay free after a trial ends/);
    expect(a).toMatch(/With a free account you can save your work/);
    expect(answerQuestion('Is there a free trial?').text).toMatch(/14-day free trial/); // unchanged
  });
});

describe('currency questions (US dollar and euro pricing are live)', () => {
  const SUGGESTIONS = ['What plans do you offer?', 'Is there a free trial?'];

  it.each(['Can I pay in dollars', 'do you accept USD', 'which currency are prices in', 'How much in dollars?', 'Can I pay in pounds sterling?', 'Do you take GBP?', 'can I pay in euros', 'Do you accept EUR?', 'Are prices in €?'])(
    '"%s" → the shared currency answer, the Pricing page and two suggestions',
    (question) => {
      const a = answerQuestion(question);
      expect(a.text).toBe(CURRENCY_FAQ_ANSWER);
      expect(a.links).toEqual([PRICING_LINK]);
      expect(a.suggestions).toEqual(SUGGESTIONS);
    },
  );

  it.each(['Can I pay in yen?', 'Can I pay in Canadian dollars?', 'Do you take Swiss francs?'])(
    '"%s" → says plainly: pounds, US dollars and euros only',
    (question) => {
      const a = answerQuestion(question);
      expect(a.text).toBe(OTHER_CURRENCY_ANSWER);
      expect(a.text).toMatch(/^Plans are available in pounds \(GBP\), US dollars \(USD\) and euros \(EUR\) only, not in other currencies\./);
      expect(a.text).toContain(CURRENCY_FAQ_ANSWER);
      expect(a.links).toEqual([PRICING_LINK]);
      expect(a.suggestions).toEqual(SUGGESTIONS);
    },
  );

  it('"what plans do you offer" still returns the plans list', () => {
    const a = answerQuestion('what plans do you offer').text;
    expect(a).toMatch(new RegExp(`^There are ${PLANS.length} plans\\.`));
    for (const p of PLANS) expect(a).toContain(`${p.name}: £${p.monthly} a month`);
  });

  it('"eur" inside another word (Europe) is not a currency question', () => {
    expect(answerQuestion('Do you have customers in Europe?').text).not.toBe(OTHER_CURRENCY_ANSWER);
  });
});
