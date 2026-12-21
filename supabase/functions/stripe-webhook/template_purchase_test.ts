// docs/security-1: a paid template purchase is recorded by the webhook, exactly once. No Stripe, no database.
import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { makeHandler, type Store } from "./handler.ts";
import { purchaseStore, templateSession } from "./template_purchase_fixture.ts";

const post = (h: (r: Request) => Promise<Response>, event: unknown) =>
  h(new Request("http://x", { method: "POST", headers: { "stripe-signature": "t" }, body: JSON.stringify(event) }));
const ev = (id: string, type: string, object: unknown) => ({ id, type, created: 1, data: { object } });
const setup = () => {
  const store = purchaseStore();
  const logs: string[] = [];
  const h = makeHandler({ store: store as unknown as Store, stripe: {}, verify: async (b) => JSON.parse(b), log: (s) => { logs.push(s); } });
  return { store, h, logs };
};

Deno.test("a paid template session marks the payment completed and records the purchase once", async () => {
  const { store, h } = setup();
  const e = ev("evt_1", "checkout.session.completed", templateSession({ id: "11111111-1111-4111-8111-111111111111" }));
  assertEquals((await post(h, e)).status, 200);
  assertEquals((await post(h, e)).status, 200); // a second delivery of the same event
  assertEquals((await post(h, ev("evt_2", "checkout.session.completed", templateSession({ id: "11111111-1111-4111-8111-111111111111" })))).status, 200);
  assertEquals(store.purchases, [{ userId: "u-1", templateId: "11111111-1111-4111-8111-111111111111" }]);
  assertEquals(store.payments.get("cs_t")?.status, "completed");
  assertEquals(store.payments.get("cs_t")?.metadata?.template_id, "11111111-1111-4111-8111-111111111111");
});

Deno.test("an unpaid session records nothing until async_payment_succeeded", async () => {
  const { store, h } = setup();
  await post(h, ev("evt_1", "checkout.session.completed", templateSession({ payment_status: "unpaid" })));
  assertEquals([store.purchases.length, store.payments.get("cs_t")?.status], [0, "pending"]);
  await post(h, ev("evt_2", "checkout.session.async_payment_succeeded", templateSession({})));
  assertEquals([store.purchases.length, store.payments.get("cs_t")?.status], [1, "completed"]);
});

Deno.test("a session whose buyer does not match is not recorded (alert, event completes)", async () => {
  const { store, h, logs } = setup();
  const r = await post(h, ev("evt_1", "checkout.session.completed", templateSession({ client_reference_id: "u-other" })));
  assertEquals(r.status, 200);
  assertEquals([store.purchases.length, store.payments.get("cs_t")?.status], [0, "pending"]);
  assertEquals(logs.some((l) => l.startsWith("ALERT template paid")), true);
});

Deno.test("a database error is retried by Stripe (500), then recorded once", async () => {
  const { store, h } = setup();
  store.failNext = 1;
  const e = ev("evt_1", "checkout.session.completed", templateSession({}));
  assertEquals((await post(h, e)).status, 500);
  assertEquals((await post(h, e)).status, 200);
  assertEquals(store.purchases.length, 1);
});
