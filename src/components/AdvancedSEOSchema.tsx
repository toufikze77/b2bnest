import { useEffect } from 'react';
import { advancedSeoSchemas, type SeoSchemaPage } from '@/lib/seoSchemas';

interface AdvancedSEOSchemaProps {
  page?: SeoSchemaPage;
}

// The schemas themselves come from src/lib/seoSchemas.ts, which the build-time prerender also writes into the static
// HTML (marked data-seo-schema, so this component replaces them instead of adding duplicates).
const AdvancedSEOSchema = ({ page = 'home' }: AdvancedSEOSchemaProps) => {
  useEffect(() => {
    // Remove existing schema scripts to avoid duplicates
    const existingScripts = document.querySelectorAll('script[type="application/ld+json"][data-seo-schema]');
    existingScripts.forEach(script => script.remove());

    // Create and inject schema scripts
    advancedSeoSchemas(page).forEach((schema) => {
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
