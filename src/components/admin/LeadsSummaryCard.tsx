import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export type { LeadsSummary } from '@/lib/leads';
import type { LeadsSummary } from '@/lib/leads';

/** The Leads card on /admin (docs/leads-ai-spend). */
export default function LeadsSummaryCard({ summary, error = null }: { summary: LeadsSummary | null; error?: string | null }) {
  const rows: [string, number][] = summary ? [
    ['Total', summary.total], ['Last 7 days', summary.last_7_days], ['With marketing consent', summary.marketing_consent],
    ['Unsubscribed', summary.unsubscribed], ['Became customers', summary.customers],
  ] : [];
  return (
    <Card data-testid="leads-card">
      <CardHeader className="pb-2"><CardTitle className="text-base">Leads</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        {error ? <p className="text-muted-foreground">{error}</p> : (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-right font-medium tabular-nums">{Number(v).toLocaleString('en-GB')}</dd>
              </div>
            ))}
          </dl>
        )}
        <Link to="/admin/leads" className="inline-block font-medium text-primary underline-offset-4 hover:underline">Open leads</Link>
      </CardContent>
    </Card>
  );
}
