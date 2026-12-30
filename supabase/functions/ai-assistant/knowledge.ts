// What the AI assistant knows about B2BNEST (Phase 20). Plan names, prices, AI credits and which plans include
// workflows are BUILT from the plan catalogue (_shared/plans.ts) and the workflow rule (_shared/workflow-access.ts),
// so they can't drift from what the Pricing page and the server say. knowledge_test.ts fails if they disagree.
//
// Lines removed in Phase 20 because the code proves them false (see the PR): recurring tasks, task dependencies,
// P60/P45 generation, pension auto-enrolment, statutory payments (SSP/SMP/SPP), bank account integration via TrueLayer,
// document version control, sentiment analysis, predictive analytics, scheduled reports; and in WORKFLOWS: "uses the
// company's email settings" (it is sent from B2BNEST's address) and "steps that don't run yet are hidden" (they are
// shown as not available).
// Phase 21: COLLABORATION re-checked against the code. Removed the two promised-but-unbuilt lines (a chat feature and
// video calls; owner decision: no promises), "Comments and mentions" (no mentions exist), "File sharing" (no shared file
// storage) and "Real-time collaboration" (only task comments update live).
// Phase 30b: brought up to date for Phases 24-30. The contract and legal-notice lists are BUILT from the
// generate-legal-document catalogue (flattened as gld_catalogue.ts). Removed because the code proves them false: "File
// attachments and document management", "Secure file storage" and "Document sharing and collaboration" (the only file
// uploads are support-ticket attachments), "Business cards designer" and "Email signature generator" (no such tools).
import { TOPUP_VALID_MONTHS, topupPacksText } from "../_shared/topup-packs.ts";
import { EUR_PRICING_ENABLED, PLAN_CATALOG, type PlanDefinition } from "../_shared/plans.ts";
import { WORKFLOW_PLAN_KEYS } from "../_shared/workflow-access.ts";
import { docTypesFor, JURISDICTIONS, type DocKind } from "../generate-legal-document/catalogue.ts";
import { GB_REGION, type Region } from "../_shared/region.ts";
import { lastReviewed, US_SALES_TAX_DISCLAIMER, US_STATE_RATES, usStateRate } from "../_shared/us-sales-tax-rates.ts";

/** Length of the free trial every new account gets (profiles.trial_ends_at default: now() + 14 days). */
export const TRIAL_DAYS = 14;
/** Same cap as Workflow Studio (src/lib/workflowSteps.ts MAX_STEPS) and workflow-execute. */
const WORKFLOW_MAX_STEPS = 10;
/** Same as CREDITS_PER_DOCUMENT in generate-legal-document/handler.ts (knowledge_test.ts fails if they differ). */
export const LEGAL_DOCUMENT_CREDITS = 10;
/** Phase 35: what a trial / no-plan account starts with (docs/phase35/proposal.sql; src/lib/aiCredits.ts TRIAL_AI_CREDITS). */
export const TRIAL_AI_CREDITS = 50;

const pounds = (pence: number) => `£${(pence / 100).toLocaleString("en-GB", { minimumFractionDigits: pence % 100 ? 2 : 0 })}`;
const dollars = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;
const euros = (cents: number) => `€${(cents / 100).toLocaleString("en-IE", { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;
const plans = Object.values(PLAN_CATALOG);
const names = (keys: readonly string[]) => plans.filter((p) => keys.includes(p.key)).map((p) => p.name);
const join = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export const WORKFLOW_PLAN_NAMES = names(WORKFLOW_PLAN_KEYS);
export const NON_WORKFLOW_PLAN_NAMES = plans.filter((p) => !(WORKFLOW_PLAN_KEYS as readonly string[]).includes(p.key)).map((p) => p.name);

const planLine = (p: PlanDefinition, eurEnabled: boolean) =>
  `- ${p.name}: ${pounds(p.prices.month.amount)} a month or ${pounds(p.prices.year.amount)} a year (in US dollars: ${dollars(p.usdPrices.month.amount)} a month or ${dollars(p.usdPrices.year.amount)} a year${eurEnabled ? `; in euros: ${euros(p.eurPrices.month.amount)} a month or ${euros(p.eurPrices.year.amount)} a year` : ""}); ${p.aiCreditLimit.toLocaleString("en-GB")} AI credits a month`;

/** "GBP (£) or US dollars ($)", and once euros are on "GBP (£), US dollars ($) or euros (€)". */
export const payableCurrenciesText = (eurEnabled: boolean = EUR_PRICING_ENABLED) =>
  eurEnabled ? "GBP (£), US dollars ($) or euros (€)" : "GBP (£) or US dollars ($)";

export function plansSection(region: Region = GB_REGION, eurEnabled: boolean = EUR_PRICING_ENABLED): string {
  return `## PLANS AND PRICES (${eurEnabled ? "GBP, USD AND EUR" : "GBP AND USD"})
