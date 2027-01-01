/**
 * Archive, Move to Trash, Restore and Permanently delete for projects in the Projects list, for one project or many.
 *
 * Uses the same columns as before (`projects.archived_at`, `projects.deleted_at`). Permissions stay in the database
 * (RLS and the demo read-only guard): a project the database refuses is not an error there, just not changed, so every
 * write asks for the changed ids back and reports how many changed and how many were refused.
 */
import { supabase } from '@/integrations/supabase/client';
import { DEMO_READONLY_MESSAGE, isDemoReadonlyError } from '@/lib/demoMode';

export type ProjectAction = 'archive' | 'unarchive' | 'trash' | 'restore' | 'delete';

export interface ProjectActionResult {
  changed: string[];
  refused: number;
  /** Plain message when anything was not changed; null when everything changed. */
  message: string | null;
}

const NO_PERMISSION: Record<ProjectAction, string> = {
  archive: 'You do not have permission to archive this project. Ask its creator or a company admin.',
  unarchive: 'You do not have permission to restore this project. Ask its creator or a company admin.',
  trash: 'You do not have permission to move this project to Trash. Ask its creator or a company admin.',
  restore: 'You do not have permission to restore this project. Ask its creator or a company admin.',
  delete: 'You do not have permission to delete this project. Ask its creator or the company owner.',
};

const NO_PERMISSION_MANY: Record<ProjectAction, string> = {
  archive: 'You do not have permission to archive some of these projects. Ask their creator or a company admin.',
  unarchive: 'You do not have permission to restore some of these projects. Ask their creator or a company admin.',
  trash: 'You do not have permission to move some of these projects to Trash. Ask their creator or a company admin.',
  restore: 'You do not have permission to restore some of these projects. Ask their creator or a company admin.',
  delete: 'You do not have permission to delete some of these projects. Ask their creator or the company owner.',
};

const textOf = (e: unknown): string =>
  e && typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string'
    ? (e as { message: string }).message
    : 'Something went wrong. Please try again.';

export async function runProjectAction(action: ProjectAction, ids: string[]): Promise<ProjectActionResult> {
  if (ids.length === 0) return { changed: [], refused: 0, message: null };
  const now = new Date().toISOString();
  const patch: Record<ProjectAction, Record<string, string | null> | null> = {
    archive: { archived_at: now },
    unarchive: { archived_at: null },
    trash: { deleted_at: now },
    restore: { deleted_at: null },
    delete: null,
  };
  const p = patch[action];
  // Permanent delete only removes projects already in Trash.
  const { data, error } = p
    ? await supabase.from('projects').update(p as never).in('id', ids).select('id')
    : await supabase.from('projects').delete().in('id', ids).not('deleted_at', 'is', null).select('id');
  const changed = ((data ?? []) as { id: string }[]).map((r) => r.id);
  const refused = ids.length - changed.length;
  if (!error && refused === 0) return { changed, refused: 0, message: null };
  const message = error
    ? isDemoReadonlyError(error) ? DEMO_READONLY_MESSAGE : textOf(error)
    : ids.length === 1 ? NO_PERMISSION[action] : NO_PERMISSION_MANY[action];
  return { changed, refused, message };
}

const projectWord = (n: number) => `${n} ${n === 1 ? 'project' : 'projects'}`;

/** One confirmation for the whole batch. */
export function bulkConfirmText(action: 'archive' | 'trash', n: number): string {
  return action === 'archive'
    ? `Archive ${projectWord(n)}? They leave your active lists. You can restore them later.`
    : `Move ${projectWord(n)} to Trash? They leave your lists. You can restore them later.`;
}

const DONE_VERB: Record<ProjectAction, string> = {
  archive: 'archived', unarchive: 'restored', trash: 'moved to Trash', restore: 'restored', delete: 'deleted permanently',
};

/** "3 projects archived. 1 was not changed." */
export function bulkResultText(action: ProjectAction, r: ProjectActionResult): string {
  const done = `${projectWord(r.changed.length)} ${DONE_VERB[action]}.`;
  return r.refused ? `${done} ${r.refused} ${r.refused === 1 ? 'was' : 'were'} not changed.` : done;
}
