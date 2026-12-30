/**
 * The subscription plans shown on the Pricing page. This is the single source for plan names, prices (GBP),
 * user/admin limits, AI credits and listed features; anything else that mentions plans (the homepage help assistant,
 * the savings calculator, Settings → Billing) reads them from here. The server's catalogue is
 * supabase/functions/_shared/plans.ts; src/test/planCatalogue.test.ts fails if the two disagree.
 *
 * Every listed feature exists in the app today. Plan ids and stored tier names are unchanged (starter/Starter,
 * professional/Professional, enterprise/Enterprise); only the display names changed (Solo, Business, Scale).
 */
export type PlanId = 'starter' | 'professional' | 'enterprise';

export interface PlanLimits {
  /** Total users, owners and admins included. */
  users: number;
  /** Owners and admins together. */
  admins: number;
}

export interface Plan extends PlanLimits {
  id: PlanId;
  name: string;
  /** Value stored in subscribers.subscription_tier. */
  tier: string;
  description: string;
  /** Monthly price in GBP (new subscribers). */
  monthly: number;
  /** Annual price in GBP (new subscribers): 10 x monthly. */
  annual: number;
  /** Monthly price in US dollars (new subscribers billed in USD; shown only once USD_PRICING_ENABLED is on). */
  usdMonthly: number;
  /** Annual price in US dollars: 10 x usdMonthly. */
  usdAnnual: number;
  /** Monthly price in euros (new subscribers billed in EUR; shown only once EUR_PRICING_ENABLED is on). */
  eurMonthly: number;
  /** Annual price in euros: 10 x eurMonthly. */
  eurAnnual: number;
  aiCredits: number;
  features: string[];
  cta: string;
  popular: boolean;
  /** Earlier price still paid by existing subscribers; never offered to anyone new. */
  legacy?: PlanLimits & { monthly: number; annual: number };
}

/**
 * User and admin limits are listed on every plan but are NOT applied yet: turning them on is a separate, approved
 * database step (docs/phase11b). Until then this stays false and every screen says the limits aren't applied.
 */
export const SEAT_LIMITS_ENFORCED = false;
/**
 * US dollar prices (owner decision 28 Dec 2026), LIVE since 28 Dec 2026: the Pricing page shows a £/$ switch. The server
 * has its own matching switch (USD_PRICING_ENABLED in supabase/functions/_shared/plans.ts) and refuses USD while it is
 * off. Change both together, in one small PR (docs/phase11b/README.md, "US dollar prices").
 */
export const USD_PRICING_ENABLED = true;
/**
 * Euro prices (owner decision 30 Dec 2026), for European customers (inbound only), shown without VAT. DORMANT: while
 * false there is no € anywhere and the Pricing page is unchanged. The server has its own matching switch
 * (EUR_PRICING_ENABLED in supabase/functions/_shared/plans.ts) and refuses EUR while it is off. Turn both on together,
 * in one small PR, after the Stripe prices and the database step (docs/phase11b/README.md, "Euro prices").
 */
export const EUR_PRICING_ENABLED = false;

/** Date the limits start, once the owner sets it (shown as "from <date>"). */
export const SEAT_LIMITS_FROM: string | null = null;

export const SEAT_LIMITS_NOTE = SEAT_LIMITS_ENFORCED
  ? 'User and admin limits apply.'
  : SEAT_LIMITS_FROM
    ? `User and admin limits apply from ${SEAT_LIMITS_FROM}.`
    : "User and admin limits aren't applied yet. We'll announce the date before they start.";

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
/** "50 users, up to 5 admins" / "1 user (you are the admin)". */
export const limitText = (l: PlanLimits) =>
  l.users === 1 ? '1 user (you are the admin)' : `${count(l.users, 'user')}, up to ${count(l.admins, 'admin')}`;
export const aiCreditsText = (plan: Pick<Plan, 'aiCredits'>) => `${plan.aiCredits.toLocaleString('en-GB')} AI credits a month`;

