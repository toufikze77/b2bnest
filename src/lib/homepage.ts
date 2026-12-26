/**
 * Homepage copy and data (docs/homepage-rebuild/README.md). Every feature line here was checked in the repo as working
 * for a first-time user; the README lists the checks and the claims that were dropped.
 *
 * Prices are never typed here: they come from PLANS (src/lib/plans.ts), the same source as the Pricing page.
 * index.html carries a static fallback inside <div id="root">; src/pages/Index.test.tsx fails if its h1 and sub line
 * are not HERO_H1 and HERO_SUB. The FAQ JSON-LD (AdvancedSEOSchema) is built from HOME_FAQ, so it always matches.
 */
import { PLANS, type Plan, type PlanId } from '@/lib/plans';
import { OPERATOR, OPERATOR_NAME_AND_NUMBER } from '@/lib/operator';

export const SIGN_UP_PATH = '/auth?mode=signup';
export const TRIAL_CTA = 'Start 14-day free trial';

export const planOf = (id: PlanId): Plan => PLANS.find((p) => p.id === id)!;
const SOLO = planOf('starter');
const BUSINESS = planOf('professional');
const SCALE = planOf('enterprise');

export const HERO_H1 = 'Run your whole business from one workspace.';
// Owner's line said "an AI assistant that asks before it acts". The assistant never creates or changes records (it
// answers and drafts; ai-assistant only stores its own conversation), so there is nothing for it to ask about.
export const HERO_SUB =
  `CRM, projects, quotes, invoices, finance and an AI assistant that suggests but never changes your records. ` +
  `One login, one bill, from £${SOLO.monthly} a month.`;
export const TRUST_CHIPS = ['No card needed', 'UK company', 'VAT-ready invoices'] as const;

export const HOME_TITLE = `B2BNEST: CRM, projects and invoicing in one workspace, from £${SOLO.monthly}/month`;
export const HOME_DESCRIPTION =
  'Run your business from one workspace: CRM, projects, quotes, invoices and an AI that only suggests. ' +
  '14-day free trial, no card needed. UK company.';

export const REPLACED_TOOLS = ['CRM', 'Project management', 'Quoting and invoicing', 'Notes and documents', 'Cash-flow tracking'] as const;
export const REPLACE_LINE = 'Stop paying per user for five separate tools.';

export type PreviewKind = 'crm' | 'projects' | 'invoices' | 'finance' | 'documents' | 'ai';
export interface FeatureTab { id: PreviewKind; label: string; heading: string; bullets: [string, string, string] }

export const FEATURE_TABS: FeatureTab[] = [
  {
    id: 'crm', label: 'CRM', heading: 'Know where every deal stands',
    bullets: [
      'Contacts with company, phone and notes in one list',
      'Deals move through pipeline stages you can see at a glance',
      'Import and export contacts as CSV',
    ],
  },
  {
    id: 'projects', label: 'Projects and tasks', heading: 'Plan the work your team shares',
    bullets: [
      'Projects and tasks belong to the company, so the team works from one list',
      'Switch between list, board, calendar and timeline views',
      'Priorities, due dates, subtasks and comments on every task',
    ],
  },
  {
    id: 'invoices', label: 'Quotes and invoices', heading: 'Quote, invoice and get paid',
    bullets: [
      'Your company name, address and VAT number fill in for you',
      'Download a PDF or email it from B2BNEST',
      'Mark invoices paid and see what is still owed',
    ],
  },
  {
    id: 'finance', label: 'Finance and cash flow', heading: 'See money in and money out',
    bullets: [
      'Record expenses, outgoings and suppliers',
      'Track cash in and out with the Cash Flow Tracker',
      'Reports built from your own invoices and expenses',
    ],
  },
  {
    id: 'documents', label: 'Contracts and documents', heading: 'Draft documents in minutes',
    bullets: [
      'Generate contracts and business notices to review and edit',
      'Start from ready-made document templates',
      'Notes for meetings, ideas and checklists',
    ],
  },
  {
    id: 'ai', label: 'AI advisor', heading: 'An advisor that knows the product',
    bullets: [
      'Ask business questions and get plain-English answers',
      'Draft emails, plans and documents to edit yourself',
      `Suggests only: it never changes your records. AI credits come with every plan (${SOLO.aiCredits.toLocaleString('en-GB')} a month on Solo)`,
    ],
  },
];

export const HOW_IT_WORKS = [
  { title: 'Win the lead', text: 'Add the contact and move the deal through your pipeline.' },
  { title: 'Send the quote', text: 'Your details and VAT number fill in; send it as a PDF or by email.' },
  { title: 'Run the project', text: 'Plan tasks and due dates the whole team can see.' },
  { title: 'Get paid', text: 'Send the invoice and mark it paid when the money arrives.' },
] as const;

