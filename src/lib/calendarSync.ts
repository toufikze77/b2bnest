// Calendar sync from the app: Google Calendar (docs/google-calendar-sync/README.md) and Outlook Calendar
// (docs/outlook-calendar-sync/README.md). After a task is created, edited, completed, archived or deleted, each connected
// calendar's sync function updates that one task's event, only for calendars the person has connected (checked with the
// safe RPC, remembered for a minute; nothing is called otherwise). These calls never block or fail the task change:
// problems are logged, and the 15-minute catch-up fixes anything missed. Every helper takes the provider; the default is
// Google, so existing callers are unchanged.
import { supabase } from '@/integrations/supabase/client';
import { isDemoNow } from '@/lib/demoMode';

export interface CalendarCounts { created: number; updated: number; skipped: number; deleted: number; failed: number }

export type CalendarProvider = 'google_calendar' | 'outlook_calendar';
export const CALENDARS: Record<CalendarProvider, { fn: string; label: string; said: string }> = {
  google_calendar: { fn: 'google-calendar-sync', label: 'Google Calendar', said: 'Google' },
  outlook_calendar: { fn: 'outlook-calendar-sync', label: 'Outlook Calendar', said: 'Outlook' },
};
export const CALENDAR_PROVIDERS = Object.keys(CALENDARS) as CalendarProvider[];

const CACHE_MS = 60_000;
let cache: { userId: string; connected: Set<string>; at: number } | null = null;

/** Forget the remembered answer (after connecting or disconnecting). */
export function resetCalendarConnectionCache() { cache = null; }

/** Which calendars this person has connected (one get_user_integrations_safe call; no tokens are read). */
export async function connectedCalendars(userId: string, now = Date.now()): Promise<CalendarProvider[]> {
  if (!(cache && cache.userId === userId && now - cache.at < CACHE_MS)) {
    const { data, error } = await supabase.rpc('get_user_integrations_safe', { p_user_id: userId });
    if (error) return [];
    const connected = new Set(((data ?? []) as { integration_name: string; is_connected: boolean | null }[])
      .filter((i) => i.is_connected === true).map((i) => i.integration_name));
    cache = { userId, connected, at: now };
  }
  return CALENDAR_PROVIDERS.filter((p) => cache?.connected.has(p));
}
export const calendarConnected = async (userId: string, provider: CalendarProvider, now = Date.now()) =>
  (await connectedCalendars(userId, now)).includes(provider);
/** Is Google Calendar connected for this person? */
export const googleCalendarConnected = (userId: string, now = Date.now()) => calendarConnected(userId, 'google_calendar', now);

/** Update one task's event in every connected calendar (create, change or remove it). Fire and forget: never throws. */
export async function syncTaskToCalendar(taskId: string | null | undefined): Promise<void> {
  try {
    if (!taskId || isDemoNow()) return;
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) return;
    for (const provider of await connectedCalendars(userId)) {
      const { label, fn } = CALENDARS[provider];
      try {
        const { error } = await supabase.functions.invoke(fn, { body: { action: 'sync_task', task_id: taskId } });
        if (error) console.warn(`${label}: this task was not synced now; the next automatic sync will retry.`, error.message);
      } catch (e) {
        console.warn(`${label}: this task was not synced now; the next automatic sync will retry.`, e instanceof Error ? e.message : e);
      }
    }
  } catch (e) {
    console.warn('Calendar: this task was not synced now; the next automatic sync will retry.', e instanceof Error ? e.message : e);
  }
}

/** "Synced 3, updated 1, removed 0" (and "2 failed" when some did). */
export function syncSummary(c: CalendarCounts): string {
  return `Synced ${c.created}, updated ${c.updated}, removed ${c.deleted}${c.failed ? `, ${c.failed} failed` : ''}`;
}

export const syncFailedText = (p: CalendarProvider = 'google_calendar') => `Could not sync with ${CALENDARS[p].label}. Please try again.`;
export const SYNC_FAILED = syncFailedText('google_calendar');

/** "Slow down" reasons (Google's, and Microsoft Graph's throttling codes): the advice is to wait and press again. */
const RATE_REASONS = new Set(['rateLimitExceeded', 'userRateLimitExceeded', 'quotaExceeded', 'calendarUsageLimitsExceeded',
  'TooManyRequests', 'ApplicationThrottled', 'MailboxConcurrency', 'ServiceNotAvailable']);
/** "198 failed (Google said: rateLimitExceeded). Wait a minute and press Sync now again." */
export function failureNote(failed: number, firstError: string | null | undefined, provider: CalendarProvider = 'google_calendar'): string {
  if (!failed) return '';
  if (!firstError) return ` ${failed} failed.`;
  const advice = RATE_REASONS.has(firstError) ? ' Wait a minute and press Sync now again.' : '';
  return ` ${failed} failed (${CALENDARS[provider].said} said: ${firstError}).${advice}`;
}
export const reconnectText = (p: CalendarProvider = 'google_calendar') => `Please reconnect ${CALENDARS[p].label}`;
export const connectedText = (p: CalendarProvider = 'google_calendar') => `${CALENDARS[p].label} connected. Your tasks with a due date will appear in it.`;
export const RECONNECT_TEXT = reconnectText('google_calendar');
export const SYNCING_TEXT = 'Syncing… this can take a minute the first time';
export const CONNECTED_TEXT = connectedText('google_calendar');

/** The time budget ran out before every task was done: what was done so far, and what is left. */
export const partialSummary = (c: CalendarCounts, remaining: number) =>
  `Synced ${c.created} so far, ${remaining} remain – press Sync now again`;

