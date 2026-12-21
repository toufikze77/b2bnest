// AI spend check (docs/leads-ai-spend). verify_jwt = false, like the calendar sync jobs: pg_cron sends no sign-in, only
// the x-ai-spend-cron-secret header (Vault 'ai_spend_cron_secret' = Edge Function secret AI_SPEND_CRON_SECRET), which
// handler.ts checks in constant time. Email: Resend only (docs/cleanup-1); without RESEND_API_KEY every call answers
// 503 "email sending isn't set up" and nothing is claimed. The alert goes only to the address saved in ai_spend_settings.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { makeHandler, type Due } from "./handler.ts";
import { emailNotSetUpResponse, providerFromEnv } from "../_shared/mail-provider.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });

const env = (n: string) => Deno.env.get(n);
const handler = makeHandler({
  cronSecret: Deno.env.get("AI_SPEND_CRON_SECRET"),
  due: async () => {
    const { data, error } = await admin.rpc("ai_spend_alert_due");
    if (error) throw new Error("due failed");
    return data as Due;
  },
  finish: async (month, level, ok, err) => {
    const { error } = await admin.rpc("ai_spend_alert_finish", { p_month: month, p_level: level, p_ok: ok, p_error: err });
    if (error) throw new Error("finish failed");
  },
  send: async (m) => {
    // Resend only (docs/cleanup-1). Unreachable without a key: the request was already answered 503 below.
    const provider = providerFromEnv(env);
    if (!provider) return { status: "failed", provider: "resend", stage: "config", code: "not_configured", reply: "email provider not configured" };
    return provider.send(m);
  },
});
serve((req) => (providerFromEnv(env) ? handler(req) : emailNotSetUpResponse()));
