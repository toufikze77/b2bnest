import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isoDay, addDaysIso } from '@/lib/dashboardData';

type Call = { table: string; filters: unknown[][]; resolve?: (v: unknown) => void };
const calls: Call[] = [];
let auto: (c: Call) => unknown | undefined; // undefined = hold response

function builder(table: string) {
  const c: Call = { table, filters: [] };
  const chain: Record<string, unknown> = {};
  const add = (n: string) => (...a: unknown[]) => { c.filters.push([n, ...a]); return chain; };
  ['eq', 'is', 'not', 'or', 'lte', 'lt', 'gt', 'gte', 'in', 'order', 'limit', 'select'].forEach((m) => { chain[m] = add(m); });
  chain.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => {
    calls.push(c);
    const p = new Promise((r) => { c.resolve = r; });
    // Recent-activity query (ordered by updated_at) gets its own empty answer so group fixtures don't double up.
    const v = c.table === 'todos' && c.filters.some((f) => f[0] === 'order' && f[1] === 'updated_at') ? { data: [], error: null } : auto(c);
    if (v !== undefined) c.resolve!(v);
    return p.then(res, rej);
  };
  return chain;
}

let org: any;
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (t: string) => builder(t) } }));
vi.mock('@/contexts/OrganizationContext', () => ({ useActiveOrganization: () => org, useOptionalActiveOrganization: () => org }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/hooks/useUserSettings', () => ({ useUserSettings: () => ({ settings: { currency_code: 'GBP' } }) }));

import Dashboard from './Dashboard';
import { aiCreditsMock } from '@/test/aiCreditsMock';

const today = isoDay(new Date());
const eqVal = (c: Call, col: string) => c.filters.find((f) => f[0] === 'eq' && f[1] === col)?.[2];
const isGroup = (c: Call, g: 'overdue' | 'today' | 'upcoming') =>
  g === 'overdue' ? c.filters.some((f) => f[0] === 'lt') : g === 'upcoming' ? c.filters.some((f) => f[0] === 'gt') : c.filters.some((f) => f[0] === 'eq' && f[1] === 'due_date');
const counts = (n: number) => ({ count: n, error: null });
const ui = () => <MemoryRouter><Dashboard /></MemoryRouter>;

beforeEach(() => {
  calls.length = 0; localStorage.clear();
  org = { organizationId: 'org-1', organization: { name: 'Acme', role: 'member' }, loading: false };
  auto = (c) => (c.table === 'todos' ? { data: [], error: null } : counts(0));
});

describe('Dashboard', () => {
  it('shows "Help and support" with Help Centre, Contact us and (for a company member) Support desk', async () => {
    org = { ...org, memberships: [{ organizationId: 'org-1', name: 'Acme' }] };
    render(ui());
    const box = await screen.findByRole('region', { name: 'Help and support' });
    expect(within(box).getByRole('link', { name: 'Help Centre' })).toHaveAttribute('href', '/help');
    expect(within(box).getByRole('link', { name: 'Contact us' })).toHaveAttribute('href', '/contact');
    expect(within(box).getByRole('link', { name: 'Support desk' })).toHaveAttribute('href', '/support-desk');
  });

  it('"Help and support" leaves out the Support desk for someone with no company', async () => {
    org = { ...org, memberships: [] };
    render(ui());
    const box = await screen.findByRole('region', { name: 'Help and support' });
    expect(within(box).queryByRole('link', { name: 'Support desk' })).toBeNull();
    expect(within(box).getAllByRole('link')).toHaveLength(2);
  });

  it('scopes company data to the selected company', async () => {
    render(ui());
    await screen.findByText('Nothing needs attention');
    for (const tbl of ['todos', 'projects', 'organization_members']) {
      expect(eqVal(calls.find((c) => c.table === tbl)!, 'organization_id')).toBe('org-1');
    }
  });

  it('shows a retryable error — not an empty state — when the task query fails', async () => {
    auto = (c) => (c.table === 'todos' ? { data: null, error: { message: 'boom' } } : counts(0));
    render(ui());
    expect(await screen.findByText("Couldn't load tasks")).toBeInTheDocument();
    expect(screen.queryByText('Nothing needs attention')).toBeNull();
    auto = (c) => (c.table === 'todos' ? (isGroup(c, 'overdue') ? { data: [{ id: 't1', title: 'Late task', status: 'todo', priority: 'high', due_date: addDaysIso(today, -1), project_id: 'p1' }], count: 1, error: null } : { data: [], count: 0, error: null }) : counts(0));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Late task')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Late task/ })).toHaveAttribute('href', '/project-management?view=list&project=p1');
  });

  it('shows the empty state with one clear action when there is truly nothing due', async () => {
    render(ui());
    expect(await screen.findByText('Nothing needs attention')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create task' })).toBeInTheDocument();
  });

  it('checklist uses real records, hides completed steps and can be dismissed per company', async () => {
    auto = (c) => (c.table === 'todos' ? { data: [], error: null } : c.table === 'crm_contacts' ? counts(3) : counts(0));
    render(ui());
    expect(await screen.findByText('1 of 3 done')).toBeInTheDocument();
    expect(screen.queryByText('Add your first contact')).toBeNull();
    expect(screen.getByText('For your account')).toBeInTheDocument();
    expect(screen.getByText(/Counts your own records/)).toBeInTheDocument();
    expect(screen.getByText('For Acme')).toBeInTheDocument();
    expect(screen.getByText('Create your first invoice')).toBeInTheDocument();
    expect(screen.queryByText('Invite a teammate')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss get started checklist' }));
    expect(screen.queryByText('Get started')).toBeNull();
    expect(localStorage.getItem('b2bnest.activation.dismissed.u1.org-1')).toBe('1');
  });

  it('a failed checklist count is reported, not shown as done or zero', async () => {
    auto = (c) => (c.table === 'todos' ? { data: [], error: null } : c.table === 'invoices' ? { error: { message: 'denied' } } : counts(0));
    render(ui());
    expect(await screen.findByText("Couldn't check some steps")).toBeInTheDocument();
  });

  it('hides the checklist when every step is complete', async () => {
    auto = (c) => (c.table === 'todos' ? { data: [], error: null } : counts(2));
    render(ui());
    await screen.findByText('Nothing needs attention');
    expect(screen.queryByText('Get started')).toBeNull();
  });

  it('shows rota quick add only to owner/admin/manager', async () => {
    const { unmount } = render(ui());
    await screen.findByText('Nothing needs attention');
    fireEvent.click(screen.getByRole('button', { name: 'Quick add' }));
    expect(await screen.findByRole('link', { name: 'New task' })).toHaveAttribute('href', '/project-management?create=task');
    expect(screen.queryByRole('link', { name: 'Plan the rota' })).toBeNull();
    unmount();
    org = { ...org, organization: { name: 'Acme', role: 'manager' } };
    render(ui());
    await screen.findByText('Nothing needs attention');
    fireEvent.click(screen.getByRole('button', { name: 'Quick add' }));
    expect(await screen.findByRole('link', { name: 'Plan the rota' })).toBeInTheDocument();
  });

  it('never shows the previous company\'s tasks after switching, even if its response arrives late', async () => {
    auto = (c) => (c.table === 'todos' ? (isGroup(c, 'today') ? undefined : { data: [], count: 0, error: null }) : counts(0)); // hold due-today responses
    const { rerender } = render(ui());
    await waitFor(() => expect(calls.some((c) => c.table === 'todos' && isGroup(c, 'today') && eqVal(c, 'organization_id') === 'org-1')).toBe(true));
    org = { organizationId: 'org-2', organization: { name: 'Beta', role: 'member' }, loading: false };
    rerender(ui());
    await waitFor(() => expect(calls.some((c) => c.table === 'todos' && isGroup(c, 'today') && eqVal(c, 'organization_id') === 'org-2')).toBe(true));
    const old = calls.find((c) => c.table === 'todos' && isGroup(c, 'today') && eqVal(c, 'organization_id') === 'org-1')!;
    await act(async () => { old.resolve!({ data: [{ id: 'x', title: 'Acme secret task', status: 'todo', priority: 'low', due_date: today, project_id: 'p' }], error: null }); });
    expect(screen.queryByText('Acme secret task')).toBeNull();
    const cur = calls.find((c) => c.table === 'todos' && isGroup(c, 'today') && eqVal(c, 'organization_id') === 'org-2')!;
    await act(async () => { cur.resolve!({ data: [{ id: 'y', title: 'Beta task', status: 'todo', priority: 'low', due_date: today, project_id: 'q' }], error: null }); });
    expect(await screen.findByText('Beta task')).toBeInTheDocument();
    expect(screen.queryByText('Acme secret task')).toBeNull();
    expect(screen.getByText('Beta')).toBeInTheDocument();
  });

  it('150 overdue tasks never crowd out due-today and upcoming tasks; totals differ from items shown', async () => {
    const mk = (n: number, day: string, p: string) => Array.from({ length: n }, (_, i) => ({ id: `${p}${i}`, title: `${p} task ${i}`, status: 'todo', priority: 'low', due_date: day, project_id: 'p' }));
    const overdueAll = mk(150, addDaysIso(today, -3), 'Over');
    auto = (c) => {
      if (c.table !== 'todos') return counts(1);
      const lim = (c.filters.find((f) => f[0] === 'limit')?.[1] as number) ?? 1000;
      if (isGroup(c, 'overdue')) return { data: overdueAll.slice(0, lim), count: 150, error: null };
      if (isGroup(c, 'today')) return { data: mk(2, today, 'Today'), count: 2, error: null };
      return { data: mk(3, addDaysIso(today, 4), 'Soon'), count: 3, error: null };
    };
    render(ui());
    expect(await screen.findByText('Today task 0')).toBeInTheDocument();
    expect(screen.getByText('Today task 1')).toBeInTheDocument();
    expect(screen.getByText('Soon task 2')).toBeInTheDocument();
    expect(screen.getByLabelText('150 in total')).toBeInTheDocument();
    expect(screen.getByText(/Showing 5 of 150/)).toBeInTheDocument();
    expect(screen.getAllByText(/^Over task/)).toHaveLength(5);
    const todos = calls.filter((c) => c.table === 'todos');
    expect(todos.filter((c) => isGroup(c, 'overdue') || isGroup(c, 'upcoming') || eqVal(c, 'due_date'))).toHaveLength(3);
    for (const c of todos) expect(eqVal(c, 'organization_id')).toBe('org-1');
  });

  it('quick actions are labelled for where they go', async () => {
    render(ui());
    await screen.findByText('Nothing needs attention');
    const qa = within(screen.getByRole('region', { name: 'Your records' }));
    expect(screen.getByText(/belong to your account/)).toBeInTheDocument();
    expect(qa.getByRole('link', { name: 'Open CRM' })).toHaveAttribute('href', '/crm');
    expect(qa.getByRole('link', { name: 'Open invoices' })).toHaveAttribute('href', '/business-tools?tool=business-finance-assistant&tab=invoices');
    expect(screen.queryByText(/Add contact|New invoice|linked to a company/)).toBeNull();
  });

  it('asks to choose a company when none is selected, and loads nothing', async () => {
    org = { organizationId: null, organization: null, loading: false };
    render(ui());
    expect(await screen.findByText('Choose a company')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('summary row shows real company metrics, project progress and workspaces', async () => {
    auto = (c) => {
      if (c.table === 'projects' && c.filters.some((f) => f[0] === 'order')) return { data: [
        { id: 'p1', name: 'Website', color: null, status: 'active', deadline: addDaysIso(today, 10), custom_fields: null, updated_at: today },
        { id: 'b1', name: 'Leads', color: null, status: 'active', deadline: null, custom_fields: { workspace: { id: 'w1', name: 'Sales CRM' } }, updated_at: today },
      ], count: 2, error: null };
      if (c.table === 'todos' && c.filters.some((f) => f[0] === 'in' && f[1] === 'project_id')) return { data: [
        { project_id: 'p1', status: 'done', due_date: null }, { project_id: 'p1', status: 'todo', due_date: addDaysIso(today, 2) }, { project_id: 'b1', status: 'todo', due_date: null },
      ], error: null };
      if (c.table === 'todos' && c.filters.some((f) => f[0] === 'gte')) return { count: 4, error: null };
      if (c.table === 'todos' && c.filters.some((f) => f[0] === 'select' && (f[2] as { head?: boolean } | undefined)?.head)) return { count: 9, error: null };
      return c.table === 'todos' ? { data: [], count: 0, error: null } : counts(0);
    };
    render(ui());
    const summary = within(await screen.findByLabelText('Company summary'));
    await waitFor(() => expect(summary.getByRole('link', { name: /Active projects\s*2/ })).toBeInTheDocument());
    expect(summary.getByRole('link', { name: /Open tasks\s*9/ })).toBeInTheDocument();
    expect(summary.queryByText('Completed this week')).toBeNull();
    expect(await screen.findByLabelText('1 of 2 tasks done')).toBeInTheDocument();
    for (const l of screen.getAllByRole('link', { name: /Website/ })) expect(l).toHaveAttribute('href', '/project-management?view=list&project=p1');
    expect(within(screen.getByRole('region', { name: 'Coming up' })).getByRole('link', { name: /Website/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Sales CRM/ })).toHaveAttribute('href', '/workspaces/w1');
    for (const c of calls.filter((x) => x.table === 'projects' || x.table === 'todos')) expect(eqVal(c, 'organization_id')).toBe('org-1');
  });

  it('a failed metric shows as unavailable, never as zero', async () => {
    auto = (c) => (c.table === 'todos' && c.filters.some((f) => f[0] === 'select' && (f[2] as { head?: boolean } | undefined)?.head) ? { error: { message: 'x' } } : c.table === 'todos' ? { data: [], count: 0, error: null } : counts(0));
    render(ui());
    const summary = within(await screen.findByLabelText('Company summary'));
    await waitFor(() => expect(summary.getByRole('link', { name: /Open tasks\s*—\s*Unavailable/ })).toBeInTheDocument());
  });

  describe('Coming up (project deadlines) widget', () => {
    const withProjects = (rows: object[]) => (c: Call) =>
      c.table === 'projects' && c.filters.some((f) => f[0] === 'order') ? { data: rows, count: rows.length, error: null }
        : c.table === 'todos' ? { data: [], count: 0, error: null } : counts(0);
    const proj = (id: string, name: string, deadline: string | null = null) => ({ id, name, color: null, status: 'active', deadline, custom_fields: null, updated_at: today });
    const panel = async () => within(await screen.findByRole('region', { name: 'Coming up' }));

    it('rows link to the project and are keyboard-focusable', async () => {
      auto = withProjects([proj('p9', 'Launch', addDaysIso(today, 3))]);
      render(ui());
      const p = await panel();
      const link = await p.findByRole('link', { name: /Launch/ });
      expect(link).toHaveAttribute('href', '/project-management?view=list&project=p9');
      link.focus(); expect(link).toHaveFocus();
    });
    it('managers get Add project deadline opening the edit flow (single project)', async () => {
      org.organization.role = 'manager';
      auto = withProjects([proj('p1', 'Solo')]);
      render(ui());
      const p = await panel();
      expect(await p.findByRole('link', { name: /Add project deadline/ })).toHaveAttribute('href', '/project-management?view=list&project=p1&edit=p1');
    });
    it('admins choose a project when several exist', async () => {
      org.organization.role = 'admin';
      auto = withProjects([proj('p1', 'One'), proj('p2', 'Two')]);
      render(ui());
      const p = await panel();
      expect(await p.findByRole('button', { name: /Add project deadline/ })).toBeInTheDocument();
    });
    it('owners with no projects get Create project', async () => {
      org.organization.role = 'owner';
      render(ui());
      const p = await panel();
      expect(await p.findByRole('link', { name: /Create project/ })).toHaveAttribute('href', '/project-management?create=project');
    });
    it('members get guidance and no button', async () => {
      auto = withProjects([proj('p1', 'Solo')]);
      render(ui());
      const p = await panel();
      expect(await p.findByText(/Ask a company owner, admin or manager/)).toBeInTheDocument();
      expect(p.queryByRole('button')).toBeNull();
      expect(p.queryByRole('link')).toBeNull();
    });
  });
  describe('customisable layout', () => {
    const key = 'b2bnest.dashboard.layout.v1.u1.org-1';
    const region = (name: string) => screen.queryByRole('region', { name });

    it('starts on Balanced: one money widget, no support or expenses', async () => {
      render(ui());
      await screen.findByText('Nothing needs attention');
      expect(region('Key money numbers')).toBeInTheDocument();
      expect(region('Expenses to review')).toBeNull();
      expect(region('Support tickets')).toBeNull();
      expect(region('Tasks needing attention')).toBeInTheDocument();
    });

    it('Key money numbers: "Expenses to pay" from unpaid expenses (not bills), in the account currency, linking to Expenses', async () => {
      auto = (c) => (c.table === 'expenses'
        ? { data: [{ amount: 30, status: 'pending' }, { amount: '45.99', status: 'approved' }, { amount: 4.01, status: null }], count: 3, error: null }
        : c.table === 'invoices' ? { data: [], count: 0, error: null } : counts(0));
      render(ui());
      const money = await screen.findByRole('region', { name: 'Key money numbers' });
      await within(money).findByText('Expenses to pay');
      expect(money).toHaveTextContent('£80');
      expect(money).toHaveTextContent('3 unpaid expenses, as of today, in GBP.');
      expect(within(money).getByRole('link', { name: 'Open Expenses to see expenses to pay' })).toHaveAttribute('href', '/business-tools?tool=business-finance-assistant&tab=expenses');
      expect(money).not.toHaveTextContent(/bills/i);
      expect(calls.some((c) => c.table === 'bills')).toBe(false);
      const exp = calls.find((c) => c.table === 'expenses')!;
      expect(exp.filters).toContainEqual(['or', 'status.is.null,status.neq.paid']);
    });

    it('switches are labelled switches; Save stores the layout per user and company', async () => {
      render(ui());
      await screen.findByText('Nothing needs attention');
      fireEvent.click(screen.getByRole('button', { name: 'Customise dashboard' }));
      const sw = await screen.findByRole('switch', { name: 'Support tickets' });
      expect(sw).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByRole('switch', { name: 'Key money numbers' })).toHaveAttribute('aria-checked', 'true');
      fireEvent.click(sw);
      fireEvent.click(screen.getByRole('switch', { name: 'Key money numbers' }));
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(region('Support tickets')).toBeInTheDocument());
      expect(region('Key money numbers')).toBeNull();
      const saved = JSON.parse(localStorage.getItem(key)!);
      expect(saved.preset).toBe('custom');
      expect(saved.widgets).toContain('support');
      expect(saved.widgets).not.toContain('money');
    });

    it('Cancel discards changes', async () => {
      render(ui());
      await screen.findByText('Nothing needs attention');
      fireEvent.click(screen.getByRole('button', { name: 'Customise dashboard' }));
      fireEvent.click(await screen.findByRole('switch', { name: 'Tasks needing attention' }));
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(region('Tasks needing attention')).toBeInTheDocument();
      expect(localStorage.getItem(key)).toBeNull();
    });

    it('a starting layout replaces the widgets; Reset returns to Balanced', async () => {
      render(ui());
      await screen.findByText('Nothing needs attention');
      fireEvent.click(screen.getByRole('button', { name: 'Customise dashboard' }));
      fireEvent.click(await screen.findByRole('radio', { name: /^Money/ }));
      expect(screen.getByRole('switch', { name: 'Expenses to review' })).toHaveAttribute('aria-checked', 'true');
      fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
      expect(screen.getByRole('radio', { name: /^Balanced/ })).toBeChecked();
      expect(screen.getByRole('switch', { name: 'Expenses to review' })).toHaveAttribute('aria-checked', 'false');
    });

    it('loads the saved layout for this user and company only', async () => {
      localStorage.setItem(key, JSON.stringify({ v: 1, preset: 'money', widgets: ['expenses'] }));
      localStorage.setItem('b2bnest.dashboard.layout.v1.u1.org-2', JSON.stringify({ v: 1, preset: 'custom', widgets: ['support'] }));
      render(ui());
      expect(await screen.findByRole('region', { name: 'Expenses to review' })).toBeInTheDocument();
      expect(region('Tasks needing attention')).toBeNull();
      expect(region('Support tickets')).toBeNull();
      const expenseCall = calls.find((c) => c.table === 'expenses')!;
      expect(eqVal(expenseCall, 'user_id')).toBe('u1');
      expect(eqVal(expenseCall, 'status')).toBe('pending');
    });

    it('widgets that are switched off load nothing', async () => {
      localStorage.setItem(key, JSON.stringify({ v: 1, preset: 'custom', widgets: ['tasks'] }));
      render(ui());
      await screen.findByText('Nothing needs attention');
      // invoices and crm_contacts are still counted for the Get started checklist.
      for (const t of ['bills', 'crm_deals', 'expenses', 'rota_shifts', 'support_tickets']) expect(calls.some((c) => c.table === t)).toBe(false);
    });

    it('rota today is scoped to the selected company', async () => {
      render(ui());
      await screen.findByText('Nothing needs attention');
      await waitFor(() => expect(calls.some((c) => c.table === 'rota_shifts')).toBe(true));
      const c = calls.find((x) => x.table === 'rota_shifts')!;
      expect(eqVal(c, 'organization_id')).toBe('org-1');
      expect(eqVal(c, 'shift_date')).toBe(today);
    });
  });

  it('Phase 30c: shows the AI credit card near the top, before the company summary', async () => {
    aiCreditsMock.state.credits = { remaining: 42, limit: 250, resetDate: '2026-12-01T00:00:00Z', tier: 'Business', notStarted: false };
    render(ui());
    const card = screen.getByTestId('ai-credits-card');
    expect(card).toHaveTextContent('42 of 250 AI credits left');
    const summary = screen.getByLabelText('Company summary');
    expect(card.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await screen.findByText('Nothing needs attention');
  });
});
