// Support email sender v2 (adds status_change) — in supabase/functions, not deployed. Supersedes the 2026-10-15 ticketing copy.
// Deploy only after approval (docs/phase10-email-senders/README.md); keep SUPPORT_EMAIL_ENABLED unset until the owner says go.
// docs/cleanup-1: sends through Resend only (_shared/mail-provider.ts); no Microsoft 365 mailbox, no Gmail.
// From: "B2BNEST on behalf of <support desk name>" <notifications@b2bnest.online>. No Reply-To: replies belong in the
// portal, behind sign-in. The portal link is built from the fixed site address (https://www.b2bnest.online), never from a
// request header or a secret. A staff member's reply or status change carries the abuse footer; the automatic
// acknowledgement does not (no person sent it). One Idempotency-Key per outbox row, so per ticket message.
import type { MailMessage, MailResult } from "../_shared/mail-provider.ts";
import { abuseFooter, SITE_URL } from "../_shared/email-quota.ts";
import { onBehalfOf, outcomeOf, type Outcome, scrub } from "../_shared/outbox-mail.ts";

export type { Outcome };
export const PORTAL_URL = `${SITE_URL}/support/portal`;

export type Claimed = {
  id: string; kind: "acknowledgement" | "public_reply" | "status_change"; recipient_user_id: string; attempts: number;
  support_name: string; reference: string; subject: string; reply_body: string | null;
  ticket_status?: string | null; feedback_enabled?: boolean | null;
  organization_id?: string | null; ticket_id?: string | null;
};
export type Deps = {
  env: (n: string) => string | undefined;
  isServiceCall: (authHeader: string | null) => boolean;
  claim: (limit: number) => Promise<Claimed[]>;
  finish: (id: string, outcome: Outcome, reply: string) => Promise<void>;
  recipientEmail: (userId: string) => Promise<string | null>;
  /** Resend (index.ts). The request is answered 503 before this handler runs when RESEND_API_KEY is missing. */
  send: (m: MailMessage) => Promise<MailResult>;
};

const clean = (s: string) => s.replace(/[\r\n]+/g, " ").slice(0, 150);

/** Portal link that opens the right company and ticket after sign-in (the portal reads ?org and ?ticket). */
export function ticketLink(portalUrl: string, c: Pick<Claimed, "organization_id" | "ticket_id">): string {
  const u = new URL(portalUrl);
  if (c.organization_id) u.searchParams.set("org", c.organization_id);
  if (c.ticket_id) u.searchParams.set("ticket", c.ticket_id);
  return u.toString();
}

/** Plain text only. Never includes message text, private notes or attachments: status and a portal link. */
export function buildEmail(c: Claimed, portalUrl: string): { subject: string; text: string } {
  const head = `${clean(c.support_name)}: ${c.reference}`;
  if (c.kind === "acknowledgement") {
    return {
      subject: `${head}: we've received your ticket`,
      text: `We've received your support ticket "${clean(c.subject)}" (${c.reference}).\n\nYou can view it and reply here: ${portalUrl}\n\nPlease don't reply with sensitive personal data.`,
    };
  }
  if (c.kind === "status_change") {
    const label: Record<string, string> = { new: "New", open: "Open", waiting_customer: "Waiting for your reply", resolved: "Resolved", closed: "Closed" };
    const fb = c.ticket_status === "closed" && c.feedback_enabled ? "\n\nYou can rate our help (1 to 5) in the portal. This is optional." : "";
    return {
      subject: `${head}: status ${label[c.ticket_status ?? ""] ?? "updated"}`,
      text: `The status of your ticket "${clean(c.subject)}" (${c.reference}) is now: ${label[c.ticket_status ?? ""] ?? "updated"}.${fb}\n\nView: ${portalUrl}`,
    };
  }
  // Link only: the reply text stays in the portal, behind sign-in (email can be forwarded or read by others).
  return {
    subject: `${head}: new reply`,
    text: `There is a new reply on your ticket "${clean(c.subject)}" (${c.reference}).\n\nSign in to read and reply: ${portalUrl}\nAttachments, if any, are only available in the portal.`,
  };
}

export const makeHandler = (d: Deps) => async (req: Request): Promise<Response> => {
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
  if (!d.isServiceCall(req.headers.get("Authorization"))) return json({ error: "Unauthorized" }, 401);
  if (d.env("SUPPORT_EMAIL_ENABLED") !== "true") return json({ status: "disabled", sent: 0 }); // inert until switched on
  const rows = await d.claim(20);
  const result = { accepted: 0, failed: 0, uncertain: 0, cancelled: 0 };
  for (const c of rows) {
    if (c.kind === "public_reply" && !c.reply_body) { await d.finish(c.id, "cancelled", "no public reply body"); result.cancelled++; continue; }
    const to = await d.recipientEmail(c.recipient_user_id);
    if (!to) { await d.finish(c.id, "cancelled", "recipient has no email"); result.cancelled++; continue; }
    const mail = buildEmail(c, ticketLink(PORTAL_URL, c));
    const text = c.kind === "acknowledgement" ? mail.text : mail.text + abuseFooter(c.support_name).text;
    let res: MailResult;
    try {
      res = await d.send({ from: onBehalfOf(c.support_name), to, subject: mail.subject, text, idempotencyKey: `support-${c.id}` });
    } catch (e) {
      res = { status: "uncertain", provider: "resend", stage: "unknown", reply: scrub((e as Error)?.message ?? e) };
    }
    // Refused before Resend took it -> "failed", retried with backoff (max 5 attempts, enforced in the database).
    // Timeout, lost connection or 409 -> "uncertain", never resent automatically.
    const o = outcomeOf(res);
    await d.finish(c.id, o.outcome, o.reply);
    if (o.outcome === "accepted_by_provider") result.accepted++; else if (o.outcome === "failed") result.failed++; else result.uncertain++;
  }
  return json({ status: "ran", claimed: rows.length, ...result });
};
