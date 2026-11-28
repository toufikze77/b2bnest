// Apple (iCloud) Calendar feed (docs/icloud-calendar-feed/README.md): the link token, the iCalendar text and the
// "every refusal is the same empty 404" rule. The Deno modules are pure, so they run here as they are.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { feedSecretUsable, feedToken, feedUrls, tokenMatches } from '../../supabase/functions/calendar-feed/token.ts';
import { buildIcs, foldLine, icsEscape, MAX_FEED_EVENTS, type FeedTask } from '../../supabase/functions/calendar-feed/ics.ts';
import { handleFeed, type FeedDeps } from '../../supabase/functions/calendar-feed/handler.ts';
import * as secretModule from '../../supabase/functions/google-calendar-sync/secret.ts';

const SECRET = 'a'.repeat(20) + 'b'.repeat(20);
const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';

describe('the link token', () => {
  it('same input, same token: 43 base64url characters, no padding', async () => {
    const t = await feedToken(SECRET, U1, 1);
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await feedToken(SECRET, U1, 1)).toBe(t);
  });
  it('a wrong person, version, token or secret is rejected', async () => {
    const t = await feedToken(SECRET, U1, 1);
    expect(await tokenMatches(SECRET, U1, 1, t)).toBe(true);
    expect(await tokenMatches(SECRET, U2, 1, t)).toBe(false);
    expect(await tokenMatches(SECRET, U1, 2, t)).toBe(false);
    expect(await tokenMatches(SECRET, U1, 1, t.slice(0, -1) + (t.endsWith('A') ? 'B' : 'A'))).toBe(false);
    expect(await tokenMatches('z'.repeat(40), U1, 1, t)).toBe(false);
  });
  it('the comparison is the constant-time one shared with Google sync', async () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../supabase/functions/calendar-feed/token.ts'), 'utf8');
    expect(src).toMatch(/sameSecret\(/);
    expect(src).not.toMatch(/===\s*expected|expected\s*===/);
    expect(secretModule.sameSecret('abc', 'abc')).toBe(true);
    expect(secretModule.sameSecret('abc', 'abd')).toBe(false);
  });
  it('a missing or short secret is never usable (fail closed)', () => {
    expect(feedSecretUsable(undefined)).toBe(false);
    expect(feedSecretUsable('x'.repeat(31))).toBe(false);
    expect(feedSecretUsable('x'.repeat(32))).toBe(true);
  });
  it('the URLs: the https link and the same link as webcal://', async () => {
    const { url, webcalUrl } = await feedUrls('https://gvftvswyrevummbvyhxa.supabase.co', SECRET, U1, 3);
    expect(url).toBe(`https://gvftvswyrevummbvyhxa.supabase.co/functions/v1/calendar-feed?u=${U1}&v=3&t=${await feedToken(SECRET, U1, 3)}`);
    expect(webcalUrl).toBe(url.replace('https://', 'webcal://'));
  });
});

const task = (over: Partial<FeedTask> = {}): FeedTask => ({
  id: 't1', title: 'Send invoice', description: null, due_date: '2026-12-31', priority: 'high', status: 'todo',
  completed_at: null, archived_at: null, updated_at: '2026-11-28T10:30:00.000Z', created_at: '2026-11-01T09:00:00.000Z', ...over,
} as FeedTask);

