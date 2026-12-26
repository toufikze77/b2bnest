import { Bot, FileText, Receipt, TrendingDown, TrendingUp, User } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { PriorityBadge, StatusBadge } from '@/components/data/StatusBadge';
import type { PreviewKind } from '@/lib/homepage';
import { cn } from '@/lib/utils';

/**
 * Product previews built from the app's own components (Card, StatusBadge, PriorityBadge) with made-up sample data,
 * always labelled "Sample data". No names of real people or companies. Real screenshots can replace these later
 * (src/lib/productShots.ts).
 */
export const SampleLabel = ({ className }: { className?: string }) => (
  <span className={cn('inline-flex items-center rounded-full border border-border bg-background/90 px-2 py-0.5 text-[11px] font-medium text-muted-foreground', className)}>
    Sample data
  </span>
);

const Frame = ({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) => (
  <Card className={cn('overflow-hidden rounded-xl border-border bg-card shadow-lg', className)}>
    <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <SampleLabel />
    </div>
    <div className="p-4">{children}</div>
  </Card>
);

const PIPELINE = [
  { stage: 'Lead', deals: [{ name: 'Website refresh', value: '£2,400' }, { name: 'Office fit-out', value: '£8,900' }] },
  { stage: 'Proposal', deals: [{ name: 'Brand workshop', value: '£1,750' }] },
  { stage: 'Won', deals: [{ name: 'IT support', value: '£3,200' }] },
];

export const PipelinePreview = ({ className }: { className?: string }) => (
  <Frame title="Pipeline" className={className}>
    <div className="grid grid-cols-3 gap-2">
      {PIPELINE.map((col) => (
        <div key={col.stage} className="rounded-lg bg-muted/60 p-2">
          <p className="mb-2 text-xs font-semibold text-muted-foreground">{col.stage}</p>
          <ul className="space-y-2">
            {col.deals.map((d) => (
              <li key={d.name} className="rounded-md border border-border bg-card p-2 shadow-sm">
                <p className="truncate text-xs font-medium text-foreground">{d.name}</p>
                <p className="text-xs text-muted-foreground">{d.value}</p>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  </Frame>
);

export const InvoicePreview = ({ className }: { className?: string }) => (
  <Frame title="Invoice INV-0042" className={className}>
    <div className="flex items-start justify-between gap-3 text-xs">
      <div>
        <p className="font-semibold text-foreground">Your Company Ltd</p>
        <p className="text-muted-foreground">VAT number GB123 4567 89</p>
      </div>
      <StatusBadge value="Paid" tone="success" prefix="Status" />
    </div>
    <dl className="mt-3 space-y-1 border-t border-border pt-3 text-xs">
      <div className="flex justify-between"><dt className="text-muted-foreground">Design work, 3 days</dt><dd className="text-foreground">£1,800.00</dd></div>
      <div className="flex justify-between"><dt className="text-muted-foreground">VAT at 20%</dt><dd className="text-foreground">£360.00</dd></div>
      <div className="flex justify-between border-t border-border pt-1 font-semibold"><dt className="text-foreground">Total</dt><dd className="text-foreground">£2,160.00</dd></div>
    </dl>
  </Frame>
);

export const ProjectCardPreview = ({ className }: { className?: string }) => (
  <Frame title="Project: Website refresh" className={className}>
    <ul className="space-y-2 text-xs">
      {[
        { t: 'Agree the sitemap', p: 'high', s: 'done' },
        { t: 'Write homepage copy', p: 'medium', s: 'in_progress' },
        { t: 'Launch checklist', p: 'low', s: 'todo' },
      ].map((x) => (
        <li key={x.t} className="flex items-center justify-between gap-2">
          <span className="truncate text-foreground">{x.t}</span>
          <span className="flex shrink-0 gap-1"><PriorityBadge value={x.p} /><StatusBadge value={x.s} prefix="Status" /></span>
        </li>
      ))}
    </ul>
  </Frame>
);

const FinancePreview = () => (
  <Frame title="Cash flow, last 30 days">
    <div className="grid grid-cols-2 gap-3 text-xs">
      <div className="rounded-lg bg-muted/60 p-3">
        <p className="flex items-center gap-1 text-muted-foreground"><TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />Money in</p>
        <p className="mt-1 text-lg font-bold text-foreground">£12,480</p>
      </div>
      <div className="rounded-lg bg-muted/60 p-3">
        <p className="flex items-center gap-1 text-muted-foreground"><TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />Money out</p>
        <p className="mt-1 text-lg font-bold text-foreground">£7,215</p>
      </div>
    </div>
    <ul className="mt-3 space-y-1.5 text-xs">
      <li className="flex justify-between"><span className="flex items-center gap-1 text-muted-foreground"><Receipt className="h-3.5 w-3.5" aria-hidden="true" />Software subscriptions</span><span className="text-foreground">£240</span></li>
      <li className="flex justify-between"><span className="flex items-center gap-1 text-muted-foreground"><Receipt className="h-3.5 w-3.5" aria-hidden="true" />Travel</span><span className="text-foreground">£86</span></li>
    </ul>
  </Frame>
);

const DocumentsPreview = () => (
  <Frame title="Documents">
    <ul className="space-y-2 text-xs">
      {['Services agreement', 'Non-disclosure agreement', 'Late payment notice'].map((d) => (
        <li key={d} className="flex items-center justify-between gap-2 rounded-md border border-border p-2">
          <span className="flex items-center gap-2 text-foreground"><FileText className="h-4 w-4 text-primary" aria-hidden="true" />{d}</span>
          <StatusBadge value="Draft" tone="neutral" prefix="Status" />
        </li>
      ))}
    </ul>
  </Frame>
);

const AiPreview = () => (
  <Frame title="AI advisor">
    <div className="space-y-3 text-xs">
      <p className="ml-auto flex max-w-[85%] items-start gap-2 rounded-lg bg-primary px-3 py-2 text-primary-foreground">
        <User className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />How should I chase an invoice that is 30 days late?
      </p>
      <p className="flex max-w-[90%] items-start gap-2 rounded-lg bg-muted px-3 py-2 text-foreground">
        <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />Start with a polite reminder that quotes the invoice number and due date. Here is a draft you can edit and send yourself.
      </p>
    </div>
  </Frame>
);

export const FeaturePreview = ({ kind }: { kind: PreviewKind }) => {
  switch (kind) {
    case 'crm': return <PipelinePreview />;
    case 'projects': return <ProjectCardPreview />;
    case 'invoices': return <InvoicePreview />;
    case 'finance': return <FinancePreview />;
    case 'documents': return <DocumentsPreview />;
    case 'ai': return <AiPreview />;
  }
};
