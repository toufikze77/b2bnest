import { PLANS, type Plan } from '@/lib/plans';

/**
 * Cost comparison on the homepage: B2BNEST (the plan that covers the team) against two per-user products, for a team
 * of 1 to 100 (the Scale plan's size). Benchmarks are published list prices, checked December 2026, before add-ons.
 * Sources are linked on the page and listed in docs/homepage-rebuild/README.md. Change a figure only with a new
 * source and date.
 */
export const USD_PER_GBP = 1.27;
export const BENCHMARK_DATE = 'December 2026';
export const MIN_TEAM = 1;
export const MAX_TEAM = Math.max(...PLANS.map((p) => p.users));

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

/** Monthly list price in US dollars for a team. */
export const benchmarkUsd = (b: Benchmark, users: number) => b.usdPerUser * users;
/** The same in pounds, converted at USD_PER_GBP and rounded to the nearest pound. */
export const usdToGbp = (usd: number) => Math.round(usd / USD_PER_GBP);

/** The smallest plan whose terms cover the team: Solo at 1, Business up to 50, Scale up to 100. */
export const planForTeam = (users: number): Plan =>
  [...PLANS].sort((a, b) => a.users - b.users).find((p) => users <= p.users) ?? PLANS[PLANS.length - 1];
/** B2BNEST's monthly price for that plan: flat, whatever the team size within it. */
export const b2bnestGbp = (users: number) => planForTeam(users).monthly;
