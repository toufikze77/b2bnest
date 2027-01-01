import { serve as stdServe } from "https://deno.land/std@0.190.0/http/server.ts";
import { guardedServe } from '../_shared/demo-guard.ts';
import { narrowServe } from '../_shared/cors.ts'; // Edge Functions CORS batch A (docs/hmrc-p7d/README.md): answers carry the narrowed CORS headers (corsFor), never '*'.
// Demo read-only: a demo person is refused (403) before the handler runs (docs/demo-readonly).
const serve = guardedServe(narrowServe(stdServe));
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { makeHandler, memoryRateLimit } from "./request.ts";
import { providerFromEnv } from "../_shared/mail-provider.ts";
import { memoryQuotaStore, supabaseQuotaStore } from "../_shared/email-quota.ts";

// One per instance: the stand-in limit while public.email_send_log does not exist yet (docs/security-2).
const quotaFallback = memoryQuotaStore();

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });

serve(makeHandler({
  env: (n) => Deno.env.get(n),
  getUser: async (token) => {
    const { data, error } = await admin.auth.getUser(token);
    // The reply address comes from here (the auth server), never from the request body.
    return error || !data.user ? null : { id: data.user.id, email: data.user.email ?? null, email_confirmed_at: data.user.email_confirmed_at ?? null };
  },
  isSuperAdmin: async (userId) => {
    const { data } = await admin.rpc("is_super_admin", { _user_id: userId });
    return data === true;
  },
  // Phase 19: the caller's access row (state, plan_key, via) from the one access function, read with the service role.
  // An error throws, so the handler refuses and sends nothing.
  accessState: async (userId) => {
    const { data, error } = await admin.rpc("_access_state_for", { _uid: userId });
    if (error) throw new Error(`_access_state_for: ${error.code ?? ""} ${error.message}`);
    return (Array.isArray(data) ? data[0] : data) ?? null;
  },
  // 30 email steps a minute per user, per instance (same style as workflow-execute).
  rateLimit: memoryRateLimit(30, 60_000),
  // Run history rows are written with the service role, so a browser can't forge a "sent" row (docs/phase15).
  logRun: async (row) => {
    const { error } = await admin.from("workflow_run_logs").insert(row);
    if (error) throw new Error(error.message);
  },
  // docs/cleanup-1: Resend only. Without RESEND_API_KEY the step answers 503 and sends nothing.
  mail: () => providerFromEnv((n) => Deno.env.get(n)),
  quota: supabaseQuotaStore(admin),
  quotaFallback,
  // The first active company membership: the per-company daily limit.
  companyOf: async (userId) => {
    const { data } = await admin.from("organization_members").select("organization_id")
      .eq("user_id", userId).eq("is_active", true).order("joined_at", { ascending: true }).limit(1);
    return data?.[0]?.organization_id ?? null;
  },
  companyName: async (orgId) => {
    const { data } = await admin.from("organizations").select("name").eq("id", orgId).maybeSingle();
    return data?.name ?? null;
  },
  // docs/security-3 (C5): the caller, active members of their company, and CRM contacts saved by any of them.
  // Exact address match (lower-cased here and in the handler); an error throws, so the handler refuses.
  allowedRecipients: async (userId, orgId, emails) => {
    const allowed = new Set<string>();
    const { data: me, error: meErr } = await admin.auth.admin.getUserById(userId);
    if (meErr) throw new Error(`auth user: ${meErr.message}`);
    if (me.user?.email) allowed.add(me.user.email.toLowerCase());
    let people = [userId];
    if (orgId) {
      const { data, error } = await admin.from("organization_members").select("user_id").eq("organization_id", orgId).eq("is_active", true);
      if (error) throw new Error(`members: ${error.message}`);
      people = [...new Set([userId, ...(data ?? []).map((m) => m.user_id as string)])];
      const { data: profiles, error: pErr } = await admin.from("profiles").select("email").in("id", people).not("email", "is", null);
      if (pErr) throw new Error(`profiles: ${pErr.message}`);
      for (const p of profiles ?? []) if (p.email) allowed.add(String(p.email).toLowerCase());
    }
    const variants = [...new Set(emails.flatMap((e) => [e, e.toLowerCase()]))];
    const { data: contacts, error: cErr } = await admin.from("crm_contacts").select("email").in("user_id", people).in("email", variants);
    if (cErr) throw new Error(`crm: ${cErr.message}`);
    for (const c of contacts ?? []) if (c.email) allowed.add(String(c.email).toLowerCase());
    return allowed;
  },
  senderName: async (userId) => {
    const { data } = await admin.from("profiles").select("display_name, full_name").eq("id", userId).maybeSingle();
    return data?.display_name || data?.full_name || null;
  },
}));
