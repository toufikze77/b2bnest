# Operator change: B2BNEST is operated by B2BNEST LTD (25 Dec 2026)

From 25 December 2026 B2BNEST is operated by **B2BNEST LTD**, which trades under its own name. Every live page and email that named NG TELECOM LTD now names the new company. **No SQL is needed.** Nothing has been deployed.

## The new details (as given by the owner, 25 Dec 2026)

These were **not checked against Companies House** here. Please compare them with the certificate of incorporation before you deploy.

| Field | Value |
|---|---|
| Legal name | B2BNEST LTD |
| Company number | 17653697 |
| Registered office (as shown everywhere) | 66 Paul Street, London, England, EC2A 4NA |
| Registered office in full (kept in the source file, not shown) | 66 Paul Street, London, England, United Kingdom, EC2A 4NA |
| Registered in | England & Wales (unchanged) |
| Privacy and legal contact | info@b2bnest.online (unchanged) |
| Support | support@b2bnest.online (unchanged) |

## One source of truth

These details now live in one file for the app and one for the Edge Functions:

- `src/lib/operator.ts` is read by the app.
- `supabase/functions/_shared/operator.ts` is read by the Edge Functions. It holds the same values.

`src/test/operatorDetails.test.ts` fails if the two files ever differ. The next change of details is one edit in each file.

## Every file changed (before, then after)

