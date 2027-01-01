/**
 * Projects & tasks page layout: the project list first, one project with a breadcrumb, All tasks behind its own tab,
 * old links still working, the project shown on every task, and tasks of archived or trashed projects hidden from
 * All tasks until "Show archived" is ticked.
 */
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;
const data = vi.hoisted(() => ({ projects: [] as Row[], todos: [] as Row[] }));

vi.mock('@/integrations/supabase/client', () => {
  // A permissive query builder: any method chains; awaiting gives the table's rows, filtered on the columns the page uses.
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    const rows = () => (table === 'projects' ? data.projects : table === 'todos' ? data.todos : []);
    const result = () => ({ data: rows().filter((r) => filters.every((f) => f(r))), error: null });
    const chain: Record<string, unknown> = {};
    const self = new Proxy(chain, {
      get(_t, prop: string) {
        if (prop === 'then') return (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(result()).then(res, rej);
        if (prop === 'single' || prop === 'maybeSingle') return () => Promise.resolve({ data: null, error: null });
        if (prop === 'is') return (c: string, v: null) => { filters.push((r) => (r[c] ?? null) === v); return self; };
        if (prop === 'not') return (c: string, _o: string, v: null) => { filters.push((r) => (r[c] ?? null) !== v); return self; };
        return () => self;
      },
    });
    return self;
  };
  const channel = () => { const c: Record<string, unknown> = {}; c.on = () => c; c.subscribe = () => c; return c; };
  return {
    supabase: {
      from,
      rpc: () => Promise.resolve({ data: [], error: null }),
      channel,
      removeChannel: () => {},
      auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u1' } } }), getSession: () => Promise.resolve({ data: { session: null } }) },
      functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
    },
  };
});
// Stable values, as the real hooks return: new objects on every render would re-run the page's load effects forever.
const stable = vi.hoisted(() => ({
  auth: { user: { id: 'u1', email: 'owner@example.com' } },
  org: { organizationId: 'org-1', organization: { name: 'Acme' } },
  sub: { canAccessFeature: () => true, isPremium: true },
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => stable.auth }));
vi.mock('@/contexts/OrganizationContext', () => ({ useActiveOrganization: () => stable.org }));
vi.mock('@/hooks/useSubscription', () => ({ useSubscription: () => stable.sub }));
vi.mock('@/lib/memberProfiles', () => ({ fetchActiveMembersWithProfiles: () => Promise.resolve([]) }));

import ProjectManagement from './ProjectManagement';

const project = (id: string, name: string, extra: Row = {}): Row => ({
  id, name, description: '', color: 'bg-blue-500', progress: 0, members: [], status: 'active', organization_id: 'org-1',
  created_at: '2027-01-01T00:00:00Z', archived_at: null, deleted_at: null, custom_fields: null, ...extra,
});
const task = (id: string, title: string, p: Row | null, extra: Row = {}): Row => ({
  id, title, description: '', status: 'todo', priority: 'medium', organization_id: 'org-1', created_at: '2027-01-01T00:00:00Z',
  project_id: p?.id ?? null, projects: p ? { id: p.id, name: p.name, archived_at: p.archived_at, deleted_at: p.deleted_at } : null,
  labels: [], ...extra,
});

let location = '';
const Where = () => { location = `${useLocation().pathname}${useLocation().search}`; return null; };
const show = (url = '/project-management') =>
  render(<MemoryRouter initialEntries={[url]}><ProjectManagement /><Where /></MemoryRouter>);
const params = () => new URLSearchParams(location.split('?')[1] ?? '');

const plan = project('p-plan', 'Business Planning for B2BNEST 2027', {
  custom_fields: { source_template_name: 'Business Planning', source_template_slug: 'business-planning', workspace: null },
});
const site = project('p-site', 'Website refresh');
const old = project('p-old', 'Old project', { archived_at: '2026-12-01T00:00:00Z' });
const binned = project('p-bin', 'Binned project', { deleted_at: '2026-12-02T00:00:00Z' });

beforeEach(() => {
  data.projects = [plan, site, old, binned];
  data.todos = [
    task('t1', 'Write the offer', plan, { description: 'Offer · Business Planning' }),
    task('t2', 'New homepage', site),
    task('t3', 'Old task', old),
    task('t4', 'Binned task', binned),
  ];
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});

