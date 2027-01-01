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
    await waitFor(() => expect(screen.getByText('No workspaces yet')).toBeInTheDocument());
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
