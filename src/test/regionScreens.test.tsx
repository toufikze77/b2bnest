// docs/us-region: what a UK, US and other-country company sees. UK keeps VAT and HMRC and sees no sales tax; a US
// company sees sales tax (an estimate, with the disclaimer) and no VAT or HMRC; another country gets a neutral tax rate.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RegionSettings as RegionValue } from '@/lib/region';

const st = vi.hoisted(() => ({ settings: null as null | RegionValue, orgId: 'org-1' as string | null }));
const writes: { table: string; payload: Record<string, unknown> }[] = [];

vi.mock('@/hooks/useRegion', async (orig) => {
  const real = await orig<typeof import('@/hooks/useRegion')>();
  const { DEFAULT_REGION } = await import('@/lib/region');
  return {
    ...real,
    useRegion: () => real.regionState(st.settings ?? DEFAULT_REGION, st.orgId, { loading: false, available: true, save: vi.fn(async () => st.settings ?? DEFAULT_REGION) }),
  };
});
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' }, loading: false, signOut: vi.fn() }) }));
vi.mock('@/hooks/useUserSettings', () => ({ useUserSettings: () => ({ settings: { currency_code: 'GBP' } }) }));
vi.mock('@/components/ImageUpload', () => ({ default: () => null }));
vi.mock('@/hooks/useAccess', () => ({ useAccess: () => ({ loading: false, trialEnded: false, suspended: false, state: 'subscribed', hasAccess: true, via: 'self', ownerName: null }) }));
vi.mock('@/hooks/useSubscription', () => ({ useSubscription: () => ({ isPremium: true }) }));
vi.mock('@/hooks/useFavoriteTools', () => ({ useFavoriteTools: () => ({ favorites: [], toggleFavorite: vi.fn(), isFavorited: () => false }) }));
vi.mock('@/components/BusinessToolsSEO', () => ({ default: () => null }));
vi.mock('@/components/PricingPlans', () => ({ default: () => null }));
vi.mock('@/components/HMRCIntegration', () => ({ default: () => <div>HMRC stand-in</div> }));
vi.mock('@/lib/hmrcAccess', async (orig) => ({
  ...(await orig<object>()),
  useHmrcCustomerAccess: () => ({ loading: false, state: 'visible', tester: false, canUse: true }),
}));
vi.mock('@/integrations/supabase/client', () => {
  const done = (table: string, payload: Record<string, unknown>) => {
    writes.push({ table, payload });
    const single = async () => ({ data: { id: 'new', ...payload }, error: null });
    return { select: () => ({ single }), eq: () => ({ select: () => ({ single }) }) };
  };
  const chain: Record<string, unknown> = new Proxy({}, { get: (_t, k) => (k === 'then' ? (ok: (v: unknown) => void) => ok({ data: [], error: null }) : () => chain) });
  return {
    supabase: {
      functions: { invoke: () => { throw new Error('No function may be called from this test'); } },
      rpc: async () => ({ data: null, error: null }),
      from: (table: string) => new Proxy({}, {
        get: (_t, k) => (k === 'insert' ? (rows: Record<string, unknown>[]) => done(table, rows[0])
          : k === 'update' ? (row: Record<string, unknown>) => done(table, row)
          : (chain as Record<string | symbol, unknown>)[k as string]),
      }),
    },
  };
});

import QuoteInvoiceCreationSection from '@/components/QuoteInvoiceCreationSection';
import RegionSettings from '@/components/settings/RegionSettings';
import BusinessTools from '@/pages/BusinessTools';
import { tourSteps } from '@/components/onboarding/WelcomeTour';
import { DocumentsTable } from '@/components/finance/DocumentsTable';
import { US_SALES_TAX_DISCLAIMER } from '@/lib/usSalesTax';
import { deleteForeverWording } from '@/lib/documentActions';

const GB: RegionValue = { country: 'GB', usState: null, usLocalRate: 0, salesTaxDefault: true, isSet: true, canManage: true };
const US: RegionValue = { country: 'US', usState: 'TX', usLocalRate: 2, salesTaxDefault: true, isSet: true, canManage: true };
const OTHER: RegionValue = { country: 'OTHER', usState: null, usLocalRate: 0, salesTaxDefault: true, isSet: true, canManage: true };

beforeEach(() => { st.settings = null; st.orgId = 'org-1'; writes.length = 0; });

const fill = () => {
  fireEvent.change(screen.getByLabelText('Client Name *'), { target: { value: 'Acme Inc' } });
  fireEvent.change(screen.getByLabelText('Description *'), { target: { value: 'Consulting' } });
  fireEvent.change(screen.getByLabelText(/^Rate/), { target: { value: '100' } });
};

