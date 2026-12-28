import { cn } from '@/lib/utils';
import type { CSSProperties } from 'react';
import { shotSrc, type ProductShot } from '@/lib/productShots';

/**
 * A real product screenshot in a plain browser-style frame: rounded border, soft shadow, three window dots and no fake
 * address text. Never carries the "Sample data" label (that belongs to the drawn previews in Previews.tsx only).
 *
 * - width and height are always set, so the space is reserved and nothing shifts while it loads;
 * - `priority` (the first hero image) loads eagerly with fetchpriority="high"; everything else is lazy;
 * - `scroll` keeps text in the shot readable on phones and tablets: below the lg breakpoint the image never gets
 *   narrower than the shot's readableWidth and the frame scrolls sideways instead; from lg up it fits its column.
 */
const FETCH_HIGH = { fetchpriority: 'high' } as Record<string, string>; // React 18 has no fetchPriority prop

export const RealShot = ({ shot, priority = false, scroll = false, className, showCaption = false }: {
  shot: ProductShot; priority?: boolean; scroll?: boolean; className?: string; showCaption?: boolean;
}) => (
  <figure className={cn('min-w-0', className)} data-testid={`real-shot-${shot.id}`}>
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-lg shadow-primary/5">
      <div aria-hidden="true" className="flex items-center gap-1.5 border-b border-border bg-muted/60 px-3 py-2">
        <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30" />
        <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30" />
        <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30" />
      </div>
      <div className={cn(scroll ? 'overflow-x-auto lg:overflow-hidden' : 'overflow-hidden')} tabIndex={scroll ? 0 : undefined}
        aria-label={scroll ? `${shot.caption ?? 'Product screen'} (scroll sideways to see all of it)` : undefined} role={scroll ? 'region' : undefined}>
        <img
          src={shotSrc(shot)}
          alt={shot.alt}
          width={shot.width}
          height={shot.height}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          {...(priority ? FETCH_HIGH : {})}
          className={cn('block h-auto w-full max-w-none', scroll && 'min-w-[var(--readable)] lg:min-w-0')}
          style={scroll ? ({ '--readable': `${shot.readableWidth}px` } as CSSProperties) : undefined}
        />
      </div>
    </div>
    {showCaption && shot.caption && <figcaption className="mt-2 text-sm text-muted-foreground">{shot.caption}</figcaption>}
  </figure>
);

export default RealShot;
