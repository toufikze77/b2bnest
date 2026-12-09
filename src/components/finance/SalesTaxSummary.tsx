// docs/us-region: for a US company, the sales tax on its invoices by month. An estimate from the saved invoices
// (their tax_amount, in each invoice's own currency): no return is prepared, nothing is filed or sent anywhere.
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatTotals } from '@/lib/money';
import { salesTaxByMonth, US_SALES_TAX_DISCLAIMER } from '@/lib/usSalesTax';

type Doc = { created_at?: string | null; tax_amount?: number | null; currency?: string | null; status?: string | null };

const monthLabel = (ym: string) => new Date(`${ym}-01T12:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

export function SalesTaxSummary({ invoices }: { invoices: Doc[] }) {
  // Drafts were never issued, so they collected nothing.
  const months = salesTaxByMonth(invoices.filter((i) => i.status !== 'draft').map((i) => ({ date: i.created_at, tax: i.tax_amount, currency: i.currency })));
  return (
    <Card data-testid="sales-tax-summary">
      <CardHeader>
        <CardTitle className="text-base">Sales tax collected (estimate)</CardTitle>
        <CardDescription>Sales tax on your issued invoices, by the month they were created. B2BNEST does not prepare or file a return.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {months.length === 0 ? (
          <p className="text-sm text-muted-foreground">No sales tax on issued invoices yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted-foreground"><th className="py-1 font-medium">Month</th><th className="py-1 text-right font-medium">Sales tax</th></tr></thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.month} className="border-t"><td className="py-1">{monthLabel(m.month)}</td><td className="py-1 text-right tabular-nums">{formatTotals(m.totals)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="text-small text-muted-foreground">{US_SALES_TAX_DISCLAIMER}</p>
      </CardContent>
    </Card>
  );
}
