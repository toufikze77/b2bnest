import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import LiveCostSavingsCalculator from './LiveCostSavingsCalculator';
import {
  BENCHMARKS, BUSINESS, MAX_TEAM, MIN_TEAM, USD_PER_GBP, b2bnestGbp, benchmarkUsd, usdToGbp,
} from '@/lib/costComparison';
import { PLANS } from '@/lib/plans';

const bonsai = BENCHMARKS.find((b) => b.id === 'bonsai')!;
const zoho = BENCHMARKS.find((b) => b.id === 'zoho-one')!;

describe('cost comparison maths', () => {
  it('per-user totals at 25 and 50 users', () => {
    expect(benchmarkUsd(bonsai, 25)).toBe(475);
    expect(benchmarkUsd(zoho, 25)).toBe(925);
    expect(benchmarkUsd(bonsai, 50)).toBe(950);
    expect(benchmarkUsd(zoho, 50)).toBe(1850);
  });

  it('B2BNEST is the Business price at any size from 10 to 50', () => {
    expect(BUSINESS).toBe(PLANS.find((p) => p.id === 'professional'));
    for (let n = MIN_TEAM; n <= MAX_TEAM; n++) expect(b2bnestGbp(n)).toBe(59);
  });

  it('converts with the USD_PER_GBP constant', () => {
    expect(USD_PER_GBP).toBe(1.27);
    expect(usdToGbp(475)).toBe(Math.round(475 / USD_PER_GBP));
    expect(usdToGbp(1850)).toBe(1457);
  });
});

describe('cost comparison on the page', () => {
  it('starts at 25 people and updates with the slider', () => {
    render(<LiveCostSavingsCalculator />);
    expect(screen.getByTestId('cost-bonsai-usd')).toHaveTextContent('$475 a month');
    expect(screen.getByTestId('cost-zoho-one-usd')).toHaveTextContent('$925 a month');
    expect(screen.getByTestId('cost-b2bnest-gbp')).toHaveTextContent('£59 a month');
    fireEvent.change(screen.getByRole('slider', { name: /Team size/ }), { target: { value: '50' } });
    expect(screen.getByTestId('cost-bonsai-usd')).toHaveTextContent('$950 a month');
    expect(screen.getByTestId('cost-zoho-one-usd')).toHaveTextContent('$1,850 a month');
    expect(screen.getByTestId('cost-b2bnest-gbp')).toHaveTextContent('£59 a month');
  });

  it('links each vendor to its source and states the rate, date and limits', () => {
    const { container } = render(<LiveCostSavingsCalculator />);
    expect(screen.getByRole('link', { name: 'Bonsai Essentials' })).toHaveAttribute('href', 'https://www.hellobonsai.com/blog/freelance-software-starting-prices');
    expect(screen.getByRole('link', { name: 'Zoho One' })).toHaveAttribute('href', 'https://dupple.com/learn/best-small-business-management-software');
    expect(container.textContent).toContain('converted at $1.27 to £1, December 2026');
    expect(container.textContent).toContain("Benchmarks are published list prices before add-ons; check each vendor's page. This is a comparison of two products, not the whole market.");
    expect(container.textContent).not.toMatch(/not verified/i);
  });
});
