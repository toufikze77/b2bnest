// Invoke only with the service role key (the scheduled job in docs/phase13/schedule.sql). Nothing is sent while
// public.trial_email_settings.enabled is false. Email: Resend, or SMTP when MAIL_PROVIDER=smtp (docs/resend-mail).
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { makeHandler } from "./handler.ts";
import { sendSmtp } from "../workflow-send-email/smtp.ts";
import { chooseProvider, providerFromEnv } from "../_shared/mail-provider.ts";
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", key, { auth: { persistSession: false } });
const env = (n: string) => Deno.env.get(n);
serve(makeHandler({
  isServiceCall: (h) => !!key && h === `Bearer ${key}`,
  claim: async (limit) => {
    const { data, error } = await admin.rpc("trial_email_claim", { _limit: limit });
    if (error) throw new Error(error.message);
    return data ?? [];
  },
  finish: async (id, outcome, reply) => {
    const { error } = await admin.rpc("trial_email_finish", { _id: id, _outcome: outcome, _reply: reply });
    if (error) console.error("trial-email-sender: finish failed", { id, outcome }); // the row then turns "uncertain" after its lock
  },
  send: async (m) => {
    // Resend (RESEND_API_KEY), or the Microsoft 365 SMTP_* settings when MAIL_PROVIDER=smtp: never the Gmail fallback.
    const provider = providerFromEnv(env, { smtpSend: sendSmtp });
    if (!provider) return { status: "failed", provider: chooseProvider(env), stage: "config", code: "not_configured", reply: "email provider not configured" };
    return provider.send(m);
  },
}));
