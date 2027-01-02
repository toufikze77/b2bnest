import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Pause, Play } from 'lucide-react';
import { cn } from '@/lib/utils';
import { RealShot } from './RealShot';
import { HERO_DETAILS, shotSrc, type HERO_TABS, type HeroDetail, type ProductShot } from '@/lib/productShots';

type HeroTab = (typeof HERO_TABS)[number] & { shot: ProductShot };

/** How long each tab shows while the hero plays by itself (matches the 6 s `hero-progress` animation). */
export const HERO_TAB_MS = 6000;
/** Floating cards appear this long after the page loads, so they never compete with the first image. */
export const HERO_CARDS_DELAY_MS = 1200;

/**
 * The hero's one large shot with a tab per screen (CRM, Invoices, Projects), and a little motion:
 *
 * - it plays by itself: every 6 s the next tab opens, a thin bar fills under the current tab, and the cropped screen
 *   pans slowly. It pauses while hovered, while anything in it has keyboard focus, while a shot is open full size,
 *   while the hero is off screen or the browser tab is hidden. Choosing a tab, or the Pause button, stops it for good
 *   (Play starts it again);
 * - on wide screens, three small cut-outs of the same real screens float beside it;
 * - none of this happens on the server or under prefers-reduced-motion: those get the still hero (CRM, no cards, no
 *   bar, no Pause button), so the prerendered HTML is unchanged.
 *
 * Only the chosen shot is in the page: the first tab is in the prerendered HTML (eager, high priority); the others
 * load when chosen. The tabs are real buttons: arrow keys, Home and End move between them, Tab goes on to the shot,
 * and Enter on the shot opens it full size.
 */
const HeroShots = ({ tabs, className }: { tabs: HeroTab[]; className?: string }) => {
  const [active, setActive] = useState(0);
  const [motion, setMotion] = useState(false); // client only, and only when motion is allowed
  const [wide, setWide] = useState(false);
  const [cards, setCards] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  const [pageHidden, setPageHidden] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const current = tabs[active] ?? tabs[0];

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const lg = window.matchMedia('(min-width: 1024px)');
    const sync = () => { setMotion(!reduce.matches); setWide(lg.matches); };
    sync();
    reduce.addEventListener?.('change', sync);
    lg.addEventListener?.('change', sync);
    return () => { reduce.removeEventListener?.('change', sync); lg.removeEventListener?.('change', sync); };
  }, []);

  useEffect(() => {
    if (!motion || !wide) { setCards(false); return; }
    const t = window.setTimeout(() => setCards(true), HERO_CARDS_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [motion, wide]);

  useEffect(() => {
    if (!motion) return;
    const onVisibility = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    let io: IntersectionObserver | undefined;
    if (root.current && typeof IntersectionObserver === 'function') {
      io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.25 });
      io.observe(root.current);
    }
    return () => { document.removeEventListener('visibilitychange', onVisibility); io?.disconnect(); };
  }, [motion]);

  const autoplay = motion && tabs.length > 1;
  const playing = autoplay && !userPaused && !hovered && !focused && !dialogOpen && onScreen && !pageHidden;
  const state = playing ? 'running' : 'paused';

  const choose = (i: number) => { setActive(i); setUserPaused(true); };
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const last = tabs.length - 1;
    const next = { ArrowRight: active === last ? 0 : active + 1, ArrowLeft: active === 0 ? last : active - 1, Home: 0, End: last }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    choose(next);
    buttons.current[next]?.focus();
  };

  const details = cards
    ? HERO_DETAILS.flatMap((d) => { const t = tabs.find((x) => x.id === d.shot); return t ? [{ d, shot: t.shot }] : []; })
    : [];

  return (
    <div
      ref={root}
      className={className}
      role="group"
      aria-label="Product preview"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false); }}
    >
      <div className="mb-3 flex items-center gap-2">
        <div role="tablist" aria-label="Product screens" className="inline-flex gap-1 rounded-lg bg-muted p-1">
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
              onClick={() => choose(i)}
              onKeyDown={onKeyDown}
              className={cn(
                'relative overflow-hidden rounded-md px-3 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-muted',
                i === active ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t.label}
              {autoplay && !userPaused && i === active && (
                <span
                  key={active}
                  aria-hidden="true"
                  data-testid="hero-progress"
                  className="absolute inset-x-2 bottom-0.5 h-0.5 origin-left animate-hero-progress rounded-full bg-primary"
                  style={{ animationPlayState: state }}
                  onAnimationEnd={() => setActive((a) => (a + 1) % tabs.length)}
                />
              )}
            </button>
          ))}
        </div>
        {autoplay && (
          <button
            type="button"
            onClick={() => setUserPaused((p) => !p)}
            aria-label={userPaused ? 'Play the product tour' : 'Pause the product tour'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {userPaused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
          </button>
        )}
      </div>
      {/* On wide screens the cards need a small margin left of and below the shot. It is reserved from the first paint
          (cards or not), so nothing moves when they appear. */}
      <div className="relative lg:pb-14 lg:pl-6">
        <div role="tabpanel" id="hero-shot-panel" aria-labelledby={`hero-tab-${current.id}`}>
          <RealShot
            key={current.id}
            shot={current.shot}
            crop
            priority={current.id === tabs[0].id}
            pan={autoplay ? (userPaused ? 'paused' : state) : undefined}
            onOpenChange={setDialogOpen}
          />
        </div>
        {details.map(({ d, shot }, i) => (
          <DetailCard key={d.id} detail={d} shot={shot} index={i} paused={userPaused} />
        ))}
      </div>
    </div>
  );
};

/** Where each card sits, inside the hero column (never outside it). */
const CARD_PLACE: Record<string, string> = {
  customers: 'right-4 top-2',
  overdue: 'bottom-1 left-0',
  task: 'bottom-0 right-6',
};

/** A small, decorative cut-out of a real shot (its content is in the shot itself, so it has no alt text). */
const DetailCard = ({ detail: d, shot, index, paused }: { detail: HeroDetail; shot: ProductShot; index: number; paused: boolean }) => (
  <div
    aria-hidden="true"
    data-testid={`hero-card-${d.id}`}
    className={cn('pointer-events-none absolute z-10 hidden lg:block motion-reduce:hidden', CARD_PLACE[d.id])}
    style={{ width: d.width }}
  >
    <div className="animate-hero-card-in" style={{ animationDelay: `${index * 350}ms` }}>
      <div
        className="animate-hero-float overflow-hidden rounded-lg border border-border bg-card shadow-xl shadow-primary/10"
        style={{ animationDelay: `${index * -2}s`, animationPlayState: paused ? 'paused' : 'running' } as CSSProperties}
      >
        <div className="relative overflow-hidden" style={{ aspectRatio: `${d.w} / ${d.h}` }}>
          <img
            src={shotSrc(shot)}
            alt=""
            width={shot.width}
            height={shot.height}
            loading="lazy"
            decoding="async"
            className="absolute block h-auto max-w-none"
            style={{ width: `${(shot.width / d.w) * 100}%`, left: `${(-d.x / d.w) * 100}%`, top: `${(-d.y / d.h) * 100}%` }}
          />
        </div>
      </div>
    </div>
  </div>
);

export default HeroShots;
