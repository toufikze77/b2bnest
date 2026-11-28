import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { corsHeaders } from '../_shared/cors.ts';
import { verifyOAuthState } from '../_shared/oauth-state.ts';
import { demoRefusal } from '../_shared/demo-guard.ts'
// Outlook Calendar OAuth callback (docs/outlook-calendar-sync/README.md). Microsoft redirects the browser here after
// the person approves. B2BNEST's own Microsoft app only (MICROSOFT_CLIENT_ID / MICROSOFT_CLIENT_SECRET, tenant
// "common"): nothing is read from user_integrations.metadata and no client id or secret is stored. Tokens are stored
// with store_integration_tokens (like Google); the card's email and name come from the sign-in id token.

interface MicrosoftOAuthResponse {
  access_token?: string;
  token_type?: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  id_token?: string;
  error?: string;
}

/** The email and name in Microsoft's id token (returned directly by the token endpoint over TLS; used for display only). */
function idTokenProfile(idToken: string | undefined): { email?: string; name?: string } {
  try {
    const part = (idToken ?? '').split('.')[1];
    if (!part) return {};
    const claims = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='))) as Record<string, unknown>;
    const email = [claims.email, claims.preferred_username].find((v) => typeof v === 'string' && v.includes('@')) as string | undefined;
    return { ...(email ? { email } : {}), ...(typeof claims.name === 'string' ? { name: claims.name } : {}) };
  } catch {
    return {};
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');

    if (!code || !state) {
      throw new Error('Missing required parameters');
    }

    let userId: string;
    try { userId = await verifyOAuthState(state); } catch { throw new Error('Invalid OAuth state'); }
    // Demo read-only: never store a connection for a demo person (docs/demo-readonly).
    { const demo = await demoRefusal(userId, corsHeaders); if (demo) return demo; }

    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const clientId = Deno.env.get('MICROSOFT_CLIENT_ID');
    const clientSecret = Deno.env.get('MICROSOFT_CLIENT_SECRET');
    if (!clientId || !clientSecret) {
      console.error('oauth-outlook-calendar: MICROSOFT_CLIENT_ID / MICROSOFT_CLIENT_SECRET are not set');
      throw new Error('Client credentials not configured');
    }

    const tokenUrl = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
    const redirectUri = `${Deno.env.get('SUPABASE_URL')}/functions/v1/oauth-outlook-calendar`;

    // Exchange code for tokens with B2BNEST's Microsoft app
    const tokenResponse = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
      }),
    });

    const tokens: MicrosoftOAuthResponse = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !tokens.access_token) {
      // Only Microsoft's error code: never the body (it can echo the code).
      console.error('oauth-outlook-calendar: token exchange failed', tokenResponse.status, tokens.error ?? 'unknown');
      throw new Error('Failed to exchange authorization code');
    }

    // Which Microsoft account (shown on the card), from the id token: no Graph profile call, no User.Read permission.
    const profile = idTokenProfile(tokens.id_token);

    const expiresAt = tokens.expires_in ? new Date(Date.now() + tokens.expires_in * 1000).toISOString() : null;

    const { error: rpcError } = await supabaseClient.rpc('store_integration_tokens', {
      p_user_id: userId,
      p_integration_name: 'outlook_calendar',
      p_access_token: tokens.access_token,
      p_refresh_token: tokens.refresh_token || null,
      p_expires_at: expiresAt,
      p_metadata: {
        ...profile,
        ...(tokens.scope ? { scope: tokens.scope } : {}),
      },
    });

    if (rpcError) {
      console.error('oauth-outlook-calendar: tokens not saved', rpcError.code);
      throw new Error('Failed to save integration');
    }

    // Back to where the person started: Business tools, Integrations tab (the card shows "Outlook Calendar connected").
    return new Response(null, {
      status: 302,
      headers: {
        ...corsHeaders,
        Location: `${Deno.env.get('SITE_URL') || 'http://localhost:5173'}/business-tools?tool=integrations&outlook_connected=true`,
      },
    });
  } catch (error) {
    console.error('OAuth callback error:', error instanceof Error ? error.message : 'unknown');
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : String(error) }),
      {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
