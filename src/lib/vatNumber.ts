// docs/vat-number: the seller's UK VAT registration number on quotes and invoices.
// One format everywhere (and the same as the database check): GB followed by 9 digits, or 12 for a branch trader.
// Typed values are trimmed, spaces are removed and letters are upper case; 9 or 12 digits on their own get "GB" in
// front. This only checks the format: nothing here asks HMRC whether the number is real.

export const VAT_NUMBER_RE = /^GB(\d{9}|\d{12})$/;
export const VAT_NUMBER_FORMAT_ERROR = 'Enter a UK VAT registration number: GB followed by 9 digits (or 12 for a branch), for example GB123456789.';
export const VAT_NUMBER_HINT = 'GB followed by 9 digits, for example GB123456789. We only check the format, not the number itself.';
export const VAT_NUMBER_LABEL = 'VAT registration number';

/** The number as it is saved, or null for "no number". Throws nothing: an unusable value gives an error. */
export function parseVatNumber(input: string | null | undefined): { value: string | null; error: string | null } {
  const compact = String(input ?? '').replace(/\s+/g, '').toUpperCase();
  if (!compact) return { value: null, error: null };
  const value = /^(\d{9}|\d{12})$/.test(compact) ? `GB${compact}` : compact;
  return VAT_NUMBER_RE.test(value) ? { value, error: null } : { value: null, error: VAT_NUMBER_FORMAT_ERROR };
}

/** A saved, well-formed number, or null. */
export const validVatNumber = (v: unknown): string | null => (typeof v === 'string' && VAT_NUMBER_RE.test(v) ? v : null);

/** The line printed in the seller block. */
export const vatNumberLine = (n: string) => `${VAT_NUMBER_LABEL}: ${n}`;

export interface VatNumberDocument {
  type: 'quote' | 'invoice';
  company_vat_number?: string | null;
  tax_amount?: number | string | null;
  /** Set for a US (sales tax) document: never a VAT document. */
  tax_label?: string | null;
}

/**
 * The line to print, or null. An invoice that carries a number prints it (the number says the seller is VAT
 * registered, so it prints even on a zero-rated invoice). A quote prints it only when it shows VAT.
 */
export function documentVatNumberLine(doc: VatNumberDocument): string | null {
  const n = validVatNumber(doc.company_vat_number);
  if (!n || doc.tax_label) return null;
  if (doc.type === 'quote' && !(Number(doc.tax_amount) > 0)) return null;
  return vatNumberLine(n);
}

/** The warning in the quote and invoice form: VAT is charged but there is no number to print. */
export const missingVatNumberWarning = (type: 'quote' | 'invoice') =>
  `Add your VAT number in Settings, Country & tax, so it prints on this ${type}.`;

/** Before docs/vat-number/proposal.sql the column is not there: the save is retried without it. */
export const isMissingVatNumberColumn = (err: { message?: string; code?: string } | null | undefined) =>
  !!err && /company_vat_number/.test(err.message ?? '') && (err.code === 'PGRST204' || err.code === '42703' || /(could not find|does not exist|schema cache)/i.test(err.message ?? ''));
