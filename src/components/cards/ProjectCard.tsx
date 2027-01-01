import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { CalendarIcon, User, Users, Edit, MoreHorizontal, Trash2, Share2, RotateCcw, XCircle, Archive, ArchiveRestore } from 'lucide-react';
import { format } from 'date-fns';
import { Checkbox } from '@/components/ui/checkbox';
import { Link } from 'react-router-dom';

interface ProjectCardProps {
  project: {
    id: string;
    name: string;
    description: string;
    status: string;
    progress: number;
    deadline?: string;
    client?: string;
    team_members: string[];
    color?: string;
  };
  /** The template this project was created from, shown as a small badge. */
  templateName?: string | null;
  /** "Created 1 Jan 2027", to tell near-identical cards apart. */
  createdText?: string | null;
  /** The multi-board workspace this board belongs to; `dateText` is set when another workspace has the same name. */
  workspace?: { id: string; name: string; dateText?: string | null } | null;
  /** Another card in this list has the same name. */
  duplicateName?: boolean;
  /** When set, the card shows a tick box for bulk actions. */
  selected?: boolean;
  onSelectChange?: (selected: boolean) => void;
  isTrashed?: boolean;
  isArchived?: boolean;
  onEdit?: (project: any) => void;
  onClick?: (project: any) => void;
  onDelete?: (project: any) => void;
  onShare?: (project: any) => void;
  onRestore?: (project: any) => void;
  onPermanentDelete?: (project: any) => void;
  onArchive?: (project: any) => void;
  onUnarchive?: (project: any) => void;
}

export default function ProjectCard({ project, templateName, createdText, workspace, duplicateName, selected, onSelectChange, isTrashed, isArchived, onEdit, onClick, onDelete, onShare, onRestore, onPermanentDelete, onArchive, onUnarchive }: ProjectCardProps) {
  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'active': return 'bg-green-100 text-green-800 border-green-200';
      case 'completed': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'on-hold': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'cancelled': return 'bg-red-100 text-red-800 border-red-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const stop = (e: React.MouseEvent) => e.stopPropagation();

  return (
    <Card data-testid="project-card" className={`hover:shadow-lg transition-all ${(isTrashed || isArchived) ? 'opacity-70' : 'cursor-pointer'} ${selected ? 'ring-2 ring-primary' : ''}`} onClick={() => !isTrashed && !isArchived && onClick?.(project)}>
      <CardContent className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3 min-w-0">
            {onSelectChange && (
              <span onClick={stop} className="flex items-center">
                <Checkbox
                  checked={!!selected}
                  onCheckedChange={(v) => onSelectChange(v === true)}
                  aria-label={`Select ${project.name}`}
                />
              </span>
            )}
            <div className={`w-4 h-4 shrink-0 rounded ${project.color || 'bg-blue-500'}`} />
            <div className="min-w-0">
              <h4 className="font-semibold">{project.name}</h4>
              {templateName && (
                <span data-testid="template-badge" className="mt-0.5 inline-block rounded-md border border-border bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                  From template: {templateName}
                </span>
              )}
              {workspace && (
                <Link
                  to={`/workspaces/${workspace.id}`}
                  onClick={stop}
                  data-testid="workspace-badge"
                  className="ml-1 mt-0.5 inline-block rounded-md border border-border px-1.5 py-0.5 text-xs text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Workspace: {workspace.name}{workspace.dateText ? ` (${workspace.dateText})` : ''}
                </Link>
              )}
              {(createdText || duplicateName) && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {createdText}
                  {duplicateName && <span data-testid="duplicate-hint" className="ml-2 rounded border border-border px-1 py-px">Duplicate name</span>}
                </p>
              )}
              <p className="text-sm text-muted-foreground">{project.description}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge className={getStatusColor(project.status)}>{project.status}</Badge>
            <DropdownMenu>
              <DropdownMenuTrigger asChild onClick={stop}>
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${project.name}`}>
                  <MoreHorizontal className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" onClick={stop}>
                {!isTrashed && !isArchived && (
                  <>
                    {onEdit && (
                      <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onEdit(project); }}>
                        <Edit className="w-4 h-4 mr-2" /> Edit Project
                      </DropdownMenuItem>
                    )}
                    {onShare && (
                      <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onShare(project); }}>
                        <Share2 className="w-4 h-4 mr-2" /> Share
                      </DropdownMenuItem>
                    )}
                    {onArchive && (
                      <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onArchive(project); }}>
                        <Archive className="w-4 h-4 mr-2" /> Archive
                      </DropdownMenuItem>
                    )}
                    {onDelete && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-red-600" onClick={(e) => { e.stopPropagation(); onDelete(project); }}>
                          <Trash2 className="w-4 h-4 mr-2" /> Move to Trash
                        </DropdownMenuItem>
                      </>
                    )}
                  </>
                )}
                {isArchived && (
                  <>
                    {onUnarchive && (
                      <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onUnarchive(project); }}>
                        <ArchiveRestore className="w-4 h-4 mr-2" /> Unarchive
                      </DropdownMenuItem>
                    )}
                    {onDelete && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-red-600" onClick={(e) => { e.stopPropagation(); onDelete(project); }}>
                          <Trash2 className="w-4 h-4 mr-2" /> Move to Trash
                        </DropdownMenuItem>
                      </>
                    )}
                  </>
                )}
                {isTrashed && (
                  <>
                    {onRestore && (
                      <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onRestore(project); }}>
                        <RotateCcw className="w-4 h-4 mr-2" /> Restore
                      </DropdownMenuItem>
                    )}
                    {onPermanentDelete && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-red-600" onClick={(e) => { e.stopPropagation(); onPermanentDelete(project); }}>
                          <XCircle className="w-4 h-4 mr-2" /> Delete Permanently
                        </DropdownMenuItem>
                      </>
                    )}
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-sm mb-1">
              <span>Progress</span>
              <span>{project.progress}%</span>
            </div>
            <div className="w-full bg-muted rounded-full h-2">
              <div className="bg-primary h-2 rounded-full transition-all" style={{ width: `${project.progress}%` }} />
            </div>
          </div>

          {project.deadline && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <CalendarIcon className="w-4 h-4" />
              <span>Due: {format(new Date(project.deadline), 'MMM dd, yyyy')}</span>
            </div>
          )}

          {project.client && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <User className="w-4 h-4" />
              <span>{project.client}</span>
            </div>
          )}

          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-muted-foreground" />
            <div className="flex -space-x-2">
              {project.team_members.slice(0, 3).map((member, index) => (
                <Avatar key={index} className="w-6 h-6 border-2 border-background">
                  <AvatarFallback className="text-xs">
                    {member.split(' ').map(n => n[0]).join('')}
                  </AvatarFallback>
                </Avatar>
              ))}
              {project.team_members.length > 3 && (
                <div className="w-6 h-6 rounded-full bg-muted border-2 border-background flex items-center justify-center">
                  <span className="text-xs">+{project.team_members.length - 3}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
