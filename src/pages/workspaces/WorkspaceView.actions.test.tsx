import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb } from '@/test/fakeProjectsDb';

const db = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('@/test/fakeProjectsDb').createFakeDb> }));
const toastSpy = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (t: 'projects' | 'todos') => db.current!.client.from(t) } }));
vi.mock('@/contexts/OrganizationContext', () => ({ useActiveOrganization: () => ({ organizationId: 'org-1', organization: { name: 'Acme' } }) }));
vi.mock('@/components/ui/use-toast', () => ({ toast: (...a: unknown[]) => toastSpy(...a) }));
vi.mock('@/lib/calendarSync', () => ({ syncTaskToCalendar: vi.fn() }));

import WorkspaceView from './WorkspaceView';
import { DEMO_READONLY_MESSAGE } from '@/lib/demoMode';

const fake = createFakeDb();
db.current = fake;
const confirmSpy = vi.spyOn(window, 'confirm');

const open = () => render(
  <MemoryRouter initialEntries={['/workspaces/ws-a']}>
    <Routes>
      <Route path="/workspaces/:workspaceId" element={<WorkspaceView />} />
      <Route path="/workspaces" element={<p data-testid="index-page">Workspaces</p>} />
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  fake.reset();
  toastSpy.mockClear();
  confirmSpy.mockReset().mockReturnValue(true);
  fake.addWorkspace('ws-a', 'Client Projects', 3);
  fake.addWorkspace('ws-b', 'Operations', 2);
});

describe('Workspace view header: Archive and Move to Trash', () => {
  it('Move to Trash asks first, trashes all 3 boards, and goes back to the Workspaces list', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Move to Trash' }));
    expect(confirmSpy).toHaveBeenCalledWith('Move "Client Projects" to Trash? Its 3 boards leave your lists. You can restore it later.');
    await waitFor(() => expect(screen.getByTestId('index-page')).toBeInTheDocument());
    expect(fake.boardsOf('ws-a').every((b) => b.deleted_at)).toBe(true);
    expect(fake.boardsOf('ws-b').every((b) => !b.deleted_at)).toBe(true);
  });

  it('an archived workspace opened by link says so and offers Restore, which brings all boards back', async () => {
    fake.boardsOf('ws-a').forEach((b) => { b.archived_at = '2027-01-01T00:00:00Z'; });
    open();
    expect(await screen.findByText(/This workspace is archived\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Archive' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(fake.boardsOf('ws-a').every((b) => !b.archived_at)).toBe(true));
    expect(await screen.findByRole('button', { name: 'Archive' })).toBeInTheDocument();
  });

  it('a demo (view-only) account sees the refusal message and stays on the workspace', async () => {
    fake.state.demo = true;
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Archive' }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({ description: DEMO_READONLY_MESSAGE, variant: 'destructive' })));
    expect(screen.queryByTestId('index-page')).toBeNull();
    expect(fake.boardsOf('ws-a').every((b) => !b.archived_at)).toBe(true);
  });
});
