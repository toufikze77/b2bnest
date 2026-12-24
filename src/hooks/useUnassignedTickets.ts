// docs/admin-tickets: how many open platform tickets have no owner, for the admin sidebar and dashboard. null when not
// known (the SQL is not applied, or the caller is not a super admin): then nothing is shown. Refreshes when Admin,
// Support announces a change.
import { useEffect, useState } from 'react';
import { loadUnassignedOpen, SUPPORT_CHANGED_EVENT } from '@/lib/supportAdmin';

export function useUnassignedTickets(enabled = true): number | null {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled) { setCount(null); return; }
    let live = true;
    const refresh = () => { loadUnassignedOpen().then((n) => { if (live) setCount(n); }); };
    refresh();
    window.addEventListener(SUPPORT_CHANGED_EVENT, refresh);
    return () => { live = false; window.removeEventListener(SUPPORT_CHANGED_EVENT, refresh); };
  }, [enabled]);
  return count;
}
