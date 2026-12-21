// docs/cleanup-1: the invitation sender on Resend. Every dependency is a fake: no network, no database.
import { assertEquals, assert } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { makeHandler, buildEmail, DEFAULT_INVITE_DAILY_CAP, inviteRules, type Claimed, type Deps } from "./handler.ts";
import { memoryQuotaStore, QuotaTableMissing, type QuotaStore } from "../_shared/email-quota.ts";
import { resendProvider, type MailMessage, type MailResult } from "../_shared/mail-provider.ts";

const row = (o: Partial<Claimed> = {}): Claimed => ({ id: "1", kind: "staff_invitation", recipient_email: "w@new.test", company: "Acme",
  role: "member", organization_id: "org-1", token: "tok", attempts: 1, ...o });
const req = () => new Request("http://x", { method: "POST", headers: { Authorization: "Bearer svc" } });
const accepted = (id = "em_1"): MailResult => ({ status: "accepted", provider: "resend", providerId: id, stage: "sent", reply: `resend:${id}` });
const ON = { ONBOARDING_EMAIL_ENABLED: "true" };

function deps(rows: Claimed[], send: (m: MailMessage) => Promise<MailResult> = async () => accepted(), env: Record<string, string> = ON, o: Partial<Deps> = {}) {
  const finished: [string, string, string][] = []; const sent: MailMessage[] = []; const calls = { claim: 0 };
  const d: Deps = {
    env: (n) => env[n], isServiceCall: (h) => h === "Bearer svc",
    claim: async () => { calls.claim++; return rows; }, finish: async (i, out, reply) => { finished.push([i, out, reply]); },
    send: async (m) => { sent.push(m); return await send(m); },
    quota: memoryQuotaStore(), quotaFallback: memoryQuotaStore(), log: () => {}, ...o,
  };
  return { d, finished, sent, calls };
}
const run = async (d: Deps) => await (await makeHandler(d)(req())).json();

Deno.test("disabled unless ONBOARDING_EMAIL_ENABLED is exactly 'true': nothing claimed or sent", async () => {
  for (const v of [undefined, "", "TRUE", "True", "1", "yes", " true", "true "]) {
    const { d, calls, sent } = deps([row()], undefined, v === undefined ? {} : { ONBOARDING_EMAIL_ENABLED: v });
    assertEquals(await run(d), { status: "disabled", sent: 0 });
    assertEquals([calls.claim, sent.length], [0, 0]);
  }
});

Deno.test("non-service callers get 401 and nothing is claimed or sent, even when switched on", async () => {
  for (const h of [null, "Bearer anon-key", "Bearer ", "svc"]) {
    const { d, calls, sent } = deps([row()]);
    const r = new Request("http://x", { method: "POST", headers: h === null ? {} : { Authorization: h } });
    assertEquals((await makeHandler(d)(r)).status, 401);
    assertEquals([calls.claim, sent.length], [0, 0]);
  }
});

Deno.test("accepted: From is B2BNEST on behalf of the company, no Reply-To, one Idempotency-Key per outbox row, footer", async () => {
  const { d, finished, sent } = deps([row({ id: "row-7" })]);
  const r = await run(d);
  assertEquals([r.accepted, finished], [1, [["row-7", "accepted_by_provider", "resend:em_1"]]]);
  assertEquals(sent[0].from, { name: "B2BNEST on behalf of Acme", address: "notifications@b2bnest.online" });
  assertEquals([sent[0].to, sent[0].replyTo, sent[0].idempotencyKey], ["w@new.test", undefined, "onboarding-row-7"]);
  assert(sent[0].text!.includes("Sent by Acme using B2BNEST.") && sent[0].text!.includes("report abuse, email info@b2bnest.online"));
});

