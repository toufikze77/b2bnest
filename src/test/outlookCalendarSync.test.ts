// Outlook Calendar sync (supabase/functions/outlook-calendar-sync): Google's orchestration (sync.ts) with Graph's event
// bodies, a fake Microsoft Graph, the Graph client (retries, spacing, markers, paging) and Microsoft's token rules.
import { describe, expect, it, vi } from 'vitest';
import { contentHash, type EventLink, type SyncTask } from '../../supabase/functions/google-calendar-sync/plan';
import { createBudget, repairDuplicates, syncTask, syncUser, type CalendarApi, type LinkStore } from '../../supabase/functions/google-calendar-sync/sync';
import { googleAccess, type TokenDeps, type StoredTokens } from '../../supabase/functions/google-calendar-sync/tokens';
import { buildGraphEvent, OUTLOOK_BUILDER, OUTLOOK_REFRESH_SCOPE, OUTLOOK_SCOPE, PROP_TASK, PROP_USER, type GraphEventBody } from '../../supabase/functions/outlook-calendar-sync/plan';
import { graphApi, markerFilter } from '../../supabase/functions/outlook-calendar-sync/graph';
import { OUTLOOK_CALENDAR_SCOPE } from '@/lib/calendarSync';

const U = 'user-1';
const task = (id: string, o: Partial<SyncTask> = {}): SyncTask => ({ id, title: `Task ${id}`, description: null, due_date: '2026-12-01', priority: 'medium', status: 'todo', ...o });
const noPause = { sleep: async () => {}, builder: OUTLOOK_BUILDER };

type Stored = { subject: string; content: string; start: string; end: string; isAllDay: boolean; showAs?: string; props: Record<string, string>; created: string; reminder?: number };
/** A fake Graph calendar: PATCH replaces only the properties sent (Graph's rule); markers live in extended properties. */
function fakeGraph() {
  const events = new Map<string, Stored>();
  const calls: string[] = [];
  let n = 0;
  const api: CalendarApi<GraphEventBody> = {
    async insert(e) {
      calls.push('insert');
      const id = `AAMk${++n}`;
      const props = Object.fromEntries((e.singleValueExtendedProperties ?? []).map((p) => [p.id, p.value]));
      events.set(id, { subject: e.subject, content: e.body.content, start: e.start.dateTime, end: e.end.dateTime, isAllDay: e.isAllDay, showAs: e.showAs, props, created: `2026-11-28T10:00:${String(n).padStart(2, '0')}Z`, reminder: 1080 });
      return { ok: true, value: id };
    },
    async patch(id, e) {
      calls.push(`patch:${id}`);
      const old = events.get(id);
      if (!old) return { ok: false, status: 404, reason: 'ErrorItemNotFound' };
      events.set(id, { ...old, subject: e.subject, content: e.body.content, start: e.start.dateTime, end: e.end.dateTime, isAllDay: e.isAllDay });
      return { ok: true, value: null };
    },
    async remove(id) { calls.push(`delete:${id}`); return events.delete(id) ? { ok: true, value: null } : { ok: false, status: 404, reason: 'ErrorItemNotFound' }; },
    async findByTask(taskId) { return { ok: true, value: [...events].filter(([, e]) => e.props[PROP_TASK] === taskId && e.props[PROP_USER] === U).map(([id]) => id) }; },
    async listMarked() { return { ok: true, value: [...events].filter(([, e]) => e.props[PROP_USER] === U).map(([eventId, e]) => ({ eventId, taskId: e.props[PROP_TASK], created: e.created })) }; },
  };
  return { api, events, calls };
}
function fakeLinks(): LinkStore & { rows: Map<string, EventLink> } {
  const rows = new Map<string, EventLink>();
  return { rows, get: async (id) => rows.get(id) ?? null, all: async () => [...rows.values()], save: async (l) => { rows.set(l.task_id, { ...l }); }, remove: async (id) => { rows.delete(id); } };
}

