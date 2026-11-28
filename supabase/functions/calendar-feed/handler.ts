// Calendar feed: the request logic, with the database and the secret passed in (index.ts wires the real ones; the
// tests use fakes). Every failure is the same empty 404, so nothing tells a guesser what was wrong; only a short
// reason code is logged (never the token or the URL).
import { buildIcs, type FeedTask } from './ics.ts';
import { feedSecretUsable, tokenMatches } from './token.ts';

export interface FeedDeps {
  secret: string | undefined;
  /** The person's calendar_feeds row (service role), or null. Throws on a read error. */
  readFeed(userId: string): Promise<{ enabled: boolean; version: number } | null>;
  isDemo(userId: string): Promise<boolean>;
  /** Open tasks with a due date (same rules as Google Calendar sync), newest due first, at most 2,000. */
  readTasks(userId: string): Promise<FeedTask[]>;
  log?(reason: string): void;
  now?(): number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const notFound = () => new Response(null, { status: 404 });

export async function handleFeed(req: Request, deps: FeedDeps): Promise<Response> {
  const log = deps.log ?? ((r: string) => console.warn(`calendar-feed: refused (${r})`));
  const no = (reason: string) => { log(reason); return notFound(); };
  try {
    if (req.method !== 'GET') return no('method');
    if (!feedSecretUsable(deps.secret)) return no('no_secret');
    const q = new URL(req.url).searchParams;
    const u = q.get('u') ?? '';
    const vText = q.get('v') ?? '';
    const t = q.get('t') ?? '';
    if (!UUID.test(u) || !/^[1-9]\d{0,8}$/.test(vText) || !/^[A-Za-z0-9_-]{43}$/.test(t)) return no('params');
    const v = Number(vText);
    if (!(await tokenMatches(deps.secret, u, v, t))) return no('token');
    const feed = await deps.readFeed(u);
    if (!feed) return no('no_feed');
    if (!feed.enabled) return no('disabled');
    if (feed.version !== v) return no('old_version');
    if (await deps.isDemo(u)) return no('demo');
    const body = buildIcs(await deps.readTasks(u), deps.now?.() ?? Date.now());
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, max-age=900', 'Content-Disposition': 'inline; filename="b2bnest-tasks.ics"' },
    });
  } catch {
    return no('server_error');
  }
}
