import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0'
import { corsHeaders } from '../_shared/cors.ts'
import { guardedDenoServeNarrow, isDemoReadonly } from '../_shared/demo-guard.ts'; // Edge Functions CORS batch A (docs/hmrc-p7d/README.md): answers carry the narrowed CORS headers (corsFor), never '*'.
// Demo read-only: demo people get 403 (docs/demo-readonly)
import { handleManage } from './handler.ts'
// The signed-in person's private calendar subscribe link (docs/icloud-calendar-feed/README.md). verify_jwt = false
// (config.toml): the caller is checked here with auth.getUser(token), like the other functions. calendar_feeds is
// written with the service role only (no policies for users). The request logic is in handler.ts.

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const supabase = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')

guardedDenoServeNarrow({ methods: 'POST, OPTIONS' })((req) => handleManage(req, {
  secret: Deno.env.get('CALENDAR_FEED_SECRET'),
  supabaseUrl,
  headers: corsHeaders,
  async getUserId(authHeader) {
    if (!authHeader?.startsWith('Bearer ')) return null
    const authClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY') ?? '')
    const { data, error } = await authClient.auth.getUser(authHeader.replace('Bearer ', ''))
    return error || !data?.user?.id ? null : data.user.id
  },
  isDemo: (userId) => isDemoReadonly(userId),
  async readFeed(userId) {
    const { data, error } = await supabase.from('calendar_feeds').select('enabled,version').eq('user_id', userId).maybeSingle()
    if (error) throw new Error('feed_unreadable')
    return (data as { enabled: boolean; version: number } | null) ?? null
  },
  async saveFeed(userId, row, rotated) {
    const { error } = await supabase.from('calendar_feeds').upsert(
      { user_id: userId, enabled: row.enabled, version: row.version, ...(rotated ? { rotated_at: new Date().toISOString() } : {}) },
      { onConflict: 'user_id' })
    if (error) console.error('calendar-feed-manage: link not saved', error.code)
    return !error
  },
  async setEnabled(userId, enabled) {
    const { error } = await supabase.from('calendar_feeds').update({ enabled }).eq('user_id', userId)
    if (error) console.error('calendar-feed-manage: link not changed', error.code)
    return !error
  },
}))