describe('the iCalendar text', () => {
  const NOW = Date.UTC(2026, 10, 28, 12, 0, 0);
  it('CRLF line endings throughout, ending with one CRLF, and the calendar header', () => {
    const ics = buildIcs([task()], NOW);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    for (const l of ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//B2BNEST//Tasks//EN', 'X-WR-CALNAME:B2BNEST Tasks', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H']) {
      expect(ics.split('\r\n')).toContain(l);
    }
    expect(ics).not.toContain('VALARM');
  });
  it('one all-day event per task: stable UID, next-day DTEND, title, default description, free time', () => {
    const lines = buildIcs([task({ due_date: '2026-12-31' })], NOW).split('\r\n');
    expect(lines).toEqual(expect.arrayContaining([
      'UID:task-t1@b2bnest.online', 'DTSTART;VALUE=DATE:20261231', 'DTEND;VALUE=DATE:20270101', 'SUMMARY:📋 Send invoice',
      'DESCRIPTION:Task from B2BNEST', 'TRANSP:TRANSPARENT', 'DTSTAMP:20261128T103000Z', 'LAST-MODIFIED:20261128T103000Z',
      `SEQUENCE:${(Date.UTC(2026, 10, 28, 10, 30) - Date.UTC(2020, 0, 1)) / 1000}`,
    ]));
    expect(buildIcs([task()], NOW)).toBe(buildIcs([task()], NOW + 99_000));
  });
  it('no updated_at: created_at is used', () => {
    expect(buildIcs([task({ updated_at: null })], NOW)).toContain('DTSTAMP:20261101T090000Z');
  });
  it('escapes backslash, semicolon, comma and newlines', () => {
    expect(icsEscape('a\\b;c,d\ne\r\nf')).toBe('a\\\\b\\;c\\,d\\ne\\nf');
    expect(buildIcs([task({ description: 'Line 1\nPrice: £5, VAT; total' })], NOW)).toContain('DESCRIPTION:Line 1\\nPrice: £5\\, VAT\\; total');
  });
  it('folds at 75 octets and never splits a multi-byte character', () => {
    const enc = new TextEncoder();
    for (const filler of ['', 'x', 'xx', 'xxx']) {
      const line = 'SUMMARY:' + filler + '📋é€'.repeat(30);
      const folded = foldLine(line);
      const parts = folded.split('\r\n');
      expect(parts.length).toBeGreaterThan(1);
      parts.forEach((p, i) => {
        expect(enc.encode(p).length).toBeLessThanOrEqual(75);
        if (i > 0) expect(p.startsWith(' ')).toBe(true);
        expect(p).not.toContain('�');
      });
      expect(parts.map((p, i) => (i ? p.slice(1) : p)).join('')).toBe(line);
    }
    expect(foldLine('SHORT:ok')).toBe('SHORT:ok');
  });
  it('done, completed, archived and undated tasks are left out', () => {
    const ics = buildIcs([
      task({ id: 'keep' }), task({ id: 'done', status: 'done' }), task({ id: 'completed', completed_at: '2026-11-27T00:00:00Z' }),
      task({ id: 'archived', archived_at: '2026-11-27T00:00:00Z' }), task({ id: 'undated', due_date: null }),
    ], NOW);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain('UID:task-keep@b2bnest.online');
  });
  it('at most 2,000 events, newest due first', () => {
    const many = Array.from({ length: MAX_FEED_EVENTS + 5 }, (_, i) =>
      task({ id: `t${String(i).padStart(4, '0')}`, due_date: new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString().slice(0, 10) }));
    const ics = buildIcs(many, NOW);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(MAX_FEED_EVENTS);
    expect(ics).toContain('UID:task-t2004@b2bnest.online');
    expect(ics).not.toContain('UID:task-t0004@b2bnest.online');
    expect(ics.indexOf('task-t2004')).toBeLessThan(ics.indexOf('task-t2003'));
  });
});

describe('the feed answers the same empty 404 for every refusal', () => {
  const deps = (over: Partial<FeedDeps> = {}): FeedDeps & { reasons: string[] } => {
    const reasons: string[] = [];
    return {
      reasons, secret: SECRET, log: (r) => { reasons.push(r); },
      readFeed: async () => ({ enabled: true, version: 1 }), isDemo: async () => false, readTasks: async () => [task()],
      ...over,
    };
  };
  const req = async (o: { u?: string; v?: number; t?: string; method?: string } = {}) => {
    const u = o.u ?? U1; const v = o.v ?? 1;
    const t = o.t ?? await feedToken(SECRET, u, v);
    return new Request(`https://x.supabase.co/functions/v1/calendar-feed?u=${u}&v=${v}&t=${t}`, { method: o.method ?? 'GET' });
  };

  it('a good link: 200 with the calendar', async () => {
    const res = await handleFeed(await req(), deps());
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('text/calendar; charset=utf-8');
    expect(res.headers.get('Cache-Control')).toBe('private, max-age=900');
    expect(await res.text()).toContain('BEGIN:VCALENDAR');
  });

  const cases: [string, () => Promise<[Request, FeedDeps & { reasons: string[] }]>][] = [
    ['method', async () => [await req({ method: 'POST' }), deps()]],
    ['no_secret', async () => [await req(), deps({ secret: undefined })]],
    ['no_secret', async () => [await req(), deps({ secret: 'short-secret' })]],
    ['params', async () => [await req({ u: 'not-a-uuid', t: 'x'.repeat(43) }), deps()]],
    ['token', async () => [await req({ t: 'A'.repeat(43) }), deps()]],
    ['no_feed', async () => [await req(), deps({ readFeed: async () => null })]],
    ['disabled', async () => [await req(), deps({ readFeed: async () => ({ enabled: false, version: 1 }) })]],
    ['old_version', async () => [await req(), deps({ readFeed: async () => ({ enabled: true, version: 2 }) })]],
    ['demo', async () => [await req(), deps({ isDemo: async () => true })]],
    ['server_error', async () => [await req(), deps({ readTasks: async () => { throw new Error('db down'); } })]],
  ];
  it.each(cases)('%s: empty 404, no headers that differ, only the reason code logged', async (reason, make) => {
    const [r, d] = await make();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const res = await handleFeed(r, d);
    expect(res.status).toBe(404);
    expect(await res.text()).toBe('');
    expect([...res.headers.keys()].filter((k) => k !== 'content-type')).toEqual([]);
    expect(d.reasons).toEqual([reason]);
    const t = new URL(r.url).searchParams.get('t') as string;
    expect(d.reasons.join(' ')).not.toContain(t);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
