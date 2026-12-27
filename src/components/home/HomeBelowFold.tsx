// Everything below the first screen, loaded as one lazy chunk by src/pages/Index.tsx.
import CTASection from '@/components/CTASection';
import LiveCostSavingsCalculator from '@/components/LiveCostSavingsCalculator';
import ProductShots from './ProductShots';
import {
  FeatureShowcase, HomeFaq, HowItWorks, PricingStrip, QuickTools, WhoItsFor,
} from './HomeSections';

const HomeBelowFold = () => (
  <>
    <FeatureShowcase />
    <ProductShots />
    <HowItWorks />
    <WhoItsFor />
    <LiveCostSavingsCalculator />
    <PricingStrip />
    <QuickTools />
    <HomeFaq />
    <CTASection />
  </>
);

export default HomeBelowFold;
