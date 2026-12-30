// The prerendered home page (dist/index.html) is also what the host serves for every other route of the single-page
// app. On any URL but "/", hide the home content while the app loads the real page, and drop the home page's
// structured data so the head is what it was before prerendering (see src/prerender/entry.tsx).
if (location.pathname !== '/') {
  document.documentElement.classList.add('b2b-other-route');
  document.querySelectorAll('script[data-seo-schema]').forEach(function (s) { s.remove(); });
}
