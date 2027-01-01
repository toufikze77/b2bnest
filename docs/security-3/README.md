# Security round 3: verified findings only (1 Jan 2027)

Scope: the items the owner verified from an automated scan. Nothing here has been applied to production. SQL files are
**proposals**: the owner reviews and applies them. Edge Function changes are in the repo and take effect only when
the owner deploys them. Production was read only (policies, functions, grants, counts, Edge Function list, and the
names, not the values, of Edge request log fields).

Tests for the SQL: `PG_RUN_USER=postgres bash docs/security-3/run-test.sh` (a throwaway local Postgres; 52 PASS, 0 FAIL).

| Item | Status | What changed |
| --- | --- | --- |
| B2 rota pay and shifts | Confirmed | `proposal-rota.sql` / `rollback-rota.sql`; app reads a member's own row through a new function |
| B1 documents | Confirmed | `proposal-documents.sql` / `rollback-documents.sql` |
| D1 b2b-form-submit | Confirmed (2 remaining gaps) | Edge Function code + tests |
| C5 workflow-send-email | Confirmed (partly in place) | Edge Function code + tests |
| C1, C2 share-project, share-task | Already fixed | Test added to pin it |
| C3, C6 send-task-notification | Already fixed, with one note | Test added to pin it; no code change |
| C4 send-invitation-email | Not present (removed 21 Dec 2026) | Repo and production |
| D2 slack-commands | Not present | Repo and production |
| Phase 2 Group A | Design only | `phase2-entitlement-design.md` |

## B2: rota pay rates and shifts (highest priority)

**Confirmed on production.** `rota_employees_select_org_members` and `rota_shifts_select_org_members` used only
`user_is_organization_member(organization_id, auth.uid())`, so any active member could read `pay_rate_pence`,
`contracted_hours` and every shift through the API. Production now: 10 employee rows (none linked to a user yet), 216
shifts (draft and published). Company roles in use: owner, admin, member (manager is allowed by the check constraint,
none exist yet).

**Proposal (`proposal-rota.sql`)**
- New helpers, all `SECURITY DEFINER`, `search_path ''`, no `anon` execute:
  - `rota_is_manager(org, uid)`: active owner, admin or manager of that company.
  - `rota_employee_is_self(employee, org, uid)`: the employee row is linked to this user, is in `org`, and the user
    is an active member of `org`.
  - `rota_my_employee(org)`: a member's own row with **no pay or hours columns** (id, organization_id, user_id,
    full_name, email, job_title, color, is_active). MFA guard as the other rota functions.
- `rota_employees`: the SELECT policy becomes `rota_employees_select_managers` (owner, admin, manager). An ordinary
  member reads no rows from the table, not even their own (so no pay rate at all); they use `rota_my_employee`.
- `rota_shifts`: `rota_shifts_select_manager_or_own`: owner, admin, manager see all; a member sees only shifts on
  their own linked employee row.
- `rota_leave_requests` / `rota_leave_allowances`: the "own" part of the SELECT policies looked up `rota_employees`
  inline, which runs under the member's own row security and would have stopped working. It now uses
  `rota_employee_is_self`. Same rule as before.
- `anon` loses its (unused) SELECT grant on both tables. Writes, the MFA policy and the demo guard trigger are unchanged.

**Owner decisions**
1. *Published-only for members?* There is no existing rule: members cannot open Schedule in the app, and "publish" is
   a paid feature, so companies on the preview never publish. The proposal shows a member **all their own shifts,
   draft and published**. If you want published-only, change the second line of `rota_shifts_select_manager_or_own` to
   `OR (status = 'published' AND public.rota_employee_is_self(...))`.
2. *Managers and writes.* The app lets a company manager plan the rota, but the server has always allowed writes for
   owner and admin only. This proposal gives managers full **read** (as asked) and leaves writes as they are. Tell me
   if managers should also write.
3. *A member's own pay rate.* Hidden from the member too (as asked). If you later want a member to see their own rate,
   add `pay_rate_pence` to `rota_my_employee`.

**App changes** (work before and after the SQL):
- `src/hooks/useRota.tsx`: a user who is not owner, admin or manager loads their own row through `rota_my_employee`.
- `src/lib/rotaLeaveApi.ts` (Holiday): `myEmployee` uses `rota_my_employee`.
- `src/hooks/useDashboardWidgets.ts` ("Rota today" widget): a member sees their own shift, named from their own row.
- Checked, no change needed: Schedule, Employees and the dialogs (managers only, table reads still allowed);
  `leave_*` and `rota_can_add_employee` functions (security definer); data export and account delete (service role).

**Tests** (`test.sql`, company A and company B matrix): before, a member reads another's pay rate and every shift
(the gap). After: a member reads no employee rows, cannot read another's pay rate, reads their own row through the
function (which has no pay columns), sees only their own shifts and their own holiday and allowance; owner, admin and
manager read all; another company's admin reads nothing of company A and the function returns nothing for them; anon
has no grant; the demo member sees only their own shift and still cannot write; MFA still applies; re-run is
idempotent; rollback restores the old behaviour. App: `src/lib/rotaMemberReads.test.ts`.

## B1: documents

**Confirmed.** `documents_select_own_or_public` let **every signed-in user** of any company read rows with
`is_public = true` (the policy role is `authenticated`, so not anonymous callers; `anon` had a SELECT grant but no
policy). Insert, update and delete needed only `auth.uid() = user_id`, so the admin-only HR, Financial, Legal and
Operations uploads were checked in the browser alone (`useUserRole().canUpload`). Production: 0 rows.

