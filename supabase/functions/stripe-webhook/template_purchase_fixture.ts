// docs/security-1: an in-memory store and a template Checkout Session for the purchase tests (Deno and Vitest).
// Same rules as the database: the event claim, a payment row per session, one purchase per buyer and template.
// deno-lint-ignore-file no-explicit-any
type Any = any;

export function templateSession(over: Record<string, unknown>) {
  return {
    id: "cs_t", object: "checkout.session", mode: "payment", payment_status: "paid", currency: "gbp", amount_total: 1999,
    client_reference_id: "u-1", payment_intent: "pi_t", payment_method_types: ["card"],
    metadata: { type: "template_purchase", template_id: (over.id as string) ?? "1", user_id: "u-1" },
    ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== "id")),
  };
}

export function purchaseStore() {
  const events = new Map<string, { status: string; token: string | null }>();
  const payments = new Map<string, { status: string; metadata: Any }>([["cs_t", { status: "pending", metadata: null }]]);
  const purchases: { userId: string; templateId: string }[] = [];
  let n = 0;
  const own = (id: string, t: string) => { const e = events.get(id); if (!e || e.token !== t || e.status !== "processing") throw new Error("claim_lost"); };
  const s = {
    events, payments, purchases, failNext: 0,
    async claim(id: string) {
      const e = events.get(id); const token = `t${++n}`;
      if (e?.status === "completed") return { result: "completed" as const };
      if (e?.status === "processing") return { result: "busy" as const };
      events.set(id, { status: "processing", token }); return { result: "claimed" as const, token };
    },
    async complete(id: string, t: string) { own(id, t); events.set(id, { status: "completed", token: null }); },
    async release(id: string) { events.set(id, { status: "failed", token: null }); },
    async applySubscriber() { return "applied" as const; },
    async updatePaymentStatus(id: string, t: string, a: Record<string, Any>) {
      own(id, t);
      const p = payments.get(a.p_stripe_session_id);
      if (p) payments.set(a.p_stripe_session_id, { status: a.p_status, metadata: a.p_metadata ?? p.metadata });
    },
    async recordTemplatePurchase(id: string, t: string, a: { userId: string; templateId: string }) {
      own(id, t);
      if (s.failNext > 0) { s.failNext--; throw new Error("db unavailable"); }
      if (purchases.some((p) => p.userId === a.userId && p.templateId === a.templateId)) return "duplicate" as const;
      purchases.push({ userId: a.userId, templateId: a.templateId }); return "recorded" as const;
    },
    async subscribersForCustomer() { return []; },
    async subscriberByEmail() { return null; },
    async authEmail() { return null; },
  };
  return s;
}
