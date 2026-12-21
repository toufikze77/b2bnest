# Business details on quotes and invoices

## What changed

- **Settings → Country & tax → Business details.** A company can save a business name (one line, at most 120
  characters) and a business address (at most 500 characters). The card says: "These appear at the top of your quotes
  and invoices. You can change them on any single quote or invoice."
  - Owners and admins can save.
  - Members see the saved values read-only.
  - The demo account sees the usual demo note and cannot save.
- **Quote and invoice form, "Your Information".**
  - A **new** document starts with the saved details of the company in use: the company chosen in the invoice's
    Company picker, or the active company for a quote.
  - With nothing saved, it starts with the company's name and an empty address. Nothing is invented.
  - A field the person has typed in is **never overwritten**. If the invoice's company changes, only the fields they
    have not touched follow the new company.
  - **Editing** a document keeps the name and address saved on it. They are never refilled, and a later change in
    Settings never changes a document already saved.
  - A note under the fields says where the values came from and links to the Settings card.
  - "Use my business details again" puts the saved values back (on a new or an existing document).
  - Saving still writes `company_name` and `company_address` to the document row, as before.
- **Company data download.** The new table is added to "Download company data" (`_shared/data-rights/tables.ts`),
  next to `organization_region`. Before the SQL is applied the export skips it, as it already skips missing tables.
- **Demo coverage list.** `docs/demo-readonly/tables.json` lists the table as "not in production yet"; it comes with
  its own demo read-only trigger.
- **Not changed:** PDFs, the document email, VAT and US sales tax, currency, the ledger and the logo.

## The SQL to approve: `proposal.sql`

Not applied. It:

1. Refuses to run unless the database matches what was read from production on 21 December 2026:
   - 168 tables, with the table-name fingerprint `f296a4ad30af4e33a80251fee5819aa9`;
   - the same `require_aal2_if_enrolled` and `demo_readonly_guard` functions;
   - the same columns on `organizations`, `organization_members`, `demo_readonly_users` and `audit_logs`;
   - no `organization_business_details` table yet.
2. Adds the table `public.organization_business_details`:
   - one row per company, deleted with the company;
   - `business_name`, `business_address`, `created_at`, `updated_at`, `updated_by`;
   - checks that the values are trimmed and within the limits.
3. Locks the table down:
   - row security is on, with no policies;
   - nobody (anon or signed in) can read or write it directly;
   - the demo read-only trigger is on it, as on other company tables.
4. Adds two functions, both `SECURITY DEFINER` with an empty search path, callable by signed-in people only (not anon):
   - **`organization_business_details_get(p_organization_id)`:**
     - any member of the company can read it;
     - it always answers `{business_name, business_address, is_set, updated_at, can_manage}`, so the screen knows
       whether the person may save, even when nothing is saved yet.
   - **`organization_business_details_set(p_organization_id, p_business_name, p_business_address)`:**
     - only for an owner or admin of an open company, with the same check as `organization_region_set`;
     - asks for two-step sign-in when the person has it set up;
     - refuses the demo account;
     - trims the values; an empty value is saved as nothing;
     - saves nothing when the values have not changed;
     - writes an audit row (`organization.business_details_set`) holding only lengths, never the name or address.

`rollback.sql` removes both functions and the table, and nothing else.

**Tested locally** with `bash docs/business-details/run-test.sh` on a Postgres 16 copy of the production table set:
41 checks pass. They cover:

- the shape;
- who can read and save;
- trimming and the limits;
- the audit rows;
- the demo account;
- the row being deleted with its company;
- applying twice being refused;
- an exact rollback;
- refusal on a database that has drifted.

## Before and after the SQL

| | Before `proposal.sql` is applied | After |
|---|---|---|
| Settings card | Shows the two fields empty and a note that saving needs a database update. No Save button. | Owners and admins can save; members read-only; demo note for the demo account. |
| New quote or invoice | Company Name starts with the company's name; the address is empty. Both can be typed in as before. | Starts with the saved name and address (or the company name and an empty address if nothing is saved). |
| Editing a document | Unchanged: the document's own values. | Unchanged: the document's own values. |
| Saving a document | Writes `company_name` and `company_address` as before. | The same. |

The only visible change before the SQL is that a new document's Company Name now starts with the company's name
instead of being empty.

## Tests

- `src/lib/businessDetails.test.ts`
- `src/hooks/useBusinessDetails.test.tsx`
- `src/components/settings/BusinessDetailsSettings.test.tsx`
- `src/components/businessDetailsPrefill.test.tsx`

No network access is needed to run them.
