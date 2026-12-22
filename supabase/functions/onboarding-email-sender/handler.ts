// Invitation email sender (staff and support-portal invitations). Deploy only after approval (docs/cleanup-1/README.md).
// Sends through Resend only (_shared/mail-provider.ts): no Microsoft 365 mailbox, no Gmail. Inert until
// ONBOARDING_EMAIL_ENABLED=true. Service-role callers only (the scheduled job in docs/phase10-email-senders).
//
// From: "B2BNEST on behalf of <company>" <notifications@b2bnest.online>. No Reply-To: the outbox row does not say which
// person sent the invitation, so replies are not routed to a guessed address. Links are built from the fixed site
// address (https://www.b2bnest.online), never from a request header or a secret. Each email carries the abuse footer.
//
// docs/cleanup-1: at most INVITE_EMAIL_DAILY_CAP invitation emails per company per 24 hours (default 20), counted in
// public.email_send_log (kind 'invite_email'), with a per-instance count in memory while that table is missing. A row
// over the cap is finished as "failed" with reason daily_cap, so the database retries it later with backoff.
import type { MailMessage, MailResult } from "../_shared/mail-provider.ts";
import { abuseFooter, DAY_MS, envLimit, type QuotaRule, type QuotaStore, reserveSend, SITE_URL } from "../_shared/email-quota.ts";
import { onBehalfOf, outcomeOf, type Outcome, scrub } from "../_shared/outbox-mail.ts";

export type { Outcome };
export type Claimed = { id: string; kind: "staff_invitation" | "customer_invitation"; recipient_email: string; company: string;
  role: string | null; organization_id: string; token: string | null; attempts: number };
export type Deps = {
  env: (n: string) => string | undefined;
  isServiceCall: (h: string | null) => boolean;
  claim: (n: number) => Promise<Claimed[]>;
  finish: (id: string, o: Outcome, reply: string) => Promise<void>;
  /** Resend (index.ts). The request is answered 503 before this handler runs when RESEND_API_KEY is missing. */
  send: (m: MailMessage) => Promise<MailResult>;
  /** public.email_send_log (service role), and the in-memory stand-in while that table is missing. */
  quota: QuotaStore;
  quotaFallback: QuotaStore;
  now?: () => number;
  log?: (msg: string, extra?: Record<string, unknown>) => void;
};

export const DEFAULT_INVITE_DAILY_CAP = 20;
export const INVITE_KIND = "invite_email";
const clean = (s: string) => s.replace(/[\r\n]+/g, " ").slice(0, 120);

/** One rule: invitation emails per company in the last 24 hours. The secret INVITE_EMAIL_DAILY_CAP changes the number. */
export function inviteRules(env: Deps["env"], organizationId: string): QuotaRule[] {
  const limit = envLimit(env, "INVITE_EMAIL_DAILY_CAP", DEFAULT_INVITE_DAILY_CAP);
  return [{ name: "invite_company_daily", kinds: [INVITE_KIND], windowMs: DAY_MS, limit, fallbackLimit: limit, by: { organizationId } }];
}

/** Plain text with exactly one link, built from SITE_URL. null when a staff invitation has no token. */
export function buildEmail(c: Claimed): { subject: string; text: string } | null {
  if (c.kind === "staff_invitation") {
    if (!c.token) return null;
    const link = `${SITE_URL}/join?token=${encodeURIComponent(c.token)}`;
    return { subject: `You're invited to join ${clean(c.company)} on B2BNEST`,
      text: `${clean(c.company)} invited you to join as ${clean(c.role ?? "member")}.\n\nAccept: ${link}\n\nNew to B2BNEST? Create an account with this email address, verify it, and choose your own password. Already have an account? Just sign in, no password reset needed.\nThe link only works for this email address and expires in 7 days.` };
  }
  const link = `${SITE_URL}/support/portal?org=${encodeURIComponent(c.organization_id)}`;
  return { subject: `${clean(c.company)}: your support portal access`,
    text: `${clean(c.company)} invited you to their support portal.\n\nOpen: ${link}\n\nNew here? Create an account with this email address, verify it and set your own password. Already have an account? Just sign in.\nThis gives access to your own support tickets only.` };
}

export const makeHandler = (d: Deps) => async (req: Request): Promise<Response> => {
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
  if (!d.isServiceCall(req.headers.get("Authorization"))) return json({ error: "Unauthorized" }, 401);
  if (d.env("ONBOARDING_EMAIL_ENABLED") !== "true") return json({ status: "disabled", sent: 0 });
  const rows = await d.claim(20); const r = { accepted: 0, failed: 0, uncertain: 0, cancelled: 0, capped: 0 };
  for (const c of rows) {
    const mail = buildEmail(c);
    if (!mail) { await d.finish(c.id, "cancelled", "no link available"); r.cancelled++; continue; }
    // A reserved send counts even if it then fails (it may have been delivered).
    const q = await reserveSend({
      store: d.quota, fallback: d.quotaFallback, now: d.now, log: d.log, rules: inviteRules(d.env, c.organization_id),
      row: { user_id: null, kind: INVITE_KIND, recipient_count: 1, organization_id: c.organization_id },
    });
    if (!q.ok) {
      const why = q.status === 429 ? "daily_cap: this company's invitation emails for today are used up; retried later" : "limit_unavailable: the daily count could not be read; retried later";
      await d.finish(c.id, "failed", why); r.failed++; if (q.status === 429) r.capped++;
      continue;
    }
    const footer = abuseFooter(c.company);
    let res: MailResult;
    try {
      res = await d.send({
        from: onBehalfOf(c.company), to: c.recipient_email, subject: mail.subject, text: mail.text + footer.text,
        // One key per outbox row: if someone re-queues an "uncertain" row, Resend returns the first email, not a second.
        idempotencyKey: `onboarding-${c.id}`,
      });
    } catch (e) {
      res = { status: "uncertain", provider: "resend", stage: "unknown", reply: scrub((e as Error)?.message ?? e) };
    }
    const o = outcomeOf(res);
    await d.finish(c.id, o.outcome, o.reply);
    if (o.outcome === "accepted_by_provider") r.accepted++; else if (o.outcome === "failed") r.failed++; else r.uncertain++;
  }
  return json({ status: "ran", claimed: rows.length, ...r });
};
