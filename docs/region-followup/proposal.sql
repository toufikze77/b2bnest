-- Region follow-up: a US or other-country company's invoice sales tax must never post to the UK VAT account.
-- NOT APPLIED. Apply by hand in one transaction after review; rollback.sql undoes it.
--
-- Today _ledger_auto_plan posts an invoice's tax line to the VAT control account (system_key 'vat_control').
-- Non-GBP invoices are already skipped (currency_not_gbp), so a USD invoice never posts at all. The gap is a
-- non-UK company issuing a GBP invoice with tax: its tax would land in VAT. This change leaves such an invoice
-- unposted with a needs-attention reason, 'sales_tax_not_vat', so it can be journalled by hand to the company's own
-- sales tax account. Chosen over a new "Sales tax payable" system account because that would also need the chart
-- seed, the bank-posting allow-list and the reports changed; it is listed as a follow-up.
--
-- UK companies (organization_region GB, or no row, which means GB) are unchanged: the same CASE order and the
-- same hash, so nothing already posted is re-posted. Read on 9 Dec 2026: production has no non-UK invoice with
-- tax already posted, so nothing needs reversing.
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.organization_region') IS NULL THEN RAISE EXCEPTION 'docs/us-region is not applied'; END IF;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = 'public._ledger_auto_plan(uuid,uuid)'::regprocedure) IS DISTINCT FROM '0832f99e94d54cad15d380145df2d628' THEN
    RAISE EXCEPTION '_ledger_auto_plan differs from production as read on 9 Dec 2026';
  END IF;
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'lpi_reason' AND conrelid = 'public.ledger_post_issues'::regclass) IS DISTINCT FROM
     'CHECK ((reason_code = ANY (ARRAY[''before_start''::text, ''period_locked''::text, ''amounts_do_not_add_up''::text, ''amounts_missing''::text, ''not_whole_pence''::text, ''zero_total''::text, ''negative_amount''::text, ''currency_not_gbp''::text, ''paid_date_missing''::text, ''issue_not_posted''::text, ''reversal_period_locked''::text, ''processing_failed''::text, ''vat_details_missing''::text, ''category_not_mapped''::text, ''category_account_missing''::text, ''category_account_inactive''::text])))' THEN
    RAISE EXCEPTION 'lpi_reason differs from production as read on 9 Dec 2026';
  END IF;
END $$;

ALTER TABLE public.ledger_post_issues DROP CONSTRAINT lpi_reason;
ALTER TABLE public.ledger_post_issues ADD CONSTRAINT lpi_reason CHECK (reason_code = ANY (ARRAY['before_start', 'period_locked',
  'amounts_do_not_add_up', 'amounts_missing', 'not_whole_pence', 'zero_total', 'negative_amount', 'currency_not_gbp', 'paid_date_missing',
  'issue_not_posted', 'reversal_period_locked', 'processing_failed', 'vat_details_missing', 'category_not_mapped', 'category_account_missing',
  'category_account_inactive', 'sales_tax_not_vat']));

CREATE OR REPLACE FUNCTION public._ledger_auto_plan(p_org uuid, p_invoice uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  i public.invoices; s public.ledger_settings; v_status text; v_sub bigint; v_tax bigint; v_total bigint;
  v_date date; v_pay date; v_issue jsonb := jsonb_build_object('want', false); v_payment jsonb := jsonb_build_object('want', false);
  v_reason text; v_pay_reason text; v_country text;
BEGIN
  SELECT * INTO i FROM public.invoices WHERE id = p_invoice;
  SELECT * INTO s FROM public.ledger_settings WHERE organization_id = p_org;
  IF NOT FOUND OR i.id IS NULL OR i.organization_id IS DISTINCT FROM p_org OR i.archived_at IS NOT NULL THEN
    RETURN jsonb_build_object('label', left(i.invoice_number, 120), 'poster', i.user_id, 'issue', v_issue, 'payment', v_payment);
  END IF;
  v_status := lower(btrim(COALESCE(i.status, '')));
  IF v_status NOT IN ('sent', 'overdue', 'paid') THEN
    RETURN jsonb_build_object('label', left(i.invoice_number, 120), 'poster', i.user_id, 'issue', v_issue, 'payment', v_payment);
  END IF;
  -- docs/region-followup: no row means GB, as organization_region_get.
  SELECT r.country_code INTO v_country FROM public.organization_region r WHERE r.organization_id = p_org;
  v_country := COALESCE(v_country, 'GB');
  v_date := COALESCE(i.tax_point_date, (i.created_at AT TIME ZONE 'Europe/London')::date);
  v_sub := public._ledger_auto_pence(i.subtotal); v_tax := public._ledger_auto_pence(COALESCE(i.tax_amount, 0)); v_total := public._ledger_auto_pence(i.total_amount);
  v_reason := CASE
    WHEN upper(btrim(COALESCE(i.currency, ''))) <> 'GBP' THEN 'currency_not_gbp'
    WHEN i.subtotal IS NULL OR i.total_amount IS NULL THEN 'amounts_missing'
    WHEN v_sub IS NULL OR v_tax IS NULL OR v_total IS NULL THEN 'not_whole_pence'
    WHEN v_sub < 0 OR v_tax < 0 OR v_total < 0 THEN 'negative_amount'
    WHEN v_total = 0 THEN 'zero_total'
    WHEN v_sub + v_tax <> v_total THEN 'amounts_do_not_add_up'
    WHEN v_tax > 0 AND v_country <> 'GB' THEN 'sales_tax_not_vat'
    WHEN v_date < s.start_date THEN 'before_start'
    WHEN s.locked_through IS NOT NULL AND v_date <= s.locked_through THEN 'period_locked'
  END;
  IF v_reason IS NULL THEN
    v_issue := jsonb_build_object('want', true, 'date', v_date, 'subtotal', v_sub, 'tax', v_tax, 'total', v_total,
      'hash', md5(concat_ws('|', 'v1', i.invoice_number, v_date, v_sub, v_tax, v_total)));
  ELSE
    v_issue := jsonb_build_object('want', false, 'reason', v_reason, 'date', v_date, 'total', v_total);
  END IF;
  IF v_status = 'paid' THEN
    v_pay := (i.paid_at AT TIME ZONE 'Europe/London')::date;
    v_pay_reason := CASE
      WHEN i.paid_at IS NULL THEN 'paid_date_missing'
      WHEN v_pay < s.start_date THEN 'before_start'
      WHEN s.locked_through IS NOT NULL AND v_pay <= s.locked_through THEN 'period_locked'
      WHEN v_reason IS NOT NULL THEN 'issue_not_posted'
    END;
    IF v_reason = 'before_start' AND v_pay_reason = 'before_start' THEN v_pay_reason := NULL; END IF;
    IF v_pay_reason IS NULL THEN
      v_payment := jsonb_build_object('want', true, 'date', v_pay, 'total', v_total,
        'hash', md5(concat_ws('|', 'v1', i.invoice_number, v_pay, v_total)));
    ELSE
      v_payment := jsonb_build_object('want', false, 'reason', v_pay_reason, 'date', v_pay, 'total', v_total);
    END IF;
  END IF;
  RETURN jsonb_build_object('label', left(i.invoice_number, 120), 'poster', i.user_id, 'issue', v_issue, 'payment', v_payment);
END;
$function$;

COMMIT;
