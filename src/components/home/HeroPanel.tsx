import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Sparkles } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { StatusBadge } from '@/components/data/StatusBadge';
import { SampleLabel } from '@/components/home/Previews';
import { cn } from '@/lib/utils';
import { HERO_TABS } from '@/lib/heroPanel';

const TYPE_MS = 28;

/**
 * The homepage hero's product panel: one card with CRM, Invoices and Projects tabs, and a Nest AI card beside it.
 *
 * In the browser, when motion is allowed, it plays by itself: every 5.5 s the next tab opens (a thin line fills under
 * the current tab) and Nest AI types its line. It pauses while hovered or while anything in it has keyboard focus.
 * Choosing a tab stops it for good. On the server, and for visitors who ask for reduced motion, it is still: the CRM
 * tab and the whole Nest AI line, so the prerendered HTML is complete and stable.
 */
const HeroPanel = ({ className }: { className?: string }) => {
  const [active, setActive] = useState(0);
  const [motion, setMotion] = useState(false);
  const [chosen, setChosen] = useState(false);
  const [held, setHeld] = useState(false);
  const [chars, setChars] = useState(Number.POSITIVE_INFINITY);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const tab = HERO_TABS[active];

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setMotion(!reduce.matches);
    sync();
    reduce.addEventListener?.('change', sync);
    return () => reduce.removeEventListener?.('change', sync);
  }, []);

  const autoplay = motion && !chosen;

  // Nest AI types its line each time the tab changes while playing; otherwise the whole line shows at once.
  useEffect(() => {
    if (!autoplay) { setChars(Number.POSITIVE_INFINITY); return; }
    setChars(0);
    const id = window.setInterval(() => setChars((c) => (c >= tab.ai.length ? c : c + 1)), TYPE_MS);
    return () => window.clearInterval(id);
  }, [autoplay, tab.ai]);

  const choose = (i: number) => { setChosen(true); setActive(i); };
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const last = HERO_TABS.length - 1;
    const next = { ArrowRight: active === last ? 0 : active + 1, ArrowLeft: active === 0 ? last : active - 1, Home: 0, End: last }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    choose(next);
    buttons.current[next]?.focus();
  };

  const typing = autoplay && chars < tab.ai.length;

  return (
    <div
      className={cn('relative lg:pb-20', className)}
      role="group"
      aria-label="Product preview with sample data"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false); }}
    >
      <Card className="overflow-hidden rounded-xl border-border bg-card p-5 shadow-xl shadow-primary/5 sm:p-6 lg:ml-10 lg:pb-9">
        <div className="flex items-center justify-between gap-3">
          <div role="tablist" aria-label="Product screens" className="flex gap-1.5">
            {HERO_TABS.map((t, i) => (
              <button
                key={t.id}
                ref={(el) => { buttons.current[i] = el; }}
                type="button"
                role="tab"
                id={`hero-tab-${t.id}`}
                aria-selected={i === active}
                aria-controls="hero-panel"
                tabIndex={i === active ? 0 : -1}
                onClick={() => choose(i)}
                onKeyDown={onKeyDown}
                className={cn(
                  'relative overflow-hidden rounded-full px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card',
                  i === active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground',
                )}
              >
                {t.label}
                {autoplay && i === active && (
                  <span
                    key={active}
                    aria-hidden="true"
                    data-testid="hero-progress"
                    className="absolute inset-x-2.5 bottom-[3px] h-0.5 origin-left animate-hero-progress rounded-full bg-primary-foreground/80"
                    style={{ animationPlayState: held ? 'paused' : 'running' }}
                    onAnimationEnd={() => setActive((a) => (a + 1) % HERO_TABS.length)}
                  />
                )}
              </button>
            ))}
          </div>
          <SampleLabel />
        </div>

        <div role="tabpanel" id="hero-panel" aria-labelledby={`hero-tab-${tab.id}`}>
          <div className="mt-5 flex items-end justify-between gap-4">
            <div>
              <p className="text-sm text-muted-foreground">{tab.metric}</p>
              <p className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">{tab.value}</p>
            </div>
            <div aria-hidden="true" className="flex h-12 items-end gap-1.5">
              {tab.bars.map((h, i) => (
                <span key={i} className="w-2.5 rounded-sm bg-primary motion-safe:transition-[height] motion-safe:duration-500" style={{ height: h }} />
              ))}
            </div>
          </div>
          <ul className="mt-4">
            {tab.rows.map((r) => (
              <li key={r.name} className="flex items-center gap-3 border-t border-border py-3 text-sm">
                <span className="min-w-0 flex-1 truncate font-semibold text-foreground">{r.name}</span>
                <span className="w-[4.5rem] text-right tabular-nums text-muted-foreground sm:w-20">{r.meta}</span>
                <span className="flex justify-end sm:w-28"><StatusBadge value={r.status} tone={r.tone} /></span>
              </li>
            ))}
          </ul>
        </div>
      </Card>

      <div
        data-testid="hero-nest-ai"
        className="relative mt-4 rounded-xl bg-foreground p-4 text-background shadow-xl lg:absolute lg:bottom-0 lg:left-0 lg:mt-0 lg:w-[340px] motion-safe:lg:animate-hero-float"
      >
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span aria-hidden="true" className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          Nest AI
        </p>
        <p className="mt-2 min-h-[2.75rem] text-sm leading-relaxed">
          <span className="sr-only">{tab.ai}</span>
          <span aria-hidden="true" data-testid="hero-nest-typed">
            {tab.ai.slice(0, chars)}
            {typing && <span className="ml-px motion-safe:animate-hero-caret">|</span>}
          </span>
        </p>
      </div>
    </div>
  );
};

export default HeroPanel;
