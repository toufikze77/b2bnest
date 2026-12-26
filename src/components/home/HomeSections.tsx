import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, FileText, FolderKanban, Users, Workflow } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { PLANS, SEAT_LIMITS_NOTE } from '@/lib/plans';
import { OPERATOR, OPERATOR_NAME_AND_NUMBER } from '@/lib/operator';
import { SIGN_UP_PATH, planAudience } from '@/lib/homepage';

const H2 = 'text-3xl font-bold text-foreground';
const SECTION = 'px-4 py-16 sm:px-6 lg:px-8';

/** Lead, quote, project, invoice: only steps the product does today (docs/homepage-rebuild/README.md). */
const HOW_IT_WORKS = [
  { title: 'Lead', text: 'Add the lead to your CRM and move the deal through your pipeline.' },
  { title: 'Quote', text: 'Send a quote with your company details and VAT number, as a PDF or by email.' },
  { title: 'Project', text: 'Plan the work as a project with tasks and due dates for your team.' },
  { title: 'Invoice', text: 'Send the invoice and mark it paid when the money arrives.' },
];

export const HowItWorks = () => (
  <section aria-labelledby="home-how" className={SECTION}>
    <div className="mx-auto max-w-5xl">
      <h2 id="home-how" className={H2}>How it works</h2>
      <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {HOW_IT_WORKS.map((s, i) => (
          <li key={s.title} className="rounded-xl border border-border bg-card p-5">
            <p className="text-sm font-semibold text-brand-blue">Step {i + 1}</p>
            <h3 className="mt-1 text-lg font-semibold text-foreground">{s.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
          </li>
        ))}
      </ol>
    </div>
  </section>
);

/** Three plans from PLANS (never retyped). Monthly by default; the annual price is 10 x monthly (2 months free). */
export const PriceStrip = () => {
  const [annual, setAnnual] = useState(false);
  return (
    <section aria-labelledby="home-prices" className={SECTION}>
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="home-prices" className={H2}>One flat price</h2>
            <p className="mt-2 text-muted-foreground">Every plan starts with a 14-day free trial. No card needed.</p>
          </div>
          <label className="flex items-center gap-3 text-sm font-medium text-foreground">
            <span>Monthly</span>
            <Switch checked={annual} onCheckedChange={setAnnual} aria-label="Annual billing" />
            <span>Annual (2 months free)</span>
          </label>
        </div>
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {PLANS.map((p) => (
            <li
              key={p.id}
              data-testid={`plan-${p.id}`}
              className={`flex flex-col rounded-2xl border bg-card p-6 shadow-sm ${p.popular ? 'border-2 border-brand-blue' : 'border-border'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xl font-semibold text-foreground">{p.name}</h3>
                {p.popular && <span className="whitespace-nowrap rounded-full bg-brand-blue px-3 py-1 text-xs font-semibold text-white">Best for 10 to 50</span>}
              </div>
              <p className="mt-4 text-foreground">
                <span className="text-4xl font-bold" data-testid={`price-${p.id}`}>£{annual ? p.annual : p.monthly}</span>
                <span className="text-muted-foreground"> {annual ? 'a year' : 'a month'}</span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {annual ? `Same as £${p.monthly} a month for 10 months` : `or £${p.annual} a year, 2 months free`}
              </p>
              <p className="mt-4 flex-1 text-sm text-foreground">{planAudience(p)}</p>
              <Button asChild className={`mt-6 h-11 ${p.popular ? 'bg-brand-blue text-white hover:bg-brand-blue/90' : ''}`} variant={p.popular ? 'default' : 'outline'}>
                <Link to={SIGN_UP_PATH} aria-label={`Start free trial (${p.name})`}>Start free trial</Link>
              </Button>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted-foreground">
          Prices in pounds. {SEAT_LIMITS_NOTE} <Link to="/pricing" className="font-medium text-brand-blue underline underline-offset-2 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring">Compare plans in full</Link>
        </p>
      </div>
    </section>
  );
};

/** Only features confirmed in the repo for a first-time user (docs/homepage-rebuild/README.md lists the dropped ones). */
const TEAM_FEATURES = [
  { icon: FolderKanban, title: 'Projects and tasks', text: 'Projects and tasks belong to the company, so the whole team works from the same list, board and calendar.' },
  { icon: FileText, title: 'Quotes and invoices with your VAT number', text: 'Your company name, address and VAT number fill in for you. Download a PDF or email it.' },
  { icon: Users, title: 'Team roles', text: 'Invite colleagues as admins, managers or members.' },
  { icon: Workflow, title: 'Workflow Studio', text: 'One-click email workflows, on Business and Scale.' },
  { icon: CalendarDays, title: 'Calendar sync', text: 'Your open tasks with a due date show in Google Calendar, Outlook or Apple Calendar.' },
];

export const BuiltForTeams = () => (
  <section aria-labelledby="home-teams" className={SECTION}>
    <div className="mx-auto max-w-5xl">
      <h2 id="home-teams" className={H2}>Built for teams</h2>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TEAM_FEATURES.map(({ icon: Icon, title, text }) => (
          <li key={title} className="rounded-xl border border-border bg-card p-5">
            <Icon className="h-6 w-6 text-brand-blue" aria-hidden="true" />
            <h3 className="mt-3 font-semibold text-foreground">{title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
    </div>
  </section>
);

const LIVE_TODAY = [
  'CRM: contacts, deals and a pipeline',
  'Quotes and invoices, with PDF download and email',
  'Projects and tasks in list, board and calendar views',
  'Notes',
  'Team invitations with admin, manager and member roles',
  'Workflow Studio email workflows (Business and Scale)',
  'Calendar sync with Google, Outlook and Apple',
];
const COMING_SOON_LINE = 'Coming soon: a client portal and online payment links.';

export const WhatWorksToday = () => (
  <section aria-labelledby="home-today" className={SECTION}>
    <div className="mx-auto max-w-3xl rounded-2xl border border-border bg-card p-6">
      <h2 id="home-today" className="text-2xl font-bold text-foreground">What works today</h2>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-foreground">
        {LIVE_TODAY.map((x) => <li key={x}>{x}</li>)}
      </ul>
      <p className="mt-4 text-sm text-muted-foreground">{COMING_SOON_LINE}</p>
    </div>
  </section>
);

export const WhoRunsIt = () => (
  <section aria-labelledby="home-who" className={SECTION}>
    <div className="mx-auto max-w-3xl">
      <h2 id="home-who" className="text-2xl font-bold text-foreground">Who runs B2BNEST</h2>
      <p className="mt-3 text-foreground">
        B2BNEST is built and run by {OPERATOR.legalName}, a company registered in {OPERATOR.jurisdiction}. If you have a
        question before you start, write to{' '}
        <a href={`mailto:${OPERATOR.supportEmail}`} className="font-medium text-brand-blue underline underline-offset-2 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring">{OPERATOR.supportEmail}</a>.
      </p>
      <p className="mt-3 text-sm text-muted-foreground">
        {OPERATOR_NAME_AND_NUMBER}. Registered office: {OPERATOR.registeredOffice}.
      </p>
    </div>
  </section>
);