export const PLANS: Plan[] = [
  {
    id: 'starter',
    name: 'Solo',
    tier: 'Starter',
    description: 'For one person running a business',
    monthly: 19,
    annual: 190,
    usdMonthly: 24,
    usdAnnual: 240,
    eurMonthly: 22,
    eurAnnual: 220,
    users: 1,
    admins: 1,
    aiCredits: 250,
    features: [
      'AI Business Advisor',
      'Personalisation in AI Studio',
      'Invoice & Quote generator',
      'QR Code Generator',
      'Time Tracker',
      'Cash Flow Tracker',
      'ROI Calculator',
      'Document templates',
      'AI analytics (preview until it uses your own data)',
    ],
    cta: 'Subscribe',
    popular: false,
  },
  {
    id: 'professional',
    name: 'Business',
    tier: 'Professional',
    description: 'For teams that work together',
    monthly: 59,
    annual: 590,
    usdMonthly: 74,
    usdAnnual: 740,
    eurMonthly: 69,
    eurAnnual: 690,
    users: 50,
    admins: 5,
    aiCredits: 1000,
    features: [
      'Everything in Solo',
      'CRM & Project Management',
      'Team members and roles',
      // Phase 19 (owner decision 28 Oct 2026): workflows are in Business and Scale, not Solo. Enforced on the server
      // (supabase/functions/_shared/workflow-access.ts); everyone can use them during the 14-day trial.
      'Workflow Studio: one-click email workflows',
      // docs/hmrc-plan (owner decision): HMRC tools are in Business and Scale, not Solo; everyone has them during the
      // 14-day trial. Enforced on the server (hmrc_manage_allowed → plan_not_included).
      'HMRC Integration: connect your company to HMRC (filing not available yet)',
    ],
    cta: 'Subscribe',
    popular: true,
    legacy: { monthly: 35, annual: 350, users: 5, admins: 5 },
  },
  {
    id: 'enterprise',
    name: 'Scale',
    tier: 'Enterprise',
    description: 'For larger teams',
    monthly: 89,
    annual: 890,
    usdMonthly: 114,
    usdAnnual: 1140,
    eurMonthly: 104,
    eurAnnual: 1040,
    users: 100,
    admins: 10,
    aiCredits: 5000,
    features: [
      'Everything in Business, including Workflow Studio and HMRC Integration',
      'Higher user, admin and AI credit limits',
    ],
    cta: 'Subscribe',
    popular: false,
    legacy: { monthly: 85, annual: 850, users: 25, admins: 10 },
  },
];

export const planById = (id: string | null | undefined): Plan | undefined => PLANS.find((p) => p.id === id);
/** What Admin and the app call an account that has no plan (owner decision: there is no free tier). */
export const NO_PLAN = 'No plan';

/**
 * Phase 22: THE display name for a stored plan. Takes a plan key (starter / professional / enterprise, also the
 * platform_plans "_legacy" keys) or a stored tier name (Starter / Professional / Enterprise), in any case, and returns
 * Solo / Business / Scale. Anything else (missing, "free", unknown) is "No plan". Never prints the raw key or "Free".
 */
export const planDisplayName = (keyOrTier: string | null | undefined): string => {
  const v = (keyOrTier ?? '').trim().toLowerCase().replace(/_legacy$/, '');
  if (!v) return NO_PLAN;
  const p = PLANS.find((x) => x.id === v || x.tier.toLowerCase() === v);
  return p ? p.name : NO_PLAN;
};
/** The stored plan key (starter / professional / enterprise) for a key or tier name, or null. For CSV key columns. */
export const planKeyOf = (keyOrTier: string | null | undefined): PlanId | null => {
  const v = (keyOrTier ?? '').trim().toLowerCase().replace(/_legacy$/, '');
  return PLANS.find((x) => x.id === v || x.tier.toLowerCase() === v)?.id ?? null;
};
/** @deprecated Same as planDisplayName (kept for existing callers). */
export const planNameForTier = planDisplayName;
