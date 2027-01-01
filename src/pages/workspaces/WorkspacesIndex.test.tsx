import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb } from '@/test/fakeProjectsDb';

const db = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('@/test/fakeProjectsDb').createFakeDb> }));
const toastSpy = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (t: 'projects' | 'todos') => db.current!.client.from(t) } }));
vi.mock('@/contexts/OrganizationContext', () => ({ useActiveOrganization: () => ({ organizationId: 'org-1', organization: { name: 'Acme' } }) }));
vi.mock('@/components/ui/use-toast', () => ({ toast: (...a: unknown[]) => toastSpy(...a) }));

import WorkspacesIndex from './WorkspacesIndex';
import { DEMO_READONLY_MESSAGE } from '@/lib/demoMode';

const fake = createFakeDb();
db.current = fake;

const show = () => render(<MemoryRouter><WorkspacesIndex /></MemoryRouter>);
const cards = () => screen.queryAllByTestId('workspace-card');
const cardNamed = (name: string) => cards().find((c) => within(c).queryByText(name))!;
const confirmSpy = vi.spyOn(window, 'confirm');

beforeEach(() => {
  fake.reset();
  toastSpy.mockClear();
  confirmSpy.mockReset().mockReturnValue(true);
  fake.addWorkspace('ws-a', 'Client Projects', 3);
  fake.addWorkspace('ws-b', 'Operations', 2);
  fake.addWorkspace('ws-c', 'Other company', 2, 'org-2');
});