describe('Outlook: the Graph event', () => {
  it('insert: all-day at midnight UTC, end the next day, shown as free, with both hidden markers; no reminder fields', () => {
    const e = buildGraphEvent(task('t1', { title: 'Pay VAT', due_date: '2026-12-31' }), U);
    expect(e).toEqual({
      subject: '📋 Pay VAT', body: { contentType: 'text', content: 'Task from B2BNEST' },
      start: { dateTime: '2026-12-31T00:00:00', timeZone: 'UTC' }, end: { dateTime: '2027-01-01T00:00:00', timeZone: 'UTC' },
      isAllDay: true, showAs: 'free',
      singleValueExtendedProperties: [{ id: PROP_TASK, value: 't1' }, { id: PROP_USER, value: U }],
    });
    expect(JSON.stringify(e)).not.toMatch(/reminder/i);
  });
  it('patch: only the fields we own (no reminders, no showAs, no markers)', () => {
    const p = buildGraphEvent(task('t1'), U, { forPatch: true });
    expect(Object.keys(p).sort()).toEqual(['body', 'end', 'isAllDay', 'start', 'subject']);
  });
  it('markers are named extended properties in one fixed namespace; the scope matches the app', () => {
    expect(PROP_TASK).toMatch(/^String \{[0-9a-f-]{36}\} Name b2bnest_task_id$/);
    expect(PROP_USER).toBe(PROP_TASK.replace('b2bnest_task_id', 'b2bnest_user_id'));
    expect(markerFilter(PROP_TASK, "it's")).toBe(`singleValueExtendedProperties/Any(ep: ep/id eq '${PROP_TASK}' and ep/value eq 'it''s')`);
    expect(OUTLOOK_CALENDAR_SCOPE).toBe(OUTLOOK_SCOPE);
    expect(OUTLOOK_REFRESH_SCOPE).toBe('offline_access Calendars.ReadWrite');
  });
});

describe('Outlook: sync against a fake Graph', () => {
  it('creates one event per open task with a due date; the same sync again skips everything', async () => {
    const g = fakeGraph(); const links = fakeLinks();
    const tasks = [task('a'), task('b'), task('c', { due_date: null }), task('d', { status: 'done' })];
    expect(await syncUser(tasks, U, g.api, links, noPause)).toEqual({ created: 2, updated: 0, skipped: 0, deleted: 0, failed: 0 });
    g.calls.length = 0;
    expect(await syncUser(tasks, U, g.api, links, noPause)).toEqual({ created: 0, updated: 0, skipped: 2, deleted: 0, failed: 0 });
    expect(g.calls).toEqual([]);
  });
  it('an edited title is patched (same event, reminders and showAs untouched); a second sync skips', async () => {
    const g = fakeGraph(); const links = fakeLinks();
    await syncUser([task('a')], U, g.api, links, noPause);
    const id = links.rows.get('a')!.external_event_id;
    const edited = task('a', { title: 'Balance Credit', due_date: '2026-12-05' });
    expect(await syncTask('a', edited, U, g.api, links, { builder: OUTLOOK_BUILDER })).toMatchObject({ updated: 1, failed: 0 });
    expect(g.events.get(id)).toMatchObject({ subject: '📋 Balance Credit', start: '2026-12-05T00:00:00', end: '2026-12-06T00:00:00', isAllDay: true, showAs: 'free', reminder: 1080 });
    expect(links.rows.get('a')?.content_hash).toBe(contentHash(edited));
    expect(await syncUser([edited], U, g.api, links, noPause)).toMatchObject({ skipped: 1, updated: 0 });
  });
  it('done or archived tasks lose their event and link', async () => {
    const g = fakeGraph(); const links = fakeLinks();
    await syncUser([task('a'), task('b')], U, g.api, links, noPause);
    expect(await syncUser([task('a', { status: 'done' }), task('b', { archived_at: '2026-11-28T10:00:00Z' })], U, g.api, links, noPause)).toMatchObject({ deleted: 2 });
    expect(g.events.size).toBe(0);
    expect(links.rows.size).toBe(0);
  });
  it('a lost link with an existing marked event: no duplicate (adopted and linked)', async () => {
    const g = fakeGraph(); const links = fakeLinks();
    await syncUser([task('a')], U, g.api, links, noPause);
    links.rows.clear();
    g.calls.length = 0;
    expect(await syncUser([task('a')], U, g.api, links, noPause)).toMatchObject({ created: 0, updated: 1 });
    expect(g.calls.filter((c) => c === 'insert')).toEqual([]);
    expect(g.events.size).toBe(1);
  });
  it('a deleted task (link cascaded away) is found by its marker and removed', async () => {
    const g = fakeGraph(); const links = fakeLinks();
    await syncTask('a', task('a'), U, g.api, links, { builder: OUTLOOK_BUILDER });
    links.rows.delete('a');
    expect(await syncTask('a', null, U, g.api, links, { builder: OUTLOOK_BUILDER })).toMatchObject({ deleted: 1 });
    expect(g.events.size).toBe(0);
  });
  it('Fix duplicates: keeps the oldest, deletes the others, links the kept one', async () => {
    const g = fakeGraph(); const links = fakeLinks();
    const ev = (i: number): Stored => ({ subject: 'x', content: '', start: '', end: '', isAllDay: true, props: { [PROP_TASK]: 'a', [PROP_USER]: U }, created: `2026-11-28T10:00:0${i}Z` });
    g.events.set('e2', ev(2)); g.events.set('e1', ev(1)); g.events.set('e3', ev(3));
    expect(await repairDuplicates(g.api, links)).toEqual({ removed: 2, failed: 0, relinked: 1 });
    expect([...g.events.keys()]).toEqual(['e1']);
    expect(links.rows.get('a')?.external_event_id).toBe('e1');
  });
  it('time budget: no new task after it runs out; the next run finishes without duplicates', async () => {
    const g = fakeGraph(); const links = fakeLinks();
    const tasks = Array.from({ length: 30 }, (_, i) => task(`t${i}`));
    let remaining = -1;
    const first = await syncUser(tasks, U, g.api, links, { ...noPause, budget: { expired: () => g.events.size >= 10 }, report: (r) => { remaining = r.remaining; } });
    expect(first.created).toBeGreaterThanOrEqual(10);
    expect(remaining).toBe(30 - first.created);
    const second = await syncUser(tasks, U, g.api, links, noPause);
    expect(second.created + first.created).toBe(30);
    expect(g.events.size).toBe(30);
    expect(createBudget(100, () => 0).expired()).toBe(false);
  });
});

