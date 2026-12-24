import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { corsFor, preflight } from "../_shared/cors.ts"; // CORS narrowed to the allowed origins, never '*'
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { providerFromEnv } from "../_shared/mail-provider.ts";
import { replyToAddress } from "../_shared/reply-to.ts";
import { respond } from "./handler.ts";

// docs/support-loop. verify_jwt = true (supabase/config.toml). Not deployed by this change: docs/support-loop/README.md.
// Rules: handler.ts. Everything here runs with the service role, after the handler has checked the caller.
// A column or table that does not exist yet (Postgres 42703 / 42P01, or PostgREST's schema cache PGRST204 / PGRST205).
const isMissing = (code?: string) => code === "42703" || code === "42P01" || code === "PGRST204" || code === "PGRST205";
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
      // docs/admin-tickets: ask for the ticket number too; before that SQL is applied the column is missing, so ask again
      // without it and carry on exactly as before.
      loadRow: async (id) => {
        const withNumber = await admin.from("feedback_requests").select("id, user_id, title, category, status, ticket_number").eq("id", id).maybeSingle();
        if (!withNumber.error) return { row: withNumber.data ?? null };
        if (!isMissing(withNumber.error.code)) return { row: null, error: withNumber.error.code ?? "unknown" };
        const { data, error } = await admin.from("feedback_requests").select("id, user_id, title, category, status").eq("id", id).maybeSingle();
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
      events: async (rows) => {
        const { error } = await admin.from("platform_ticket_events").insert(rows);
        return error ? { ok: false, missing: isMissing(error.code), code: error.code ?? "unknown" } : { ok: true };
      },
      // docs/ticket-status-emails: one status notice per ticket and status an hour. Missing table: no check (the hourly
      // idempotency key in handler.ts still stops a repeat).
      statusEmailedSince: async (ticketId, status, sinceIso) => {
        const { data, error } = await admin.from("platform_ticket_events").select("id")
          .eq("ticket_id", ticketId).eq("kind", "status").eq("meta->>to", status).eq("meta->>emailed", "true")
          .gte("created_at", sinceIso).limit(1);
        if (error) return { found: false, missing: isMissing(error.code), code: error.code ?? "unknown" };
        return { found: (data ?? []).length > 0 };
      },
      mail: () => providerFromEnv(env),
    });
    return json(result.body, result.status);
  } catch (e) {
    console.error("admin-support-respond: unexpected error", e instanceof Error ? e.name : "unknown");
    return json({ error: "unexpected" }, 500);
  }
});
