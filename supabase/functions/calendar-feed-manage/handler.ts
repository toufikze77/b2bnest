// Calendar feed links (docs/icloud-calendar-feed/README.md): the signed-in person's private subscribe link. Actions
// (POST JSON { action }): status (read only), get (creates or turns on the link), regenerate (new link; the old one
// stops at once), disable (the feed answers 404). The database and the secret are passed in (index.ts / tests).
import { feedSecretUsable, feedUrls } from '../calendar-feed/token.ts';

export interface FeedRow { enabled: boolean; version: number }
export interface ManageDeps {
  secret: string | undefined;
  supabaseUrl: string;
  /** The person's id from their sign-in (auth.getUser), or null. */
  getUserId(authHeader: string | null): Promise<string | null>;
  isDemo(userId: string): Promise<boolean>;
  readFeed(userId: string): Promise<FeedRow | null>;
  /** Insert or update: enabled true, the given version (rotated_at set when the version moved). */
  saveFeed(userId: string, row: FeedRow, rotated: boolean): Promise<boolean>;
  setEnabled(userId: string, enabled: boolean): Promise<boolean>;
  headers?: Record<string, string>;
  log?(line: string): void;
}

export const LINK_UNAVAILABLE = 'The calendar link is not available right now. Please try again later.';
export const LINK_FAILED = 'Could not create the link. Please try again.';
const ACTIONS = new Set(['status', 'get', 'regenerate', 'disable']);

export async function handleManage(req: Request, deps: ManageDeps): Promise<Response> {
  const log = deps.log ?? ((l: string) => console.error(l));
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...(deps.headers ?? {}), 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response(null, { headers: deps.headers ?? {} });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const userId = await deps.getUserId(req.headers.get('Authorization'));
    if (!userId) return json({ error: 'Unauthorized' }, 401);
    if (await deps.isDemo(userId)) return json({ error: 'This is a demo account. It is view only.' }, 403);
    const body = await req.json().catch(() => ({})) as { action?: unknown };
    const action = typeof body.action === 'string' ? body.action : '';
    if (!ACTIONS.has(action)) return json({ error: 'Unknown action' }, 400);
    // Fail closed: without a usable secret there are no links at all (the feed refuses them too).
    if (!feedSecretUsable(deps.secret)) {
      log('calendar-feed-manage: CALENDAR_FEED_SECRET is missing or shorter than 32 characters; links are off');
      return json({ error: LINK_UNAVAILABLE }, 503);
    }
    const links = (v: number) => feedUrls(deps.supabaseUrl, deps.secret as string, userId, v);
    const row = await deps.readFeed(userId);

    if (action === 'status') {
      if (!row || !row.enabled) return json({ enabled: false });
      return json({ enabled: true, ...(await links(row.version)) });
    }
    if (action === 'disable') {
      if (row?.enabled && !(await deps.setEnabled(userId, false))) return json({ error: LINK_FAILED }, 500);
      return json({ enabled: false });
    }
    if (action === 'get') {
      const version = row?.version ?? 1;
      if (!row || !row.enabled) {
        if (!(await deps.saveFeed(userId, { enabled: true, version }, false))) return json({ error: LINK_FAILED }, 500);
      }
      return json({ enabled: true, ...(await links(version)) });
    }
    // regenerate
    const version = (row?.version ?? 0) + 1;
    if (!(await deps.saveFeed(userId, { enabled: true, version }, true))) return json({ error: LINK_FAILED }, 500);
    return json({ enabled: true, ...(await links(version)) });
  } catch {
    log('calendar-feed-manage: request failed');
    return json({ error: LINK_FAILED }, 500);
  }
}