**Where `is_public` is used:** nowhere in the app. The only writer was the September 2026 migration that marked
super-admin free rows (none exist now). `is_public` in `ProfileSetup.tsx` and `AdminSocial.tsx` is a different table.
So the read path is removed.

**Proposal (`proposal-documents.sql`)**
- SELECT: own rows or super admin. No `is_public` branch; `anon` grant removed.
- INSERT, UPDATE (both sides), DELETE: own rows, and for the library categories (`hr`, `financial`, `legal`,
  `operations`, any case or spacing) the platform admin role from `user_roles` (owner, admin or super_admin: the
  same rule as `canUpload`) through `documents_is_library_admin()` (`SECURITY DEFINER`, `search_path ''`).
  Other categories (the onboarding CSV import, "Imported") stay as they are. Super admin unchanged.

**Owner decision:** you asked for HR. The other three library pages use the same browser-only check, so the proposal
covers all four. Remove them from `documents_is_library_category` to limit it to HR.

**Tests:** before, another user reads a public HR row and a plain user can add an HR document. After: no cross-user
read whatever the flag, anon has no grant, a plain user cannot add HR (or " HR ", financial, legal, operations), cannot
move their own row into HR, cannot change or delete an HR row; can still import their own non-library rows; a
platform admin can add HR; super admin unchanged; idempotent; rollback.

## D1: b2b-form-submit

Already in place (unchanged): honeypot, minimum time, 10 per IP per day, daily cap on the AI score.
- **No analysis to the visitor.** The answer is now only `{ success: true, message }`: no `id`, no `ai_score`. The
  quiet bot rejection answers exactly the same, so a bot cannot tell them apart. `src/pages/B2BForm.tsx` no longer
  shows a score.
- **Client address.** Supabase Edge Functions run behind Cloudflare, which sets `cf-connecting-ip` and replaces any
  value the caller sends. Production logs (field names and a count only, 968 requests) show `cf-connecting-ip` on
  every request and equal to `x-real-ip` on every request; `x-forwarded-for` does not reach the function. The handler
  now uses `cf-connecting-ip`, then `x-real-ip`, and never `x-forwarded-for`. With neither, all such requests share
  one "unknown" bucket (limited, not open).
- Tests (`src/test/b2bFormSubmit.test.ts`, Deno `handler_test.ts`): header order, `x-forwarded-for` ignored, a
  changing `x-forwarded-for` does not reset the limit, no header shares one bucket, the response has no score or id,
  and the bot and real answers are identical.

## C5: workflow-send-email

Already in place (unchanged): signed-in caller, kill switch, plan check, confirmed email required, **lower daily cap for
trial companies** (20 a day per person and per company, against 100 on Business and 300 on Scale), Reply-To = the
caller's own verified address from the auth server, a footer with the abuse line, placeholder values escaped, subject
at most 200 and message at most 5,000 characters (shared renderer), at most 5 recipients, 30 sends a minute.

Chosen and added (smallest safe set):
1. **Recipients limited to the caller's company**: the caller's own address, active members of their company, or CRM
   contacts saved by the caller or by an active member of their company. Checked on the server before any count is
   used; a failed check refuses (fail closed); the answer never echoes addresses. Why: this is the one control that
   stops the step being used to email strangers from B2BNEST's address, and it fits what the step is for (customers
   and colleagues). The owner can lift it with the secret `WORKFLOW_EMAIL_ANY_RECIPIENT=true`.
2. **Plain text only.** The Studio never sends HTML; a request that asks for HTML is now sent as text, so no
   caller-written markup (links dressed as buttons, hidden text) reaches a recipient.
3. **The footer names the company**: "Sent by Sam Owner of Acme Ltd using B2BNEST." plus the existing abuse line.

**Changes to existing workflows:** an email step to an address that is not the caller, a colleague or a saved CRM
contact now stops with "Workflow emails can go only to you, people in your company, or contacts saved in your CRM…
Nothing was sent." Production has 2 email-step runs in total (1 in the last 30 days), so the impact is small. The
in-app guide shows the new rule.
Tests: Deno `security3_test.ts` (8 tests), `src/test/workflowEmailLimits.test.ts`, `src/lib/workflowGuide.test.ts`.

## Already fixed or not present (no code change)

- **C1, C2 share-project, share-task**: confirmed. They load the item with the caller's own token (row security
  decides), build the email from database values, escape the title, description and the caller's message (plain
  text, at most 500 characters), need a signed-in caller, apply hourly and daily limits, and add the abuse footer.
- **C3, C6 send-task-notification**: confirmed signed-in caller, content built from the database, every user string
  escaped, and a refusal (403) unless both the caller and the recipient are related to the task. **Note:** it reads
  the task with the service role plus that explicit check (not as the caller), and it has **no rate limit** of its
  own; recipients can only be people already on the task or project, which bounds misuse. Not changed, as instructed;
  say if you want the shared daily limit added.
- **C4 send-invitation-email, D2 slack-commands**: removed, not in the repo (removed 21 Dec 2026) and not in the production
  Edge Function list (read 1 Jan 2027).
- Test: `src/test/security3Confirmations.test.ts` pins all of the above.

## How to apply (owner)

1. Read `proposal-rota.sql` and `proposal-documents.sql`. Apply each in the SQL editor (each is one transaction and
   safe to run twice). Rollbacks: `rollback-rota.sql`, `rollback-documents.sql`.
2. Deploy the app (the rota changes work before and after the SQL) and the two Edge Functions:
   `supabase functions deploy b2b-form-submit` and `supabase functions deploy workflow-send-email`.
3. Optional: `supabase secrets set WORKFLOW_EMAIL_ANY_RECIPIENT=true` only if you decide workflow emails may go to
   any address.
