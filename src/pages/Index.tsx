import { Link } from 'react-router-dom';
import { SearchProvider } from "@/contexts/SearchContext";
import HeroSection from "@/components/HeroSection";
import SEOHead from "@/components/SEOHead";
import AdvancedSEOSchema from "@/components/AdvancedSEOSchema";
import CTASection from "@/components/CTASection";
import Footer from "@/components/Footer";
import AIDocumentAssistant from "@/components/AIDocumentAssistant";
import LiveCostSavingsCalculator from "@/components/LiveCostSavingsCalculator";
import ProductShots from "@/components/home/ProductShots";
import { BuiltForTeams, HowItWorks, PriceStrip, WhatWorksToday, WhoRunsIt } from "@/components/home/HomeSections";
import { HOME_DESCRIPTION, HOME_TITLE } from "@/lib/homepage";

// The homepage for owner-led businesses of 10 to 50 people (docs/homepage-rebuild/README.md).
const IndexContent = () => {
  return (
    <div className="min-h-screen bg-background">
      <SEOHead title={HOME_TITLE} description={HOME_DESCRIPTION} canonicalUrl="https://www.b2bnest.online/" />
      <AdvancedSEOSchema page="home" />
      <HeroSection />
      <ProductShots />
      <HowItWorks />
      <PriceStrip />

      {/* Official GOV.UK guidance (no sign-in) */}
      <section aria-labelledby="home-resources" className="px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-5xl flex-col items-start gap-3 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="home-resources" className="text-lg font-semibold text-foreground">Free resources for UK small businesses</h2>
            <p className="mt-1 text-sm text-muted-foreground">Official GOV.UK guidance on starting up, VAT, PAYE and employing people. No account needed.</p>
          </div>
          <Link to="/business-resources" className="inline-flex h-10 shrink-0 items-center rounded-md border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
            Browse resources
          </Link>
        </div>
      </section>

      <BuiltForTeams />
      <LiveCostSavingsCalculator />
      <WhatWorksToday />
      <WhoRunsIt />
      <CTASection />
      <Footer />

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
