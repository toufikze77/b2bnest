/**
 * Structured data (JSON-LD) as plain objects. AdvancedSEOSchema injects them in the browser, and the build-time
 * prerender (src/prerender/entry.tsx) writes the same objects into the static HTML. Prices come from the plan catalogue
 * (src/lib/plans.ts) and are in pounds (GBP) only, as a signed-out visitor first sees them.
 */
import { PLANS, limitText } from '@/lib/plans';
import { HOME_FAQ } from '@/lib/homepage';
import { SITE_URL } from '@/lib/seoTags';

export type SeoSchemaPage = 'home' | 'business-tools' | 'pricing' | 'about';
export type JsonLd = Record<string, unknown>;
export interface FaqItem { q: string; a: string }

/** The schemas AdvancedSEOSchema adds for a page (unchanged from the component's own list). */
export function advancedSeoSchemas(page: SeoSchemaPage = 'home'): JsonLd[] {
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
  const faqSchema = faqPageSchema(HOME_FAQ);

  return [productCatalogSchema, breadcrumbSchema, serviceSchema, ...(page === 'home' ? [faqSchema] : [])];
}

/** An FAQPage from question and answer pairs, word for word. */
export function faqPageSchema(faq: readonly FaqItem[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": faq.map((f) => ({
      "@type": "Question",
      "name": f.q,
      "acceptedAnswer": { "@type": "Answer", "text": f.a },
    })),
  };
}

/**
 * The Pricing page: the three plans with their monthly and annual prices in pounds, as shown on the page (monthly by
 * default, annual after the Annual billing switch), and its FAQ word for word as rendered.
 */
export function pricingSchemas(faq: readonly FaqItem[]): JsonLd[] {
  const url = `${SITE_URL}/pricing`;
  return [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      "name": "B2BNEST",
      "description": "One workspace for CRM, projects, quotes, invoices and finance. 14-day free trial, no card needed.",
      "brand": { "@type": "Brand", "name": "B2BNest" },
      "url": url,
      "offers": PLANS.flatMap((p) => ([
        { months: 1, price: p.monthly, label: 'monthly' },
        { months: 12, price: p.annual, label: 'annual' },
      ]).map((o) => ({
        "@type": "Offer",
        "name": `${p.name} (${o.label})`,
        "price": String(o.price),
        "priceCurrency": "GBP",
        "availability": "https://schema.org/InStock",
        "url": url,
        "priceSpecification": {
          "@type": "UnitPriceSpecification",
          "price": String(o.price),
          "priceCurrency": "GBP",
          "billingDuration": o.months,
          "unitCode": "MON",
        },
        "description": `${p.description}. ${limitText(p)}.`,
      }))),
    },
    faqPageSchema(faq),
  ];
}
