-- Local test only (DISPOSABLE Postgres): the test base's quotes table is a stub. Give it the production seller columns
-- (company_name, company_address), as read on 23 Dec 2026, so the proposal's checks see what production has.
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS company_name text, ADD COLUMN IF NOT EXISTS company_address text;
