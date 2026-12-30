/**
 * The head tags of the prerendered public pages (src/prerender/entry.tsx), shared with the pages themselves so the
 * static HTML and the running app always say the same thing.
 */
import { HOME_DESCRIPTION, HOME_TITLE } from '@/lib/homepage';
import type { SeoProps } from '@/lib/seoTags';

export const HOME_SEO: SeoProps = {
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  canonicalUrl: 'https://www.b2bnest.online/',
};

export const PRICING_SEO: SeoProps = {
  title: 'Pricing — Affordable Business Tool Plans | B2BNest',
  description: 'Choose the right B2BNest plan for your business. Free tools, and paid plans from £19/month with CRM, projects, invoicing and AI.',
  canonicalUrl: 'https://www.b2bnest.online/pricing',
  ogTitle: 'B2BNest Pricing — Plans from £19/month',
  ogDescription: "Transparent pricing for B2BNest's all-in-one business platform. Free tools and paid plans starting at £19/month.",
};
