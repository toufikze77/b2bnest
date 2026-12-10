// AI spend check (docs/leads-ai-spend). verify_jwt = false, like the calendar sync jobs: pg_cron sends no sign-in, only
// the x-ai-spend-cron-secret header (Vault 'ai_spend_cron_secret' = Edge Function secret AI_SPEND_CRON_SECRET), which
// handler.ts checks in constant time. Email: the project's SMTP_* settings (Microsoft 365), as the other senders use.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { makeHandler, SmtpNotConfigured, type Due } from "./handler.ts";
import { sendSmtp } from "../workflow-send-email/smtp.ts";
import { resolveSmtp } from "../workflow-send-email/handler.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });

serve(makeHandler({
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
  send: async (to, subject, text) => {
    const cfg = resolveSmtp((n) => Deno.env.get(n));
    if (!cfg || cfg.provider !== "smtp") throw new SmtpNotConfigured("SMTP_* settings are required"); // Microsoft 365 SMTP_* only
    await sendSmtp(cfg, { from: cfg.from, to: [to], subject, content: text });
  },
}));
