// docs/cleanup-1: the support sender on Resend. Every dependency is a fake: no network, no database.
import { assertEquals, assert } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { makeHandler, buildEmail, PORTAL_URL, ticketLink, type Claimed, type Deps } from "./handler.ts";
import type { MailMessage, MailResult } from "../_shared/mail-provider.ts";

const row = (o: Partial<Claimed> = {}): Claimed => ({ id: "1", kind: "public_reply", recipient_user_id: "u", attempts: 1,
  support_name: "Acme Support", reference: "T-00001", subject: "Printer", reply_body: "We fixed it", ...o });
const req = () => new Request("http://x", { method: "POST", headers: { Authorization: "Bearer svc" } });
const ok = (): MailResult => ({ status: "accepted", provider: "resend", providerId: "em_1", stage: "sent", reply: "resend:em_1" });
const refused = (code = "invalid"): MailResult => ({ status: "failed", provider: "resend", stage: "response", code, reply: "resend:422 validation_error" });
const unsure = (): MailResult => ({ status: "uncertain", provider: "resend", stage: "timeout", code: "timeout", reply: "resend: no answer in time" });
function deps(rows: Claimed[], send: () => Promise<MailResult>, env: Record<string, string> = { SUPPORT_EMAIL_ENABLED: "true" }) {
  const finished: [string, string][] = []; const sent: string[] = []; const msgs: MailMessage[] = [];
  const d: Deps = { env: (n) => env[n], isServiceCall: (h) => h === "Bearer svc", claim: async () => rows,
    finish: async (id, o) => { finished.push([id, o]); }, recipientEmail: async () => "k@client.test",
    send: async (m) => { sent.push(m.text ?? ""); msgs.push(m); return await send(); } };
  return { d, finished, sent, msgs };
}

Deno.test("inert unless SUPPORT_EMAIL_ENABLED=true: claims and sends nothing", async () => {
  let claimed = false; const { d } = deps([row()], async () => ok());
  d.env = () => undefined; d.claim = async () => { claimed = true; return []; };
  const r = await (await makeHandler(d)(req())).json();
  assertEquals(r.status, "disabled"); assertEquals(claimed, false);
});
Deno.test("rejects non-service callers", async () => {
  const { d } = deps([], async () => ok());
  assertEquals((await makeHandler(d)(new Request("http://x"))).status, 401);
});
Deno.test("accepted -> accepted_by_provider", async () => {
  const { d, finished } = deps([row()], async () => ok());
  await makeHandler(d)(req()); assertEquals(finished, [["1", "accepted_by_provider"]]);
});
Deno.test("refused by Resend -> failed (retryable)", async () => {
  const { d, finished } = deps([row()], async () => refused());
  await makeHandler(d)(req()); assertEquals(finished, [["1", "failed"]]);
});
Deno.test("timeout -> uncertain (never auto-resent)", async () => {
  const { d, finished } = deps([row()], async () => unsure());
  await makeHandler(d)(req()); assertEquals(finished, [["1", "uncertain"]]);
});
Deno.test("reply without public body is cancelled, not sent", async () => {
  const { d, finished, sent } = deps([row({ reply_body: null })], async () => ok());
  await makeHandler(d)(req()); assertEquals(finished, [["1", "cancelled"]]); assertEquals(sent.length, 0);
});
Deno.test("email is plain text, has no attachments, and points to the portal", () => {
  const m = buildEmail(row({ subject: "Line1\r\nBcc: evil@x" }), "https://p/portal");
  assert(!m.subject.includes("\n")); assert(m.text.includes("https://p/portal")); assert(m.text.includes("only available in the portal"));
});
Deno.test("reply email carries no reply text, only the portal link", () => {
  const m = buildEmail(row({ reply_body: "CONFIDENTIAL quote 1234" }), "https://p/portal");
  assert(!m.text.includes("CONFIDENTIAL")); assert(!m.subject.includes("CONFIDENTIAL")); assert(m.text.includes("https://p/portal"));
});

Deno.test("status email: status only, no message text; feedback line only when closed and switched on", () => {
  const m = buildEmail(row({ kind: "status_change", reply_body: "SECRET", ticket_status: "closed", feedback_enabled: true }), "https://p");
  assert(m.subject.includes("Closed")); assert(!m.text.includes("SECRET")); assert(m.text.includes("rate"));
  assert(!buildEmail(row({ kind: "status_change", ticket_status: "open", feedback_enabled: true }), "https://p").text.includes("rate"));
});

