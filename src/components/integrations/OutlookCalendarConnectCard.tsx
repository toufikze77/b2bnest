import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Calendar } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOAuthConnect } from '@/hooks/useOAuthConnect';
import { toast } from 'sonner';
import { IntegrationCard } from './IntegrationCard';
import CalendarPrivacyNote from './CalendarPrivacyNote';
import { SyncToCalendarButton } from '@/components/IntegrationButtons';
import { connectedText, forgetCalendarLinks, OUTLOOK_CALENDAR_DESCRIPTION, OUTLOOK_CALENDAR_SCOPE, OUTLOOK_NOT_SET_UP, resetCalendarConnectionCache } from '@/lib/calendarSync';

interface Props {
  userId: string;
}

// Outlook Calendar (docs/outlook-calendar-sync/README.md): B2BNEST's own Microsoft app, built like the Google Calendar card.
const OutlookCalendarConnectCard = ({ userId }: Props) => {
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [userInfo, setUserInfo] = useState<any>(null);
  const { initiateOAuth } = useOAuthConnect();

  const fetchStatus = async () => {
    try {
      const { data, error } = await supabase
        .rpc('get_user_integrations_safe', { p_user_id: userId });

      if (!error && data) {
        const outlook = data.find(
          integration => integration.integration_name === 'outlook_calendar'
        );

        if (outlook?.is_connected) {
          setConnected(true);
          if (outlook.metadata) {
            const metadata = typeof outlook.metadata === 'string'
              ? JSON.parse(outlook.metadata)
              : outlook.metadata;
            setUserInfo({ email: metadata?.email, name: metadata?.name });
          }
        } else {
          setConnected(false);
          setUserInfo(null);
        }
      } else {
        setConnected(false);
        setUserInfo(null);
      }
    } catch (error) {
      console.error('Error checking Outlook Calendar connection status:', error);
      setConnected(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, [userId]);

  // Back from Microsoft (oauth-outlook-calendar redirects to ?tool=integrations&outlook_connected=true): say so once, then
  // take the flag out of the address bar (React Router's replace, so the router and the address bar stay in step).
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('outlook_connected') !== 'true') return;
    toast.success(connectedText('outlook_calendar'));
    resetCalendarConnectionCache();
    params.delete('outlook_connected');
    const search = params.toString();
    navigate({ pathname: location.pathname, search: search ? `?${search}` : '' }, { replace: true });
  }, [location.search, location.pathname, navigate]);

  // B2BNEST's own Microsoft app: the person only clicks Connect and approves at Microsoft (no Client ID or Secret to type).
  const handleConnect = async () => {
    setLoading(true);
    try {
      const { data: config, error } = await supabase.functions.invoke('get-oauth-config', { body: { provider: 'outlook' } });
      const clientId = !error && typeof config?.clientId === 'string' ? config.clientId : '';
      if (!clientId) {
        toast.error(OUTLOOK_NOT_SET_UP);
        return;
      }
      resetCalendarConnectionCache();
      await initiateOAuth({
        provider: 'outlook_calendar',
        redirectPath: '/business-tools?tool=integrations',
        scope: OUTLOOK_CALENDAR_SCOPE,
        clientId,
      });
    } catch (error) {
      console.error('Error starting the Outlook Calendar connection:', error);
      toast.error('Could not start the connection. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async () => {
    setLoading(true);
    try {
      // Forget which Outlook event belongs to which task; the events themselves stay in Outlook.
      await forgetCalendarLinks('outlook_calendar');
      const { error } = await supabase
        .from('user_integrations')
        .delete()
        .eq('user_id', userId)
        .eq('integration_name', 'outlook_calendar');

      if (!error) {
        setConnected(false);
        setUserInfo(null);
        toast.success('Outlook Calendar disconnected successfully');
      }
    } catch (error) {
      console.error('Error disconnecting Outlook Calendar:', error);
      toast.error('Failed to disconnect Outlook Calendar');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <IntegrationCard
        icon={Calendar}
        title="Outlook Calendar"
        description={OUTLOOK_CALENDAR_DESCRIPTION}
        connected={connected}
        loading={loading}
        userInfo={userInfo}
        onConnect={() => { void handleConnect(); }}
        onDisconnect={handleDisconnect}
        docsUrl="https://learn.microsoft.com/graph/outlook-calendar-concept-overview"
        extra={<SyncToCalendarButton provider="outlook_calendar" onReconnectNeeded={() => { resetCalendarConnectionCache(); void fetchStatus(); }} />}
        footer={<CalendarPrivacyNote />}
      />

    </>
  );
};

export default OutlookCalendarConnectCard;
