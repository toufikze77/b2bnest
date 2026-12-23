import { describe, expect, it } from 'vitest';
import {
  businessDetailsErrorMessage, businessDetailsFromRpc, businessFill, isMissingBusinessDetailsRpc, validateBusinessDetails,
} from './businessDetails';

describe('business details helpers', () => {
  it('reads the database answer and treats anything unexpected as nothing saved', () => {
    expect(businessDetailsFromRpc({ business_name: 'Acme Ltd', business_address: '1 High St\nLeeds', is_set: true, can_manage: true, updated_at: '2026-12-21T10:00:00Z' }))
      .toEqual({ businessName: 'Acme Ltd', businessAddress: '1 High St\nLeeds', isSet: true, canManage: true, updatedAt: '2026-12-21T10:00:00Z', vatNumber: null, vatNumberAvailable: false });
    expect(businessDetailsFromRpc(null)).toBeNull();
    expect(businessDetailsFromRpc([])).toBeNull();
    expect(businessDetailsFromRpc({ business_name: '  ', is_set: 'yes' })).toMatchObject({ businessName: null, isSet: false, canManage: false });
  });

  it('fills from saved details, else the company name and an empty address; never invents', () => {
    const saved = businessDetailsFromRpc({ business_name: 'Acme Trading Ltd', business_address: '1 High St', is_set: true });
    expect(businessFill(saved, 'Acme')).toEqual({ name: 'Acme Trading Ltd', address: '1 High St', vatNumber: '' });
    expect(businessFill(null, ' Acme ')).toEqual({ name: 'Acme', address: '', vatNumber: '' });
    expect(businessFill(businessDetailsFromRpc({ is_set: false }), 'Acme')).toEqual({ name: 'Acme', address: '', vatNumber: '' });
    expect(businessFill(null, undefined)).toEqual({ name: '', address: '', vatNumber: '' });
  });

  it('knows when the SQL is not applied yet', () => {
    expect(isMissingBusinessDetailsRpc({ code: 'PGRST202' })).toBe(true);
    expect(isMissingBusinessDetailsRpc({ code: '42883' })).toBe(true);
    expect(isMissingBusinessDetailsRpc({ message: 'Could not find the function public.organization_business_details_get' })).toBe(true);
    expect(isMissingBusinessDetailsRpc({ message: 'BUSINESS_DETAILS_NOT_ALLOWED' })).toBe(false);
    expect(isMissingBusinessDetailsRpc(null)).toBe(false);
  });

  it('checks values as the database does and explains refusals plainly', () => {
    expect(validateBusinessDetails('Acme', '1 High St\r\nLeeds')).toBeNull();
    expect(validateBusinessDetails('Acme\nLtd', '')).toMatch(/one line/);
    expect(validateBusinessDetails('x'.repeat(121), '')).toMatch(/120/);
    expect(validateBusinessDetails('Acme', 'x'.repeat(501))).toMatch(/500/);
    expect(businessDetailsErrorMessage({ message: 'BUSINESS_DETAILS_NOT_ALLOWED' })).toMatch(/owner or admin/);
    expect(businessDetailsErrorMessage({ message: 'This is a demo account. It is view only.' })).toMatch(/demo/);
    expect(businessDetailsErrorMessage({ code: 'PGRST202' })).toMatch(/not been applied/);
  });
});
