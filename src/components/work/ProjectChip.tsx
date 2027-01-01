import { Link } from 'react-router-dom';
import { FolderKanban } from 'lucide-react';
import { projectHref } from '@/lib/pmView';
import { cn } from '@/lib/utils';

interface Props {
  projectId?: string | null;
  name?: string | null;
  /** Quieter style, for views that already show one project. */
  subtle?: boolean;
  className?: string;
}

/** The project a task belongs to, as a small link that opens the project. */
export function ProjectChip({ projectId, name, subtle, className }: Props) {
  if (!projectId || !name || name === 'No project') {
    return subtle ? null : <span className={cn('text-xs text-muted-foreground', className)}>No project</span>;
  }
  return (
    <Link
      to={projectHref(projectId)}
      onClick={(e) => e.stopPropagation()}
      data-testid="project-chip"
      aria-label={`Project: ${name}. Open project`}
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-xs hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        subtle ? 'text-muted-foreground' : 'border border-border bg-muted font-medium text-foreground',
        className,
      )}
    >
      <FolderKanban className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span className="truncate">{name}</span>
    </Link>
  );
}
