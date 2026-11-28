import { useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { DEMO_READONLY_MESSAGE, isDemoNow, isDemoReadonlyError } from '@/lib/demoMode';

/** Shown when a connection can't be started (anything but the demo refusal, which has its own message). */
export const OAUTH_START_FAILED = 'Could not start the connection. Please try again.';

interface OAuthOptions {
  provider: 'slack' | 'notion' | 'trello' | 'google_calendar' | 'twitter' | 'linkedin' | 'facebook' | 'onedrive' | 'icloud_calendar' | 'outlook_calendar';
  redirectPath?: string;
  scope?: string;
  authType?: 'code' | 'token';
  prompt?: string;
  accessType?: string;
  params?: Record<string, string>;
  clientId?: string;
  clientSecret?: string;
}

export const useOAuthConnect = () => {
  const initiateOAuth = useCallback(async (options: OAuthOptions) => {
    const { provider, redirectPath = '/settings', scope, authType = 'code', prompt, accessType, params = {}, clientId: providedClientId } = options;

    try {
      // Demo read-only: no connections for a demo person (the Edge Functions refuse them too).
      if (isDemoNow()) throw new Error(DEMO_READONLY_MESSAGE);
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user || !session) throw new Error('User not authenticated');

      // Fetch server-signed OAuth state to prevent state fixation
      const { data: stateData, error: stateError } = await supabase.functions.invoke('sign-oauth-state');
      if (stateError || !stateData?.state) {
        throw new Error('Failed to create secure OAuth state');
      }
      const state = stateData.state as string;
      const baseUrl = 'https://gvftvswyrevummbvyhxa.supabase.co/functions/v1';
      
      let authUrl = '';
      
      // Special handling for Twitter OAuth 1.0a
      if (provider === 'twitter') {
        const { data, error } = await supabase.functions.invoke('oauth-twitter-request');
        
        if (error) throw error;
        if (!data?.authUrl) throw new Error('Failed to get Twitter auth URL');
        
        window.location.href = data.authUrl;
        return;
      }

      // Use provided clientId or fetch from config
      let clientId = providedClientId;
      
      if (!clientId) {
        const { data: config, error } = await supabase.functions.invoke('get-oauth-config', {
          body: { provider }
        });

        if (error) throw error;
        if (!config) throw new Error('OAuth config not found');
        
        clientId = config[provider === 'google_calendar' ? 'google' : provider];
        if (!clientId) throw new Error(`Client ID not configured for ${provider}`);
      }
      
      switch (provider) {
        case 'google_calendar': {
          const redirectUri = `${baseUrl}/oauth-google-calendar`;
          authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            response_type: 'code',
            scope: scope || 'https://www.googleapis.com/auth/calendar',
            access_type: accessType || 'offline',
            prompt: prompt || 'consent',
            state,
            ...params,
          })}`;
          break;
        }
        case 'notion': {
          if (!clientId) throw new Error('Notion Client ID is required');
          const redirectUri = `${baseUrl}/oauth-notion`;
          authUrl = `https://api.notion.com/v1/oauth/authorize?${new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            response_type: 'code',
            owner: 'user',
            state,
            ...params,
          })}`;
          break;
        }
        case 'trello': {
          if (!clientId) throw new Error('Trello API Key is required');
          const redirectUri = `${baseUrl}/oauth-trello`;
          authUrl = `https://trello.com/1/authorize?${new URLSearchParams({
            return_url: redirectUri,
            callback_method: 'fragment',
            scope: scope || 'read,write',
            expiration: 'never',
            name: 'B2B Nest',
            key: clientId,
            state,
            ...params,
          })}`;
          break;
        }
        case 'slack': {
          if (!clientId) throw new Error('Slack Client ID is required');
          const redirectUri = `${baseUrl}/oauth-slack`;
          authUrl = `https://slack.com/oauth/v2/authorize?${new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            scope: scope || 'channels:read,chat:write,users:read',
            state,
            ...params,
          })}`;
          break;
        }
        case 'linkedin': {
          const redirectUri = `${baseUrl}/oauth-linkedin`;
          authUrl = `https://www.linkedin.com/oauth/v2/authorization?${new URLSearchParams({
            response_type: 'code',
            client_id: clientId,
            redirect_uri: redirectUri,
            scope: scope || 'openid profile email w_member_social',
            state,
            ...params,
          })}`;
          break;
        }
        case 'facebook': {
          const redirectUri = `${baseUrl}/oauth-facebook`;
          authUrl = `https://www.facebook.com/v18.0/dialog/oauth?${new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            scope: scope || 'pages_manage_posts,pages_read_engagement',
            state,
            ...params,
          })}`;
          break;
        }
        case 'onedrive': {
          const redirectUri = `${baseUrl}/oauth-onedrive`;
          authUrl = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            response_type: 'code',
            scope: scope || 'Files.ReadWrite.All offline_access',
            state,
            ...params,
          })}`;
          break;
        }
        case 'icloud_calendar': {
          // no longer called by the iCloud card (28 Nov 2026): Apple Calendar now uses a subscribe link (calendar-feed, docs/icloud-calendar-feed/README.md). Kept, with its tests, so existing rows and old links keep working and the path can be removed in its own change.
          const redirectUri = `${baseUrl}/oauth-icloud-calendar`;
          authUrl = `https://appleid.apple.com/auth/authorize?${new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            response_type: 'code',
            scope: scope || 'name email',
            response_mode: 'form_post',
            state,
            ...params,
          })}`;
          break;
        }
        case 'outlook_calendar': {
          const redirectUri = `${baseUrl}/oauth-outlook-calendar`;
          authUrl = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            response_type: 'code',
            scope: scope || 'Calendars.ReadWrite offline_access',
            state,
            ...params,
          })}`;
          break;
        }
        default:
          throw new Error(`Provider ${provider} not supported`);
      }

      window.location.href = authUrl;
    } catch (error) {
      if (isDemoReadonlyError(error)) { toast.error(DEMO_READONLY_MESSAGE); return; }
      console.error('OAuth error:', error);
      // Never fail silently: a Connect button that does nothing looks broken (for example when sign-oauth-state fails).
      toast.error(OAUTH_START_FAILED);
    }
  }, []);

  return { initiateOAuth };
};