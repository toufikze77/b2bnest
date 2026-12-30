/**
 * Build-time prerender of the public pages (docs/prerender/README.md). scripts/prerender.mjs builds this file for Node
 * with `vite build --ssr`, then calls prerender() with the built dist/index.html.
 *
 * Each page is rendered with react-dom/server for a signed-out visitor in pounds: the same providers, Layout and page
 * component as the app (src/App.tsx), with a static router. Nothing runs in effects, so there is no Supabase call and
 * no browser API. The app then REPLACES this HTML (src/main.tsx uses createRoot().render, not hydrateRoot), so a
 * signed-in visitor, a US or EU visitor (Pricing opens in $ or €) or a dark-theme visitor gets the normal app.
 */
import { Writable } from 'node:stream';
import type { ReactElement } from 'react';
import { renderToPipeableStream } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/hooks/useAuth';
import { DemoModeProvider } from '@/contexts/DemoModeContext';
import { AssuranceProvider } from '@/components/twoStep/AssuranceProvider';
import TwoStepGate from '@/components/twoStep/TwoStepGate';
import { UserSettingsProvider } from '@/hooks/useUserSettings';
import { OrganizationProvider } from '@/contexts/OrganizationContext';
import { RegionProvider } from '@/hooks/useRegion';
import { ThemeProvider } from '@/contexts/ThemeContext';
import Layout from '@/components/Layout';
import PaywallGate from '@/components/access/PaywallGate';
import Index from '@/pages/Index';
import { PricingPage, preloadPrerendered } from '@/lib/prerenderedRoutes';
import { HOME_SEO, PRICING_SEO } from '@/lib/pageSeo';
import { seoTags, type MetaTag, type SeoProps } from '@/lib/seoTags';
import { advancedSeoSchemas, pricingSchemas, type FaqItem, type JsonLd } from '@/lib/seoSchemas';

export interface PrerenderPage {
  /** The route, e.g. "/pricing". */
  path: string;
  /** Files to write in dist/, e.g. ["pricing.html", "pricing/index.html"]. */
  files: string[];
  html: string;
}

interface PageDef {
  path: string;
  files: string[];
  element: () => ReactElement;
  seo: SeoProps;
  schemas: (bodyHtml: string) => JsonLd[];
}

export const PRERENDER_PAGES: readonly PageDef[] = [
  { path: '/', files: ['index.html'], element: () => <Index />, seo: HOME_SEO, schemas: () => advancedSeoSchemas('home') },
  {
    path: '/pricing',
    files: ['pricing.html', 'pricing/index.html'],
    element: () => <PricingPage />,
    seo: PRICING_SEO,
    schemas: (body) => pricingSchemas(pricingFaqFromHtml(body)),
  },
];

