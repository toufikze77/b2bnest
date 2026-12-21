import { serve as stdServe } from "https://deno.land/std@0.190.0/http/server.ts";
import { guardedServe } from '../_shared/demo-guard.ts';
import { narrowServe } from '../_shared/cors.ts'; // Edge Functions CORS batch A (docs/hmrc-p7d/README.md): answers carry the narrowed CORS headers (corsFor), never '*'.
// Demo read-only: a demo person is refused (403) before the handler runs (docs/demo-readonly).
const serve = guardedServe(narrowServe(stdServe));
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { createPayment, type AccessState } from "./handler.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    if (!token) return json({ error: "Unauthorized" }, 401);
    const anon = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_ANON_KEY") ?? "");
    const { data: userData, error: userErr } = await anon.auth.getUser(token);
    if (userErr || !userData?.user) return json({ error: "Unauthorized" }, 401);
    const payload = await req.json().catch(() => ({}));

    const service = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
    const stripeSecretKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeSecretKey) throw new Error("Stripe secret key not configured");
    const stripe = new Stripe(stripeSecretKey, { apiVersion: "2023-10-16" });

    const r = await createPayment({ id: userData.user.id, email: userData.user.email ?? "" }, payload, req.headers.get("origin"), {
      stripe,
      log: (step, details) => console.log(`[CREATE-PAYMENT] ${step}${details ? ` - ${JSON.stringify(details)}` : ""}`),
      storedCustomerId: async (userId) => {
        const { data } = await service.from("subscribers").select("stripe_customer_id").eq("user_id", userId).maybeSingle();
        return (data?.stripe_customer_id as string | null) ?? null;
      },
      // docs/security-1: a catalogue template is sold only when its published row carries a price (data.price, in pounds).
      catalogTemplate: async (id) => {
        const q = service.from("template_catalog").select("id, slug, status, data").eq("status", "published");
        const { data, error } = await (UUID.test(id) ? q.eq("id", id) : q.eq("slug", id)).maybeSingle();
        if (error) throw new Error(`template_catalog: ${error.message}`);
        if (!data) return null;
        const d = (data.data ?? {}) as Record<string, unknown>;
        const pounds = typeof d.price === "number" ? d.price : Number.NaN;
        if (!Number.isFinite(pounds)) return null;
        const title = [d.title, d.name, data.slug].find((v) => typeof v === "string" && v.trim()) as string;
        return { id: String(data.id), title: title.trim().slice(0, 200), pence: Math.round(pounds * 100) };
      },
      // The same answer the app gets from my_access_state(), for this person (service role only).
      accessState: async (userId) => {
        const { data, error } = await service.rpc("_access_state_for", { _uid: userId });
        if (error) throw new Error(`access: ${error.message}`);
        const row = Array.isArray(data) ? data[0] : data;
        return (row?.state as AccessState | undefined) ?? null;
      },
      recordPayment: async (args) => {
        const { error } = await service.rpc("create_payment_record", args);
        if (error) throw new Error(error.message);
      },
    });
    return json(r.body, r.status);
  } catch (error) {
    console.error("Error creating Stripe payment:", error instanceof Error ? error.message : String(error));
    return json({ error: (error as Error)?.message || "Failed to create payment session" }, 500);
  }
});