Deno.test("link opens the right company and ticket; carries no ticket text", async () => {
  const { d, sent } = deps([row({ organization_id: "org-1", ticket_id: "t-9", reply_body: "SECRET" })], async () => ok());
  await makeHandler(d)(req());
  assert(sent[0].includes("https://www.b2bnest.online/support/portal?org=org-1&ticket=t-9")); assert(!sent[0].includes("SECRET"));
  assertEquals(ticketLink("https://p/portal", {}), "https://p/portal");
});
// Phase 10: off by default, service role only, links only.
Deno.test("disabled unless SUPPORT_EMAIL_ENABLED is exactly 'true': no claim, nothing sent", async () => {
  for (const v of [undefined, "", "TRUE", "1", "yes", " true"]) {
    let claimed = 0; let sends = 0;
    const { d } = deps([row()], async () => { sends++; return ok(); }, v === undefined ? {} : { SUPPORT_EMAIL_ENABLED: v });
    d.claim = async () => { claimed++; return [row()]; };
    const res = await makeHandler(d)(req());
    assertEquals(await res.json(), { status: "disabled", sent: 0 });
    assertEquals([claimed, sends], [0, 0]);
  }
});
Deno.test("non-service callers get 401 and nothing is claimed, even when switched on", async () => {
  for (const h of [null, "Bearer anon-key", "svc"]) {
    let claimed = 0;
    const { d } = deps([row()], async () => ok());
    d.claim = async () => { claimed++; return []; };
    const r = new Request("http://x", { method: "POST", headers: h === null ? {} : { Authorization: h } });
    assertEquals((await makeHandler(d)(r)).status, 401); assertEquals(claimed, 0);
  }
});
Deno.test("each email body carries exactly one link, the portal link", () => {
  const urls = (t: string) => t.match(/https?:\/\/\S+/g) ?? [];
  for (const kind of ["acknowledgement", "public_reply", "status_change"] as const) {
    const m = buildEmail(row({ kind, ticket_status: "open", reply_body: "visit https://evil.test now" }), "https://www.b2bnest.online/support/portal?org=o&ticket=t");
    assertEquals(urls(m.text), ["https://www.b2bnest.online/support/portal?org=o&ticket=t"]);
  }
});
Deno.test("a lost connection is uncertain and never resent in the same run", async () => {
  let sends = 0;
  const { d, finished } = deps([row()], async () => { sends++; throw new Error("connection reset k@client.test"); });
  await makeHandler(d)(req()); assertEquals(finished, [["1", "uncertain"]]); assertEquals(sends, 1);
});

Deno.test("From is B2BNEST on behalf of the support desk; no Reply-To; one Idempotency-Key per outbox row (ticket message)", async () => {
  const { d, msgs } = deps([row({ id: "out-3" }), row({ id: "out-4", kind: "acknowledgement" })], async () => ok());
  await makeHandler(d)(req());
  assertEquals(msgs[0].from, { name: "B2BNEST on behalf of Acme Support", address: "notifications@b2bnest.online" });
  assertEquals([msgs[0].replyTo, msgs[0].idempotencyKey, msgs[1].idempotencyKey], [undefined, "support-out-3", "support-out-4"]);
});
Deno.test("abuse footer on a staff reply or status change; not on the automatic acknowledgement", async () => {
  const { d, sent } = deps([row(), row({ kind: "status_change", ticket_status: "open" }), row({ kind: "acknowledgement" })], async () => ok());
  await makeHandler(d)(req());
  assertEquals(sent.map((t) => t.includes("report abuse, email info@b2bnest.online")), [true, true, false]);
});
Deno.test("the portal link is fixed to https://www.b2bnest.online; SUPPORT_PORTAL_URL is ignored", async () => {
  assertEquals(PORTAL_URL, "https://www.b2bnest.online/support/portal");
  const { d, sent } = deps([row()], async () => ok(), { SUPPORT_EMAIL_ENABLED: "true", SUPPORT_PORTAL_URL: "https://evil.test/p" });
  await makeHandler(d)(req());
  assert(sent[0].includes(PORTAL_URL) && !sent[0].includes("evil.test"));
});
Deno.test("a refused or uncertain result never stores an address", async () => {
  for (const r of [refused("rate_limited"), unsure()]) {
    const replies: string[] = [];
    const { d } = deps([row()], async () => r);
    d.finish = async (_i, _o, reply) => { replies.push(reply); };
    await makeHandler(d)(req());
    assert(!replies[0].includes("@"));
  }
});
