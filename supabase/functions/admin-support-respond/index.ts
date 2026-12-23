import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { corsFor, preflight } from "../_shared/cors.ts"; // CORS narrowed to the allowed origins, never '*'
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { providerFromEnv } from "../_shared/mail-provider.ts";
import { replyToAddress } from "../_shared/reply-to.ts";
import { respond } from "./handler.ts";

// docs/support-loop. verify_jwt = true (supabase/config.toml). Not deployed by this change: docs/support-loop/README.md.
// Rules: handler.ts. Everything here runs with the service role, after the handler has checked the caller.
const jsonWith = (cors: Record<string, string>) => (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return preflight(req);
  const json = jsonWith(corsFor(req));
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    const env = (n: string) => Deno.env.get(n);
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const url = env("SUPABASE_URL") ?? "";
    const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    if (!url || !serviceKey) return json({ error: "not_configured" }, 503);
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const payload = await req.json().catch(() => ({}));

    const result = await respond(token, payload, {
      getUser: async (t) => {
        const { data, error } = await admin.auth.getUser(t);
        return error || !data?.user ? null : { id: data.user.id, email: data.user.email ?? null };
      },
      roles: async (id) => {
        const { data, error } = await admin.from("user_roles").select("role").eq("user_id", id);
        return error ? null : (data ?? []).map((r: { role: string }) => String(r.role));
      },
      loadRow: async (id) => {
        const { data, error } = await admin.from("feedback_requests").select("id, user_id, title, category").eq("id", id).maybeSingle();
        return error ? { row: null, error: error.code ?? "unknown" } : { row: data ?? null };
      },
      saveRow: async (id, patch) => {
        const { error } = await admin.from("feedback_requests").update(patch).eq("id", id);
        return error ? { ok: false, code: error.code ?? "unknown" } : { ok: true };
      },
      requesterEmail: async (userId) => {
        const { data, error } = await admin.auth.admin.getUserById(userId);
        return error || !data?.user ? null : replyToAddress(data.user);
      },
      audit: async (row) => {
        const { error } = await admin.from("admin_audit_logs").insert(row);
        return error ? { ok: false, code: error.code ?? "unknown" } : { ok: true };
      },
      mail: () => providerFromEnv(env),
    });
    return json(result.body, result.status);
  } catch (e) {
    console.error("admin-support-respond: unexpected error", e instanceof Error ? e.name : "unknown");
    return json({ error: "unexpected" }, 500);
  }
});
