// Invoke only with the service role key (the scheduled job in docs/phase10-email-senders, after approval).
// Resend only (docs/cleanup-1): without RESEND_API_KEY every call answers 503 "email sending isn't set up" and no row is claimed.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { makeHandler } from "./handler.ts";
import { emailNotSetUpResponse, providerFromEnv } from "../_shared/mail-provider.ts";

const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", key, { auth: { persistSession: false } });
const env = (n: string) => Deno.env.get(n);

const handler = makeHandler({
  env,
  isServiceCall: (h) => !!key && h === `Bearer ${key}`,
  claim: async (limit) => {
    const { data, error } = await admin.rpc("support_outbox_claim", { _limit: limit });
    if (error) throw new Error(error.message);
    return data ?? [];
  },
  finish: async (id, outcome, reply) => {
    const { error } = await admin.rpc("support_outbox_finish", { _id: id, _outcome: outcome, _reply: reply });
    if (error) console.error("support-email-sender: finish failed", { id, outcome }); // row then turns "uncertain" after its lock
  },
  recipientEmail: async (userId) => {
    const { data } = await admin.auth.admin.getUserById(userId);
    return data?.user?.email_confirmed_at ? data.user.email ?? null : null;
  },
  send: async (m) => {
    const provider = providerFromEnv(env);
    if (!provider) return { status: "failed", provider: "resend", stage: "config", code: "not_configured", reply: "email provider not configured" };
    return provider.send(m);
  },
});
serve((req) => (providerFromEnv(env) ? handler(req) : emailNotSetUpResponse()));
