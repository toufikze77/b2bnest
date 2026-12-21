// docs/business-details: "Your Information" on quotes and invoices. Supabase is mocked: nothing is saved or sent.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({
  user: { id: 'u1' }, writes: [] as Record<string, unknown>[], rpc: true, missing: false,
  saved: {} as Record<string, { business_name: string | null; business_address: string | null }>,
  org: { memberships: [{ organizationId: 'org-x', name: 'Company X', role: 'owner' }, { organizationId: 'org-y', name: 'Company Y', role: 'owner' }], organizationId: 'org-x' as string | null },
}));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: st.user }) }));
vi.mock('@/hooks/useUserSettings', () => ({ useUserSettings: () => ({ settings: { currency_code: 'GBP' } }) }));
vi.mock('@/contexts/OrganizationContext', () => ({ useOptionalActiveOrganization: () => st.org }));
vi.mock('@/components/ImageUpload', () => ({ default: () => null }));
vi.mock('@/integrations/supabase/client', () => {
  const done = (payload: Record<string, unknown>) => {
    st.writes.push(payload);
    const single = async () => ({ data: { id: 'new', ...payload }, error: null });
    return { select: () => ({ single }), eq: () => ({ select: () => ({ single }) }) };
  };
  const supabase: Record<string, unknown> = {
    from: () => ({
      select: () => ({ eq: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }), order: async () => ({ data: [], error: null }) }) }),
      insert: (rows: Record<string, unknown>[]) => done(rows[0]),
      update: (row: Record<string, unknown>) => done(row),
    }),
  };
  Object.defineProperty(supabase, 'rpc', {
    get: () => (st.rpc ? async (_fn: string, args: { p_organization_id: string }) => {
      if (st.missing) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.organization_business_details_get' } };
      const row = st.saved[args.p_organization_id];
      return { data: { business_name: row?.business_name ?? null, business_address: row?.business_address ?? null, is_set: !!row, can_manage: true }, error: null };
    } : undefined),
  });
  return { supabase };
});

import QuoteInvoiceCreationSection from './QuoteInvoiceCreationSection';
import { resetBusinessDetailsCache } from '@/hooks/useBusinessDetails';

beforeEach(() => {
  st.writes.length = 0; st.rpc = true; st.missing = false; st.org.organizationId = 'org-x';
  st.saved = { 'org-x': { business_name: 'X Trading Ltd', business_address: '1 High St\nLeeds' } };
  resetBusinessDetailsCache();
});
const nameBox = () => screen.getByLabelText('Company Name') as HTMLInputElement;
const addressBox = () => screen.getByLabelText('Company Address') as HTMLTextAreaElement;
const fillRest = () => {
  fireEvent.change(screen.getByLabelText('Client Name *'), { target: { value: 'Acme Ltd' } });
  fireEvent.change(screen.getAllByLabelText('Description *')[0], { target: { value: 'Work' } });
  fireEvent.change(screen.getAllByLabelText('Rate')[0], { target: { value: '100' } });
};

describe('Your Information: filled from business details', () => {
  it('a new invoice starts with the saved details and saves them on the document', async () => {
    const saved = vi.fn();
    render(<QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={saved} />);
    await waitFor(() => expect(nameBox().value).toBe('X Trading Ltd'));
    expect(addressBox().value).toBe('1 High St\nLeeds');
    expect(screen.getByTestId('business-details-note').textContent).toContain('Filled from your business details. Change them here for this document only.');
    expect(screen.getByRole('link', { name: 'business details' }).getAttribute('href')).toBe('/settings?tab=region#business-details');
    fillRest();
    fireEvent.click(screen.getByRole('button', { name: /Save as Draft/ }));
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(st.writes[0]).toMatchObject({ company_name: 'X Trading Ltd', company_address: '1 High St\nLeeds' });
  });

  it('a new quote uses the active company', async () => {
    st.org.organizationId = 'org-y';
    st.saved['org-y'] = { business_name: 'Y Services', business_address: 'Bristol' };
    render(<QuoteInvoiceCreationSection documentType="quote" onDocumentSaved={vi.fn()} />);
    await waitFor(() => expect(nameBox().value).toBe('Y Services'));
    expect(addressBox().value).toBe('Bristol');
  });

  it('nothing saved: the company name and an empty address', async () => {
    st.saved = {};
    render(<QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={vi.fn()} />);
    await waitFor(() => expect(nameBox().value).toBe('Company X'));
    expect(addressBox().value).toBe('');
    expect(screen.getByTestId('business-details-note').textContent).toContain('Filled from your company name.');
  });

  it('a hand edit is kept when the company changes; untouched fields follow', async () => {
    st.saved['org-y'] = { business_name: 'Y Services', business_address: 'Bristol' };
    render(<QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={vi.fn()} />);
    await waitFor(() => expect(nameBox().value).toBe('X Trading Ltd'));
    fireEvent.change(nameBox(), { target: { value: 'My Own Name' } });
    fireEvent.change(screen.getByLabelText('Company *'), { target: { value: 'org-y' } });
    await waitFor(() => expect(addressBox().value).toBe('Bristol'));
    expect(nameBox().value).toBe('My Own Name');
    fireEvent.click(screen.getByRole('button', { name: 'Use my business details again' }));
    expect(nameBox().value).toBe('Y Services');
    expect(addressBox().value).toBe('Bristol');
  });

  it('editing a document never refills; the button puts the saved details back', async () => {
    const doc = { id: 'i1', invoice_number: 'INV-1', client_name: 'Acme', company_name: 'Old Name Ltd', company_address: 'Old Street',
      items: [{ description: 'Old', quantity: 1, rate: 50, amount: 50, vat_treatment: 'standard' }], currency: 'GBP', status: 'sent', created_at: '2026-10-02T09:00:00Z', organization_id: 'org-x' };
    const saved = vi.fn();
    render(<QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={saved} editingDocument={doc} />);
    await new Promise((r) => setTimeout(r, 30));
    expect(nameBox().value).toBe('Old Name Ltd');
    expect(addressBox().value).toBe('Old Street');
    expect(screen.getByTestId('business-details-note').textContent).toContain('Saved with this document.');
    fireEvent.click(screen.getByRole('button', { name: 'Use my business details again' }));
    expect(nameBox().value).toBe('X Trading Ltd');
    expect(addressBox().value).toBe('1 High St\nLeeds');
    fireEvent.click(screen.getByRole('button', { name: /Update/ }));
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(st.writes[0]).toMatchObject({ company_name: 'X Trading Ltd', company_address: '1 High St\nLeeds' });
  });

  it.each([['the SQL is not applied', () => { st.missing = true; }], ['there is no rpc at all', () => { st.rpc = false; }]])(
    'when %s the form works as before, with the company name', async (_l, setup) => {
      setup();
      const saved = vi.fn();
      render(<QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={saved} />);
      await waitFor(() => expect(nameBox().value).toBe('Company X'));
      expect(addressBox().value).toBe('');
      fireEvent.change(addressBox(), { target: { value: 'Typed by hand' } });
      fillRest();
      fireEvent.click(screen.getByRole('button', { name: /Save as Draft/ }));
      await waitFor(() => expect(saved).toHaveBeenCalled());
      expect(st.writes[0]).toMatchObject({ company_name: 'Company X', company_address: 'Typed by hand' });
    });
});
