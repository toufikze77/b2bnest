'use client';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { calendarConnected, repairDuplicatesNow, SYNCING_TEXT, syncNow, type CalendarProvider } from '@/lib/calendarSync';
import { Button } from '@/components/ui/button';
import { Loader2, CalendarCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

/**
 * Google Calendar "Sync now" (docs/google-calendar-sync/README.md): every task of the signed-in person, then
 * "Synced 3, updated 1, removed 0" or the error. onlyWhenConnected: shown only when Google Calendar is connected.
 */
export function SyncToCalendarButton({ onlyWhenConnected = false, onReconnectNeeded, provider = 'google_calendar', label = 'Sync now' }: {
  userId?: string; onlyWhenConnected?: boolean; onReconnectNeeded?: () => void;
  /** Which calendar (default Google Calendar). */
  provider?: CalendarProvider;
  /** The button text (where two calendars' buttons sit side by side). */
  label?: string;
}) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [visible, setVisible] = useState(!onlyWhenConnected);

  useEffect(() => {
    if (!onlyWhenConnected) return undefined;
    let live = true;
    void (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const id = session?.user?.id;
      const on = id ? await calendarConnected(id, provider) : false;
      if (live) setVisible(on);
    })().catch(() => { if (live) setVisible(false); });
    return () => { live = false; };
  }, [onlyWhenConnected, provider]);

  if (!visible) return null;
  const handleSync = async () => {
    setLoading(true);
    setMessage(null);
    const r = await syncNow(provider);
    setLoading(false);
    setMessage({ ok: r.ok, text: r.text });
    if (r.ok) toast.success(r.text); else toast.error(r.text);
    // The connection was marked not connected by the function: the card shows Connect again.
    if (!r.ok && 'reconnect' in r && r.reconnect) onReconnectNeeded?.();
  };
  const handleRepair = async () => {
    setLoading(true);
    setMessage(null);
    const r = await repairDuplicatesNow(provider);
    setLoading(false);
    setMessage(r);
    if (r.ok) toast.success(r.text); else toast.error(r.text);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onClick={() => { void handleSync(); }} disabled={loading} className="flex items-center gap-2">
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarCheck className="w-4 h-4" />}
        {loading ? SYNCING_TEXT : label}
      </Button>
      <Button variant="link" size="sm" className="h-auto px-1 text-xs" disabled={loading} onClick={() => { void handleRepair(); }}>Fix duplicates</Button>
      {message && <span role="status" className={message.ok ? 'text-xs text-muted-foreground' : 'text-xs text-destructive'}>{message.text}</span>}
    </div>
  );
}
