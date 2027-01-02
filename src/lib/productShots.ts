/**
 * Real product screenshots only: no drawn mockups, no edited pixels. The owner adds PNGs to public/screenshots/, each
 * passes the privacy gate (docs/homepage-rebuild/README.md: no real names or emails, no secrets, no card or bank numbers,
 * no address bar or bookmarks, no account banners), scripts/screenshots-to-webp.py converts it to WebP and prints its
 * real width and height, and it is registered here with a specific alt text.
 *
 * Where a shot shows up:
 * - Feature tabs: a tab with a real shot shows it instead of the sample-data preview (TAB_SHOTS).
 * - Hero: one large shot with CRM, Invoices and Projects tabs (heroTabShots), cropped to the readable part (hero).
 * - Everywhere a real shot shows, it opens full size in a dialog on click or Enter (RealShot).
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
  /**
   * The hero crop, in the image's own pixels: the left edge (x), top edge (y) and width (w) of the part shown; the
   * height is always w * 3 / 4 (the hero frame is 4:3). `wide` is used from the sm breakpoint up (a frame about
   * 552 CSS px wide on desktop, where the floating cards take a 24 px margin on the left), `narrow` on phones. Pick w so the table
   * text (about 20 px in a 2000 px capture) lands at 11 px or more: w <= frame width / 0.55 (about 1,000 on desktop,
   * 650 on a phone). Without it the hero shows the whole shot.
   */
  hero?: { wide: ShotCrop; narrow: ShotCrop };
}

/** Part of a shot, in the image's own pixels. The height is w * 3 / 4. */
export interface ShotCrop { x: number; y: number; w: number }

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
    // Pipeline totals and the deal table (deal, stage, value), without the sidebar.
    hero: { wide: { x: 405, y: 650, w: 920 }, narrow: { x: 405, y: 940, w: 650 } },
  },
  {
    id: 'projects', file: 'projects.webp', width: 2000, height: 1667, readableWidth: 800,
    alt: 'B2BNEST Projects and tasks board: task cards in Backlog, To Do, In Progress, Review and Done columns, each with a priority badge',
    caption: 'Projects and tasks board, in the demo company',
    // The Backlog, To Do and In Progress columns with their priority badges.
    hero: { wide: { x: 385, y: 940, w: 960 }, narrow: { x: 390, y: 990, w: 650 } },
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
    // Status filters and the invoice table up to the amount column.
    hero: { wide: { x: 405, y: 590, w: 1000 }, narrow: { x: 410, y: 740, w: 650 } },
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

/** The hero tabs, in order. The first is the one in the prerendered HTML. */
export const HERO_TABS: { id: ShotId; label: string }[] = [
  { id: 'crm', label: 'CRM' },
  { id: 'invoices', label: 'Invoices' },
  { id: 'projects', label: 'Projects' },
];

/**
 * Small cut-outs of the same real shots that float beside the hero shot on wide screens (motion allowed only). Each is
 * a rectangle in the image's own pixels (x, y, w, h), shown `width` CSS px wide; decorative, so it has no alt text
 * (the same content is in the shot itself). No drawn or edited pixels: only a crop.
 */
export interface HeroDetail { id: string; shot: ShotId; x: number; y: number; w: number; h: number; width: number }

export const HERO_DETAILS: HeroDetail[] = [
  { id: 'customers', shot: 'crm', x: 1592, y: 366, w: 350, h: 96, width: 200 }, // "Customers 44%"
  { id: 'overdue', shot: 'invoices', x: 1138, y: 876, w: 420, h: 66, width: 250 }, // an overdue invoice: badge, amount, date
  { id: 'task', shot: 'projects', x: 1026, y: 1051, w: 292, h: 164, width: 170 }, // a task card with its "High" badge
];

/**
 * The hero's tabs with their real shots (those that exist, in HERO_TABS order). Empty, so the hero keeps its
 * sample-data preview, unless the CRM shot exists: the first tab is the one every visitor and the prerender see.
 */
export const heroTabShots = (shots: ProductShot[] = PRODUCT_SHOTS) => {
  const tabs = HERO_TABS.flatMap((t) => {
    const shot = shots.find((s) => s.id === t.id);
    return shot ? [{ ...t, shot }] : [];
  });
  return tabs[0]?.id === 'crm' ? tabs : [];
};

/** Shots no feature tab uses (the "See it" gallery). */
export const galleryShots = (shots: ProductShot[] = PRODUCT_SHOTS): ProductShot[] => {
  const used = new Set(Object.values(TAB_SHOTS).flat());
  return shots.filter((s) => !used.has(s.id));
};
