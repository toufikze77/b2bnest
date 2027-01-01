/**
 * The Workspaces page lists every project in the company, grouped the same way everywhere:
 * - boards sharing `custom_fields.workspace.id` are one "Workspace" entry;
 * - every other project (made from a template or not) is a one-board "Project" entry.
 *
 * Entries are split by state, so a project appears in exactly one entry of exactly one tab, the same tab it has in the
 * Projects list (Trash when `deleted_at` is set, else Archived when `archived_at` is set, else Active). A workspace
 * whose boards were moved separately (for example one board trashed from the Projects list) shows up once per tab
 * that holds some of its boards, and each entry acts on its own boards only.
 */
import { boardState, type WorkspaceState } from '@/lib/workspaceLifecycle';

/** The columns the page reads: no task rows and no large JSON. */
export const ENTRY_COLUMNS: string =
  'id, name, created_at, archived_at, deleted_at, workspace:custom_fields->workspace, template:custom_fields->>source_template_name';

export interface EntryRow {
  id: string;
  name: string | null;
  created_at: string;
  archived_at: string | null;
  deleted_at: string | null;
  workspace: { id?: string; name?: string } | null;
  template: string | null;
}

export interface EntryBoard { id: string; name: string; created_at: string; archived_at: string | null; deleted_at: string | null }

export interface Entry {
  /** React key: unique per entry. */
  key: string;
  /** Workspace id, or the project id for a one-board entry. */
  id: string;
  name: string;
  single: boolean;
  /** Template name when the item was tagged with one, else ''. */
  template: string;
  boards: EntryBoard[];
  /** Boards this workspace has in all tabs (for "2 of 3 boards"). */
  totalBoards: number;
  /** Earliest board creation time. */
  createdAt: string;
  state: WorkspaceState;
}

export function groupEntries(rows: EntryRow[]): Entry[] {
  const out: Entry[] = [];
  const byWorkspace = new Map<string, Map<WorkspaceState, Entry>>();
  const totals = new Map<string, number>();
  for (const r of rows) {
    const board: EntryBoard = { id: r.id, name: r.name || 'Untitled', created_at: r.created_at, archived_at: r.archived_at, deleted_at: r.deleted_at };
    const state = boardState(board);
    const wsId = r.workspace && typeof r.workspace === 'object' ? r.workspace.id : undefined;
    if (!wsId) {
      out.push({ key: r.id, id: r.id, name: board.name, single: true, template: r.template ?? '', boards: [board], totalBoards: 1, createdAt: r.created_at, state });
      continue;
    }
    totals.set(wsId, (totals.get(wsId) ?? 0) + 1);
    const states = byWorkspace.get(wsId) ?? new Map<WorkspaceState, Entry>();
    byWorkspace.set(wsId, states);
    const cur = states.get(state);
    if (cur) {
      cur.boards.push(board);
      if (r.created_at < cur.createdAt) cur.createdAt = r.created_at;
    } else {
      const entry: Entry = {
        key: `${wsId}:${state}`, id: wsId, name: r.workspace?.name || 'Workspace', single: false, template: r.template ?? '',
        boards: [board], totalBoards: 0, createdAt: r.created_at, state,
      };
      states.set(state, entry);
      out.push(entry);
    }
  }
  for (const e of out) {
    if (e.single) continue;
    e.totalBoards = totals.get(e.id) ?? e.boards.length;
    e.boards.sort((a, b) => a.created_at.localeCompare(b.created_at)); // boards in the order they were made
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

const norm = (s: string) => s.trim().toLowerCase();

/** Matches the entry's name, its template name and its board names. */
export function entryMatches(e: Pick<Entry, 'name' | 'template' | 'boards'>, query: string): boolean {
  const q = norm(query);
  if (!q) return true;
  return [e.name, e.template, ...e.boards.map((b) => b.name)].some((t) => norm(t ?? '').includes(q));
}

/** Names used by two or more of these items (compared without case or outer spaces). */
export function duplicateNames(items: { name: string }[]): Set<string> {
  const seen = new Map<string, number>();
  for (const i of items) seen.set(norm(i.name), (seen.get(norm(i.name)) ?? 0) + 1);
  return new Set([...seen].filter(([, n]) => n > 1).map(([k]) => k));
}
export const isDuplicate = (dupes: Set<string>, name: string) => dupes.has(norm(name));

/** "1 Jan 2027". */
export const formatShortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export const createdText = (iso: string) => `Created ${formatShortDate(iso)}`;
