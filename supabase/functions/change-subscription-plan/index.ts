import { serve as stdServe } from "https://deno.land/std@0.190.0/http/server.ts";
import { corsFor, preflight } from "../_shared/cors.ts"; // HMRC P7d: CORS narrowed to the allowed origins
import { guardedServe } from '../_shared/demo-guard.ts';
// Demo read-only: a demo person is refused (403) before the handler runs (docs/demo-readonly).
const serve = guardedServe(stdServe, { headersFor: (req) => corsFor(req) });
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { priceForNewSubscription } from "../_shared/plans.ts";
import { changePlan } from "./handler.ts";
import { resolveVerifiedCustomer } from "../_shared/verified-customer.ts";

const jsonWith = (cors: Record<string, string>) => (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return preflight(req);
  const json = jsonWith(corsFor(req));
  try {
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    if (!token) return json({ error: "unauthorized" }, 401);
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) return json({ error: "billing_not_configured" }, 503);
    const stripe = new Stripe(stripeKey, { apiVersion: "2023-10-16" });
    const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
    const payload = await req.json().catch(() => ({}));

    const result = await changePlan(token, payload, {
      stripe,
      getUser: async (t) => {
        const { data, error } = await supabase.auth.getUser(t);
        return error || !data?.user?.email ? null : { id: data.user.id, email: data.user.email };
      },
      getStoredCustomerId: async (userId) => {
        const { data } = await supabase.from("subscribers").select("stripe_customer_id").eq("user_id", userId).maybeSingle();
        const { data: u } = await supabase.auth.getUser(token);
        const email = u?.user?.email ?? "";
        const r = await resolveVerifiedCustomer(stripe, { id: userId, email }, (data?.stripe_customer_id as string | null) ?? null);
        if (r.customerId === null) console.error("[CHANGE-PLAN] no verified customer", r.reason);
        return r.customerId;
      },
      // In the subscription's own currency: a plan change never switches currency.
      resolvePrice: async (plan, interval, currency) => {
        const r = await priceForNewSubscription(stripe, plan, interval, currency);
        return r.ok ? r.priceId : null;
      },
    });
    if (result.status === 200 && result.body.subscriptionId) console.log("[CHANGE-PLAN] updated", JSON.stringify({ plan: result.body.plan, interval: result.body.interval }));
    return json(result.body, result.status);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[CHANGE-PLAN] error", message);
    return json({ error: "server_error", message: "Your plan hasn't changed. Please try again later." }, 500);
  }
});
