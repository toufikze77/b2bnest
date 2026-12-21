// AI spend check (docs/leads-ai-spend). Run: deno test --allow-read ai-spend-check/
import { assert, assertEquals, assertMatch } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { CRON_HEADER, makeHandler, type Deps, type Due } from "./handler.ts";
import type { MailResult } from "../_shared/mail-provider.ts";
import { ADMIN_AI_URL, alertEmail, alertSubject, gbp, type Spend } from "./email.ts";

const SECRET = "s".repeat(40);
const spend = (over: Partial<Spend & { level: string }> = {}): Spend & { level: string } => ({
  month: "2026-12", gbp: 41.2, threshold_gbp: 50, percent: 82.4, warn_percent: 80, gbp_per_usd: 0.8, calls: 1234, level: "warning",
  by_feature: [
    { feature: "public_help", calls: 300, gbp: 0.2 }, { feature: "ai_assistant", calls: 900, gbp: 30.1 },
    { feature: "legal_document", calls: 30, gbp: 10.5 }, { feature: "business_insights", calls: 4, gbp: 0.4 },
  ],
  ...over,
});

function fake(due: Due | (() => Promise<Due>), over: Partial<Deps> = {}) {
  const calls = { sent: [] as string[][], finish: [] as unknown[][], logs: [] as unknown[][] };
  const deps: Deps = {
    cronSecret: SECRET,
    due: typeof due === "function" ? due : async () => due,
    finish: async (...a) => { calls.finish.push(a); },
    send: async (m) => { calls.sent.push([m.to, m.subject, m.text ?? "", m.idempotencyKey ?? ""]); return { status: "accepted", provider: "resend", stage: "sent", reply: "resend:abc" }; },
    log: (e, m) => calls.logs.push([e, m]),
    ...over,
  };
  return { handler: makeHandler(deps), calls };
}
const cron = (secret = SECRET, method = "POST") => new Request("https://x/functions/v1/ai-spend-check", { method, headers: { [CRON_HEADER]: secret } });
const due = (level: "warning" | "limit", s = spend({ level })): Due => ({ due: { month: "2026-12-01", level, to: "alerts@example.test" }, spend: s });

Deno.test("only the cron secret opens it: wrong, missing, short secret or a sign-in → 401, nothing checked", async () => {
  let checked = 0;
  const { handler } = fake(async () => { checked++; return { due: null, spend: spend({ level: "ok" }) }; });
  for (const req of [cron("wrong".repeat(10)), new Request("https://x/f", { method: "POST" }), new Request("https://x/f", { method: "POST", headers: { Authorization: `Bearer ${SECRET}` } })]) {
    assertEquals((await handler(req)).status, 401);
  }
  assertEquals((await handler(cron(SECRET, "GET"))).status, 405);
  const short = fake(async () => ({ due: null, spend: spend() }), { cronSecret: "short" });
  assertEquals((await short.handler(cron("short"))).status, 401, "a secret under 32 characters never opens it");
  assertEquals(checked, 0);
  assertEquals((await handler(cron())).status, 200);
});

Deno.test("nothing due: no email, nothing recorded", async () => {
  const { handler, calls } = fake({ due: null, spend: spend({ level: "ok" }) });
  assertEquals(await (await handler(cron())).json(), { checked: true, level: "ok", sent: false, reason: null });
  assertEquals(calls.sent.length + calls.finish.length, 0);
});

Deno.test("80%: one warning email to the alert address, then marked sent", async () => {
  const { handler, calls } = fake(due("warning"));
  assertEquals(await (await handler(cron())).json(), { checked: true, level: "warning", sent: true, reason: null });
  assertEquals(calls.sent.length, 1);
  assertEquals(calls.sent[0][0], "alerts@example.test");
  assertEquals(calls.sent[0][1], "B2BNEST AI spend alert: £41.20 of £50 this month");
  assertEquals(calls.finish, [["2026-12-01", "warning", true, null]]);
});

Deno.test("100%: the limit email", async () => {
  const { handler, calls } = fake(due("limit", spend({ gbp: 52.5, percent: 105, level: "limit" })));
  await handler(cron());
  assertEquals(calls.sent[0][1], "B2BNEST AI spend alert: £52.50 of £50 this month");
  assertMatch(calls.sent[0][2], /has reached £52\.50: 105% of your £50 monthly threshold\./);
  assertEquals(calls.finish, [["2026-12-01", "limit", true, null]]);
});

