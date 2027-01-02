import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { StatusBadge } from '@/components/data/StatusBadge';
import { cn } from '@/lib/utils';
import { HERO_DONE_MS, HERO_HOLD_MS, HERO_STEPS, HERO_WORK_MS } from '@/lib/heroPanel';

type Phase = 'working' | 'done';
const LAST = HERO_STEPS.length - 1;

/**
 * The homepage hero's product panel: one board with the four steps from first contact to paid (Win the lead, Send the
 * quote, Run the project, Get paid) and where each happens in B2BNEST. It shows no sample records.
 *
 * In the browser, when motion is allowed, it plays by itself: each step goes from "To do" to "Working" to "Done" in
 * turn, a line fills under it, and from the `lg` breakpoint a pop-up beside the row says what was done there. When all
 * four are done it holds, then starts again. It pauses while hovered.
 *
 * Colours are inverted so the two layers stand apart in both themes: the board uses `foreground` as its background
 * (dark in light mode, light in dark mode) and the pop-up uses `card` (light in light mode, dark in dark mode). On the server, and for visitors who ask for
 * reduced motion, it is still: every step done and the last pop-up showing, so the prerendered HTML is complete.
 */
const HeroPanel = ({ className }: { className?: string }) => {
  const [motion, setMotion] = useState(false);
  const [held, setHeld] = useState(false);
  const [step, setStep] = useState(LAST);
  const [phase, setPhase] = useState<Phase>('done');

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      const on = !reduce.matches;
      setMotion(on);
      // Motion on: start from the first step. Off: the still, finished board.
      setStep(on ? 0 : LAST);
      setPhase(on ? 'working' : 'done');
    };
    sync();
    reduce.addEventListener?.('change', sync);
    return () => reduce.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    if (!motion || held) return;
    const wait = phase === 'working' ? HERO_WORK_MS : step === LAST ? HERO_HOLD_MS : HERO_DONE_MS;
    const id = window.setTimeout(() => {
      if (phase === 'working') setPhase('done');
      else { setStep(step === LAST ? 0 : step + 1); setPhase('working'); }
    }, wait);
    return () => window.clearTimeout(id);
  }, [motion, held, step, phase]);

  const statusOf = (i: number) => (i < step || (i === step && phase === 'done') ? 'done' : i === step ? 'working' : 'todo');

  return (
    <div
      className={cn('relative', className)}
      role="group"
      aria-label="From first contact to paid, in one workspace"
      data-testid="hero-board"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
    >
      <Card className="rounded-2xl border-foreground bg-foreground text-background shadow-xl shadow-primary/10 dark:shadow-black/50 lg:mr-16">
        <div className="flex items-center justify-between gap-3 border-b border-background/20 px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-background/75">Workspace</p>
            <p className="text-lg font-extrabold leading-snug text-background">From first contact to paid</p>
          </div>
          <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground">One workspace</span>
        </div>
        <ol aria-label="Steps">
          {HERO_STEPS.map((s, i) => {
            const status = statusOf(i);
            const pop = i === step;
            return (
              <li key={s.where} data-testid="hero-step" data-status={status} className="relative flex items-center gap-3 border-t border-background/20 px-5 py-3.5 first:border-t-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-background">{s.title}</p>
                  <span aria-hidden="true" className="mt-1.5 block h-1 overflow-hidden rounded-full bg-background/20">
                    <span
                      className={cn('block h-1 rounded-full bg-primary', status === 'todo' ? 'w-0' : 'w-full', motion && status === 'working' && 'motion-safe:transition-[width] motion-safe:ease-linear')}
                      style={motion && status === 'working' ? { transitionDuration: `${HERO_WORK_MS}ms` } : undefined}
                    />
                  </span>
                </div>
                <span className="w-16 text-sm font-medium text-background/75 sm:w-20">{s.where}</span>
                <span className="flex w-[5.5rem] justify-end">
                  <StatusBadge value={status === 'working' ? 'Working' : status} tone={status === 'working' ? 'accent' : undefined} />
                </span>
                {pop && (
                  <span
                    key={i}
                    aria-hidden="true"
                    data-testid="hero-pop"
                    className="absolute -right-16 top-1/2 z-10 hidden -translate-y-1/2 items-center gap-2.5 whitespace-nowrap rounded-xl border border-primary bg-card px-3 py-2 shadow-lg shadow-primary/20 dark:shadow-black/40 lg:flex motion-safe:animate-hero-pop"
                  >
                    <span className={cn('inline-flex h-7 w-7 items-center justify-center rounded-lg', phase === 'done' ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary')}>
                      {phase === 'done' ? <Check className="h-4 w-4" /> : <span className="h-2 w-2 rounded-full bg-primary motion-safe:animate-pulse" />}
                    </span>
                    <span className="flex flex-col">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground dark:text-foreground/75">{s.where}</span>
                      <span className="text-sm font-bold text-foreground">{s.action}</span>
                    </span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </Card>
    </div>
  );
};

export default HeroPanel;
