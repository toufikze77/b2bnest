# VAT registration number on UK invoices (and quotes that show VAT)

A UK VAT invoice must show the seller's VAT registration number. Until now B2BNEST did not print it.

## Where the number comes from, and why

The number was only saved in `hmrc_settings.vat_number`, for the HMRC sandbox connection. That is the wrong source for documents:

- **It belongs to one person, not the company.** The row is keyed on `user_id`, and its policies are "Users can … their own HMRC settings". A teammate making an invoice cannot read it, and should not.
- **It sits next to secrets.** The same row holds `client_secret`. Widening read access to it for the document pipeline is not acceptable.

So the number now lives with the company's other business details, which already fill new documents:

- **`organization_business_details.vat_number`** is read through `organization_business_details_get`, by any member of the company. It is saved through the new `organization_business_details_set(uuid, text, text, text)`, by an owner or admin only. Both are SECURITY DEFINER functions with the two-step guard, and nobody can read or write the table directly.
- **`invoices.company_vat_number`** and **`quotes.company_vat_number`** hold each document's own copy, exactly like `company_name` and `company_address`.
  - A change in Settings never changes a document already saved.
  - Existing documents have no number, so they print exactly as before.
  - These columns use the tables' existing row security; no policy or grant changes.

`hmrc_settings` is not read or changed.

## Format (checked in the browser and the database)

- Accepted: `GB` followed by 9 digits, or 12 digits for a branch trader.
- Spaces are removed and letters made upper case.
- 9 or 12 digits typed on their own get `GB` in front.
- Anything else is refused: `XI` (Northern Ireland), `GBGD` and `GBHA` (government and health authorities), and numbers of the wrong length.
- **This is a format check only.** Nothing asks HMRC whether the number is real, and no screen says it has been checked.

## Where it prints

The line reads "VAT registration number: GB123456789". It goes in the seller block, under the address, in three places:

- the on-screen document preview;
- the downloaded PDF;
- the PDF attached to the document email (the same PDF).

| Document | Prints when |
|---|---|
| Invoice | it has a number (a number means the seller is VAT registered, so it prints even on a zero-rated invoice) |
| Quote | it has a number **and** shows VAT (tax amount above zero) |
| US (sales tax) documents | never |

The app has no credit notes, so there is nothing else to change.

## In the quote and invoice form

- **New UK documents** start with the saved number, as they already do with the name and address.
  - A number typed by hand is never overwritten.
  - "Use my business details again" puts the saved number back.
- **Existing documents** keep their own value and are never refilled.
- **VAT charged but no number:** a warning shows: "Add your VAT number in Settings, Country & tax, so it prints on this invoice." Saving still works.
- **A badly formed number** stops the save, with the format message.

## Before and after the SQL

| | Before `proposal.sql` | After |
|---|---|---|
| Settings, Country & tax | The field is shown disabled: "Saving a VAT registration number needs a database update that has not been applied yet." Name and address still save (3-argument function). | Owners and admins can save it. Members see it read-only. |
| Quote and invoice form | No VAT number field, no warning, nothing extra saved. | The field, prefill and warning, as above. |
| Saving a document | As today. If a save ever meets a missing `company_vat_number` column, it is retried without it. | Saves the document's own copy. |
| Preview and PDF | No VAT line (no document has a number). | The line prints by the rules above. |

## The SQL to approve: `proposal.sql` (not applied)

1. **Refuses to run unless production matches what was read on 23 December 2026:**
   - the bodies of `organization_business_details_get` and `_set(uuid, text, text)`. Production's `_set` is the docs/business-details body without its two comment lines; both versions are accepted.
   - `require_aal2_if_enrolled`;
   - the columns of `organization_business_details`, and the seller columns of `invoices` and `quotes`;
   - no VAT number columns or 4-argument function yet.
2. **Adds the three nullable columns**, each with the same format check. Existing rows stay empty.
3. **Replaces `organization_business_details_get`.** The body is the same, plus the `vat_number` key.
4. **Adds `organization_business_details_set(uuid, text, text, text)`:**
   - the same checks as the 3-argument version;
   - tidies the number, and refuses a bad one with `BUSINESS_DETAILS_BAD_VAT_NUMBER`;
   - its audit row records only whether a number is saved or changed, never the number.

   The 3-argument version stays and keeps a saved number untouched.
5. **Locks the new function down:** execute for `authenticated` only (not anon, not service_role), then re-checks the privileges of all three functions.

`rollback.sql` removes the new function, restores the previous `get` body (checked by its fingerprint) and drops the three columns. **The rollback deletes saved numbers**, on the company and on every document. Before running it, keep a copy:

```sql
SELECT 'obd' AS t, organization_id::text AS id, vat_number FROM public.organization_business_details WHERE vat_number IS NOT NULL
UNION ALL SELECT 'invoice', id::text, company_vat_number FROM public.invoices WHERE company_vat_number IS NOT NULL
UNION ALL SELECT 'quote', id::text, company_vat_number FROM public.quotes WHERE company_vat_number IS NOT NULL;
```

### Approval steps

1. Review `proposal.sql` and `rollback.sql`.
2. Run the local test, which never touches production: `PG_RUN_USER=postgres bash docs/vat-number/run-test.sh`. Every line should start with `PASS|`.
3. Have the owner's assistant re-read the production fingerprints named at the top of `proposal.sql`. The proposal also checks them itself and refuses on any difference.
4. Apply `proposal.sql` as one transaction, in the Supabase SQL editor.
5. Check:
   - `SELECT public.organization_business_details_get('<your company id>')` as a signed-in owner now has `vat_number`;
   - Settings, Country & tax shows the field enabled.
6. Save your number in Settings. Create a test invoice. Check the preview and the PDF show the line.

### Tested locally

`docs/vat-number/run-test.sh` runs on a disposable Postgres 16 copy: the docs/business-details base, with that proposal applied. `fixture.sql` gives the stub `quotes` table production's seller columns.

All checks pass:

- apply;
- a second apply is refused;
- the demo coverage check still passes;
- the rollback restores the exact previous state (functions, constraints, columns, triggers, policies, grants, RLS);
- a second rollback is refused;
- re-apply works;
- a drifted two-step guard is refused with nothing applied;
- the suite (`test.sql`):
  - shape and grants;
  - tidying: spaces, upper case, `GB` added;
  - 9 and 12 digits;
  - bad numbers refused;
  - "no change" writes nothing;
  - the 3-argument set keeps the number;
  - a blank value clears it;
  - another company can't be changed or read;
  - a member reads it but can't save;
  - the demo account can't save;
  - audit rows never hold the number;
  - invoices and quotes refuse a badly formed number;
  - existing invoices have no number.