| File | Before | After |
|---|---|---|
| `src/components/Footer.tsx` | "A brand of NG TELECOM LTD" under the B2BNEST name | removed (it trades under its own name) |
| | "(c) {year} NG TELECOM LTD (Company No. 11626188) trading as B2BNEST. All rights reserved." | "(c) {year} B2BNEST LTD (Company No. 17653697). All rights reserved." |
| | "Registered in England & Wales. Registered office: 1 St. Katharines Way, London, England, E1W 1UN" | "Registered in England & Wales. Registered office: 66 Paul Street, London, England, EC2A 4NA" |
| `src/pages/About.tsx` | meta description: "B2BNest, operated by NG TELECOM LTD, builds ..." | "B2BNest, operated by B2BNEST LTD, builds ..." |
| | "B2BNEST is a platform operated by NG TELECOM LTD, empowering ..." | "B2BNEST is a platform operated by B2BNEST LTD, empowering ..." |
| | "At B2BNEST, operated by NG TELECOM LTD (Company No. 11626188), we believe ..." | "At B2BNEST, operated by B2BNEST LTD (Company No. 17653697), we believe ..." |
| `src/pages/PrivacyPolicy.tsx` | "Last updated: 21 December 2026" | "Last updated: 25 December 2026" |
| | "B2BNEST is operated by NG TELECOM LTD (Company No. 11626188). This Privacy Policy ..." | "B2BNEST is operated by B2BNEST LTD (Company No. 17653697). This Privacy Policy ..." |
| | Contact block: "**NG TELECOM LTD** (Company No. 11626188) trading as B2BNEST" | "**B2BNEST LTD** (Company No. 17653697)" |
| | "Registered office: 1 St. Katharines Way, London, England, E1W 1UN" | "Registered office: 66 Paul Street, London, England, EC2A 4NA" |
| `src/pages/TermsOfService.tsx` | "Last updated: June 14, 2025" | "Last updated: 25 December 2026" |
| | "... services operated by NG TELECOM LTD (Company No. 11626188)." | "... services operated by B2BNEST LTD (Company No. 17653697)." |
| | Contact block: "**NG TELECOM LTD** (Company No. 11626188) trading as B2BNEST" | "**B2BNEST LTD** (Company No. 17653697)" |
| | "Registered office: 1 St. Katharines Way, London, England, E1W 1UN" | "Registered office: 66 Paul Street, London, England, EC2A 4NA" |
| `src/pages/Contact.tsx` (not in the brief's list; found by the search) | "Visit our office" / "1 St Katharine's Way, London E1W 1UN", with a map link to that address | "Our registered office" / "66 Paul Street, London, England, EC2A 4NA", with a map link to the new address |
| `supabase/functions/_shared/trial-emails.ts` | `COMPANY` = NG TELECOM LTD, 11626188, tradingAs "B2BNEST", 1 St. Katharines Way ... | `COMPANY` comes from `_shared/operator.ts`; `tradingAs` removed |
| | footer: "NG TELECOM LTD (Company No. 11626188), trading as B2BNEST. Registered office: 1 St. Katharines Way, London, England, E1W 1UN. support@b2bnest.online" | "B2BNEST LTD (Company No. 17653697). Registered office: 66 Paul Street, London, England, EC2A 4NA. support@b2bnest.online" |
| `supabase/functions/send-2fa-email/send.ts` | "B2BNEST is a brand of NG TELECOM LTD (Company No. 11626188). This is an automated message ..." | "B2BNEST LTD (Company No. 17653697). This is an automated message ..." |

**Wording changes beyond the name, number and office:**
- **Contact page:** the address card said "Visit our office". It now says "Our registered office", because a registered office address is not necessarily a place to visit.
- **Privacy Policy and Terms:** apart from the details and the date, every sentence is unchanged. There is no legal changelog in the repository, so there was nowhere to add a dated entry.

**Tests and helpers:**
- New: `src/lib/operator.ts`, `supabase/functions/_shared/operator.ts`.
- Rewritten: `src/test/operatorDetails.test.ts`.
- Updated: `src/test/trialEmails.test.ts`, `src/pages/PrivacyPolicy.test.tsx`, `supabase/functions/send-2fa-email/send_test.ts`.

## Searched and left as they are

The search covered `src`, `public`, `index.html`, `supabase/functions` and `supabase/config.toml`. Terms searched:
- `NG TELECOM`, `Ng Telecom`, `11626188`;
- `St. Katharines`, `Katharine`, `E1W`;
- `Edeals`, `trading as`, `a brand of`, `registered office`.

| Place | Why it stays |
|---|---|
| `index.html` Organization JSON-LD, `AdvancedSEOSchema.tsx`, `KnowledgeBase.tsx` | They name the brand "B2BNest" only, not the company, and give no address. |
| `public/llms.txt`, `public/sitemap.xml`, `public/robots.txt`, `manifest.webmanifest` | They don't name any company. |
| `src/lib/costCalculator.ts` "Registered office address service" | A cost line in a company-formation calculator, not our details. |
| `generate-legal-document/catalogue.ts` "Who we are (company name, number, registered office ...)" and the "[Company number]" placeholders | They describe what the customer must fill in for their own document. No defaults name B2BNEST's operator. |
| Hits for "Deals" in `DealsView`, `dealBoard` and `ReportsTab` | They matched the search for "Edeals", not the old company. |
| Generated documents: quotes, invoices (`documentTemplates.ts`, the PDF), `send-document-email`, `create-subscription-invoice`, trial and credit emails | None prints B2BNEST's own seller details. Quotes and invoices show the customer's business. Document emails say "sent via B2BNEST on behalf of" the customer. The subscription record says "B2BNEST" plus the plan name. **Stripe's own invoices and receipts use the business details set in Stripe** (see the list below). |
| Security, DPA, Cookie and Subprocessor pages | None of these exists as a separate page. Their content is part of the Privacy Policy. |
| `roadmap.md` | It has no operator section. Its two NG TELECOM lines are dated entries about the company setup, so no line was added. |
| Everything dated under `docs/`, `.lovable/plan/` and `supabase/remediation/` | These record what was true then, so they were not rewritten. |

## Read-only database check (production, 25 Dec 2026)

Query, run read-only. It returns counts only, never row contents:

```sql
select c.table_name, c.column_name,
  (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from %I.%I where %I::text ~* %L',
    c.table_schema, c.table_name, c.column_name, 'ng telecom|11626188|katharine|E1W ?1UN|trading as B2BNEST'),
    false, true, '')))[1]::text::int as hits
from information_schema.columns c
join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
where c.table_schema = 'public' and c.data_type in ('text','character varying','jsonb','json','character')
order by 3 desc nulls last, 1, 2;
```

**Result:** every hit is in a company account's own business data:

| Area | Table and column (rows) |
|---|---|
| Invoices | `invoices.client_address` (7), `invoices.company_name` (6), `invoices.company_address` (1) |
| Quotes | `quotes.company_address` (6), `quotes.company_name` (3), `quotes.client_name` (1) |
| Payments | `payments.company_name` (3) |
| Projects | `projects.name` (2), `projects.client` (1), `projects.description` (1) |
| Form submissions | `b2b_form_submissions.company_name` (1) and `ai_analysis` (1) |
| CRM | `crm_contacts.company` (1) |
| Profiles | `profiles.full_name` (1), `profiles.display_name` (1) |
| Suppliers | `suppliers.name` (1), `suppliers.address` (1) |
| Tasks | `todos.description` (1) |
| Customer support desk | `support_settings.support_name` (1), the desk's display name for one company account |

**There are no hits in any platform text:**
- legal, settings and plan tables: `platform_settings`, `platform_plans`, `template_catalog`;
- notifications and email outboxes;
- `organization_business_details`, `organizations`.

These rows are the business's own records, for example invoices it issued as NG TELECOM LTD. They must not be rewritten: an invoice that was issued stays as issued. If the owner wants that company account to show the new name from now on, they change it in the app (Settings, business details, and the support desk settings) as any customer would. **No SQL is proposed.**

## Places outside the repository that the owner must change

These hold the operator's details outside this code. None can be changed from here.

1. **Stripe:** Settings, Business: public business name, legal entity, company number and address, support email. Also the **statement descriptor** that customers see on bank statements.
2. **Stripe:** tax settings (registered address, tax IDs) and invoice settings (the footer and the business details printed on Stripe invoices and receipts).
3. **Resend:** the account owner and company details of the account that holds the `b2bnest.online` sending domain.
4. **Supabase:** organisation billing details.
5. **Google Cloud:** OAuth consent screen and verification contact, so the publisher and contact details match the new company. Do not edit the consent screen text itself.
6. **Microsoft Partner Center:** publisher details.
7. **HMRC Developer Hub:** the application's organisation details.
8. **Domain registrar:** the registrant of `b2bnest.online`.
9. **ICO:** the data protection fee registration (the controller's name and number).
10. **VAT registration**, if any, under the new company.
11. **Bank account.**
12. **Companies House** records.
13. **The company's insurance.**

## TODO(owner)

This is listed here and in the PR only, not in the app. Decide with the accountant whether the Privacy Policy and Terms need a sentence about the move from NG TELECOM LTD, for example:
- a transfer;
- a change of data controller;
- assignment of existing customer contracts.

**This change adds none.**

## Deploy (owner)

Deploy the functions first, then Publish. `verify_jwt` follows `supabase/config.toml`.

```powershell
# send-2fa-email: config.toml says verify_jwt = false
npx.cmd supabase functions deploy send-2fa-email --project-ref gvftvswyrevummbvyhxa --use-api --no-verify-jwt
# trial-email-sender imports _shared/trial-emails.ts (and so _shared/operator.ts): config.toml says verify_jwt = true
npx.cmd supabase functions deploy trial-email-sender --project-ref gvftvswyrevummbvyhxa --use-api
```

`trial-email-sender` is the only function that imports `_shared/trial-emails.ts`.

`send-2fa-email/send.ts` now reads `_shared/operator.ts`. That file is also imported by `_shared/mail-provider.ts`, for the shared From address. So every function that sends mail now bundles `operator.ts` too:
- `onboarding-email-sender`;
- `support-email-sender`;
- `send-document-email`;
- and the other senders.

Those functions never print the operator's details, so their emails are unchanged and **they do not need redeploying**. They pick up the file at their next deploy.

Then Publish the front end. No SQL. No secrets change.

## Checks

`npm test`, the typecheck, lint (baseline 453) and the build all pass. Screenshots of the footer, About, Privacy and Terms at 1440px and 390px were taken with the real pages.

**Seen in passing, and not changed by this PR:** the Privacy Policy is wider than a 390px screen. A long Google permission address in its Google section does not wrap. This was already there before this change.

## Not verified

- The new details against the Companies House certificate (the owner, please).
- `send-2fa-email` and `trial-email-sender` under Deno. Their output is checked by vitest. `send_test.ts` was updated but not run, because Deno isn't installed here.