describe('Workspaces: Active / Archived / Trash', () => {
  it('lists active workspaces of this company with Archive and Move to Trash on each card', async () => {
    show();
    await waitFor(() => expect(cards()).toHaveLength(2));
    const card = cardNamed('Client Projects');
    expect(card).toHaveTextContent('3 boards');
    expect(within(card).getByRole('button', { name: 'Archive Client Projects' })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Move Client Projects to Trash' })).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: /Permanently delete/ })).toBeNull();
  });

  it('archiving asks first, then hides it from Active and shows it under Archived with Restore', async () => {
    show();
    await waitFor(() => expect(cards()).toHaveLength(2));
    fireEvent.click(within(cardNamed('Client Projects')).getByRole('button', { name: 'Archive Client Projects' }));
    expect(confirmSpy).toHaveBeenCalledWith('Archive "Client Projects"? Its 3 boards leave your active lists. You can restore it later.');
    await waitFor(() => expect(cards()).toHaveLength(1));
    expect(cardNamed('Operations')).toBeTruthy();
    expect(fake.boardsOf('ws-a').every((b) => b.archived_at)).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Archived (1)' }));
    const archived = cardNamed('Client Projects');
    fireEvent.click(within(archived).getByRole('button', { name: 'Restore Client Projects' }));
    await waitFor(() => expect(fake.boardsOf('ws-a').every((b) => !b.archived_at)).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Active' }));
    await waitFor(() => expect(cards()).toHaveLength(2));
  });

  it('does nothing when the confirmation is cancelled', async () => {
    confirmSpy.mockReturnValue(false);
    show();
    await waitFor(() => expect(cards()).toHaveLength(2));
    fireEvent.click(within(cardNamed('Operations')).getByRole('button', { name: 'Move Operations to Trash' }));
    expect(fake.boardsOf('ws-b').every((b) => !b.deleted_at)).toBe(true);
  });

  it('Trash shows Restore and Permanently delete (with the "cannot be undone" question), removing only that workspace', async () => {
    show();
    await waitFor(() => expect(cards()).toHaveLength(2));
    fireEvent.click(within(cardNamed('Client Projects')).getByRole('button', { name: 'Move Client Projects to Trash' }));
    expect(confirmSpy).toHaveBeenLastCalledWith('Move "Client Projects" to Trash? Its 3 boards leave your lists. You can restore it later.');
    await waitFor(() => expect(cards()).toHaveLength(1));

    fireEvent.click(screen.getByRole('button', { name: 'Trash (1)' }));
    const trashed = cardNamed('Client Projects');
    expect(within(trashed).getByRole('button', { name: 'Restore Client Projects' })).toBeInTheDocument();
    fireEvent.click(within(trashed).getByRole('button', { name: 'Permanently delete Client Projects' }));
    expect(confirmSpy).toHaveBeenLastCalledWith('Permanently delete "Client Projects", its 3 boards and their tasks? This cannot be undone.');
    await waitFor(() => expect(fake.boardsOf('ws-a')).toHaveLength(0));
    expect(fake.boardsOf('ws-b')).toHaveLength(2);
    expect(fake.boardsOf('ws-c')).toHaveLength(2);
    await waitFor(() => expect(screen.getByText('Trash is empty.')).toBeInTheDocument());
  });

  it('archived and trashed workspaces are hidden from the active list on load', async () => {
    fake.boardsOf('ws-a').forEach((b) => { b.archived_at = '2027-01-01T00:00:00Z'; });
    fake.boardsOf('ws-b').forEach((b) => { b.deleted_at = '2027-01-01T00:00:00Z'; });
    show();
    await waitFor(() => expect(screen.getByText('Nothing created from templates yet')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Archived (1)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trash (1)' })).toBeInTheDocument();
  });

  it('a demo (view-only) account sees the refusal message and the workspace stays', async () => {
    fake.state.demo = true;
    show();
    await waitFor(() => expect(cards()).toHaveLength(2));
    fireEvent.click(within(cardNamed('Client Projects')).getByRole('button', { name: 'Archive Client Projects' }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({ title: 'Not changed', description: DEMO_READONLY_MESSAGE, variant: 'destructive' })));
    expect(cards()).toHaveLength(2);
    expect(fake.boardsOf('ws-a').every((b) => !b.archived_at)).toBe(true);
  });
});

describe('Workspaces: one-board projects made from templates', () => {
  const project = () => fake.tables.projects.find((p) => p.id === 'proj-bp');

  beforeEach(() => {
    fake.addTemplateProject('proj-bp', 'Business Planning for B2BNEST 2027', 'Business Planning');
    fake.addTemplateProject('proj-other', 'Other company plan', 'Business Planning', 'org-2');
    // A project someone started themselves (no template) is not listed here.
    fake.tables.projects.push({ id: 'proj-own', name: 'My own project', organization_id: 'org-1', created_at: '2027-01-06T00:00:00Z', archived_at: null, deleted_at: null, custom_fields: { workspace: null } });
  });

  it('lists them with a Project label and a link to open them in Projects, and says what the page holds', async () => {
    show();
    await waitFor(() => expect(cards()).toHaveLength(3));
    expect(screen.getByText('Everything you created from templates in Acme.')).toBeInTheDocument();
    const card = cardNamed('Business Planning for B2BNEST 2027');
    expect(card).toHaveTextContent('Project');
    expect(card).toHaveTextContent('1 board · from Business Planning');
    expect(within(card).getByRole('link', { name: 'Open in Projects' })).toHaveAttribute('href', '/project-management?project=proj-bp&view=kanban');
    expect(within(cardNamed('Client Projects')).getByText('Workspace')).toBeInTheDocument();
    expect(screen.queryByText('My own project')).toBeNull();
    expect(screen.queryByText('Other company plan')).toBeNull();
  });

  it('archive, restore, trash and permanent delete work on that one project and its tasks only', async () => {
    show();
    await waitFor(() => expect(cards()).toHaveLength(3));
    const name = 'Business Planning for B2BNEST 2027';
    fireEvent.click(within(cardNamed(name)).getByRole('button', { name: `Archive ${name}` }));
    expect(confirmSpy).toHaveBeenLastCalledWith(`Archive "${name}"? It leaves your active lists. You can restore it later.`);
    await waitFor(() => expect(project()?.archived_at).toBeTruthy());
    await waitFor(() => expect(cards()).toHaveLength(2));
    expect(fake.boardsOf('ws-a').every((b) => !b.archived_at)).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Archived (1)' }));
    fireEvent.click(within(cardNamed(name)).getByRole('button', { name: `Restore ${name}` }));
    await waitFor(() => expect(project()?.archived_at).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Active' }));
    await waitFor(() => expect(cards()).toHaveLength(3));
    fireEvent.click(within(cardNamed(name)).getByRole('button', { name: `Move ${name} to Trash` }));
    await waitFor(() => expect(project()?.deleted_at).toBeTruthy());
    fireEvent.click(await screen.findByRole('button', { name: 'Trash (1)' }));
    fireEvent.click(within(cardNamed(name)).getByRole('button', { name: `Permanently delete ${name}` }));
    expect(confirmSpy).toHaveBeenLastCalledWith(`Permanently delete "${name}" and its tasks? This cannot be undone.`);
    await waitFor(() => expect(project()).toBeUndefined());
    expect(fake.tables.todos.some((t) => t.id.startsWith('proj-bp-'))).toBe(false);
    expect(fake.tables.projects.find((p) => p.id === 'proj-other')).toBeTruthy();
    expect(fake.tables.todos.filter((t) => t.id.startsWith('proj-other-'))).toHaveLength(2);
    expect(fake.boardsOf('ws-a')).toHaveLength(3);
    expect(toastSpy).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Project deleted permanently' }));
  });

  it('a refused project says so plainly and stays', async () => {
    fake.state.refused.add('proj-bp');
    show();
    await waitFor(() => expect(cards()).toHaveLength(3));
    const name = 'Business Planning for B2BNEST 2027';
    fireEvent.click(within(cardNamed(name)).getByRole('button', { name: `Archive ${name}` }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Not changed', description: 'You do not have permission to archive this project. Ask its creator or a company admin.',
    })));
    expect(project()?.archived_at).toBeNull();
  });
});
