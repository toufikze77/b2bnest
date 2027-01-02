import { useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';
import { RealShot } from './RealShot';
import type { HERO_TABS, ProductShot } from '@/lib/productShots';

type HeroTab = (typeof HERO_TABS)[number] & { shot: ProductShot };

/**
 * The hero's one large shot with a small tab per screen (CRM, Invoices, Projects). Only the chosen shot is in the page:
 * the first tab is the one in the prerendered HTML (eager, high priority); the others load when chosen. The tabs are
 * real buttons: arrow keys, Home and End move between them (selection follows focus), Tab goes on to the shot, and
 * Enter on the shot opens it full size.
 */
const HeroShots = ({ tabs, className }: { tabs: HeroTab[]; className?: string }) => {
  const [active, setActive] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const current = tabs[active] ?? tabs[0];

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const last = tabs.length - 1;
    const next = { ArrowRight: active === last ? 0 : active + 1, ArrowLeft: active === 0 ? last : active - 1, Home: 0, End: last }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setActive(next);
    buttons.current[next]?.focus();
  };

  return (
    <div className={className} role="group" aria-label="Product preview">
      <div role="tablist" aria-label="Product screens" className="mb-3 inline-flex gap-1 rounded-lg bg-muted p-1">
        {tabs.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => { buttons.current[i] = el; }}
            type="button"
            role="tab"
            id={`hero-tab-${t.id}`}
            aria-selected={i === active}
            aria-controls="hero-shot-panel"
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            onKeyDown={onKeyDown}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-muted',
              i === active ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="hero-shot-panel" aria-labelledby={`hero-tab-${current.id}`}>
        <RealShot key={current.id} shot={current.shot} crop priority={current.id === tabs[0].id} />
      </div>
    </div>
  );
};

export default HeroShots;
