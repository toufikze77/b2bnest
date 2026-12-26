import { useEffect } from 'react';
import { PLANS, limitText } from '@/lib/plans';
import { HOME_FAQ } from '@/lib/homepage';

interface AdvancedSEOSchemaProps {
  page?: 'home' | 'business-tools' | 'pricing' | 'about';
}

const AdvancedSEOSchema = ({ page = 'home' }: AdvancedSEOSchemaProps) => {
  useEffect(() => {
    // Remove existing schema scripts to avoid duplicates
    const existingScripts = document.querySelectorAll('script[type="application/ld+json"][data-seo-schema]');
    existingScripts.forEach(script => script.remove());

    // Product catalog schema for all business tools
    const productCatalogSchema = {
      "@context": "https://schema.org",
      "@type": "Product",
      "name": "B2BNest Business Tools Suite",
      "description": "Business tools for entrepreneurs, startups and small businesses: some quick tools without an account, the full workspace with a 14-day free trial and then a paid plan",
      "category": "Business Software",
      "brand": {
        "@type": "Brand",
        "name": "B2BNest"
      },
      "offers": [
        {
          "@type": "Offer",
          "name": "Quick tools",
          "price": "0",
          "priceCurrency": "GBP",
          "availability": "https://schema.org/InStock",
          "description": "Some quick tools, such as the QR code generator, currency converter and ROI calculator, work without an account"
        },
        // The three plans, from the same source as the Pricing page (src/lib/plans.ts). Prices in GBP, per month.
        ...PLANS.map((p) => ({
          "@type": "Offer",
          "name": p.name,
          "price": String(p.monthly),
          "priceCurrency": "GBP",
          "availability": "https://schema.org/InStock",
          "description": `${p.description}. ${limitText(p)}. 14-day free trial, no card needed.`,
        })),
      ]
    };

    // Breadcrumb navigation schema
    const breadcrumbSchema = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        {
          "@type": "ListItem",
          "position": 1,
          "name": "Home",
          "item": "https://b2bnest.online/"
        },
        {
          "@type": "ListItem", 
          "position": 2,
          "name": "Business Tools",
          "item": "https://b2bnest.online/business-tools"
        }
      ]
    };

    // Service schema for the platform
    const serviceSchema = {
      "@context": "https://schema.org",
      "@type": "Service",
      "name": "Affordable Business Tools Platform",
      "description": "All-in-one business workspace for entrepreneurs and small businesses: a 14-day free trial of all features, then a paid plan",
      "provider": {
        "@type": "Organization",
        "name": "B2BNest"
      },
      "areaServed": "Worldwide",
      "availableChannel": {
        "@type": "ServiceChannel",
        "serviceUrl": "https://b2bnest.online/",
        "serviceSmsNumber": null,
        "servicePhone": null
      },
      "category": "Business Software Services",
      "offers": {
        "@type": "Offer",
        "priceCurrency": "GBP",
        "price": String(PLANS[0].monthly),
        "description": `Plans from £${PLANS[0].monthly} a month. The full workspace has a 14-day free trial, then you choose a paid plan`
      }
    };

    // The homepage FAQ, word for word from the visible accordion (src/lib/homepage.ts HOME_FAQ).
    const faqSchema = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      "mainEntity": HOME_FAQ.map((f) => ({
        "@type": "Question",
        "name": f.q,
        "acceptedAnswer": { "@type": "Answer", "text": f.a },
      })),
    };

    // Create and inject schema scripts
    const schemas = [productCatalogSchema, breadcrumbSchema, serviceSchema, ...(page === 'home' ? [faqSchema] : [])];
    
    schemas.forEach((schema, index) => {
      const script = document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-seo-schema', 'true');
      script.textContent = JSON.stringify(schema);
      document.head.appendChild(script);
    });

    // Cleanup function to remove scripts when component unmounts
    return () => {
      const schemaScripts = document.querySelectorAll('script[data-seo-schema]');
      schemaScripts.forEach(script => script.remove());
    };
  }, [page]);

  return null;
};

export default AdvancedSEOSchema;