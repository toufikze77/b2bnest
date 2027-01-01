// Security round 3 (B2): a member cannot read rota_employees, so the app reads their own row through
// public.rota_my_employee (no pay or hours). These tests pin the calls the browser makes.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const calls: { kind: string; name: string; args?: unknown }[] = [];
  const state = { tableRows: [] as unknown[], rpcRows: [] as unknown[], shifts: [] as unknown[] };
  const chain = (table: string) => {
    const c: Record<string, unknown> = {};
    const rows = () => (table === 'rota_shifts' ? state.shifts : state.tableRows);
    for (const m of ['select', 'eq', 'in', 'order', 'limit', 'gte', 'lte']) c[m] = () => c;
    c.then = (res: (v: unknown) => void) => res({ data: rows(), error: null });
    return c;
  };
  const supabase = {
    from: (t: string) => { calls.push({ kind: 'from', name: t }); return chain(t); },
    rpc: (fn: string, args: unknown) => { calls.push({ kind: 'rpc', name: fn, args }); return Promise.resolve({ data: state.rpcRows, error: null }); },
  };
  return { calls, state, supabase };
});
vi.mock('@/integrations/supabase/client', () => ({ supabase: h.supabase }));

import { myEmployee } from '@/lib/rotaLeaveApi';
import { fetchOwnEmployee } from '@/hooks/useRota';
import { loadRotaToday } from '@/hooks/useDashboardWidgets';

beforeEach(() => { h.calls.length = 0; h.state.tableRows = []; h.state.rpcRows = []; h.state.shifts = []; });

describe('member rota reads', () => {
  it('Holiday: the member\'s own employee row comes from rota_my_employee, not the table', async () => {
    h.state.rpcRows = [{ id: 'e1', full_name: 'Ellie', organization_id: 'o1' }];
    const r = await myEmployee('o1', 'u1');
    expect(r.data).toEqual({ id: 'e1', full_name: 'Ellie' });
    expect(h.calls).toEqual([{ kind: 'rpc', name: 'rota_my_employee', args: { p_org: 'o1' } }]);
  });

  it('Holiday: no linked row gives null, not an error', async () => {
    expect((await myEmployee('o1', 'u1')).data).toBeNull();
  });

  it('useRota: a member gets their own row with no pay or hours', async () => {
    h.state.rpcRows = [{ id: 'e1', organization_id: 'o1', user_id: 'u1', full_name: 'Ellie', email: null, job_title: null, color: null, is_active: true }];
    const row = await fetchOwnEmployee('o1');
    expect(row).toMatchObject({ id: 'e1', full_name: 'Ellie', pay_rate_pence: 0, contracted_hours: 0 });
    expect(h.calls.some((c) => c.kind === 'from')).toBe(false);
  });

  it('Dashboard "Rota today": a member\'s own shift is named from their own row', async () => {
    h.state.shifts = [{ id: 's1', employee_id: 'e1', start_time: '09:00', end_time: '17:00', role: null, status: 'published' }];
    h.state.tableRows = []; // the table read returns nothing for a member
    h.state.rpcRows = [{ id: 'e1', full_name: 'Ellie' }];
    const d = await loadRotaToday('o1', '2027-01-04');
    expect(d.employees).toEqual([{ id: 'e1', full_name: 'Ellie' }]);
  });

  it('Dashboard "Rota today": a manager reads names from the table and makes no extra call', async () => {
    h.state.shifts = [{ id: 's1', employee_id: 'e1' }, { id: 's2', employee_id: 'e2' }];
    h.state.tableRows = [{ id: 'e1', full_name: 'Ellie' }, { id: 'e2', full_name: 'Finn' }];
    const d = await loadRotaToday('o1', '2027-01-04');
    expect(d.employees).toHaveLength(2);
    expect(h.calls.some((c) => c.kind === 'rpc')).toBe(false);
  });
});
