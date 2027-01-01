/**
 * Archive, Trash, Restore and Permanently delete for workspaces made from templates.
 *
 * A workspace is every project (board) in the company that shares `custom_fields.workspace.id`. It uses the same
 * columns and rules as the Projects list (`projects.archived_at`, `projects.deleted_at`), and every action applies to
 * all boards of the workspace together:
 * - Archive sets `archived_at` on the boards that are not in Trash; Restore (from Archived) clears it.
 * - Move to Trash sets `deleted_at` on every board; Restore (from Trash) clears it, so a workspace archived before it
 *   was trashed goes back to Archived, as in the Projects list.
 * - Permanently delete removes the boards in Trash and their tasks. Only boards already in Trash are deleted.
 *
 * Permissions stay in the database (RLS and the demo read-only guard). A row the database refuses is not an error
 * there, just not changed, so every write asks for the changed ids back and checks that all boards changed. If only
 * some did, the ones that changed are put back, so a workspace is never left half archived or half in Trash.
 *
 * A template that makes one board creates a plain project (no workspace id). The Workspaces page lists those too, as
 * one-board entries (`single: true`), with the same actions applied to that one project.
 */
import { supabase } from '@/integrations/supabase/client';
import { DEMO_READONLY_MESSAGE, isDemoReadonlyError } from '@/lib/demoMode';

export type WorkspaceState = 'active' | 'archived' | 'trash';

export interface BoardRow {
  id: string;
  archived_at?: string | null;
  deleted_at?: string | null;
}

export const boardState = (b: BoardRow): WorkspaceState => (b.deleted_at ? 'trash' : b.archived_at ? 'archived' : 'active');

/**
 * Where a workspace is listed. Its boards normally share one state; if they do not (for example one board was archived
 * from the Projects list), the workspace is listed as active while any board is active, else archived, else in Trash.
 */
export const workspaceState = (boards: BoardRow[]): WorkspaceState =>
  boards.some((b) => boardState(b) === 'active') ? 'active' : boards.some((b) => boardState(b) === 'archived') ? 'archived' : 'trash';

export type WorkspaceAction = 'archive' | 'trash' | 'restore' | 'delete';

export interface WorkspaceRef {
  id: string;
  name: string;
  organizationId: string;
  boards: BoardRow[];
  /** A one-board project made from a template: `id` is the project id and there is no workspace id. */
  single?: boolean;
}

export interface ActionResult {
  ok: boolean;
  /** Plain message for a refusal or failure; null when ok. */
  message: string | null;
}

const NO_PERMISSION: Record<WorkspaceAction, string> = {
  archive: 'You do not have permission to archive every board in this workspace. Ask its creator or a company admin.',
  trash: 'You do not have permission to move every board in this workspace to Trash. Ask its creator or a company admin.',
  restore: 'You do not have permission to restore every board in this workspace. Ask its creator or a company admin.',
  delete: 'You do not have permission to delete every board in this workspace. Ask its creator or the company owner.',
};

const NO_PERMISSION_SINGLE: Record<WorkspaceAction, string> = {
  archive: 'You do not have permission to archive this project. Ask its creator or a company admin.',
  trash: 'You do not have permission to move this project to Trash. Ask its creator or a company admin.',
  restore: 'You do not have permission to restore this project. Ask its creator or a company admin.',
  delete: 'You do not have permission to delete this project. Ask its creator or the company owner.',
};

const boardWord = (n: number) => `${n} ${n === 1 ? 'board' : 'boards'}`;

/** The confirmation shown before each action (null: no confirmation, as for Restore in the Projects list). */
export function confirmText(action: WorkspaceAction, ws: Pick<WorkspaceRef, 'name' | 'boards' | 'single'>): string | null {
  const n = ws.boards.length;
  if (ws.single) {
    switch (action) {
      case 'archive': return `Archive "${ws.name}"? It leaves your active lists. You can restore it later.`;
      case 'trash': return `Move "${ws.name}" to Trash? It leaves your lists. You can restore it later.`;
      case 'delete': return `Permanently delete "${ws.name}" and its tasks? This cannot be undone.`;
      default: return null;
    }
  }
  switch (action) {
    case 'archive':
      return `Archive "${ws.name}"? Its ${boardWord(n)} leave your active lists. You can restore it later.`;
    case 'trash':
      return `Move "${ws.name}" to Trash? Its ${boardWord(n)} leave your lists. You can restore it later.`;
    case 'delete':
      return `Permanently delete "${ws.name}", its ${boardWord(n)} and their tasks? This cannot be undone.`;
    default:
      return null;
  }
}

export const DONE_TEXT: Record<WorkspaceAction, string> = {
  archive: 'Workspace archived',
  trash: 'Moved to Trash',
  restore: 'Workspace restored',
  delete: 'Workspace deleted permanently',
};

