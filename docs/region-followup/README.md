# Region follow-up

Builds on docs/us-region (company region: `organization_region`, `useRegion`, `RegionProvider`). UK companies see what
they saw before; HMRC stays sandbox only; nothing here files, submits or advises on tax.

## How the AI functions know the region

The browser sends only the company id (`organizationId`). `ai-assistant` and `generate-legal-document` then call
`organization_region_get` **as the caller** (an anon client carrying the caller's own JWT), so the database's own
membership check decides whether they may read it. Anything unexpected (no id, not a uuid, not a member, an error, an
unknown country or US state) is treated as GB. A country sent by the browser is ignored. This is why the region is
read server-side: a browser can't make the assistant talk about another company or another country's tax.

Shared code: `supabase/functions/_shared/region.ts` (`regionFromData`, `readRegion`), tested in `region_test.ts`.

## US sales tax rates in the AI prompt

The assistant may quote only the rates in the app's table (`src/lib/usSalesTax.ts`). Edge Functions can't import from
`src/`, so `supabase/functions/_shared/us-sales-tax-rates.ts` is a **generated copy**:

```
node --experimental-strip-types --no-warnings scripts/gen-us-sales-tax-copy.mjs
```

`src/test/usSalesTaxCopy.test.ts` fails if the copy drifts from the app table (any rate, name, note, version or date).
Regenerate after every change to `usSalesTax.ts`.

## Ledger: sales tax is not VAT (`proposal.sql`, `rollback.sql`, NOT APPLIED)

`_ledger_auto_plan` gains one rule: a company whose region is US or Other never posts an invoice's tax to the VAT
control account. Such an invoice gets the needs-attention reason `sales_tax_not_vat` and is posted by hand. UK
companies (row GB, or no row) keep the same rules and the same hash, so nothing already posted is re-posted. A
"Sales tax payable" system account is a follow-up (it also needs the chart seed, the bank-posting allow-list and
reports). Read on 9 Dec 2026: production has no non-UK invoice with tax already posted.

Local test (disposable Postgres, never production): `PG_RUN_USER=postgres bash docs/region-followup/run-test.sh`.

Apply `proposal.sql` **before** deploying the front end: the Ledger's note for non-UK companies says such invoices are
not posted automatically, which is only true once the SQL is in.

## Top-up availability

`create-ai-topup-checkout` answers `{ "mode": "status" }` with `{ available }` (the flag on and a Stripe key set),
without touching the database or Stripe. Settings → Billing shows the three packs disabled with "Not available yet"
on a clear "no" (also an older deployment's 503 `topups_disabled`); any unclear answer leaves them as before. The
demo guard still refuses demo people first (403), which counts as unclear.
