-- Region follow-up ledger test (DISPOSABLE local Postgres only; run by docs/region-followup/run-test.sh).
-- One transaction, rolled back. Fictional companies only: 1 = GB (row), 2 = no region row (GB), 3 = US, 4 = OTHER.
\set ON_ERROR_STOP 1
BEGIN;
\i docs/phase37/test-helpers.sql
INSERT INTO auth.users (id, email) VALUES ('fb000000-0000-4000-8000-000000000001', 'rf1@example.test');
INSERT INTO public.profiles (id, email, full_name, is_active) VALUES ('fb000000-0000-4000-8000-000000000001', 'rf1@example.test', 'Person 1', true)
  ON CONFLICT (id) DO NOTHING;
INSERT INTO public.organizations (id, name, slug, created_by)
SELECT ('0fb00000-0000-4000-8000-00000000000' || x)::uuid, 'Company ' || x, 'rf-co-' || x, 'fb000000-0000-4000-8000-000000000001' FROM generate_series(1, 4) x;
INSERT INTO public.ledger_settings (organization_id, start_date, opening_mode)
SELECT ('0fb00000-0000-4000-8000-00000000000' || x)::uuid, '2026-01-01', 'fresh' FROM generate_series(1, 4) x;
INSERT INTO public.organization_region (organization_id, country_code, us_state) VALUES
  ('0fb00000-0000-4000-8000-000000000001', 'GB', NULL), ('0fb00000-0000-4000-8000-000000000003', 'US', 'TX'),
  ('0fb00000-0000-4000-8000-000000000004', 'OTHER', NULL);

CREATE FUNCTION pg_temp.o(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('0fb00000-0000-4000-8000-00000000000' || n)::uuid $$;
CREATE FUNCTION pg_temp.inv(org int, num text, tax numeric, cur text DEFAULT 'GBP') RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO public.invoices (user_id, organization_id, invoice_number, status, subtotal, tax_amount, total_amount, currency, created_at)
  VALUES ('fb000000-0000-4000-8000-000000000001', pg_temp.o(org), num, 'sent', 100, tax, 100 + tax, cur, '2026-06-01 12:00:00+00') RETURNING id $$;
CREATE FUNCTION pg_temp.plan(org int, num text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public._ledger_auto_plan(pg_temp.o(org), (SELECT id FROM public.invoices WHERE invoice_number = num))->'issue' $$;

SELECT pg_temp.inv(1, 'GB-TAX', 20), pg_temp.inv(2, 'NONE-TAX', 20), pg_temp.inv(3, 'US-TAX', 8.25), pg_temp.inv(3, 'US-NOTAX', 0),
       pg_temp.inv(4, 'OT-TAX', 10), pg_temp.inv(3, 'US-USD', 8.25, 'USD');

DO $$
BEGIN
  PERFORM pg_temp.ok((pg_temp.plan(1, 'GB-TAX')->>'want')::boolean AND (pg_temp.plan(1, 'GB-TAX')->>'tax')::int = 2000, 'GB company: taxed invoice posts with its VAT, as before');
  PERFORM pg_temp.ok((pg_temp.plan(2, 'NONE-TAX')->>'want')::boolean, 'no region row means GB: posts as before');
  PERFORM pg_temp.ok(pg_temp.plan(1, 'GB-TAX')->>'hash' = md5(concat_ws('|', 'v1', 'GB-TAX', '2026-06-01'::date, 10000, 2000, 12000)), 'GB hash unchanged, so nothing re-posts');
  PERFORM pg_temp.ok(pg_temp.plan(3, 'US-TAX')->>'reason' = 'sales_tax_not_vat', 'US company GBP invoice with tax: not posted, sales_tax_not_vat');
  PERFORM pg_temp.ok(pg_temp.plan(4, 'OT-TAX')->>'reason' = 'sales_tax_not_vat', 'other-country company with tax: not posted');
  PERFORM pg_temp.ok((pg_temp.plan(3, 'US-NOTAX')->>'want')::boolean, 'US company with no tax: posts (no tax line, nothing in VAT)');
  PERFORM pg_temp.ok(pg_temp.plan(3, 'US-USD')->>'reason' = 'currency_not_gbp', 'USD invoice: skipped as before');
  PERFORM pg_temp.ok(NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lpi_reason') OR
    (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'lpi_reason') LIKE '%sales_tax_not_vat%', 'the new reason is allowed');
END $$;
ROLLBACK;
