# Phase 2, Group A: one server-side entitlement check (DESIGN ONLY, no migrations)

Status: waiting for the owner's trial-end rule. Nothing here is written as a migration.

## The finding

For `ai_workspaces`, `invoices`, `quotes`, `bills`, `bank_accounts`, `expenses`, `projects`, `crm_contacts` and rota
publishing, the plan or trial is checked in the browser only. The server policies (read 1 Jan 2027) check ownership
or company membership, never the plan:

| Table | Current policies (production) |
| --- | --- |
| ai_workspaces | 4 policies, `auth.uid() = user_id` |
| invoices, quotes, bills | 4 policies each, `auth.uid() = user_id` |
| bank_accounts, expenses, crm_contacts | 1 `ALL` policy each, `auth.uid() = user_id` |
| projects | `projects_org_select/insert/update/delete` (membership, owner, admin, project member) |
| rota_week_publications | `rota_pub_*` (admin writes); publishing also updates `rota_shifts.status` |

All of them also have the restrictive `require_aal2_if_enrolled` (MFA) policy and the demo guard trigger.

## The helper

The pattern already exists: `leave_access_ok()` and `time_tracker_access_ok()` read `public._access_state_for(uid)`.
One shared helper:

```sql
-- Sketch only.
create function public.entitlement_write_ok() returns boolean
language plpgsql stable security definer set search_path to '' as $$
begin
  if coalesce(auth.role(), current_user) in ('service_role','postgres','supabase_admin') then return true; end if;
  return exists (select 1 from public._access_state_for(auth.uid()) s where s.state in ('owner','subscribed','trial'));
end $$;
```

It would be added as **restrictive** policies for `INSERT`, `UPDATE` and `DELETE` only (never `SELECT`):
`entitlement_write_insert/_update/_delete` on each table above, plus `rota_shifts` UPDATE of `status` to `published`
(through a publish RPC or a trigger, since a policy cannot see which column changed), and `rota_week_publications`.
Restrictive means it can only take access away; it never widens what the existing policies allow.

For features limited to certain plans (for example rota publishing on Business Premium), a second helper
`entitlement_feature_ok(feature text)` would read the plan key from the same access row, with the plan list kept in one
SQL table so the browser and server read the same list.

## What a user keeps when the trial ends

- **Read:** everything they or their company created (SELECT is untouched). Exports keep working (service role).
- **Write:** refused with one clear error code (for example `ENTITLEMENT_REQUIRED`); the app would map it to a plain
  "Your trial has ended" message (to be built with the migrations).
- **Delete:** open question for the owner. Recommended: allow deleting one's own rows (right to erasure, and account
  deletion already runs with the service role), so `DELETE` would **not** get the restrictive policy.

## Who is protected and how

- **Demo account:** unchanged; the demo guard trigger already refuses every write, and reads do not change.
- **Team members of a paid company:** `_access_state_for` already returns `subscribed` with `via = 'company'` when the
  company's billing owner is subscribed, so members keep writing.
- **Owners, super admins and master accounts:** `state = 'owner'`, always allowed.
- **Suspended accounts:** `state = 'suspended'`, refused (as today for leave and time tracking).
- **Existing data:** nothing is changed or deleted; only new writes are checked.
- **Server jobs:** service role bypasses (as in `mfa_ok`).

## Test plan (when approved)

On the throwaway cluster (same harness as `run-test.sh`), per table: a trial user writes; a subscribed user writes; a
trial-ended user reads but cannot insert or update (and delete per the owner's rule); a member of a paid company whose
own trial ended still writes; an owner and a super admin write; the demo user still cannot write; a suspended user
cannot write; service role writes; another company still reads nothing (tenant matrix unchanged); re-run and rollback.
App: every write path shows the "trial ended" message for `ENTITLEMENT_REQUIRED`.

## Owner decisions needed before migrations

1. The trial-end rule: read-only (recommended) or something else.
2. Whether delete stays allowed after the trial.
3. Which features are plan-limited beyond "paid or trial" (rota publishing today).
