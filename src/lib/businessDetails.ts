// docs/business-details: a company's saved business name and address, which fill the "Your Information" block of NEW
// quotes and invoices. Each document keeps its own copy (company_name / company_address), so a change here never
// alters a document already saved, and the person can change the two fields on any single document.

import { validVatNumber, VAT_NUMBER_FORMAT_ERROR } from './vatNumber';

export const BUSINESS_NAME_MAX = 120;
export const BUSINESS_ADDRESS_MAX = 500;
export const BUSINESS_DETAILS_SETTINGS_PATH = '/settings?tab=region#business-details';

export interface BusinessDetails {
  businessName: string | null;
  businessAddress: string | null;
  /** docs/vat-number: the saved UK VAT registration number (GB + 9 or 12 digits), or null. */
  vatNumber: string | null;
  /** docs/vat-number: the database answers with a VAT number (its SQL is applied), so it can be saved and copied. */
  vatNumberAvailable: boolean;
  /** A row is saved for this company. */
  isSet: boolean;
  /** The signed-in person may change them (owner or admin, not the demo account). */
  canManage: boolean;
  updatedAt: string | null;
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);

/** The answer of organization_business_details_get / _set; anything unexpected = nothing saved. */
export function businessDetailsFromRpc(data: unknown): BusinessDetails | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const d = data as Record<string, unknown>;
  return {
    businessName: text(d.business_name),
    businessAddress: text(d.business_address),
    vatNumber: validVatNumber(d.vat_number),
    vatNumberAvailable: 'vat_number' in d,
    isSet: d.is_set === true,
    canManage: d.can_manage === true,
    updatedAt: typeof d.updated_at === 'string' ? d.updated_at : null,
  };
}

/** Before docs/business-details/proposal.sql is applied the two functions do not exist. */
export const isMissingBusinessDetailsRpc = (err: { message?: string; code?: string } | null | undefined) =>
  !!err && (err.code === 'PGRST202' || err.code === '42883'
    || (/organization_business_details_(get|set)/.test(err.message ?? '') && /(not find|does not exist)/i.test(err.message ?? '')));

export function businessDetailsErrorMessage(err: { message?: string; code?: string } | null | undefined): string {
  const m = err?.message ?? '';
  if (/demo account/i.test(m)) return 'This is a demo account. It is view only.';
  if (/BUSINESS_DETAILS_NOT_ALLOWED/.test(m)) return 'Only an owner or admin of this company can change its business details.';
  if (/BUSINESS_DETAILS_BAD_VAT_NUMBER/.test(m)) return VAT_NUMBER_FORMAT_ERROR;
  if (/BUSINESS_DETAILS_BAD_REQUEST/.test(m)) return `The business name can be at most ${BUSINESS_NAME_MAX} characters on one line, and the address at most ${BUSINESS_ADDRESS_MAX} characters.`;
  if (isMissingBusinessDetailsRpc(err)) return 'Saving business details needs a database update that has not been applied yet.';
  return 'The business details could not be saved. Please try again.';
}

/** Checks the two values the way the database does (after trimming). null = fine. */
export function validateBusinessDetails(name: string, address: string): string | null {
  const n = name.trim(), a = address.replace(/\r/g, '').trim();
  if (/[\n\t]/.test(n)) return 'The business name must be on one line.';
  if (n.length > BUSINESS_NAME_MAX) return `The business name can be at most ${BUSINESS_NAME_MAX} characters.`;
  if (a.length > BUSINESS_ADDRESS_MAX) return `The business address can be at most ${BUSINESS_ADDRESS_MAX} characters.`;
  return null;
}

/**
 * What a new quote or invoice starts with: the saved name and address; with nothing saved, the company's name and an
 * empty address. Nothing is ever invented.
 */
export function businessFill(details: BusinessDetails | null, companyName: string | null | undefined): { name: string; address: string; vatNumber: string } {
  return {
    name: details?.businessName?.trim() || String(companyName ?? '').trim(),
    address: details?.businessAddress ?? '',
    vatNumber: details?.vatNumber ?? '',
  };
}