${plans.map((p) => planLine(p, eurEnabled)).join("\n")}
- Plans are available in ${payableCurrenciesText(eurEnabled)}. The customer chooses the currency on the Pricing page, and a subscription stays in the currency it started in. Paying annually gives 2 months free. Prices exclude any tax that applies.
- Every new account gets a ${TRIAL_DAYS}-day free trial of all features, including workflows. After the trial a plan is needed to keep using the workspace.
- Prices and what each plan includes are on the Pricing page. Never quote a price, credit amount or plan feature that isn't listed here.
- Users can see their remaining AI credits and reset date on the Dashboard and in Settings → Billing.
- Free-trial accounts include ${TRIAL_AI_CREDITS} AI credits.
- Settings → Billing: an account without a paid plan (for example during the trial) sees "You don't have a paid plan yet." and a View plans button that opens the Pricing page.${region.country === "GB" ? "" : `
- The ${eurEnabled ? "£, $ and €" : "£ and $"} amounts above are B2BNEST's own plan prices only; they say nothing about the currency the company itself trades in.`}`;
}

/** "Services: Service Agreement, Consulting Agreement …" per group, in catalogue order. */
export function documentTypeLines(kind: DocKind): string[] {
  const groups: { group: string; labels: string[] }[] = [];
  for (const d of docTypesFor(kind)) {
    const g = groups.find((x) => x.group === d.group);
    if (g) g.labels.push(d.label); else groups.push({ group: d.group, labels: [d.label] });
  }
  return groups.map((g) => `  - ${g.group}: ${g.labels.join("; ")}`);
}

export function legalDocumentsSection(region: Region = GB_REGION): string {
  const [first, ...others] = JURISDICTIONS.map((j) => j.label);
  return `## CONTRACTS AND LEGAL NOTICES (Business Tools → Contract Generator, and Privacy & Legal Notices Generator)
