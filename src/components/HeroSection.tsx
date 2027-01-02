import { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import HeroPanel from '@/components/home/HeroPanel';
import { HERO_H1_ACCENT, HERO_H1_LEAD, HERO_SUB, SIGN_UP_PATH, TRIAL_CTA, TRUST_CHIPS } from '@/lib/homepage';

// The homepage hero: one promise, one action. Privacy and Terms links live in the footer (real links, reachable without
// signing in); the tool search lives on /business-tools. The ref lets the page show the mobile CTA bar once the hero
// has scrolled out of view. The headline uses the site's own heading style (Figtree, bold), sized in line with the
// page titles, with its last words on their own line in the brand blue; its text is still exactly HERO_H1. The right side is one board of the four steps from
// first contact to paid that plays by itself in the browser (HeroPanel). Real screenshots live further down the page.
const HeroSection = forwardRef<HTMLElement>((_props, ref) => (
  <section ref={ref} aria-labelledby="home-hero" className="relative overflow-hidden px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:px-8">
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-gradient-to-b from-primary/10 via-primary/5 to-transparent" />
    <div className="mx-auto grid max-w-[1200px] items-center gap-12 lg:grid-cols-12">
      <div className="lg:col-span-6">
        <h1 id="home-hero" className="font-sans text-4xl font-bold leading-tight tracking-tight text-foreground sm:text-[2.75rem]">
          {HERO_H1_LEAD}{' '}
          <span className="block text-primary">{HERO_H1_ACCENT}</span>
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground sm:text-xl">{HERO_SUB}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button asChild size="lg" className="h-12 px-7 text-base shadow-sm">
            <Link to={SIGN_UP_PATH}>{TRIAL_CTA}</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-12 px-7 text-base">
            <Link to="/pricing">See pricing</Link>
          </Button>
        </div>
        <ul aria-label="At a glance" className="mt-6 flex flex-wrap gap-2">
          {TRUST_CHIPS.map((c) => (
            <li key={c} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-sm text-foreground">
              <Check className="h-4 w-4 text-primary" aria-hidden="true" />{c}
            </li>
          ))}
        </ul>
      </div>

      <HeroPanel className="min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background lg:col-span-6 lg:justify-self-end" />
    </div>
  </section>
));
HeroSection.displayName = 'HeroSection';

export default HeroSection;
