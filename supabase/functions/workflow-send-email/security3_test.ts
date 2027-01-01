// docs/security-3 (C5): recipients limited to the caller's company, length caps, plain text only, company in the footer.
import { assert, assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import {
  makeHandler as makeRaw, RECIPIENT_CHECK_FAILED_MESSAGE, RECIPIENT_NOT_ALLOWED_MESSAGE,
} from "./request.ts";
import { MAX_BODY_LENGTH, MAX_SUBJECT_LENGTH } from "../_shared/placeholders.ts";
import { type FakeMail as Mail, finish, TEST_ENV, TestDeps, VERIFIED_USER } from "./test_deps.ts";
import type { Deps } from "./request.ts";

const req = (body: unknown) =>
  new Request("http://x", { method: "POST", headers: { Authorization: "Bearer good", "Content-Type": "application/json" }, body: JSON.stringify(body) });
// The company "Acme Ltd" (org-1): its people and CRM contacts.
const COMPANY = new Set(["owner@acme.example", "colleague@acme.example", "client@customer.example"]);
function deps(over: Partial<TestDeps & Pick<Deps, "allowedRecipients">> = {}, env: Record<string, string> = TEST_ENV) {
  const mails: Mail[] = []; const asked: string[][] = [];
  const d = {
    env: (n: string) => env[n], getUser: async (t: string) => (t === "good" ? VERIFIED_USER : null),
    accessState: () => Promise.resolve({ state: "trial", plan_key: null, via: "self" }),
    send: async (_c: unknown, m: Mail) => { mails.push(m); }, timeoutMs: 50,
    companyOf: async () => "org-1", companyName: async () => "Acme Ltd", senderName: async () => "Sam Owner",
    allowedRecipients: async (_u: string, _o: string | null, emails: string[]) => { asked.push(emails); return new Set(emails.filter((e) => COMPANY.has(e))); },
    ...over,
  } as TestDeps & Pick<Deps, "allowedRecipients">;
  return { h: makeRaw(finish(d)), mails, asked };
}
const ok = { to: "colleague@acme.example", subject: "Rota", body: "See you Monday." };

Deno.test("C5: a company person or CRM contact gets the email (addresses compared in lower case)", async () => {
  const s = deps();
  const r = await s.h(req({ ...ok, to: "Colleague@Acme.example, client@customer.example" }));
  assertEquals(r.status, 200);
  assertEquals(s.asked, [["colleague@acme.example", "client@customer.example"]]);
  assertEquals(s.mails.length, 1);
});

Deno.test("C5: any address outside the company and its CRM: refused, nothing sent, no count used", async () => {
  const s = deps();
  const r = await s.h(req({ ...ok, to: "colleague@acme.example, stranger@elsewhere.example" }));
  const b = await r.json();
  assertEquals([r.status, b.code, b.sent, b.error, b.blocked], [403, "recipient_not_allowed", "not_sent", RECIPIENT_NOT_ALLOWED_MESSAGE, 1]);
  assertEquals(s.mails.length, 0);
  assert(!JSON.stringify(b).includes("stranger@"), "the answer does not echo addresses");
});

Deno.test("C5: the recipient check failing refuses (fail closed)", async () => {
  const s = deps({ allowedRecipients: async () => { throw new Error("db down"); } });
  const r = await s.h(req(ok));
  assertEquals([r.status, (await r.json()).error], [503, RECIPIENT_CHECK_FAILED_MESSAGE]);
  assertEquals(s.mails.length, 0);
});

Deno.test("C5: the owner can lift the recipient rule with WORKFLOW_EMAIL_ANY_RECIPIENT=true", async () => {
  const s = deps({}, { ...TEST_ENV, WORKFLOW_EMAIL_ANY_RECIPIENT: "true" });
  assertEquals((await s.h(req({ ...ok, to: "stranger@elsewhere.example" }))).status, 200);
  assertEquals(s.asked.length, 0);
});

Deno.test("C5: subject and message length caps (already in the shared renderer; pinned here)", async () => {
  const s = deps();
  let r = await s.h(req({ ...ok, subject: "x".repeat(MAX_SUBJECT_LENGTH + 1) }));
  assertEquals(r.status, 400);
  r = await s.h(req({ ...ok, body: "x".repeat(MAX_BODY_LENGTH + 1) }));
  assertEquals(r.status, 400);
  assertEquals(s.mails.length, 0);
  assertEquals((await s.h(req({ ...ok, body: "x".repeat(MAX_BODY_LENGTH) }))).status, 200);
});

Deno.test("C5: plain text only: a request asking for HTML is sent as text, markup not rendered", async () => {
  const s = deps();
  const r = await s.h(req({ ...ok, body: "<a href=\"https://phish.example\">Reset</a>", html: true }));
  assertEquals(r.status, 200);
  assertEquals(s.mails[0].html, undefined);
  assert(s.mails[0].content?.startsWith("<a href="), "sent as literal text");
});

Deno.test("C5: footer names the person and the company, and the abuse line; Reply-To is the verified address", async () => {
  const s = deps();
  await s.h(req(ok));
  const m = s.mails[0];
  assert(m.content?.includes("Sent by Sam Owner of Acme Ltd using B2BNEST."), m.content);
  assert(m.content?.includes("report abuse"), "abuse line");
  assertEquals(m.replyTo, VERIFIED_USER.email);
});

Deno.test("C5: an unverified email address still cannot send (unchanged)", async () => {
  const s = deps({ getUser: async () => ({ id: "u1", email: "owner@acme.example", email_confirmed_at: null }) });
  assertEquals((await s.h(req(ok))).status, 403);
  assertEquals(s.mails.length, 0);
});
