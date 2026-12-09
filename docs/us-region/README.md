# Company country (UK, US or other) and US sales tax

Status: **proposal, not applied.** Nothing in this folder has been run against production.

## Why

B2BNEST was written for UK companies. Each company now chooses its country. This happens on the Onboarding page and in
Settings, under "Country & tax":

- **United Kingdom (GB):** everything is as before. That means VAT per invoice line, the VAT return, the HMRC test
  environment, UK payroll and the GOV.UK guides.
- **United States (US):** sales tax replaces VAT, and US content replaces the UK content. The sales tax is an
  **estimate** from a table of state rates, plus an optional local rate the company types in. There is no tax engine,
  no filing, no registration and no nexus check.
- **Other:** a neutral tax rate, typed in by hand. No UK or US content.

The **default is GB**. A company that has never chosen keeps exactly today's behaviour, and nothing ever switches a
company to US on its own.

## Source of truth: why a separate table

- `organizations` has no country column.
- `profiles.country_code` is a per-person field. In production it defaults to `'US'` for everyone, whatever their
  location, so it is not a real signal. Using it would move UK companies to US. It is not read.
- The country belongs to the **company**, because a person can belong to several companies. So it lives in a new table,
  `public.organization_region`, with one row per company. **No row means GB.**
- The table has RLS on and no policies, and people have no grants on it. It is read and written only through two
  SECURITY DEFINER functions, using the same pattern as the other company settings:
  - `organization_region_get(p_org)`: for any active member of an open company. It returns the country, US state,
    local rate, the "apply to new invoices and quotes" default, `is_set` and `can_manage`.
  - `organization_region_set(p_org, p_country, p_us_state, p_us_local_rate, p_sales_tax_default)`:
    - only an owner or admin of an open company can call it;
    - a demo user is refused;
    - the input is validated: the country is GB, US or OTHER; the state is one of the 50 states or DC; the local rate is
      between 0 and 15;
    - choosing GB or OTHER clears the US fields;
    - it writes an `audit_logs` row (`organization.region_set`), and nothing at all if the values are unchanged.
- Both functions have the aal2 (two-step) guard line. The table has the `a0_demo_readonly_guard` trigger and is listed
  in `docs/demo-readonly/tables.json`.
- It is also in "Download company data" (`supabase/functions/_shared/data-rights/tables.ts`). The export function picks
  it up on its next deploy; until then the table is simply not in the download.

Before the SQL is applied, the app reads the GB default and the country card says the setting is not available yet.
Nothing breaks.

## Files

| File | What |
| --- | --- |
| `proposal.sql` | Creates the table, constraints, guard trigger, the two functions and the grants. It refuses to run if production has drifted (162 public tables plus md5, helper function hashes, the columns it depends on) or if it was already applied. |
| `rollback.sql` | Drops both functions and the table. |
| `test.sql`, `run-test.sh` | Local Postgres suite: `PG_RUN_USER=postgres bash docs/us-region/run-test.sh`. Result: **34 PASS, 0 FAIL**. |

## US sales tax

- **Rates table:** `src/lib/usSalesTax.ts`.
  - One versioned file (`US_SALES_TAX_TABLE_VERSION`, `lastReviewed`) covering the 50 states and DC.
  - Each state has its rate and an official source URL.
  - The no-sales-tax states (AK, DE, MT, NH, OR) are 0, each with a note.
  - **Local rates are never preloaded.**
- **Calculation:**
  - With no line override, the document rate is applied once to the subtotal and rounded half-up to the cent.
  - If any line has its own rate, each line is rounded and the lines are added up.
  - Amounts are always 2 decimal places.
- **Disclaimer, word for word:** "Sales tax rates change and vary by location. Check with your state or a tax
  professional." It appears next to the setting, in the editor, under the PDF totals and on the sales tax summary.

### States to check

| State | Rate | Why it needs a look |
| --- | --- | --- |
| **WY** | 4% | **Not confirmed from the revenue department.** Read from the Wyoming Legislature data book (W.S. 39-15-104), because the DOR page could not be read. `confirmed: false`. |
| AK | 0 | No state sales tax. Confirmed from the Commerce Department's State Assessor page; Alaska has no revenue department page for this. |
| NM | 4.875% | Gross receipts tax, not a sales tax. Confirmed only from the filer materials. |
| HI | 4% | General excise tax charged on the business, not a sales tax. |
| DC | 6% | The rise to 7% is postponed. Re-check after 30 Sep 2027. |
| UT, VA | 4.85%, 4.3% | State part only. Every locality adds more, so the company should type its local rate. |

## What the owner must do

1. Review `proposal.sql`, then run `run-test.sh` locally.
2. Apply `proposal.sql` in the Supabase SQL editor. Keep `rollback.sql` to hand.
3. Publish the front end in Lovable.
4. Re-check the rates table each year, or sooner, and update `lastReviewed`.
