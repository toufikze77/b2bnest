import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * A gentle fade and slide up when a section scrolls into view. Only opacity and transform change, so nothing moves
 * the layout. Under prefers-reduced-motion the motion-safe classes don't apply and the content is simply shown.
 * Without IntersectionObserver (old browsers, tests) the content is shown straight away.
 */
const Reveal = ({ children, className }: { children: ReactNode; className?: string }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(() => typeof window === 'undefined' || !('IntersectionObserver' in window));

  useEffect(() => {
    if (shown || !ref.current) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setShown(true); io.disconnect(); }
    }, { rootMargin: '0px 0px -10% 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [shown]);

  return (
    <div
      ref={ref}
      data-revealed={shown}
      className={cn(
        'motion-safe:transition-[opacity,transform] motion-safe:duration-700 motion-safe:ease-out',
        shown ? 'opacity-100 translate-y-0' : 'motion-safe:translate-y-4 motion-safe:opacity-0',
        className,
      )}
    >
      {children}
    </div>
  );
};

export default Reveal;

/** Hover lift for cards, off under reduced motion. */
export const LIFT = 'motion-safe:transition-[transform,box-shadow] motion-safe:duration-200 hover:shadow-md motion-safe:hover:-translate-y-1';
