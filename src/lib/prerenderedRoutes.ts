/**
 * The lazily loaded parts of the prerendered pages (scripts/prerender.mjs: / and /pricing). src/main.tsx loads the
 * ones for the current URL before the app's first render, so the app swaps the static HTML for the same content in one
 * step, without showing a loading screen in between.
 */
import { preloadablePage } from '@/lib/lazyPage';

export const PricingPage = preloadablePage(() => import('@/pages/Pricing'));
export const HomeBelowFold = preloadablePage(() => import('@/components/home/HomeBelowFold'));

const PRELOAD: Record<string, Array<{ preload: () => Promise<void> }>> = {
  '/': [HomeBelowFold],
  '/pricing': [PricingPage],
};

/** Loads what the prerendered page at this path needs. Never throws: on a failure the app loads it as usual. */
export function preloadPrerendered(pathname: string): Promise<void> {
  const parts = PRELOAD[pathname.replace(/\/+$/, '') || '/'] ?? [];
  return Promise.all(parts.map((p) => p.preload())).then(() => undefined, () => undefined);
}
