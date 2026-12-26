import { useId, useState } from 'react';

import {
  BENCHMARK_DATE, BENCHMARKS, BUSINESS, MAX_TEAM, MIN_TEAM, USD_PER_GBP, b2bnestGbp, benchmarkUsd, usdToGbp,
} from '@/lib/costComparison';

// Cost comparison on the homepage; figures, sources and maths are in src/lib/costComparison.ts.
const usd = (n: number) => `$${n.toLocaleString('en-GB')}`;
const gbp = (n: number) => `£${n.toLocaleString('en-GB')}`;

const LiveCostSavingsCalculator = () => {
  const [users, setUsers] = useState(25);
  const sliderId = useId();

  return (
    <section aria-labelledby="home-cost" data-section="cost-comparison" className="px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <h2 id="home-cost" className="text-3xl font-bold text-foreground">What a team of {users} would pay</h2>
        <p className="mt-2 text-muted-foreground">
          Per-user software costs more as you hire. B2BNEST Business is one price for the whole team.
        </p>

        <div className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-sm">
          <label htmlFor={sliderId} className="flex items-baseline justify-between text-sm font-medium text-foreground">
            <span>Team size</span>
            <span className="text-2xl font-bold" aria-hidden="true">{users}</span>
          </label>
          <input
            id={sliderId}
            type="range"
            min={MIN_TEAM}
            max={MAX_TEAM}
            step={1}
            value={users}
            onChange={(e) => setUsers(Number(e.target.value))}
            aria-valuetext={`${users} people`}
            className="mt-3 w-full accent-[hsl(var(--brand-blue))] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
          />
          <div className="mt-1 flex justify-between text-xs text-muted-foreground">
            <span>{MIN_TEAM}</span><span>{MAX_TEAM}</span>
          </div>

          <ul className="mt-6 grid gap-4 sm:grid-cols-3">
            {BENCHMARKS.map((b) => {
              const total = benchmarkUsd(b, users);
              return (
                <li key={b.id} data-testid={`cost-${b.id}`} className="rounded-xl border border-border p-4">
                  <a href={b.source} target="_blank" rel="noopener noreferrer"
                    className="font-semibold text-foreground underline underline-offset-2 hover:text-brand-blue focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
                    {b.name}
                  </a>
                  <p className="mt-2 text-2xl font-bold text-foreground" data-testid={`cost-${b.id}-usd`}>{usd(total)} a month</p>
                  <p className="text-sm text-muted-foreground">about {gbp(usdToGbp(total))} · {usd(b.usdPerUser)} {b.terms}</p>
                </li>
              );
            })}
            <li data-testid="cost-b2bnest" className="rounded-xl border-2 border-brand-blue p-4">
              <p className="font-semibold text-foreground">B2BNEST {BUSINESS.name}</p>
              <p className="mt-2 text-2xl font-bold text-foreground" data-testid="cost-b2bnest-gbp">{gbp(b2bnestGbp(users))} a month</p>
              <p className="text-sm text-muted-foreground">Flat, for up to {BUSINESS.users} team members</p>
            </li>
          </ul>

          <p className="mt-6 text-xs text-muted-foreground">
            Dollar prices converted at ${USD_PER_GBP.toFixed(2)} to £1, {BENCHMARK_DATE}. Benchmarks are published list
            prices before add-ons; check each vendor&apos;s page. This is a comparison of two products, not the whole market.
          </p>
        </div>
      </div>
    </section>
  );
};

export default LiveCostSavingsCalculator;
