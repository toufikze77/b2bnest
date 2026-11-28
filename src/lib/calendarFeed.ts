// Apple (iCloud) Calendar by subscribe link (docs/icloud-calendar-feed/README.md). The calendar-feed-manage function
// makes, shows, regenerates and turns off the person's private link; the calendar-feed function serves it. Apple has
// no sign-in for iCloud Calendar, so this is a subscription: one way, B2BNEST to the calendar app, refreshed by the
// app on its own schedule. No password and no Client ID.
import { supabase } from '@/integrations/supabase/client';

export interface FeedLink { enabled: boolean; url?: string; webcalUrl?: string }

export const FEED_TITLE = 'Apple (iCloud) Calendar';
export const FEED_DESCRIPTION = 'Your B2BNEST tasks appear in Apple Calendar. No password needed.';
export const FEED_ADD = 'Add to Apple Calendar';
export const FEED_HELP = 'Updates arrive within about an hour.';
export const FEED_COPY_HELP = 'Other calendars (Windows, Android, Outlook, Google): copy the link, then choose "Add calendar" and "From URL".';
export const FEED_WARNING = 'Anyone with this link can see your task titles. Do not share it.';
export const FEED_REGENERATE_CONFIRM = 'Make a new link? Old link stops working.';
export const FEED_FAILED = 'Could not create the link. Please try again.';

async function call(action: 'status' | 'get' | 'regenerate' | 'disable'): Promise<{ ok: true; link: FeedLink } | { ok: false }> {
  try {
    const { data, error } = await supabase.functions.invoke('calendar-feed-manage', { body: { action } });
    if (error || !data || typeof data.enabled !== 'boolean') return { ok: false };
    const link: FeedLink = { enabled: data.enabled };
    if (typeof data.url === 'string' && /^https:\/\//.test(data.url)) link.url = data.url;
    if (typeof data.webcalUrl === 'string' && /^webcal:\/\//.test(data.webcalUrl)) link.webcalUrl = data.webcalUrl;
    return { ok: true, link };
  } catch {
    return { ok: false };
  }
}
/** Read only: is the link on, and what is it (makes nothing). */
export const feedStatus = () => call('status');
/** Make the link (or turn it back on). */
export const feedGet = () => call('get');
/** A new link; the old one stops working at once. */
export const feedRegenerate = () => call('regenerate');
/** Turn the link off (the feed then answers "not found"). */
export const feedDisable = () => call('disable');
