import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LayoutGrid, Loader2, AlertCircle, Search } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useActiveOrganization } from '@/contexts/OrganizationContext';
import { PageContainer } from '@/components/ui/page-container';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/use-toast';
import { projectHref } from '@/lib/pmView';
import {
  DONE_TEXT, DONE_TEXT_SINGLE, confirmText, runWorkspaceAction,
  type WorkspaceAction, type WorkspaceState,
} from '@/lib/workspaceLifecycle';
import {
  ENTRY_COLUMNS, createdText, duplicateNames, entryMatches, groupEntries, isDuplicate,
  type Entry, type EntryRow,
} from '@/lib/workspaceEntries';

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

const boardCount = (e: Entry) =>
  e.single ? '1 board'
    : e.boards.length < e.totalBoards ? `${e.boards.length} of ${e.totalBoards} boards`
    : `${e.boards.length} ${e.boards.length === 1 ? 'board' : 'boards'}`;

/**
 * Every project in the company, as Workspaces (boards sharing a workspace id) and one-board Projects, in the same
 * Active / Archived / Trash tabs as the Projects list. See src/lib/workspaceEntries.ts.
 */
export default function WorkspacesIndex() {
  const { organizationId, organization } = useActiveOrganization();
  const [items, setItems] = useState<Entry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<WorkspaceState>('active');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setItems(null);
    setError(null);
    if (!organizationId) { setItems([]); return; }
    // One query for the whole company, reading only the columns the page shows.
    supabase
      .from('projects')
      .select(ENTRY_COLUMNS)
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) { setError(error.message); return; }
        setItems(groupEntries((data ?? []) as unknown as EntryRow[]));
      });
    return () => { cancelled = true; };
  }, [organizationId, nonce]);

  const act = useCallback(async (action: WorkspaceAction, w: Entry) => {
    if (!organizationId) return;
    const question = confirmText(action, w);
    if (question && !window.confirm(question)) return;
    setBusy(w.key);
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
  const inTab = useMemo(() => items?.filter((w) => w.state === view) ?? null, [items, view]);
  const shown = useMemo(() => inTab?.filter((w) => entryMatches(w, query)) ?? null, [inTab, query]);
  const dupes = useMemo(() => duplicateNames(inTab ?? []), [inTab]);

  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Workspaces</h1>
          <p className="text-sm text-muted-foreground">
            Every project and workspace in {organization?.name ?? 'the selected company'}, including those made from templates.
          </p>
        </div>
        <Button asChild><Link to="/template-center">Browse workspace templates</Link></Button>
      </div>

      {organizationId && (
        <>
          <div className="relative mb-3 max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, template or board"
              aria-label="Search workspaces and projects"
              className="pl-8"
            />
          </div>
          <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Show workspaces">
            {VIEWS.map((v) => (
              <Button key={v.id} size="sm" variant={view === v.id ? 'default' : 'outline'} aria-pressed={view === v.id} onClick={() => setView(v.id)}>
                {v.label}{v.id !== 'active' && count(v.id) ? ` (${count(v.id)})` : ''}
              </Button>
            ))}
          </div>
        </>
      )}

      {!organizationId ? (
        <p className="rounded-md border border-border p-6 text-sm text-muted-foreground">Choose a company in the top bar to see its workspaces.</p>
      ) : error ? (
        <p role="alert" className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"><AlertCircle className="h-4 w-4" />{error}</p>
      ) : shown === null || inTab === null ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading workspaces…</p>
      ) : inTab.length === 0 ? (
        view === 'active' ? (
          <div className="rounded-md border border-dashed border-border p-10 text-center">
            <LayoutGrid className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
            <p className="font-medium text-foreground">No projects or workspaces yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Use a template to create a workspace or a project, or start a project in Projects &amp; tasks.</p>
          </div>
        ) : (
          <p className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">{EMPTY_TEXT[view]}</p>
        )
      ) : shown.length === 0 ? (
        <p role="status" className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
          No matches for “{query.trim()}”.{' '}
          <button type="button" className="text-primary hover:underline" onClick={() => setQuery('')}>Clear</button>
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((w) => {
            const href = w.single ? projectHref(w.id) : `/workspaces/${w.id}`;
            const boardNames = w.boards.map((b) => b.name).join(', ');
            return (
              <li key={w.key} data-testid="workspace-card" className="flex flex-col rounded-lg border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  {view === 'active' ? (
                    <Link to={href} className="font-semibold text-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{w.name}</Link>
                  ) : (
                    <p className="font-semibold text-foreground">{w.name}</p>
                  )}
                  <span className="shrink-0 rounded-md border border-border px-1.5 py-0.5 text-xs text-muted-foreground">{w.single ? 'Project' : 'Workspace'}</span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{boardCount(w)}{w.template ? ` · from ${w.template}` : ''}</p>
                <p className="text-xs text-muted-foreground">
                  {createdText(w.createdAt)}
                  {isDuplicate(dupes, w.name) && <span data-testid="duplicate-hint" className="ml-2 rounded border border-border px-1 py-px">Duplicate name</span>}
                </p>
                {!w.single && <p className="mt-1 truncate text-xs text-muted-foreground" title={boardNames}>Boards: {boardNames}</p>}
                {w.single && view === 'active' && (
                  <Link to={href} className="mt-1 text-sm text-primary hover:underline">Open in Projects</Link>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  {view === 'active' && (
                    <>
                      <Button size="sm" variant="outline" disabled={busy === w.key} onClick={() => act('archive', w)} aria-label={`Archive ${w.name}`}>Archive</Button>
                      <Button size="sm" variant="outline" disabled={busy === w.key} onClick={() => act('trash', w)} aria-label={`Move ${w.name} to Trash`}>Move to Trash</Button>
                    </>
                  )}
                  {view !== 'active' && (
                    <Button size="sm" variant="outline" disabled={busy === w.key} onClick={() => act('restore', w)} aria-label={`Restore ${w.name}`}>Restore</Button>
                  )}
                  {view === 'archived' && (
                    <Button size="sm" variant="outline" disabled={busy === w.key} onClick={() => act('trash', w)} aria-label={`Move ${w.name} to Trash`}>Move to Trash</Button>
                  )}
                  {view === 'trash' && (
                    <Button size="sm" variant="destructive" disabled={busy === w.key} onClick={() => act('delete', w)} aria-label={`Permanently delete ${w.name}`}>Permanently delete</Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </PageContainer>
  );
}
