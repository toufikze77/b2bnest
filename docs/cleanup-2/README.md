# Cleanup 2: Gmail, Notion and Trello connections, and two dead functions (23 Dec 2026)

The owner retired the Gmail, Notion and Trello connections. Nobody connected them in production: on 23 Dec 2026 `public.user_integrations` held one row, `outlook_calendar` (connected).

This change removes their code from the repo, plus two functions with no callers (`truelayer-integration` and `activate-trial`).

Not touched: Outlook Calendar, Google Calendar, iCloud Calendar, OneDrive, HMRC and Stripe.

**Nothing is deployed, deleted or changed in production by this change.** The commands below are for the owner to run.

## What was checked first (read only, 23 Dec 2026)

- **Repo:** every file naming Gmail, Notion, Trello, TrueLayer, `activate-trial` or `sync-note-to-email` (search over `src`, `supabase`, `public`, `index.html`, `docs`).
- **Production database:**
  - no cron job calls any of these functions;
  - no database function, constraint, table or column mentions Gmail, Notion, Trello or TrueLayer;
  - the only `user_integrations` row is `outlook_calendar`.

## What was removed, file by file

| File | What it was | Callers before removal |
|---|---|---|
| `supabase/functions/oauth-gmail-init/` | Gmail sign-in start | only `note-pro/EmailIntegration.tsx` |
| `supabase/functions/oauth-gmail-callback/` | Gmail sign-in callback | Google's redirect, after `oauth-gmail-init` |
| `supabase/functions/sync-note-to-email/` | Saves a note as a Gmail or Outlook draft | only `note-pro/EmailIntegration.tsx` |
| `supabase/functions/notion-sync/` | Pushes tasks to Notion | only `SyncToNotionButton` (rendered nowhere) |
| `supabase/functions/trello-import/` | Pushes tasks to Trello | only `SyncToTrelloButton` (rendered nowhere) |
| `supabase/functions/shared/token-refresh.ts` | Notion and Trello token refresh (and an unused Google branch) | only `notion-sync` and `trello-import`. The calendar syncs use their own database functions, as their comments say. |
| `supabase/functions/truelayer-integration/` | Open banking link | none in the repo, the database or cron |
| `supabase/functions/activate-trial/` | Old trial start | none. The app stopped calling it in Phase 12; trials are set by the database. `PricingPlans.test.tsx` already guards this. |
| `src/components/note-pro/EmailIntegration.tsx` | Gmail and Outlook "Sync to ... draft" card | **imported by nothing** |
| `src/components/integrations/OAuthConnectCard.tsx` | Google, Notion and Trello connect card | imported by nothing |
| `src/components/IntegrationButtons.tsx` | `SyncToNotionButton`, `SyncToTrelloButton` and `ConnectIntegrationButton` removed | none. `SyncToCalendarButton` stays: the calendars use it. |
| `src/components/integrations/ConnectionModal.tsx` | the Notion and Trello entries | none. The cards that use the modal are LinkedIn, X, Facebook and OneDrive. |
| `src/hooks/useOAuthConnect.tsx` | the Notion and Trello branches | none |
| `src/components/ProjectManagement.tsx` | the `'gmail'` value of an unused type | none |
| `src/components/RouteMeta.tsx` | Help Centre page description named Gmail | now "your calendars, HMRC, banking and other services" |
| `src/pages/Onboarding.tsx` | "Connect Gmail, Google Calendar, Outlook, WhatsApp and more." | now "Connect Google Calendar, Outlook Calendar, WhatsApp and more." The example placeholder "Help connecting Gmail and HMRC" now says Google Calendar. |
| `supabase/config.toml` | the entries for `activate-trial`, `notion-sync`, `trello-import`, `truelayer-integration` and `oauth-gmail-init`, and the Gmail line in a comment | none |
| Test inventories | Function lists in `src/test/edgeFunctions.test.ts`, `_shared/cors_test.ts`, `_shared/cors_batch_a_test.ts` and `_shared/demo-guard_test.ts`. The Gmail-drafts test in `src/test/resendMail.test.ts` now checks that no Gmail API code is left. | n/a |
| Docs | `docs/hmrc-p7/privacy-wording.md` (an unpublished draft) no longer lists Notion and Trello as connectable. `docs/security-1/integrations-audit.md` has a status note at the top. | n/a |

### Decisions you may want to check

- **Outlook drafts in Note Pro were removed too, not kept.** Three reasons:
  - the only screen for them, `EmailIntegration.tsx`, was rendered nowhere;
  - `sync-note-to-email` looked for a `user_integrations` row named `outlook`, but nothing ever writes one: the Microsoft callback, `oauth-outlook-calendar`, only stores `outlook_calendar`. So the Outlook draft path could never have worked;
  - with no screen and no working path, it was dead code.