describe('invoice editor by region', () => {
  it('UK (and the default with no row): VAT per line, no sales tax anywhere', () => {
    for (const s of [null, GB]) {
      st.settings = s;
      const { unmount } = render(<QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={vi.fn()} />);
      expect(screen.getByLabelText(/^VAT/)).toBeInTheDocument();
      expect(screen.queryByText(/Sales tax/i)).toBeNull();
      expect(screen.queryByTestId('doc-sales-tax-note')).toBeNull();
      expect(screen.queryByText(US_SALES_TAX_DISCLAIMER)).toBeNull();
      unmount();
    }
  });

  it('US: sales tax prefilled from the state + local rate, the disclaimer, no VAT; saved without VAT fields', async () => {
    st.settings = US;
    const saved = vi.fn();
    render(<QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={saved} />);
    expect(screen.queryByLabelText(/^VAT/)).toBeNull();
    expect(screen.queryByText(/HMRC/)).toBeNull();
    const rate = screen.getByLabelText(/Sales tax rate/) as HTMLInputElement;
    await waitFor(() => expect(rate.value).toBe('8.25'));
    expect(screen.getAllByText(US_SALES_TAX_DISCLAIMER).length).toBeGreaterThan(0);
    fill();
    expect(screen.getByTestId('doc-sales-tax-total')).toHaveTextContent(/Sales tax \(estimate\)/);
    fireEvent.click(screen.getByRole('button', { name: /Save as Draft/ }));
    await waitFor(() => expect(saved).toHaveBeenCalled());
    const p = writes[0].payload;
    expect(p).toMatchObject({ currency: 'USD', tax_rate: 8.25, tax_amount: 8.25, vat_status: 'not_recorded' });
    expect(p).not.toHaveProperty('vat_scheme');
    expect(p).not.toHaveProperty('tax_point_date');
    expect(JSON.stringify(p.items)).not.toMatch(/vat_/);
  });

  it('US: a per-line rate overrides the document rate for that line', async () => {
    st.settings = US;
    const saved = vi.fn();
    render(<QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={saved} />);
    await waitFor(() => expect((screen.getByLabelText(/Sales tax rate/) as HTMLInputElement).value).toBe('8.25'));
    fill();
    fireEvent.change(screen.getByLabelText(/^Sales tax %/), { target: { value: '0' } });
    expect(screen.getByTestId('doc-sales-tax-total')).toHaveTextContent(/mixed rates/);
    fireEvent.click(screen.getByRole('button', { name: /Save as Draft/ }));
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(writes[0].payload).toMatchObject({ tax_amount: 0 });
  });

  it('Other: a neutral tax rate typed by hand, no VAT, no sales tax wording, no preset rate', () => {
    st.settings = OTHER;
    render(<QuoteInvoiceCreationSection documentType="invoice" onDocumentSaved={vi.fn()} />);
    expect(screen.queryByLabelText(/^VAT/)).toBeNull();
    expect(screen.queryByText(/Sales tax/i)).toBeNull();
    expect(screen.queryByText(US_SALES_TAX_DISCLAIMER)).toBeNull();
    expect((screen.getByLabelText(/Tax rate/) as HTMLInputElement).value).toMatch(/^0?$/);
  });
});

describe('Country & tax settings card', () => {
  it('UK: no sales tax settings', () => {
    st.settings = GB;
    render(<RegionSettings />);
    expect(screen.getByTestId('region-settings')).toBeInTheDocument();
    expect(screen.queryByTestId('us-sales-tax-settings')).toBeNull();
    expect(screen.queryByTestId('sales-tax-disclaimer')).toBeNull();
  });

  it('US: state, local rate, combined rate and the disclaimer next to the setting', () => {
    st.settings = US;
    render(<RegionSettings />);
    const us = screen.getByTestId('us-sales-tax-settings');
    expect(within(us).getByTestId('combined-rate')).toHaveTextContent('8.25%');
    expect(within(us).getByTestId('sales-tax-disclaimer')).toHaveTextContent(US_SALES_TAX_DISCLAIMER);
  });

  it('no company: nothing to set', () => {
    st.orgId = null;
    const { container } = render(<RegionSettings />);
    expect(container).toBeEmptyDOMElement();
  });
});

const tools = () => render(<MemoryRouter initialEntries={['/business-tools']}><BusinessTools /></MemoryRouter>);

