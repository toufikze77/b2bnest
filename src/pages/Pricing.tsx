import React from 'react';
import PricingPlans from '@/components/PricingPlans';
import BusinessToolsSection from '@/components/BusinessToolsSection';
import Footer from '@/components/Footer';
import SEOHead from '@/components/SEOHead';
import { PRICING_SEO } from '@/lib/pageSeo';

const Pricing = () => {
  return (
    <>
      <SEOHead {...PRICING_SEO} />
      <h1 className="sr-only">Choose the Right Plan for Your Business</h1>
      <PricingPlans />
      <BusinessToolsSection />
      <Footer />
    </>
  );
};

export default Pricing;
