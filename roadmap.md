> Installation statuses re-checked on 2026-10-23 against `supabase/migrations`, the docs and read-only production
> queries (tables, storage buckets, deployed Edge Function list). "Owner-confirmed" items are recorded as the owner
> reported them and were not re-verified. Packages applied from `docs/` have no file in `supabase/migrations`.

# Super Admin multi-tenant upgrade — status

- [x] Inspect existing schema, auth, roles, RLS (no new architecture introduced)
- [x] Additive migration: `organizations.status/suspended_at/suspension_reason`
- [x] Admin RPCs: `admin_list_companies`, `admin_company_detail`, `admin_set_company_status`,
      `admin_update_company`, enriched `admin_list_users`, extended `admin_overview_stats`
- [x] Drop superseded function overloads (PostgREST ambiguity fixed)
- [x] `/admin/companies` list + `/admin/companies/:id` detail (overview, users, subscription, usage, activity, security)
- [x] `/admin/users`: company, company role, plan filter, last login, suspend/reactivate, role change
- [x] Dashboard cards: trial / suspended / cancelled / new companies, MRR + ARR
- [x] Tenant isolation checklist: `docs/tenant-isolation-checklist.md`
- [x] Verified: anonymous + non-admin calls to admin RPCs return `Not authorized`; super admin calls succeed
- [ ] Customer self-service data export (deliberately not built)

# Wave 1 final blockers and product UI modernisation audit

- [x] Prepare fail-closed deterministic reconciliation for B2BNEST and AI NEST (staging/package only)
- [x] Keep AINEST unresolved while preserving owner-only transitional access
- [x] Prepare, but do not execute, future NESTPRO TRADE and NG TELECOM LTD operations
- [x] Verify every project import and template path uses the validated active company
- [x] Expand multi-company import/template/tamper regression coverage and rerun the full staging suite
- [x] Complete authenticated product UI/UX, responsive, accessibility, and performance audit
- [x] Write the UI modernisation audit and separate Wave A–D implementation plan
- [x] Confirm no production database, organisation, project, task, or deployment changes

# UI/UX modernisation — UI Wave 1 preview

- [x] Complete repository and major-screen UX audit
- [x] Select refined product-shell direction
- [x] Implement semantic shell and shared primitive refinements
- [x] Preserve company switching and cache isolation; verify via staging suite and source review
- [x] Validate Dashboard, CRM, and Projects at requested viewports
- [x] Run regression/security checks and write staging validation report
- [x] Publish the exact final blocker report and canonical 32-section UI audit
- [x] Remove multi-company first-membership fallback and validate core mobile overflow
- [ ] Production publish (blocked by explicit prohibition; separate authorization required)

# Post-Wave-1 product experience / UI modernization (UI Wave 1 authorized 2026-09-30; later waves not authorized)

- [x] Deep codebase UI audit and 30-section report: `docs/ui-ux-modernization-audit-2026-09.md`
- [x] Wave 1 operational completion: validated build published; historical assignments resolved; production signed-in, live webhook and live invoice-email checks passed (owner-confirmed); Wave 1 CLOSED 2026-09-30
- [x] UI Wave 1 — Foundation completion implemented in preview (page frame + breadcrumbs, backgrounds, sidebar IA, notifications panel, lazy routes): `docs/ui-wave1-foundation-report-2026-09-30.md`
  - [x] Build, typecheck, five-width overflow, keyboard/focus, active-state checks
  - [x] Owner signed-in review (notifications data, company switching, deep links) — owner-confirmed PASS
  - [x] Notification panel fixes + 4/4 targeted tests
  - [x] Tenant/security suite re-run: 642 PASS / 0 FAIL / 54 INFO (2026-09-30)
  - [ ] Production publish (after owner review)
