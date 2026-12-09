import { useOptionalUserSettings, useUserSettings } from '@/hooks/useUserSettings';
import { useRegion } from '@/hooks/useRegion';
import { companyCurrency } from '@/lib/region';

/**
 * The currency code (e.g. "GBP") for reports, expenses, dashboard widgets and CSVs, or '' while loading / when not
 * set — callers then show plain numbers. docs/region-followup: a UK company (or none) keeps the account currency from
 * Settings exactly as before; a US company is USD; another country uses its chosen currency (see companyCurrency).
 */
export const useAccountCurrency = () => {
  const { settings } = useUserSettings();
  const region = useRegion();
  return companyCurrency(region, settings?.currency_code || '');
};

/** The same currency, for screens that may render without a UserSettingsProvider (then the account currency is ''). */
export const useCompanyCurrencyOptional = () => {
  const ctx = useOptionalUserSettings();
  const region = useRegion();
  return companyCurrency(region, ctx?.settings?.currency_code || '');
};
