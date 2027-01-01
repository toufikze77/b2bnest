import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LayoutGrid, Loader2, AlertCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useActiveOrganization } from '@/contexts/OrganizationContext';
import { PageContainer } from '@/components/ui/page-container';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';
import { projectHref } from '@/lib/pmView';
import {
  DONE_TEXT, DONE_TEXT_SINGLE, confirmText, runWorkspaceAction, workspaceState,
  type BoardRow, type WorkspaceAction, type WorkspaceState,
} from '@/lib/workspaceLifecycle';

/** A workspace (boards sharing a workspace id), or a one-board project made from a template (`single`). */
interface WorkspaceSummary { id: string; name: string; template: string; boards: BoardRow[]; state: WorkspaceState; single?: boolean; createdAt: string }

const VIEWS: { id: WorkspaceState; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'archived', label: 'Archived' },
  { id: 'trash', label: 'Trash' },
];

const EMPTY_TEXT: Record<WorkspaceState, string> = {
  active: '',
  archived: 'Nothing archived.',
  trash: 'Trash is empty.',
};

type Row = { id: string; name?: string | null; custom_fields: unknown; created_at: string; archived_at: string | null; deleted_at: string | null };
type Cf = { workspace?: { id?: string; name?: string } | null; source_template_name?: string };

