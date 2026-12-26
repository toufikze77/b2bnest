import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { HERO_EYEBROW, HERO_H1, HERO_SUB, SIGN_UP_PATH, TRIAL_CTA, TRUST_LINE } from "@/lib/homepage";

// The homepage hero: one customer, one promise, one action. The Privacy Policy and Terms links live in the footer
// (real links, reachable without signing in); the tool search lives on /business-tools.
const HeroSection = () => {
  return (
    <section aria-labelledby="home-hero" className="px-4 pb-16 pt-16 sm:px-6 sm:pt-20 lg:px-8">
      <div className="mx-auto max-w-4xl text-center">
        <p className="mb-4 text-sm font-semibold uppercase tracking-wide text-brand-blue">{HERO_EYEBROW}</p>
        <h1 id="home-hero" className="text-balance text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          {HERO_H1}
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground sm:text-xl">{HERO_SUB}</p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4">
          <Button asChild size="lg" className="h-12 w-full bg-brand-blue px-8 text-base text-white hover:bg-brand-blue/90 sm:w-auto">
            <Link to={SIGN_UP_PATH}>{TRIAL_CTA}</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-12 w-full px-8 text-base sm:w-auto">
            <Link to="/pricing">See pricing</Link>
          </Button>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">{TRUST_LINE}</p>
      </div>
    </section>
  );
};

export default HeroSection;
