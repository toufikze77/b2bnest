// Outlook Calendar sync: the Microsoft Graph event for a task, and the hidden markers. Everything else (which tasks
// get an event, the content hash, create/update/skip/delete, "gone" links) is Google's provider-neutral logic in
// ../google-calendar-sync/plan.ts and sync.ts, reused as it is. No Deno imports (Vitest: src/test/outlookCalendarSync.test.ts).
import { nextDay, type SyncTask } from '../google-calendar-sync/plan.ts';
import type { EventBuilder } from '../google-calendar-sync/sync.ts';

export const PROVIDER = 'outlook_calendar';

/**
 * Hidden markers: Graph single-value extended properties in a fixed B2BNEST namespace (a GUID chosen once; never
 * change it, or existing events would no longer be recognised). One holds the task id, one the B2BNEST user id.
 */
export const MARKER_GUID = '{4f1c2b9e-7a3d-4e6b-9c1f-2d8e5a7b3c60}';
export const PROP_TASK = `String ${MARKER_GUID} Name b2bnest_task_id`;
export const PROP_USER = `String ${MARKER_GUID} Name b2bnest_user_id`;

/** All-day events in Graph: start and end at midnight, end on the next day (exclusive), with isAllDay. */
const midnight = (date: string) => ({ dateTime: `${date}T00:00:00`, timeZone: 'UTC' });

export interface GraphEventBody {
  subject: string;
  body: { contentType: 'text'; content: string };
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
  isAllDay: true;
  showAs?: 'free';
  singleValueExtendedProperties?: { id: string; value: string }[];
}

/**
 * Insert: the whole event, shown as free (a task doesn't block the day), with the two markers. Reminders are left to
 * the person's Outlook defaults. Patch: only the fields we own (title, notes, the day); never reminders, showAs or the
 * markers (already on the event), so a PATCH can't conflict with what the person or Outlook set.
 */
export function buildGraphEvent(task: SyncTask, userId: string, opts: { forPatch?: boolean } = {}): GraphEventBody {
  const due = task.due_date as string;
  const base: GraphEventBody = {
    subject: `📋 ${task.title}`,
    body: { contentType: 'text', content: task.description || 'Task from B2BNEST' },
    start: midnight(due),
    end: midnight(nextDay(due)),
    isAllDay: true,
  };
  if (opts.forPatch) return base;
  return { ...base, showAs: 'free', singleValueExtendedProperties: [{ id: PROP_TASK, value: task.id }, { id: PROP_USER, value: userId }] };
}

export const OUTLOOK_BUILDER: EventBuilder<GraphEventBody> = {
  insert: (task, userId) => buildGraphEvent(task, userId),
  patch: (task, userId) => buildGraphEvent(task, userId, { forPatch: true }),
};

/** The scopes: calendar read/write on the person's own calendars, a refresh token, and (for the card) the email and
 *  name from the sign-in id token, so no Graph profile call and no User.Read permission are needed. */
export const OUTLOOK_SCOPE = 'openid profile email offline_access Calendars.ReadWrite';
/** On a refresh, only the API scopes (Microsoft requires a subset of what was granted). */
export const OUTLOOK_REFRESH_SCOPE = 'offline_access Calendars.ReadWrite';
