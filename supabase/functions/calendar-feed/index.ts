import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0'
import { guardedDenoServeNarrow, isDemoReadonly } from '../_shared/demo-guard.ts'; // Edge Functions CORS batch A (docs/hmrc-p7d/README.md): answers carry the narrowed CORS headers (corsFor), never '*'.
// Demo read-only: a demo person's feed is refused (an empty 404, like every other refusal; docs/demo-readonly).
import { handleFeed } from './handler.ts'
import { MAX_FEED_EVENTS, type FeedTask } from './ics.ts'
// Calendar feed (docs/icloud-calendar-feed/README.md): a person's open tasks with a due date as an iCalendar
// subscription, for Apple Calendar (and Outlook or Google "subscribe from URL"). Public GET: calendar apps send no
// sign-in and no Origin; the link itself carries an HMAC token (CALENDAR_FEED_SECRET), checked in constant time.
// verify_jwt = false (config.toml). The request logic is in handler.ts.

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
)

// The same columns and rules as google-calendar-sync's openTasks, plus the change times for DTSTAMP and SEQUENCE.
const TASK_COLUMNS = 'id,title,description,due_date,priority,status,completed_at,archived_at,updated_at,created_at'

guardedDenoServeNarrow({ methods: 'GET' })((req) => handleFeed(req, {
  secret: Deno.env.get('CALENDAR_FEED_SECRET'),
  async readFeed(userId) {
    const { data, error } = await supabase.from('calendar_feeds').select('enabled,version').eq('user_id', userId).maybeSingle()
    if (error) throw new Error('feed_unreadable')
    return (data as { enabled: boolean; version: number } | null) ?? null
  },
  isDemo: (userId) => isDemoReadonly(userId),
  async readTasks(userId) {
    const { data, error } = await supabase.from('todos').select(TASK_COLUMNS)
      .eq('user_id', userId).not('due_date', 'is', null).is('archived_at', null).is('completed_at', null).neq('status', 'done')
      .order('due_date', { ascending: false }).limit(MAX_FEED_EVENTS)
    if (error) throw new Error('tasks_unreadable')
    return (data ?? []) as FeedTask[]
  },
}))
