import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight, Calculator, Check, ClipboardList, QrCode, Target, Ticket, Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { PLANS, SEAT_LIMITS_NOTE } from '@/lib/plans';
import { HOME_PRICES_NOTE } from '@/lib/pricingCurrency';
import {
  AUDIENCES, AUDIENCE_ROUTES_LIVE, FEATURE_TABS, HOME_FAQ, HOW_IT_WORKS, QUICK_TOOLS, SECTORS, SIGN_UP_PATH,
  planAudience,
} from '@/lib/homepage';
import { cn } from '@/lib/utils';
import Reveal, { LIFT } from './Reveal';
import { FeaturePreview } from './Previews';
import { RealShot } from './RealShot';
import { PRODUCT_SHOTS, tabShots, type ProductShot } from '@/lib/productShots';

const WRAP = 'mx-auto max-w-[1200px]';
const SECTION = 'px-4 py-20 sm:px-6 lg:px-8';
const CARD = 'rounded-2xl border border-border bg-card shadow-sm';
/** Build-time prerender only (no window): closed FAQ panels are kept in the HTML, hidden, so their answers are there. */
const PRERENDER = typeof window === 'undefined';
const PRERENDER_CLOSED_PANEL = PRERENDER ? ({ forceMount: true, hidden: true } as const) : {};
/** Build-time prerender only: every feature tab panel is in the HTML, the inactive ones `hidden`, so crawlers get each
 * heading, bullet list and image alt text. In the browser the props are the same as before (only the active one). */
const prerenderTabPanel = (active: boolean) => (PRERENDER ? ({ forceMount: true, hidden: !active } as const) : {});
const LINK = 'font-medium text-primary underline underline-offset-4 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring';

const SectionHead = ({ id, eyebrow, title, intro, center, light }: {
  id: string; eyebrow: string; title: string; intro?: string; center?: boolean; light?: boolean;
}) => (
  <div className={cn('max-w-2xl', center && 'mx-auto text-center')}>
    <p className={cn('text-sm font-semibold uppercase tracking-wide', light ? 'text-brand-navy-muted' : 'text-primary')}>{eyebrow}</p>
    <h2 id={id} className={cn('mt-2 text-3xl font-bold tracking-tight sm:text-4xl', light ? 'text-brand-navy-foreground' : 'text-foreground')}>{title}</h2>
    {intro && <p className={cn('mt-3 text-lg', light ? 'text-brand-navy-muted' : 'text-muted-foreground')}>{intro}</p>}
  </div>
);

/** Feature showcase: Radix tabs (arrow keys move between tabs, Tab moves into the panel). */
/** Real shots (src/lib/productShots.ts) replace a tab's sample-data preview; tabs without one keep it. */
export const FeatureShowcase = ({ shots = PRODUCT_SHOTS }: { shots?: ProductShot[] } = {}) => (
  <section aria-labelledby="home-features" className={SECTION}>
    <Reveal className={WRAP}>
      <SectionHead id="home-features" eyebrow="What's inside" title="Everything a small business runs on" intro="One workspace for the work you do every week." />
      <Tabs defaultValue={FEATURE_TABS[0].id} className="mt-10">
        <TabsList aria-label="Features" className="flex h-auto w-full justify-start gap-1 overflow-x-auto rounded-xl bg-muted p-1">
          {FEATURE_TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id} className="shrink-0 rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">{t.label}</TabsTrigger>
          ))}
        </TabsList>
        {FEATURE_TABS.map((t) => {
          const real = tabShots(t.id, shots);
          // Two shots (quotes and invoices) get the full width: side by side on wide screens, stacked below that.
          const pair = real.length > 1;
          return (
          <TabsContent key={t.id} value={t.id} {...prerenderTabPanel(t.id === FEATURE_TABS[0].id)} className="mt-8">
            <div className={cn('grid items-center gap-10', !pair && 'lg:grid-cols-12')}>
              <div className={cn(!pair && 'lg:col-span-5')}>
                <h3 className="text-2xl font-semibold text-foreground">{t.heading}</h3>
                <ul className="mt-5 space-y-3">
                  {t.bullets.map((b) => (
                    <li key={b} className="flex gap-3 text-foreground">
                      <Check className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" /><span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {real.length === 0 ? (
                <div className="lg:col-span-7"><FeaturePreview kind={t.id} /></div>
              ) : (
                <div className={cn('grid gap-6', pair ? 'xl:grid-cols-2' : 'lg:col-span-7')}>
                  {real.map((s) => <RealShot key={s.id} shot={s} scroll showCaption={pair} />)}
                </div>
              )}
            </div>
          </TabsContent>
          );
        })}
      </Tabs>
    </Reveal>
  </section>
);

