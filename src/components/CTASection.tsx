import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { SIGN_UP_PATH, TRIAL_CTA, TRUST_LINE } from "@/lib/homepage";

const CTASection = () => {
  return (
    <section aria-labelledby="home-final-cta" className="bg-brand-navy px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl text-center">
        <h2 id="home-final-cta" className="text-3xl font-bold text-brand-navy-foreground sm:text-4xl">
          Try it with your team for 14 days.
        </h2>
        <div className="mt-8 flex justify-center">
          <Button asChild size="lg" variant="secondary" className="h-12 w-full px-8 text-base sm:w-auto">
            <Link to={SIGN_UP_PATH}>{TRIAL_CTA}</Link>
          </Button>
        </div>
        <p className="mt-4 text-sm text-brand-navy-muted">{TRUST_LINE}</p>
      </div>
    </section>
  );
};

export default CTASection;