- **`oauth-outlook-init` is kept, unchanged,** because you asked to keep Outlook untouched. It now has **no caller**: its only caller was `EmailIntegration.tsx`. It asks Microsoft for mail permissions and sends the person to the calendar callback. **Question for you:** delete it in a later cleanup?
- **There was no separate Notion or Trello import.** `notion-sync` and `trello-import` both needed the stored connection token. They pushed tasks out; they did not import. So there was nothing to keep.
- **No legal text changed.** The live Privacy Policy says "Services you connect yourself (for example Google or Microsoft)". It never named Gmail, Notion or Trello, and neither do the Terms or the sub-processor wording. So its "Last updated" date is unchanged.
- **Left as they are:**
  - dated audit and history docs, such as `docs/security-1/integrations-audit.md` and the phase READMEs, which record what was true then;
  - the old SQL migrations;
  - test fixtures that use "notion" or "gmail" as sample data;
  - plain words that are not connections: "Notion, but smarter" (AI Workspace), "ClickUp/Notion inspired" (Business Tools), "Migrating from HubSpot and Trello" (an onboarding example), and "Gmail may fold repeat emails" (password reset hint).
- **TrueLayer data stays.** Deleting `truelayer-integration` does not remove or hide the bank accounts and transactions it stored earlier (docs/security-1). Those are a separate decision.

## Guard against them coming back

`src/test/removedIntegrationsGuard.test.ts` now fails the build if any of these appear in `src`, `public`, `supabase/functions`, `supabase/config.toml` or `index.html`:

- a function folder or name: `oauth-gmail-init`, `oauth-gmail-callback`, `oauth-notion`, `oauth-trello`, `notion-sync`, `trello-import`, `sync-note-to-email`, `truelayer-integration`, `activate-trial`;
- a secret name: `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `NOTION_*`, `TRELLO_*`;
- an API host: `api.notion.com`, `api.trello.com`, `trello.com/1/`, `gmail.googleapis.com`;
- a quoted provider id: `'gmail'`, `'notion'`, `'trello'`.

The tests, the generated database types, the old migrations and the docs (this file is the audit) are allowed. A second test checks that the guard catches these and does not catch the plain words listed above.

## Functions to deploy

**None.** No kept function changed.

## Live functions to delete (PowerShell, owner)

These no longer exist in the repo and nothing calls them:

```powershell
npx.cmd supabase functions delete oauth-gmail-init --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete oauth-gmail-callback --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete oauth-notion --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete oauth-trello --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete truelayer-integration --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete activate-trial --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete notion-sync --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete trello-import --project-ref gvftvswyrevummbvyhxa
npx.cmd supabase functions delete sync-note-to-email --project-ref gvftvswyrevummbvyhxa
```

- `notion-sync`, `trello-import` and `sync-note-to-email` are included because their callers were removed in this change.
- `oauth-notion` and `oauth-trello` only ever existed live; the repo never had their source.
- Order does not matter.

**Check afterwards:** `npx.cmd supabase functions list --project-ref gvftvswyrevummbvyhxa` should show none of the nine.

## Secrets to unset (PowerShell, owner)

```powershell
npx.cmd supabase secrets unset GMAIL_CLIENT_ID GMAIL_CLIENT_SECRET NOTION_CLIENT_ID NOTION_CLIENT_SECRET TRELLO_CLIENT_ID TRELLO_CLIENT_SECRET --project-ref gvftvswyrevummbvyhxa
```

- If a name is not set, the CLI reports it; that is fine.
- **Keep `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`:** Google Calendar uses them.
- Run `npx.cmd supabase secrets list --project-ref gvftvswyrevummbvyhxa` first and last to see the names. It shows names and digests, never values.

**Then revoke the OAuth apps in each provider's dashboard:**

- **Google Cloud Console:** remove the Gmail OAuth client, or its Gmail scopes and the `oauth-gmail-callback` redirect URI. **Do not change the Google Calendar app**, its client or its `oauth-google-calendar` redirect URI.
- **Notion** (My integrations): delete the B2BNEST public integration.
- **Trello** (Power-Up admin or API key page): revoke the B2BNEST key and OAuth app.

## SQL

**None needed.** Production has no Gmail, Notion or Trello rows in `user_integrations`, and no check constraint lists those provider values. Nothing in the database calls the removed functions. So there is no SQL proposal.

## Checks

- `npx tsc --noEmit -p tsconfig.app.json`: clean.
- `node scripts/check-lint-baseline.mjs`: 453 problems, so `.eslint-baseline` is lowered from 468 to 453 (the removed files carried 15).
- `npx vitest run`: 254 files, 2,623 tests passed.
- `npm run build`: OK.
- The Deno inventory tests (`supabase/functions/_shared/*_test.ts`) were updated but not run here, because Deno is not installed in this environment and CI runs vitest only.
