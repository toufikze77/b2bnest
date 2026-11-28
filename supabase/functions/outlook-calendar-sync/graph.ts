// Outlook Calendar sync: Microsoft Graph behind the same CalendarApi interface as Google (../google-calendar-sync/sync.ts),
// on the person's default calendar. The same limits as Google (../google-calendar-sync/limits.ts):
// * 401: one token refresh shared by all calls in flight, then the call is tried again.
// * Throttling (429, 503, 504): retried after Graph's Retry-After (capped) or 1, 2, 4, 8 s (+ jitter).
// * Write calls (insert, patch, delete) start at least 300 ms apart, shared by all workers; 2 tasks at once (sync.ts).
// * Every final failure is logged in one line (kind, method, status, Graph's error.code; never a token, title or
//   description) and counted by reason for the sync result.
// No Deno imports (fetch, the clock and the token functions are passed in).
import { GOOGLE_LIMITS as LIMITS } from '../google-calendar-sync/limits.ts';
import { reasonOf, statusOf, type CalendarApi, type CalendarResult } from '../google-calendar-sync/sync.ts';
import { PROP_TASK, PROP_USER, type GraphEventBody } from './plan.ts';

export const GRAPH = 'https://graph.microsoft.com/v1.0';
/** The default calendar's events (create and list); one event by id is /me/events/{id}. */
const CALENDAR_EVENTS = `${GRAPH}/me/calendar/events`;
const EVENT = (id: string) => `${GRAPH}/me/events/${encodeURIComponent(id)}`;

export interface GraphDeps {
  token: string;
  refresh: () => Promise<string | null>;
  userId: string;
  fetchFn?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  random?: () => number;
  log?: (line: string) => void;
}
type Kind = 'insert' | 'patch' | 'remove' | 'list';

/** Graph's reason for an error answer: error.code (for example ErrorItemNotFound), else http_<status>. */
export async function graphReason(res: Response): Promise<string> {
  const body = await res.json().catch(() => null) as { error?: { code?: string } } | null;
  const code = body?.error?.code;
  return typeof code === 'string' && /^[A-Za-z_]{1,80}$/.test(code) ? code : `http_${res.status}`;
}
export const isThrottled = (status: number) => status === 429 || status === 503 || status === 504;
/** An OData string literal: single quotes doubled. */
const lit = (v: string) => `'${v.replace(/'/g, "''")}'`;
/** $filter on one of our extended properties. */
export const markerFilter = (prop: string, value: string) => `singleValueExtendedProperties/Any(ep: ep/id eq ${lit(prop)} and ep/value eq ${lit(value)})`;
const expandMarkers = `singleValueExtendedProperties($filter=id eq ${lit(PROP_TASK)} or id eq ${lit(PROP_USER)})`;