- The AI drafts the document from the details the user types in. Law: ${first} by default, or ${others.join(" or ")}.
- Each document uses ${LEGAL_DOCUMENT_CREDITS} AI credits. If the AI fails or doesn't produce a usable document, the credits are given back.
- Contracts the Contract Generator can draft:
${documentTypeLines("contract").join("\n")}
- Notices the Privacy & Legal Notices Generator can draft (for most of them the user ticks what the business collects, such as cookies, payments or CCTV):
${documentTypeLines("legal_notice").join("\n")}
- Only these types can be drafted. Anything the user didn't give appears as a placeholder in square brackets, such as [Company number], to fill in.
- The result can be edited, copied, or downloaded as PDF, Word (.docx) or Markdown (.md). The last 10 documents of each generator are saved in that browser only (not on B2BNEST's servers or other devices).
- It is not legal advice: a qualified ${region.country === "GB" ? "solicitor" : "lawyer"} should check a document before anyone relies on it. Never say a generated document is compliant, approved or checked by a lawyer.${region.country === "GB" ? "" : `
- These documents are drafted under UK law only (England and Wales, Scotland or Northern Ireland). B2BNEST can't draft them under the law of a US state or any other country: say so plainly if asked, and suggest a local lawyer. Amounts use the company's own currency when the user gives one.`}`;
}

export function businessToolsSection(region: Region = GB_REGION): string {
  const text = `## BUSINESS TOOLS
- Signed-out visitors see the public pages (home, Pricing, Help, Knowledge base and the lists of tools and templates) and the free tools. Using any other tool, a template or AI Studio, and the dashboard, needs signing in.
- Free tools (Phase 38), open to everyone with no account, including accounts whose trial has ended: ROI Calculator, Goal Tracker, Customer Survey Builder, Cost Calculator, Business Setup Checklist, Compliance Checker, Best Practices Guide, Create Coupon, QR Code Generator, Currency Converter and Business Resources. Signed out, they keep their data in that browser only (clearing browser data removes it). Phase 39: with a free account (any signed-in account, including after the trial ends or with no plan) people can save their work in these tools to the account and see it on any device; a suspended account can't save. Saving scenarios, comparing them and exports (CSV, download) need a free account. NotePro is free with an account, because notes are saved to the account.
- ROI Calculator: net profit, ROI (on the investment plus ongoing costs), payback period, annualised ROI (for 12 months or more), monthly break-even return and, with a discount rate, net present value; compares up to 5 scenarios with a chart and CSV export. Results depend on the numbers entered and are not financial advice.
- Customer Survey Builder: writes and previews surveys and copies or downloads the questions. It doesn't publish surveys or collect answers.
- Cost Calculator: lists the set-up steps and costs for a UK sole trader, partnership, limited company or LLP; no fees are filled in, the user types current amounts from GOV.UK and quotes. The Business Setup Checklist and Compliance Checker link each step to GOV.UK and are general guidance, not legal advice.
- Each tool page has a Back button and a breadcrumb. Back returns to the previous page in B2BNEST, or to Business tools.
- QR Code Generator: makes real, scannable QR codes for a web address, text, email, phone number, SMS, WhatsApp message, Wi-Fi network or contact card (vCard), with PNG and SVG downloads. The codes are created in the browser.
- Create Coupon: Generate, Validate, Manage and Import / Export tabs, with CSV import and export. Coupons are saved in that browser only.
- Time Tracker (Phase 31): saved to the user's account, so a running timer and every entry survive a refresh, closing the page and another device. Needs signing in (trial and paying accounts). One timer runs at a time (start, pause, resume, stop; stopping under a minute asks first). Each entry needs one of the user's projects or a description. Past entries can be added by date and start/end time or a duration, and any entry edited or deleted; overlaps are allowed and marked; no entries in the future or longer than 24 hours. Entries can be billable or not, with an optional hourly rate in pounds and a default rate; a billable value is shown only when a rate is set (never guessed). Views: today, this week, this month or a custom range, with totals, hours per day and by project, and a CSV export. It doesn't create invoices, and there is no team timesheet screen.
- Employee rota → Holiday (Phase 32): staff linked to their employee row ask for a day, half a day (morning or afternoon) or a range of up to 60 days, as annual holiday, unpaid or other, with an optional note. The company's owner or an admin approves, declines or asks for a change (with an optional reason), and can cancel approved holiday; staff can cancel their own pending request, or approved holiday before it starts. Staff see their own requests and who is away (names and dates only), never other people's notes, reasons or allowances. Approved holiday shows on the schedule, and planning a shift on it asks the manager to confirm. Working days are counted Monday to Friday; bank holidays are not subtracted. A balance is shown only when a manager has set a yearly allowance (the leave year starts in January unless the company chooses another month). Managers can export approved holiday as CSV. There are no email notifications for holiday requests.
- Cash Flow Tracker: income and expense entries with a longer list of UK business categories (including HMRC: VAT, PAYE / NI and Corporation Tax) and the user's own categories. It is in the menu under Money → Cash flow. Entries are saved in that browser only.`;
  if (region.country === "GB") return text;
  // Outside the UK: the UK set-up tools are hidden (src/lib/region.ts toolShownForRegion) and the time tracker's rate
  // is shown in the company's currency.
  return text
    .replace(/- Cost Calculator: lists the set-up steps[^\n]*\n/, region.country === "US" ? `${US_SETUP_LINE}\n` : `${OTHER_SETUP_LINE}\n`)
    .replace("Cost Calculator, Business Setup Checklist, Compliance Checker, ", region.country === "US" ? "Business Setup Checklist (the US version), " : "")
    .replace("an optional hourly rate in pounds", "an optional hourly rate in the company's currency");
}

const US_SETUP_LINE = "- The Cost Calculator, Compliance Checker and the UK Business Setup Checklist are UK content and are hidden for this company. Its Business Setup Checklist is the US one, for a sole proprietor or an LLC: choose a structure, register with the state, get an EIN (free) from the IRS, get a state sales tax permit if needed, open a business bank account, and keep records. It links to IRS.gov, SBA.gov and the state's revenue page. It is general guidance, not legal or tax advice; S corporations and C corporations are not covered.";
const OTHER_SETUP_LINE = "- The Cost Calculator, Compliance Checker and Business Setup Checklist are UK content and are hidden for this company. There is no set-up checklist for its country.";

