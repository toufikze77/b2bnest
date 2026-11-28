# Outlook Calendar: one-click connect, working tokens, automatic sync without duplicates

**Prepared, not applied and not deployed.** Outlook Calendar now works like Google Calendar (docs/google-calendar-sync/README.md, PRs #116–#120): one click to connect, then every open task with a due date appears as one all-day event in the person's default Outlook calendar, kept in step automatically.

## Reused from Google, not copied
- **The pure logic, imported from `supabase/functions/google-calendar-sync/` as it is:**
  - `plan.ts`: which tasks get an event, the content hash, create/update/skip/delete, and "gone" links;
  - `sync.ts`: the orchestration, "Fix duplicates", the time budget, 2 at a time and the lost-answer checks;
  - `limits.ts`: retry waits, 300 ms write spacing, the stale-listing age;
  - `tokens.ts`: read, refresh, write back, reconnect;
  - `secret.ts`: the `sync_all` secret.
- **Two small, provider-neutral additions** (Google keeps exactly the same behaviour, and all of Google's tests pass unchanged):
  - `sync.ts` takes an optional `builder` for the event bodies, Google's by default;
  - `tokens.ts` takes an optional `provider` for the token URL, extra refresh fields and the errors that mean "reconnect", Google's by default.
- **How the bundle is made:** supported by `scripts/flatten-function.mjs`. In the flattened folder the imported files become `gcs_*.ts`.
- **Outlook's own files** (`supabase/functions/outlook-calendar-sync/`):
  - `plan.ts`: the Graph event body and the markers;
  - `graph.ts`: the Graph client;
  - `index.ts`: the actions, the same as Google's.

## The event (Microsoft Graph, default calendar)
- **Insert** (`POST /v1.0/me/calendar/events`):
  - `subject` "📋 {title}";
  - `body` (text) as the description, or "Task from B2BNEST";
  - `isAllDay: true`, with `start` at `{due}T00:00:00` and `end` at `{due+1}T00:00:00`, both `timeZone: "UTC"` (Graph's rule: midnight to midnight, end on the next day);
  - `showAs: "free"`;
  - two hidden markers (below).
  - Reminders are left to the person's Outlook defaults.
- **Patch** (`PATCH /v1.0/me/events/{id}`): only `subject`, `body`, `start`, `end` and `isAllDay`. Never reminders, `showAs` or the markers, so a patch can't conflict with what the person or Outlook set.
- **Colour:** none. Outlook colours come from the person's own categories, which differ per mailbox, so the simplest choice that always works is no category.
- **Hidden markers:** single-value extended properties in one fixed B2BNEST namespace, `{4f1c2b9e-7a3d-4e6b-9c1f-2d8e5a7b3c60}`. Never change it, or existing events would no longer be recognised.
  - `String {…} Name b2bnest_task_id` holds the task id;
  - `String {…} Name b2bnest_user_id` holds the B2BNEST user id.
  - Events are found with `$filter=singleValueExtendedProperties/Any(ep: ep/id eq '<property>' and ep/value eq '<value>')` and `$expand=singleValueExtendedProperties($filter=id eq '<task>' or id eq '<user>')`, following `@odata.nextLink`.
  - Only this person's events are ever listed or changed, so a lost link never causes a duplicate.
- **Throttling:**
  - 429, 503 and 504 are retried after Graph's `Retry-After` (capped at 10 s), or after 1, 2, 4 and 8 s plus jitter;
  - other errors are final, with Graph's `error.code` logged and shown ("N failed (Outlook said: …)");
  - writes start at least 300 ms apart, 2 tasks at a time;
  - "Sync now" stops starting new tasks after about 100 s (`more` and `remaining`).

## Tokens and connecting
- **One B2BNEST Microsoft app** (`MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`), on the `common` endpoint, so work, school and personal accounts all work.
- **Scopes:** `openid profile email offline_access Calendars.ReadWrite`.
  - The card's email and name are read from the sign-in **id token**, so no Graph `/me` call and no `User.Read` are needed. `profile` and `email` are what put the name, the `email` claim and `preferred_username` in it.
  - A refresh asks for `offline_access Calendars.ReadWrite` only.
- **Card** (`OutlookCalendarConnectCard.tsx`):
  - Connect goes straight to Microsoft with the client id from `get-oauth-config`; no Client ID/Secret form;
  - one plain sentence on what is shared;
  - "Sync now", "Fix duplicates" and the reconnect message;
  - Disconnect clears the links (`forget_links`); the events stay in Outlook.
- **Callback** (`oauth-outlook-calendar`):
  - exchanges the code with the platform app only, and never reads or stores client credentials;
  - stores tokens with `store_integration_tokens`, with metadata limited to email, name and scope;
  - redirects to `${SITE_URL}/business-tools?tool=integrations&outlook_connected=true`. The card shows "Outlook Calendar connected" once and removes the flag.
  - It keeps `'*'` CORS and `verify_jwt = false`, which **is already in `config.toml`** and on the list in `src/test/edgeFunctions.test.ts`.
- **Sync function** (`outlook-calendar-sync`):
  - reads tokens with `get_integration_tokens` and refreshes at `https://login.microsoftonline.com/common/oauth2/v2.0/token`;
  - writes them back with `store_integration_tokens`, merging metadata (any old `client_id` or `client_secret` is dropped) and keeping the old refresh token when Microsoft sends none;
  - **`invalid_grant`, `interaction_required` or `unauthorized_client`** marks `is_connected = false` and answers `{ reconnect: true }`. "Sync now" then shows "Please reconnect Outlook Calendar", and the card offers Connect;
  - **`invalid_client`** (our secret is wrong or expired) never disconnects anyone.
  - It never uses `shared/token-refresh.ts`.
- **Connections made earlier with a person's own Client ID** fail on their first refresh, and the person is asked to reconnect, as with Google. Production had **none** on 28 Nov 2026.

## Actions (the same as Google's)
- `sync_tasks` ("Sync now");
- `sync_task` (`create_event` is still accepted): one task, after a change in the app;
- `forget_links`;
- `repair_duplicates` ("Fix duplicates");
- `sync_all`: only with the `x-calendar-sync-secret` header and the **same** `CALENDAR_SYNC_CRON_SECRET` as Google, never a sign-in.

Every link query filters by `provider = 'outlook_calendar'`. Demo people are refused, the same "refuse" decision as Google, in `_shared/demo-guard_test.ts` and `docs/demo-readonly/README.md`.

## In the app
- **After a task changes:** when it is created, edited, completed, archived or deleted, `syncTaskToCalendar` sends the single-task sync to **each connected calendar**. One RPC tells which are connected, and nothing is called for a calendar that isn't. Failures are silent and logged.
- **Project management calendar:** "Sync Google Calendar" and "Sync Outlook" each appear when that calendar is connected.
- **Integration Hub:** X (Twitter), LinkedIn and Facebook are hidden. Their components, Edge Functions and workflow code stay in the repo, unchanged. The texts that told people to connect them now say "not available for now". The repo's no-promise rule (`src/test/noInventedClaims.test.ts`, an owner decision) forbids "coming soon":
  - `Help.tsx`;
  - `KnowledgeBase.tsx`;
  - `IntegrationsGuide.tsx`;
  - the X and LinkedIn workflow steps in `lib/workflowSteps.ts` (already marked not verified).

## SQL (prepared, not applied)
- **`proposal.sql`** widens `calendar_event_links.cel_provider` to `('google_calendar', 'outlook_calendar')`. Nothing else changes.
  - It is guarded on production as read on 28 Nov 2026: 161 tables, md5 `4a7958cff0fe74fc9dabafdb82b0a135`, and `cel_provider` exactly `CHECK ((provider = 'google_calendar'::text))`.
  - The local chain run reproduces the same table set.
- **`rollback.sql`** refuses while Outlook links exist and unschedules the Outlook job.
- **`schedule.sql`** adds `b2bnest-outlook-calendar-sync` at minutes 12, 27, 42 and 57 (five minutes after Google's job), with the same Vault secret `calendar_sync_cron_secret`.
- **Tests:** `PG_RUN_USER=postgres bash docs/outlook-calendar-sync/run-test.sh` gives 19 PASS, 0 FAIL.

## Microsoft Entra (Azure) app: settings
1. **Register:** Entra admin centre → App registrations → **New registration**.
2. **Supported account types:** "Accounts in any organizational directory (any Microsoft Entra ID tenant, multitenant) and personal Microsoft accounts (e.g. Skype, Xbox)".
3. **Redirect URI:** platform **Web**, `https://gvftvswyrevummbvyhxa.supabase.co/functions/v1/oauth-outlook-calendar`.
4. **API permissions:** Microsoft Graph, **delegated**: `Calendars.ReadWrite`, `offline_access`, `openid`, `profile`, `email`.
   - These don't need admin consent by default.
   - Organisations that restrict user consent, or that only allow apps from verified publishers, will ask their admin to approve.
   - Completing **publisher verification** (Branding & properties) avoids most of that.
5. **Client secret:** Certificates & secrets → **New client secret**. The portal offers up to **24 months**.
   - Copy the **Value**, not the Secret ID.
   - Put a reminder in the diary to rotate it before it expires. An expired secret gives `invalid_client`: sync fails with that reason, but nobody is disconnected.
6. **Copy the Application (client) ID** from the Overview page.

## Owner steps
1. **Apply** `docs/outlook-calendar-sync/proposal.sql` after review. Until then, Outlook link saves are refused by the old check.
2. **Set the secrets:**
   ```powershell
   npx.cmd supabase secrets set MICROSOFT_CLIENT_ID=<Application (client) ID> MICROSOFT_CLIENT_SECRET=<secret Value> --project-ref gvftvswyrevummbvyhxa
   ```
   `CALENDAR_SYNC_CRON_SECRET` is already set for Google.
3. **Deploy.** Both functions have `verify_jwt = false` in `config.toml`, so no `--no-verify-jwt` is needed:
   ```powershell
   npx.cmd supabase functions deploy oauth-outlook-calendar --project-ref gvftvswyrevummbvyhxa --use-api
   npx.cmd supabase functions deploy outlook-calendar-sync --project-ref gvftvswyrevummbvyhxa --use-api
   npx.cmd supabase functions deploy google-calendar-sync --project-ref gvftvswyrevummbvyhxa --use-api
   ```
   The `google-calendar-sync` redeploy is only to pick up the two optional parameters. Its behaviour is unchanged.
4. **Publish the front end.**
5. **Apply** `docs/outlook-calendar-sync/schedule.sql`.

## Not verified against the live Graph API (no access from the development session)
- **Markers:** the exact `$filter … Any(…)` and `$expand … ($filter=id eq …)` syntax on extended properties, and the casing Graph returns for the property `id`. The client compares it case-insensitively.
- **All-day display:** that an all-day event with UTC midnight start and end shows on the right date in every mailbox time zone. Graph keeps all-day events floating, but check with one event.
- **The id token:** that it carries `email` or `preferred_username` for personal Microsoft accounts. If not, the card shows no address; the sync is unaffected.
- **Error codes:** the exact codes Graph returns (`TooManyRequests`, `ErrorItemNotFound`, …). The message shows whatever code arrives.
- **Refresh scope:** that Microsoft accepts the refresh with `scope=offline_access Calendars.ReadWrite`.
- **Next step:** after deploying, connect one account, press "Sync now", edit a task, and press "Fix duplicates". The function log shows any Graph error code.
