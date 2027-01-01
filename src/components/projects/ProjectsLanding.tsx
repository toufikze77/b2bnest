import { useEffect, useMemo, useState } from 'react';
import { FolderOpen, Plus, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { createdText, duplicateNames, formatShortDate, isDuplicate } from '@/lib/workspaceEntries';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from '@/components/ui/use-toast';
import ProjectCard from '@/components/cards/ProjectCard';
import { bulkConfirmText, bulkResultText, runProjectAction, type ProjectAction } from '@/lib/projectBulk';
import { templateNameOf } from '@/lib/taskDisplay';

export type ProjectsView = 'active' | 'archived' | 'trash';

export interface LandingProject {
  id: string;
  name: string;
  description: string;
  status: string;
  progress: number;
  deadline?: Date | null;
  client?: string;
  members: string[];
  color?: string;
  custom_fields?: unknown;
  created_at?: string;
}

const workspaceOf = (p: LandingProject): { id: string; name: string } | null => {
  const ws = (p.custom_fields as { workspace?: { id?: unknown; name?: unknown } | null } | null | undefined)?.workspace;
  return ws && typeof ws.id === 'string' ? { id: ws.id, name: typeof ws.name === 'string' && ws.name ? ws.name : 'Workspace' } : null;
};

type Handler = (project: LandingProject) => void;

interface Props {
  view: ProjectsView;
  onViewChange: (view: ProjectsView) => void;
  active: LandingProject[];
  archived: LandingProject[];
  trash: LandingProject[];
  onOpen: Handler;
  onNewProject: () => void;
  onEdit: Handler;
  onShare: Handler;
  onArchive: Handler;
  onUnarchive: Handler;
  onTrash: Handler;
  onRestore: Handler;
  onPermanentDelete: Handler;
  /** Reload the lists after a bulk action. */
  onChanged: () => void | Promise<void>;
}

/** "Projects" and "All tasks" at the top of Projects & tasks. */
export function PmSectionNav({ current, onProjects, onAllTasks }: { current: 'projects' | 'tasks'; onProjects: () => void; onAllTasks: () => void }) {
  return (
    <nav aria-label="Projects and tasks" className="flex flex-wrap items-center gap-1 border-b border-border">
      {([['projects', 'Projects', onProjects], ['tasks', 'All tasks', onAllTasks]] as const).map(([id, label, go]) => (
        <button
          key={id}
          type="button"
          onClick={go}
          aria-current={current === id ? 'page' : undefined}
          className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            current === id ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}

const VIEWS: { id: ProjectsView; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'archived', label: 'Archived' },
  { id: 'trash', label: 'Trash' },
];

/** The Projects landing page: the project list first, with Active / Archived / Trash, New Project and bulk actions. */
export default function ProjectsLanding(props: Props) {
  const { view, onViewChange, active, archived, trash } = props;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  useEffect(() => { setSelected(new Set()); }, [view]);

  const inTab = view === 'trash' ? trash : view === 'archived' ? archived : active;
  // Search by project name and template name, within the current tab.
  const q = query.trim().toLowerCase();
  const list = q
    ? inTab.filter((p) => [p.name, templateNameOf(p.custom_fields) ?? ''].some((t) => t.toLowerCase().includes(q)))
    : inTab;
  const dupes = useMemo(() => duplicateNames(inTab), [inTab]);
  // Workspaces by id across all tabs: their earliest board date, and which names are used by two or more workspaces.
  const workspaceInfo = useMemo(() => {
    const firstDate = new Map<string, string>();
    const names = new Map<string, Set<string>>();
    for (const p of [...active, ...archived, ...trash]) {
      const ws = workspaceOf(p);
      if (!ws) continue;
      const at = p.created_at ?? '';
      if (at && (!firstDate.has(ws.id) || at < firstDate.get(ws.id)!)) firstDate.set(ws.id, at);
      const key = ws.name.trim().toLowerCase();
      names.set(key, (names.get(key) ?? new Set()).add(ws.id));
    }
    return { firstDate, names };
  }, [active, archived, trash]);
  const workspaceBadge = (p: LandingProject) => {
    const ws = workspaceOf(p);
    if (!ws) return null;
    const twin = (workspaceInfo.names.get(ws.name.trim().toLowerCase())?.size ?? 0) > 1;
    const at = workspaceInfo.firstDate.get(ws.id);
    return { ...ws, dateText: twin && at ? `created ${formatShortDate(at)}` : null };
  };
  const count: Record<ProjectsView, number> = { active: active.length, archived: archived.length, trash: trash.length };
  // Drop selections that are no longer in this list (after a reload).
  const chosen = list.filter((p) => selected.has(p.id)).map((p) => p.id);

  const toggle = (id: string, on: boolean) => setSelected((prev) => {
    const next = new Set(prev);
    if (on) next.add(id); else next.delete(id);
    return next;
  });

  const runBulk = async (action: ProjectAction) => {
    if (chosen.length === 0 || busy) return;
    if ((action === 'archive' || action === 'trash') && !window.confirm(bulkConfirmText(action, chosen.length))) return;
    setBusy(true);
    const result = await runProjectAction(action, chosen);
    setBusy(false);
    const summary = bulkResultText(action, result);
    if (result.changed.length === 0) toast({ title: 'Not changed', description: result.message ?? undefined, variant: 'destructive' });
    else if (result.refused) toast({ title: 'Some projects were not changed', description: `${summary} ${result.message ?? ''}`.trim(), variant: 'destructive' });
    else toast({ title: summary });
    setSelected(new Set());
    await props.onChanged();
  };

  return (
    <section aria-labelledby="projects-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="projects-heading" className="text-xl font-semibold">
          {view === 'trash' ? `Trash (${trash.length})` : view === 'archived' ? `Archived (${archived.length})` : 'Active Projects'}
        </h2>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Show projects">
          {VIEWS.map((v) => (
            <Button key={v.id} size="sm" variant={view === v.id ? 'default' : 'outline'} aria-pressed={view === v.id} onClick={() => onViewChange(v.id)}>
              {v.label}{v.id !== 'active' && count[v.id] ? ` (${count[v.id]})` : ''}
            </Button>
          ))}
          <Button variant="outline" onClick={props.onNewProject}>
            <Plus className="mr-2 h-4 w-4" />
            New Project
          </Button>
        </div>
      </div>

      {inTab.length > 0 && (
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or template"
            aria-label="Search projects"
            className="pl-8"
          />
        </div>
      )}

      {q && list.length === 0 && (
        <p role="status" className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
          No matches for “{query.trim()}”.{' '}
          <button type="button" className="text-primary hover:underline" onClick={() => setQuery('')}>Clear</button>
        </p>
      )}

      {list.length > 0 && (
        <div role="toolbar" aria-label="Selected projects" className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
          <span className="text-muted-foreground" aria-live="polite">{chosen.length ? `${chosen.length} selected` : 'Tick projects to act on several at once.'}</span>
          {chosen.length < list.length && (
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set(list.map((p) => p.id)))}>Select all</Button>
          )}
          {chosen.length > 0 && (
            <>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
              {view === 'active' && (
                <>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => runBulk('archive')}>Archive selected</Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => runBulk('trash')}>Move to Trash selected</Button>
                </>
              )}
              {view === 'archived' && (
                <Button size="sm" variant="outline" disabled={busy} onClick={() => runBulk('unarchive')}>Restore selected</Button>
              )}
              {view === 'trash' && (
                <Button size="sm" variant="outline" disabled={busy} onClick={() => runBulk('restore')}>Restore selected</Button>
              )}
            </>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {list.map((project) => (
          <ProjectCard
            key={project.id}
            project={{ ...project, team_members: project.members, deadline: project.deadline ? project.deadline.toISOString().split('T')[0] : undefined }}
            templateName={templateNameOf(project.custom_fields)}
            createdText={project.created_at ? createdText(project.created_at) : null}
            workspace={workspaceBadge(project)}
            duplicateName={isDuplicate(dupes, project.name)}
            selected={selected.has(project.id)}
            onSelectChange={(on) => toggle(project.id, on)}
            isTrashed={view === 'trash'}
            isArchived={view === 'archived'}
            onClick={() => { if (view === 'active') props.onOpen(project); }}
            onEdit={() => props.onEdit(project)}
            onShare={() => props.onShare(project)}
            onDelete={() => props.onTrash(project)}
            onArchive={() => props.onArchive(project)}
            onUnarchive={() => props.onUnarchive(project)}
            onRestore={() => props.onRestore(project)}
            onPermanentDelete={() => props.onPermanentDelete(project)}
          />
        ))}

        {view === 'active' && active.length === 0 && (
          <Card className="border-2 border-dashed border-border">
            <CardContent className="p-6 text-center">
              <FolderOpen className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
              <h4 className="mb-2 font-medium">No projects yet</h4>
              <p className="mb-4 text-sm text-muted-foreground">Get started by creating your first project</p>
              <Button onClick={props.onNewProject}>
                <Plus className="mr-2 h-4 w-4" />
                Create Project
              </Button>
            </CardContent>
          </Card>
        )}
        {view === 'archived' && archived.length === 0 && (
          <Card className="col-span-full border-2 border-dashed border-border">
            <CardContent className="p-6 text-center text-sm text-muted-foreground">No archived projects.</CardContent>
          </Card>
        )}
        {view === 'trash' && trash.length === 0 && (
          <Card className="col-span-full border-2 border-dashed border-border">
            <CardContent className="p-6 text-center text-sm text-muted-foreground">Trash is empty.</CardContent>
          </Card>
        )}
      </div>
    </section>
  );
}
