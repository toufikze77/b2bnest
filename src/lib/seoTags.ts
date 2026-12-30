/**
 * The head tags a page asks for (title, meta, canonical), as plain data. SEOHead applies them in the browser, and the
 * build-time prerender (src/prerender/entry.tsx) writes the same tags into the static HTML, so the two never differ.
 */
export interface SeoProps {
  title?: string;
  description?: string;
  keywords?: string;
  canonical?: string;
  canonicalUrl?: string;
  ogImage?: string;
  ogType?: string;
  ogTitle?: string;
  ogDescription?: string;
  noIndex?: boolean;
}

export interface MetaTag {
  /** `name="…"` or `property="…"`. */
  attr: 'name' | 'property';
  key: string;
  content: string;
}

export interface SeoTags {
  title: string;
  /** Applied before the canonical link. */
  metas: MetaTag[];
  canonical: string;
  /** og:url and twitter:url, which mirror the canonical. */
  urlMetas: MetaTag[];
}

export const SITE_URL = 'https://www.b2bnest.online';

export const SEO_DEFAULTS = {
  title: 'B2BNEST — Business Software for Small Businesses',
  description: 'CRM, projects, invoicing, finance and AI documents in one workspace. Every new account gets a 14-day free trial of all features; after 14 days you choose a plan.',
  keywords: 'business tools, CRM, project management, invoicing, small business software, business automation',
  ogImage: `${SITE_URL}/og-image.jpg`,
  ogType: 'website',
} as const;

/** The tags for these props on this path. The canonical is self-referencing unless the page names its own. */
export function seoTags(props: SeoProps, pathname: string): SeoTags {
  const title = props.title ?? SEO_DEFAULTS.title;
  const description = props.description ?? SEO_DEFAULTS.description;
  const keywords = props.keywords ?? SEO_DEFAULTS.keywords;
  const ogImage = props.ogImage ?? SEO_DEFAULTS.ogImage;
  const ogType = props.ogType ?? SEO_DEFAULTS.ogType;
  const routeUrl = `${SITE_URL}${pathname.replace(/\/+$/, '') || '/'}`;
  const canonical = props.canonicalUrl || props.canonical || routeUrl;
  return {
    title,
    metas: [
      { attr: 'name', key: 'description', content: description },
      { attr: 'name', key: 'keywords', content: keywords },
      { attr: 'name', key: 'robots', content: props.noIndex ? 'noindex, nofollow' : 'index, follow' },
      { attr: 'property', key: 'og:title', content: props.ogTitle || title },
      { attr: 'property', key: 'og:description', content: props.ogDescription || description },
      { attr: 'property', key: 'og:type', content: ogType },
      { attr: 'property', key: 'og:image', content: ogImage },
      { attr: 'property', key: 'twitter:title', content: props.ogTitle || title },
      { attr: 'property', key: 'twitter:description', content: props.ogDescription || description },
      { attr: 'property', key: 'twitter:image', content: ogImage },
    ],
    canonical,
    urlMetas: [
      { attr: 'property', key: 'og:url', content: canonical },
      { attr: 'property', key: 'twitter:url', content: canonical },
    ],
  };
}
