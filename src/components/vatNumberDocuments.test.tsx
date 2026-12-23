// docs/vat-number: the quote and invoice form (prefill, hand edits, warning, saving) and the Settings field.
// Supabase is mocked: nothing is saved or sent.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({
  user: { id: 'u1' }, writes: [] as Record<string, unknown>[], rpcCalls: [] as { fn: string; args: Record<string, unknown> }[],
  vatColumn: true, saved: { business_name: 'X Trading Ltd', business_address: '1 High St', vat_number: 'GB123456789' as string | null },
  missingColumnOnce: false,
  org: { memberships: [{ organizationId: 'org-x', name: 'Company X', role: 'owner' }], organizationId: 'org-x' as string | null, organization: { organizationId: 'org-x', name: 'Company X', role: 'owner' } },
}));
const toastMock = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/use-toast', () => ({ toast: toastMock }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: st.user }) }));
vi.mock('@/hooks/useUserSettings', () => ({ useUserSettings: () => ({ settings: { currency_code: 'GBP' } }) }));
vi.mock('@/contexts/OrganizationContext', () => ({ useOptionalActiveOrganization: () => st.org }));
vi.mock('@/contexts/demoModeState', () => ({ useDemoMode: () => ({ isDemo: false }) }));
vi.mock('@/components/ImageUpload', () => ({ default: () => null }));
vi.mock('@/integrations/supabase/client', () => {
  const done = (payload: Record<string, unknown>) => {
    st.writes.push(payload);
    const single = async () => {
      if (st.missingColumnOnce && 'company_vat_number' in payload) {
        st.missingColumnOnce = false;
        return { data: null, error: { code: 'PGRST204', message: "Could not find the 'company_vat_number' column of 'invoices' in the schema cache" } };
      }
      return { data: { id: 'new', ...payload }, error: null };
    };
    return { select: () => ({ single }), eq: () => ({ select: () => ({ single }) }) };
  };
  return {
    supabase: {
      from: () => ({
        select: () => ({ eq: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }), order: async () => ({ data: [], error: null }) }) }),
        insert: (rows: Record<string, unknown>[]) => done(rows[0]),
        update: (row: Record<string, unknown>) => done(row),
      }),
      rpc: async (fn: string, args: Record<string, unknown>) => {
        st.rpcCalls.push({ fn, args });
        if (fn === 'organization_business_details_set') {
          st.saved = { business_name: String(args.p_business_name), business_address: String(args.p_business_address), vat_number: (args.p_vat_number as string) || null };
        }
        const base = { business_name: st.saved.business_name, business_address: st.saved.business_address, is_set: true, can_manage: true };
        return { data: st.vatColumn ? { ...base, vat_number: st.saved.vat_number } : base, error: null };
      },
    },
  };
});

import QuoteInvoiceCreationSection from './QuoteInvoiceCreationSection';
import BusinessDetailsSettings from './settings/BusinessDetailsSettings';
import { resetBusinessDetailsCache } from '@/hooks/useBusinessDetails';

beforeEach(() => {
  st.writes.length = 0; st.rpcCalls.length = 0; st.vatColumn = true; st.missingColumnOnce = false;
  st.saved = { business_name: 'X Trading Ltd', business_address: '1 High St', vat_number: 'GB123456789' };
  toastMock.mockReset();
  resetBusinessDetailsCache();
});
const vatBox = () => screen.getByLabelText('VAT registration number') as HTMLInputElement;
const fillRest = (rate = '100') => {
  fireEvent.change(screen.getByLabelText('Client Name *'), { target: { value: 'Acme Ltd' } });
  fireEvent.change(screen.getAllByLabelText('Description *')[0], { target: { value: 'Work' } });
  fireEvent.change(screen.getAllByLabelText('Rate')[0], { target: { value: rate } });
};
const saveDraft = () => fireEvent.click(screen.getByRole('button', { name: /Save as Draft/ }));