export function workflowsSection(): string {
  return `## WORKFLOWS (Workflow Studio)
- Included in the ${join(WORKFLOW_PLAN_NAMES)} plans, and during the ${TRIAL_DAYS}-day trial. Not included in ${join(NON_WORKFLOW_PLAN_NAMES)}.
- A workflow is a saved list of up to ${WORKFLOW_MAX_STEPS} "Send an email" steps that run in order when the user presses "Run now". Nothing starts by itself: there are no schedules and no starts from forms or record changes.
- Emails are sent from B2BNEST's sending address; replies go to the user's own verified account email. Delivery to the inbox isn't guaranteed.
- X (Twitter), LinkedIn and WhatsApp steps are switched off and never run for customers.
- There is no drag-and-drop builder, no loops or parallel steps, and no marketing email campaigns.`;
}

export function platformKnowledge(region: Region = GB_REGION): string {
  return `
B2BNest Platform Features & Capabilities:
${regionIntro(region)}
${plansSection(region)}

## PROJECT MANAGEMENT
- Create and manage unlimited projects with custom fields (name, description, status, progress, deadline, client, color, budget, priority, stage)
- Track project progress with visual indicators and deadlines
- Assign team members to projects with role-based permissions
- View projects in list or kanban board format
- Filter projects by status, priority, and team members
- Time tracking: see Time Tracker under BUSINESS TOOLS
- Project activity timeline and history
- Budget tracking and financial management
- Client management and communication

## TASK MANAGEMENT
- Create tasks with priorities (low, medium, high), status, due dates
- Assign tasks to team members
- Add subtasks and checklists
- Task comments and collaboration
- Task history and activity logs
- Email notifications for task updates
- Search and filter tasks across projects

## INTEGRATION HUB
The Integration Hub allows users to connect external services:

### Google Calendar Integration
- Sync events and meetings with Google Calendar
- Create calendar events from within B2BNest
- View calendar availability
- Automatic event reminders

### Apple (iCloud) Calendar
- "Add to Apple Calendar" in Business tools → Integrations: a private subscribe link to the person's tasks with a due date
- One way (B2BNEST to Apple), no Apple password or Apple ID details; Apple refreshes it itself, usually within about an hour
- The same link works in Outlook or Google Calendar ("Add calendar" → "From URL"); "Regenerate link" and "Turn off" stop old links

### Outlook Calendar Integration (Microsoft 365)
- Connect Microsoft Outlook 365 Calendar
- Sync events and meetings with Outlook
- Create and manage Outlook calendar events
- Integration with Microsoft 365 ecosystem

### OneDrive
- Not available for now: OneDrive can't be connected at the moment (uploading and downloading files already works inside B2BNEST)

### X (Twitter), LinkedIn and Facebook
- Not available for now: these accounts can't be connected at the moment, and posting from B2BNEST is switched off for customers
- There is no post scheduling, analytics or engagement tracking

${taxSection(region)}

${workflowsSection()}

${businessToolsSection(region)}

${legalDocumentsSection(region)}

## CRM (Customer Relationship Management)
- Contact management with full profiles
- Deal pipeline with drag-and-drop stages
- Lead tracking and scoring
- Activity logging and notes
- Email integration
- Task and appointment scheduling
- Sales forecasting and reporting
- Custom fields and tags
- Multi-currency support

${payrollSection(region)}

## FINANCIAL TOOLS
- Invoice generation and management
- Expense tracking and categorization
- Bill management and payments
- Cash Flow Tracker (see BUSINESS TOOLS)
- ROI calculator and Cost Calculator (free, see BUSINESS TOOLS)
- Multi-currency support
- ${region.country === "GB" ? "Tax calculations (VAT, Corporation Tax)" : region.country === "US" ? "Sales tax estimate on invoices and quotes (see SALES TAX)" : "A tax rate typed in by hand on invoices and quotes (see TAX)"}
- Financial reporting and analytics

## DOCUMENT MANAGEMENT
- Document templates library
- AI-powered document generation
- Contract Generator and Privacy & Legal Notices Generator (see CONTRACTS AND LEGAL NOTICES)

## AI FEATURES
- AI Document Assistant for document creation
- AI Business Advisor for strategic guidance (general advice; it doesn't read the user's own business data)
- Smart search across all data
- Content generation
- Business insights and recommendations (the AI Studio analytics use example figures, not the user's data)
- Automated data classification
- Each answer from the AI assistant (Advisor, document assistant) uses one AI credit. If the AI service fails, the credit is given back.
- Each contract or legal notice uses ${LEGAL_DOCUMENT_CREDITS} AI credits (see CONTRACTS AND LEGAL NOTICES).
- Monthly AI credits reset each month and unused monthly credits don't roll over.
- AI credit top-ups (Phase 37), in Settings → Billing, for subscribers on their own paid plan only (not free-trial accounts and not company members whose company pays): ${topupPacksText()}, one-off payments, prices as shown. Top-up credits last ${TOPUP_VALID_MONTHS} months and are used after the monthly credits. If Settings → Billing says top-ups aren't available yet, they can't be bought yet. A free-trial user who runs out should choose a plan first.

## SECURITY & COMPLIANCE
- Two-step sign-in is optional for each user (Settings → Security): a 6-digit code from an authenticator app such as Microsoft Authenticator, Google Authenticator, Authy or 1Password, checked by Supabase Auth. It is required for platform administrators to open the Admin area. There is no SMS option.
- Users can add a second phone as a backup. Someone who loses their phone and has no backup contacts support@b2bnest.online: a platform administrator checks it is them and then resets their two-step sign-in (the reason is recorded). There is no self-service reset.
- Role-based access control
- Audit logs for all actions
- Data travels over HTTPS; storage is provided by Supabase
- No certifications are claimed. Don't state any security score, certification or audit.

## COLLABORATION
- Workspaces for organising work
- Comments on tasks; new comments appear live for everyone viewing the task
- Project activity timeline
- There is no team chat, no video calls, no @mentions and no shared file storage

## REPORTING & ANALYTICS
- Custom dashboards
- Business insights
- Financial reports
- Project analytics
- Team performance metrics
- Export to PDF, Excel, CSV

## DEVICES
- Works in the web browser on computers and phones. There is no mobile app and no public API.

## HELP
- The Help page and Knowledge base answer common questions
- Users can contact the team from the Contact page. No plan includes a support response-time promise.
`;
}

