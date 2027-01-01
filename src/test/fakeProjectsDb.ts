/**
 * A small in-memory stand-in for the `projects` and `todos` tables, for workspace archive / trash tests. It supports
 * the query shapes used by src/lib/workspaceLifecycle.ts and the Workspaces pages, and behaves like the database on
 * refusals: a row the caller may not change is silently left out (as RLS does), and a demo account gets the demo
 * guard's error for any write.
 */
export interface ProjectRow {
  id: string; name: string; organization_id: string; created_at: string;
  archived_at: string | null; deleted_at: string | null;
  custom_fields: { workspace: { id: string; name: string; board_index: number; board_count: number } | null; source_template_name?: string; source_template_slug?: string };
}
export interface TodoRow { id: string; project_id: string | null; organization_id: string; title: string }

type Row = Record<string, unknown>;
type Filter = (r: Row) => boolean;

const get = (r: Row, col: string): unknown => {
  // 'custom_fields->workspace->>id'
  if (col.includes('->')) {
    const [base, ...path] = col.split(/->>?/);
    let v: unknown = r[base];
    for (const k of path) v = v && typeof v === 'object' ? (v as Row)[k] : undefined;
    return v ?? null;
  }
  return r[col] ?? null;
};

/** Applies a select list such as 'id, name, workspace:custom_fields->workspace', as PostgREST does. */
const project = (r: Row, cols: string): Row => {
  if (cols.trim() === '*') return JSON.parse(JSON.stringify(r)) as Row;
  const out: Row = {};
  for (const part of cols.split(',').map((c) => c.trim()).filter(Boolean)) {
    const [alias, path] = part.includes(':') ? part.split(':') : [part.split(/->>?/).pop()!, part];
    const v = get(r, path);
    out[alias] = v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v;
  }
  return out;
};

export function createFakeDb() {
  const tables: { projects: ProjectRow[]; todos: TodoRow[] } = { projects: [], todos: [] };
  const state = {
    /** Rows (by id) that the current user may not update or delete: silently skipped. */
    refused: new Set<string>(),
    demo: false,
  };

  const from = (table: 'projects' | 'todos') => {
    const filters: Filter[] = [];
    let op: 'select' | 'update' | 'delete' = 'select';
    let patch: Row = {};
    let returning = false;
    let order: { col: string; asc: boolean } | null = null;
    let limit: number | null = null;
    let columns = '*';
    const chain = {
      select: (cols?: string) => { if (op !== 'select') returning = true; else columns = cols ?? '*'; return chain; },
      update: (p: Row) => { op = 'update'; patch = p; return chain; },
      delete: () => { op = 'delete'; return chain; },
      eq: (c: string, v: unknown) => { filters.push((r) => get(r, c) === v); return chain; },
      in: (c: string, vs: unknown[]) => { filters.push((r) => vs.includes(get(r, c))); return chain; },
      is: (c: string, v: null) => { filters.push((r) => get(r, c) === v); return chain; },
      not: (c: string, _op: 'is', v: null) => { filters.push((r) => get(r, c) !== v); return chain; },
      order: (c: string, o?: { ascending?: boolean }) => { order = { col: c, asc: o?.ascending !== false }; return chain; },
      limit: (n: number) => { limit = n; return chain; },
      then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(run()).then(res, rej),
    };
    const run = () => {
      const rows = tables[table] as unknown as Row[];
      const match = rows.filter((r) => filters.every((f) => f(r)));
      if (op === 'select') {
        const data = [...match];
        if (order) { const { col, asc } = order; data.sort((a, b) => String(get(a, col)).localeCompare(String(get(b, col))) * (asc ? 1 : -1)); }
        return { data: (limit === null ? data : data.slice(0, limit)).map((r) => project(r, columns)), error: null };
      }
      if (state.demo) return { data: null, error: { message: 'This is a demo account. It is view only.', code: '42501' } };
      const allowed = match.filter((r) => !state.refused.has(String(r.id)));
      if (op === 'update') for (const r of allowed) Object.assign(r, patch);
      if (op === 'delete') {
        const gone = new Set(allowed.map((r) => r.id));
        (tables as unknown as Record<string, Row[]>)[table] = rows.filter((r) => !gone.has(r.id));
        if (table === 'projects') for (const t of tables.todos) if (gone.has(t.project_id)) t.project_id = null; // ON DELETE SET NULL
      }
      return { data: returning ? allowed.map((r) => ({ id: r.id })) : null, error: null };
    };
    return chain;
  };

  /** Adds a workspace made from a template: `boards` projects sharing one workspace id, each with `tasksPerBoard` tasks. */
  const addWorkspace = (id: string, name: string, boards: number, organizationId = 'org-1', tasksPerBoard = 2) => {
    for (let i = 0; i < boards; i++) {
      const pid = `${id}-b${i + 1}`;
      tables.projects.push({
        id: pid, name: `${name} board ${i + 1}`, organization_id: organizationId, created_at: `2027-01-0${i + 1}T00:00:00Z`,
        archived_at: null, deleted_at: null,
        custom_fields: { workspace: { id, name, board_index: i, board_count: boards }, source_template_name: name },
      });
      for (let t = 0; t < tasksPerBoard; t++) tables.todos.push({ id: `${pid}-t${t + 1}`, project_id: pid, organization_id: organizationId, title: `Task ${t + 1}` });
    }
  };

  /** Adds a one-board project made from a template (no workspace id), as a single-board template creates. */
  const addTemplateProject = (id: string, name: string, template: string, organizationId = 'org-1', tasks = 2, createdAt = '2027-01-05T00:00:00Z') => {
    tables.projects.push({
      id, name, organization_id: organizationId, created_at: createdAt, archived_at: null, deleted_at: null,
      custom_fields: { workspace: null, source_template_name: template, source_template_slug: template.toLowerCase().replace(/\W+/g, '-') },
    });
    for (let t = 0; t < tasks; t++) tables.todos.push({ id: `${id}-t${t + 1}`, project_id: id, organization_id: organizationId, title: `Task ${t + 1}` });
  };

  const boardsOf = (wsId: string) => tables.projects.filter((p) => p.custom_fields.workspace?.id === wsId);
  const reset = () => { tables.projects = []; tables.todos = []; state.refused.clear(); state.demo = false; };

  return { tables, state, client: { from }, addWorkspace, addTemplateProject, boardsOf, reset };
}
