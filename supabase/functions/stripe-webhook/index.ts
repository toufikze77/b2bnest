import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders, makeHandler } from "./handler.ts";

const logStep = (step: string, details?: unknown) =>
  console.log(`[STRIPE-WEBHOOK] ${step}${details ? ` - ${JSON.stringify(details)}` : ""}`);

const stripeSecretKey = Deno.env.get("STRIPE_SECRET_KEY");
const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });

const rpc = async (fn: string, args: Record<string, unknown>) => {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data;
};

const handler = stripeSecretKey && webhookSecret
  ? (() => {
    const stripe = new Stripe(stripeSecretKey, { apiVersion: "2023-10-16" });
    return makeHandler({
      stripe,
      log: logStep,
      // Derived from the key prefix (sk_live_/rk_live_ vs sk_test_/rk_test_); no extra secret needed.
      expectedLivemode: /^(sk|rk)_live_/.test(stripeSecretKey),
      verify: (body, sig) => stripe.webhooks.constructEventAsync(body, sig, webhookSecret),
      // Phase 37: AI credit top-ups (docs/phase37). Granted only here, after Stripe confirms payment.
      topups: {
        grant: (a) => rpc("grant_ai_topup", {
          p_user_id: a.userId, p_pack_id: a.packId, p_checkout_session_id: a.sessionId, p_payment_intent_id: a.paymentIntentId, p_amount_pence: a.amountPence,
        }),
        void: (a) => rpc("void_ai_topup", { p_checkout_session_id: a.sessionId, p_payment_intent_id: a.paymentIntentId, p_reason: a.reason }),
      },
      store: {
        claim: async (id, type) => {
          const r = (await rpc("claim_stripe_webhook_event", { p_event_id: id, p_event_type: type, p_lease_seconds: 120 }))?.[0];
          return r?.result === "claimed" ? { result: "claimed", token: r.token } : { result: r?.result === "completed" ? "completed" : "busy" };
        },
        complete: async (id, token) => { await rpc("complete_stripe_webhook_event", { p_event_id: id, p_token: token }); },
        release: async (id, token, err) => { await rpc("release_stripe_webhook_event", { p_event_id: id, p_token: token, p_error: err }); },
        applySubscriber: (id, token, row, created) => rpc("apply_stripe_subscriber_state", { p_event_id: id, p_token: token, p_row: row, p_event_created: created }),
        updatePaymentStatus: async (id, token, a) => {
          await rpc("apply_stripe_payment_status", {
            p_event_id: id, p_token: token, p_status: a.p_status, p_stripe_session_id: a.p_stripe_session_id ?? null,
            p_stripe_payment_intent_id: a.p_stripe_payment_intent_id ?? null, p_payment_method: a.p_payment_method ?? null, p_metadata: a.p_metadata ?? null,
          });
        },
        // docs/security-1: a paid template purchase (handler.ts recordTemplatePurchase). user_documents.document_id is a
        // public.documents uuid; built-in templates ('1', '2', ...) are not documents, so for them the completed payments
        // row is the purchase record. The unique (user_id, document_id) key keeps it to one row per buyer and template.
        recordTemplatePurchase: async (_id, _token, a) => {
          if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(a.templateId)) return "not_a_document";
          const { data: doc, error: docErr } = await supabase.from("documents").select("id").eq("id", a.templateId).maybeSingle();
          if (docErr) throw new Error(`documents: ${docErr.message}`);
          if (!doc) return "not_a_document";
          const { data, error } = await supabase.from("user_documents")
            .upsert({ user_id: a.userId, document_id: a.templateId }, { onConflict: "user_id,document_id", ignoreDuplicates: true })
            .select("id");
          if (error) throw new Error(`user_documents: ${error.message}`);
          return (data ?? []).length > 0 ? "recorded" : "duplicate";
        },
        // Read-only lookups for matching a subscription to its account (handler.ts resolveOwner).
        subscribersForCustomer: async (customerId) => {
          const { data, error } = await supabase.from("subscribers").select("email, user_id").eq("stripe_customer_id", customerId).limit(10);
          if (error) throw new Error(`subscribers: ${error.message}`);
          return (data ?? []) as { email: string; user_id: string | null }[];
        },
        subscriberByEmail: async (email) => {
          const { data, error } = await supabase.from("subscribers").select("user_id, stripe_customer_id").eq("email", email).maybeSingle();
          if (error) throw new Error(`subscribers: ${error.message}`);
          return (data as { user_id: string | null; stripe_customer_id: string | null } | null) ?? null;
        },
        authEmail: async (userId) => {
          const { data, error } = await supabase.auth.admin.getUserById(userId);
          if (error) {
            if (error.status === 404) return null;
            throw new Error(`auth: ${error.message}`); // retried by Stripe
          }
          return data?.user?.email ?? null;
        },
      },
    });
  })()
  : null;

serve((req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (!handler) {
    logStep("Billing secrets missing");
    return new Response("Billing not configured", { status: 500, headers: corsHeaders });
  }
  return handler(req);
});
