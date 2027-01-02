import { useState, type CSSProperties } from 'react';
import { Maximize2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { shotSrc, type ProductShot, type ShotCrop } from '@/lib/productShots';

/**
 * A real product screenshot in a plain browser-style frame: rounded border, soft shadow, three window dots and no fake
 * address text. Never carries the "Sample data" label (that belongs to the drawn previews in Previews.tsx only).
 *
 * - width and height are always set, so the space is reserved and nothing shifts while it loads;
 * - `priority` (the first hero image) loads eagerly with fetchpriority="high"; everything else is lazy;
 * - `scroll` keeps text in the shot readable on phones and tablets: below the lg breakpoint the image never gets
 *   narrower than the shot's readableWidth and the frame scrolls sideways instead; from lg up it fits its column;
 * - `crop` (the hero) shows only the shot's `hero` crop in a 4:3 frame, so table text stays legible at hero size;
 * - every shot is a button: click or Enter opens it at full size in a dialog (scrollable, Escape or the close button
 *   closes it and focus returns to the shot). The dialog only exists while open, so the prerendered HTML never has it.
 */
const FETCH_HIGH = { fetchpriority: 'high' } as Record<string, string>; // React 18 has no fetchPriority prop

/** CSS custom properties that place a crop: image width, left and top as percentages of the 4:3 frame. */
const cropVars = (shot: ProductShot, c: ShotCrop, key: 'n' | 'w') => ({
  [`--${key}w`]: `${(shot.width / c.w) * 100}%`,
  [`--${key}x`]: `${(-c.x / c.w) * 100}%`,
  [`--${key}y`]: `${(-c.y / ((c.w * 3) / 4)) * 100}%`,
});

export const RealShot = ({ shot, priority = false, scroll = false, crop = false, pan, className, showCaption = false, onOpenChange }: {
  shot: ProductShot; priority?: boolean; scroll?: boolean; crop?: boolean; className?: string; showCaption?: boolean;
  /** The hero's slow pan across a cropped shot: 'running' or 'paused'; omit for none. Only under motion-safe. */
  pan?: 'running' | 'paused';
  onOpenChange?: (open: boolean) => void;
}) => {
  const [open, setOpenState] = useState(false);
  const setOpen = (o: boolean) => { setOpenState(o); onOpenChange?.(o); };
  const cropped = crop && !!shot.hero;
  const label = shot.caption ?? 'Product screen';

  const img = (
    <img
      src={shotSrc(shot)}
      alt={shot.alt}
      width={shot.width}
      height={shot.height}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      {...(priority ? FETCH_HIGH : {})}
      className={cn(
        'block h-auto max-w-none',
        cropped
          ? 'absolute left-[var(--nx)] top-[var(--ny)] w-[var(--nw)] sm:left-[var(--wx)] sm:top-[var(--wy)] sm:w-[var(--ww)]'
          : 'w-full',
        scroll && !cropped && 'min-w-[var(--readable)] lg:min-w-0',
        cropped && pan && 'motion-safe:animate-hero-pan',
      )}
      style={
        cropped
          ? ({ ...cropVars(shot, shot.hero!.narrow, 'n'), ...cropVars(shot, shot.hero!.wide, 'w'), ...(pan ? { animationPlayState: pan } : {}) } as CSSProperties)
          : scroll ? ({ '--readable': `${shot.readableWidth}px` } as CSSProperties) : undefined
      }
    />
  );

  const trigger = (
    <DialogTrigger asChild>
      <button
        type="button"
        data-testid={`enlarge-${shot.id}`}
        aria-label={`Enlarge: ${shot.alt}`}
        className={cn(
          'block w-full cursor-zoom-in text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
          cropped && 'relative aspect-[4/3] overflow-hidden',
        )}
      >
        {img}
      </button>
    </DialogTrigger>
  );

  return (
    <figure className={cn('min-w-0', className)} data-testid={`real-shot-${shot.id}`}>
      <Dialog open={open} onOpenChange={setOpen}>
        <div className="group/frame relative overflow-hidden rounded-xl border border-border bg-card shadow-lg shadow-primary/5">
          <div aria-hidden="true" className="flex items-center gap-1.5 border-b border-border bg-muted/60 px-3 py-2">
            <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30" />
            <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30" />
            <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30" />
          </div>
          {scroll && !cropped ? (
            // The shot inside is the focus stop; arrow keys on it scroll this frame sideways.
            <div className="overflow-x-auto lg:overflow-hidden" role="region" aria-label={`${label} (scroll sideways to see all of it)`}>
              {trigger}
            </div>
          ) : (
            <div className="overflow-hidden">{trigger}</div>
          )}
          {/* Visible on hover and keyboard focus; screen readers hear "Enlarge" from the button's own label. */}
          <span
            aria-hidden="true"
            data-testid="enlarge-hint"
            className="pointer-events-none absolute right-3 top-11 inline-flex items-center gap-1.5 rounded-md bg-foreground/85 px-2.5 py-1 text-xs font-medium text-background opacity-0 shadow-sm group-focus-within/frame:opacity-100 group-hover/frame:opacity-100 motion-safe:transition-opacity"
          >
            <Maximize2 className="h-3.5 w-3.5" />Enlarge
          </span>
        </div>
        {open && (
          <DialogContent className="grid max-h-[92vh] w-[min(96vw,1400px)] max-w-none grid-rows-[auto_minmax(0,1fr)] gap-3 overflow-hidden p-4 sm:p-6 motion-reduce:data-[state=closed]:animate-none motion-reduce:data-[state=open]:animate-none">
            <DialogTitle className="pr-10 text-base font-semibold">{label}</DialogTitle>
            <DialogDescription className="sr-only">Full-size screenshot. Scroll to see all of it. Press Escape to close.</DialogDescription>
            <div className="min-h-0 overflow-auto rounded-md border border-border" role="region" aria-label={`${label}, full size`} tabIndex={0}>
              <img src={shotSrc(shot)} alt={shot.alt} width={shot.width} height={shot.height} decoding="async" className="block h-auto max-w-none" style={{ width: shot.width }} />
            </div>
          </DialogContent>
        )}
      </Dialog>
      {showCaption && shot.caption && <figcaption className="mt-2 text-sm text-muted-foreground">{shot.caption}</figcaption>}
    </figure>
  );
};

export default RealShot;