- [x] UI Wave 2 — Activation implemented in preview (awaiting owner signed-in review before publish): one dashboard, needs attention, first-run checklist, shared states, quick actions; report docs/ui-wave2-activation-report-2026-09-30.md
- [x] UI Wave 2 final revision: year shown on out-of-year dates, "Completed this week" replaced (no completion history), 13–14px text, deadlines action; suite 662/0/54. Signed-in owner review pending; unpublished.
- [x] UI Wave 2 save fixes (task select columns; project save sends only real columns and checks one updated row) — owner-confirmed signed-in PASS for all four final checks on 2026-09-30; published.
- [x] Projects & tasks refresh flash fixed (skeleton until the selected company's data loads; placeholder data removed); mocked full-screen browser checks, create/edit shortcuts, deadline in UK + New York; suite 662/0/54. Unpublished.
- [x] Owner signed-in check: no flash on refresh; save a Dashboard deadline and confirm the exact date after refresh — owner-confirmed PASS
  - [ ] Proposals needing review: company-scoped contacts/invoices, company invitation flow, cross-device checklist dismissal
- [x] UI Wave 3 — Work & customers (projects views, tasks, calendar, CRM table + side panel); signed-in checks owner-confirmed PASS 2026-10-04
- [ ] UI Wave 4 — Money & insights (invoices/quotes consolidation, finance tables, analytics)
- [ ] UI Wave 5 — Scale (AI Studio, integrations, team, settings, admin token alignment)
- [ ] Constraint: Wave 1 tenant architecture and Round 2 controls frozen; each wave gated by 642 PASS / 0 FAIL and five-width visual checks

# Retired promotion removal + Wave 1 cleanup verification

- [x] Remove first-1000, countdown, urgency counters, and related promotional UI without changing Stripe or entitlements
- [x] Preserve published pricing at Starter £19/£190, Professional £35/£350, and Enterprise £85/£850
- [x] Verify import, template, and rota creation require the validated selected company
- [x] Verify historical-project cleanup remains fail-closed and document unresolved owner decisions without guessing
- [x] Re-run the complete Wave 1 safety suite on a disposable local PostgreSQL harness (642/0/54, 2026-09-30)

# Final production pre-deployment audit (2026-09-19)

- [x] Re-run the complete security and tenant-isolation suite (642 PASS / 0 FAIL / 54 INFO)
- [x] Verify production RLS coverage, grants and Wave 1 package already applied
- [x] Confirm the pending release is application-only with no migration
- [x] Publish `docs/production-pre-deployment-audit-2026-09.md`
- [x] Owner: resolved 3 unassigned projects and task/company mismatches
- [x] Owner: published the release and confirmed all signed-in post-deployment checks passed

## Billing — recurring Stripe subscriptions (2026-09)
- [x] Server-side plan catalogue with stable Stripe price lookup keys (£19/£190, £35/£350, £85/£850)
- [x] Subscription checkout (mode: subscription) replacing one-off plan payments
- [x] Idempotent, signature-verified webhook covering the subscription lifecycle
- [x] Subscriber fields for subscription id, price, plan, interval, status, period, cancellation
- [x] Stripe Customer Portal via Settings → Billing
- [x] Legacy stale price path and invoice mislabelling removed
- [x] Tenant/security suite re-run: 642 PASS / 0 FAIL / 54 INFO
- [x] Owner: Stripe test-mode validation completed; live webhook delivery and automatic invoice emails confirmed
- [ ] Owner: decide whether any legacy live subscriptions need a migration proposal
- [x] Owner: publish to production after Stripe validation

# Wave 1 closure (2026-09-30)

- [x] Automated migration, isolation and rollback evidence preserved: 642 PASS / 0 FAIL / 54 INFO
- [x] Signed-in tests 1–16 and A–I passed (owner-confirmed)
- [x] Live Stripe webhook delivery passed (owner-confirmed)
- [x] Live automatic customer invoice emails passed (owner-confirmed)
- [x] Git synchronization verified before closure documentation update
- [x] **WAVE 1 CLOSED**
- [x] Next task: GUI modernisation authorized — UI Wave 1 in preview

## Crypto content retirement (2026-09-30) — preview done, not published
- [x] Remove crypto pages, footer Invest section, price sidebars, crypto checkout, converter tool, crypto images, crypto SEO/sitemap/llms.txt
- [ ] Real 410/404 for retired URLs — blocked: Lovable static hosting serves the app with HTTP 200 on every path; mitigated with noindex on not-found
- [x] fetch-news 5-minute cron removed in production by the owner; fetch-news function code and its config.toml entry removed from the repo (Phase 8)
- [x] fetch-news Edge Function deleted — not in the deployed function list (read-only check 2026-10-23)
- [ ] Decide on news_articles (about 7,388 rows, nothing reads them): export and drop, or keep — needs owner authorization. 21 Dec 2026: drop proposed in docs/security-1/proposal-news-articles.sql (not applied)
- [ ] Retire create-coinbase-charge function — still deployed (checked 2026-10-23); needs owner authorization. 21 Dec 2026: removed from the repo (docs/security-1); the owner deletes the deployed copy with the command in docs/security-1/README.md
- [ ] Post-publish HTTP/asset verification on www.b2bnest.online

## Workspace templates (preview)
- [x] Distinguish project vs workspace templates; /workspaces view with Table/Board/Calendar
- [x] Owner signed-in check: create workspace template in selected company, switch company and confirm it is hidden (owner-confirmed)
- [ ] Schema for full workspaces/groups/custom columns — awaits owner approval (docs/workspace-templates-2026-09-30.md)
- [x] Durable duplicate protection: DB table applied (production DB, unused until publish), 9 app + 20 DB tests, suite 662/0/54
- [x] Owner signed-in checks (all five) — owner-confirmed 2026-09-30
- [x] Published full preview (owner chose "publish everything") — commit bdbd9e7, 2026-09-30 ~01:49 UTC
- [x] Workspace template code-review fixes (keyed state, safe status updates, verified cleanup, column order, empty groups, retry, tests)
- [ ] Transactional creation and cross-device duplicate protection — not built; awaits owner approval (same-browser duplicate protection done)

- [x] Owner signed-in re-check: Edit project deadline + task editing in Projects & tasks — owner-confirmed PASS 2026-10-04
- [x] UI Wave 3 (Work and Customers) in preview, unpublished: shared view switcher and URL filters, list table, calendar agenda, workspace filters, CRM DataTable and side panel. Owner signed-in review PASS 2026-10-04. Report: docs/ui-wave3-work-customers-report-2026-09-30.md
- [x] Wave 3 follow-up: template kind/availability fix, security moved from CRM to Settings/Admin (preview). Template behaviour had FAILED owner review.
- [x] Owner signed-in checks for the above — owner-confirmed PASS 2026-10-04
- [ ] Company-scoped audit log (needs approved schema change).

- [x] Hide unavailable templates from customer catalogue (preview)
- [ ] AI templates: screens built, real cost test pending owner run (blocked: signed-in super admin)
- [ ] NEXT: Workflow Studio simplification
- [x] Catalogue: categories/filters/counts from usable templates only (preview)
- [ ] Future template categories (AI & Automation etc.) — internal roadmap only
- [x] AI generation staging: credit ledger/reservation SQL, rollback, 44 DB checks, v1 schema (not live)
- [ ] AI generation: approve price (proposed 1 credit) + admin cap (proposed 300/month) — owner
- [ ] AI generation: edge function + customer/admin screens — after approval

# Simplification round (2026-10-03, preview)

- [x] Temporary AI cost test recorded complete and cleaned up (function, secret, lock table removed); customer AI generation stays off; larger AI migration not applied
- [x] Remove standalone AI Workspace from navigation/promotion; /ai-workspace redirects; saved data kept
- [x] Workflow Studio: audit + simplify to "When this happens → Do this"; hide steps that don't run
- [x] Remove "Request a template" from Template Centre
- [x] Pricing: current plan disabled "Your current plan"; plan changes update the existing Stripe subscription
- [x] Update Help / Knowledge base / assistant answers
- [ ] Separate review (not started): Starter 1 / Professional 25 / Enterprise 50 seats — no entitlement change
- [x] Stripe sandbox verification of plan switching — owner-confirmed PASS (see Release checklist); not re-verified
- [x] Workflow email sending: owner-confirmed PASS 2026-10-04 (provider accepted; arrived in junk — inbox placement not guaranteed). SMTP troubleshooting CLOSED.
- [x] Redact email addresses from logged provider replies
- [ ] Deliverability: DKIM not enabled for b2bnest.online in Microsoft 365; DMARC p=none, no rua (owner DNS/M365 action)

# Release checklist (reconciled 2026-10-04, preview unpublished)
## Confirmed passes (owner)
- [x] Workflow email sending (provider accepted; arrived in junk; inbox placement not guaranteed)
- [x] Wave 2 refresh flash, project deadline save, project/task save; template + security settings checks
## Release blockers
- [x] Wave 3 signed-in checks (including task edit via the new List view and company isolation) — owner-confirmed PASS 2026-10-04; personal CRM contacts/deals may remain visible across companies
- [x] Stripe plan switch in isolated sandbox project — sandbox checkout and Starter → Professional switch owner-confirmed PASS
## Unverified (not tested)
- X, LinkedIn, WhatsApp workflow delivery — switched off for customers in preview until verified
- [x] Webhook retry fix (claim tokens, leases, stale-event guard) deployed to production with owner approval 2026-10-04
- Known limitation: a retried payment-status update can add a duplicate payment_audit_logs entry (no duplicate payments)
## Deferred decisions (no change)
- Seat limits; AI template pricing; customer AI generation disabled; legacy subscriptions; old news data; DKIM/DMARC

- [x] Production webhook release deployed 2026-10-04. [ ] Next genuine live Stripe event — pending verification (waits on a real event).

## Downgrade policy (end-of-period, Stripe subscription schedule) — OPEN
- Blocked: sandbox copy lives in a separate project; edits to billing server code in this project go to production. Awaiting owner choice of where to prepare it.
- Priority badges solid palette (Urgent #DC2626, High #C2410C, Medium #FBBF24/#422006, Low #15803D): DONE.

## Owner decision needed — test-created Enterprise access (recorded 2026-10-06)
- toufikze@gmail.com, b2bnest@gmail.com, toufik@ngtelecom.co.uk: Enterprise came from the 29 Sep Stripe test-mode run; no live Stripe subscription verified. Access unchanged until owner decides (keep as complimentary / let lapse / link a verified live customer).
- Open gaps (not deployed): saved-customer path checks existence, not ownership metadata; check-subscription uses first email match and would reset these accounts to free on its next run.
- Proposed: explicit complimentary access, separate from Stripe status (needs reviewed migration).

## CRM Marketing tab (2026-10-10, preview only)
- [x] Audit: every Mailchimp/SendGrid/lead-scoring/nurturing/chatbot/Intercom/Twilio/call-analytics item was a placeholder (fake toasts, hard-coded badges); none had backend or saved data. Removed.
- [x] CRM summary: fake 68% conversion and $ pipeline replaced with recorded metrics (contacts, open deals, weighted pipeline in GBP, customer share) with definitions.
- [x] Marketing = planning workspace: live audience builder over own contacts; link to tasks/calendar. No sending, no engagement metrics.
- [x] Campaign drafts, saved audiences, content plan — security gap closed (r2), 28/28 checks, applied live 2026-10-14 on owner approval.
- [ ] Signed-in check of saving/refresh/archive/create-task — needs the owner (no signed-in preview session available).
- [ ] Deferred: marketing email sending (needs consent, unsubscribe/suppression, bounces, limits, duplicate-send guard), Mailchimp/SendGrid/Twilio connectors, lead scoring.

# CRM Marketing planning (2026-10-14)
- [x] Preview UI: audiences, campaign drafts, planned content, archive/restore, follow-up task
- [x] Per-currency weighted pipeline; deals without probability shown separately
- [x] Migration + rollback tested on throwaway DB (30/30) — docs/marketing-workspace-2026-10-10/README.md
- [x] Live migration applied — marketing_audiences, marketing_campaigns, marketing_content_items present in production (read-only check 2026-10-23); apply date as recorded above (2026-10-14), not independently verified
- [ ] Signed-in desktop/mobile check — needs owner (no preview sign-in available)

## Support ticketing (2026-10-15) — reusable per company; NG TELECOM first
- [x] Release package: docs/support-ticketing-2026-10-15 (proposal, rollback, export, tests 74/74 on throwaway DB)
- [x] Preview: Support tickets desk (selected company), customer portal (/support/portal), Help answer
- [x] Migration applied and private bucket created — support_* tables and the private `support-attachments` bucket present in production (read-only check 2026-10-23); apply date not verified
- [x] Agent picker UI; email sender moved to `supabase/functions/support-email-sender` (Phase 10) and deployed (in the function list 2026-10-23); whether sending is switched on: not verified
- [ ] AI assistant text — after approval (lives in a server function; editing deploys live)
- [ ] NG TELECOM support hours — not supplied; hours stay hidden until set
- Deferred: email-to-ticket, AI replies, SLA automation, asset management, paid integrations; ngtelecom.co.uk link proposed separately

## Ticketing onboarding (2026-10-15) — applied
- [x] docs/onboarding-2026-10-15/proposal.sql applied; verified present in production by read-only queries on 2026-10-18 (re-checked 2026-10-23); apply date not recorded
- [ ] Owner decision: set member limits on plans (none set live, so no seat cap yet)
- [x] Senders deployed (onboarding-email-sender and support-email-sender in the function list, 2026-10-23)
- [ ] Switch on email after one bounded test to a nominated address (docs/phase10-email-senders) — current switch state not verified
- [ ] Owner signed-in acceptance of the screens after apply
