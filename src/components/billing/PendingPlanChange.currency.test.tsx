// Settings → Billing shows the subscription's real currency (US dollar prices, docs/phase11b).
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PendingPlanChange } from './BillingSettings';

const pending = (currency?: string) => ({ plan: 'Solo', interval: 'month' as const, price: currency === 'usd' ? 2400 : currency === 'eur' ? 2200 : 1900, effectiveDate: null, ...(currency ? { currency } : {}) });

describe('pending plan change: next price in the subscription\'s currency', () => {
  it('GBP (and older replies without a currency) keep the exact pounds format', () => {
    for (const c of [undefined, 'gbp']) {
      const { unmount } = render(<PendingPlanChange pending={pending(c)} busy={false} onKeep={() => {}} />);
      expect(screen.getByText('£19.00 per month')).toBeInTheDocument();
      unmount();
    }
  });

  it('USD shows dollars, never pounds', () => {
    render(<PendingPlanChange pending={pending('usd')} busy={false} onKeep={() => {}} />);
    expect(screen.getByText('$24.00 per month')).toBeInTheDocument();
    expect(screen.queryByText(/£/)).toBeNull();
  });

  it('EUR shows euros, never pounds or dollars', () => {
    render(<PendingPlanChange pending={pending('eur')} busy={false} onKeep={() => {}} />);
    expect(screen.getByText('€22.00 per month')).toBeInTheDocument();
    expect(screen.queryByText(/£|\$/)).toBeNull();
  });
});