/** The UK HMRC section, exactly as before region support (GB companies, and anything unexpected). */
const UK_TAX_SECTION = `## HMRC (UK tax)
- HMRC filing is not available yet. Nothing is filed with HMRC for real: no VAT returns (only test submissions to HMRC's test environment, see below), no Corporation Tax or Self Assessment
  returns, no payroll RTI (FPS/EPS). Never tell a user they can file or have filed with HMRC through B2BNEST.
- Users can save business details (VAT number, UTR, PAYE reference). An owner or admin of a company can connect the company to HMRC's test environment ("Sandbox (test)") from Business Tools → HMRC Integration or Settings → HMRC; other members see the status only. Nobody needs an HMRC developer account, Client ID or Client Secret: B2BNEST uses its own HMRC application. Connecting files nothing. HMRC Integration is included in the Business and Scale plans and during the 14-day trial; Solo does not include it (a Solo account is told "HMRC tools are included in the Business and Scale plans.")
- VAT obligations (the VAT periods HMRC expects and their due dates) can be read from HMRC's test environment only: an owner or admin presses "Get VAT obligations" in Business Tools → HMRC Integration → Obligations, after saving the company's VAT number in Settings → HMRC. This reads test data from HMRC; it is not the user's real HMRC account, and nothing is filed or sent. Production (real HMRC data) is not available yet.
- VAT records (standard VAT scheme only): new and re-saved invoices record VAT per line (Standard 20%, Reduced 5%, Zero rate, Exempt or Outside the scope of VAT) with a tax point date, and expenses record whether the amount includes VAT, the treatment, the VAT amount and whether it can be reclaimed. Older invoices and expenses show "VAT not recorded" until the user opens and saves them with VAT details; nothing is guessed from an old amount, and they are left out of VAT figures. The Finance page shows how many records need VAT details. Flat rate and cash accounting are not supported. Never say B2BNEST is ready for Making Tax Digital.
- VAT return preview: an owner or admin of a company (Business, Scale or the trial) can open Business Tools → HMRC Integration → VAT Returns, choose a period (an HMRC obligation from the test environment, or dates) and see the nine VAT return boxes worked out from the company's VAT-recorded invoices, expenses and bills, how each box was built, and what was left out and why (no VAT details, no company, not in GBP, drafts, archived or cancelled records). It is a preview only: nothing is sent to HMRC, nothing is filed and nothing is stored, and there is no submit button. Standard scheme only; boxes 2, 8 and 9 (EU and Northern Ireland trade) are not supported and show 0; there are no credit notes. The rules used are not verified against HMRC's guidance, so the user should check the figures with their accountant. Members, Solo and the demo account can't see it.
- VAT return submission, TEST ENVIRONMENT ONLY: on the same screen an owner or admin of a company connected to HMRC's test environment can submit a VAT return for an open obligation to HMRC's sandbox (test data, nothing is filed for real). The server works the figures out again from the records, the person ticks a declaration and types the period key, and every attempt is recorded permanently with what was sent and what HMRC answered; a period can't be sent twice by accident. If the result is "unknown", the person must use "Check with HMRC", not submit again. Submitting to HMRC for real (production) is not available. Never say B2BNEST files VAT returns with HMRC for real.
- The payroll and tax return screens show example figures, labelled "Preview only"
- To file, users must go to HMRC directly or use their accountant`;