describe('Projects page: project list first', () => {
  it('opens on the project list with tabs and New Project, not the task board', async () => {
    show();
    expect(await screen.findByRole('heading', { name: 'Active Projects' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Active' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Archived (1)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trash (1)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /New Project/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /New Task/ })).toBeInTheDocument();
    expect(screen.getAllByTestId('project-card')).toHaveLength(2);
    // The task board and its filters are behind "All tasks".
    expect(screen.getByRole('button', { name: 'Projects' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByText('Write the offer')).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Project' })).toBeNull();
  });

  it('shows the template badge on template-created projects only', async () => {
    show();
    const card = (await screen.findByText('Business Planning for B2BNEST 2027')).closest('[data-testid="project-card"]') as HTMLElement;
    expect(within(card).getByTestId('template-badge')).toHaveTextContent('From template: Business Planning');
    const other = screen.getByText('Website refresh').closest('[data-testid="project-card"]') as HTMLElement;
    expect(within(other).queryByTestId('template-badge')).toBeNull();
  });

  it('clicking a card opens that project with a breadcrumb and Back to projects', async () => {
    show();
    fireEvent.click(await screen.findByText('Website refresh'));
    await waitFor(() => expect(params().get('project')).toBe('p-site'));
    expect(params().get('view')).toBe('kanban');
    const crumbs = await screen.findByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('button', { name: 'Projects' })).toBeInTheDocument();
    expect(within(crumbs).getByText('Website refresh')).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByText('New homepage')).toBeInTheDocument();
    expect(screen.queryByText('Write the offer')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Back to projects' }));
    await waitFor(() => expect(location).toBe('/project-management'));
    expect(await screen.findByRole('heading', { name: 'Active Projects' })).toBeInTheDocument();
  });

  it('All tasks shows every active project\'s tasks, with Projects to go back', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'All tasks' }));
    await waitFor(() => expect(params().get('view')).toBe('kanban'));
    expect(await screen.findByText('Write the offer')).toBeInTheDocument();
    expect(screen.getByText('New homepage')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'All tasks' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Projects' }));
    await waitFor(() => expect(location).toBe('/project-management'));
  });
});

describe('Projects page: deep links keep working', () => {
  it.each([
    ['/project-management?view=list', 'list'],
    ['/project-management?view=calendar', 'calendar'],
    ['/project-management?tab=all', 'all'],
  ])('%s opens All tasks', async (url) => {
    show(url);
    expect(await screen.findByRole('heading', { name: 'All tasks' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Active Projects' })).toBeNull();
  });

  it('?project=<id>&view=list opens that project (dashboard links)', async () => {
    show('/project-management?view=list&project=p-plan');
    const crumbs = await screen.findByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByText('Business Planning for B2BNEST 2027')).toBeInTheDocument();
    expect(await screen.findAllByText('Write the offer')).not.toHaveLength(0);
  });

  it('?project=<id> alone (template links) opens that project on its board', async () => {
    show('/project-management?project=p-plan');
    expect(await screen.findByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
    expect(await screen.findByText('Write the offer')).toBeInTheDocument();
  });

  it('?create=project opens New Project on the project list', async () => {
    show('/project-management?create=project');
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    // The open dialog hides the page behind it from assistive tech, so look past that.
    expect(screen.getByRole('heading', { name: 'Active Projects', hidden: true })).toBeInTheDocument();
    await waitFor(() => expect(params().has('create')).toBe(false));
  });

  it('?task=<id> (shared task emails) opens that task and lands on All tasks', async () => {
    show('/project-management?task=t2');
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await waitFor(() => expect(params().has('task')).toBe(false));
    expect(params().get('view')).toBe('kanban');
  });
});

describe('Tasks show their project', () => {
  it('board cards in All tasks carry an obvious project chip that opens the project', async () => {
    show('/project-management?view=kanban');
    await screen.findByText('Write the offer');
    const chips = screen.getAllByTestId('project-chip');
    const chip = chips.find((c) => c.textContent === 'Business Planning for B2BNEST 2027')!;
    expect(chip).toHaveAttribute('href', '/project-management?project=p-plan&view=kanban');
    expect(chip.className).toContain('border');
  });

  it('the template line reads as a stage, not a project name', async () => {
    show('/project-management?view=kanban');
    await screen.findByText('Write the offer');
    expect(screen.getByText('Stage: Offer (from the Business Planning template)')).toBeInTheDocument();
    expect(screen.queryByText('Offer · Business Planning')).toBeNull();
  });

  it('list rows carry the project chip too', async () => {
    show('/project-management?view=list');
    await screen.findAllByText('New homepage');
    expect(screen.getAllByTestId('project-chip').some((c) => c.textContent === 'Website refresh')).toBe(true);
  });
});

describe('All tasks hides tasks of archived and trashed projects by default', () => {
  it('hides them, says how many, and shows them with Show archived; nothing is deleted', async () => {
    show('/project-management?view=list');
    await screen.findAllByText('New homepage');
    expect(screen.queryByText('Old task')).toBeNull();
    expect(screen.queryByText('Binned task')).toBeNull();
    expect(screen.getByTestId('hidden-task-note')).toHaveTextContent('2 tasks from archived or trashed projects hidden');

    fireEvent.click(screen.getByRole('checkbox', { name: /Show archived/ }));
    expect((await screen.findAllByText('Old task')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Binned task').length).toBeGreaterThan(0);
    expect(data.todos).toHaveLength(4);
  });
});
