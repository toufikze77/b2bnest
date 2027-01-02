// Sample data for the homepage hero panel (src/components/home/HeroPanel.tsx): the tabs and the AI Studio (Business Advisor) card.

export type HeroTone = 'neutral' | 'info' | 'warning' | 'success' | 'danger';
export interface HeroTab {
  id: 'crm' | 'invoices' | 'projects';
  label: string;
  metric: string;
  value: string;
  /** Heights of the little bar chart, in px (decorative). */
  bars: number[];
  rows: { name: string; meta: string; status: string; tone: HeroTone; /** Projects tab only: share of tasks done, for the hero's decorative progress card. */ progress?: number }[];
  /**
   * A sample question for the Business Advisor in AI Studio and a one-sentence general answer (at most about 90
   * characters). The advisor gives general advice for the person's industry and business stage: it does not read
   * their own data. So the answer never mentions the sample rows on screen, never claims to know the person's
   * numbers, and never offers to do anything.
   */
  advisor: { question: string; answer: string };
}

/**
 * Made-up sample data, labelled "Sample data" in the panel. No names of real people or companies. The totals add up:
 * open pipeline = the four deals, unpaid = the four invoices, open tasks = the four projects.
 */
export const HERO_TABS: HeroTab[] = [
  {
    id: 'crm', label: 'CRM', metric: 'Open pipeline', value: '£16,250', bars: [18, 30, 24, 38, 32, 44],
    rows: [
      { name: 'Website refresh', meta: '£2,400', status: 'Proposal', tone: 'info' },
      { name: 'Office fit-out', meta: '£8,900', status: 'Negotiation', tone: 'warning' },
      { name: 'Brand workshop', meta: '£1,750', status: 'Proposal', tone: 'info' },
      { name: 'IT support', meta: '£3,200', status: 'Lead', tone: 'neutral' },
    ],
    advisor: {
      question: 'How can I improve customer retention?',
      answer: 'Follow up after each sale and reply quickly: steady service keeps customers coming back.',
    },
  },
  {
    id: 'invoices', label: 'Invoices', metric: 'Unpaid, 4 invoices', value: '£5,890', bars: [36, 28, 40, 22, 30, 16],
    rows: [
      { name: 'INV-0045 Design retainer', meta: '£1,240', status: 'Draft', tone: 'neutral' },
      { name: 'INV-0044 Office fit-out', meta: '£2,150', status: 'Overdue', tone: 'danger' },
      { name: 'INV-0043 Brand workshop', meta: '£980', status: 'Sent', tone: 'info' },
      { name: 'INV-0042 Website refresh', meta: '£1,520', status: 'Sent', tone: 'info' },
    ],
    advisor: {
      question: 'How can I reduce operational costs?',
      answer: 'Review regular costs every quarter and cancel the subscriptions nobody uses.',
    },
  },
  {
    id: 'projects', label: 'Projects', metric: 'Open tasks', value: '34 tasks', bars: [20, 26, 34, 30, 40, 44],
    rows: [
      { name: 'Website rebuild', meta: '12 tasks', status: 'On track', tone: 'success', progress: 65 },
      { name: 'Q1 campaign', meta: '8 tasks', status: 'At risk', tone: 'danger', progress: 30 },
      { name: 'Onboarding', meta: '5 tasks', status: 'Review', tone: 'warning', progress: 80 },
      { name: 'Brand refresh', meta: '9 tasks', status: 'On track', tone: 'success', progress: 45 },
    ],
    advisor: {
      question: 'What growth strategies should I consider?',
      answer: 'Sell more to existing customers first, then test one new service on a small scale.',
    },
  },
];

/** Time per tab while it plays by itself. Must match the `hero-progress` animation in tailwind.config.ts. */
export const HERO_TAB_MS = 5500;

const tabById = (id: HeroTab['id']) => HERO_TABS.find((t) => t.id === id)!;

/**
 * Decorative layers around the panel (aria-hidden). Every figure comes from the tabs above, so the layers can never
 * show a name or amount the panel does not.
 */
const sentInvoice = tabById('invoices').rows.find((r) => r.status === 'Sent')!;
export const HERO_SATELLITE_INVOICE = {
  number: sentInvoice.name.split(' ')[0],
  client: sentInvoice.name.slice(sentInvoice.name.indexOf(' ') + 1),
  amount: sentInvoice.meta,
  status: sentInvoice.status,
  tone: sentInvoice.tone,
};

/** The first two projects that are on track, with their share of tasks done. */
export const HERO_SATELLITE_PROJECTS = tabById('projects').rows
  .filter((r) => r.status === 'On track' && typeof r.progress === 'number')
  .slice(0, 2)
  .map((r) => ({ name: r.name, progress: r.progress as number }));

/** A short product event per tab, shown as a floating chip. Illustrations of sample events, never AI actions. */
export const HERO_CHIPS: Record<HeroTab['id'], string> = {
  crm: 'Quote sent',
  invoices: 'Invoice paid',
  projects: 'Task done',
};
