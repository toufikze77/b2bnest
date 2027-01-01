import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import LiveCostSavingsCalculator from './LiveCostSavingsCalculator';
import {
  BENCHMARKS, MAX_TEAM, MIN_TEAM, USD_PER_GBP, b2bnestGbp, benchmarkUsd, planForTeam, usdToGbp,
} from '@/lib/costComparison';
import { PLANS } from '@/lib/plans';

const bonsai = BENCHMARKS.find((b) => b.id === 'bonsai')!;
const zoho = BENCHMARKS.find((b) => b.id === 'zoho-one')!;
const plan = (id: string) => PLANS.find((p) => p.id === id)!;

describe('cost comparison maths', () => {
  it('per-user totals at 25, 50 and 100 users', () => {
    expect([benchmarkUsd(bonsai, 25), benchmarkUsd(zoho, 25)]).toEqual([475, 925]);
    expect([benchmarkUsd(bonsai, 50), benchmarkUsd(zoho, 50)]).toEqual([950, 1850]);
    expect([benchmarkUsd(bonsai, 100), benchmarkUsd(zoho, 100)]).toEqual([1900, 3700]);
  });

  it('the slider runs from 1 to the Scale plan size (100)', () => {
    expect(MIN_TEAM).toBe(1);
    expect(MAX_TEAM).toBe(plan('enterprise').users);
    expect(MAX_TEAM).toBe(100);
  });

  it('B2BNEST is Solo at 1, Business from 2 to 50 and Scale from 51 to 100, at the plan prices', () => {
    expect(planForTeam(1)).toBe(plan('starter'));
    for (let n = 2; n <= 50; n++) expect(planForTeam(n)).toBe(plan('professional'));
    for (let n = 51; n <= 100; n++) expect(planForTeam(n)).toBe(plan('enterprise'));
    expect([b2bnestGbp(1), b2bnestGbp(25), b2bnestGbp(100)]).toEqual([plan('starter').monthly, plan('professional').monthly, plan('enterprise').monthly]);
  });

  it('converts with the USD_PER_GBP constant', () => {
    expect(USD_PER_GBP).toBe(1.27);
    expect(usdToGbp(475)).toBe(Math.round(475 / USD_PER_GBP));
    expect(usdToGbp(3700)).toBe(2913);
  });
});

describe('cost comparison on the page', () => {
  const slide = (n: number) => fireEvent.change(screen.getByRole('slider', { name: /Team size/ }), { target: { value: String(n) } });

  it('starts at 25 users and follows the slider, switching plan at 1, 2, 50 and 51', () => {
    render(<LiveCostSavingsCalculator />);
    expect(screen.getByTestId('cost-bonsai-usd')).toHaveTextContent('$475 a month');
    expect(screen.getByTestId('cost-zoho-one-usd')).toHaveTextContent('$925 a month');
    expect(screen.getByTestId('cost-b2bnest-plan')).toHaveTextContent('Business');
    expect(screen.getByTestId('cost-b2bnest-gbp')).toHaveTextContent('£59 a month');
    const cases: [number, string, number][] = [[1, 'Solo', 19], [2, 'Business', 59], [50, 'Business', 59], [51, 'Scale', 89], [100, 'Scale', 89]];
    for (const [n, name, price] of cases) {
      slide(n);
      expect(screen.getByTestId('cost-b2bnest-plan')).toHaveTextContent(name);
      expect(screen.getByTestId('cost-b2bnest-gbp')).toHaveTextContent(`£${price} a month`);
    }
    expect(screen.getByTestId('cost-bonsai-usd')).toHaveTextContent('$1,900 a month');
    expect(screen.getByTestId('cost-zoho-one-usd')).toHaveTextContent('$3,700 a month');
  });

  it('names each vendor as plain text (no links), keeps the sources in the data, and states the caption and rate', () => {
    const { container } = render(<LiveCostSavingsCalculator />);
    expect(container.querySelectorAll('a')).toHaveLength(0);
    expect(screen.getByTestId('cost-bonsai')).toHaveTextContent('Bonsai Essentials');
    expect(screen.getByTestId('cost-bonsai')).toHaveTextContent('$19 per user per month, billed annually');
    expect(screen.getByTestId('cost-zoho-one')).toHaveTextContent('Zoho One');
    expect(screen.getByTestId('cost-zoho-one')).toHaveTextContent('$37 per user per month, billed annually');
    expect(BENCHMARKS.map((b) => [b.id, b.source, b.checked])).toEqual([
      ['bonsai', 'https://www.hellobonsai.com/blog/freelance-software-starting-prices', 'December 2026'],
      ['zoho-one', 'https://dupple.com/learn/best-small-business-management-software', 'December 2026'],
    ]);
    expect(container.textContent).toContain("Published list prices before add-ons, checked December 2026. Zoho One's $37 is its first-year rate. A comparison of two products, not the whole market.");
    expect(container.textContent).toContain('converted at $1.27 to £1');
    expect(container.textContent).not.toMatch(/not verified/i);
  });
});

describe('cost comparison heading', () => {
  it('has the new title and intro', () => {
    render(<LiveCostSavingsCalculator />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('What the same team costs on per-user tools');
    expect(screen.getByText('Many tools charge per user, so the bill rises with every hire. B2BNEST plans are flat, with team limits. Move the slider to your team size.')).toBeInTheDocument();
  });
});

describe('cost comparison counts users, not people', () => {
  it('shows "25 users", "1 user" and plan notes in users', () => {
    const { container } = render(<LiveCostSavingsCalculator />);
    const slider = screen.getByRole('slider', { name: /Team size/ });
    expect(container).toHaveTextContent('25 users');
    expect(slider).toHaveAttribute('aria-valuetext', '25 users');
    expect(screen.getByTestId('cost-b2bnest')).toHaveTextContent('Flat, for up to 50 users');
    fireEvent.change(slider, { target: { value: '1' } });
    expect(container).toHaveTextContent('1 user');
    expect(slider).toHaveAttribute('aria-valuetext', '1 user');
    expect(screen.getByTestId('cost-b2bnest')).toHaveTextContent('For 1 user');
    expect(container.textContent).not.toMatch(/\bpeople\b|\bperson\b/);
  });
});
