// Everything below the first screen, loaded as one lazy chunk by src/pages/Index.tsx.
import CTASection from '@/components/CTASection';
import LiveCostSavingsCalculator from '@/components/LiveCostSavingsCalculator';
import ProductShots from './ProductShots';
import {
  CompanyLine, FeatureShowcase, HomeFaq, HowItWorks, PricingStrip, QuickTools, TrustSection, WhoItsFor,
} from './HomeSections';

const HomeBelowFold = () => (
  <>
    <FeatureShowcase />
    <ProductShots />
    <HowItWorks />
    <WhoItsFor />
    <LiveCostSavingsCalculator />
    <PricingStrip />
    <TrustSection />
    <QuickTools />
    <HomeFaq />
    <CompanyLine />
    <CTASection />
  </>
);

export default HomeBelowFold;
