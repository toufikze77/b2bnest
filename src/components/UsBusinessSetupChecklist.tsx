import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { US_SETUP_NOTE, US_SETUP_STEPS } from '@/lib/usSetupChecklist';
import { usState } from '@/lib/usSalesTax';

/**
 * US set-up checklist for a sole proprietor or an LLC (docs/us-region/README.md). Ticks are kept on this page only.
 * The sales tax permit step links to the chosen state's official revenue page from the rates table.
 */
export default function UsBusinessSetupChecklist({ stateCode }: { stateCode?: string | null }) {
  const [done, setDone] = useState<string[]>([]);
  const state = stateCode ? usState(stateCode) : undefined;
  const toggle = (id: string) => setDone((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 sm:px-6" data-testid="us-setup-checklist">
      <header>
        <h2 className="text-2xl font-bold">Business set-up checklist (US)</h2>
        <p className="text-sm text-muted-foreground">The usual steps for a sole proprietor or an LLC in the US. Not every step applies to every business.</p>
      </header>
      <p className="font-semibold" aria-live="polite">{done.length} of {US_SETUP_STEPS.length} steps done</p>
      <ul className="grid gap-3 md:grid-cols-2">
        {US_SETUP_STEPS.map((s) => {
          const links = s.id === 'us-sales-tax-permit' && state
            ? [{ label: `${state.name} sales tax (official)`, url: state.source }]
            : s.links;
          return (
            <li key={s.id} className="rounded-card border border-border bg-card p-4" data-testid="us-checklist-step">
              <label className="flex items-start gap-3">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-primary" checked={done.includes(s.id)} onChange={() => toggle(s.id)} />
                <span>
                  <span className={`font-semibold ${done.includes(s.id) ? 'line-through' : ''}`}>{s.title}</span>
                  <span className="block text-sm text-muted-foreground">{s.description}</span>
                </span>
              </label>
              <div className="mt-2 flex flex-wrap items-center gap-2 pl-7">
                <Badge variant="outline">{s.appliesTo === 'Both' ? 'Sole proprietor and LLC' : s.appliesTo}</Badge>
                {links.map((l) => (
                  <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-primary underline">
                    {l.label}<ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </a>
                ))}
                {s.id === 'us-sales-tax-permit' && !state && <span className="text-sm text-muted-foreground">Choose your state in Settings, Country &amp; tax, to see its official page.</span>}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">{US_SETUP_NOTE}</p>
    </div>
  );
}
