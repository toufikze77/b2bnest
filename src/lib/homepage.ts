/**
 * Homepage copy that must stay in step with other files. index.html carries a static fallback for crawlers inside
 * <div id="root"> (React replaces it on mount); src/pages/Index.test.tsx fails if its h1 is not HERO_H1.
 * Prices are never typed here: they come from PLANS (src/lib/plans.ts), the same source as the Pricing page.
 */
import { PLANS, type Plan, type PlanId } from '@/lib/plans';

export const SIGN_UP_PATH = '/auth?mode=signup';

const plan = (id: PlanId): Plan => PLANS.find((p) => p.id === id)!;
export const BUSINESS_PLAN = plan('professional');

export const HERO_EYEBROW = 'For businesses of 10 to 50 people';
export const HERO_H1 = 'Run your whole team in one workspace, for one flat price.';
export const HERO_SUB =
  `Quotes, projects, invoices, contacts and notes in one place. Business is £${BUSINESS_PLAN.monthly} a month ` +
  `for up to ${BUSINESS_PLAN.users} team members, not per user.`;
export const TRIAL_CTA = 'Start 14-day free trial';
export const TRUST_LINE = 'No card needed · UK company · VAT-ready invoices';

export const HOME_TITLE = `B2BNEST: one workspace for teams of 10 to 50, from £${BUSINESS_PLAN.monthly} a month`;
export const HOME_DESCRIPTION =
  `Quotes, projects, invoices and CRM in one workspace. £${BUSINESS_PLAN.monthly} a month for up to ` +
  `${BUSINESS_PLAN.users} team members, flat. 14-day free trial, no card needed. UK company.`;

/** One line on who each plan is for. Plan terms only: user and admin limits are not applied yet (SEAT_LIMITS_NOTE). */
export const planAudience = (p: Plan): string =>
  p.users === 1
    ? 'For one person running a business on their own.'
    : `${p.name} covers a team of up to ${p.users}, with up to ${p.admins} admins.`;