export function graphApi(deps: GraphDeps): CalendarApi<GraphEventBody> {
  let token = deps.token;
  let refreshing: Promise<string | null> | null = null;
  const freshToken = (used: string): Promise<string | null> => {
    if (token !== used) return Promise.resolve(token);
    if (!refreshing) refreshing = deps.refresh().then((t) => { if (t) token = t; return t; });
    return refreshing;
  };
  const fetchFn = deps.fetchFn ?? fetch;
  const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const now = deps.now ?? Date.now;
  const random = deps.random ?? Math.random;
  const log = deps.log ?? ((line: string) => console.error(line));

  let nextWrite = 0;
  const writeSlot = async () => {
    const t = now();
    const start = Math.max(t, nextWrite);
    nextWrite = start + LIMITS.writeSpacingMs;
    if (start > t) await sleep(start - t);
  };

  const failures: Record<string, number> = {};
  let firstError: string | null = null;
  const fail = (kind: Kind, method: string, status: number, reason: string): { ok: false; status: number; reason: string } => {
    // A patch or delete of an event no longer in Outlook is an expected outcome (handled by sync.ts), not a failure.
    if (!((kind === 'patch' || kind === 'remove') && (status === 404 || status === 410))) {
      log(`outlook-calendar-sync: ${kind} failed (${method} ${status} ${reason})`);
      failures[reason] = (failures[reason] ?? 0) + 1;
      firstError ??= reason;
    }
    return { ok: false, status, reason };
  };

  async function call(kind: Kind, method: string, url: string, body?: unknown): Promise<CalendarResult<Record<string, unknown> | null>> {
    let retriedAuth = false;
    let retries = 0;
    for (;;) {
      if (method !== 'GET') await writeSlot();
      const used = token;
      let res: Response;
      try {
        res = await fetchFn(url, {
          method,
          headers: { Authorization: `Bearer ${used}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
      } catch {
        return fail(kind, method, 0, 'network');
      }
      if (res.status === 401 && !retriedAuth) {
        retriedAuth = true;
        await res.body?.cancel();
        const next = await freshToken(used);
        if (!next) return fail(kind, method, 401, 'authError');
        continue;
      }
      if (!res.ok) {
        if (isThrottled(res.status) && retries < LIMITS.retryDelaysMs.length) {
          const after = Number(res.headers.get('retry-after'));
          await res.body?.cancel();
          const wait = Number.isFinite(after) && after > 0
            ? Math.min(after * 1000, LIMITS.maxRetryAfterMs)
            : LIMITS.retryDelaysMs[retries] + Math.floor(random() * LIMITS.jitterMs);
          retries++;
          await sleep(wait);
          continue;
        }
        return fail(kind, method, res.status, await graphReason(res));
      }
      if (res.status === 204) return { ok: true, value: null };
      const json = await res.json().catch(() => null);
      return { ok: true, value: json as Record<string, unknown> | null };
    }
  }

  type Item = { id?: string; createdDateTime?: string; singleValueExtendedProperties?: { id?: string; value?: string }[] };
  const prop = (e: Item, id: string) => e.singleValueExtendedProperties?.find((p) => (p.id ?? '').toLowerCase() === id.toLowerCase())?.value;

  /** Events matching a $filter, following @odata.nextLink; each with its task id, and only this person's. */
  async function listBy(filter: string): Promise<CalendarResult<{ eventId: string; taskId: string; created?: string }[]>> {
    const out: { eventId: string; taskId: string; created?: string }[] = [];
    let url: string | undefined = `${CALENDAR_EVENTS}?$filter=${encodeURIComponent(filter)}&$select=id,createdDateTime&$expand=${encodeURIComponent(expandMarkers)}&$top=100`;
    for (let i = 0; url && i < 50; i++) {
      const r = await call('list', 'GET', url);
      if (!r.ok) return { ok: false, status: statusOf(r), reason: reasonOf(r) };
      for (const e of ((r.value?.value ?? []) as Item[])) {
        const taskId = prop(e, PROP_TASK);
        if (e.id && taskId && prop(e, PROP_USER) === deps.userId) out.push({ eventId: e.id, taskId, ...(e.createdDateTime ? { created: e.createdDateTime } : {}) });
      }
      const next = r.value?.['@odata.nextLink'];
      url = typeof next === 'string' && next.startsWith(`${GRAPH}/`) ? next : undefined;
    }
    return { ok: true, value: out };
  }

  return {
    async insert(event) {
      const r = await call('insert', 'POST', CALENDAR_EVENTS, event);
      if (!r.ok) return { ok: false, status: statusOf(r), reason: reasonOf(r) };
      const id = r.value?.id;
      return typeof id === 'string' ? { ok: true, value: id } : fail('insert', 'POST', 0, 'noEventId');
    },
    async patch(eventId, event) {
      const r = await call('patch', 'PATCH', EVENT(eventId), event);
      return r.ok ? { ok: true, value: null } : { ok: false, status: statusOf(r), reason: reasonOf(r) };
    },
    async remove(eventId) {
      const r = await call('remove', 'DELETE', EVENT(eventId));
      return r.ok ? { ok: true, value: null } : { ok: false, status: statusOf(r), reason: reasonOf(r) };
    },
    async findByTask(taskId) {
      const r = await listBy(markerFilter(PROP_TASK, taskId));
      return r.ok ? { ok: true, value: r.value.map((x) => x.eventId) } : { ok: false, status: statusOf(r), reason: reasonOf(r) };
    },
    listMarked: () => listBy(markerFilter(PROP_USER, deps.userId)),
    failureSummary: () => ({ failures: { ...failures }, firstError }),
  };
}