export const HowItWorks = () => (
  <section aria-labelledby="home-how" className={cn(SECTION, 'bg-muted/40')}>
    <Reveal className={WRAP}>
      <SectionHead id="home-how" eyebrow="How it works" title="From first enquiry to paid invoice" />
      <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {HOW_IT_WORKS.map((s, i) => (
          <li key={s.title} className={cn(CARD, LIFT, 'p-6')}>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground" aria-hidden="true">{i + 1}</span>
            <h3 className="mt-4 text-lg font-semibold text-foreground"><span className="sr-only">Step {i + 1}: </span>{s.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
          </li>
        ))}
      </ol>
    </Reveal>
  </section>
);

export const WhoItsFor = () => (
  <section aria-labelledby="home-who-for" className={SECTION}>
    <Reveal className={WRAP}>
      <SectionHead id="home-who-for" eyebrow="Who it's for" title="From one person to a team of a hundred" />
      <ul className="mt-10 grid gap-4 md:grid-cols-3">
        {AUDIENCES.map((a) => {
          const body: ReactNode = (
            <>
              <p className="text-sm font-medium text-primary">{a.plan.name} · £{a.plan.monthly} a month</p>
              <h3 className="mt-2 text-xl font-semibold text-foreground">{a.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{a.seats}</p>
              <p className="mt-4 text-foreground">{a.outcome}</p>
            </>
          );
          return (
            <li key={a.id} data-testid={`audience-${a.id}`} className={cn(CARD, LIFT, 'p-6')}>
              {AUDIENCE_ROUTES_LIVE
                ? <Link to={a.href} className="block focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring">{body}</Link>
                : body}
            </li>
          );
        })}
      </ul>
      <div className="mt-8 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Made for sectors such as:</span>
        <ul className="flex flex-wrap gap-2" aria-label="Example sectors">
          {SECTORS.map((s) => <li key={s} className="rounded-full border border-border bg-card px-3 py-1 text-sm text-foreground">{s}</li>)}
        </ul>
      </div>
    </Reveal>
  </section>
);

/** Three plans from PLANS (never retyped). The annual price is 10 x monthly (2 months free), as on /pricing. */
export const PricingStrip = () => {
  const [annual, setAnnual] = useState(false);
  return (
    <section aria-labelledby="home-prices" className={SECTION}>
      <Reveal className={WRAP}>
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <SectionHead id="home-prices" eyebrow="Pricing" title="Simple plans, one bill" intro="Every plan starts with a 14-day free trial. No card needed." />
          <label className="flex items-center gap-3 text-sm font-medium text-foreground">
            <span>Monthly</span>
            <Switch checked={annual} onCheckedChange={setAnnual} aria-label="Annual billing" />
            <span>Annual <span className="text-muted-foreground">(2 months free)</span></span>
          </label>
        </div>
        <ul className="mt-10 grid gap-4 md:grid-cols-3">
          {PLANS.map((p) => (
            <li key={p.id} data-testid={`plan-${p.id}`}
              className={cn(CARD, LIFT, 'relative flex flex-col p-7', p.popular && 'border-2 border-primary shadow-md')}>
              {p.popular && (
                <span className="absolute -top-3 left-7 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Recommended for teams</span>
              )}
              <h3 className="text-xl font-semibold text-foreground">{p.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{planAudience(p)}</p>
              <p className="mt-5 text-foreground">
                <span className="text-5xl font-bold tracking-tight" data-testid={`price-${p.id}`}>£{annual ? p.annual : p.monthly}</span>
                <span className="text-muted-foreground"> {annual ? 'a year' : 'a month'}</span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {annual ? `Same as £${p.monthly} a month for 10 months` : `or £${p.annual} a year, 2 months free`}
              </p>
              <dl className="mt-6 space-y-2 border-t border-border pt-5 text-sm">
                <div className="flex justify-between"><dt className="text-muted-foreground">Team members</dt><dd className="font-medium text-foreground" data-testid={`users-${p.id}`}>{p.users}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Admins</dt><dd className="font-medium text-foreground">{p.admins}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">AI credits a month</dt><dd className="font-medium text-foreground" data-testid={`credits-${p.id}`}>{p.aiCredits.toLocaleString('en-GB')}</dd></div>
              </dl>
              <Button asChild className="mt-7 h-11" variant={p.popular ? 'default' : 'outline'}>
                <Link to={SIGN_UP_PATH} aria-label={`Start free trial (${p.name})`}>Start free trial</Link>
              </Button>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm text-muted-foreground">
          {HOME_PRICES_NOTE} {SEAT_LIMITS_NOTE}{' '}
          <Link to="/pricing" className={LINK}>Compare plans in full</Link>
        </p>
      </Reveal>
    </section>
  );
};

const TOOL_ICONS = [QrCode, ArrowLeftRight, Calculator, Ticket, Target, ClipboardList];
export const QuickTools = () => (
  <section aria-labelledby="home-tools" className={cn(SECTION, 'bg-gradient-to-br from-brand-navy to-primary')}>
    <Reveal className={cn(WRAP, 'grid items-center gap-10 lg:grid-cols-12')}>
      <div className="lg:col-span-5">
        <SectionHead id="home-tools" eyebrow="Quick tools" title="Handy tools, no account needed" intro="Try a few small tools straight away, then start the trial when you're ready." light />
        <Button asChild variant="secondary" className="mt-6 h-11">
          <Link to="/business-tools"><Wrench className="h-4 w-4" aria-hidden="true" />Browse all tools</Link>
        </Button>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
        {QUICK_TOOLS.map((t, i) => {
          const Icon = TOOL_ICONS[i % TOOL_ICONS.length];
          return (
            <li key={t.id}>
              <Link to={`/business-tools?tool=${t.id}`}
                className="flex items-center gap-3 rounded-xl border border-brand-navy-foreground/20 bg-brand-navy-foreground/10 px-4 py-3 font-medium text-brand-navy-foreground hover:bg-brand-navy-foreground/20 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-navy-foreground">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{t.name}
              </Link>
            </li>
          );
        })}
      </ul>
    </Reveal>
  </section>
);

/** FAQ: Radix accordion (Enter or Space toggles, arrow keys move between questions). Same text as the JSON-LD. */
export const HomeFaq = () => (
  <section aria-labelledby="home-faq" className={SECTION}>
    <Reveal className="mx-auto max-w-3xl">
      <SectionHead id="home-faq" eyebrow="FAQ" title="Questions people ask" center />
      <Accordion type="single" collapsible className="mt-10">
        {HOME_FAQ.map((f, i) => (
          <AccordionItem key={f.q} value={`faq-${i}`}>
            <AccordionTrigger className="text-left text-base font-semibold">{f.q}</AccordionTrigger>
            {/* The build-time prerender (no window) keeps each closed answer in the HTML as a closed panel (hidden until its
                question is opened, as on the live page), so crawlers get the answers. In the browser the props are the
                same as before. */}
            <AccordionContent {...PRERENDER_CLOSED_PANEL} className="text-base text-muted-foreground"><p data-testid="faq-answer">{f.a}</p></AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </Reveal>
  </section>
);
