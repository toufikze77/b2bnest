import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { makeHandler as makeRaw } from "./request.ts";
import { finish, TEST_ENV, TestDeps, VERIFIED_USER } from "./test_deps.ts";

const ENV: Record<string, string> = TEST_ENV;
const makeHandler = (d: TestDeps) => makeRaw(finish(d));
const req = (body: unknown, auth = "Bearer good") =>
  new Request("http://x", { method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const ok = { to: "me@example.com", subject: "Hi", body: "Hello" };
const deps = (over: Partial<TestDeps> = {}): TestDeps & { sent: number } => {
  const d = {
    sent: 0,
    env: (n: string) => ENV[n],
    getUser: async (t: string) => (t === "good" ? VERIFIED_USER : null),
    // A Business subscriber: workflows included (Phase 19 rule tested in phase19_test.ts).
    accessState: () => Promise.resolve({ state: "subscribed", plan_key: "professional", via: "self" }),
    send: async () => { d.sent++; },
    timeoutMs: 50,
    ...over,
  };
  return d;
};

Deno.test("accepted by provider → success, labelled as accepted not delivered", async () => {
  const d = deps(); const r = await makeHandler(d)(req(ok)); const b = await r.json();
  assertEquals(r.status, 200); assertEquals(b.success, true); assertEquals(b.status, "accepted"); assertEquals(d.sent, 1);
});

Deno.test("Resend refuses the key or domain (401/403) → failure with a safe reason, nothing sent, sent once", async () => {
  for (const status of [401, 403]) {
    let calls = 0;
    const d = deps({ send: async () => { calls++; return { status, body: { name: "invalid_api_key", message: "bad key for me@example.com" } }; } });
    const r = await makeHandler(d)(req(ok)); const b = await r.json();
    assertEquals([r.status, b.success, b.code, b.sent, calls], [502, false, "provider_auth_rejected", "not_sent", 1]);
    assertEquals(JSON.stringify(b).includes("me@example.com"), false);
  }
});

Deno.test("Resend refuses the message (422) → provider_rejected; busy (429) → provider_temporary", async () => {
  let r = await makeHandler(deps({ send: async () => ({ status: 422, body: { name: "validation_error" } }) }))(req(ok));
  assertEquals([r.status, (await r.json()).code], [502, "provider_rejected"]);
  r = await makeHandler(deps({ send: async () => ({ status: 429, body: { name: "rate_limit_exceeded" } }) }))(req(ok));
  assertEquals([r.status, (await r.json()).code], [502, "provider_temporary"]);
});

Deno.test("no RESEND_API_KEY → 503 'email sending isn't set up', nothing sent, nothing else tried", async () => {
  const d = deps({ env: (n) => (n === "WORKFLOW_EMAIL_ENABLED" ? "true" : undefined) }); const r = await makeHandler(d)(req(ok)); const b = await r.json();
  assertEquals([r.status, b.code, b.sent, d.sent], [503, "email_not_set_up", "not_sent", 0]);
  assertEquals(b.error, EMAIL_NOT_SET_UP);
});

Deno.test("provider timeout → 504, no retry", async () => {
  let calls = 0;
  const d = deps({ send: () => { calls++; return new Promise((res) => setTimeout(res, 200)); } });
  const r = await makeHandler(d)(req(ok)); const b = await r.json();
  assertEquals(r.status, 504); assertEquals(b.code, "timeout"); assertEquals(calls, 1);
  await new Promise((res) => setTimeout(res, 220));
});

Deno.test("signed-out or bad token → 401, nothing sent", async () => {
  const d = deps();
  assertEquals((await makeHandler(d)(req(ok, "Bearer bad"))).status, 401);
  assertEquals((await makeHandler(d)(req(ok, ""))).status, 401);
  assertEquals(d.sent, 0);
});

Deno.test("the retired mailbox and Gmail settings are never used: without RESEND_API_KEY it is 503 (docs/cleanup-1)", async () => {
  const env: Record<string, string> = { WORKFLOW_EMAIL_ENABLED: "true", GMAIL_USER: "x@example.com", GMAIL_APP_PASSWORD: "p", ["SMTP_" + "USER"]: "n@b2bnest.online", ["SMTP_" + "PASSWORD"]: "p", MAIL_PROVIDER: "smtp" };
  const d = deps({ env: (n) => env[n] });
  const r = await makeHandler(d)(req(ok));
  assertEquals([r.status, (await r.json()).code, d.sent], [503, "email_not_set_up", 0]);
});

import { sanitizeError, UNKNOWN_STATUS } from "./handler.ts";
import { EMAIL_NOT_SET_UP } from "../_shared/mail-provider.ts";

Deno.test("timeout → 'Delivery status unknown', never 'Nothing was sent'", async () => {
  const d = deps({ send: () => new Promise((res) => setTimeout(res, 200)) });
  const b = await (await makeHandler(d)(req(ok))).json();
  assertEquals(b.error, UNKNOWN_STATUS); assertEquals(b.sent, "unknown");
  await new Promise((res) => setTimeout(res, 220));
});

Deno.test("a lost connection after the request left → status unknown, not 'Nothing was sent'", async () => {
  const r = await makeHandler(deps({ send: async () => { throw new TypeError("Cannot read properties of undefined (reading 'catch')"); } }))(req(ok));
  const b = await r.json();
  assertEquals(r.status, 502); assertEquals(b.sent, "unknown"); assertEquals(b.error.includes("Nothing was sent"), false);
  assertEquals(b.error.includes(UNKNOWN_STATUS), true);
});

Deno.test("connection check: admins only, says whether Resend is set up, never sends mail", async () => {
  const noAdmin = deps({ isSuperAdmin: async () => false });
  assertEquals((await makeHandler(noAdmin)(req({ probe: true }))).status, 403);
  const admin = deps({ isSuperAdmin: async () => true });
  const b = await (await makeHandler(admin)(req({ probe: true }))).json();
  assertEquals([b.provider, b.probe.stage, b.probe.host, b.sent], ["resend", "configured", "api.resend.com", false]);
  const off = deps({ isSuperAdmin: async () => true, env: (n) => (n === "WORKFLOW_EMAIL_ENABLED" ? "true" : undefined) });
  const r = await makeHandler(off)(req({ probe: true }));
  assertEquals([r.status, (await r.json()).code], [503, "email_not_set_up"]);
  assertEquals(noAdmin.sent + admin.sent + off.sent, 0);
});

import { redactEmails } from "./handler.ts";
Deno.test("email addresses are redacted from provider replies and logged errors", () => {
  assertEquals(redactEmails("550 5.1.1 <bob.smith+x@example.co.uk> unknown"), "550 5.1.1 <[email]> unknown");
  assertEquals(sanitizeError(new Error("resend 422 jane@corp.com rejected")).includes("jane@corp.com"), false);
});