export default function WorkspacesIndex() {
  const { organizationId, organization } = useActiveOrganization();
  const [items, setItems] = useState<WorkspaceSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<WorkspaceState>('active');
  const [busy, setBusy] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setItems(null);
    setError(null);
    if (!organizationId) { setItems([]); return; }
    const columns = 'id, name, custom_fields, created_at, archived_at, deleted_at';
    Promise.all([
      // Boards of multi-board workspaces.
      supabase.from('projects').select(columns)
        .eq('organization_id', organizationId)
        .not('custom_fields->workspace->>id', 'is', null)
        .order('created_at', { ascending: false }),
      // One-board projects made from a template (no workspace id).
      supabase.from('projects').select(columns)
        .eq('organization_id', organizationId)
        .not('custom_fields->>source_template_slug', 'is', null)
        .is('custom_fields->>workspace', null)
        .order('created_at', { ascending: false }),
    ]).then(([boards, singles]) => {
      if (cancelled) return;
      const err = boards.error ?? singles.error;
      if (err) { setError(err.message); return; }
      const map = new Map<string, Omit<WorkspaceSummary, 'state'>>();
      for (const row of (boards.data ?? []) as Row[]) {
        const cf = (row.custom_fields ?? {}) as Cf;
        const ws = cf.workspace;
        if (!ws?.id) continue;
        const board: BoardRow = { id: row.id, archived_at: row.archived_at, deleted_at: row.deleted_at };
        const cur = map.get(ws.id);
        if (cur) cur.boards.push(board);
        else map.set(ws.id, { id: ws.id, name: ws.name ?? 'Workspace', boards: [board], template: cf.source_template_name ?? '', createdAt: row.created_at });
      }
      const list: Omit<WorkspaceSummary, 'state'>[] = [...map.values()];
      for (const row of (singles.data ?? []) as Row[]) {
        const cf = (row.custom_fields ?? {}) as Cf;
        if (cf.workspace?.id) continue;
        list.push({
          id: row.id, name: row.name || cf.source_template_name || 'Project', single: true, createdAt: row.created_at,
          boards: [{ id: row.id, archived_at: row.archived_at, deleted_at: row.deleted_at }], template: cf.source_template_name ?? '',
        });
      }
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setItems(list.map((w) => ({ ...w, state: workspaceState(w.boards) })));
    });
    return () => { cancelled = true; };
  }, [organizationId, nonce]);

  const act = useCallback(async (action: WorkspaceAction, w: WorkspaceSummary) => {
    if (!organizationId) return;
    const question = confirmText(action, w);
    if (question && !window.confirm(question)) return;
    setBusy(w.id);
    const result = await runWorkspaceAction(action, { id: w.id, name: w.name, organizationId, boards: w.boards, single: w.single });
    setBusy(null);
    if (!result.ok) {
      toast({ title: 'Not changed', description: result.message ?? undefined, variant: 'destructive' });
      return;
    }
    toast({ title: (w.single ? DONE_TEXT_SINGLE : DONE_TEXT)[action], description: w.name });
    setNonce((n) => n + 1);
  }, [organizationId]);

  const count = (s: WorkspaceState) => items?.filter((w) => w.state === s).length ?? 0;
  const shown = items?.filter((w) => w.state === view) ?? null;

  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Workspaces</h1>
          <p className="text-sm text-muted-foreground">
            Everything you created from templates in {organization?.name ?? 'the selected company'}.
          </p>
        </div>
        <Button asChild><Link to="/template-center">Browse workspace templates</Link></Button>
      </div>

      {organizationId && (
        <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Show workspaces">
          {VIEWS.map((v) => (
            <Button key={v.id} size="sm" variant={view === v.id ? 'default' : 'outline'} aria-pressed={view === v.id} onClick={() => setView(v.id)}>
              {v.label}{v.id !== 'active' && count(v.id) ? ` (${count(v.id)})` : ''}
            </Button>
          ))}
        </div>
      )}

      {!organizationId ? (
        <p className="rounded-md border border-border p-6 text-sm text-muted-foreground">Choose a company in the top bar to see its workspaces.</p>
      ) : error ? (
        <p role="alert" className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"><AlertCircle className="h-4 w-4" />{error}</p>
      ) : shown === null ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading workspaces…</p>
      ) : shown.length === 0 ? (
        view === 'active' ? (
          <div className="rounded-md border border-dashed border-border p-10 text-center">
            <LayoutGrid className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
            <p className="font-medium text-foreground">Nothing created from templates yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Use a template to create a workspace or a project. Projects you started yourself are in Projects &amp; tasks.</p>
          </div>
        ) : (
          <p className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">{EMPTY_TEXT[view]}</p>
        )
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((w) => (
            <li key={w.id} data-testid="workspace-card" className="flex flex-col rounded-lg border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                {view === 'active' ? (
                  <Link to={w.single ? projectHref(w.id) : `/workspaces/${w.id}`} className="font-semibold text-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{w.name}</Link>
                ) : (
                  <p className="font-semibold text-foreground">{w.name}</p>
                )}
                <span className="shrink-0 rounded-md border border-border px-1.5 py-0.5 text-xs text-muted-foreground">{w.single ? 'Project' : 'Workspace'}</span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{w.boards.length} {w.boards.length === 1 ? 'board' : 'boards'}{w.template ? ` · from ${w.template}` : ''}</p>
              {w.single && (
                <Link to={projectHref(w.id)} className="mt-1 text-sm text-primary hover:underline">Open in Projects</Link>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {view === 'active' && (
                  <>
                    <Button size="sm" variant="outline" disabled={busy === w.id} onClick={() => act('archive', w)} aria-label={`Archive ${w.name}`}>Archive</Button>
                    <Button size="sm" variant="outline" disabled={busy === w.id} onClick={() => act('trash', w)} aria-label={`Move ${w.name} to Trash`}>Move to Trash</Button>
                  </>
                )}
                {view !== 'active' && (
                  <Button size="sm" variant="outline" disabled={busy === w.id} onClick={() => act('restore', w)} aria-label={`Restore ${w.name}`}>Restore</Button>
                )}
                {view === 'archived' && (
                  <Button size="sm" variant="outline" disabled={busy === w.id} onClick={() => act('trash', w)} aria-label={`Move ${w.name} to Trash`}>Move to Trash</Button>
                )}
                {view === 'trash' && (
                  <Button size="sm" variant="destructive" disabled={busy === w.id} onClick={() => act('delete', w)} aria-label={`Permanently delete ${w.name}`}>Permanently delete</Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </PageContainer>
  );
}