describe('Business Tools by region', () => {
  it('UK: HMRC, compliance and cost calculator cards are there, labelled UK', () => {
    st.settings = GB;
    tools();
    expect(screen.getAllByText('HMRC Integration Suite', { exact: true }).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Compliance Checker (UK)', { exact: true }).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Cost Calculator (UK)', { exact: true }).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Business Setup Checklist (UK)', { exact: true }).length).toBeGreaterThan(0);
  });

  it('US: no HMRC, compliance or cost calculator; the set-up checklist is the US one', () => {
    st.settings = US;
    tools();
    expect(screen.queryByText(/HMRC/)).toBeNull();
    expect(screen.queryByText('Compliance Checker (UK)')).toBeNull();
    expect(screen.queryByText('Cost Calculator (UK)')).toBeNull();
    expect(screen.getAllByText('Business Setup Checklist (US)', { exact: true }).length).toBeGreaterThan(0);
  });

  it('US: a direct link to the HMRC tool shows a note, not the tool', () => {
    st.settings = US;
    render(<MemoryRouter initialEntries={['/business-tools?tool=hmrc-integration']}><BusinessTools /></MemoryRouter>);
    expect(screen.getByTestId('uk-only-tool')).toBeInTheDocument();
    expect(screen.queryByText('HMRC stand-in')).toBeNull();
  });

  it('US: the set-up checklist covers sole proprietor and LLC with IRS links, labelled general guidance', () => {
    st.settings = US;
    render(<MemoryRouter initialEntries={['/business-tools?tool=setup-checklist']}><BusinessTools /></MemoryRouter>);
    const list = screen.getByTestId('us-setup-checklist');
    expect(within(list).getAllByTestId('us-checklist-step')).toHaveLength(6);
    expect(within(list).getByText(/EIN from the IRS/)).toBeInTheDocument();
    expect(within(list).getByText(/General guidance, not legal or tax advice/)).toBeInTheDocument();
    expect(within(list).queryByText(/S corporation|C corporation|S-corp|C-corp/i)).toBeNull();
    // Texas chosen: the permit step links to the Texas Comptroller.
    expect(within(list).getByRole('link', { name: /Texas sales tax/ })).toHaveAttribute('href', expect.stringContaining('comptroller.texas.gov'));
    for (const a of within(list).getAllByRole('link')) expect(new URL(a.getAttribute('href')!).hostname).toMatch(/(irs|sba|texas)\.gov$/);
  });

  it('Other: none of the UK tools and no set-up checklist', () => {
    st.settings = OTHER;
    tools();
    expect(screen.queryByText(/HMRC/)).toBeNull();
    expect(screen.queryByText(/Business Setup Checklist/)).toBeNull();
    expect(screen.queryByText('Compliance Checker (UK)')).toBeNull();
  });
});

describe('other UK-only pieces', () => {
  it('the delete-forever warning names the UK only for a UK company (the default)', () => {
    expect(deleteForeverWording('invoice', 'INV-1').description).toMatch(/UK businesses normally keep invoices/);
    expect(deleteForeverWording('invoice', 'INV-1', false).description).toBe('This permanently deletes the invoice. It can’t be undone. Businesses normally keep invoices for several years for their records.');
  });

  it('the welcome tour drops the UK payroll step outside the UK', () => {
    expect(tourSteps(true).some((s) => s.title.startsWith('UK payroll'))).toBe(true);
    expect(tourSteps(false).some((s) => /payroll|HMRC/i.test(s.title + s.body))).toBe(false);
  });

  it('the invoices table shows no VAT badges when ukVat is off', () => {
    const d = { id: '1', invoice_number: 'INV-1', status: 'sent', total_amount: 100, currency: 'USD', created_at: '2026-10-01T09:00:00Z', due_date: null, client_name: 'Acme', vat_status: null };
    const props = { kind: 'invoice' as const, docs: [d], numberOf: (x: typeof d) => x.invoice_number, onNew: vi.fn(), onView: vi.fn(), onEdit: vi.fn(), onDownload: vi.fn(), onStatus: vi.fn(), onArchive: vi.fn(), onRestore: vi.fn(), onDeleteForever: vi.fn() };
    const { unmount } = render(<DocumentsTable {...props} />);
    const ukText = screen.getByRole('table').textContent ?? '';
    unmount();
    render(<DocumentsTable {...props} ukVat={false} />);
    const usText = screen.getByRole('table').textContent ?? '';
    expect(usText).not.toMatch(/VAT|GBP/);
    // The UK table is unchanged by the new prop's default.
    expect(ukText.length).toBeGreaterThanOrEqual(usText.length);
  });
});