/** The narrowest scope that works: events on calendars the person owns (B2BNEST only uses the primary calendar, which is
 *  always theirs). Google accepts it for events.list, insert, patch and delete (API reference, checked 29 Nov 2026). */
export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events.owned';
export const GOOGLE_CALENDAR_DESCRIPTION =
  'Adds your tasks with a due date to your Google Calendar: Google lets B2BNEST see, create, change and delete events on calendars you own, and B2BNEST only creates, updates and removes the events for your tasks.';
export const GOOGLE_NOT_SET_UP = "Google Calendar can't be connected yet: B2BNEST's Google sign-in isn't set up. Please tell us at info@b2bnest.online.";

/** Outlook: calendar events, a refresh token, and the email and name from the sign-in (no Graph profile permission).
 *  The same string as OUTLOOK_SCOPE in supabase/functions/outlook-calendar-sync/plan.ts (a test keeps them equal). */
export const OUTLOOK_CALENDAR_SCOPE = 'openid profile email offline_access Calendars.ReadWrite';
export const OUTLOOK_CALENDAR_DESCRIPTION =
  'Adds your tasks with a due date to your Outlook calendar: Microsoft lets B2BNEST read and change events in your calendars and see your email address and name, and B2BNEST only creates, updates and removes the events for your tasks.';
export const OUTLOOK_NOT_SET_UP = "Outlook Calendar can't be connected yet: B2BNEST's Microsoft sign-in isn't set up. Please tell us at info@b2bnest.online.";

/** The "Sync now" button: every task of the signed-in person, in one calendar. */
export async function syncNow(provider: CalendarProvider = 'google_calendar'): Promise<{ ok: true; counts: CalendarCounts; text: string; remaining: number } | { ok: false; text: string; reconnect?: boolean }> {
  const { fn, label } = CALENDARS[provider];
  try {
    const { data, error } = await supabase.functions.invoke(fn, { body: { action: 'sync_tasks' } });
    if (error || !data?.success) {
      const body = String(data?.error ?? '') + (data?.reconnect ? ' "reconnect":true' : '') + (await errorText(error));
      // Google refused the saved sign-in (for example a connection made earlier with a person's own Client ID).
      if (/"reconnect":\s*true|needs to be reconnected/i.test(body)) {
        resetCalendarConnectionCache();
        return { ok: false, text: reconnectText(provider), reconnect: true };
      }
      const notConnected = /not connected/i.test(body);
      return { ok: false, text: notConnected ? `${label} is not connected.` : syncFailedText(provider) };
    }
    const counts: CalendarCounts = {
      created: Number(data.created) || 0, updated: Number(data.updated) || 0, skipped: Number(data.skipped) || 0,
      deleted: Number(data.deleted) || 0, failed: Number(data.failed) || 0,
    };
    // A big first sync stops starting new tasks after about 100 seconds; pressing again continues (unchanged ones are skipped).
    const remaining = data.more ? Math.max(0, Number(data.remaining) || 0) : 0;
    const firstError = typeof data.firstError === 'string' ? data.firstError : null;
    const main = remaining > 0 ? partialSummary(counts, remaining) : syncSummary({ ...counts, failed: firstError ? 0 : counts.failed });
    // With Google's reason, the failures read "N failed (Google said: …)" instead of ", N failed".
    const text = firstError && counts.failed ? `${main}.${failureNote(counts.failed, firstError, provider)}` : main;
    return { ok: true, counts, remaining, text };
  } catch {
    return { ok: false, text: syncFailedText(provider) };
  }
}

/** The error body of a failed function call, when there is one (FunctionsHttpError keeps the Response in .context). */
async function errorText(error: unknown): Promise<string> {
  const ctx = (error as { context?: { json?: () => Promise<unknown> } } | null)?.context;
  if (!ctx?.json) return '';
  try { return JSON.stringify(await ctx.json()); } catch { return ''; }
}

/** A calendar was disconnected: forget which event belongs to which task. The events themselves stay in the calendar. */
export async function forgetCalendarLinks(provider: CalendarProvider = 'google_calendar'): Promise<void> {
  resetCalendarConnectionCache();
  const { fn, label } = CALENDARS[provider];
  try {
    const { error } = await supabase.functions.invoke(fn, { body: { action: 'forget_links' } });
    if (error) console.warn(`${label}: links not cleared now; the next automatic sync clears them.`, error.message);
  } catch (e) {
    console.warn(`${label}: links not cleared now; the next automatic sync clears them.`, e instanceof Error ? e.message : e);
  }
}

/** "Fix duplicates": keep one event per task in the calendar and delete the copies. */
export async function repairDuplicatesNow(provider: CalendarProvider = 'google_calendar'): Promise<{ ok: boolean; text: string }> {
  try {
    const { data, error } = await supabase.functions.invoke(CALENDARS[provider].fn, { body: { action: 'repair_duplicates' } });
    if (error || !data?.success) {
      const body = String(data?.error ?? '') + (await errorText(error));
      if (/"reconnect":\s*true|needs to be reconnected/i.test(body)) return { ok: false, text: reconnectText(provider) };
      return { ok: false, text: 'Could not check for duplicates. Please try again.' };
    }
    const removed = Number(data.removed) || 0;
    const failed = Number(data.failed) || 0;
    const text = `Removed ${removed} duplicate event${removed === 1 ? '' : 's'}`;
    return { ok: true, text: failed ? `${text}.${failureNote(failed, typeof data.firstError === 'string' ? data.firstError : null, provider)}` : text };
  } catch {
    return { ok: false, text: 'Could not check for duplicates. Please try again.' };
  }
}