Deno.test("a failed send is recorded as failed (never sent), so the next run retries; no SMTP has its own code", async () => {
  const a = fake(due("warning"), { send: async () => ({ status: "failed", provider: "smtp", stage: "config", code: "not_configured", reply: "x" }) });
  assertEquals(await (await a.handler(cron())).json(), { checked: true, level: "warning", sent: false, reason: "smtp_not_configured" });
  assertEquals(a.calls.finish, [["2026-12-01", "warning", false, "smtp_not_configured"]]);
  const b = fake(due("limit"), { send: async () => ({ status: "failed", provider: "smtp", stage: "mail_from", code: "provider_temporary", reply: "454 4.7.0 temporary error for alerts@example.test" }) });
  assertEquals((await (await b.handler(cron())).json()).reason, "send_failed");
  assertEquals(b.calls.finish, [["2026-12-01", "limit", false, "send_failed"]], "the server's reply (which can hold the address) is never stored");
  assert(!JSON.stringify(b.calls.logs).includes("example.test"), "nor logged");
});

Deno.test("a finish write that fails once is retried once; a database error on the check is a 500 with nothing sent", async () => {
  let n = 0;
  const a = fake(due("warning"), { finish: async () => { if (n++ === 0) throw new Error("blip"); } });
  assertEquals((await (await a.handler(cron())).json()).sent, true);
  assertEquals(n, 2);
  const b = fake(async () => { throw new Error("db"); });
  assertEquals((await b.handler(cron())).status, 500);
  assertEquals(b.calls.sent.length, 0);
});

Deno.test("logs: level and codes only, never the address", async () => {
  const { handler, calls } = fake(due("warning"));
  await handler(cron());
  assert(!JSON.stringify(calls.logs).includes("alerts@"));
});

Deno.test("email: spend, threshold, top 3 features, the admin link, the switch for the public AI help, estimate rate", () => {
  const { subject, text } = alertEmail(spend(), "warning");
  assertEquals(subject, alertSubject(spend()));
  assertMatch(text, /AI spend for December 2026 has reached £41\.20: 82% of your £50 monthly threshold \(warning level 80%\)\./);
  assertMatch(text, /- AI assistant: £30\.10 \(900 calls\)\n- AI contracts and legal notices: £10\.50 \(30 calls\)\n- Business insights: £0\.40 \(4 calls\)/);
  assert(!text.includes("Homepage AI help"), "only the top 3");
  assert(text.includes(ADMIN_AI_URL) && ADMIN_AI_URL === "https://www.b2bnest.online/admin/ai");
  assertMatch(text, /set PUBLIC_HELP_AI_ENABLED to false/);
  assertMatch(text, /This is an estimate\..*£0\.80 per \$1/);
  assertMatch(text, /AI calls this month: 1,234\./);
  assertMatch(alertEmail(spend({ public_help_paused: true }), "limit").text, /paused automatically for the rest of this month/);
  assert(!/encrypt/i.test(text));
});

Deno.test("gbp formatting", () => {
  assertEquals([gbp(50, false), gbp(50.5, false), gbp(1234.5), gbp("0.2")], ["£50", "£50.50", "£1,234.50", "£0.20"]);
});

Deno.test("Resend answers: 429, an uncertain send and a refused key are never marked sent; each has its own code", async () => {
  const cases: [MailResult, string][] = [
    [{ status: "failed", provider: "resend", stage: "response", code: "rate_limited", reply: "resend:429 rate_limit_exceeded" }, "rate_limited"],
    [{ status: "uncertain", provider: "resend", stage: "timeout", code: "timeout", reply: "resend: no answer in time" }, "send_uncertain"],
    [{ status: "failed", provider: "resend", stage: "response", code: "auth", reply: "resend:401 invalid_api_key" }, "resend_auth_rejected"],
    [{ status: "failed", provider: "resend", stage: "config", code: "not_configured", reply: "x" }, "resend_not_configured"],
  ];
  for (const [r, code] of cases) {
    const f = fake(due("limit"), { send: async () => r });
    assertEquals((await (await f.handler(cron())).json()).sent, false);
    assertEquals(f.calls.finish, [["2026-12-01", "limit", false, code]]);
  }
  const t = fake(due("warning"), { send: async () => { throw new Error("boom"); } });
  assertEquals(t.calls.finish.length, 0);
  await t.handler(cron());
  assertEquals(t.calls.finish, [["2026-12-01", "warning", false, "send_failed"]]);
});

Deno.test("the alert carries a stable idempotency key for its month and level", async () => {
  const { handler, calls } = fake(due("limit"));
  await handler(cron());
  assertEquals(calls.sent[0][3], "ai-spend-2026-12-01-limit");
});
