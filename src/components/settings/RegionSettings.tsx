// docs/us-region: the company's country (UK, US or another country) and, for the US, the sales tax setting.
// Used in Settings ("Country & tax") and on the Onboarding page. Only an owner or admin can change it.
import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Globe2 } from 'lucide-react';
import { toast } from 'sonner';
import { useRegion } from '@/hooks/useRegion';
import { COUNTRY_CODES, COUNTRY_LABELS, regionErrorMessage, type CountryCode } from '@/lib/region';
import { combinedRate, parseLocalRate, US_SALES_TAX_DISCLAIMER, US_STATE_RATES, usState, lastReviewed } from '@/lib/usSalesTax';

export const SalesTaxDisclaimer = ({ className = '' }: { className?: string }) => (
  <p className={`text-small text-muted-foreground ${className}`} data-testid="sales-tax-disclaimer">{US_SALES_TAX_DISCLAIMER}</p>
);

const fmtRate = (n: number) => `${Number(n.toFixed(3))}%`;

export default function RegionSettings({ compact = false }: { compact?: boolean }) {
  const region = useRegion();
  const [country, setCountry] = useState<CountryCode>(region.country);
  const [state, setState] = useState<string>(region.usState ?? '');
  const [local, setLocal] = useState<string>(region.usLocalRate ? String(region.usLocalRate) : '');
  const [applyDefault, setApplyDefault] = useState(region.salesTaxDefault);
  const [saving, setSaving] = useState(false);

  // Follow the saved answer when it loads or the company changes.
  useEffect(() => {
    setCountry(region.country);
    setState(region.usState ?? '');
    setLocal(region.usLocalRate ? String(region.usLocalRate) : '');
    setApplyDefault(region.salesTaxDefault);
  }, [region.organizationId, region.country, region.usState, region.usLocalRate, region.salesTaxDefault]);

  if (!region.organizationId) return null;

  const localRate = parseLocalRate(local);
  const chosenState = usState(state);
  const disabled = !region.canManage || !region.available || saving;
  const invalid = country === 'US' && (!chosenState || localRate === null);

  const onSave = async () => {
    if (invalid) return;
    setSaving(true);
    try {
      await region.save({ country, usState: country === 'US' ? state : null, usLocalRate: country === 'US' ? localRate ?? 0 : 0, salesTaxDefault: applyDefault });
      toast.success('Country saved.');
    } catch (e) {
      toast.error(regionErrorMessage(e as { message?: string; code?: string }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card data-testid="region-settings">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Globe2 className="h-4 w-4" />Country &amp; tax</CardTitle>
        <CardDescription>
          {compact ? 'Where is this company based? It decides which tax tools you see.'
            : 'Where this company is based. UK companies see VAT and HMRC tools; US companies see a sales tax estimate; other countries enter a tax rate by hand.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!region.available && <p className="text-sm text-muted-foreground" data-testid="region-unavailable">Choosing a country needs a database update that has not been applied yet. Until then every company is treated as UK.</p>}
        {region.available && !region.canManage && !region.loading && <p className="text-sm text-muted-foreground">Only an owner or admin of this company can change its country.</p>}
        <div>
          <Label htmlFor="region-country">Country</Label>
          <Select value={country} onValueChange={(v) => setCountry(v as CountryCode)} disabled={disabled}>
            <SelectTrigger id="region-country" aria-label="Country"><SelectValue /></SelectTrigger>
            <SelectContent>{COUNTRY_CODES.map((c) => <SelectItem key={c} value={c}>{COUNTRY_LABELS[c]}</SelectItem>)}</SelectContent>
          </Select>
          {!region.isSet && region.available && <p className="mt-1 text-small text-muted-foreground">Not chosen yet: the company is treated as UK until you save.</p>}
        </div>

        {country === 'US' && (
          <div className="space-y-4 rounded-md border p-4" data-testid="us-sales-tax-settings">
            <div>
              <Label htmlFor="region-state">State</Label>
              <Select value={state || undefined} onValueChange={setState} disabled={disabled}>
                <SelectTrigger id="region-state" aria-label="State"><SelectValue placeholder="Choose a state" /></SelectTrigger>
                <SelectContent>{US_STATE_RATES.map((s) => <SelectItem key={s.code} value={s.code}>{s.name} ({fmtRate(s.rate)})</SelectItem>)}</SelectContent>
              </Select>
              {chosenState?.note && <p className="mt-1 text-small text-muted-foreground">{chosenState.note}</p>}
            </div>
            <div>
              <Label htmlFor="region-local-rate">Local rate (%), optional</Label>
              <Input id="region-local-rate" inputMode="decimal" value={local} onChange={(e) => setLocal(e.target.value)} disabled={disabled}
                placeholder="0" aria-describedby="region-local-help" aria-invalid={localRate === null} />
              <p id="region-local-help" className="mt-1 text-small text-muted-foreground">
                Your county, city or district rate. B2BNEST does not look it up for you.
                {localRate === null && <span className="text-destructive"> Enter a number from 0 to 15.</span>}
              </p>
            </div>
            <p className="text-sm" data-testid="combined-rate">
              Estimated rate: <strong>{chosenState ? fmtRate(combinedRate(state, localRate ?? 0)) : '—'}</strong>
              {chosenState && <span className="text-muted-foreground"> (state {fmtRate(chosenState.rate)} + local {fmtRate(localRate ?? 0)})</span>}
            </p>
            <div className="flex items-center gap-2">
              <Checkbox id="region-apply-default" checked={applyDefault} onCheckedChange={(v) => setApplyDefault(v === true)} disabled={disabled} />
              <Label htmlFor="region-apply-default" className="font-normal">Apply this rate to new invoices and quotes (you can change it on each one)</Label>
            </div>
            <SalesTaxDisclaimer />
            <p className="text-small text-muted-foreground">State rates last reviewed {lastReviewed}. B2BNEST shows an estimate only: it does not file, register or give tax advice.</p>
          </div>
        )}
        {country === 'OTHER' && <p className="text-sm text-muted-foreground">You enter the tax rate on each invoice and quote. No UK or US tax content is shown.</p>}

        <Button onClick={onSave} disabled={disabled || invalid}>{saving ? 'Saving…' : 'Save country'}</Button>
      </CardContent>
    </Card>
  );
}
