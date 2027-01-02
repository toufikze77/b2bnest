import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { StatusBadge } from '@/components/data/StatusBadge';
import { SampleLabel } from '@/components/home/Previews';
import { cn } from '@/lib/utils';
import { HERO_CHIPS, HERO_SATELLITE_INVOICE, HERO_SATELLITE_PROJECTS, HERO_TABS } from '@/lib/heroPanel';

const TYPE_MS = 28;

/**
 * The homepage hero's product panel: one card with CRM, Invoices and Projects tabs, and a small AI Studio card
 * overlapping its bottom-left corner. The AI Studio card shows a sample question for the Business Advisor (AI Studio's
 * first tool, AIBusinessAdvisor.tsx) and a one-sentence general answer, labelled as such. The real advisor gives
 * general advice for the person's industry and stage and does not read their own data, so the card never suggests
 * that it does.
 *
 * Dark mode: the panel sits on a raised surface (the secondary colour, a step lighter than the page) with a
 * primary-tinted border and ring, so it stands out from the page; the AI Studio card is deep blue (primary mixed into the page
 * colour) with light text, never a white block. Both use theme tokens only.
 *
 * In the browser, when motion is allowed, it plays by itself: every 5.5 s the next tab opens (a thin line fills under
 * the current tab) and the advisor's answer is typed out. It pauses while hovered or while anything in it has keyboard
 * focus. Choosing a tab stops it for good. On the server, and for visitors who ask for reduced motion, it is still:
 * the CRM tab and the whole question and answer, so the prerendered HTML is complete and stable.
 *
 * Layered layout (from `lg` up): a faint primary-tinted backdrop behind everything, the panel gently tilted in 3D, a
 * small invoice card over its top-right corner, a small projects card over its bottom-left corner, the AI Studio card
 * over the bottom-right, and a floating chip near the top that changes with the tab. The backdrop, satellites and chip
 * are decoration: aria-hidden, nothing in them can be focused, drawn in CSS only, and their figures come from the
 * panel's own sample data (src/lib/heroPanel.ts). The tilt and the slow float run only when motion is allowed; below
 * `lg` the layers are not drawn, so phones get the panel with the AI Studio card under it.
 */
const SATELLITE = 'rounded-xl border border-border bg-card p-3 text-foreground shadow-lg shadow-primary/10 dark:border-primary/45 dark:bg-secondary dark:shadow-black/50';

