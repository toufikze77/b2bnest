# Homepage rebuild: teams of 10 to 50

The homepage now speaks to one customer: owner-led businesses with 10 to 50 employees (agencies, consultancies,
recruiters, IT services, contractors), UK first. It makes one promise (one workspace for the whole team, one flat
price) and asks for one action (start the 14-day trial). No Supabase SQL, Edge Function, Stripe code, plan constant or
pricing logic changed.

## What changed

| Area | Now |
| --- | --- |
| Hero (`src/components/HeroSection.tsx`) | Eyebrow, the new H1 and sub line, "Start 14-day free trial" (`/auth?mode=signup`, the route the Header and Pricing page already use), "See pricing" (`/pricing`), and the trust line. No props, search, emoji, social buttons or legal block. |
| How it works | Four steps: lead, quote, project, invoice (paid). |
| Price strip | Solo, Business (highlighted), Scale, built from `PLANS` in `src/lib/plans.ts`. Has a monthly/annual switch, the same `Switch` control as `PricingPlans`, plus a "Start free trial" button for each plan and the seat-limits note. |
| UK resources | The same block, smaller, below the price strip. |
| Built for teams | Five confirmed items (see below), with lucide icons. |
| Cost comparison (`LiveCostSavingsCalculator.tsx`) | A team-size slider (10 to 50) comparing two per-user benchmarks with B2BNEST Business at £59 flat. The figures and maths are in `src/lib/costComparison.ts`. |
| What works today | A short live list, plus "Coming soon: a client portal and online payment links." No HMRC mention. |
| Who runs it | Two sentences, plus the operator line from `src/lib/operator.ts`. |
| Final CTA (`CTASection.tsx`) | "Try it with your team for 14 days.", with the same button and trust line. |
| `ProductShots` | Renders `public/screenshots/<file>` only for entries in `PRODUCT_SHOTS` (`src/lib/productShots.ts`), which is empty. No mockups. |
| Footer | LinkedIn and X links, the same URLs as the old hero. Privacy and Terms are unchanged. |
| SEO | New title and description (`src/lib/homepage.ts`), the same in `index.html`, including og and twitter. The keywords are replaced, and the "free AI-powered" JSON-LD descriptions are rewritten. `AdvancedSEOSchema` offers are now quick tools (£0) plus Solo £19, Business £59 and Scale £89, all in GBP, read from `PLANS`. |
| `public/llms.txt` | The first paragraph says who it is for. Prices are unchanged. |
| Crawler fallback | `index.html` has a static `h1`, the promise, the three prices and links to `/pricing`, `/about`, `/contact`, `/privacy` and `/terms` inside `<div id="root">`. React replaces it on mount. `src/pages/Index.test.tsx` fails if its h1, promise or prices drift from the page. |

The title is 62 characters and the description 144.

## Removed from the homepage

The homepage no longer imports any of these. No files were deleted.

| Component | Still used elsewhere? |
| --- | --- |
| `AIInvestmentShowcase` | No. It is now unused. |
| `BusinessToolsSection` | Yes, on `/pricing`. |
| `SmartSearch` (hero search bar) | No. It is now unused. `/business-tools` has its own tool picker. |
| `SearchResults`, `UnifiedSearchResults` (the search-results branch) | No. They are now unused, because the branch could not be reached without the hero search. |
| `templateService` featured templates | It is no longer read by the homepage. |

`SearchProvider`, `SEOHead`, `AdvancedSEOSchema`, `Footer` and the floating `AIDocumentAssistant` stay. The calculator's
share link (`?savings=`), its print button and its list of guessed tool prices, marked "(not verified)", are gone.
Sharing a choice of tools no longer makes sense with a single slider.

## Feature claims

Each claim was checked in the repo for a first-time user. Read-only checks in production are noted.

**Confirmed and shown**
- **Projects and tasks shared by the company:** `projects` and `todos` are read by `organization_id` (`ProjectManagement.tsx`, `useDashboardData.ts`). The views are list, board (kanban), calendar and timeline (`src/lib/pmView.ts`).
- **Quotes and invoices with your VAT number:** `QuoteInvoiceCreationSection.tsx` prefills the company name, address and VAT number. `company_vat_number` exists on `invoices` and `quotes` in production (read-only check, 26 Dec 2026).
- **Team roles:** `InviteMembers.tsx` with `invitableRoles` (`admin`, `manager`, `member`).
- **Workflow Studio:** in Business and Scale and during the trial (`src/lib/plans.ts`, `workflow-access.ts`).
- **Calendar sync:** the Google, Outlook and Apple (iCloud feed) cards in `IntegrationHub.tsx`. Open tasks with a due date. See the caveat under "Not verified".
- **Steps:** a CRM deals pipeline (`DealsView`), quote PDF and email (`send-document-email`), and invoice "Mark as paid" (`documentActions.ts`).

**Dropped**
- **Shared pipeline and contacts.** `crm_contacts` and `crm_deals` are read and written with `.eq('user_id', user.id)` (`CRM.tsx`, `useDashboardData.ts`), so each person sees only their own. The same is true of invoices. The page says "contacts" but never "shared contacts".
- **AI assistant that asks before it acts.** The AI assistant answers and drafts, but it takes no actions in the app, so there is nothing for it to ask about. Nothing in `ai-assistant` or the AI UI proposes an action for approval.

## Cost comparison sources

The benchmarks are published list prices as of December 2026, before add-ons, converted at `USD_PER_GBP = 1.27`:

| Product | List price | Source |
| --- | --- | --- |
| Bonsai Essentials | $19 per user per month, billed annually | https://www.hellobonsai.com/blog/freelance-software-starting-prices |
| Zoho One | $37 per user per month | https://dupple.com/learn/best-small-business-management-software |
| B2BNEST Business | £59 a month for up to 50 team members | `src/lib/plans.ts` |

At 25 users, Bonsai is $475 and Zoho One $925. At 50 users, they are $950 and $1,850. The page states the rate and date,
and says this is a comparison of two products, not the whole market. Dollar figures appear only in this section (tested).
No dollar price is shown as buyable.

## Guard test change

`src/test/noInventedClaims.test.ts` bans "coming soon" (Phase 21 owner decision). It now allows one more exact
sentence, the homepage line "Coming soon: a client portal and online payment links.", as the owner asked. To remove it,
delete the line in `src/components/home/HomeSections.tsx` and its exception in the test.

## Not verified

- **The Google and Outlook calendar connections** depend on Google's OAuth verification and Microsoft's publisher
  verification, which are outside the repo. Until they are complete, a new user may see the provider's own warning
  screen. The Apple feed needs neither.
- **The vendor prices** are taken from the two pages the owner chose. Check them against each vendor's own pricing page before a campaign.
- **`/pricing` fallback:** there is no static fallback for `/pricing`. Every route shares `index.html`, so a route-specific fallback needs a proper pre-render step.

## Follow-ups

1. Real screenshots: five files in `public/screenshots/` plus entries in `PRODUCT_SHOTS`.
2. A 90-second demo video.
3. USD prices ($24, $74, $114) and Stripe Tax, in a billing PR.
4. Pre-render of key pages (`/`, `/pricing`, `/about`) for crawlers.
5. A founding-customer offer, once there is real content for it.
6. Shared CRM (company-wide contacts and deals), if the owner wants "shared pipeline" on the homepage.
