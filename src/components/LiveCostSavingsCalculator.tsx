import { useId, useState } from 'react';
import {
  BENCHMARK_DATE, BENCHMARKS, MAX_TEAM, MIN_TEAM, USD_PER_GBP, benchmarkUsd, planForTeam, usdToGbp,
} from '@/lib/costComparison';
import { cn } from '@/lib/utils';

// Cost comparison on the homepage; figures, sources and maths are in src/lib/costComparison.ts. Dollar amounts appear
// only here, as other vendors' list prices (src/pages/Index.test.tsx checks that).
const usd = (n: number) => `$${n.toLocaleString('en-GB')}`;
const gbp = (n: number) => `£${n.toLocaleString('en-GB')}`;
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

const LiveCostSavingsCalculator = () => {
  const [users, setUsers] = useState(25);
  const sliderId = useId();
  const plan = planForTeam(users);

  return (
    <section aria-labelledby="home-cost" data-section="cost-comparison" className="bg-muted/40 px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1200px]">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">Cost comparison</p>
          <h2 id="home-cost" className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            What the same team costs on per-user tools
          </h2>
          <p className="mt-3 text-lg text-muted-foreground">Many tools charge per user, so the bill rises with every hire. B2BNEST plans are flat, with team limits. Move the slider to your team size.</p>
        </div>

        <div className="mt-10 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <label htmlFor={sliderId} className="flex items-baseline justify-between gap-4 text-sm font-medium text-foreground">
            <span>Team size</span>
            <span className="text-3xl font-bold tabular-nums" aria-hidden="true">{people(users)}</span>
          </label>
          <input
            id={sliderId}
            type="range"
            min={MIN_TEAM}
            max={MAX_TEAM}
            step={1}
            value={users}
            onChange={(e) => setUsers(Number(e.target.value))}
            aria-valuetext={people(users)}
            className="mt-4 h-2 w-full cursor-pointer accent-[hsl(var(--primary))] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          />
          <div className="mt-1 flex justify-between text-xs text-muted-foreground">
            <span>{MIN_TEAM}</span><span>{MAX_TEAM}</span>
          </div>

          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {BENCHMARKS.map((b) => {
              const total = benchmarkUsd(b, users);
              return (
                <li key={b.id} data-testid={`cost-${b.id}`} className="rounded-xl border border-border bg-background p-5">
                  <a href={b.source} target="_blank" rel="noopener noreferrer"
                    className="font-semibold text-foreground underline underline-offset-4 hover:text-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
                    {b.name}
                  </a>
                  <p className="mt-3 text-3xl font-bold tabular-nums text-foreground" data-testid={`cost-${b.id}-usd`}>{usd(total)}<span className="text-base font-medium text-muted-foreground"> a month</span></p>
                  <p className="mt-1 text-sm text-muted-foreground">about {gbp(usdToGbp(total))} · {usd(b.usdPerUser)} {b.terms}</p>
                </li>
              );
            })}
            <li data-testid="cost-b2bnest" className={cn('rounded-xl border-2 border-primary bg-primary/5 p-5')}>
              <p className="font-semibold text-foreground">B2BNEST <span data-testid="cost-b2bnest-plan">{plan.name}</span></p>
              <p className="mt-3 text-3xl font-bold tabular-nums text-foreground" data-testid="cost-b2bnest-gbp">{gbp(plan.monthly)}<span className="text-base font-medium text-muted-foreground"> a month</span></p>
              <p className="mt-1 text-sm text-muted-foreground">
                {plan.users === 1 ? 'For one person' : `Flat, for a team of up to ${plan.users}`}
              </p>
            </li>
          </ul>

          <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
            Published list prices before add-ons, checked {BENCHMARK_DATE}. A comparison of two products, not the whole
            market. Dollar prices converted at ${USD_PER_GBP.toFixed(2)} to £1.
          </p>
        </div>
      </div>
    </section>
  );
};

export default LiveCostSavingsCalculator;
