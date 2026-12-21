import { blankControls } from "../_shared/email-quota.ts";
// What a task notification email shows (docs/security-2). Everything about the task comes from the database row (and
// its project), never from the request: the title, description, priority, due date and status. The only text the
// caller supplies is a comment: plain text, at most 500 characters. The previous status of a status change is not in
// the database any more, so it is accepted only when it is one of the known status values (never free text).

export const COMMENT_MAX = 500;
/** The status values todos hold (production, 21 Dec 2026), and the older names the app has used. */
export const KNOWN_STATUSES = ["backlog", "todo", "in-progress", "in_progress", "review", "done", "completed", "pending", "blocked", "cancelled"] as const;

export interface TaskRow {
  id: string; title: string | null; description: string | null; priority: string | null; due_date: string | null; status: string | null;
}

export interface TaskEmailFields {
  taskTitle: string;
  taskDescription?: string;
  priority?: string;
  dueDate?: string;
  projectName?: string;
  oldStatus?: string;
  newStatus?: string;
  commentContent?: string;
}

const PRIORITIES = ["low", "medium", "high", "urgent"];
const oneLine = (v: unknown, max: number) => blankControls(String(v ?? ""), false).replace(/\s+/g, " ").trim().slice(0, max);

/** null = the comment is too long (the caller refuses; nothing is cut). */
export function taskEmailFields(
  task: TaskRow, projectName: string | null, request: { oldStatus?: unknown; commentContent?: unknown },
): TaskEmailFields | null {
  const comment = blankControls(String(request.commentContent ?? "").replace(/\r\n?/g, "\n"), true).trim();
  if (comment.length > COMMENT_MAX) return null;
  const old = String(request.oldStatus ?? "").trim().toLowerCase();
  const priority = String(task.priority ?? "").trim().toLowerCase();
  const due = String(task.due_date ?? "");
  return {
    taskTitle: oneLine(task.title, 200) || "Untitled task",
    ...(task.description ? { taskDescription: String(task.description).slice(0, 2000) } : {}),
    ...(PRIORITIES.includes(priority) ? { priority } : {}),
    ...(/^\d{4}-\d{2}-\d{2}/.test(due) ? { dueDate: due.slice(0, 10) } : {}),
    ...(projectName ? { projectName: oneLine(projectName, 200) } : {}),
    ...((KNOWN_STATUSES as readonly string[]).includes(old) ? { oldStatus: old } : {}),
    ...(task.status ? { newStatus: oneLine(task.status, 40) } : {}),
    ...(comment ? { commentContent: comment } : {}),
  };
}
