// docs/security-1: after Stripe, a template purchase is recorded by the server (stripe-webhook), never by the browser.
// This waits for that record: it reads the person's own payment row for this checkout a few times and offers the
// download once the server has marked it paid. If the record is slow it says so plainly; nothing is written here.
import { useEffect, useState } from 'react';
import { Loader2, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { templateService } from '@/services/templateService';
import { downloadTemplate } from '@/lib/templateGenerator';

export type PurchaseRecord = { status: string | null; templateId: string | null } | null;
export type ReadPurchase = (sessionId: string) => Promise<PurchaseRecord>;

/** The person's own payment row for this Stripe session (row security: only their own rows are visible). */
export const readOwnPurchase: ReadPurchase = async (sessionId) => {
  const { data, error } = await supabase.from('payments').select('status, metadata').eq('stripe_session_id', sessionId).maybeSingle();
  if (error || !data) return null;
  const meta = (data.metadata ?? {}) as Record<string, unknown>;
  return { status: data.status ?? null, templateId: typeof meta.template_id === 'string' ? meta.template_id : null };
};

export const PURCHASE_TRIES = 6;
export const PURCHASE_SLOW_MESSAGE =
  'Your payment went through, but we have not finished recording your purchase yet. This can take a minute. Refresh this page in a moment, or contact support with the transaction ID below.';

interface Props {
  sessionId: string;
  templateId: string;
  read?: ReadPurchase;
  /** Milliseconds between reads (tests use 0). */
  intervalMs?: number;
}

export default function TemplatePurchaseStatus({ sessionId, templateId, read = readOwnPurchase, intervalMs = 2000 }: Props) {
  const [state, setState] = useState<'waiting' | 'recorded' | 'slow'>('waiting');
  const template = templateService.getTemplateById(templateId);

  useEffect(() => {
    let stopped = false;
    const run = async () => {
      for (let i = 0; i < PURCHASE_TRIES && !stopped; i++) {
        const r = await read(sessionId).catch(() => null);
        if (stopped) return;
        if (r?.status === 'completed' && r.templateId === templateId) { setState('recorded'); return; }
        if (i < PURCHASE_TRIES - 1) await new Promise((res) => setTimeout(res, intervalMs));
      }
      if (!stopped) setState('slow');
    };
    void run();
    return () => { stopped = true; };
  }, [sessionId, templateId, read, intervalMs]);

  if (state === 'waiting') {
    return (
      <p className="text-sm text-muted-foreground flex items-center justify-center gap-2" data-testid="purchase-waiting">
        <Loader2 className="h-4 w-4 animate-spin" /> Recording your purchase…
      </p>
    );
  }
  if (state === 'slow') return <p className="text-sm text-muted-foreground" data-testid="purchase-slow">{PURCHASE_SLOW_MESSAGE}</p>;
  return (
    <div className="space-y-2" data-testid="purchase-recorded">
      <p className="text-sm text-primary font-medium">Your purchase is recorded{template ? `: ${template.title}` : ''}.</p>
      {template && (
        <Button onClick={() => downloadTemplate(template)} className="w-full">
          <Download className="h-4 w-4 mr-2" /> Download your template
        </Button>
      )}
    </div>
  );
}
