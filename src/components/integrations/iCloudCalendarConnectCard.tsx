import { useEffect, useState } from 'react';
import { Calendar, Copy, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { IntegrationCard } from './IntegrationCard';
import {
  FEED_ADD, FEED_COPY_HELP, FEED_DESCRIPTION, FEED_FAILED, FEED_HELP, FEED_REGENERATE_CONFIRM, FEED_TITLE, FEED_WARNING,
  feedDisable, feedGet, feedRegenerate, feedStatus, type FeedLink,
} from '@/lib/calendarFeed';

interface Props {
  userId: string;
}

/**
 * Apple (iCloud) Calendar by private subscribe link (docs/icloud-calendar-feed/README.md). Apple offers no sign-in with
 * calendar access, so the old "Sign in with Apple" flow (oauth-icloud-calendar, useOAuthConnect's icloud_calendar
 * branch, store-oauth-client's icloud_calendar fields) could never work and is no longer called from here. No Client
 * ID, no password, and nothing written to user_integrations: calendar-feed-manage keeps the link (service role).
 */
const ICloudCalendarConnectCard = ({ userId }: Props) => {
  const [link, setLink] = useState<FeedLink>({ enabled: false });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let live = true;
    void feedStatus().then((r) => { if (live && r.ok) setLink(r.link); });
    return () => { live = false; };
  }, []);

  /** The link, making it first when there is none yet. */
  const ensureLink = async (): Promise<FeedLink | null> => {
    if (link.enabled && link.url && link.webcalUrl) return link;
    const r = await feedGet();
    if (!r.ok || !r.link.webcalUrl) { toast.error(FEED_FAILED); return null; }
    setLink(r.link);
    return r.link;
  };

  const handleAdd = async () => {
    setLoading(true);
    try {
      const l = await ensureLink();
      // webcal:// makes iPhone, iPad and Mac offer to subscribe in the Calendar app.
      if (l?.webcalUrl) window.location.href = l.webcalUrl;
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    const l = await ensureLink();
    if (!l?.url) return;
    try {
      await navigator.clipboard.writeText(l.url);
      toast.success('Link copied. Keep it private.');
    } catch {
      toast.error('Could not copy the link. Please try again.');
    }
  };

  const handleRegenerate = async () => {
    if (!window.confirm(FEED_REGENERATE_CONFIRM)) return;
    setLoading(true);
    const r = await feedRegenerate();
    setLoading(false);
    if (!r.ok) { toast.error(FEED_FAILED); return; }
    setLink(r.link);
    toast.success('New link made. Add it to your calendar again; the old one no longer works.');
  };

  const handleTurnOff = async () => {
    setLoading(true);
    const r = await feedDisable();
    setLoading(false);
    if (!r.ok) { toast.error('Could not turn the link off. Please try again.'); return; }
    setLink({ enabled: false });
    toast.success('Link turned off. Apple Calendar stops getting your tasks.');
  };

  return (
    <IntegrationCard
      icon={Calendar}
      title={FEED_TITLE}
      description={FEED_DESCRIPTION}
      connected={link.enabled}
      loading={loading}
      connectLabel={FEED_ADD}
      disconnectLabel="Turn off"
      onConnect={() => { void handleAdd(); }}
      onDisconnect={() => { void handleTurnOff(); }}
      docsUrl="https://support.apple.com/en-gb/102301"
      extra={(
        <div className="space-y-2">
          <Button size="sm" onClick={() => { void handleAdd(); }} disabled={loading}>
            <Calendar className="mr-2 h-4 w-4" />{FEED_ADD}
          </Button>
          <p className="text-xs font-medium text-amber-700" role="note">{FEED_WARNING}</p>
          <Button variant="outline" size="sm" onClick={() => { void handleRegenerate(); }} disabled={loading}>
            <RefreshCw className="mr-2 h-4 w-4" />Regenerate link
          </Button>
        </div>
      )}
      footer={(
        <div className="space-y-1">
          <Button variant="ghost" size="sm" className="h-auto px-1 text-xs" onClick={() => { void handleCopy(); }} disabled={loading}>
            <Copy className="mr-1 h-3 w-3" />Copy link
          </Button>
          <p className="text-xs text-muted-foreground">{FEED_HELP}</p>
          <p className="text-xs text-muted-foreground">{FEED_COPY_HELP}</p>
        </div>
      )}
    />
  );
};

export default ICloudCalendarConnectCard;