export const DONE_TEXT_SINGLE: Record<WorkspaceAction, string> = {
  archive: 'Project archived',
  trash: 'Moved to Trash',
  restore: 'Project restored',
  delete: 'Project deleted permanently',
};

const failure = (action: WorkspaceAction, error: unknown, single?: boolean): ActionResult => ({
  ok: false,
  message: error ? (isDemoReadonlyError(error) ? DEMO_READONLY_MESSAGE : textOf(error)) : (single ? NO_PERMISSION_SINGLE : NO_PERMISSION)[action],
});

function textOf(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string') return (e as { message: string }).message;
  return String(e ?? 'Something went wrong. Please try again.');
}

type Patch = { archived_at?: string | null; deleted_at?: string | null };

/** Update the given boards of this workspace only, and return the ids the database actually changed. */
async function patchBoards(ws: WorkspaceRef, ids: string[], patch: Patch) {
  const q = supabase
    .from('projects')
    .update(patch as never)
    .in('id', ids)
    .eq('organization_id', ws.organizationId);
  const { data, error } = await (ws.single ? q : q.eq('custom_fields->workspace->>id', ws.id)).select('id');
  return { changed: ((data ?? []) as { id: string }[]).map((r) => r.id), error };
}

/** Which boards an action touches, and the change. */
function plan(action: Exclude<WorkspaceAction, 'delete'>, ws: WorkspaceRef): { ids: string[]; patch: Patch; undo: Patch } | null {
  const now = new Date().toISOString();
  if (action === 'archive') {
    const ids = ws.boards.filter((b) => !b.deleted_at).map((b) => b.id);
    return { ids, patch: { archived_at: now }, undo: { archived_at: null } };
  }
  if (action === 'trash') return { ids: ws.boards.map((b) => b.id), patch: { deleted_at: now }, undo: { deleted_at: null } };
  // Restore: from Trash clears deleted_at; from Archived clears archived_at.
  const state = workspaceState(ws.boards);
  if (state === 'trash') return { ids: ws.boards.map((b) => b.id), patch: { deleted_at: null }, undo: { deleted_at: now } };
  if (state === 'archived') {
    const ids = ws.boards.filter((b) => !b.deleted_at).map((b) => b.id);
    return { ids, patch: { archived_at: null }, undo: { archived_at: now } };
  }
  return null;
}

export async function runWorkspaceAction(action: WorkspaceAction, ws: WorkspaceRef): Promise<ActionResult> {
  if (action === 'delete') return permanentlyDelete(ws);
  const p = plan(action, ws);
  if (!p || p.ids.length === 0) return { ok: true, message: null };
  const { changed, error } = await patchBoards(ws, p.ids, p.patch);
  if (!error && changed.length === p.ids.length) return { ok: true, message: null };
  // Keep the workspace together: put back any board that did change.
  if (changed.length > 0) await patchBoards(ws, changed, p.undo);
  return failure(action, error, ws.single);
}

/** Only boards already in Trash are deleted, with their tasks (tasks would otherwise be left without a board). */
async function permanentlyDelete(ws: WorkspaceRef): Promise<ActionResult> {
  const ids = ws.boards.filter((b) => b.deleted_at).map((b) => b.id);
  if (ids.length === 0 || ids.length !== ws.boards.length) {
    return { ok: false, message: ws.single ? 'Move the project to Trash before deleting it permanently.' : 'Move the whole workspace to Trash before deleting it permanently.' };
  }
  // Task ids first: deleting a board sets its tasks' project_id to null, so they could not be found afterwards.
  const { data: taskRows, error: readError } = await supabase
    .from('todos').select('id, project_id').in('project_id', ids).eq('organization_id', ws.organizationId);
  if (readError) return failure('delete', readError, ws.single);
  const del = supabase
    .from('projects').delete()
    .in('id', ids)
    .eq('organization_id', ws.organizationId);
  const { data, error } = await (ws.single ? del : del.eq('custom_fields->workspace->>id', ws.id))
    .not('deleted_at', 'is', null)
    .select('id');
  const deleted = new Set(((data ?? []) as { id: string }[]).map((r) => r.id));
  // Remove the tasks of every board that was deleted, even if another board was refused.
  const taskIds = ((taskRows ?? []) as { id: string; project_id: string }[]).filter((t) => deleted.has(t.project_id)).map((t) => t.id);
  let taskError: unknown = null;
  if (taskIds.length) {
    ({ error: taskError } = await supabase.from('todos').delete().in('id', taskIds).eq('organization_id', ws.organizationId));
  }
  if (error || deleted.size !== ids.length) return failure('delete', error, ws.single);
  if (taskError) return { ok: false, message: `${ws.single ? 'The project was' : 'The boards were'} deleted, but some of ${ws.single ? 'its' : 'their'} tasks were not: ${textOf(taskError)}` };
  return { ok: true, message: null };
}
