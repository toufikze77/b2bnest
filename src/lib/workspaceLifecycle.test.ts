import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb } from '@/test/fakeProjectsDb';

const db = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('@/test/fakeProjectsDb').createFakeDb> }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (t: 'projects' | 'todos') => db.current!.client.from(t) } }));

import { confirmText, runWorkspaceAction, workspaceState, type WorkspaceAction } from './workspaceLifecycle';
import { DEMO_READONLY_MESSAGE } from './demoMode';

const fake = createFakeDb();
db.current = fake;

const ref = (id: string) => ({
  id, name: fake.boardsOf(id)[0]?.custom_fields.workspace?.name ?? id, organizationId: 'org-1',
  boards: fake.boardsOf(id).map((b) => ({ id: b.id, archived_at: b.archived_at, deleted_at: b.deleted_at })),
});
const run = (action: WorkspaceAction, id: string) => runWorkspaceAction(action, ref(id));
const states = (id: string) => fake.boardsOf(id).map((b) => (b.deleted_at ? 'trash' : b.archived_at ? 'archived' : 'active'));

beforeEach(() => {
  fake.reset();
  fake.addWorkspace('ws-a', 'Client Projects', 3);
  fake.addWorkspace('ws-b', 'Operations', 2);
});

describe('workspace archive, trash, restore and delete', () => {
  it('archiving a 3-board workspace archives all 3 boards; restoring brings all 3 back', async () => {
    expect(await run('archive', 'ws-a')).toEqual({ ok: true, message: null });
    expect(states('ws-a')).toEqual(['archived', 'archived', 'archived']);
    expect(workspaceState(ref('ws-a').boards)).toBe('archived');
    expect(states('ws-b')).toEqual(['active', 'active']); // another workspace is untouched

    expect(await run('restore', 'ws-a')).toEqual({ ok: true, message: null });
    expect(states('ws-a')).toEqual(['active', 'active', 'active']);
  });

  it('Trash then Permanently delete removes every board of that workspace and their tasks, and nothing else', async () => {
    expect((await run('trash', 'ws-a')).ok).toBe(true);
    expect(states('ws-a')).toEqual(['trash', 'trash', 'trash']);
    expect((await run('delete', 'ws-a')).ok).toBe(true);
    expect(fake.boardsOf('ws-a')).toHaveLength(0);
    expect(fake.tables.todos.filter((t) => t.id.startsWith('ws-a'))).toHaveLength(0); // no tasks left without a board
    expect(fake.boardsOf('ws-b')).toHaveLength(2);
    expect(fake.tables.todos.filter((t) => t.id.startsWith('ws-b'))).toHaveLength(4);
  });

  it('restoring from Trash brings all boards back (an archived workspace goes back to Archived, as in Projects)', async () => {
    await run('trash', 'ws-a');
    await run('restore', 'ws-a');
    expect(states('ws-a')).toEqual(['active', 'active', 'active']);
    await run('archive', 'ws-a');
    await run('trash', 'ws-a');
    await run('restore', 'ws-a');
    expect(states('ws-a')).toEqual(['archived', 'archived', 'archived']);
  });

  it('Permanently delete refuses a workspace that is not in Trash', async () => {
    const r = await run('delete', 'ws-a');
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/Move the whole workspace to Trash/);
    expect(fake.boardsOf('ws-a')).toHaveLength(3);
  });

  it('a demo (view-only) account gets the demo message and nothing changes', async () => {
    fake.state.demo = true;
    for (const action of ['archive', 'trash'] as const) {
      expect(await run(action, 'ws-a')).toEqual({ ok: false, message: DEMO_READONLY_MESSAGE });
    }
    expect(states('ws-a')).toEqual(['active', 'active', 'active']);
  });

  it('if the database refuses one board (no permission), none is changed and the reason is plain', async () => {
    fake.state.refused.add('ws-a-b2');
    const r = await run('archive', 'ws-a');
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/do not have permission to archive every board/);
    expect(states('ws-a')).toEqual(['active', 'active', 'active']); // the boards that changed were put back
    const t = await run('trash', 'ws-a');
    expect(t.ok).toBe(false);
    expect(states('ws-a')).toEqual(['active', 'active', 'active']);
  });

  it('asks before Archive, Trash and Permanently delete, naming the workspace', () => {
    const ws = { name: 'Client Projects', boards: [{ id: '1' }, { id: '2' }, { id: '3' }] };
    expect(confirmText('archive', ws)).toBe('Archive "Client Projects"? Its 3 boards leave your active lists. You can restore it later.');
    expect(confirmText('trash', ws)).toBe('Move "Client Projects" to Trash? Its 3 boards leave your lists. You can restore it later.');
    expect(confirmText('delete', ws)).toBe('Permanently delete "Client Projects", its 3 boards and their tasks? This cannot be undone.');
    expect(confirmText('restore', ws)).toBeNull();
  });
});