const HeroPanel = ({ className }: { className?: string }) => {
  const [active, setActive] = useState(0);
  const [motion, setMotion] = useState(false);
  const [chosen, setChosen] = useState(false);
  const [held, setHeld] = useState(false);
  const [chars, setChars] = useState(Number.POSITIVE_INFINITY);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const tab = HERO_TABS[active];
  const { question, answer } = tab.advisor;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setMotion(!reduce.matches);
    sync();
    reduce.addEventListener?.('change', sync);
    return () => reduce.removeEventListener?.('change', sync);
  }, []);

  const autoplay = motion && !chosen;

  // The advisor's answer is typed out each time the tab changes while playing; otherwise it shows in full at once.
  useEffect(() => {
    if (!autoplay) { setChars(Number.POSITIVE_INFINITY); return; }
    setChars(0);
    const id = window.setInterval(() => setChars((c) => (c >= answer.length ? c : c + 1)), TYPE_MS);
    return () => window.clearInterval(id);
  }, [autoplay, answer]);

  const choose = (i: number) => { setChosen(true); setActive(i); };
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const last = HERO_TABS.length - 1;
    const next = { ArrowRight: active === last ? 0 : active + 1, ArrowLeft: active === 0 ? last : active - 1, Home: 0, End: last }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    choose(next);
    buttons.current[next]?.focus();
  };

  const typing = autoplay && chars < answer.length;

  return (
    <div
      className={cn('relative', className)}
      role="group"
      aria-label="Product preview with sample data"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false); }}
    >
      <div aria-hidden="true" data-testid="hero-backdrop" className="pointer-events-none absolute -right-3 bottom-10 left-16 top-6 hidden rounded-[2rem] bg-primary/10 lg:block dark:border dark:border-primary/25 dark:bg-primary/10" />

      <div aria-hidden="true" data-testid="hero-chip-layer" className="pointer-events-none absolute left-14 top-3 z-20 hidden lg:block">
        <span key={tab.id} data-testid="hero-chip" className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground shadow-md shadow-primary/10 motion-safe:animate-hero-chip dark:border-primary/45 dark:bg-secondary dark:shadow-black/40">
          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check className="h-3 w-3" /></span>
          {HERO_CHIPS[tab.id]}
        </span>
      </div>

      <div aria-hidden="true" data-testid="hero-satellite-invoice" className={cn(SATELLITE, 'pointer-events-none absolute -top-4 right-0 z-20 hidden w-48 p-2.5 lg:block xl:w-52 motion-safe:animate-hero-drift')}>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[11px] font-semibold uppercase tracking-wide text-muted-foreground dark:text-foreground/75">Invoice {HERO_SATELLITE_INVOICE.number}</span>
          <StatusBadge value={HERO_SATELLITE_INVOICE.status} tone={HERO_SATELLITE_INVOICE.tone} />
        </div>
        <div className="mt-1.5 flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-semibold">{HERO_SATELLITE_INVOICE.client}</span>
          <span className="text-sm font-extrabold tabular-nums">{HERO_SATELLITE_INVOICE.amount}</span>
        </div>
      </div>

      <div className="lg:pt-12 lg:[perspective:1600px]">
      <Card data-testid="hero-main-card" className="overflow-hidden rounded-xl border-border bg-card p-5 shadow-xl shadow-primary/5 sm:p-6 lg:ml-10 lg:mr-6 lg:pb-10 lg:motion-safe:[transform:rotateY(-5deg)_rotateX(2deg)] lg:motion-safe:[transform-origin:60%_50%] dark:border-primary/45 dark:bg-secondary dark:shadow-2xl dark:shadow-black/50 dark:ring-1 dark:ring-primary/15">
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
                  i === active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground dark:bg-background/60 dark:text-foreground/80 dark:hover:text-foreground',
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
              <p className="text-sm text-muted-foreground dark:text-foreground/75">{tab.metric}</p>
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
              <li key={r.name} className="flex items-center gap-3 border-t border-border py-3 text-sm dark:border-foreground/20">
                <span className="min-w-0 flex-1 truncate font-semibold text-foreground">{r.name}</span>
                <span className="w-[4.5rem] text-right tabular-nums text-muted-foreground sm:w-20 dark:text-foreground/75">{r.meta}</span>
                <span className="flex justify-end sm:w-28"><StatusBadge value={r.status} tone={r.tone} /></span>
              </li>
            ))}
          </ul>
        </div>
      </Card>
      </div>

      <div aria-hidden="true" data-testid="hero-satellite-projects" className={cn(SATELLITE, 'pointer-events-none absolute bottom-16 left-0 z-20 hidden w-44 lg:block xl:w-52 motion-safe:animate-hero-drift [animation-delay:-4.5s]')}>
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground dark:text-foreground/75">Projects</span>
        <ul className="mt-1.5 space-y-2">
          {HERO_SATELLITE_PROJECTS.map((p) => (
            <li key={p.name}>
              <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                <span className="truncate">{p.name}</span>
                <span className="tabular-nums text-muted-foreground dark:text-foreground/75">{p.progress}%</span>
              </div>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted dark:bg-background/60">
                <span className="block h-1.5 rounded-full bg-primary" style={{ width: `${p.progress}%` }} />
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div
        data-testid="hero-ai-studio"
        className="relative z-30 mt-3 rounded-xl bg-foreground p-3 text-background shadow-xl lg:-mt-8 lg:ml-auto lg:w-[260px] xl:w-[272px] motion-safe:lg:animate-hero-float dark:border dark:border-primary/60 dark:bg-[color-mix(in_hsl,hsl(var(--background)),hsl(var(--primary))_40%)] dark:text-foreground dark:shadow-black/40"
      >
        <p className="flex items-center gap-2 text-[13px] font-semibold leading-none">
          <span aria-hidden="true" className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Sparkles className="h-3 w-3" />
          </span>
          AI Studio
          <span className="rounded-full border border-background/30 px-1.5 dark:border-foreground/30 py-0.5 text-[11px] font-medium opacity-80">Business Advisor</span>
        </p>
        <p className="mt-2 text-[11px] font-medium uppercase tracking-wide opacity-75">Sample question and answer</p>
        <p className="mt-1 text-[13px] font-semibold leading-snug lg:min-h-[2.25rem]" data-testid="hero-ai-studio-question">{question}</p>
        <p className="mt-1 min-h-[2.5rem] text-[13px] leading-normal opacity-90 lg:min-h-[3.75rem]">
          <span className="sr-only">{answer}</span>
          <span aria-hidden="true" data-testid="hero-ai-studio-typed">
            {answer.slice(0, chars)}
            {typing && <span className="ml-px motion-safe:animate-hero-caret">|</span>}
          </span>
        </p>
        <p className="mt-2 whitespace-nowrap border-t border-background/20 pt-2 dark:border-foreground/20 text-[11px] leading-4 opacity-75" data-testid="hero-ai-studio-note">
          General advice. Does not read your data.
        </p>
      </div>
    </div>
  );
};

export default HeroPanel;
