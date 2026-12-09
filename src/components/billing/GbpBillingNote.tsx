import { useRegion } from '@/hooks/useRegion';
import { GBP_BILLING_NOTE, showGbpBillingNote } from '@/lib/regionFaqs';

/**
 * docs/region-followup: "Plans are billed in GBP (£)." next to B2BNEST's own prices, for companies set to the US or
 * Other, and for signed-out visitors whose browser is not British English. A UK company sees nothing new.
 */
export default function GbpBillingNote({ className = '' }: { className?: string }) {
  const region = useRegion();
  if (!showGbpBillingNote(region)) return null;
  return <p className={`text-sm text-muted-foreground ${className}`} data-testid="gbp-billing-note">{GBP_BILLING_NOTE}</p>;
}