/** The page as the app renders it for a signed-out visitor (App.tsx's providers, with a static router). */
export function renderRoute(path: string, element: ReactElement, timeoutMs = 20_000): Promise<string> {
  const tree = (
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <DemoModeProvider>
          <AssuranceProvider>
            <OrganizationProvider>
              <RegionProvider>
                <UserSettingsProvider>
                  <ThemeProvider>
                    <StaticRouter location={path}>
                      <TwoStepGate>
                        <Layout>
                          <PaywallGate>{element}</PaywallGate>
                        </Layout>
                      </TwoStepGate>
                    </StaticRouter>
                  </ThemeProvider>
                </UserSettingsProvider>
              </RegionProvider>
            </OrganizationProvider>
          </AssuranceProvider>
        </DemoModeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
  return new Promise((resolve, reject) => {
    let html = '';
    let failed: unknown = null;
    const timer = setTimeout(() => { stream.abort(); reject(new Error(`prerender of ${path} timed out after ${timeoutMs} ms`)); }, timeoutMs);
    const stream = renderToPipeableStream(tree, {
      // Wait for everything, lazy sections included, so the HTML is complete.
      onAllReady() {
        if (failed) { clearTimeout(timer); reject(failed); return; }
        stream.pipe(new Writable({
          write(chunk, _enc, cb) { html += chunk.toString(); cb(); },
          final(cb) { clearTimeout(timer); resolve(html); cb(); },
        }));
      },
      onShellError(error) { clearTimeout(timer); reject(error); },
      // An error inside a Suspense boundary would leave the client-only fallback in the HTML: treat it as a failure.
      onError(error) { failed = error; },
    });
  });
}

const decodeEntities = (s: string) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&');
const textOf = (html: string) => decodeEntities(html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

/** The Pricing page FAQ, word for word from the rendered HTML (question h4, answer p). */
export function pricingFaqFromHtml(body: string): FaqItem[] {
  const start = body.indexOf('Frequently Asked Questions');
  if (start < 0) throw new Error('prerender: the Pricing FAQ heading was not found');
  const faq = [...body.slice(start).matchAll(/<h4[^>]*>([\s\S]*?)<\/h4>\s*<p[^>]*>([\s\S]*?)<\/p>/g)]
    .map((m) => ({ q: textOf(m[1]), a: textOf(m[2]) }));
  if (faq.length === 0) throw new Error('prerender: no Pricing FAQ entries were found');
  return faq;
}

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** JSON inside <script>: no "</script>" or HTML comment can end it early. */
const jsonForScript = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');

function setMeta(head: string, { attr, key, content }: MetaTag): string {
  // index.html uses name="twitter:…" where SEOHead uses property="…": update whichever is there, else add one.
  const re = new RegExp(`<meta\\s+(?:name|property)="${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s+content="[^"]*"\\s*/?>`, 'g');
  const tag = `<meta ${attr}="${key}" content="${escapeAttr(content)}">`;
  return re.test(head) ? head.replace(re, tag) : head.replace('</head>', `    ${tag}\n</head>`);
}

/**
 * The template (dist/index.html) with this page's title, meta tags, canonical URL and JSON-LD in the head, and the
 * rendered page inside <div id="root">.
 */
export function assemblePage(template: string, path: string, bodyHtml: string, seo: SeoProps, schemas: JsonLd[]): string {
  if (template.includes('data-prerendered=')) throw new Error('prerender: dist/index.html is already prerendered; run vite build first');
  const headEnd = template.indexOf('</head>');
  const rootStart = template.indexOf('<div id="root">');
  const bodyEnd = template.lastIndexOf('</body>');
  const rootEnd = template.lastIndexOf('</div>', bodyEnd);
  if (headEnd < 0 || rootStart < 0 || bodyEnd < 0 || rootEnd < rootStart) throw new Error('prerender: dist/index.html has no <head> or <div id="root">');

  const tags = seoTags(seo, path);
  let head = template.slice(0, headEnd + '</head>'.length);
  head = head.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeText(tags.title)}</title>`);
  head = setMeta(head, { attr: 'name', key: 'title', content: tags.title });
  for (const m of [...tags.metas, ...tags.urlMetas]) head = setMeta(head, m);
  head = head.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${escapeAttr(tags.canonical)}">`);
  head = head.replace(/<link rel="alternate" href="[^"]*" hreflang="(en|x-default)">/g, (_m, lang) => `<link rel="alternate" href="${escapeAttr(tags.canonical)}" hreflang="${lang}">`);
  const ld = schemas.map((s) => `    <script type="application/ld+json" data-seo-schema="true">${jsonForScript(s)}</script>`).join('\n');
  // On the root page only: /prerender-guard.js marks any other URL (the same file is the single-page app fallback for
  // every route), so the home page content is not shown, even briefly, while the app loads another page.
  const guard = path === '/'
    ? '    <style>.b2b-other-route [data-prerendered="/"]{display:none}</style>\n    <script src="/prerender-guard.js"></script>\n'
    : '';
  head = head.replace('</head>', `${ld}\n${guard}</head>`);

  const root = `<div id="root"><div data-prerendered="${escapeAttr(path)}">${bodyHtml}</div></div>`;
  return head + template.slice(headEnd + '</head>'.length, rootStart) + root + template.slice(rootEnd + '</div>'.length);
}

/** Every prerendered page, assembled from the built dist/index.html. Throws if any page fails: nothing is half-done. */
export async function prerender(template: string): Promise<PrerenderPage[]> {
  const pages: PrerenderPage[] = [];
  for (const p of PRERENDER_PAGES) {
    // The same lazy parts the browser loads before its first render (src/main.tsx), so both render the same tree.
    await preloadPrerendered(p.path);
    const body = await renderRoute(p.path, p.element());
    pages.push({ path: p.path, files: p.files, html: assemblePage(template, p.path, body, p.seo, p.schemas(body)) });
  }
  return pages;
}
