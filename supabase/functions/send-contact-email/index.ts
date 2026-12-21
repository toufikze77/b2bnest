import { serve as stdServe } from "https://deno.land/std@0.190.0/http/server.ts";
import { guardedServe } from '../_shared/demo-guard.ts';
import { narrowServe } from '../_shared/cors.ts'; // Edge Functions CORS batch A (docs/hmrc-p7d/README.md): answers carry the narrowed CORS headers (corsFor), never '*'.
// Demo read-only: a demo person is refused (403) before the handler runs (docs/demo-readonly).
const serve = guardedServe(narrowServe(stdServe));
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { providerFromEnv } from "../_shared/mail-provider.ts";
import { sendSmtp } from "../workflow-send-email/smtp.ts";
import { makeContactHandler } from "./handler.ts";

// docs/security-2: sent through the shared mail provider; the confirmation goes only to the caller's own verified
// email. Rules: handler.ts.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const env = (n: string) => Deno.env.get(n);
const admin = createClient(env("SUPABASE_URL") ?? "", env("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });

serve(makeContactHandler({
  env,
  getUser: async (token) => {
    const { data, error } = await admin.auth.getUser(token);
    return error || !data.user ? null : { id: data.user.id, email: data.user.email ?? null, email_confirmed_at: data.user.email_confirmed_at ?? null };
  },
  mail: () => providerFromEnv(env, { smtpSend: sendSmtp }),
}, corsHeaders));
