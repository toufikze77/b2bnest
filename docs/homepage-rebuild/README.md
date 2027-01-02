# Homepage rebuild: the full marketing homepage

This replaces the earlier 10-to-50 homepage (PR 146). The homepage now speaks to everyone B2BNEST serves (freelancers,
small businesses and growing teams, UK first, worldwide audience). It explains the product quickly, shows the price
and pushes one action: start the 14-day trial. The 10-to-50 segment gets its own campaign page later.

No Supabase SQL, Edge Function, Stripe code, plan constant, pricing logic or Google OAuth consent screen changed.

## What changed

### Page order (`src/pages/Index.tsx`, sections in `src/components/home/`)

| # | Section | Notes |
| --- | --- | --- |
| 1 | Hero (`HeroSection.tsx`) | H1 (the site's heading style: Figtree bold, "one workspace." on its own line in blue), sub line, "Start 14-day free trial" (`/auth?mode=signup`), "See pricing", trust chips. The right side is a sample-data product panel with CRM, Invoices and Projects tabs and a small AI Studio card with a sample Business Advisor question and answer (`HeroPanel.tsx`). |
| 2 | Replace strip | "Stop paying per user for five separate tools." and five category chips. |
| 3 | Feature showcase | Radix tabs (arrow keys, Home and End) with six tabs. Each tab has a heading, three confirmed bullets and a sample-data preview. |
| 4 | How it works | Four steps: lead, quote, project, paid invoice. |
| 5 | Who it is for | Solo, Business and Scale cards with prices from `PLANS`, then sector chips. These are plain cards, because no `/for/*` route exists yet (`AUDIENCE_ROUTES_LIVE`; a test checks it against `App.tsx`). |
| 6 | Cost comparison (`LiveCostSavingsCalculator.tsx`) | A 1 to 100 slider showing the plan for the team size (Solo at 1, Business from 2 to 50, Scale from 51 to 100). The maths is in `src/lib/costComparison.ts`. |
| 7 | Pricing strip | Plans from `PLANS`, with Business highlighted. A monthly/annual switch, the same `Switch` control and 10x annual rule as `/pricing`. Team members, admins and AI credits are shown as numbers, with the seat-limits note and a link to `/pricing`. |
| 8 | (removed) | The trust section was removed in fix/homepage-copy-2. Security and roles are now in the FAQ. |
| 9 | Quick tools | Six tools that open without an account, plus a link to `/business-tools`. |
| 10 | FAQ | A Radix accordion with 9 questions. The brief said 8 but listed 9 topics, so all 9 are kept. The `FAQPage` JSON-LD is built from the same `HOME_FAQ` array. |
| 11 | (removed) | The company line was removed in fix/homepage-copy-2. The operator line stays in the footer. |
| 12 | Final CTA (`CTASection.tsx`) | "Try everything for 14 days.", "Start 14-day free trial", "Talk to us" (`/contact`) and the trial line. |

### Design, motion and performance

- **Layout:** a 1200px max width on a 12-column grid. Section backgrounds alternate between base, `bg-muted/40` and a navy-to-primary gradient band.
- **Cards:** consistent `rounded-2xl` cards. Theme tokens only, no hard-coded greys in the new sections.
- **Header (`Header.tsx`, every public page):**
  - it is sticky;
  - "Sign Up" is now "Start free trial" ("Free trial" on phones, same accessible name), with no pulse animation and no button nested inside a link;
  - the article `GettingStarted.tsx` now says "Start free trial".
- **Mobile CTA bar:** once the hero scrolls out of view, phones get a slim "Start free trial" bar. It leaves room for the help button.
- **Motion:** `Reveal` fades and slides sections in on scroll, and cards lift on hover. Only opacity and transform change, so nothing shifts the layout. Both use `motion-safe:`, so they are off under `prefers-reduced-motion`.
- **Lazy loading:** everything below the replace strip loads as one lazy chunk (`HomeBelowFold`). There are no images on the page, and no new dependencies.
- **Footer headings:** changed from `h4` to `h2` (same look), so the page's heading order has no skipped level.

### SEO

- **Title:** `B2BNEST: CRM, projects and invoicing in one workspace, from £19/month` (69 characters, as given).
- **Description:** 147 characters.
- **`index.html`:**
  - the same title and description, og and twitter text;
  - new keywords;
  - JSON-LD descriptions updated;
  - the static FAQ JSON-LD was removed. It described free tools and was not visible on the page. The visible FAQ's JSON-LD now comes from `AdvancedSEOSchema`.
- **Static fallback in `#root`:** the h1, sub line, three prices and key links. A test keeps it in step with the hero.
- **`AdvancedSEOSchema`:**
  - offers are quick tools (£0) plus Solo, Business and Scale in GBP from `PLANS`;
  - the FAQPage block is added on the homepage only.
- **`public/llms.txt`:** the intro sentence is refreshed. Prices are unchanged.

## Wording changed from the brief

**No promise about what the AI changes (fix/homepage-trust-copy, 27 Dec 2026).** The first version said the AI
"suggests but never changes your records". That is not provably true: the assistant writes its own rows (conversation
history and business insights). The claim is gone everywhere it appeared:
- the hero sub line, the meta and og/twitter descriptions, and the `index.html` fallback, which now say "an AI assistant";
- the AI tab bullet;
- the trust card;
- `llms.txt`.

The trust section is now "Security and control", with three cards: two-step sign-in, roles, and "A UK company". The
UK company card is built from `src/lib/operator.ts`. "Your company, kept separate" was removed; the same fact stays in
the FAQ. The cost comparison is retitled "What the same team costs on per-user tools", with a new intro line. Its
sources and caption are unchanged.

**Copy fixes 2 (fix/homepage-copy-2, 27 Dec 2026).**
- **Removed sections:** the trust section and the "Who runs B2BNEST" section are gone, along with the "Who runs" FAQ question. The operator details stay in the footer and on About, Privacy, Terms and Contact.
- **New FAQ question:** "How do I keep my account secure?" covers two-step sign-in and roles. Owners invite admins, managers or members; admins invite managers or members (`invitableRoles`). The data-separation answer is unchanged.
- **International wording:** the homepage, title, description, keywords, JSON-LD and fallback no longer use "UK company" or other UK-only wording:
  - "VAT-ready invoices" became "Invoices with tax built in", because invoices handle VAT in the UK and sales tax or tax elsewhere, per document or per line;
  - the tax-filing FAQ no longer names HMRC;
  - the sample invoice says "Tax".
- **Sectors:** "Trades" became "Hospitality".
- **Calculator:** counts "users", not "people".

## Old homepage pieces no longer used

| Component | Used elsewhere? |
| --- | --- |
| UK resources block | Removed. `/business-resources` stays, linked from the footer and Header. |
| `SmartSearch` (hero search) | No. It was dropped rather than moved: the search-results blocks would be dead code, and "Quick tools" links to `/business-tools`. |
| `SearchResults`, `UnifiedSearchResults` | No (unused since PR 146). |
| `AIInvestmentShowcase` | No (unused since PR 146). |
| `BusinessToolsSection` | Yes, on `/pricing`. |
| The "What works today" and "coming soon" line | Removed, and the guard exception added in PR 146 is gone. Client portal and payment links are not mentioned. |

## Feature claims

**Confirmed in the repo, for a first-time user:**
- **CRM:** contacts with company, phone and notes (`crm_contacts`). Deal pipeline stages (`DealsView`). CSV import and export (`ContactsImportExport`).
- **Projects:**
  - company-wide projects and tasks (`organization_id`);
  - list, board, calendar and timeline views (`src/lib/pmView.ts`);
  - priorities (`PriorityBadge`), subtasks and comments (`todo_subtasks`, `todo_comments`).
- **Quotes and invoices:**
  - company name, address and VAT number prefilled (`company_vat_number` is live in production, a read-only check);
  - PDF download and email (`send-document-email`);
  - "Mark as paid".
- **Finance:** expenses, outgoings, suppliers and reports (Finance tabs). Cash Flow Tracker.
- **Documents:** contract and notice generator (`generate-legal-document`), document templates and notes.
- **AI advisor:** answers and drafts, with AI credits per plan (250, 1,000 and 5,000). The page makes no promise about what it changes.
- **Trust:**
  - two-step sign-in with an authenticator app or an emailed code;
  - roles (admin, manager, member);
  - the UK operator.
  - Company separation by database access rules (Privacy Policy wording) is now stated in the FAQ only.
- **Quick tools:** all six are in `OPEN_FREE_TOOL_IDS` (a test checks this).
- **FAQ:**
  - trial and cancellation (Help FAQ);
  - after the trial, settings stay open (`src/lib/access.ts`);
  - data download (Settings, Your data);
  - HMRC is a sandbox connection only.

**Dropped:**
- "AI that asks before it acts", and later "never changes your records" (see above).
- Shared CRM pipeline and contacts: those are per person (`user_id`). The CRM tab doesn't say "shared".

## Cost comparison sources

Published list prices before add-ons, checked December 2026, converted at `USD_PER_GBP = 1.27`:

| Product | List price | Source (checked December 2026) |
| --- | --- | --- |
| Bonsai Essentials | $19 per user per month, billed annually | https://www.hellobonsai.com/blog/freelance-software-starting-prices |
| Zoho One | $37 per user per month, billed annually (first-year rate) | https://dupple.com/learn/best-small-business-management-software |

The sources are recorded here and in `src/lib/costComparison.ts` for re-verification only. The page names the products
as plain text, with no links to competitors or third-party sources. The footnote says "Zoho One's $37 is its first-year
rate.", because Zoho labels that price first year only.

At 25 users: $475 and $925. At 50 users: $950 and $1,850. At 100 users: $1,900 and $3,700. Dollar figures appear only
in this section (tested), and none is shown as a B2BNEST price. Print and share were removed: a link to a single
slider value adds nothing.

## Not verified

- **Lighthouse:** not run here (no network to a deployed preview). Check the Vercel preview on mobile.
- **Calendar connections:** they depend on Google's and Microsoft's app verification, outside the repo. Calendar sync is not claimed on the page.
- **Vendor prices:** check each vendor's own pricing page before a paid campaign.

## Product screenshots

**Used now (28 Dec 2026): `crm.webp`, `projects.webp`, `quotes.webp` and `invoices.webp`.** `team` is not supplied, so the "See it" gallery doesn't show.

| File | Screen | Where it shows |
|---|---|---|
| `crm.webp` | CRM, Sales Pipeline tab | CRM tab |
| `projects.webp` | Projects and tasks board | Projects and tasks tab |
| `quotes.webp` | Invoices & quotes, Quotes list | Quotes and invoices tab, first |
| `invoices.webp` | Invoices & quotes, Invoices list | Quotes and invoices tab, second |

- The owner supplied the files as WebP (2000 x 1667, no metadata). They are used byte for byte, not re-encoded, so the conversion script was not needed.
- **Privacy gate:** passed. All four show the demo company "B2BNEST Demo Ltd" with made-up clients. There are no real people, emails, secrets, card or bank numbers, address bar, bookmarks or account banners.
- **Not used:** four more screens that came with them: CRM Contacts, CRM Analytics, Invoices Overview and Invoices Analytics. The Contacts screen shows the demo company's 25 seed contacts. Their emails are all `@example.com` and their phone numbers are all in the 020 7946 0xxx range reserved for drama; this was checked read-only on production. Any file in `public/` ships to production, so none of the four is added until it has a place on the page.

**Where each shot goes** (the rules are in `src/lib/productShots.ts` and tested in `src/components/home/productShots.test.tsx`):

| File | Feature tab | "See it" gallery |
|---|---|---|
| `crm.png` | CRM | No |
| `invoices.png` | Quotes and invoices, after `quotes.png` | No |
| `quotes.png` | Quotes and invoices, first | No |
| `projects.png` | Projects and tasks | No |
| `team.png` | None | Yes, the only gallery shot |

The hero uses no screenshots: it is a drawn sample-data panel (see **Hero panel** below).

- **Tabs:** a tab with no real shot keeps its sample preview. A real shot never carries the "Sample data" label.
- **Gallery:** it renders nothing when every shot is already used in a tab.

**How to add one:**
1. Put the PNG in `public/screenshots/` under the name above.
2. **Privacy gate.** Open every image. Don't publish one that shows any of these:
   - a real customer's or person's name or email;
   - a password, token or API key;
   - a card or bank number;
   - a browser address bar or bookmarks;
   - an account banner such as the two-step sign-in reminder.

   "B2BNEST Demo Ltd" and clearly made-up client names are fine. Never edit the pixels: retake the shot instead.
3. Convert it with `python3 scripts/screenshots-to-webp.py`.
   - It writes a WebP at quality 85 and drops metadata.
   - It removes each PNG whose WebP is smaller, so the PNG isn't shipped.
   - It prints the real width and height, and lists the missing files.
4. Paste the printed entry into `PRODUCT_SHOTS`, add `readableWidth` (800 for a desktop capture at 2x), then write the alt text (what the screen shows, never "screenshot") and a short caption. A test checks that each registered file exists, is a WebP, has its size, and has a specific alt text.

**Display:**
- Shots sit in a plain browser-style frame (`RealShot.tsx`): a border, a soft shadow and three window dots, with no fake address.
- Every image has `width` and `height`, so nothing shifts while it loads. Images below the fold are lazy-loaded.
- In the tabs and the gallery, on phones and tablets a shot never shrinks below its `readableWidth` (800px for these full-screen desktop captures). The frame scrolls sideways instead, so the text stays readable. From the `lg` breakpoint up, it fits its column.
- Every real shot (feature tabs, gallery) is a button. Click or Enter opens the whole screen at its natural width in a scrollable dialog with its caption; Escape or the close button closes it, and focus returns to the shot. An "Enlarge" hint shows on hover and keyboard focus. The dialog only exists while open, so it is never in the server HTML.

**Retake a screenshot whenever the screen it shows changes.** An out-of-date shot is a claim about the product that is no longer true.

**Hero panel** (`src/components/home/HeroPanel.tsx`, sample data in `src/lib/heroPanel.ts`, chosen from four design options):
- One card with CRM, Invoices and Projects tabs (a figure, a small bar chart and four rows with the app's status badges), labelled "Sample data", and a small AI Studio card overlapping its bottom-left corner. The sample names are made up; each total is the sum of its four rows, and a test checks it.
- The AI Studio card is honest about the real product. B2BNEST's AI is AI Studio, whose first tool is the Business Advisor (`src/components/ai/AIBusinessAdvisor.tsx`): general advice for the person's industry and business stage. It does not read their own data. The card is titled "AI Studio" with a "Business Advisor" label. Each tab shows one of the advisor's quick questions ("How can I improve customer retention?", "How can I reduce operational costs?", "What growth strategies should I consider?") and a one-sentence general answer of at most 90 characters, under "Sample question and answer", with the footer "General advice. Does not read your data." An answer never mentions the sample rows, never claims to know the person's numbers and never offers to do anything; a test checks this.
- The card is compact: 272px wide on desktop, 13px text, overlapping the panel's bottom padding by 24px (less than the padding, so it never covers a row). On phones it sits under the panel at full width.
- Dark mode uses theme tokens only: the panel uses the secondary colour (a step lighter than the page) with a primary border at 45%, a soft primary ring and a dark shadow, so it stands out from the page; unselected tabs are inset and row dividers are lighter. The AI Studio card is the page colour with 40% primary mixed in, with light text and a primary border: deep blue, never a white block.
- In the browser, when motion is allowed, it plays by itself: every 5.5 seconds the next tab opens, a thin line fills under the current tab, and the advisor's answer is typed out (screen readers get the whole answer at once). It pauses on hover and keyboard focus. Choosing a tab stops it.
- On the server and under reduced motion it is still: the CRM tab and the whole question and answer. The prerender test checks this.
- The tabs are real buttons: arrow keys, Home and End move between them, with a visible focus ring.
- **Layered layout (from `lg` up):** a faint primary-tinted rounded backdrop behind everything, offset to the right; the panel tilted a few degrees in 3D (`rotateY(-5deg) rotateX(2deg)`, with perspective); a small invoice card over its top-right corner; a small projects card over its bottom-left corner; the AI Studio card over the bottom right; and a chip near the top that changes with the tab ("Quote sent", "Invoice paid", "Task done"). The chips are illustrations of sample product events, never AI actions.
- The backdrop, satellites and chip are decoration: `aria-hidden`, `pointer-events-none`, nothing focusable, drawn in CSS only (no images). Their figures come from the panel's own sample data in `src/lib/heroPanel.ts`: the invoice card is the first Sent invoice on the Invoices tab, and the projects card shows the first two on-track projects with a share of tasks done. A test checks both.
- The tilt and the slow float (9 seconds, 4px) run only under `motion-safe`, with no scroll parallax. Transforms do not change layout, so nothing shifts while loading. Below `lg` the layers are not drawn and the panel is flat, with the AI Studio card under it.
- Hero height at 1280px and 1440px: 725px (light) / 727px (dark) with the #176 panel, 765px / 767px with the layered layout (the live site with the steps board from #177 was 484px).
- The headline uses the same font as every other heading (Figtree, bold): 36px on phones and 44px (2.75rem) from 640px up, line height 1.25, so "Run your whole business from" fits one line on desktop. No extra font is loaded for it.

## Wide screens and the 404 page (feat/homepage-screenshots)

- **Centring:** measured in a browser at 1440px and 1920px on the live site and on this branch. Every homepage section was already centred, with equal margins (120px and 360px) inside the 1200px container. The impression of content "sitting left" comes from:
  - **Left-aligned headings:** section headings and intros are left-aligned inside the centred container, by design.
  - **Header and footer width:** they used a wider 1280px box. Their left edges sat 8px (logo) and 40px (footer) outside the sections.

  The header and footer now share the 1200px content width on every public page, so all left edges line up. `src/test/pageWidth.test.ts` guards the classes.
- **404:** `/for/teams` reached the catch-all `NotFound` page, but its message sat in the middle of a full-screen box, about 470px down. On a short laptop window it fell below the fold, so the page looked empty. The page now shows "Page not found" near the top, with links to the homepage and Pricing, in theme colours. The `/for/*` pages are still not built, and `AUDIENCE_ROUTES_LIVE` stays `false`.

## Follow-ups

1. Real screenshots: CRM, projects, quotes and invoices are in. A `team` shot (for the "See it" gallery) is still to come; the Finance and other tabs keep their sample previews until they have a shot.
2. A 90-second demo video.
3. Campaign landing pages: `/for/teams` (10 to 50), `/for/freelancers` and `/for/growing-firms`. Then set `AUDIENCE_ROUTES_LIVE = true`.
4. USD prices with Stripe Tax, and a visitor-currency toggle.
5. Pre-render of key pages (`/`, `/pricing`, `/about`).
6. A founding-customer offer, once there is real content for it.
