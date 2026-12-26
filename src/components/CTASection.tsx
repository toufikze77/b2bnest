import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { SIGN_UP_PATH, TRIAL_CTA } from "@/lib/homepage";

const CTASection = () => (
  <section aria-labelledby="home-final-cta" className="bg-gradient-to-br from-brand-navy to-primary px-4 py-20 sm:px-6 lg:px-8">
    <div className="mx-auto max-w-3xl text-center">
      <h2 id="home-final-cta" className="text-3xl font-bold tracking-tight text-brand-navy-foreground sm:text-4xl">
        Try everything for 14 days.
      </h2>
      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        <Button asChild size="lg" variant="secondary" className="h-12 px-7 text-base">
          <Link to={SIGN_UP_PATH}>{TRIAL_CTA}</Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="h-12 border-brand-navy-foreground/60 bg-transparent px-7 text-base text-brand-navy-foreground hover:bg-brand-navy-foreground/10 hover:text-brand-navy-foreground">
          <Link to="/contact">Talk to us</Link>
        </Button>
      </div>
      <p className="mt-4 text-sm text-brand-navy-muted">No card needed. After 14 days you choose a plan.</p>
    </div>
  </section>
);

export default CTASection;
