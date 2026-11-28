// Calendar feed (docs/icloud-calendar-feed/README.md): the private subscribe link's token. Nothing secret is stored:
// token = base64url(HMAC-SHA256(CALENDAR_FEED_SECRET, "feed:" + user_id + ":" + version)). Raising the version
// ("Regenerate link") changes the token, so old links stop working at once. No Deno imports (Vitest and Deno share it).
import { sameSecret } from '../google-calendar-sync/secret.ts';

export const MIN_FEED_SECRET_LENGTH = 32;
/** Fail closed: no secret, or a short one, means no feed and no link at all. */
export const feedSecretUsable = (secret: string | undefined | null): secret is string => !!secret && secret.length >= MIN_FEED_SECRET_LENGTH;

const base64url = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export async function feedToken(secret: string, userId: string, version: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`feed:${userId}:${version}`));
  return base64url(new Uint8Array(sig));
}

/** Constant-time comparison of a presented token with the expected one (the same helper as the sync_all secret). */
export async function tokenMatches(secret: string, userId: string, version: number, presented: string): Promise<boolean> {
  return sameSecret(presented, await feedToken(secret, userId, version));
}

/** The feed URL for one person: https://…/functions/v1/calendar-feed?u=&v=&t= (and the webcal:// form Apple opens). */
export async function feedUrls(supabaseUrl: string, secret: string, userId: string, version: number): Promise<{ url: string; webcalUrl: string }> {
  const t = await feedToken(secret, userId, version);
  const url = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/calendar-feed?u=${encodeURIComponent(userId)}&v=${version}&t=${t}`;
  return { url, webcalUrl: url.replace(/^https?:\/\//, 'webcal://') };
}
