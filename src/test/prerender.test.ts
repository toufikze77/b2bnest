// @vitest-environment node
// The build-time prerender (scripts/prerender.mjs, docs/prerender/README.md): runs the same SSR build and render as the
// publish, in Node, and fails if / or /pricing lose their H1, the three plans and their £ prices, their own head tags
// or structured data that matches the page. The build itself never fails on a prerender error, so this is the guard.
import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { PLANS } from '@/lib/plans';
import { FEATURE_TABS, HERO_H1, HOME_FAQ } from '@/lib/homepage';
import { PRODUCT_SHOTS, tabShots } from '@/lib/productShots';
import { HERO_TABS } from '@/lib/heroPanel';
import { HOME_SEO, PRICING_SEO } from '@/lib/pageSeo';
import { seoTags } from '@/lib/seoTags';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

interface Page { path: string; files: string[]; html: string }
let pages: Page[] = [];
const page = (p: string) => pages.find((x) => x.path === p)!;

const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&');
const rootOf = (html: string) => html.slice(html.indexOf('<div id="root">'));
const visibleText = (html: string) =>
  decode(rootOf(html).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
const h1s = (html: string) => [...rootOf(html).matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => decode(m[1].replace(/<[^>]+>/g, '')).trim());
const jsonLd = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json" data-seo-schema="true">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const attr = (html: string, re: RegExp) => decode(html.match(re)?.[1] ?? '');
const offersOf = (ld: Record<string, unknown>[]) => ld.flatMap((s) => {
  const o = (s as { offers?: unknown }).offers;
  return Array.isArray(o) ? o : o ? [o] : [];
}) as Array<{ name?: string; price: string; priceCurrency: string }>;

// Rendered in a separate plain Node process, exactly as scripts/prerender.mjs runs during the build (vitest's own module
// loader would hide Node-only problems, such as a chunk loading a second copy of the entry).
beforeAll(async () => {
  const root = path.resolve(__dirname, '../..');
  const script = `
    import { readFileSync } from 'node:fs';
    import { renderPages } from './scripts/prerender-lib.mjs';
    const pages = await renderPages(readFileSync('index.html', 'utf8'), { cacheDir: 'node_modules/.cache/b2bnest-prerender-test' });
    // Exit only once stdout has flushed: a pipe is asynchronous, and exiting earlier cuts the output short.
    process.stdout.write(JSON.stringify(pages), () => process.exit(0));`;
  const { stdout } = await promisify(execFile)(process.execPath, ['--input-type=module', '-e', script], { cwd: root, maxBuffer: 64 * 1024 * 1024, env: process.env });
  pages = JSON.parse(stdout);
}, 120_000);

describe('prerendered pages', () => {
  it('renders / and /pricing, and writes /pricing both as pricing.html and pricing/index.html', () => {
    expect(pages.map((p) => [p.path, p.files])).toEqual([['/', ['index.html']], ['/pricing', ['pricing.html', 'pricing/index.html']]]);
  });

  it.each(['/', '/pricing'])('%s: the real page inside #root, complete (no loading placeholder), React still loads', (p) => {
    const html = page(p).html;
    expect(html).toContain(`<div id="root"><div data-prerendered="${p}">`);
    expect(rootOf(html)).not.toMatch(/aria-busy="true"|data-testid="layout-loading"|data-testid="two-step-checking"/);
    expect(html).toMatch(/<script type="module"[^>]*src="\/src\/main\.tsx"/); // the app script from the template is kept
    expect(visibleText(html)).toMatch(/Pricing/); // the header and footer links are there
  });

  it('/: the hero H1 and every plan with its monthly price in pounds, from src/lib/plans.ts', () => {
    const html = page('/').html;
    expect(h1s(html)).toEqual([HERO_H1]);
    const text = visibleText(html);
    for (const p of PLANS) {
      expect(text).toContain(p.name);
      expect(text).toContain(`£${p.monthly}`);
    }
  });

  it('/: the hero has its headline in the site font, the still CRM panel with its tabs, the whole AI Studio question and answer, and no motion or dialog', () => {
    const html = rootOf(page('/').html);
    const hero = html.slice(html.indexOf('aria-labelledby="home-hero"'), html.indexOf('</section>', html.indexOf('aria-labelledby="home-hero"')));
    expect(hero).toMatch(/<h1 id="home-hero" class="[^"]*font-sans/);
    expect(html).not.toMatch(/font-display|DM Serif/);
    for (const t of HERO_TABS) expect(hero).toMatch(new RegExp(`role="tab"[^>]*>${t.label}</button>`));
    expect(hero).toMatch(/id="hero-tab-crm"[^>]*aria-selected="true"|aria-selected="true"[^>]*id="hero-tab-crm"/);
    const text = decode(hero.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
    expect(text).toContain(HERO_TABS[0].value);
    for (const r of HERO_TABS[0].rows) expect(text).toContain(r.name);
    expect(text).toContain('AI Studio');
    expect(text).toContain('Business Advisor');
    expect(text).toContain('Sample question and answer');
    expect(decode(hero)).toContain(HERO_TABS[0].advisor.question);
    expect(decode(hero)).toContain(HERO_TABS[0].advisor.answer); // the whole answer, not the first letters of the typing
    expect(text).toContain('General advice. Does not read your data.');
    expect(text).toContain('Sample data');
    // Still on the server: no progress line, no screenshot, no dialog.
    expect(hero).not.toMatch(/data-testid="hero-progress"/);
    // Decorative layers may be in the HTML but are aria-hidden, and their text matches the panel's sample data.
    for (const id of ['hero-backdrop', 'hero-chip-layer', 'hero-satellite-invoice', 'hero-satellite-projects']) {
      expect(hero).toMatch(new RegExp(`aria-hidden="true"[^>]*data-testid="${id}"|data-testid="${id}"[^>]*aria-hidden="true"`));
    }
    expect(text).toContain('Quote sent'); // the CRM tab's chip, still on the server
    expect(text).not.toMatch(/Nest AI/);
    expect(hero).not.toMatch(/<img /);
    expect(html).not.toMatch(/role="dialog"/);
  });

  it('/pricing: the H1, every plan with its monthly price in pounds, and the switch on £ GBP (a signed-out visitor in pounds)', () => {
    const html = page('/pricing').html;
    expect(h1s(html)).toEqual(['Choose the Right Plan for Your Business']);
    const text = visibleText(html);
    for (const p of PLANS) {
      expect(text).toContain(p.name);
      expect(text).toContain(`£${p.monthly}`);
    }
    expect(html).toMatch(/role="radio" aria-checked="true"[^>]*>£ GBP|aria-checked="true"[^>]*role="radio"[^>]*>£ GBP/);
    // The plan cards are in pounds, not dollars or euros (those appear only in the visible currency FAQ answer).
    for (const p of PLANS) expect(text).not.toContain(`$${p.usdMonthly} /`);
  });

  it.each([['/', HOME_SEO], ['/pricing', PRICING_SEO]] as const)('%s: its own title, description, canonical and social URLs', (p, seo) => {
    const html = page(p).html;
    const tags = seoTags(seo, p);
    expect(attr(html, /<title>([^<]*)<\/title>/)).toBe(tags.title);
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(attr(html, /<meta name="description" content="([^"]*)">/)).toBe(tags.metas.find((m) => m.key === 'description')!.content);
    expect(attr(html, /<link rel="canonical" href="([^"]*)">/)).toBe(tags.canonical);
    expect(html.match(/rel="canonical"/g)).toHaveLength(1);
    expect(attr(html, /<meta property="og:url" content="([^"]*)">/)).toBe(tags.canonical);
    expect(attr(html, /<meta (?:name|property)="og:title" content="([^"]*)">/)).toBe(seo.ogTitle ?? tags.title);
    for (const lang of ['en', 'x-default']) expect(html).toContain(`<link rel="alternate" href="${tags.canonical}" hreflang="${lang}">`);
  });

  it('structured data: prices only in pounds and exactly the catalogue amounts', () => {
    for (const p of pages) {
      const offers = offersOf(jsonLd(p.html));
      expect(offers.length).toBeGreaterThan(0);
      for (const o of offers) expect(o.priceCurrency, `${p.path} ${o.name}`).toBe('GBP');
    }
    const pricingOffers = offersOf(jsonLd(page('/pricing').html)).map((o) => [o.name, o.price]);
    expect(pricingOffers).toEqual(PLANS.flatMap((p) => [[`${p.name} (monthly)`, String(p.monthly)], [`${p.name} (annual)`, String(p.annual)]]));
    const homeOffers = offersOf(jsonLd(page('/').html)).filter((o) => PLANS.some((p) => p.name === o.name)).map((o) => [o.name, o.price]);
    expect(homeOffers).toEqual(PLANS.map((p) => [p.name, String(p.monthly)]));
  });

  it('structured data: each FAQ matches the visible FAQ word for word', () => {
    const faqOf = (html: string) => jsonLd(html).find((s) => s['@type'] === 'FAQPage')!.mainEntity as Array<{ name: string; acceptedAnswer: { text: string } }>;
    const home = faqOf(page('/').html);
    expect(home.map((q) => [q.name, q.acceptedAnswer.text])).toEqual(HOME_FAQ.map((f) => [f.q, f.a]));
    for (const [p, faq] of [['/', home], ['/pricing', faqOf(page('/pricing').html)]] as const) {
      const text = visibleText(page(p).html);
      expect(faq.length).toBeGreaterThan(3);
      for (const q of faq) {
        expect(text, p).toContain(q.name);
        expect(text, p).toContain(q.acceptedAnswer.text);
      }
    }
  });

  it('/: the FAQ answers are in the HTML but collapsed, as a visitor first sees them (hidden until a question is opened)', () => {
    const html = page('/').html;
    const panels = [...html.matchAll(/<div ([^>]*)><div[^>]*><p data-testid="faq-answer">([\s\S]*?)<\/p>/g)];
    expect(panels.map((m) => decode(m[2]))).toEqual(HOME_FAQ.map((f) => f.a));
    for (const m of panels) expect(m[1]).toMatch(/data-state="closed"[^>]* hidden=""/);
  });

  it('/: every feature tab panel is in the HTML with its heading, bullets and image alt text; only the first is visible', () => {
    const root = rootOf(page('/').html);
    const starts = [...root.matchAll(/<div data-state="(active|inactive)"[^>]*role="tabpanel"[^>]*>/g)];
    expect(starts).toHaveLength(FEATURE_TABS.length);
    starts.forEach((m, i) => {
      const t = FEATURE_TABS[i];
      const panel = decode(root.slice(m.index!, starts[i + 1]?.index ?? root.indexOf('</section>', m.index!)));
      expect(m[1]).toBe(i === 0 ? 'active' : 'inactive');
      if (i === 0) expect(m[0]).not.toContain('hidden=""');
      else expect(m[0]).toContain('hidden=""');
      expect(panel).toContain(`>${t.heading}</h3>`);
      for (const b of t.bullets) expect(panel).toContain(b);
      for (const shot of tabShots(t.id, PRODUCT_SHOTS)) expect(panel).toContain(`alt="${shot.alt}"`);
    });
  });

  it('/: the footer page links are real links, and there are no links to competitors or third-party sources', () => {
    const root = rootOf(page('/').html);
    const footer = root.slice(root.indexOf('<footer'));
    for (const [name, href] of [
      ['Business Tools', '/business-tools'], ['AI Studio', '/ai-studio'], ['Pricing', '/pricing'],
      ['Help Center', '/help'], ['Contact Us', '/contact'], ['Knowledge Base', '/knowledge-base'],
      ['About Us', '/about'], ['Business Resources', '/business-resources'], ['Blog', '/blog'],
    ]) expect(footer).toMatch(new RegExp(`<a [^>]*href="${href}"[^>]*>${name}</a>`));
    const external = [...root.matchAll(/href="(https?:\/\/[^"]+)"/g)].map((m) => new URL(m[1]).hostname);
    expect([...new Set(external)].sort()).toEqual(['twitter.com', 'www.linkedin.com']);
    expect(visibleText(page('/').html)).toContain("Zoho One's $37 is its first-year rate.");
  });

  it('/: the wordmark images are 197x32 (the 3741:608 ratio)', () => {
    const imgs = [...rootOf(page('/').html).matchAll(/<img src="\/brand\/svg\/b2bnest-wordmark-[a-z]+\.svg"[^>]*>/g)].map((m) => m[0]);
    expect(imgs).toHaveLength(2);
    for (const img of imgs) expect(img).toMatch(/width="197" height="32"/);
  });

  it('only the root page carries the route guard (it is also the fallback for every other route)', () => {
    expect(page('/').html).toContain('<script src="/prerender-guard.js"></script>');
    expect(page('/').html).toContain('.b2b-other-route [data-prerendered="/"]{display:none}');
    expect(page('/pricing').html).not.toContain('prerender-guard');
    const guard = fs.readFileSync(path.resolve(__dirname, '../../public/prerender-guard.js'), 'utf8');
    expect(guard).toContain("location.pathname !== '/'");
  });
});
