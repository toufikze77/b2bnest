// docs/business-details: the company's business name and address, which fill new quotes and invoices. Shown in
// Settings, "Country & tax". Only an owner or admin can save; members see the values read-only; the demo account sees
// the usual read-only note.
import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Building } from 'lucide-react';
import { toast } from 'sonner';
import { useOptionalActiveOrganization } from '@/contexts/OrganizationContext';
import { useDemoMode } from '@/contexts/demoModeState';
import { DemoReadonlyNote } from '@/components/demo/DemoBanner';
import { useBusinessDetails } from '@/hooks/useBusinessDetails';
import {
  BUSINESS_ADDRESS_MAX, BUSINESS_NAME_MAX, businessDetailsErrorMessage, validateBusinessDetails,
} from '@/lib/businessDetails';
import { useRegion } from '@/hooks/useRegion';
import { parseVatNumber, VAT_NUMBER_HINT, VAT_NUMBER_LABEL } from '@/lib/vatNumber';

export const BUSINESS_DETAILS_HELP = 'These appear at the top of your quotes and invoices. You can change them on any single quote or invoice.';

export default function BusinessDetailsSettings() {
  const org = useOptionalActiveOrganization();
  const organizationId = org?.organizationId ?? null;
  const { isDemo } = useDemoMode();
  const bd = useBusinessDetails(organizationId);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [vatNumber, setVatNumber] = useState('');
  const [saving, setSaving] = useState(false);
  // docs/vat-number: UK companies only. Saved once its database update is applied (the answer then has vat_number).
  const region = useRegion();
  const showVat = region.isUK;
  const vatAvailable = !!bd.details?.vatNumberAvailable;

  // Follow the saved answer when it loads or the company changes.
  useEffect(() => {
    setName(bd.details?.businessName ?? '');
    setAddress(bd.details?.businessAddress ?? '');
    setVatNumber(bd.details?.vatNumber ?? '');
  }, [organizationId, bd.details?.businessName, bd.details?.businessAddress, bd.details?.vatNumber]);

  // The quote and invoice form links to /settings?tab=region#business-details: bring the card into view.
  useEffect(() => {
    if (organizationId && typeof window !== 'undefined' && window.location.hash === '#business-details') {
      document.getElementById('business-details')?.scrollIntoView?.({ block: 'start' });
    }
  }, [organizationId]);

  if (!organizationId) return null;

  const canSave = !isDemo && bd.available && !!bd.details?.canManage;
  const vat = parseVatNumber(vatNumber);
  const problem = validateBusinessDetails(name, address) ?? (showVat && vatAvailable ? vat.error : null);
  const readOnly = !canSave || saving;

  const onSave = async () => {
    if (problem || !canSave) return;
    setSaving(true);
    try {
      if (showVat && vatAvailable) await bd.save(name, address, vat.value);
      else await bd.save(name, address);
      toast.success('Business details saved.');
    } catch (e) {
      toast.error(businessDetailsErrorMessage(e as { message?: string; code?: string }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card id="business-details" data-testid="business-details-settings">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Building className="h-4 w-4" />Business details</CardTitle>
        <CardDescription>{BUSINESS_DETAILS_HELP}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isDemo && <DemoReadonlyNote what="Saving business details" />}
        {!isDemo && !bd.available && (
          <p className="text-sm text-muted-foreground" data-testid="business-details-unavailable">
            Saving business details needs a database update that has not been applied yet. Until then new quotes and invoices start with your company name.
          </p>
        )}
        {!isDemo && bd.available && !bd.loading && !bd.details?.canManage && (
          <p className="text-sm text-muted-foreground" data-testid="business-details-readonly">Only an owner or admin of this company can change its business details.</p>
        )}
        <div>
          <Label htmlFor="business-name">Business name</Label>
          <Input id="business-name" value={name} onChange={(e) => setName(e.target.value)} readOnly={readOnly} disabled={readOnly}
            maxLength={BUSINESS_NAME_MAX} placeholder={org?.organization?.name ?? ''} />
        </div>
        <div>
          <Label htmlFor="business-address">Business address</Label>
          <Textarea id="business-address" value={address} onChange={(e) => setAddress(e.target.value)} readOnly={readOnly} disabled={readOnly}
            maxLength={BUSINESS_ADDRESS_MAX} rows={4} />
        </div>
        {showVat && (
          <div>
            <Label htmlFor="business-vat-number">{VAT_NUMBER_LABEL}</Label>
            <Input id="business-vat-number" value={vatNumber} onChange={(e) => setVatNumber(e.target.value)}
              readOnly={readOnly || !vatAvailable} disabled={readOnly || !vatAvailable} maxLength={20} autoComplete="off"
              placeholder="GB123456789" aria-describedby="business-vat-number-hint" aria-invalid={vatAvailable && !!vat.error ? true : undefined} />
            <p id="business-vat-number-hint" className="mt-1 text-xs text-muted-foreground">
              {vatAvailable
                ? `If your company is VAT registered, it prints on your invoices, and on quotes that show VAT. ${VAT_NUMBER_HINT}`
                : 'Saving a VAT registration number needs a database update that has not been applied yet.'}
            </p>
          </div>
        )}
        {problem && <p className="text-sm text-destructive">{problem}</p>}
        {canSave && <Button onClick={onSave} disabled={saving || !!problem}>{saving ? 'Saving…' : 'Save business details'}</Button>}
      </CardContent>
    </Card>
  );
}
