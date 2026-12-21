import { assert, assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { defaultMessage, defaultSubject, type Deps, type DocRow, LIMITS, type LogRow, makeHandler, UNCERTAIN, userDailyLimit } from "./handler.ts";

// Every dependency is a fake: no database, no network. Email goes through the real Resend provider over a fake fetch
// (docs/cleanup-1), which records exactly what would have gone to api.resend.com.
const KEY = "re_test_not_a_real_key";
const ENV: Record<string, string> = { RESEND_API_KEY: KEY, DOCUMENT_EMAIL_ENABLED: "true", DOCUMENT_EMAIL_ALLOWED_USERS: "u1" };
const VERIFIED = "2026-10-01T09:00:00Z";
const ATTEMPT = "11111111-2222-4333-8444-555555555555";
const ID = "0f0e0d0c-0b0a-4908-8706-050403020100";
const PDF = btoa("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
const doc = (o: Partial<DocRow> = {}): DocRow => ({
  id: ID, user_id: "u1", kind: "invoice", number: "INV-1001", status: "draft", archived_at: null,
  client_email: "accounts@client.example", client_name: "Priya Shah", company_name: "Acme Trading Ltd",
  total_amount: 1250, currency: "GBP", date: "2026-11-01", ...o,
});
const req = (body: unknown, auth = "Bearer good", method = "POST") =>
  new Request("http://x", { method, headers: { Authorization: auth, "Content-Type": "application/json" }, ...(method === "POST" ? { body: JSON.stringify(body) } : {}) });
const ok = (o: Record<string, unknown> = {}) => ({ kind: "invoice", id: ID, pdf_base64: PDF, ...o });

type Sent = { to: string; from: string; key: string; body: Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
type Answer = { status: number; body?: unknown };
/** The fake Resend: `answer` may return an error answer, throw (lost connection) or never settle (timeout). */
type Over = Partial<Omit<Deps, "env">> & { row?: DocRow | null; vars?: Record<string, string>; answer?: (s: Sent) => Promise<void | Answer> };
type Fake = Deps & { sent: Sent[]; logs: LogRow[]; loads: number };
const deps = (over: Over = {}): Fake => {
  const fetch = (async (_u: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    const s: Sent = { to: body.to[0], from: body.from, key: (init.headers as Record<string, string>)["Idempotency-Key"], body };
    d.sent.push(s);
    const a = await new Promise<void | Answer>((res, rej) => {
      init.signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")));
      Promise.resolve(over.answer?.(s)).then(res, rej);
    });
    const out = a ?? { status: 200, body: { id: "em_123" } };
    return new Response(JSON.stringify(out.body ?? {}), { status: out.status });
  }) as unknown as typeof globalThis.fetch;
  const d: Fake = {
    sent: [], logs: [], loads: 0,
    env: (n) => (over.vars ?? ENV)[n],
    getUser: async (t) => (t === "good" ? { id: "u1", email: "owner@acme.example", email_confirmed_at: VERIFIED } : null),
    loadDocument: async () => { d.loads++; return over.row === undefined ? doc() : over.row; },
    recentCounts: async () => ({ user: 0, document: 0 }),
    log: async (r) => { d.logs.push(r); },
    fetch,
    timeoutMs: 50,
    newAttemptId: () => ATTEMPT,
    ...over,
  };
  return d;
};
const call = async (d: Deps, r: Request) => { const res = await makeHandler(d)(r); return { status: res.status, body: await res.json() }; };

Deno.test("no auth or bad token → 401, nothing loaded, sent or logged", async () => {
  const d = deps();
  assertEquals((await call(d, req(ok(), ""))).status, 401);
  assertEquals((await call(d, req(ok(), "Bearer bad"))).status, 401);
  assertEquals([d.loads, d.sent.length, d.logs.length], [0, 0, 0]);
});

Deno.test("GET says whether this user may send, without contacting Resend", async () => {
  const on = deps(); assertEquals((await call(on, req(null, "Bearer good", "GET"))).body, { configured: true, sender: "notifications@b2bnest.online" });
  const off = deps({ vars: { ...ENV, DOCUMENT_EMAIL_ENABLED: "" } }); assertEquals((await call(off, req(null, "Bearer good", "GET"))).body, { configured: false, reason: "not_configured" });
  const none = deps({ vars: {} }); assertEquals((await call(none, req(null, "Bearer good", "GET"))).body, { configured: false, reason: "not_configured" });
  const gmail = deps({ vars: { GMAIL_USER: "x@gmail.com", GMAIL_APP_PASSWORD: "p", ["SMTP_" + "USER"]: "n@b2bnest.online", ["SMTP_" + "PASSWORD"]: "p", MAIL_PROVIDER: "smtp", DOCUMENT_EMAIL_ENABLED: "true", DOCUMENT_EMAIL_ALLOWED_USERS: "*" } });
  assertEquals((await call(gmail, req(null, "Bearer good", "GET"))).body, { configured: false, reason: "not_configured" });
  assertEquals((await call(on, req(null, "", "GET"))).status, 401);
  assertEquals([on.sent.length, on.loads], [0, 0]);
});

Deno.test("missing config (no RESEND_API_KEY, retired Gmail settings only, or switch off) → 503 not_configured, nothing loaded or sent", async () => {
  const envs: Record<string, string>[] = [{}, { GMAIL_USER: "x@gmail.com", GMAIL_APP_PASSWORD: "p", DOCUMENT_EMAIL_ENABLED: "true" }, { ...ENV, DOCUMENT_EMAIL_ENABLED: "false" }];
  for (const vars of envs) {
    const d = deps({ vars }); const r = await call(d, req(ok()));
    assertEquals([r.status, r.body.code, r.body.sent], [503, "not_configured", "not_sent"]);
    assert(/not configured/.test(r.body.error));
    assertEquals([d.loads, d.sent.length, d.logs.length], [0, 0, 0]);
  }
});

Deno.test("only kind, id, subject, message, pdf_base64 (and an ignored `to`) are accepted", async () => {
  for (const b of [ok({ kind: "receipt" }), ok({ id: "1" }), ok({ cc: "x@evil.example" }), ok({ bcc: ["x@evil.example"] }), ok({ subject: 5 }), [1], "x"]) {
    const d = deps(); assertEquals((await call(d, req(b))).status, 400); assertEquals(d.sent.length, 0);
  }
});

Deno.test("the recipient is the document's client_email from the database, never the `to` in the request", async () => {
  const d = deps(); const r = await call(d, req(ok({ to: "attacker@evil.example" })));
  assertEquals(r.status, 200);
  assertEquals(d.sent.length, 1);
  assertEquals(d.sent[0].to, "accounts@client.example");
  assertEquals(d.sent[0].body.to, ["accounts@client.example"]);
  assertEquals(JSON.stringify(d.sent[0].body).includes("evil.example"), false);
  assertEquals(r.body.recipient, "accounts@client.example");
});

Deno.test("someone else's document → 403; not visible under RLS → 404; nothing sent", async () => {
  let d = deps({ row: doc({ user_id: "someone-else" }) }); let r = await call(d, req(ok()));
  assertEquals([r.status, r.body.code, d.sent.length], [403, "not_owner", 0]);
  d = deps({ row: null }); r = await call(d, req(ok()));
  assertEquals([r.status, r.body.code, d.sent.length], [404, "not_found", 0]);
  d = deps({ row: doc({ kind: "quote" }) }); r = await call(d, req(ok()));
  assertEquals([r.status, d.sent.length], [404, 0]);
});

Deno.test("archived documents and paid invoices are never emailed", async () => {
  let d = deps({ row: doc({ archived_at: "2026-10-16T09:00:00Z" }) }); let r = await call(d, req(ok()));
  assertEquals([r.status, r.body.code, d.sent.length, d.logs.length], [409, "archived", 0, 0]);
  d = deps({ row: doc({ status: "paid" }) }); r = await call(d, req(ok()));
  assertEquals([r.status, r.body.code, d.sent.length], [409, "paid", 0]);
});

Deno.test("no client email or an invalid / multi-address / header-injecting one → 422, nothing sent", async () => {
  const bad = [null, "", "   ", "not-an-email", "a@b", "a@b.com, c@d.com", "a@b.com\r\nBcc: x@evil.example", "Name <a@b.com>", "a b@c.com"];
  for (const client_email of bad) {
    const d = deps({ row: doc({ client_email }) }); const r = await call(d, req(ok()));
    assertEquals(r.status, 422, String(client_email)); assertEquals(d.sent.length, 0);
    assert(["no_client_email", "invalid_client_email"].includes(r.body.code));
  }
});

Deno.test("header injection in business name, subject and client name cannot add headers", async () => {
  const d = deps({ row: doc({ company_name: "Acme\r\nBcc: evil@evil.example <x>\"", client_name: "Priya\r\nX-Evil: 1" }) });
  const r = await call(d, req(ok({ subject: "Hello\r\nBcc: evil@evil.example\nCc: evil2@evil.example" })));
  assertEquals(r.status, 200);
  const b = d.sent[0].body;
  assertEquals(Object.keys(b).filter((k) => /^(bcc|cc|headers)$/i.test(k)), []);
  assertEquals(b.from, `"B2BNEST on behalf of Acme Bcc: evil@evil.example x" <notifications@b2bnest.online>`);
  assertEquals((b.from.match(/</g) || []).length, 1);
  assertEquals(b.subject, "Hello Bcc: evil@evil.example Cc: evil2@evil.example");
  assertEquals(b.to, ["accounts@client.example"]);
});

Deno.test("Reply-To is the signed-in owner's email; From is notifications@b2bnest.online with the business as display name", async () => {
  const d = deps(); await call(d, req(ok()));
  assertEquals(d.sent[0].body.reply_to, "owner@acme.example");
  assertEquals(d.sent[0].from, `"B2BNEST on behalf of Acme Trading Ltd" <notifications@b2bnest.online>`);
  assertEquals(d.sent[0].key, `doc-${ID}-${ATTEMPT}`);
  const noMail = deps({ getUser: async () => ({ id: "u1", email: "bad\r\naddress", email_confirmed_at: VERIFIED }) }); await call(noMail, req(ok()));
  assertEquals("reply_to" in noMail.sent[0].body, false);
});

Deno.test("attachment: must be a PDF of at most 5 MB", async () => {
  const cases = [
    [undefined, "The PDF is missing."], [btoa("hello, not a pdf"), "The attachment is not a PDF."], ["!!!not base64!!!", "The PDF couldn't be read."],
    [btoa("%PDF" + "x".repeat(LIMITS.pdfBytes)), "The PDF is larger than 5 MB."],
  ] as const;
  for (const [pdf_base64, error] of cases) {
    const d = deps(); const r = await call(d, req(ok({ pdf_base64 })));
    assertEquals([r.status, r.body.code, r.body.error], [400, "bad_attachment", error]); assertEquals(d.sent.length, 0);
  }
  const d = deps(); await call(d, req(ok()));
  assertEquals(d.sent[0].body.attachments.map((a: { filename: string; content_type: string }) => [a.filename, a.content_type]), [["INV-1001.pdf", "application/pdf"]]);
  const odd = deps({ row: doc({ number: "../../etc/pass wd\r\n\"x" }) }); await call(odd, req(ok()));
  assertEquals(odd.sent[0].body.attachments[0].filename, "etc-pass-wd-x.pdf");
});

Deno.test("message: at most 2,000 characters, escaped in HTML, no links or tracking added", async () => {
  const long = deps(); const r = await call(long, req(ok({ message: "x".repeat(2001) })));
  assertEquals([r.status, r.body.code, long.sent.length], [400, "message_too_long", 0]);
  const d = deps(); await call(d, req(ok({ message: "Hi <b>there</b> & see https://pay.example/x <img src=x>" })));
  const html: string = d.sent[0].body.html;
  assert(html.startsWith("<!doctype html>"));
  assert(html.includes("Hi &lt;b&gt;there&lt;/b&gt; &amp; see https://pay.example/x &lt;img src=x&gt;"));
  assertEquals(/<a\s|<img|href=/i.test(html), false);
  assert(html.includes("This email was sent via B2BNEST on behalf of Acme Trading Ltd."));
  const text: string = d.sent[0].body.text;
  assert(text.startsWith("Hi <b>"));
  assert(text.endsWith("This email was sent via B2BNEST on behalf of Acme Trading Ltd. Reply to this email to contact them."));
});

Deno.test("default subject and message are plain and say who sent it", () => {
  assertEquals(defaultSubject(doc()), "Invoice INV-1001 from Acme Trading Ltd");
  assertEquals(defaultMessage(doc()), "Hello Priya Shah,\n\nPlease find invoice INV-1001 attached, total 1,250.00 GBP, due 1 Nov 2026.\n\nSent by Acme Trading Ltd using B2BNEST.");
  assertEquals(defaultMessage(doc({ kind: "quote", number: "Q-501", date: "2026-11-15", client_name: null })),
    "Hello there,\n\nPlease find quote Q-501 attached, total 1,250.00 GBP, valid until 15 Nov 2026.\n\nSent by Acme Trading Ltd using B2BNEST.");
  assertEquals(defaultSubject(doc({ kind: "quote", number: "Q-501", company_name: null })), "Quote Q-501");
});

Deno.test("limits: 10 per user by default and 3 per document in 24 hours; a failed check sends nothing", async () => {
  let d = deps({ recentCounts: async () => ({ user: 10, document: 0 }) }); let r = await call(d, req(ok()));
  assertEquals([r.status, r.body.code, d.sent.length], [429, "user_limit", 0]);
  assert(r.body.error.startsWith("You can email up to 10 documents in 24 hours."));
  d = deps({ recentCounts: async () => ({ user: 5, document: 3 }) }); r = await call(d, req(ok()));
  assertEquals([r.status, r.body.code, d.sent.length], [429, "document_limit", 0]);
  let since = "";
  d = deps({ recentCounts: async (_u, _d, s) => { since = s; return { user: 9, document: 2 }; }, now: () => new Date("2026-10-17T12:00:00Z") });
  r = await call(d, req(ok())); assertEquals([r.status, d.sent.length, since], [200, 1, "2026-10-16T12:00:00.000Z"]);
  d = deps({ recentCounts: async () => { throw new Error("relation does not exist"); } }); r = await call(d, req(ok()));
  assertEquals([r.status, r.body.code, d.sent.length], [503, "limit_check_failed", 0]);
});

Deno.test("success: accepted_by_provider is logged with ids, domain and a redacted reply only; never 'delivered'", async () => {
  const d = deps(); const r = await call(d, req(ok({ message: "Secret body text 12345", subject: "Private subject" })));
  assertEquals([r.status, r.body.success, r.body.status, r.body.sent], [200, true, "accepted_by_provider", "accepted"]);
  assertEquals(/delivered/i.test(JSON.stringify(r.body)), false);
  assertEquals(d.logs, [{ user_id: "u1", document_kind: "invoice", document_id: ID, recipient_domain: "client.example", status: "accepted_by_provider", error_stage: null, provider_reply: `resend:em_123 attempt=${ATTEMPT}` }]);
  const logged = JSON.stringify(d.logs);
  for (const s of ["Secret body", "Private subject", "accounts@", "owner@acme"]) assertEquals(logged.includes(s), false, s);
});

Deno.test("a log write failing after the server accepted still reports the truth: sent", async () => {
  const d = deps({ log: async () => { throw new Error("db down"); } }); const r = await call(d, req(ok()));
  assertEquals([r.status, r.body.success, d.sent.length], [200, true, 1]);
});

Deno.test("Resend refusals → failed, nothing sent, plain reason, status untouched", async () => {
  const cases: [number, string, string, RegExp][] = [
    [401, "invalid_api_key", "provider_auth_rejected", /sending key or the sending domain/],
    [403, "invalid_from_address", "provider_auth_rejected", /needs fixing by B2BNEST/],
    [422, "validation_error", "recipient_rejected", /customer's email address/],
    [429, "rate_limit_exceeded", "provider_rate_limited", /busy/],
    [500, "internal_server_error", "provider_error", /refused the message/],
  ];
  for (const [status, name, code, msg] of cases) {
    const d = deps({ answer: async () => ({ status, body: { name, message: "The to address accounts@client.example is invalid" } }) });
    const r = await call(d, req(ok()));
    assertEquals([r.status, r.body.success, r.body.code, r.body.stage, r.body.sent], [502, false, code, "response", "not_sent"]);
    assert(msg.test(r.body.error), r.body.error);
    assertEquals(d.logs.map((l) => [l.status, l.error_stage]), [["failed", "response"]]);
    assertEquals(JSON.stringify([r.body, d.logs]).includes("accounts@client.example"), false);
    assertEquals(JSON.stringify([r.body, d.logs]).includes(KEY), false);
  }
});

Deno.test("connection lost, a 409, or a timeout → uncertain: logged, user told to check before retrying", async () => {
  for (const answer of [async () => { throw new TypeError("connection reset"); }, async () => ({ status: 409, body: { name: "invalid_idempotent_request" } })]) {
    const d = deps({ answer });
    const r = await call(d, req(ok()));
    assertEquals([r.status, r.body.code, r.body.sent, r.body.error], [504, "uncertain", "unknown", UNCERTAIN]);
    assertEquals(d.logs[0].status, "uncertain");
  }
  const d = deps({ answer: () => new Promise((res) => setTimeout(res, 120)) });
  const r = await call(d, req(ok()));
  assertEquals([r.status, r.body.code, r.body.stage], [504, "uncertain", "timeout"]);
  assertEquals(d.logs.map((l) => l.status), ["uncertain"]);
  await new Promise((res) => setTimeout(res, 150));
});

// ---------- Phase 4b-2: allowlist (fail closed), verified accounts, daily limit setting ----------
const user = (id: string, confirmed: string | null = VERIFIED) => async (t: string) => (t === "good" ? { id, email: "owner@acme.example", email_confirmed_at: confirmed } : null);
const get = async (d: Deps) => (await call(d, req(null, "Bearer good", "GET"))).body;

Deno.test("allowlist unset or empty: nobody may send (GET not configured, POST 403 not_allowed, nothing loaded)", async () => {
  for (const list of [undefined, "", " , ,  "]) {
    const vars: Record<string, string> = { ...ENV }; if (list === undefined) delete vars.DOCUMENT_EMAIL_ALLOWED_USERS; else vars.DOCUMENT_EMAIL_ALLOWED_USERS = list;
    const d = deps({ vars });
    assertEquals(await get(d), { configured: false, reason: "not_allowed" });
    const r = await call(d, req(ok()));
    assertEquals([r.status, r.body.code, r.body.sent], [403, "not_allowed", "not_sent"]);
    assertEquals(r.body.error, "Email sending isn't switched on for your account yet. Nothing was sent. Download the PDF and send it yourself.");
    assertEquals([d.loads, d.sent.length, d.logs.length], [0, 0, 0]);
  }
});

Deno.test("allowlist `*` lets every verified user send", async () => {
  const d = deps({ vars: { ...ENV, DOCUMENT_EMAIL_ALLOWED_USERS: "*" }, getUser: user("someone-else-entirely") , row: doc({ user_id: "someone-else-entirely" }) });
  assertEquals((await get(d)).configured, true);
  assertEquals((await call(d, req(ok()))).status, 200);
  const unverified = deps({ vars: { ...ENV, DOCUMENT_EMAIL_ALLOWED_USERS: "*" }, getUser: user("u9", null) });
  assertEquals(await get(unverified), { configured: false, reason: "email_not_verified" });
});

Deno.test("listed ids may send (spaces trimmed, blanks ignored, case-insensitive); unlisted ids are blocked on GET and POST", async () => {
  const vars = { ...ENV, DOCUMENT_EMAIL_ALLOWED_USERS: " , AAAA-1111 ,, u1 , " };
  const listed = deps({ vars, getUser: user("aaaa-1111"), row: doc({ user_id: "aaaa-1111" }) });
  assertEquals((await get(listed)).configured, true);
  assertEquals((await call(listed, req(ok()))).status, 200);
  const other = deps({ vars, getUser: user("bbbb-2222"), row: doc({ user_id: "bbbb-2222" }) });
  assertEquals(await get(other), { configured: false, reason: "not_allowed" });
  const r = await call(other, req(ok()));
  assertEquals([r.status, r.body.code, other.sent.length, other.loads], [403, "not_allowed", 0, 0]);
});

Deno.test("unverified email address: 403 email_not_verified on POST, not available on GET, nothing sent", async () => {
  for (const confirmed of [null, undefined, ""]) {
    const d = deps({ getUser: async (t) => (t === "good" ? { id: "u1", email: "owner@acme.example", email_confirmed_at: confirmed as string | null } : null) });
    assertEquals(await get(d), { configured: false, reason: "email_not_verified" });
    const r = await call(d, req(ok()));
    assertEquals([r.status, r.body.code, d.sent.length, d.loads], [403, "email_not_verified", 0, 0]);
    assert(r.body.error.startsWith("Verify your email address to use this."));
  }
});

Deno.test("DOCUMENT_EMAIL_USER_DAILY_LIMIT: default 10, override, invalid falls back, capped at 50", () => {
  const lim = (v?: string) => userDailyLimit((n) => (n === "DOCUMENT_EMAIL_USER_DAILY_LIMIT" ? v : undefined));
  assertEquals([lim(), lim(""), lim("  ")], [10, 10, 10]);
  assertEquals([lim("1"), lim("25"), lim(" 7 ")], [1, 25, 7]);
  assertEquals([lim("0"), lim("-5"), lim("2.5"), lim("ten"), lim("1e3"), lim("12abc")], [10, 10, 10, 10, 10, 10]);
  assertEquals([lim("50"), lim("51"), lim("9999999999999999999")], [50, 50, 10]);
});

Deno.test("the per-user limit setting is used in the check and in the message", async () => {
  const vars = { ...ENV, DOCUMENT_EMAIL_USER_DAILY_LIMIT: "3" };
  let d = deps({ vars, recentCounts: async () => ({ user: 3, document: 0 }) }); let r = await call(d, req(ok()));
  assertEquals([r.status, r.body.code, d.sent.length], [429, "user_limit", 0]);
  assert(r.body.error.startsWith("You can email up to 3 documents in 24 hours."));
  d = deps({ vars, recentCounts: async () => ({ user: 2, document: 0 }) }); r = await call(d, req(ok()));
  assertEquals(r.status, 200);
  d = deps({ vars: { ...ENV, DOCUMENT_EMAIL_USER_DAILY_LIMIT: "500" }, recentCounts: async () => ({ user: 50, document: 0 }) }); r = await call(d, req(ok()));
  assert(r.body.error.startsWith("You can email up to 50 documents in 24 hours."));
});

Deno.test("GET reveals only the sender address: never the key or anything else", async () => {
  const body = await get(deps());
  assertEquals(body, { configured: true, sender: "notifications@b2bnest.online" });
  assertEquals(JSON.stringify(body).includes(KEY), false);
  // Not allowed: no sender at all.
  assertEquals(await get(deps({ vars: { ...ENV, DOCUMENT_EMAIL_ALLOWED_USERS: "" } })), { configured: false, reason: "not_allowed" });
});
