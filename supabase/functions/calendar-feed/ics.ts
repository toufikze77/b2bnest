// Calendar feed: the iCalendar (RFC 5545) text for a person's open tasks with a due date. Pure (no Deno imports).
// One all-day VEVENT per task, with a stable UID, so a calendar app replaces an event when the task changes and
// removes it when the task is done, archived or deleted (it simply isn't in the feed any more). No alarms: the
// person's own calendar defaults apply. Which tasks: Google Calendar sync's own rules (wantsEvent), reused.
import { nextDay, wantsEvent, type SyncTask } from '../google-calendar-sync/plan.ts';

export type FeedTask = SyncTask & { updated_at?: string | null; created_at?: string | null };
export const MAX_FEED_EVENTS = 2000;
export const CALENDAR_NAME = 'B2BNEST Tasks';

/** TEXT escaping: backslash, semicolon, comma, and newlines as \n. */
export const icsEscape = (s: string) =>
  s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');

/** Fold a content line at 75 octets (continuation lines start with one space), never inside a UTF-8 character. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = '';
  let curBytes = 0;
  let limit = 75;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (curBytes + n > limit) {
      parts.push(cur);
      cur = '';
      curBytes = 0;
      limit = 74; // the leading space of a continuation line counts
    }
    cur += ch;
    curBytes += n;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}

const dateValue = (iso: string) => iso.replace(/-/g, '');
/** 20261128T103000Z */
const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
const EPOCH_2020 = Date.UTC(2020, 0, 1);

/** The whole calendar. now: for tasks with no updated_at/created_at (DTSTAMP must exist). */
export function buildIcs(tasks: FeedTask[], now: number = Date.now()): string {
  const wanted = tasks.filter((t) => wantsEvent(t))
    .sort((a, b) => (b.due_date ?? '').localeCompare(a.due_date ?? '') || a.id.localeCompare(b.id))
    .slice(0, MAX_FEED_EVENTS);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//B2BNEST//Tasks//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsEscape(CALENDAR_NAME)}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H',
  ];
  for (const t of wanted) {
    const due = t.due_date as string;
    const changed = Date.parse(t.updated_at ?? '') || Date.parse(t.created_at ?? '') || now;
    lines.push(
      'BEGIN:VEVENT',
      `UID:task-${t.id}@b2bnest.online`,
      `DTSTAMP:${stamp(changed)}`,
      `LAST-MODIFIED:${stamp(changed)}`,
      `SEQUENCE:${Math.max(0, Math.floor((changed - EPOCH_2020) / 1000))}`,
      `DTSTART;VALUE=DATE:${dateValue(due)}`,
      `DTEND;VALUE=DATE:${dateValue(nextDay(due))}`,
      `SUMMARY:${icsEscape(`📋 ${t.title}`)}`,
      `DESCRIPTION:${icsEscape(t.description || 'Task from B2BNEST')}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