describe('invoice form: VAT registration number', () => {
  it('a new invoice starts with the saved number and saves its own copy', async () => {
    const saved = vi.fn();
    render(<QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={saved} />);
    await waitFor(() => expect(vatBox().value).toBe('GB123456789'));
    fillRest();
    expect(screen.queryByTestId('vat-number-missing')).toBeNull();
    saveDraft();
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(st.writes[0]).toMatchObject({ company_vat_number: 'GB123456789' });
  });

  it('a hand-typed number is never overwritten by the saved one, and is saved tidied', async () => {
    const saved = vi.fn();
    render(<><QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={saved} /><BusinessDetailsSettings /></>);
    const [formBox, settingsBox] = await waitFor(() => {
      const boxes = screen.getAllByLabelText('VAT registration number') as HTMLInputElement[];
      expect(boxes.map((b) => b.value)).toEqual(['GB123456789', 'GB123456789']);
      return boxes;
    });
    fireEvent.change(formBox, { target: { value: 'gb 987 6543 21' } });
    // A new number is saved in Settings while the invoice is open: the typed value stays.
    fireEvent.change(settingsBox, { target: { value: 'GB111111111' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save business details' }));
    await waitFor(() => expect(st.saved.vat_number).toBe('GB111111111'));
    await new Promise((r) => setTimeout(r, 20));
    expect(formBox.value).toBe('gb 987 6543 21');
    fillRest();
    saveDraft();
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(st.writes[0]).toMatchObject({ company_vat_number: 'GB987654321' });
  });

  it('an untouched number follows a new number saved in Settings', async () => {
    render(<><QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={vi.fn()} /><BusinessDetailsSettings /></>);
    const [formBox, settingsBox] = await waitFor(() => {
      const boxes = screen.getAllByLabelText('VAT registration number') as HTMLInputElement[];
      expect(boxes[0].value).toBe('GB123456789');
      return boxes;
    });
    fireEvent.change(settingsBox, { target: { value: 'GB111111111' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save business details' }));
    await waitFor(() => expect(formBox.value).toBe('GB111111111'));
  });

  it('VAT charged and no number: the warning shows, and saving still works', async () => {
    st.saved = { ...st.saved, vat_number: null };
    const saved = vi.fn();
    render(<QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={saved} />);
    await waitFor(() => expect(vatBox()).toBeInTheDocument());
    fillRest();
    expect(await screen.findByTestId('vat-number-missing')).toHaveTextContent('Add your VAT number in Settings, Country & tax, so it prints on this invoice.');
    saveDraft();
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(st.writes[0]).toMatchObject({ company_vat_number: null });
  });

  it('no VAT charged and no number: no warning', async () => {
    st.saved = { ...st.saved, vat_number: null };
    render(<QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={vi.fn()} />);
    await waitFor(() => expect(vatBox()).toBeInTheDocument());
    fillRest('0');
    expect(screen.queryByTestId('vat-number-missing')).toBeNull();
  });

  it('a badly formed number blocks saving with a clear message', async () => {
    const saved = vi.fn();
    render(<QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={saved} />);
    await waitFor(() => expect(vatBox().value).toBe('GB123456789'));
    fireEvent.change(vatBox(), { target: { value: 'GB12' } });
    expect(vatBox()).toHaveAttribute('aria-invalid', 'true');
    fillRest();
    saveDraft();
    await waitFor(() => expect(toastMock).toHaveBeenCalledWith(expect.objectContaining({ description: expect.stringContaining('GB followed by 9 digits') })));
    expect(st.writes).toHaveLength(0);
    expect(saved).not.toHaveBeenCalled();
  });

  it('an existing invoice keeps its own number (never refilled)', async () => {
    const doc = { id: 'inv-1', invoice_number: 'INV-1', client_name: 'Acme', company_name: 'Old', company_address: '', company_vat_number: null,
      items: [{ description: 'Work', quantity: 1, rate: 100, amount: 100, vat_treatment: 'standard' }], status: 'draft', organization_id: 'org-x' };
    render(<QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={vi.fn()} editingDocument={doc} />);
    await waitFor(() => expect(vatBox()).toBeInTheDocument());
    await new Promise((r) => setTimeout(r, 20));
    expect(vatBox().value).toBe('');
  });

  it('before the database update: no field, nothing extra saved', async () => {
    st.vatColumn = false;
    const saved = vi.fn();
    render(<QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={saved} />);
    await waitFor(() => expect((screen.getByLabelText('Company Name') as HTMLInputElement).value).toBe('X Trading Ltd'));
    expect(screen.queryByLabelText('VAT registration number')).toBeNull();
    fillRest();
    saveDraft();
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(st.writes[0]).not.toHaveProperty('company_vat_number');
  });

  it('a missing column on save: saved again without it', async () => {
    st.missingColumnOnce = true;
    const saved = vi.fn();
    render(<QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={saved} />);
    await waitFor(() => expect(vatBox().value).toBe('GB123456789'));
    fillRest();
    saveDraft();
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(st.writes).toHaveLength(2);
    expect(st.writes[1]).not.toHaveProperty('company_vat_number');
  });
});

describe('Settings, Country & tax: VAT registration number', () => {
  it('saves a tidied number through the 4-argument function', async () => {
    render(<BusinessDetailsSettings />);
    await waitFor(() => expect(vatBox().value).toBe('GB123456789'));
    fireEvent.change(vatBox(), { target: { value: '987 654 321' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save business details' }));
    await waitFor(() => expect(st.rpcCalls.some((c) => c.fn === 'organization_business_details_set')).toBe(true));
    expect(st.rpcCalls.find((c) => c.fn === 'organization_business_details_set')!.args).toMatchObject({ p_vat_number: 'GB987654321' });
  });
  it('a badly formed number cannot be saved', async () => {
    render(<BusinessDetailsSettings />);
    await waitFor(() => expect(vatBox().value).toBe('GB123456789'));
    fireEvent.change(vatBox(), { target: { value: 'XI12' } });
    expect(screen.getByRole('button', { name: 'Save business details' })).toBeDisabled();
    expect(screen.getByText(/GB followed by 9 digits \(or 12 for a branch\)/)).toBeInTheDocument();
  });
  it('before the database update: the field is shown disabled with a note, and the old 3-argument save is used', async () => {
    st.vatColumn = false;
    render(<BusinessDetailsSettings />);
    await waitFor(() => expect((screen.getByLabelText('Business name') as HTMLInputElement).value).toBe('X Trading Ltd'));
    expect(vatBox()).toBeDisabled();
    expect(screen.getByText(/needs a database update that has not been applied yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save business details' }));
    await waitFor(() => expect(st.rpcCalls.some((c) => c.fn === 'organization_business_details_set')).toBe(true));
    expect(st.rpcCalls.find((c) => c.fn === 'organization_business_details_set')!.args).not.toHaveProperty('p_vat_number');
  });
});