export interface Audience { id: string; title: string; plan: Plan; seats: string; outcome: string; href: string }
/** Campaign pages are not built yet: these render as plain cards until a route exists (see AUDIENCE_ROUTES_LIVE). */
export const AUDIENCES: Audience[] = [
  { id: 'freelancers', title: 'Freelancers and sole traders', plan: SOLO, seats: 'Just you',
    outcome: 'Quotes, invoices and your clients in one place, without paying for a team plan.', href: '/for/freelancers' },
  { id: 'teams', title: 'Small teams', plan: BUSINESS, seats: `Covers a team of up to ${BUSINESS.users}`,
    outcome: 'Everyone works from the same projects and tasks, for one flat price.', href: '/for/teams' },
  { id: 'growing', title: 'Growing firms', plan: SCALE, seats: `Covers a team of up to ${SCALE.users}`,
    outcome: 'More people, admins and AI credits as you grow, still one bill.', href: '/for/growing-firms' },
];
/** Flip to true once the /for/* routes exist in src/App.tsx (a test checks the two agree). */
export const AUDIENCE_ROUTES_LIVE = false;
export const SECTORS = ['Agencies', 'Consultancies', 'Trades', 'Recruiters', 'IT services'] as const;

export const TRUST_CARDS = [
  { title: 'Two-step sign-in', text: 'Protect each account with an authenticator app or an emailed code.' },
  { title: 'Roles for your team', text: 'Invite colleagues as admins, managers or members.' },
  { title: 'Your company, kept separate', text: "Each company's records are kept separate by database access rules: people only see the companies they belong to." },
  { title: 'A UK company', text: `Run by ${OPERATOR.legalName}, registered in ${OPERATOR.jurisdiction}. The AI suggests but never changes your records.` },
] as const;

/** Tools that open without an account (src/lib/freeTools.ts OPEN_FREE_TOOL_IDS). */
export const QUICK_TOOLS = [
  { id: 'qr-code-generator', name: 'QR code generator' },
  { id: 'currency-converter', name: 'Currency converter' },
  { id: 'roi-calculator', name: 'ROI calculator' },
  { id: 'coupon-generator', name: 'Coupon generator' },
  { id: 'goal-tracker', name: 'Goal tracker' },
  { id: 'customer-survey-builder', name: 'Customer survey builder' },
] as const;

export const HOME_FAQ: { q: string; a: string }[] = [
  { q: 'Do I need a card to start the trial?', a: 'No. Every new account gets a 14-day free trial of all features, and no card is needed.' },
  { q: 'What happens after 14 days?', a: 'You choose a plan to continue. Until you do, the workspace pauses, but your settings stay open so you can still download your data.' },
  { q: 'Can I cancel?', a: "Yes, at any time from your account settings. There are no cancellation fees, and you keep access until the end of the period you've paid for." },
  { q: 'Which currency are prices in?', a: `Pounds sterling (GBP). Solo is £${SOLO.monthly}, Business £${BUSINESS.monthly} and Scale £${SCALE.monthly} a month; paying annually gives you 2 months free.` },
  { q: 'How many people can use each plan?', a: `Solo is for 1 person. Business covers a team of up to ${BUSINESS.users}, with up to ${BUSINESS.admins} admins. Scale covers up to ${SCALE.users}, with up to ${SCALE.admins} admins. These are plan terms; the limits aren't applied in the app yet.` },
  { q: 'Is my data kept separate from other companies?', a: "Yes. Each company's records are kept separate by database access rules: people only see the companies they belong to." },
  { q: 'Can I export my data?', a: 'Yes. Settings has a Your data section where you can download a copy of your data at any time.' },
  { q: 'Does B2BNEST file VAT returns or payroll with HMRC?', a: 'No. You can prepare figures and download them, but B2BNEST does not send VAT returns or payroll to HMRC. Its HMRC connection is a test (sandbox) connection only.' },
  { q: 'Who runs B2BNEST?', a: `${OPERATOR_NAME_AND_NUMBER}, registered in ${OPERATOR.jurisdiction}. Registered office: ${OPERATOR.registeredOffice}.` },
];

/** One line on who each plan is for. Plan terms only: user and admin limits are not applied yet (SEAT_LIMITS_NOTE). */
export const planAudience = (p: Plan): string =>
  p.users === 1 ? 'For one person running a business.' : `Covers a team of up to ${p.users}, with up to ${p.admins} admins.`;