Deno.test("the real Resend request: sender line and Idempotency-Key header (fake fetch, no network)", async () => {
  const calls: { headers: Record<string, string>; body: Record<string, unknown> }[] = [];
  const fetch = (async (_u: string, init: RequestInit) => {
    calls.push({ headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify({ id: "abc" }), { status: 200 });
  }) as unknown as typeof globalThis.fetch;
  const p = resendProvider({ apiKey: "re_test_not_real", fetch });
  const { d, finished } = deps([row({ id: "r1", company: "Acme \"Ltd\"\r\nBcc: x@evil.test" })], (m) => p.send(m));
  await run(d);
  assertEquals(calls[0].body.from, '"B2BNEST on behalf of Acme Ltd Bcc: x@evil.test" <notifications@b2bnest.online>');
  assertEquals(calls[0].headers["Idempotency-Key"], "onboarding-r1");
  assertEquals(finished[0][1], "accepted_by_provider");
});

Deno.test("refused by Resend -> failed (retried by the database); timeout, 409 or a throw -> uncertain (never resent)", async () => {
  const cases: [MailResult | Error, string][] = [
    [{ status: "failed", provider: "resend", stage: "response", code: "invalid", reply: "resend:422 validation_error" }, "failed"],
    [{ status: "failed", provider: "resend", stage: "response", code: "rate_limited", reply: "resend:429 rate_limit_exceeded" }, "failed"],
    [{ status: "uncertain", provider: "resend", stage: "timeout", code: "timeout", reply: "resend: no answer in time" }, "uncertain"],
    [{ status: "uncertain", provider: "resend", stage: "response", code: "idempotency_conflict", reply: "resend:409 x" }, "uncertain"],
    [new Error("boom w@new.test"), "uncertain"],
  ];
  for (const [res, outcome] of cases) {
    let sends = 0;
    const { d, finished } = deps([row()], async () => { sends++; if (res instanceof Error) throw res; return res; });
    await run(d);
    assertEquals([finished[0][1], sends], [outcome, 1]);
    assert(!finished[0][2].includes("@"), "no address in the stored reply");
  }
});

Deno.test("links come from https://www.b2bnest.online only; APP_ORIGIN is ignored; exactly one link", async () => {
  const urls = (t: string) => t.match(/https?:\/\/\S+/g) ?? [];
  const staff = buildEmail(row({ token: "a b" }))!;
  assertEquals(urls(staff.text), ["https://www.b2bnest.online/join?token=a%20b"]);
  assert(staff.text.includes("choose your own password") && staff.text.includes("no password reset"));
  const cust = buildEmail(row({ kind: "customer_invitation", token: null, organization_id: "org 1" }))!;
  assertEquals(urls(cust.text), ["https://www.b2bnest.online/support/portal?org=org%201"]);
  assert(!cust.text.includes("token"));
  assertEquals(buildEmail(row({ token: null })), null);
  const { d, sent } = deps([row()], undefined, { ...ON, APP_ORIGIN: "https://evil.test" });
  await run(d);
  assert(!sent[0].text!.includes("evil.test"));
});

Deno.test("company and role stay on one line (no header injection)", () => {
  const m = buildEmail(row({ company: "Acme\r\nBcc: x@evil.test", role: "admin\nX" }))!;
  assert(!/[\r\n]/.test(m.subject));
  assert(m.text.includes("join as admin X."));
});

Deno.test("a staff invitation without a token is cancelled, not sent", async () => {
  const { d, finished, sent } = deps([row({ token: null })]);
  await run(d);
  assertEquals([finished[0][1], sent.length], ["cancelled", 0]);
});

Deno.test("daily cap: 20 invitation emails per company per 24 hours by default; the 21st is 'failed' (daily_cap), not sent", async () => {
  assertEquals(DEFAULT_INVITE_DAILY_CAP, 20);
  const rows = Array.from({ length: 22 }, (_, i) => row({ id: `r${i}` }));
  const { d, finished, sent } = deps(rows);
  const r = await run(d);
  assertEquals([sent.length, r.accepted, r.capped], [20, 20, 2]);
  assertEquals(finished.slice(20).map((f) => [f[1], f[2].split(":")[0]]), [["failed", "daily_cap"], ["failed", "daily_cap"]]);
});

Deno.test("daily cap is per company and follows the INVITE_EMAIL_DAILY_CAP secret", async () => {
  const rows = [row({ id: "a1" }), row({ id: "a2" }), row({ id: "a3" }), row({ id: "b1", organization_id: "org-2" })];
  const { d, sent, finished } = deps(rows, undefined, { ...ON, INVITE_EMAIL_DAILY_CAP: "2" });
  await run(d);
  assertEquals(sent.length, 3);
  assertEquals(finished.map((f) => [f[0], f[1]]), [["a1", "accepted_by_provider"], ["a2", "accepted_by_provider"], ["a3", "failed"], ["b1", "accepted_by_provider"]]);
  assertEquals(inviteRules((n) => ({ INVITE_EMAIL_DAILY_CAP: "abc" } as Record<string, string>)[n], "o")[0].limit, 20, "a bad value keeps the default");
});

Deno.test("the cap counts rows in email_send_log (kind invite_email, no person) and falls back to memory while the table is missing", async () => {
  const db = memoryQuotaStore();
  const { d } = deps([row()], undefined, ON, { quota: db });
  await run(d);
  assertEquals(db.rows.map((r) => [r.kind, r.user_id, r.organization_id, r.recipient_count]), [["invite_email", null, "org-1", 1]]);

  const missing: QuotaStore = { sum: async () => { throw new QuotaTableMissing(); }, record: async () => { throw new QuotaTableMissing(); } };
  const mem = memoryQuotaStore();
  const rows = Array.from({ length: 21 }, (_, i) => row({ id: `m${i}` }));
  const m = deps(rows, undefined, ON, { quota: missing, quotaFallback: mem });
  const r = await run(m.d);
  assertEquals([m.sent.length, r.capped, mem.rows.length], [20, 1, 20]);
});

Deno.test("a count that cannot be read refuses (failed, retried later): never sent without a checked limit", async () => {
  const broken: QuotaStore = { sum: async () => { throw new Error("db down"); }, record: async () => {} };
  const { d, sent, finished } = deps([row()], undefined, ON, { quota: broken });
  await run(d);
  assertEquals([sent.length, finished[0][1], finished[0][2].split(":")[0]], [0, "failed", "limit_unavailable"]);
});
