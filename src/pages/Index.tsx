import { Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { SearchProvider } from "@/contexts/SearchContext";
import HeroSection from "@/components/HeroSection";
import SEOHead from "@/components/SEOHead";
import AdvancedSEOSchema from "@/components/AdvancedSEOSchema";
import Footer from "@/components/Footer";
import AIDocumentAssistant from "@/components/AIDocumentAssistant";
import { Button } from "@/components/ui/button";
import { REPLACED_TOOLS, REPLACE_LINE, SIGN_UP_PATH } from "@/lib/homepage";
import { HOME_SEO } from "@/lib/pageSeo";
import { cn } from "@/lib/utils";
// Below the first screen: one lazy chunk (docs/homepage-rebuild/README.md), loaded before the first render when the
// visitor opens "/" so the prerendered HTML is replaced in one step (src/lib/prerenderedRoutes.ts).
import { HomeBelowFold } from "@/lib/prerenderedRoutes";


const ReplaceStrip = () => (
  <section aria-labelledby="home-replace" className="border-y border-border bg-card px-4 py-10 sm:px-6 lg:px-8">
    <div className="mx-auto flex max-w-[1200px] flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
      <h2 id="home-replace" className="text-xl font-semibold text-foreground">{REPLACE_LINE}</h2>
      <ul aria-label="Tools B2BNEST replaces" className="flex flex-wrap gap-2">
        {REPLACED_TOOLS.map((t) => (
          <li key={t} className="rounded-full border border-border bg-muted/60 px-3 py-1 text-sm text-foreground">{t}</li>
        ))}
      </ul>
    </div>
  </section>
);

/** Phones only: a slim trial bar once the hero has scrolled out of view. */
const MobileCtaBar = ({ visible }: { visible: boolean }) => (
  <div
    aria-hidden={!visible}
    className={cn(
      'fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 py-3 pl-4 pr-24 backdrop-blur sm:hidden',
      'motion-safe:transition-transform motion-safe:duration-300',
      visible ? 'translate-y-0' : 'pointer-events-none translate-y-full',
    )}
  >
    <Button asChild className="h-11 w-full">
      <Link to={SIGN_UP_PATH} tabIndex={visible ? 0 : -1}>Start free trial</Link>
    </Button>
  </div>
);

const IndexContent = () => {
  const heroRef = useRef<HTMLElement>(null);
  const [heroGone, setHeroGone] = useState(false);

  useEffect(() => {
    if (!heroRef.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setHeroGone(!e.isIntersecting));
    io.observe(heroRef.current);
    return () => io.disconnect();
  }, []);

  return (
    <div className="min-h-screen bg-background pb-16 sm:pb-0">
      <SEOHead {...HOME_SEO} />
      <AdvancedSEOSchema page="home" />
      <HeroSection ref={heroRef} />
      <ReplaceStrip />
      <Suspense fallback={<div className="min-h-[100vh]" aria-busy="true" />}>
        <HomeBelowFold />
      </Suspense>
      <Footer />
      <MobileCtaBar visible={heroGone} />

      {/* AI Document Assistant - Always visible */}
      <AIDocumentAssistant />
    </div>
  );
};

const Index = () => {
  return (
    <SearchProvider>
      <IndexContent />
    </SearchProvider>
  );
};

export default Index;
