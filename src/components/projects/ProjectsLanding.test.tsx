import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { createFakeDb } from '@/test/fakeProjectsDb';

const db = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('@/test/fakeProjectsDb').createFakeDb> }));
const toastSpy = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (t: 'projects' | 'todos') => db.current!.client.from(t) } }));
vi.mock('@/components/ui/use-toast', () => ({ toast: (...a: unknown[]) => toastSpy(...a) }));

import ProjectsLanding, { type LandingProject, type ProjectsView } from './ProjectsLanding';
import { DEMO_READONLY_MESSAGE } from '@/lib/demoMode';

const fake = createFakeDb();
db.current = fake;
const confirmSpy = vi.spyOn(window, 'confirm');

const toLanding = (p: (typeof fake.tables.projects)[number]): LandingProject => ({
  id: p.id, name: p.name, description: '', status: 'active', progress: 0, members: [], custom_fields: p.custom_fields, created_at: p.created_at,
});

/** The landing page with lists read from the fake table, reloaded after each bulk action, as the Projects page does. */
function Harness({ onOpen = () => {} }: { onOpen?: (p: LandingProject) => void }) {
  const [view, setView] = useState<ProjectsView>('active');
  const [, setTick] = useState(0);
  const rows = fake.tables.projects;
  const noop = () => {};
  return (
    <ProjectsLanding
      view={view}
      onViewChange={setView}
      active={rows.filter((p) => !p.archived_at && !p.deleted_at).map(toLanding)}
      archived={rows.filter((p) => p.archived_at && !p.deleted_at).map(toLanding)}
      trash={rows.filter((p) => p.deleted_at).map(toLanding)}
      onOpen={onOpen}
      onNewProject={noop} onEdit={noop} onShare={noop} onArchive={noop} onUnarchive={noop} onTrash={noop} onRestore={noop} onPermanentDelete={noop}
      onChanged={() => setTick((n) => n + 1)}
    />
  );
}

const show = (props: { onOpen?: (p: LandingProject) => void } = {}) => render(<MemoryRouter><Harness {...props} /></MemoryRouter>);
const row = (id: string) => fake.tables.projects.find((p) => p.id === id)!;
const tick = (name: string) => fireEvent.click(screen.getByRole('checkbox', { name: `Select ${name}` }));
const cards = () => screen.queryAllByTestId('project-card');

beforeEach(() => {
  fake.reset();
  toastSpy.mockClear();
  confirmSpy.mockReset().mockReturnValue(true);
  fake.addTemplateProject('p1', 'Alpha', 'Business Planning');
  fake.addTemplateProject('p2', 'Bravo', 'Simple Project');
  fake.addTemplateProject('p3', 'Charlie', 'Sales Pipeline');
  fake.tables.projects.push({ id: 'p4', name: 'Delta', organization_id: 'org-1', created_at: '2027-01-06T00:00:00Z', archived_at: null, deleted_at: null, custom_fields: { workspace: null } });
});

