// Public AI help (docs/public-ai-help): verify_jwt = false (visitors are not signed in). Off unless the secret
// PUBLIC_HELP_AI_ENABLED is "true". Needs OPENAI_API_KEY and PUBLIC_HELP_AI_HASH_SECRET, and
// docs/public-ai-help/proposal.sql applied (public_help_ai_take / public_help_ai_done, service role only).
import { serve as stdServe } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { allowedOrigin, narrowServe } from "../_shared/cors.ts";
import { guardedServe } from "../_shared/demo-guard.ts";
import { hmacHex, LIMITS, makeHandler, type TakeResult } from "./handler.ts";

// CORS narrowed to the app's own origins (corsFor); the demo guard refuses a signed-in demo person (docs/demo-readonly).
const serve = guardedServe(narrowServe(stdServe, { methods: "POST, OPTIONS" }));
const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });

serve(makeHandler({
  enabled: Deno.env.get("PUBLIC_HELP_AI_ENABLED") === "true",
  openAIKey: Deno.env.get("OPENAI_API_KEY"),
  hashSecret: Deno.env.get("PUBLIC_HELP_AI_HASH_SECRET"),
  allowedOrigin: (origin) => allowedOrigin(origin),
  hmac: hmacHex,
  take: async (visitor, ip) => {
    const { data, error } = await admin.rpc("public_help_ai_take", {
      p_visitor: visitor, p_ip: ip, p_visitor_max: LIMITS.VISITOR_PER_DAY, p_ip_max: LIMITS.IP_PER_DAY,
      p_total_max: LIMITS.TOTAL_PER_DAY, p_min_gap_seconds: LIMITS.MIN_SECONDS_BETWEEN, p_in_flight_seconds: LIMITS.IN_FLIGHT_SECONDS,
    });
    if (error) throw new Error("take failed");
    return data as TakeResult;
  },
  done: async (visitor, usage) => {
    const { error } = await admin.rpc("public_help_ai_done", {
      p_visitor: visitor, p_prompt_tokens: usage?.promptTokens ?? 0, p_completion_tokens: usage?.completionTokens ?? 0,
    });
    if (error) throw new Error("done failed");
  },
  openai: (body, signal) => fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("OPENAI_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  }),
}));
