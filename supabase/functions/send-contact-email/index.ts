import { serve as stdServe } from "https://deno.land/std@0.190.0/http/server.ts";
import { guardedServe } from '../_shared/demo-guard.ts';
import { narrowServe } from '../_shared/cors.ts'; // Edge Functions CORS batch A (docs/hmrc-p7d/README.md): answers carry the narrowed CORS headers (corsFor), never '*'.
// Demo read-only: a demo person is refused (403) before the handler runs (docs/demo-readonly).
const serve = guardedServe(narrowServe(stdServe));
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { providerFromEnv } from "../_shared/mail-provider.ts";
import { makeContactHandler } from "./handler.ts";

// docs/security-2: sent through the shared mail provider; the confirmation goes only to the caller's own verified
// email. docs/support-loop: each message is also stored for Admin, Support. Rules: handler.ts.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const env = (n: string) => Deno.env.get(n);
const admin = createClient(env("SUPABASE_URL") ?? "", env("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
/** The row's ticket number (docs/admin-tickets), or null: no such column yet, or not readable. Never throws. */
const ticketNumberOf = async (id: string): Promise<string | null> => {
  const { data, error } = await admin.from("feedback_requests").select("ticket_number").eq("id", id).maybeSingle();
  return error || !data ? null : ((data as { ticket_number?: string | null }).ticket_number ?? null);
};

serve(makeContactHandler({
  env,
  getUser: async (token) => {
    const { data, error } = await admin.auth.getUser(token);
    return error || !data.user ? null : { id: data.user.id, email: data.user.email ?? null, email_confirmed_at: data.user.email_confirmed_at ?? null };
  },
  mail: () => providerFromEnv(env),
  // docs/support-loop: each message is kept in public.feedback_requests (Admin, Support), service role only.
  store: {
    recentDuplicate: async (row, since) => {
      const { data, error } = await admin.from("feedback_requests").select("id")
        .eq("user_id", row.user_id).eq("category", row.category).eq("title", row.title).eq("description", row.description)
        .gte("created_at", since).limit(1);
      if (error) return null;
      if ((data ?? []).length === 0) return false;
      return (await ticketNumberOf(String(data![0].id))) ?? true;
    },
    // docs/admin-tickets: the id is chosen here so the number can be read back afterwards with a separate query. If
    // that SQL is not applied yet the read fails and the row is simply stored without a number, never inserted twice.
    insert: async (row) => {
      const id = crypto.randomUUID();
      const { error } = await admin.from("feedback_requests").insert({ id, ...row });
      if (error) return { ok: false, code: error.code ?? "unknown" };
      return { ok: true, ticket_number: await ticketNumberOf(id) };
    },
  },
}, corsHeaders));