describe('Projects list: layout, badge and opening a project', () => {
  it('shows the title, the Active / Archived / Trash tabs and New Project above the cards', () => {
    show();
    const heading = screen.getByRole('heading', { name: 'Active Projects' });
    const tabs = screen.getByRole('group', { name: 'Show projects' });
    expect(within(tabs).getAllByRole('button').map((b) => b.textContent)).toEqual(['Active', 'Archived', 'Trash', 'New Project']);
    // Title and tabs come before the first card in the page.
    expect(heading.compareDocumentPosition(cards()[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(cards()).toHaveLength(4);
  });

  it('template-created projects carry a badge with the template name', () => {
    show();
    const card = (name: string) => cards().find((c) => within(c).queryByText(name))!;
    expect(within(card('Alpha')).getByTestId('template-badge')).toHaveTextContent('From template: Business Planning');
    expect(within(card('Delta')).queryByTestId('template-badge')).toBeNull();
  });

  it('clicking a card opens it; ticking its box does not', () => {
    const onOpen = vi.fn();
    show({ onOpen });
    tick('Alpha');
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Bravo'));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'p2' }));
  });
});

describe('Projects list: bulk actions', () => {
  it('archives the ticked projects with one confirmation and reports changed and refused', async () => {
    fake.state.refused.add('p3');
    show();
    tick('Alpha'); tick('Bravo'); tick('Charlie');
    expect(screen.getByRole('toolbar', { name: 'Selected projects' })).toHaveTextContent('3 selected');
    fireEvent.click(screen.getByRole('button', { name: 'Archive selected' }));
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(confirmSpy).toHaveBeenCalledWith('Archive 3 projects? They leave your active lists. You can restore them later.');
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Some projects were not changed',
      description: '2 projects archived. 1 was not changed. You do not have permission to archive some of these projects. Ask their creator or a company admin.',
      variant: 'destructive',
    })));
    expect(row('p1').archived_at).toBeTruthy();
    expect(row('p2').archived_at).toBeTruthy();
    expect(row('p3').archived_at).toBeNull();
    expect(row('p4').archived_at).toBeNull();
    await waitFor(() => expect(cards()).toHaveLength(2));
  });

  it('does nothing when the batch confirmation is cancelled', () => {
    confirmSpy.mockReturnValue(false);
    show();
    tick('Alpha'); tick('Bravo');
    fireEvent.click(screen.getByRole('button', { name: 'Move to Trash selected' }));
    expect(confirmSpy).toHaveBeenCalledWith('Move 2 projects to Trash? They leave your lists. You can restore them later.');
    expect(fake.tables.projects.every((p) => !p.deleted_at)).toBe(true);
    expect(toastSpy).not.toHaveBeenCalled();
  });

  it('moves to Trash, then restores from Trash, without deleting any task', async () => {
    show();
    tick('Alpha'); tick('Delta');
    fireEvent.click(screen.getByRole('button', { name: 'Move to Trash selected' }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith({ title: '2 projects moved to Trash.' }));
    expect(row('p1').deleted_at).toBeTruthy();
    expect(row('p4').deleted_at).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Trash (2)' }));
    expect(screen.queryByRole('button', { name: 'Archive selected' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Restore selected' }));
    await waitFor(() => expect(toastSpy).toHaveBeenLastCalledWith({ title: '2 projects restored.' }));
    expect(fake.tables.projects.every((p) => !p.deleted_at)).toBe(true);
    expect(fake.tables.todos).toHaveLength(6);
  });

  it('restores archived projects with Restore selected', async () => {
    row('p1').archived_at = '2026-12-01T00:00:00Z';
    row('p2').archived_at = '2026-12-01T00:00:00Z';
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Archived (2)' }));
    tick('Alpha');
    fireEvent.click(screen.getByRole('button', { name: 'Restore selected' }));
    expect(confirmSpy).not.toHaveBeenCalled();
    await waitFor(() => expect(row('p1').archived_at).toBeNull());
    expect(row('p2').archived_at).toBeTruthy();
    expect(toastSpy).toHaveBeenCalledWith({ title: '1 project restored.' });
  });

  it('a demo (view-only) account gets the demo message and nothing changes', async () => {
    fake.state.demo = true;
    show();
    tick('Alpha'); tick('Bravo');
    fireEvent.click(screen.getByRole('button', { name: 'Archive selected' }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Not changed',
      description: DEMO_READONLY_MESSAGE,
    })));
    expect(fake.tables.projects.every((p) => !p.archived_at)).toBe(true);
  });
});

describe('Projects list: search, dates and telling duplicates apart', () => {
  beforeEach(() => {
    // "Business Operations Dashboard" created twice: two workspaces of 2 boards with the same board names.
    fake.addWorkspace('ws-1', 'Business Operations Dashboard', 2);
    fake.addWorkspace('ws-2', 'Business Operations Dashboard', 2);
    fake.boardsOf('ws-1').forEach((b, i) => { b.name = i ? 'Operating Rhythm' : 'KPIs'; b.created_at = '2027-01-01T09:00:00Z'; });
    fake.boardsOf('ws-2').forEach((b, i) => { b.name = i ? 'Operating Rhythm' : 'KPIs'; b.created_at = '2027-01-02T09:00:00Z'; });
  });
  const rhythm = () => cards().filter((c) => within(c).queryByText('Operating Rhythm'));

  it('search filters by name and template name within the tab, with No matches and Clear', () => {
    show();
    const box = screen.getByRole('searchbox', { name: 'Search projects' });
    fireEvent.change(box, { target: { value: 'sales' } });
    expect(cards()).toHaveLength(1);
    expect(cards()[0]).toHaveTextContent('Charlie');
    fireEvent.change(box, { target: { value: 'rhythm' } });
    expect(cards()).toHaveLength(2);
    fireEvent.change(box, { target: { value: 'zzz' } });
    expect(screen.getByRole('status')).toHaveTextContent('No matches for “zzz”.');
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(cards()).toHaveLength(8);
  });

  it('every card shows its created date; boards of duplicate workspaces show a dated, clickable workspace badge', () => {
    show();
    const [a, b] = rhythm();
    expect(a).toHaveTextContent(/Created \d{1,2} Jan 2027/);
    const badges = rhythm().map((c) => within(c).getByTestId('workspace-badge'));
    expect(badges.map((x) => x.textContent).sort()).toEqual([
      'Workspace: Business Operations Dashboard (created 1 Jan 2027)',
      'Workspace: Business Operations Dashboard (created 2 Jan 2027)',
    ]);
    expect(badges.map((x) => x.getAttribute('href')).sort()).toEqual(['/workspaces/ws-1', '/workspaces/ws-2']);
    expect(within(b).getByTestId('duplicate-hint')).toHaveTextContent('Duplicate name');
    // A single project has no workspace badge and no duplicate hint.
    const alpha = cards().find((c) => within(c).queryByText('Alpha'))!;
    expect(within(alpha).queryByTestId('workspace-badge')).toBeNull();
    expect(within(alpha).queryByTestId('duplicate-hint')).toBeNull();
  });

  it('a workspace badge on a non-duplicate workspace has no date', () => {
    fake.boardsOf('ws-2').forEach((b) => { b.custom_fields.workspace!.name = 'Other dashboard'; });
    show();
    const badge = within(rhythm()[0]).getByTestId('workspace-badge');
    expect(badge.textContent).not.toMatch(/created/);
  });

  it('duplicates can be cleaned up in one go with the tick boxes; nothing is merged or deleted automatically', async () => {
    show();
    expect(fake.tables.projects).toHaveLength(8);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search projects' }), { target: { value: 'rhythm' } });
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }));
    expect(screen.getByRole('toolbar', { name: 'Selected projects' })).toHaveTextContent('2 selected');
    fireEvent.click(screen.getByRole('button', { name: 'Move to Trash selected' }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith({ title: '2 projects moved to Trash.' }));
    expect(fake.tables.projects.filter((p) => p.deleted_at).map((p) => p.name)).toEqual(['Operating Rhythm', 'Operating Rhythm']);
    expect(fake.tables.projects).toHaveLength(8);
  });
});
