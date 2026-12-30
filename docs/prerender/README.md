# Build-time prerender of `/` and `/pricing`

Search engines and AI crawlers that do not run JavaScript used to get only the short static fallback in `index.html`.
The build now writes the real signed-out page, in pounds, into the HTML of the home page and the pricing page.

## What the build does

`npm run build` is `vite build && node scripts/prerender.mjs` (then `postbuild` runs `scripts/check-build-env.mjs` as before).

`scripts/prerender.mjs`:

1. builds `src/prerender/entry.tsx` for Node (`vite build --ssr`, into `node_modules/.cache`, removed afterwards);
2. renders each page in `PRERENDER_PAGES` with `react-dom/server`, inside the same providers and layout as `src/App.tsx`,
   for a signed-out visitor, in pounds;
3. puts the page into `dist/index.html` as Vite built it: the HTML inside `#root`, plus the page's own title,
   description, canonical URL, Open Graph and Twitter tags, and its JSON-LD;
4. writes:

| Page | Files |
| --- | --- |
| `/` | `dist/index.html` |
| `/pricing` | `dist/pricing.html` and `dist/pricing/index.html` (the same file, so it works whichever the host serves) |

No browser, no network, no secrets. It adds about 3 seconds to the build.

### It never fails the build

On any error it prints a boxed `prerender: WARNING, skipped` with the reason, writes nothing, and the build finishes with
the normal single-page app (the static fallback in `index.html` still applies). `src/test/prerender.test.ts` is what
catches regressions: it runs the same build and render in a plain Node process and fails if `/` or `/pricing` lose
their H1, the three plan names and £ prices, their head tags, or JSON-LD that matches the page.

## Where the content comes from

- **Prices:** `src/lib/plans.ts`, through the same components the browser renders. Nothing is typed by hand.
- **Head tags:** `src/lib/pageSeo.ts` (`HOME_SEO`, `PRICING_SEO`) through `src/lib/seoTags.ts`, the same function
  `SEOHead` uses in the browser.
- **JSON-LD:** `src/lib/seoSchemas.ts`. On `/` it is what `AdvancedSEOSchema` already adds in the browser. On
  `/pricing` it is a Product with a monthly and an annual offer per plan from `plans.ts`, in GBP only, and an FAQPage
  read word for word from the rendered FAQ.
- **Currency:** `initialCurrency()` in `src/lib/pricingCurrency.ts` returns pounds when there is no `window`, so the
  prerender is in pounds. In the browser nothing changes: a saved choice, then the browser language, as before.
- **Home FAQ:** in the prerender only, the closed answers are kept in the HTML as closed, hidden panels (as a visitor
  first sees them). In the browser the accordion is unchanged.

## How the app takes over

`src/main.tsx` still uses `createRoot().render()`, which replaces the static HTML (no hydration, so a small difference
can never cause a hydration error). Before the first render it loads the lazy parts of the page being opened
(`src/lib/prerenderedRoutes.ts`, `preloadablePage` in `src/lib/lazyPage.ts`), so the static page is swapped for the same
content in one step, with no loading screen in between. Signed-in visitors get the app as before.

`dist/index.html` is also what the host serves for every other route of the single-page app. On any path but `/`,
`public/prerender-guard.js` (a file, because the CSP does not allow inline scripts) hides the home content and removes
the home page's JSON-LD while the app loads the real page.

## Adding another page

Add it to `PRERENDER_PAGES` in `src/prerender/entry.tsx`, with both `name.html` and `name/index.html`, its SEO object
and its JSON-LD; add its lazy parts to `src/lib/prerenderedRoutes.ts`; and add it to `src/test/prerender.test.ts`.
The page must render for a signed-out visitor without `window` during render (read browser APIs in effects).

## Checking after publishing

```sh
curl -s https://www.b2bnest.online/ | grep -o '<h1[^>]*>[^<]*</h1>'
curl -s https://www.b2bnest.online/pricing | grep -o '£[0-9]*' | sort -u
curl -s https://www.b2bnest.online/pricing | grep -c 'data-prerendered="/pricing"'
curl -s https://www.b2bnest.online/pricing | grep -o '<title>[^<]*</title>'
curl -sI https://www.b2bnest.online/pricing | head -1
```

The third command prints `1` when `/pricing` is served from the prerendered file; `0` means the host served the home
page as the single-page fallback, so check which of `pricing.html` or `pricing/index.html` the host uses. The last
command should show `200`, not a redirect.

If the host builds with plain `vite build` instead of `npm run build`, the prerender does not run and the site is the
normal single-page app, as before.
