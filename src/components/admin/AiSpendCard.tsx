import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { alertStatusText, featureName, gbp, spendBanner, spendPercent, type AiSpendMonth } from '@/lib/aiSpend';

/** Red at or over the monthly AI spend threshold, amber from the warning level (docs/leads-ai-spend). */
export function AiSpendBanner({ spend }: { spend: AiSpendMonth | null }) {
  const b = spendBanner(spend);
  if (!b) return null;
  const red = b.tone === 'limit';
  return (
    <div role="alert" data-testid="ai-spend-banner" data-tone={b.tone}
      className={`mb-4 flex items-start gap-3 rounded-lg border p-4 text-sm ${red
        ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100'
        : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100'}`}>
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <p>
        <strong>{red ? 'AI spend over the threshold. ' : 'AI spend warning. '}</strong>{b.text}{' '}
        <Link to="/admin/ai" className="font-semibold underline">See AI spend</Link>
      </p>
    </div>
  );
}

interface Props { spend: AiSpendMonth | null; error?: string | null; showLink?: boolean }

/** "AI spend this month": spend in GBP (an estimate), % of the threshold, calls, per feature, last updated. */
export default function AiSpendCard({ spend, error = null, showLink = true }: Props) {
  if (error) {
    return (
      <Card data-testid="ai-spend-card">
        <CardHeader><CardTitle className="text-base">AI spend this month</CardTitle></CardHeader>
        <CardContent><p className="text-sm text-muted-foreground">{error}</p></CardContent>
      </Card>
    );
  }
  if (!spend) return null;
  const pct = spendPercent(spend);
  const tone = spend.level === 'limit' ? '[&>div]:bg-red-600' : spend.level === 'warning' ? '[&>div]:bg-amber-500' : '';
  const status = alertStatusText(spend);
  return (
    <Card data-testid="ai-spend-card">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">AI spend this month</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-2xl font-semibold tabular-nums">{gbp(spend.gbp)} <span className="text-sm font-normal text-muted-foreground">estimate</span></p>
          <p className="tabular-nums text-muted-foreground">{Math.round(Number(spend.percent))}% of {gbp(spend.threshold_gbp, false)}</p>
        </div>
        <Progress value={pct} className={`h-2 ${tone}`} aria-label={`${Math.round(Number(spend.percent))}% of the monthly threshold`} />
        <p className="text-muted-foreground">
          {Number(spend.calls).toLocaleString('en-GB')} AI calls · converted at £{Number(spend.gbp_per_usd).toFixed(2)} per $1
          {spend.unpriced_calls > 0 ? ` · ${spend.unpriced_calls} calls without a price` : ''}
        </p>
        {spend.by_feature.length > 0 && (
          <ul className="space-y-1" aria-label="Spend by feature">
            {spend.by_feature.map((f) => (
              <li key={f.feature} className="flex justify-between gap-2">
                <span>{featureName(f.feature)}</span>
                <span className="tabular-nums text-muted-foreground">{gbp(f.gbp)} · {Number(f.calls).toLocaleString('en-GB')} calls</span>
              </li>
            ))}
          </ul>
        )}
        {spend.public_help_paused && <p className="font-medium">The homepage AI help is paused for the rest of this month.</p>}
        {status && <p className="text-muted-foreground">{status}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>Last updated {new Date(spend.updated_at).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' })}</span>
          {showLink && <Link to="/admin/ai" className="font-medium text-primary underline-offset-4 hover:underline">AI spend details and settings</Link>}
        </div>
      </CardContent>
    </Card>
  );
}
