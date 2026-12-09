import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REGION, REGION_DEFAULTS, isMissingRegionRpc, regionErrorMessage, regionFromRpc, toolShownForRegion, UK_ONLY_TOOLS,
} from './region';

describe('regionFromRpc', () => {
  it('no answer, or anything unexpected, is the GB default (never US)', () => {
    for (const bad of [null, undefined, 'US', 42, {}, { country_code: 'us' }, { country_code: 'FR' }]) {
      expect(regionFromRpc(bad).country).toBe('GB');
    }
    expect(DEFAULT_REGION.country).toBe('GB');
    expect(DEFAULT_REGION.isSet).toBe(false);
  });

  it('reads a US answer with its state and local rate', () => {
    const r = regionFromRpc({ country_code: 'US', us_state: 'TX', us_local_rate: '2', sales_tax_default: false, is_set: true, can_manage: true });
    expect(r).toEqual({ country: 'US', usState: 'TX', usLocalRate: 2, salesTaxDefault: false, isSet: true, canManage: true });
  });

  it('drops US fields for GB and OTHER, and a bad state or rate', () => {
    expect(regionFromRpc({ country_code: 'GB', us_state: 'TX', us_local_rate: 2 })).toMatchObject({ usState: null, usLocalRate: 0 });
    expect(regionFromRpc({ country_code: 'OTHER', us_state: 'TX' })).toMatchObject({ country: 'OTHER', usState: null });
    expect(regionFromRpc({ country_code: 'US', us_state: 'XX', us_local_rate: 99 })).toMatchObject({ usState: null, usLocalRate: 0 });
  });

  it('currency and number format per country', () => {
    expect(REGION_DEFAULTS.GB).toEqual({ currency: 'GBP', locale: 'en-GB' });
    expect(REGION_DEFAULTS.US).toEqual({ currency: 'USD', locale: 'en-US' });
    expect(REGION_DEFAULTS.OTHER.locale).toBe('en-GB');
  });
});

describe('region errors', () => {
  it('recognises the functions not being there yet', () => {
    expect(isMissingRegionRpc({ code: 'PGRST202' })).toBe(true);
    expect(isMissingRegionRpc({ message: 'Could not find the function public.organization_region_get' })).toBe(true);
    expect(isMissingRegionRpc({ message: 'REGION_NOT_ALLOWED' })).toBe(false);
    expect(isMissingRegionRpc(null)).toBe(false);
  });

  it('plain words for each refusal', () => {
    expect(regionErrorMessage({ message: 'REGION_NOT_ALLOWED' })).toMatch(/owner or admin/);
    expect(regionErrorMessage({ message: 'REGION_BAD_REQUEST' })).toMatch(/Check the country/);
    expect(regionErrorMessage({ code: 'PGRST202' })).toMatch(/database update/);
    expect(regionErrorMessage({ message: 'boom' })).toBe('The country could not be saved. Please try again.');
  });
});

describe('UK-only tools', () => {
  const uk = { showUkContent: true, isUS: false };
  const us = { showUkContent: false, isUS: true };
  const other = { showUkContent: false, isUS: false };

  it('UK companies and signed-out visitors see every tool', () => {
    for (const id of [...UK_ONLY_TOOLS, 'setup-checklist', 'crm']) expect(toolShownForRegion(id, uk), id).toBe(true);
  });

  it('US: no HMRC, cost calculator or compliance checker; the set-up checklist stays (US version)', () => {
    expect(UK_ONLY_TOOLS).toEqual(['hmrc-integration', 'cost-calculator', 'compliance']);
    for (const id of UK_ONLY_TOOLS) expect(toolShownForRegion(id, us), id).toBe(false);
    expect(toolShownForRegion('setup-checklist', us)).toBe(true);
    expect(toolShownForRegion('crm', us)).toBe(true);
  });

  it('Other: no UK tools and no set-up checklist', () => {
    for (const id of [...UK_ONLY_TOOLS, 'setup-checklist']) expect(toolShownForRegion(id, other), id).toBe(false);
    expect(toolShownForRegion('business-resources', other)).toBe(true);
  });
});