describe('Outlook: the Graph client', () => {
  const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
  function virtualTime() {
    let t = 0; let seq = 0;
    const timers: { at: number; seq: number; fn: () => void }[] = [];
    const sleep = (ms: number) => new Promise<void>((res) => { timers.push({ at: t + Math.max(0, ms), seq: seq++, fn: res }); });
    const tick = () => new Promise((r) => setTimeout(r, 0));
    async function run<T>(p: Promise<T>): Promise<T> {
      let done = false; void p.finally(() => { done = true; });
      while (!done) { await tick(); if (done || !timers.length) continue; timers.sort((x, y) => x.at - y.at || x.seq - y.seq); const n = timers.shift()!; t = Math.max(t, n.at); n.fn(); }
      return p;
    }
    return { now: () => t, sleep, run };
  }
  it('429 with Retry-After, then success: retried after Graph’s wait', async () => {
    let n = 0; const waits: number[] = [];
    const fetchFn = (async () => (++n === 1 ? json({ error: { code: 'TooManyRequests' } }, 429, { 'Retry-After': '3' }) : json({ id: 'AAMk1' }, 201))) as unknown as typeof fetch;
    const g = graphApi({ token: 't', userId: U, refresh: async () => null, fetchFn, sleep: async (ms) => { if (ms >= 1000) waits.push(ms); } });
    expect(await g.insert(buildGraphEvent(task('a'), U))).toEqual({ ok: true, value: 'AAMk1' });
    expect(waits).toEqual([3000]);
  });
  it('503/504 without Retry-After: backoff 1, 2, 4, 8 s, then failed with Graph’s code logged', async () => {
    const waits: number[] = []; const logs: string[] = [];
    const fetchFn = (async () => json({ error: { code: 'ServiceNotAvailable', message: 'x' } }, 503)) as unknown as typeof fetch;
    let t = 0;
    const g = graphApi({ token: 't', userId: U, refresh: async () => null, fetchFn, random: () => 0, log: (l) => logs.push(l), now: () => t,
      sleep: async (ms) => { t += ms; if (ms >= 1000) waits.push(ms); } });
    expect(await g.patch('AAMk1', buildGraphEvent(task('a'), U, { forPatch: true }))).toEqual({ ok: false, status: 503, reason: 'ServiceNotAvailable' });
    expect(waits).toEqual([1000, 2000, 4000, 8000]);
    expect(logs).toEqual(['outlook-calendar-sync: patch failed (PATCH 503 ServiceNotAvailable)']);
    expect(g.failureSummary?.()).toEqual({ failures: { ServiceNotAvailable: 1 }, firstError: 'ServiceNotAvailable' });
  });
  it('a 403 is final (not retried) and its code surfaced; logs carry no token or title', async () => {
    let n = 0; const logs: string[] = [];
    const fetchFn = (async () => { n++; return json({ error: { code: 'ErrorAccessDenied' } }, 403); }) as unknown as typeof fetch;
    const g = graphApi({ token: 'secret-token', userId: U, refresh: async () => null, fetchFn, log: (l) => logs.push(l), sleep: async () => {} });
    expect(await g.insert(buildGraphEvent(task('a', { title: 'Private' }), U))).toMatchObject({ ok: false, status: 403, reason: 'ErrorAccessDenied' });
    expect(n).toBe(1);
    expect(logs.join(' ')).not.toMatch(/secret-token|Private/);
  });
  it('writes start at least 300 ms apart; DELETE of an event already gone is not a failure', async () => {
    const c = virtualTime(); const starts: number[] = [];
    const fetchFn = (async (_u: string, init: RequestInit) => { starts.push(c.now()); await c.sleep(20); return init.method === 'DELETE' ? json({ error: { code: 'ErrorItemNotFound' } }, 404) : new Response(null, { status: 204 }); }) as unknown as typeof fetch;
    const logs: string[] = [];
    const g = graphApi({ token: 't', userId: U, refresh: async () => null, fetchFn, now: c.now, sleep: c.sleep, log: (l) => logs.push(l) });
    await c.run(Promise.all([g.remove('a'), g.remove('b'), g.remove('c'), g.patch('d', buildGraphEvent(task('d'), U, { forPatch: true }))]));
    for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(300);
    expect(logs).toEqual([]);
  });
  it('lists marked events with $filter on the user marker, expands the task marker, follows nextLink, keeps only this person', async () => {
    const urls: string[] = [];
    const page1 = { value: [{ id: 'e1', createdDateTime: '2026-11-28T10:00:00Z', singleValueExtendedProperties: [{ id: PROP_TASK.toLowerCase(), value: 'a' }, { id: PROP_USER, value: U }] }],
      '@odata.nextLink': 'https://graph.microsoft.com/v1.0/me/calendar/events?$skiptoken=abc' };
    const page2 = { value: [{ id: 'e2', singleValueExtendedProperties: [{ id: PROP_TASK, value: 'b' }, { id: PROP_USER, value: 'someone-else' }] }] };
    const fetchFn = (async (u: string) => { urls.push(u); return json(urls.length === 1 ? page1 : page2); }) as unknown as typeof fetch;
    const g = graphApi({ token: 't', userId: U, refresh: async () => null, fetchFn });
    expect(await g.listMarked()).toEqual({ ok: true, value: [{ eventId: 'e1', taskId: 'a', created: '2026-11-28T10:00:00Z' }] });
    expect(decodeURIComponent(urls[0])).toContain(`$filter=singleValueExtendedProperties/Any(ep: ep/id eq '${PROP_USER}' and ep/value eq '${U}')`);
    expect(decodeURIComponent(urls[0])).toContain('$expand=singleValueExtendedProperties($filter=id eq');
    expect(urls[0].startsWith('https://graph.microsoft.com/v1.0/me/calendar/events?')).toBe(true);
    expect(urls[1]).toBe(page1['@odata.nextLink']);
  });
  it('several 401s at once share one refresh, then succeed', async () => {
    let refreshes = 0;
    const fetchFn = (async (_u: string, init: RequestInit) => (String((init.headers as Record<string, string>).Authorization) === 'Bearer old' ? new Response('', { status: 401 }) : json({ id: 'x' }, 201))) as unknown as typeof fetch;
    const g = graphApi({ token: 'old', userId: U, refresh: async () => { refreshes++; return 'new'; }, fetchFn, sleep: async () => {} });
    const r = await Promise.all(Array.from({ length: 3 }, () => g.insert(buildGraphEvent(task('a'), U))));
    expect(r.every((x) => x.ok)).toBe(true);
    expect(refreshes).toBe(1);
  });
});