/** The UK payroll section, exactly as before region support. */
const UK_PAYROLL_SECTION = `## PAYROLL (UK)
- Employee management
- Payroll calculations (UK tax and NI)
- Payslip generation
- RTI (FPS/EPS) filing with HMRC is not available yet; payroll figures are for preparation only`;

/** One line naming the company's country, for companies outside the UK only (the GB text is unchanged). */
export function regionIntro(region: Region): string {
  if (region.country === "GB") return "";
  if (region.country === "US") {
    const st = usStateRate(region.usState);
    return `\nThe user's company is set to the United States${st ? ` (state: ${st.name})` : ""} in Settings → Country & tax. Answer for a US company: no VAT, HMRC, GOV.UK or UK payroll content, and money in US dollars unless the user says otherwise.\n`;
  }
  return "\nThe user's company is set to a country outside the UK and the US in Settings → Country & tax. Answer for that company: no VAT, HMRC, GOV.UK, UK payroll or US sales tax content.\n";
}

/** "- Texas (TX): 6.25%. Note" for every state and DC, from the generated copy of src/lib/usSalesTax.ts. */
export function usRateLines(): string[] {
  return US_STATE_RATES.map((s) => `  - ${s.name} (${s.code}): ${s.rate}%${s.note ? `. ${s.note}` : ""}`);
}

export function taxSection(region: Region = GB_REGION): string {
  if (region.country === "GB") return UK_TAX_SECTION;
  if (region.country === "US") {
    return `## SALES TAX (US)
- B2BNEST shows US sales tax as an ESTIMATE only. It does not file anything, register the company with any state, work out where the company must collect tax (nexus) or which products are taxable, and it does not give tax advice. Never tell a US user they can file, register or pay sales tax through B2BNEST.
- Set-up: an owner or admin chooses the state in Settings → Country & tax, can type the local (county or city) rate themselves, and can choose "Apply this rate to new invoices and quotes". The rate used is the state rate plus that local rate. Local rates are never filled in by B2BNEST.
- On invoices and quotes the rate can be changed for the whole document, or for single lines (for example a zero rate for an exempt item). The total shows "Sales tax (estimate)" with this note: "${US_SALES_TAX_DISCLAIMER}" The same note is on the PDF. Finance shows "Sales tax collected (estimate)" by month.
- If asked for a state's sales tax rate, quote ONLY the state rate listed below (last reviewed ${lastReviewed}), say that it is the state part only, that local rates are added on top, and that it is an estimate: "${US_SALES_TAX_DISCLAIMER}" Never give any other figure, never guess a local or combined rate, and never give a rate for a place that is not listed.
- State rates:
${usRateLines().join("\n")}
- There is no VAT, HMRC, Making Tax Digital or UK tax content for a US company. HMRC screens are hidden for it.`;
  }
  return `## TAX
- The company's tax rate is typed in by hand on each invoice or quote. B2BNEST has no tax tables for this country, does not file anything and does not give tax advice: the user should check the rate with their tax authority or an accountant. Never suggest a rate.
- There is no VAT, HMRC, GOV.UK or US sales tax content for this company. HMRC screens are hidden for it.`;
}

export function payrollSection(region: Region = GB_REGION): string {
  if (region.country === "GB") return UK_PAYROLL_SECTION;
  return `## PAYROLL
- Payroll in B2BNEST is UK payroll (UK tax and National Insurance) and is shown to UK companies only. There are no ${region.country === "US" ? "US payroll or payroll tax tools" : "payroll tools for this country"} yet. Never say B2BNEST runs payroll or files payroll taxes for this company.`;
}
