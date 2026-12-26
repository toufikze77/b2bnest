import { PLANS } from '@/lib/plans';

/**
 * Cost comparison on the homepage: B2BNEST Business (flat) against two per-user products, at a team size of 10 to 50.
 * Benchmarks are published list prices as of December 2026, before add-ons. Sources are linked on the page and listed
 * in docs/homepage-rebuild/README.md. Change a figure here only with a new source and date.
 */
export const USD_PER_GBP = 1.27;
export const BENCHMARK_DATE = 'December 2026';
export const MIN_TEAM = 10;
export const MAX_TEAM = 50;

export interface Benchmark {
  id: string;
  name: string;
  /** US dollars per user per month, published list price. */
  usdPerUser: number;
  terms: string;
  source: string;
}

export const BENCHMARKS: Benchmark[] = [
  {
    id: 'bonsai',
    name: 'Bonsai Essentials',
    usdPerUser: 19,
    terms: 'per user per month, billed annually',
    source: 'https://www.hellobonsai.com/blog/freelance-software-starting-prices',
  },
  {
    id: 'zoho-one',
    name: 'Zoho One',
    usdPerUser: 37,
    terms: 'per user per month',
    source: 'https://dupple.com/learn/best-small-business-management-software',
  },
];

export const BUSINESS = PLANS.find((p) => p.id === 'professional')!;

/** Monthly list price in US dollars for a team. */
export const benchmarkUsd = (b: Benchmark, users: number) => b.usdPerUser * users;
/** The same in pounds, converted at USD_PER_GBP and rounded to the nearest pound. */
export const usdToGbp = (usd: number) => Math.round(usd / USD_PER_GBP);
/** B2BNEST Business is flat: the same price for any team size the plan covers. */
export const b2bnestGbp = (_users: number) => BUSINESS.monthly;
