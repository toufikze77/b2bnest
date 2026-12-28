import { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InvoicePreview, PipelinePreview, ProjectCardPreview } from '@/components/home/Previews';
import { RealShot } from '@/components/home/RealShot';
import { HERO_H1, HERO_SUB, SIGN_UP_PATH, TRIAL_CTA, TRUST_CHIPS } from '@/lib/homepage';
import { heroShots, PRODUCT_SHOTS, type ProductShot } from '@/lib/productShots';

// The homepage hero: one promise, one action. Privacy and Terms links live in the footer (real links, reachable without
// signing in); the tool search lives on /business-tools. The ref lets the page show the mobile CTA bar once the hero
// has scrolled out of view.
const HeroSection = forwardRef<HTMLElement, { shots?: ProductShot[] }>(({ shots = PRODUCT_SHOTS }, ref) => {
  const real = heroShots(shots);
  return (
  <section ref={ref} aria-labelledby="home-hero" className="relative overflow-hidden px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:px-8">
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-gradient-to-b from-primary/10 via-primary/5 to-transparent" />
    <div className="mx-auto grid max-w-[1200px] items-center gap-12 lg:grid-cols-12">
      <div className="lg:col-span-6">
        <h1 id="home-hero" className="text-balance text-4xl font-bold tracking-tight text-foreground sm:text-5xl lg:text-[3.5rem] lg:leading-[1.05]">
          {HERO_H1}
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground sm:text-xl">{HERO_SUB}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button asChild size="lg" className="h-12 px-7 text-base shadow-sm">
            <Link to={SIGN_UP_PATH}>{TRIAL_CTA}</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-12 px-7 text-base">
            <Link to="/pricing">See pricing</Link>
          </Button>
        </div>
        <ul aria-label="At a glance" className="mt-6 flex flex-wrap gap-2">
          {TRUST_CHIPS.map((c) => (
            <li key={c} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-sm text-foreground">
              <Check className="h-4 w-4 text-primary" aria-hidden="true" />{c}
            </li>
          ))}
        </ul>
      </div>

      {real ? (
        // Real CRM and invoice screens (both exist). The project card is real too if projects.png exists, otherwise it
        // stays a separate sample-data card with its own label: a real shot never carries that label.
        // Full app screens are nearly square, so the two smaller ones overlap the lower part of the CRM screen rather
        // than stack below it (stacked, the hero grew about three screens tall and pushed the headline down).
        <div className="relative pb-[22%] lg:col-span-6" aria-label="Product preview" role="group">
          <RealShot shot={real.crm} priority className="relative z-0 ml-auto w-[92%]" />
          <div className="absolute bottom-0 left-0 z-10 w-[56%]">
            <RealShot shot={real.invoices} />
          </div>
          <div className="absolute -bottom-[4%] right-0 z-20 hidden w-[44%] sm:block">
            {real.projects ? <RealShot shot={real.projects} /> : <ProjectCardPreview />}
          </div>
        </div>
      ) : (
        // Layered sample-data preview. Fixed heights keep the layout stable while it loads.
        <div className="relative lg:col-span-6" aria-label="Product preview with sample data" role="group">
          <PipelinePreview className="relative z-0" />
          <div className="relative z-10 -mt-6 ml-auto w-[88%] sm:-mt-10 sm:w-[70%]">
            <InvoicePreview />
          </div>
          <div className="relative z-20 -mt-10 hidden w-[62%] sm:block">
            <ProjectCardPreview />
          </div>
        </div>
      )}
    </div>
  </section>
  );
});
HeroSection.displayName = 'HeroSection';

export default HeroSection;
