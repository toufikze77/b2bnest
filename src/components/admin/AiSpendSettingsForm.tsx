import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { adminRpc } from '@/lib/adminApi';
import { type AiSpendSettings } from '@/lib/aiSpend';

/**
 * AI spend alert settings (docs/leads-ai-spend). Validated and audited in the database (admin_set_ai_spend_settings).
 * The alert address is only ever shown masked; leave the field empty to keep it.
 */
export default function AiSpendSettingsForm({ onSaved }: { onSaved?: () => void }) {
  const { toast } = useToast();
  const [s, setS] = useState<AiSpendSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [threshold, setThreshold] = useState('');
  const [warn, setWarn] = useState('');
  const [rate, setRate] = useState('');
  const [email, setEmail] = useState('');
  const [removeEmail, setRemoveEmail] = useState(false);
  const [pause, setPause] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = (v: AiSpendSettings) => {
    setS(v); setThreshold(String(Number(v.threshold_gbp))); setWarn(String(v.warn_percent)); setRate(String(Number(v.gbp_per_usd)));
    setPause(v.auto_pause_public_help); setEmail(''); setRemoveEmail(false);
  };
  useEffect(() => {
    adminRpc<AiSpendSettings>('admin_ai_spend_settings').then(load).catch(() => setError('AI spend settings are not available yet (the database changes are not applied).'));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const v = await adminRpc<AiSpendSettings>('admin_set_ai_spend_settings', {
        p_threshold_gbp: Number(threshold), p_warn_percent: Number(warn), p_gbp_per_usd: Number(rate),
        p_alert_email: removeEmail ? '' : email.trim() || null, p_auto_pause_public_help: pause,
      });
      load(v);
      toast({ title: 'AI spend settings saved' });
      onSaved?.();
    } catch (err) {
      toast({ title: 'Not saved', description: err instanceof Error ? err.message : String((err as { message?: string })?.message ?? ''), variant: 'destructive' });
    } finally { setSaving(false); }
  };

  return (
    <Card data-testid="ai-spend-settings">
      <CardHeader><CardTitle className="text-base">AI spend alert settings</CardTitle></CardHeader>
      <CardContent>
        {error ? <p className="text-sm text-muted-foreground">{error}</p> : !s ? null : (
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="spend-threshold">Monthly threshold (£)</Label>
              <Input id="spend-threshold" type="number" inputMode="decimal" min="0.01" max="100000" step="0.01" required value={threshold} onChange={(e) => setThreshold(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="spend-warn">Warning level (% of the threshold)</Label>
              <Input id="spend-warn" type="number" inputMode="numeric" min="1" max="99" step="1" required value={warn} onChange={(e) => setWarn(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="spend-rate">£ per $1 (for the estimate)</Label>
              <Input id="spend-rate" type="number" inputMode="decimal" min="0.0001" max="9.9999" step="0.0001" required value={rate} onChange={(e) => setRate(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="spend-email">Alert email</Label>
              <Input id="spend-email" type="email" autoComplete="off" placeholder={s.alert_email_masked ? `Current: ${s.alert_email_masked}` : 'Not set'}
                value={email} onChange={(e) => setEmail(e.target.value)} disabled={removeEmail} aria-describedby="spend-email-help" />
              <p id="spend-email-help" className="mt-1 text-xs text-muted-foreground">
                {s.alert_email_masked ? `Now: ${s.alert_email_masked}. Leave empty to keep it.` : 'No address yet: alerts are not emailed until you add one.'}
              </p>
              {s.alert_email_masked && (
                <label className="mt-1 flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={removeEmail} onChange={(e) => setRemoveEmail(e.target.checked)} /> Remove the address
                </label>
              )}
            </div>
            <div className="flex items-start gap-3 sm:col-span-2">
              <Switch id="spend-pause" checked={pause} onCheckedChange={setPause} aria-describedby="spend-pause-help" />
              <div>
                <Label htmlFor="spend-pause">Pause the homepage AI help automatically at 100%</Label>
                <p id="spend-pause-help" className="text-xs text-muted-foreground">
                  Off by default. When on and the month reaches the threshold, signed-out visitors get fixed answers only until the next month. Turning it off ends a pause.
                </p>
              </div>
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
