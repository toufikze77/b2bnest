// docs/vat-number: the format rule, the print rule, and the PDF seller block (read back from the real jsPDF page).
import { describe, expect, it } from 'vitest';
import { jsPDF } from 'jspdf';
import { documentVatNumberLine, isMissingVatNumberColumn, missingVatNumberWarning, parseVatNumber, VAT_NUMBER_FORMAT_ERROR } from './vatNumber';
import { drawDocumentPdf, getTemplate, type RenderableDocument } from './documentTemplates';
import { businessDetailsErrorMessage, businessDetailsFromRpc, businessFill } from './businessDetails';

const allText = (pdf: jsPDF) => {
  const pages = (pdf.internal as unknown as { pages: (string[] | null)[] }).pages;
  return pages.slice(1).flatMap((lines) => (lines ?? []).join('\n').match(/\((?:\\.|[^\\)])*\) Tj/g)?.map((t) => t.slice(1, -4)) ?? []);
};

describe('parseVatNumber', () => {
  it.each([
    ['GB123456789', 'GB123456789'], [' gb 123 4567 89 ', 'GB123456789'], ['123456789', 'GB123456789'],
    ['GB123456789001', 'GB123456789001'], ['123456789001', 'GB123456789001'],
  ])('%j is saved as %s', (input, want) => expect(parseVatNumber(input)).toEqual({ value: want, error: null }));
  it.each(['GB12345', 'XI123456789', 'GB1234567890', 'GBGD001', 'DE123456789', 'GB12345678A'])('%s is refused', (input) =>
    expect(parseVatNumber(input)).toEqual({ value: null, error: VAT_NUMBER_FORMAT_ERROR }));
  it('blank means no number', () => {
    expect(parseVatNumber('   ')).toEqual({ value: null, error: null });
    expect(parseVatNumber(null)).toEqual({ value: null, error: null });
  });
  it('never claims the number was checked with HMRC', () => {
    expect(VAT_NUMBER_FORMAT_ERROR).not.toMatch(/HMRC|verified|valid number/i);
  });
});

describe('when the line prints', () => {
  it('an invoice with a number: always (even with no VAT, the number says it is registered)', () => {
    expect(documentVatNumberLine({ type: 'invoice', company_vat_number: 'GB123456789', tax_amount: 0 })).toBe('VAT registration number: GB123456789');
  });
  it('no number: never', () => {
    expect(documentVatNumberLine({ type: 'invoice', company_vat_number: null, tax_amount: 20 })).toBeNull();
    expect(documentVatNumberLine({ type: 'invoice', company_vat_number: 'rubbish', tax_amount: 20 })).toBeNull();
  });
  it('a quote: only when it shows VAT', () => {
    expect(documentVatNumberLine({ type: 'quote', company_vat_number: 'GB123456789', tax_amount: 0 })).toBeNull();
    expect(documentVatNumberLine({ type: 'quote', company_vat_number: 'GB123456789', tax_amount: 20 })).toBe('VAT registration number: GB123456789');
  });
  it('a US sales tax document: never', () => {
    expect(documentVatNumberLine({ type: 'invoice', company_vat_number: 'GB123456789', tax_amount: 8, tax_label: 'Sales tax (estimate)' })).toBeNull();
  });
  it('the editor warning wording', () => {
    expect(missingVatNumberWarning('invoice')).toBe('Add your VAT number in Settings, Country & tax, so it prints on this invoice.');
  });
  it('recognises the missing column error (before the SQL)', () => {
    expect(isMissingVatNumberColumn({ code: 'PGRST204', message: "Could not find the 'company_vat_number' column of 'invoices' in the schema cache" })).toBe(true);
    expect(isMissingVatNumberColumn({ code: 'PGRST204', message: "Could not find the 'organization_id' column" })).toBe(false);
  });
});

describe('PDF seller block', () => {
  const doc: RenderableDocument = {
    type: 'invoice', number: 'INV-1', company_name: 'Acme Trading Ltd', company_address: '1 High Street\nLondon SW1A 1AA', client_name: 'Priya',
    items: [{ description: 'Work', quantity: 1, rate: 100, amount: 100 }], subtotal: 100, tax_rate: 20, tax_amount: 20, total_amount: 120,
  };
  it.each(['classic', 'modern', 'minimal', 'bold', 'corporate'])('%s: the number prints under the address', (id) => {
    getTemplate(id);
    const text = allText(drawDocumentPdf({ ...doc, company_vat_number: 'GB123456789' }, id, 'GBP'));
    const i = text.indexOf('VAT registration number: GB123456789');
    expect(i).toBeGreaterThan(text.indexOf('London SW1A 1AA'));
  });
  it('no number: no line', () => {
    expect(allText(drawDocumentPdf(doc, 'classic', 'GBP')).join(' ')).not.toContain('VAT registration number');
  });
  it('a quote with no VAT: no line, even with a number', () => {
    const q = { ...doc, type: 'quote' as const, tax_amount: 0, total_amount: 100, company_vat_number: 'GB123456789' };
    expect(allText(drawDocumentPdf(q, 'classic', 'GBP')).join(' ')).not.toContain('VAT registration number');
  });
});

describe('business details answer', () => {
  it('reads the number and whether the database has it', () => {
    const on = businessDetailsFromRpc({ business_name: 'A', business_address: null, vat_number: 'GB123456789', is_set: true, can_manage: true })!;
    expect(on).toMatchObject({ vatNumber: 'GB123456789', vatNumberAvailable: true });
    expect(businessFill(on, 'A').vatNumber).toBe('GB123456789');
    const before = businessDetailsFromRpc({ business_name: 'A', business_address: null, is_set: true, can_manage: true })!;
    expect(before).toMatchObject({ vatNumber: null, vatNumberAvailable: false });
  });
  it('explains a refused number', () => {
    expect(businessDetailsErrorMessage({ message: 'BUSINESS_DETAILS_BAD_VAT_NUMBER' })).toBe(VAT_NUMBER_FORMAT_ERROR);
  });
});
