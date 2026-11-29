import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, Link2, Flag, Calendar, User, Clock, Tag, MoreHorizontal, Star, Trash2, Archive, Copy, AlertCircle, CheckCircle2, Circle, Timer, MessageSquare, Paperclip, History, Share2, Save, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { supabase } from '@/integrations/supabase/client';
import ShareTaskDialog from '@/components/ShareTaskDialog';
import { batchGetUserDisplayInfo } from '@/utils/profileUtils';
import { useActiveOrganization } from '@/contexts/OrganizationContext';
import { TodoComments } from './enhanced-todos/TodoComments';

interface JiraTaskViewProps {
  task: any;
  onClose: () => void;
  onUpdate: (taskId: string, updates: any) => Promise<void>;
  onDelete?: (taskId: string) => void;
  onArchive?: (taskId: string) => void;
  projects?: any[];
  teamMembers?: any[];
}

const formatDate = (date: Date | string) => {
  const d = new Date(date);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
};

const formatDateTime = (date: Date | string) => {
  const d = new Date(date);
  const hours = d.getHours().toString().padStart(2, '0');
  const minutes = d.getMinutes().toString().padStart(2, '0');
  return `${formatDate(d)} ${hours}:${minutes}`;
};

const JiraTaskView: React.FC<JiraTaskViewProps> = ({ 
  task, 
  onClose, 
  onUpdate,
  onDelete,
  onArchive,
  projects = [],
  teamMembers = []
}) => {
  const { organizationId } = useActiveOrganization();
  const [localTask, setLocalTask] = useState(task);
  const [isEditing, setIsEditing] = useState({
    title: false,
    description: false
  });
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [activeTab, setActiveTab] = useState('comments');
  const [subtasks, setSubtasks] = useState<any[]>([]);
  const [localTeamMembers, setLocalTeamMembers] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [shareOpen, setShareOpen] = useState(false);

  // Save state. Title and description are "pending" until saved (header Save, Ctrl+S, clicking away from the title,
  // the description's own Save, or closing the window). Status, priority, assignee and due date save at once.
  // savedRef holds what was last saved; it is set before the call (so a second save of the same text is skipped) and
  // put back if the call fails, so the edits stay on screen and stay pending.
  type TextFields = { title: string; description: string };
  type HasText = { title?: string | null; description?: string | null } | null | undefined;
  const textOf = (t: HasText): TextFields => ({ title: t?.title ?? '', description: t?.description ?? '' });
  const savedRef = useRef<TextFields>(textOf(task));
  const [saved, setSaved] = useState<TextFields>(textOf(task));
  const [savingCount, setSavingCount] = useState(0);
  const [saveError, setSaveError] = useState(false);
  const setSavedText = (v: TextFields) => { savedRef.current = v; setSaved(v); };

  const pendingFields = (t: HasText): Partial<TextFields> => {
    const now = textOf(t);
    const out: Partial<TextFields> = {};
    if (now.title !== savedRef.current.title) out.title = now.title;
    if (now.description !== savedRef.current.description) out.description = now.description;
    return out;
  };
  const isDirty = textOf(localTask).title !== saved.title || textOf(localTask).description !== saved.description;
  const saving = savingCount > 0;

  /** One onUpdate call; the status text shows Saving..., then saved or the error. Returns whether it worked. */
  const runUpdate = async (updates: Record<string, unknown>, text?: Partial<TextFields>): Promise<boolean> => {
    const before = savedRef.current;
    if (text) setSavedText({ ...before, ...text });
    setSavingCount((n) => n + 1);
    try {
      await onUpdate(localTask.id, updates);
      setSaveError(false);
      return true;
    } catch {
      if (text) setSavedText({ ...savedRef.current, ...Object.fromEntries(Object.keys(text).map((k) => [k, before[k as keyof TextFields]])) });
      setSaveError(true);
      return false;
    } finally {
      setSavingCount((n) => n - 1);
    }
  };

  /** Save every pending text field in one onUpdate call (nothing to do: true). */
  const saveAll = async (): Promise<boolean> => {
    const changed = pendingFields(localTask);
    if (Object.keys(changed).length === 0) return true;
    return runUpdate(changed, changed);
  };
  const saveAllRef = useRef(saveAll);
  saveAllRef.current = saveAll;

  /** Close: save pending edits first; if that fails, stay open with the error (never discard silently). */
  const handleClose = async () => {
    if (await saveAllRef.current()) onClose();
  };

  // Ctrl+S / Cmd+S saves while this window is open (and only then is the browser's save dialog prevented).
  const onKey = useCallback((e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void saveAllRef.current();
    }
  }, []);
  useEffect(() => {
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onKey]);

  const localTaskRef = useRef(localTask);
  localTaskRef.current = localTask;
  useEffect(() => {
    // A refreshed task from the parent never wipes text the person hasn't saved yet.
    const prev = localTaskRef.current;
    if (!prev || prev.id !== task.id) {
      setSavedText(textOf(task));
      setSaveError(false);
      setLocalTask(task);
    } else {
      setLocalTask({ ...task, ...pendingFields(prev) });
    }
    setSubtasks(task.subtasks || []);
    loadTeamMembers();
  }, [task, organizationId]);

  const loadTeamMembers = async () => {
    try {
      console.log('Loading team members...');
      
      // First get organization members (active company only)
      let memberQuery = supabase
        .from('organization_members')
        .select('user_id, role, organization_id')
        .eq('is_active', true);
      if (organizationId) memberQuery = memberQuery.eq('organization_id', organizationId);
      const { data: membersData, error } = await memberQuery;


      if (error) {
        console.error('Error loading team members:', error);
        return;
      }

      if (!membersData || membersData.length === 0) {
        console.warn('No team members found');
        return;
      }

      // Get unique user IDs
      const userIds = [...new Set(membersData.map(m => m.user_id))];
      
      // Fetch user display info using the safe utility function
      const userProfiles = await batchGetUserDisplayInfo(userIds);
      
      // Create a map for easy lookup
      const profileMap = new Map(userProfiles.map(p => [p.id, p]));
      
      // Format members with profile data
      const formattedMembers = membersData.map((member: any) => {
        const profile = profileMap.get(member.user_id);
        
        return {
          id: member.user_id,
          display_name: profile?.display_name || 'Unknown User',
          email: profile?.headline || '',
          role: member.role,
          organization_id: member.organization_id
        };
      });
      
      setLocalTeamMembers(formattedMembers);
    } catch (error) {
      console.error('Catch error loading team members:', error);
    }
  };

  const handleFieldUpdate = async (field: string, value: any) => {
    const updates = { [field]: value };
    setLocalTask({ ...localTask, ...updates });
    if (field === 'title' || field === 'description') {
      // Text: only when it differs from what was last saved (clicking away from an unchanged title saves nothing).
      const v = value ?? '';
      if (v === savedRef.current[field]) return;
      await runUpdate(updates, { [field]: v });
      return;
    }
    await runUpdate(updates);
  };

  const statusText = saving ? 'Saving...' : saveError ? 'Could not save. Try again.' : isDirty ? 'Unsaved changes' : 'All changes saved';
  const statusClass = saving ? 'text-gray-500' : saveError ? 'text-red-600' : isDirty ? 'text-amber-600' : 'text-green-700';

  const statusOptions = [
    { value: 'backlog', label: 'Backlog', icon: Circle, color: 'text-gray-500' },
    { value: 'todo', label: 'To Do', icon: Circle, color: 'text-blue-500' },
    { value: 'in-progress', label: 'In Progress', icon: Timer, color: 'text-yellow-500' },
    { value: 'review', label: 'Review', icon: AlertCircle, color: 'text-purple-500' },
    { value: 'done', label: 'Done', icon: CheckCircle2, color: 'text-green-500' }
  ];

  const priorityOptions = [
    { value: 'low', label: 'Low', color: 'bg-green-100 text-green-800' },
    { value: 'medium', label: 'Medium', color: 'bg-yellow-100 text-yellow-800' },
    { value: 'high', label: 'High', color: 'bg-orange-100 text-orange-800' },
    { value: 'urgent', label: 'Urgent', color: 'bg-red-100 text-red-800' }
  ];

  const CurrentStatusIcon = statusOptions.find(s => s.value === localTask.status)?.icon || Circle;
  const currentStatusColor = statusOptions.find(s => s.value === localTask.status)?.color || 'text-gray-500';

  const displayTeamMembers = localTeamMembers.length > 0 ? localTeamMembers : teamMembers;

  // Clean up assignee name - remove any parentheses and extra content
  const cleanAssigneeName = (name: string) => {
    if (!name || name === 'Unassigned') return 'Unassigned';
    // Remove anything in parentheses including the parentheses
    return name.replace(/\s*\([^)]*\)\s*/g, '').trim();
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center pt-8 overflow-y-auto">
      <div className="bg-white w-full max-w-6xl min-h-[calc(100vh-4rem)] rounded-lg shadow-2xl flex flex-col mb-8">
        <div className="flex items-center justify-between px-6 py-4 border-b bg-gray-50 shrink-0">
          <div className="flex items-center gap-3">
            <CurrentStatusIcon className={`w-5 h-5 ${currentStatusColor}`} />
            <span className="text-sm font-medium text-gray-600">
              {localTask.project || 'No Project'}
            </span>
            <span className="text-sm text-gray-400">/</span>
            <span className="text-sm text-gray-600">TASK-{localTask.id.slice(0, 8)}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={`flex items-center gap-1 text-sm ${statusClass}`} aria-live="polite" data-testid="task-save-status">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                : !saveError && !isDirty ? <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                : saveError ? <AlertCircle className="w-4 h-4" aria-hidden="true" /> : null}
              {statusText}
            </span>
            <Button size="sm" onClick={() => { void saveAll(); }} disabled={saving || !isDirty} aria-label="Save task" title="Save (Ctrl+S)">
              <Save className="w-4 h-4 mr-1" aria-hidden="true" />Save
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setShareOpen(true)}>
              <Share2 className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="sm">
              <Star className="w-4 h-4" />
            </Button>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="sm">
                  <MoreHorizontal className="w-4 h-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-48">
                <div className="space-y-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => {
                      const url = `${window.location.origin}${window.location.pathname}?task=${localTask.id}`;
                      navigator.clipboard.writeText(url);
                    }}
                  >
                    <Copy className="w-4 h-4 mr-2" />
                    Copy link
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => {
                      void (async () => {
                        // Archive keeps pending edits: save them first.
                        if (!(await saveAllRef.current())) return;
                        onArchive?.(localTask.id);
                        onClose();
                      })();
                    }}
                  >
                    <Archive className="w-4 h-4 mr-2" />
                    {localTask.archived_at ? 'Unarchive' : 'Archive'}
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="w-full justify-start text-red-600 hover:text-red-700 hover:bg-red-50"
                    onClick={() => onDelete?.(localTask.id)}
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
            <Button variant="ghost" size="sm" onClick={() => { void handleClose(); }} aria-label="Close">
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div className="flex flex-1 overflow-hidden">
          <div className="flex-1 p-6 overflow-y-auto">
            <div className="mb-6">
              {isEditing.title ? (
                <Input
                  value={localTask.title}
                  onChange={(e) => setLocalTask({ ...localTask, title: e.target.value })}
                  onBlur={() => {
                    setIsEditing({ ...isEditing, title: false });
                    handleFieldUpdate('title', localTask.title);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      setIsEditing({ ...isEditing, title: false });
                      handleFieldUpdate('title', localTask.title);
                    }
                  }}
                  className="text-2xl font-semibold border-none shadow-none focus-visible:ring-0 px-0"
                  autoFocus
                />
              ) : (
                <h1 
                  className="text-2xl font-semibold cursor-pointer hover:bg-gray-50 px-2 py-1 -mx-2 rounded"
                  onClick={() => setIsEditing({ ...isEditing, title: true })}
                >
                  {localTask.title}
                </h1>
              )}
            </div>

            <div className="mb-6">
              <h3 className="text-sm font-semibold text-gray-700 mb-2">Description</h3>
              {isEditing.description ? (
                <div>
                  <Textarea
                    value={localTask.description || ''}
                    onChange={(e) => setLocalTask({ ...localTask, description: e.target.value })}
                    className="min-h-[120px]"
                    autoFocus
                  />
                  <div className="flex gap-2 mt-2">
                    <Button 
                      size="sm"
                      onClick={() => {
                        setIsEditing({ ...isEditing, description: false });
                        handleFieldUpdate('description', localTask.description);
                      }}
                    >
                      Save
                    </Button>
                    <Button 
                      size="sm" 
                      variant="ghost"
                      onClick={() => {
                        // Back to the last saved text (the task passed in may be older than a save made here).
                        setLocalTask({ ...localTask, description: savedRef.current.description });
                        setIsEditing({ ...isEditing, description: false });
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div 
                  className="text-sm text-gray-600 cursor-pointer hover:bg-gray-50 p-3 rounded min-h-[80px] whitespace-pre-wrap"
                  onClick={() => setIsEditing({ ...isEditing, description: true })}
                >
                  {localTask.description || 'Add a description...'}
                </div>
              )}
            </div>

            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-gray-700">Subtasks</h3>
                <Button variant="ghost" size="sm">
                  <span className="text-xs">Add subtask</span>
                </Button>
              </div>
              <div className="space-y-2">
                {subtasks.length === 0 ? (
                  <p className="text-sm text-gray-500">No subtasks yet</p>
                ) : (
                  subtasks.map((subtask: any) => (
                    <div key={subtask.id} className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded">
                      <input type="checkbox" checked={subtask.completed} className="w-4 h-4" />
                      <span className="text-sm flex-1">{subtask.title}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div>
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList>
                  <TabsTrigger value="comments">
                    <MessageSquare className="w-4 h-4 mr-2" />
                    Comments
                  </TabsTrigger>
                  <TabsTrigger value="history">
                    <History className="w-4 h-4 mr-2" />
                    History
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="comments" className="mt-4">
                  <TodoComments todoId={localTask.id} />
                </TabsContent>

                <TabsContent value="history" className="mt-4">
                  <div className="space-y-3">
                    {history.length === 0 ? (
                      <p className="text-sm text-gray-500 text-center py-8">
                        No activity history
                      </p>
                    ) : (
                      history.map((item: any) => (
                        <div key={item.id} className="flex gap-3 text-sm">
                          <Avatar className="w-6 h-6 shrink-0">
                            <AvatarFallback className="text-xs">
                              {item.user?.[0] || 'U'}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="text-gray-700">{item.description}</p>
                            <p className="text-xs text-gray-500 mt-1">
                              {formatDateTime(item.timestamp)}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </TabsContent>
              </Tabs>
            </div>
          </div>

          <div className="w-80 border-l bg-gray-50 p-6 overflow-y-auto shrink-0">
            <div className="space-y-6">
              <div>
                <label className="text-xs font-semibold text-gray-600 uppercase mb-2 block">
                  Status
                </label>
                <Select 
                  value={localTask.status} 
                  onValueChange={(value) => handleFieldUpdate('status', value)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {statusOptions.map(option => {
                      const Icon = option.icon;
                      return (
                        <SelectItem key={option.value} value={option.value}>
                          <div className="flex items-center gap-2">
                            <Icon className={`w-4 h-4 ${option.color}`} />
                            <span>{option.label}</span>
                          </div>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-600 uppercase mb-2 block">
                  Assignee
                </label>
                <Select 
                  value={localTask.assigned_to || 'unassigned'} 
                  onValueChange={(value) => handleFieldUpdate('assigned_to', value === 'unassigned' ? null : value)}
                >
                  <SelectTrigger>
                    <SelectValue>
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4" />
                        <span>{cleanAssigneeName(localTask.assignee || 'Unassigned')}</span>
                      </div>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {displayTeamMembers.map((member: any) => (
                      <SelectItem key={member.id} value={member.id}>
                        <div className="flex items-center gap-2">
                          <Avatar className="w-5 h-5">
                            <AvatarFallback className="text-xs">
                              {(member.display_name || member.email)?.[0]?.toUpperCase() || 'U'}
                            </AvatarFallback>
                          </Avatar>
                          <span>{member.display_name || member.email || 'Unknown User'}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-600 uppercase mb-2 block">
                  Priority
                </label>
                <Select 
                  value={localTask.priority} 
                  onValueChange={(value) => handleFieldUpdate('priority', value)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {priorityOptions.map(option => (
                      <SelectItem key={option.value} value={option.value}>
                        <Badge className={option.color}>
                          {option.label}
                        </Badge>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-600 uppercase mb-2 block">
                  Labels
                </label>
                <div className="flex flex-wrap gap-2">
                  {(localTask.tags || []).map((tag: string) => (
                    <Badge key={tag} variant="secondary" className="text-xs">
                      {tag}
                    </Badge>
                  ))}
                  <Button variant="outline" size="sm" className="h-6 px-2 text-xs">
                    <Tag className="w-3 h-3 mr-1" />
                    Add label
                  </Button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-600 uppercase mb-2 block">
                  Due Date
                </label>
                <Popover open={showDatePicker} onOpenChange={setShowDatePicker}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full justify-start text-sm">
                      <Calendar className="w-4 h-4 mr-2" />
                      {localTask.dueDate 
                        ? formatDate(new Date(localTask.dueDate))
                        : 'Set due date'
                      }
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <CalendarComponent
                      mode="single"
                      selected={localTask.dueDate ? new Date(localTask.dueDate) : undefined}
                      onSelect={(date) => {
                        handleFieldUpdate('due_date', date?.toISOString());
                        setShowDatePicker(false);
                      }}
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-600 uppercase mb-2 block">
                  Time Tracking
                </label>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Estimated</span>
                    <span className="font-medium">{localTask.estimatedHours || 0}h</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Logged</span>
                    <span className="font-medium">{localTask.actualHours || 0}h</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div 
                      className="bg-blue-600 h-2 rounded-full transition-all" 
                      style={{ 
                        width: `${Math.min(100, ((localTask.actualHours || 0) / (localTask.estimatedHours || 1)) * 100)}%` 
                      }}
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-600 uppercase mb-2 block">
                  Reporter
                </label>
                <div className="flex items-center gap-2 text-sm">
                  <Avatar className="w-6 h-6">
                    <AvatarFallback className="text-xs">U</AvatarFallback>
                  </Avatar>
                  <span>Current User</span>
                </div>
              </div>

              <div className="pt-4 border-t space-y-2">
                <div className="text-xs text-gray-500">
                  Created {localTask.created_at && formatDate(new Date(localTask.created_at))}
                </div>
                <div className="text-xs text-gray-500">
                  Updated {localTask.updated_at && formatDateTime(new Date(localTask.updated_at))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <ShareTaskDialog
        isOpen={shareOpen}
        onOpenChange={setShareOpen}
        task={localTask ? { id: localTask.id, title: localTask.title, description: localTask.description } : null}
      />
    </div>
  );
};

export default JiraTaskView;