describe('Outlook: Microsoft tokens', () => {
  const MS = { label: 'Outlook Calendar', logPrefix: 'outlook-calendar-sync', tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    extraParams: { scope: OUTLOOK_REFRESH_SCOPE }, reconnectErrors: ['invalid_grant', 'interaction_required', 'unauthorized_client'], secretNames: 'MICROSOFT_CLIENT_ID / MICROSOFT_CLIENT_SECRET' };
  const NOW = Date.parse('2026-11-28T10:00:00Z');
  const expired: StoredTokens = { access_token: 'old', refresh_token: 'r1', expires_at: new Date(NOW - 1000).toISOString() };
  function deps(answer: { status: number; body: Record<string, unknown> }) {
    const posts: { url: string; body: Record<string, string> }[] = []; const stored: unknown[] = []; const disconnected: string[] = [];
    const d: TokenDeps = {
      readTokens: async () => expired, readMetadata: async () => ({ email: 'p@example.test', client_secret: 'theirs' }),
      storeTokens: async (_u, t) => { stored.push(t); return true; }, markDisconnected: async (u) => { disconnected.push(u); },
      fetchFn: (async (url: string, init: RequestInit) => { posts.push({ url, body: Object.fromEntries(init.body as URLSearchParams) }); return new Response(JSON.stringify(answer.body), { status: answer.status }); }) as unknown as typeof fetch,
      clientId: 'ms-id', clientSecret: 'ms-secret', now: () => NOW, provider: MS,
    };
    return { d, posts, stored, disconnected };
  }
  it('refreshes at Microsoft’s common endpoint with the scope; stores the new (rotated) refresh token and merged metadata without the old secret', async () => {
    const f = deps({ status: 200, body: { access_token: 'new', refresh_token: 'r2', expires_in: 3600 } });
    expect(await googleAccess('u1', f.d)).toMatchObject({ ok: true, token: 'new' });
    expect(f.posts[0]).toEqual({ url: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
      body: { client_id: 'ms-id', client_secret: 'ms-secret', refresh_token: 'r1', grant_type: 'refresh_token', scope: 'offline_access Calendars.ReadWrite' } });
    expect(f.stored).toEqual([{ accessToken: 'new', refreshToken: 'r2', expiresAt: new Date(NOW + 3600_000).toISOString(), metadata: { email: 'p@example.test' } }]);
  });
  it('no refresh token returned: the old one is kept', async () => {
    const f = deps({ status: 200, body: { access_token: 'new', expires_in: 3600 } });
    await googleAccess('u1', f.d);
    expect((f.stored[0] as { refreshToken: string }).refreshToken).toBe('r1');
  });
  it('invalid_grant and interaction_required: reconnect (marked not connected)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const error of ['invalid_grant', 'interaction_required']) {
      const f = deps({ status: 400, body: { error, error_description: 'AADSTS…' } });
      expect(await googleAccess('u1', f.d)).toEqual({ ok: false, reason: 'reconnect' });
      expect(f.disconnected).toEqual(['u1']);
    }
    warn.mockRestore();
  });
  it('invalid_client (our secret wrong or expired): failed, nobody disconnected', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = deps({ status: 401, body: { error: 'invalid_client' } });
    expect(await googleAccess('u1', f.d)).toEqual({ ok: false, reason: 'failed' });
    expect(f.disconnected).toEqual([]);
    err.mockRestore();
  });
});
