// Phase 18: replies to workflow emails go to the sender's own verified account email (Reply-To), never an address
// from the request. docs/cleanup-1: sent through Resend (fake fetch here), and the other senders never pass a Reply-To.
import { assert, assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { Deps, makeHandler as makeRaw, NOT_VERIFIED_MESSAGE } from "./request.ts";
import { type FakeMail as Mail, finish, TEST_ENV, TestDeps } from "./test_deps.ts";
const makeHandler = (d: TestDeps) => makeRaw(finish(d));
import { isSafeReplyAddress, NO_REPLY_ADDRESS, replyToAddress } from "../_shared/reply-to.ts";

const ENV: Record<string, string> = TEST_ENV;
const VERIFIED = { id: "u1", email: "owner@acme.example", email_confirmed_at: "2026-10-01T10:00:00Z" };
const req = (body: unknown) =>
  new Request("http://x", { method: "POST", headers: { Authorization: "Bearer good", "Content-Type": "application/json" }, body: JSON.stringify(body) });
function deps(user: Awaited<ReturnType<Deps["getUser"]>> = VERIFIED) {
  const mails: Mail[] = [];
  const d: TestDeps = { env: (n) => ENV[n], getUser: (t) => Promise.resolve(t === "good" ? user : null),
    accessState: () => Promise.resolve({ state: "subscribed", plan_key: "professional", via: "self" }), send: (_c, m) => { mails.push(m); return Promise.resolve(); }, timeoutMs: 50 };
  return { d, mails };
}
const email = { to: "customer@client.example", subject: "Hello", body: "Hi there" };

Deno.test("Reply-To is the signed-in sender's own verified email; From is unchanged", async () => {
  const { d, mails } = deps();
  const r = await makeHandler(d)(req(email));
  assertEquals(r.status, 200);
  const json = await r.json();
  assertEquals(json.replyTo, "owner@acme.example");
  assertEquals(mails[0].replyTo, "owner@acme.example");
  assertEquals(mails[0].from, '"B2BNEST" <notifications@b2bnest.online>');
  assertEquals(mails[0].to, ["customer@client.example"]);
});

Deno.test("no verified email: refused (docs/security-2), nothing sent, and the answer says why", async () => {
  for (const user of [
    { id: "u1", email: "owner@acme.example", email_confirmed_at: null },
    { id: "u1", email: null, email_confirmed_at: "2026-10-01T10:00:00Z" },
    { id: "u1" },
  ]) {
    const { d, mails } = deps(user);
    const r = await makeHandler(d)(req(email));
    assertEquals(r.status, 403);
    const json = await r.json();
    assertEquals([json.code, json.error, json.replyNote], ["email_not_verified", NOT_VERIFIED_MESSAGE, NO_REPLY_ADDRESS]);
    assertEquals(mails.length, 0);
  }
});

Deno.test("a reply address in the request body is ignored (cannot aim replies at someone else)", async () => {
  for (const extra of [
    { replyTo: "attacker@evil.example" }, { reply_to: "attacker@evil.example" }, { "Reply-To": "attacker@evil.example" },
    { from: "ceo@victim.example" }, { user: { email: "attacker@evil.example", email_confirmed_at: "2026-01-01" } },
  ]) {
    const { d, mails } = deps();
    const r = await makeHandler(d)(req({ ...email, ...extra }));
    assertEquals(r.status, 200);
    assertEquals((await r.json()).replyTo, "owner@acme.example");
    const raw = JSON.stringify(mails[0]);
    assertEquals(raw.includes("evil.example") || raw.includes("victim.example"), false, JSON.stringify(extra));
  }
  // And with an unverified account, the body still can't supply one: nothing is sent at all.
  const { d, mails } = deps({ id: "u1", email: "owner@acme.example", email_confirmed_at: null });
  const r = await makeHandler(d)(req({ ...email, replyTo: "attacker@evil.example" }));
  assertEquals([r.status, mails.length], [403, 0]);
});

const INJECTIONS = [
  "owner@acme.example\r\nBcc: victim@evil.example", "owner@acme.example\nBcc: victim@evil.example", "owner@acme.example\r",
  "owner@acme.example, other@evil.example", "Owner <owner@acme.example>", "\"o\"@acme.example", "owner @acme.example",
  " owner@acme.example\t", "owner@acme.example;x@evil.example", "ownér@acme.example", "owner@acme", "@acme.example", "owner@",
  "owner@acme..example", ".owner@acme.example", "own..er@acme.example", "owner@-acme.example", `${"a".repeat(65)}@acme.example`,
  `owner@${"a".repeat(250)}.example`, "owner@acme.example\u0000", "owner@acme.example Bcc: x@evil.example", "",
];

Deno.test("header injection: an unsafe account email is never used, and the sender stays safe", async () => {
  for (const bad of INJECTIONS) {
    assertEquals(isSafeReplyAddress(bad), false, JSON.stringify(bad));
    const { d, mails } = deps({ id: "u1", email: bad, email_confirmed_at: "2026-10-01T10:00:00Z" });
    const r = await makeHandler(d)(req(email));
    assertEquals(replyToAddress({ email: bad, email_confirmed_at: "x" }), null, JSON.stringify(bad));
    // docs/security-2: an account email that isn't one safe, verified address can't send workflow emails at all.
    assertEquals(r.status, 403);
    const json = await r.json();
    assertEquals([json.code, json.replyNote], ["email_not_verified", NO_REPLY_ADDRESS], JSON.stringify(bad));
    assertEquals(mails.length, 0);
  }
});

Deno.test("safe account emails are accepted as the Reply-To", () => {
  for (const ok of ["owner@acme.example", "first.last+tag@sub.acme.co.uk", "o'brien@acme.example"]) assert(isSafeReplyAddress(ok), ok);
});

Deno.test("the other senders never pass a Reply-To (docs/cleanup-1: no real person to reply to)", async () => {
  for (const f of ["onboarding-email-sender/index.ts", "onboarding-email-sender/handler.ts", "support-email-sender/index.ts",
    "support-email-sender/handler.ts", "trial-email-sender/index.ts", "trial-email-sender/handler.ts", "ai-spend-check/index.ts", "ai-spend-check/handler.ts"]) {
    const src = await Deno.readTextFile(new URL(`../${f}`, import.meta.url));
    assertEquals(/replyTo\s*:/.test(src), false, f);
  }
  // The shared provider sends reply_to only when the message passes one.
  const shared = await Deno.readTextFile(new URL("../_shared/mail-provider.ts", import.meta.url));
  assert(shared.includes("...(m.replyTo ? { reply_to: m.replyTo } : {})"));
});
