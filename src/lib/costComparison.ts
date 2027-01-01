import { PLANS, type Plan } from '@/lib/plans';

/**
 * Cost comparison on the homepage: B2BNEST (the plan that covers the team) against two per-user products, for a team
 * of 1 to 100 (the Scale plan's size). Benchmarks are published list prices, checked December 2026, before add-ons.
 * Sources (URL and date checked) are recorded here and in docs/homepage-rebuild/README.md so they can be re-verified;
 * they are NOT linked on the page (no links to competitors or third parties from the homepage). Change a figure only
 * with a new source and date.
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
  /** Where the price was checked. Kept for re-verification only: never rendered as a link. */
  source: string;
  /** When the source was checked. */
  checked: string;
}

export const BENCHMARKS: Benchmark[] = [
  {
    id: 'bonsai',
    name: 'Bonsai Essentials',
    usdPerUser: 19,
    terms: 'per user per month, billed annually',
    source: 'https://www.hellobonsai.com/blog/freelance-software-starting-prices',
    checked: BENCHMARK_DATE,
  },
  {
    id: 'zoho-one',
    name: 'Zoho One',
    usdPerUser: 37,
    // Zoho labels $37 as the first-year rate; the footnote on the page says so (ZOHO_FIRST_YEAR_NOTE).
    terms: 'per user per month, billed annually',
    source: 'https://dupple.com/learn/best-small-business-management-software',
    checked: BENCHMARK_DATE,
  },
];

/** Footnote under the comparison: Zoho One's published $37 is for the first year only. */
export const ZOHO_FIRST_YEAR_NOTE = "Zoho One's $37 is its first-year rate.";

/** Monthly list price in US dollars for a team. */
export const benchmarkUsd = (b: Benchmark, users: number) => b.usdPerUser * users;
/** The same in pounds, converted at USD_PER_GBP and rounded to the nearest pound. */
export const usdToGbp = (usd: number) => Math.round(usd / USD_PER_GBP);

/** The smallest plan whose terms cover the team: Solo at 1, Business up to 50, Scale up to 100. */
export const planForTeam = (users: number): Plan =>
  [...PLANS].sort((a, b) => a.users - b.users).find((p) => users <= p.users) ?? PLANS[PLANS.length - 1];
/** B2BNEST's monthly price for that plan: flat, whatever the team size within it. */
export const b2bnestGbp = (users: number) => planForTeam(users).monthly;
