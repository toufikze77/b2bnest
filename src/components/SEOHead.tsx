import { useEffect } from 'react';
import { seoTags, type MetaTag, type SeoProps } from '@/lib/seoTags';

interface SEOHeadProps extends SeoProps {
  schemaMarkup?: any;
}

// The tags themselves come from src/lib/seoTags.ts, which the build-time prerender also uses for the static HTML.
const SEOHead = ({
  title,
  description,
  keywords,
  canonical,
  canonicalUrl,
  ogImage,
  ogType,
  ogTitle,
  ogDescription,
  noIndex = false,
  schemaMarkup
}: SEOHeadProps) => {
  useEffect(() => {
    const tags = seoTags({ title, description, keywords, canonical, canonicalUrl, ogImage, ogType, ogTitle, ogDescription, noIndex }, window.location.pathname);

    // Update document title
    document.title = tags.title;

    // Update meta tags
    const updateMetaTag = ({ attr, key, content }: MetaTag) => {
      let meta = document.querySelector(`meta[${attr}="${key}"]`);
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute(attr, key);
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', content);
    };

    // Basic, Open Graph and Twitter tags
    tags.metas.forEach(updateMetaTag);

    // Canonical / social URL — always self-referencing for the current route
    let link = document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      document.head.appendChild(link);
    }
    link.setAttribute('href', tags.canonical);

    // Schema markup
    if (schemaMarkup) {
      let script = document.querySelector('script[type="application/ld+json"]');
      if (!script) {
        script = document.createElement('script');
        script.setAttribute('type', 'application/ld+json');
        document.head.appendChild(script);
      }
      script.textContent = JSON.stringify(schemaMarkup);
    }

    // Open Graph / Twitter URLs mirror the canonical so previews attribute
    // each route to itself instead of the homepage
    tags.urlMetas.forEach(updateMetaTag);
  }, [title, description, keywords, canonical, canonicalUrl, ogImage, ogType, ogTitle, ogDescription, noIndex, schemaMarkup]);

  return null;
};

export default SEOHead;
