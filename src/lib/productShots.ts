/**
 * Real product screenshots only: no drawn mockups, no edited pixels. The owner adds PNGs to public/screenshots/, each
 * passes the privacy gate (docs/homepage-rebuild/README.md: no real names or emails, no secrets, no card or bank numbers,
 * no address bar or bookmarks, no account banners), scripts/screenshots-to-webp.py converts it to WebP and prints its
 * real width and height, and it is registered here with a specific alt text.
 *
 * Where a shot shows up:
 * - Feature tabs: a tab with a real shot shows it instead of the sample-data preview (TAB_SHOTS).
 * - Hero: the layered stack uses the CRM and invoice shots only when both exist (heroShots).
 * - "See it" gallery: only shots no tab uses (galleryShots); nothing at all when every shot is in a tab.
 * While this list is empty the homepage looks exactly as before: sample-data previews, each labelled "Sample data".
 * Retake a shot whenever the screen it shows changes.
 */
export type ShotId = 'crm' | 'projects' | 'quotes' | 'invoices' | 'team';

export interface ProductShot {
  id: ShotId;
  /** File name inside public/screenshots/ (the WebP). */
  file: string;
  /** What the screen shows, specifically (never just "screenshot"). */
  alt: string;
  caption?: string;
  /** The image's real size in pixels (from the conversion script). */
  width: number;
  height: number;
  /**
   * Narrowest width (CSS px) the shot may be shown at before its text gets too small to read. Below that, on phones
   * and tablets, the frame scrolls sideways instead of shrinking the shot further. Desktop captures at 2x need ~800.
   */
  readableWidth: number;
}

/** Expected source files, in the order the gallery shows them. */
export const SHOT_FILES: Record<ShotId, string> = {
  crm: 'crm.png',
  projects: 'projects.png',
  quotes: 'quotes.png',
  invoices: 'invoices.png',
  team: 'team.png',
};

// Supplied by the owner on 28 Dec 2026 as WebP (2000 x 1667, no metadata), used byte for byte, not re-encoded.
// Privacy gate passed: demo company "B2BNEST Demo Ltd", made-up clients; no real people, emails, secrets, card or bank
// numbers, address bar, bookmarks or account banners. Retake a shot whenever its screen changes.
export const PRODUCT_SHOTS: ProductShot[] = [
  {
    id: 'crm', file: 'crm.webp', width: 2000, height: 1667, readableWidth: 800,
    alt: 'B2BNEST CRM, Sales Pipeline tab: open pipeline and weighted forecast totals above a table of deals with stage, value, probability and close date',
    caption: 'CRM sales pipeline, in the demo company',
  },
  {
    id: 'projects', file: 'projects.webp', width: 2000, height: 1667, readableWidth: 800,
    alt: 'B2BNEST Projects and tasks board: task cards in Backlog, To Do, In Progress, Review and Done columns, each with a priority badge',
    caption: 'Projects and tasks board, in the demo company',
  },
  {
    id: 'quotes', file: 'quotes.webp', width: 2000, height: 1667, readableWidth: 800,
    alt: 'B2BNEST Quotes list: quotes with client, status (draft, sent, accepted or declined), amount, date and valid-until date',
    caption: 'Quotes, in the demo company',
  },
  {
    id: 'invoices', file: 'invoices.webp', width: 2000, height: 1667, readableWidth: 800,
    alt: 'B2BNEST Invoices list: invoices with client, status (draft, sent, overdue or paid), amount, date and due date',
    caption: 'Invoices, in the demo company',
  },
];

/** Which shots each feature tab (FEATURE_TABS ids in src/lib/homepage.ts) uses, in display order. */
export const TAB_SHOTS: Partial<Record<string, ShotId[]>> = {
  crm: ['crm'],
  projects: ['projects'],
  invoices: ['quotes', 'invoices'],
};

export const shotSrc = (s: ProductShot) => `/screenshots/${s.file}`;

/** The real shots a tab shows (those that exist), or [] to keep its sample-data preview. */
export const tabShots = (tabId: string, shots: ProductShot[] = PRODUCT_SHOTS): ProductShot[] =>
  (TAB_SHOTS[tabId] ?? []).map((id) => shots.find((s) => s.id === id)).filter((s): s is ProductShot => !!s);

/** The hero uses real shots only when both the CRM and the invoice shots exist; the project card is real if it exists. */
export const heroShots = (shots: ProductShot[] = PRODUCT_SHOTS) => {
  const crm = shots.find((s) => s.id === 'crm');
  const invoices = shots.find((s) => s.id === 'invoices');
  if (!crm || !invoices) return null;
  return { crm, invoices, projects: shots.find((s) => s.id === 'projects') ?? null };
};

/** Shots no feature tab uses (the "See it" gallery). */
export const galleryShots = (shots: ProductShot[] = PRODUCT_SHOTS): ProductShot[] => {
  const used = new Set(Object.values(TAB_SHOTS).flat());
  return shots.filter((s) => !used.has(s.id));
};
