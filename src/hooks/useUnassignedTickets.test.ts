// docs/admin-tickets: the unassigned count for the admin sidebar and dashboard.
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let answer: unknown = { rows: [], total: 0, unassigned_open: 4 };
const rpc = vi.fn(async (_fn: string, _args: Record<string, unknown>) => { if (answer instanceof Error) throw answer; return answer; });
vi.mock('@/lib/adminApi', () => ({ adminRpc: (fn: string, args: Record<string, unknown>) => rpc(fn, args) }));

import { useUnassignedTickets } from './useUnassignedTickets';
import { announceSupportChange } from '@/lib/supportAdmin';

beforeEach(() => { rpc.mockClear(); answer = { rows: [], total: 0, unassigned_open: 4 }; });

describe('useUnassignedTickets', () => {
  it('reads unassigned_open from the 7-argument list and refreshes when Support announces a change', async () => {
    const { result } = renderHook(() => useUnassignedTickets());
    await waitFor(() => expect(result.current).toBe(4));
    expect(rpc).toHaveBeenCalledWith('admin_support_overview', expect.objectContaining({ _assignee: 'unassigned', _status: 'open', _limit: 1 }));
    answer = { rows: [], total: 0, unassigned_open: 3 };
    act(() => announceSupportChange());
    await waitFor(() => expect(result.current).toBe(3));
  });

  it('null (nothing shown) before the SQL, on any error, or when not enabled', async () => {
    answer = { rows: [], total: 0, open: 2 }; // the 4-argument answer has no unassigned_open
    const a = renderHook(() => useUnassignedTickets());
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(a.result.current).toBeNull();
    answer = new Error('PGRST202');
    const b = renderHook(() => useUnassignedTickets());
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    expect(b.result.current).toBeNull();
    rpc.mockClear();
    const c = renderHook(() => useUnassignedTickets(false));
    expect(c.result.current).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });
});
