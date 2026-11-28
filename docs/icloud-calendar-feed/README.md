# Apple (iCloud) Calendar by subscribe link

**Prepared, not applied and not deployed.** Apple has no sign-in that lets another service write to iCloud Calendar, so the old "Sign in with Apple" card could never work. Instead, each person gets a **private subscribe link** to their own tasks. Apple Calendar (iPhone, iPad, Mac) subscribes to it and refreshes it itself. It is **one way**: B2BNEST to the calendar app. No Apple password, no Apple ID details and no Client ID.

The same link works in any calendar app that can subscribe "From URL" (Outlook, Google Calendar, Windows, Android).

## The link
```
https://gvftvswyrevummbvyhxa.supabase.co/functions/v1/calendar-feed?u=<user_id>&v=<version>&t=<token>
```
- **`token`** = `base64url(HMAC-SHA256(CALENDAR_FEED_SECRET, "feed:" + user_id + ":" + version))`, without padding (43 characters). It is never stored, only recomputed.
- **`CALENDAR_FEED_SECRET`** is a new Edge Function secret, set by the owner, at least 32 characters. Both functions **fail closed** when it is missing or shorter: the feed answers 404 and the manager answers 503 with a generic message. It is never logged and never sent in a response.
- **"Add to Apple Calendar"** opens the same link as `webcal://…`, which makes Apple devices offer to subscribe.
- **Regenerate** adds 1 to `version`: the old link stops working at once. **Turn off** sets `enabled = false`: the feed answers 404.
- Changing `CALENDAR_FEED_SECRET` stops **every** link at once (each person then presses "Add to Apple Calendar" again).

## `calendar_feeds` (proposal.sql)
| Column | Type |
|---|---|
| `user_id` | `uuid` primary key, references `auth.users` on delete cascade |
| `version` | `int not null default 1`, between 1 and 999,999,999 |
| `enabled` | `boolean not null default true` |
| `created_at` | `timestamptz not null default now()` |
| `rotated_at` | `timestamptz` |

- **Service role only:** RLS on with no policies; no grants for `anon` or `authenticated`.
- **Demo guard:** the `a0_demo_readonly_guard` trigger, like every other table.
- **Data rights:** in "Download my data" and in account deletion, like `calendar_event_links` (`_shared/data-rights/tables.ts`, via the service role). Listed in `docs/demo-readonly/tables.json` as prepared, with its own trigger.

## `calendar-feed` (public GET)
- **`verify_jwt = false`**: calendar apps send no sign-in, so the link's token is the check.
- **Order:** GET only, secret usable, parameters well formed, HMAC compared in constant time (`sameSecret` from Google sync), then the row must exist, be enabled and have `version = v`, and the person must not be a demo person.
- **Every refusal is the same empty 404**, including a demo person and a server error. Only a short reason code is logged (`method`, `no_secret`, `params`, `token`, `no_feed`, `disabled`, `old_version`, `demo`, `server_error`): never `t` or the URL.
- **Which tasks:** Google Calendar sync's own rules (`wantsEvent` from `google-calendar-sync/plan.ts`): a due date, not done, not completed, not archived. At most 2,000, newest due first.
- **Headers:** `Content-Type: text/calendar; charset=utf-8`, `Cache-Control: private, max-age=900`.
- **iCalendar:** CRLF line endings; lines folded at 75 octets, never inside a UTF-8 character; `\ ; ,` and newlines escaped. Calendar: `PRODID:-//B2BNEST//Tasks//EN`, `X-WR-CALNAME:B2BNEST Tasks`, `REFRESH-INTERVAL;VALUE=DURATION:PT1H`, `X-PUBLISHED-TTL:PT1H`.
- **Each task** is an all-day event:
  - `UID:task-<id>@b2bnest.online` (stable, so a change replaces the event);
  - `DTSTAMP` and `LAST-MODIFIED` from `updated_at` (or `created_at`);
  - `SEQUENCE` = seconds since 1 Jan 2020;
  - `DTSTART;VALUE=DATE` the due date, `DTEND` the next day;
  - `SUMMARY:📋 <title>`, `DESCRIPTION` the description or "Task from B2BNEST";
  - `TRANSP:TRANSPARENT`, no alarm.
- A task that is done, archived or deleted simply leaves the feed, and the calendar app removes it at its next refresh.

## `calendar-feed-manage` (signed in)
- **`verify_jwt = false`**, and the caller is checked with `auth.getUser(token)`. A demo person is refused (403), nothing written.
- **Actions** (POST `{ action }`):
  - `status`: read only, `{ enabled: false }` or `{ enabled: true, url, webcalUrl }`;
  - `get`: makes the row, or turns it back on with the same version, and returns the link;
  - `regenerate`: version + 1 (makes the row if missing), `rotated_at` set;
  - `disable`: `enabled = false`.
- Without a usable secret: 503 "The calendar link is not available right now. Please try again later." and a clear server log line.

## The card (`iCloudCalendarConnectCard.tsx`)
- "Apple (iCloud) Calendar": "Your B2BNEST tasks appear in Apple Calendar. No password needed."
- **Not connected:** "Add to Apple Calendar" (`get`, then opens `webcal://…`), "Copy link" for other calendars ("Add calendar" → "From URL"), and "Updates arrive within about an hour."
- **Connected** (from `status`): the green "Connected" badge, the same two buttons, "Regenerate link" (confirm: "Make a new link? Old link stops working."), "Turn off", and "Anyone with this link can see your task titles. Do not share it."
- Nothing is written to `user_integrations`.
- **Kept, not called:** `oauth-icloud-calendar`, the `icloud_calendar` branches of `useOAuthConnect`, `store-oauth-client/validate.ts` and `get-oauth-config`, each with a comment saying why. Their tests stay.

## OneDrive
Hidden from the Integration Hub, like X, LinkedIn and Facebook. Its component and Edge Function stay. Help texts say "not available for now" (the repo's no-promise rule forbids "coming soon").

## SQL (prepared, not applied)
- **`proposal.sql`**: one transaction. Guarded on production as read on 28 Nov 2026: 161 tables, md5 `4a7958cff0fe74fc9dabafdb82b0a135`, `calendar_feeds` absent, `demo_readonly_guard()` present.
- **`rollback.sql`**: drops the table (every link then answers 404).
- **Tests:** `PG_RUN_USER=postgres bash docs/icloud-calendar-feed/run-test.sh` gives 25 PASS, 0 FAIL on the local chain, which matches production's table set.

## Owner steps
1. **Set the secret yourself** in Supabase (Edge Functions → Secrets): `CALENDAR_FEED_SECRET`, at least 32 random characters. Never paste it in chat.
2. **Apply** `proposal.sql`, after your explicit "approve".
3. **Deploy.** Both functions have `verify_jwt = false` in `config.toml`, so no `--no-verify-jwt` is needed:
   ```powershell
   npx.cmd supabase functions deploy calendar-feed --project-ref gvftvswyrevummbvyhxa --use-api
   npx.cmd supabase functions deploy calendar-feed-manage --project-ref gvftvswyrevummbvyhxa --use-api
   ```
4. **Publish** the front end in Lovable.
5. **Test** on an iPhone or Mac: Business tools → Integrations → "Add to Apple Calendar".

## Not verified against real Apple Calendar
- How often Apple really refreshes (it may ignore `REFRESH-INTERVAL` and choose its own timing).
- How each device and browser handles a `webcal://` link (Safari on iPhone and Mac should offer to subscribe; desktop browsers on Windows may do nothing, so "Copy link" is there).
- That Apple accepts the 404 for a turned-off link by keeping the old events or emptying the calendar.
