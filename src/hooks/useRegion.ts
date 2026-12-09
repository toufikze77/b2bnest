// The one place screens ask "is this company UK, US or another country?" (docs/us-region/README.md).
// Reads organization_region_get for the active company, cached per company in the app's query client. Signed out, no
// company, still loading, any error, or the SQL not applied yet: the GB default, which is how the app behaves today.
import { createContext, createElement, useCallback, useContext, useEffect, type ReactNode } from 'react';
import { QueryClient, QueryClientContext, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useOptionalActiveOrganization } from '@/contexts/OrganizationContext';
import { setMoneyLocale } from '@/lib/money';
import {
  DEFAULT_REGION, REGION_DEFAULTS, isMissingRegionRpc, regionFromRpc, type CountryCode, type RegionSettings,
} from '@/lib/region';
import { combinedRate } from '@/lib/usSalesTax';

/** Only ever given a disabled query, so it never fetches (a screen rendered on its own, e.g. in a test). */
const idleClient = new QueryClient();

export const regionKey = (organizationId: string) => ['organization-region', organizationId] as const;

type RegionRpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>;
const rpc: RegionRpc = (fn, args) => (supabase.rpc as unknown as RegionRpc)(fn, args);

export interface RegionInput { country: CountryCode; usState: string | null; usLocalRate: number; salesTaxDefault: boolean }

export async function saveRegion(organizationId: string, input: RegionInput, call: RegionRpc = rpc): Promise<RegionSettings> {
  const { data, error } = await call('organization_region_set', {
    p_org: organizationId,
    p_country: input.country,
    p_us_state: input.country === 'US' ? input.usState : null,
    p_us_local_rate: input.country === 'US' ? input.usLocalRate : 0,
    p_sales_tax_default: input.salesTaxDefault,
  });
  if (error) throw error;
  return regionFromRpc(data);
}

export interface RegionState extends RegionSettings {
  organizationId: string | null;
  loading: boolean;
  /** false: the SQL is not applied yet (the country cannot be chosen; GB applies). */
  available: boolean;
  isUK: boolean;
  isUS: boolean;
  isOther: boolean;
  /** UK-only content (VAT, HMRC, GOV.UK guides): UK companies, and visitors with no company (general resources). */
  showUkContent: boolean;
  /** State + local rate for a US company (percent), else 0. */
  salesTaxRate: number;
  /** "VAT" for UK, "Sales tax" for US, "Tax" otherwise. */
  taxLabel: string;
  defaultCurrency: string;
  locale: string;
  save: (input: RegionInput) => Promise<RegionSettings>;
}

/** The state behind RegionProvider. Screens use useRegion(). */
function useRegionState(): RegionState {
  const org = useOptionalActiveOrganization();
  const organizationId = org?.organizationId ?? null;
  const client = useContext(QueryClientContext);
  const query = useQuery({
    queryKey: regionKey(organizationId ?? 'none'),
    enabled: !!client && !!organizationId,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async (): Promise<{ settings: RegionSettings; available: boolean }> => {
      const { data, error } = await rpc('organization_region_get', { p_org: organizationId });
      if (error) return { settings: DEFAULT_REGION, available: !isMissingRegionRpc(error) };
      return { settings: regionFromRpc(data), available: true };
    },
  }, client ?? idleClient);

  const settings = (organizationId && query.data?.settings) || DEFAULT_REGION;
  const save = useCallback(async (input: RegionInput) => {
    if (!organizationId) throw new Error('Choose a company first.');
    const next = await saveRegion(organizationId, input);
    client?.setQueryData(regionKey(organizationId), { settings: next, available: true });
    return next;
  }, [organizationId, client]);

  return regionState(settings, organizationId, {
    loading: !!organizationId && !!client && query.isLoading,
    available: query.data?.available ?? true,
    save,
  });
}

/** The derived flags for a company's region settings (also used by tests). */
export function regionState(settings: RegionSettings, organizationId: string | null, extra: Pick<RegionState, 'loading' | 'available' | 'save'>): RegionState {
  const country = settings.country;
  const isUS = country === 'US';
  return {
    ...settings,
    organizationId,
    ...extra,
    isUK: country === 'GB',
    isUS,
    isOther: country === 'OTHER',
    showUkContent: !organizationId || country === 'GB',
    salesTaxRate: isUS ? combinedRate(settings.usState, settings.usLocalRate) : 0,
    taxLabel: country === 'GB' ? 'VAT' : isUS ? 'Sales tax' : 'Tax',
    defaultCurrency: REGION_DEFAULTS[country].currency,
    locale: REGION_DEFAULTS[country].locale,
  };
}

/** No RegionProvider above (a screen rendered on its own, e.g. in a test): the GB default with no company. */
export const NO_PROVIDER_REGION: RegionState = regionState(DEFAULT_REGION, null, {
  loading: false,
  available: true,
  save: async () => { throw new Error('Choose a company first.'); },
});

const RegionContext = createContext<RegionState | null>(null);

/**
 * Mounted once inside OrganizationProvider: reads the active company's region and formats money en-US for a US
 * company, en-GB otherwise.
 */
export function RegionProvider({ children }: { children?: ReactNode }) {
  const state = useRegionState();
  useEffect(() => { setMoneyLocale(state.locale); }, [state.locale]);
  return createElement(RegionContext.Provider, { value: state }, children);
}

/** Is this company UK, US or another country? The GB default outside a RegionProvider. */
export function useRegion(): RegionState {
  return useContext(RegionContext) ?? NO_PROVIDER_REGION;
}
