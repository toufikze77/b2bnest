import { useEffect, useState } from 'react';
import { FileText, Kanban, ReceiptText, Users, type LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { StatusBadge } from '@/components/data/StatusBadge';
import { cn } from '@/lib/utils';
import { HERO_DONE_MS, HERO_HOLD_MS, HERO_STEPS, HERO_STILL_STEP, HERO_WORK_MS, type HeroIcon } from '@/lib/heroPanel';

type Phase = 'working' | 'done';
type Status = 'done' | 'working' | 'todo';
const LAST = HERO_STEPS.length - 1;

const ICONS: Record<HeroIcon, LucideIcon> = { users: Users, file: FileText, kanban: Kanban, receipt: ReceiptText };

/** Pill text and tone per status. Tinted backgrounds with dark text in light mode and light text in dark mode. */
const PILLS: Record<Status, { label: string; tone: 'success' | 'accent' | 'neutral'; className: string }> = {
  done: { label: 'Done', tone: 'success', className: 'border-success/40 bg-success/10 text-success-text dark:bg-success/20 dark:text-foreground' },
  working: { label: 'Working', tone: 'accent', className: 'border-primary bg-primary text-primary-foreground dark:border-primary/70 dark:bg-primary/25 dark:text-foreground' },
  todo: { label: 'To do', tone: 'neutral', className: 'border-border-strong bg-background text-muted-foreground dark:bg-background/40' },
};

/**
 * The homepage hero's board: the four steps from first contact to paid (Win the lead, Send the quote, Run the project,
 * Get paid) and where each happens in B2BNEST. It shows no sample records, and nothing sits on top of it.
 *
 * In the browser, when motion is allowed, it plays by itself: each step goes from "To do" to "Working" to "Done" in
 * turn (about 2.8 seconds a step), holds when all four are done, then starts again. It pauses while hovered or focused
 * from the keyboard. The working row has a 2px accent outline and a solid accent icon tile so the eye lands on it.
 * On the server, and for visitors who ask for reduced motion, it is a still frame: two steps done, the third working,
 * the last to do.
 *
 * The card uses the elevated surface and a strong border, and each row is one step lighter again, so in dark mode the
 * page never swallows the board.
 */
const HeroPanel = ({ className }: { className?: string }) => {
  const [motion, setMotion] = useState(false);
  const [held, setHeld] = useState(false);
  const [step, setStep] = useState(HERO_STILL_STEP);
  const [phase, setPhase] = useState<Phase>('working');

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      setMotion(!reduce.matches);
      // Playing starts from the still frame, so nothing jumps when the page wakes up.
      setStep(HERO_STILL_STEP);
      setPhase('working');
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

  const statusOf = (i: number): Status => (i < step || (i === step && phase === 'done') ? 'done' : i === step ? 'working' : 'todo');

  return (
    <div
      className={cn('w-full sm:max-w-[430px]', className)}
      role="group"
      aria-label="From first contact to paid, in one workspace"
      data-testid="hero-board"
      tabIndex={0}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <Card className="rounded-2xl border-border-strong bg-surface-elevated px-5 py-4 text-foreground shadow-lg shadow-primary/10 dark:shadow-black/40">
        <p data-testid="hero-board-title" className="text-base font-medium leading-6 text-foreground">From first contact to paid</p>
        <ol aria-label="Steps" className="mt-2.5 space-y-2">
          {HERO_STEPS.map((s, i) => {
            const status = statusOf(i);
            const Icon = ICONS[s.icon];
            const pill = PILLS[status];
            const active = status === 'working';
            return (
              <li
                key={s.where}
                data-testid="hero-step"
                data-status={status}
                className={cn(
                  'flex items-center gap-3 rounded-xl border bg-surface-row px-3 py-2',
                  active ? 'border-transparent ring-2 ring-primary' : 'border-border dark:border-transparent',
                )}
              >
                <span
                  aria-hidden="true"
                  data-testid="hero-step-icon"
                  className={cn(
                    'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[9px]',
                    active ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary dark:bg-primary/15',
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span data-testid="hero-step-title" className="block truncate text-[15px] font-medium leading-5 text-foreground">{s.title}</span>
                  <span data-testid="hero-step-where" className="block truncate text-[13px] leading-[18px] text-muted-foreground">in {s.where}</span>
                </span>
                <StatusBadge value={pill.label} tone={pill.tone} className={cn('shrink-0 text-xs', pill.className)} />
              </li>
            );
          })}
        </ol>
      </Card>
    </div>
  );
};

export default HeroPanel;
