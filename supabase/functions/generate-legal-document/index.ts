import { serve as stdServe } from "https://deno.land/std@0.168.0/http/server.ts";
import { guardedServe } from '../_shared/demo-guard.ts';
import { corsFor } from '../_shared/cors.ts'; // HMRC P7d: the demo refusal gets the narrowed CORS headers too
// Demo read-only: a demo person is refused (403) before the handler runs (docs/demo-readonly).
const serve = guardedServe(stdServe, { headersFor: (req) => corsFor(req) });
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { checkAccess } from "../_shared/access.ts";
import { makeHandler } from "./handler.ts";
import { ledgerRpcs } from "../_shared/ai-ledger.ts";
import { readRegion } from "../_shared/region.ts";

// Phase 30. verify_jwt = true (supabase/config.toml). Not deployed by this change: the owner deploys it after review
// (`node scripts/flatten-function.mjs generate-legal-document` for the flattened files). Needs OPENAI_API_KEY and the
// refund function from docs/phase20 (public.refund_ai_credit).
const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
// Phase 35: reserve / refund / usage with the request id and feature (docs/phase35/proposal.sql must be applied first).
const ledger = ledgerRpcs(admin);

serve(makeHandler({
  openAIKey: Deno.env.get("OPENAI_API_KEY"),
  getUserId: async (token) => {
    const { data: { user } } = await admin.auth.getUser(token);
    return user?.id ?? null;
  },
  // Phase 12: asked as the caller (their JWT), so the database decides.
  checkAccess: (authHeader) =>
    checkAccess(createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } })),
  // docs/region-followup: the company's country, read as the caller (organization_region_get checks membership).
  readRegion: (authHeader, organizationId) => {
    const asCaller = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    return readRegion((fn, args) => asCaller.rpc(fn, args), organizationId);
  },
  deduct: (userId, credits, ref) => ledger.deduct(userId, credits, ref),
  refund: (userId, credits, ref) => ledger.refund(userId, credits, ref),
  recordUsage: ledger.recordUsage,
  openai: (body, signal) => fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Authorization": `Bearer ${Deno.env.get("OPENAI_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  }),
}));
