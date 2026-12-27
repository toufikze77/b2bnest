import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/**
 * The catch-all page (App.tsx `path="*"`), shown inside Layout under the header. The message sits near the top of the
 * page (not centred in a full-screen box), so it is visible on a short laptop window and on a phone without scrolling;
 * the old version started about 470px down and looked like an empty page.
 */
const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    // Static hosting returns 200 for every path; tell crawlers not to index missing/retired URLs.
    document.title = "Page not found | B2BNest";
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    meta.setAttribute("data-notfound", "true");
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [location.pathname]);

  return (
    <section aria-labelledby="not-found-title" className="bg-background px-4 py-16 sm:py-24">
      <div className="mx-auto max-w-xl text-center">
        <p className="text-sm font-semibold text-primary">404</p>
        <h1 id="not-found-title" className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Page not found</h1>
        <p className="mt-4 text-base text-muted-foreground">
          We couldn&apos;t find the page you were looking for. It may have moved, or the link may be wrong.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button asChild><Link to="/">Go to the homepage</Link></Button>
          <Button asChild variant="outline"><Link to="/pricing">See pricing</Link></Button>
        </div>
      </div>
    </section>
  );
};

export default NotFound;
