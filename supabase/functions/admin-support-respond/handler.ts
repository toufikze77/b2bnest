// Admin, Support, Respond (docs/support-loop). Saves the admin's reply and status on one public.feedback_requests row,
// then, when asked, emails the reply to the person who sent the request. Rules, in order:
//   1. a valid token; 2. the session passed two-step sign-in (aal2); 3. the caller is an admin or super admin
//      (public.user_roles, read with the service role); 4. a known status and a reply of at most 5,000 characters;
//   5. the row exists; 6. the reply and status are saved (service role) BEFORE any email, so an email never goes out
//      for a reply that was not saved; 7. the email goes only to the requester's own verified account email, from
//      "B2BNEST Support" <notifications@b2bnest.online>, Reply-To support@b2bnest.online, the reply escaped;
//   8. at most 20 reply emails an hour and 100 a day per admin, and 10 a day per requester. Counted IN MEMORY per
//      function instance: public.email_send_log only accepts its four existing kinds, and adding one needs SQL, so
//      this does not use it; 9. one row in public.admin_audit_logs (who, which request, status, email outcome).
//  10. docs/admin-tickets: the subject and body carry the ticket number (BN-000123) when the row has one, and the
//      reply and any status change are added to public.platform_ticket_events. Both are feature-detected: before that
//      SQL is applied (no column, no table) the function behaves exactly as before.
// Never logged or returned: tokens, email addresses, the reply text or a provider's error message.
import { escapeHtml, escapeHtmlMultiline } from "../_shared/html.ts";
import { type MailProvider } from "../_shared/mail-provider.ts";
import {
  ABUSE_ADDRESS, DAY_MS, HOUR_MS, memoryQuotaStore, personalMessage, plainLine, type QuotaStore, reserveSend, SITE_URL,
} from "../_shared/email-quota.ts";

export const STATUSES = ["open", "in_progress", "completed", "closed"] as const;
export type Status = typeof STATUSES[number];
export const REPLY_MAX = 5000;
export const SUPPORT_ADDRESS = "support@b2bnest.online";
export const SUPPORT_FROM = { name: "B2BNEST Support", address: "notifications@b2bnest.online" };
export const AUDIT_ACTION = "support.respond";
export const QUOTA_KIND = "support_reply";
export const LIMITS = { adminHour: 20, adminDay: 100, requesterDay: 10 };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type NotSentReason = "not_requested" | "no_reply_text" | "no_email" | "not_set_up" | "limit" | "failed" | "uncertain";
export type RespondResult = { status: number; body: Record<string, unknown> };

export interface SupportRow {
  id: string; user_id: string | null; title: string; category: string | null;
  /** The status before this change; undefined in older callers (then no status event is written). */
  status?: string | null;
  /** docs/admin-tickets; null or undefined before that SQL is applied. */
  ticket_number?: string | null;
}
/** One row of public.platform_ticket_events (docs/admin-tickets). */
export interface TicketEvent {
  ticket_id: string; actor_id: string; kind: "reply" | "status"; body: string | null; meta: Record<string, unknown>;
}
export const TICKET_NUMBER = /^BN-[0-9]{6,}$/;
/** "saved": added to the timeline; "not_available": the timeline table is not there yet; "failed": it is, but the write failed. */
export type TimelineResult = "saved" | "not_available" | "failed" | "nothing";
export interface AuditRow {
  admin_id: string; admin_email: string | null; action: string; target_type: string; target_id: string;
  details: Record<string, unknown>; status: string;
}

export interface RespondDeps {
  /** The caller, from their JWT (checked by Supabase Auth); null if the token is not valid. */
  getUser: (token: string) => Promise<{ id: string; email?: string | null } | null>;
  /** The caller's platform roles; null when they could not be read (then refused). */
  roles: (userId: string) => Promise<string[] | null>;
  loadRow: (id: string) => Promise<{ row: SupportRow | null; error?: string }>;
  saveRow: (id: string, patch: { admin_response: string | null; status: Status }) => Promise<{ ok: boolean; code?: string }>;
  /** The requester's own verified account email, or null (none, not verified, or the account is gone). */
  requesterEmail: (userId: string) => Promise<string | null>;
  audit: (row: AuditRow) => Promise<{ ok: boolean; code?: string }>;
  /** Adds timeline events. missing: true when the table does not exist (docs/admin-tickets not applied). Optional. */
  events?: (rows: TicketEvent[]) => Promise<{ ok: boolean; missing?: boolean; code?: string }>;
  mail: () => MailProvider | null;
  /** Reply email counts. Default: one in-memory store per function instance. */
  quota?: QuotaStore;
  now?: () => number;
  log?: (msg: string, extra?: Record<string, unknown>) => void;
}

/** The `aal` claim of a JWT whose signature Supabase Auth has already checked (getUser). Null if unreadable. */
export function tokenAal(token: string): string | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="));
    const aal = (JSON.parse(json) as { aal?: unknown }).aal;
    return typeof aal === "string" ? aal : null;
  } catch {
    return null;
  }
}

/** A short, stable fingerprint of the reply (FNV-1a), so sending the same reply twice makes one email. */
function fingerprint(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

export const FOOTER_LINES = [
  "You can reply to this email and it will reach our support team.",
  `If you did not expect this email, or want to report abuse, email ${ABUSE_ADDRESS}.`,
  `To contact us, use ${SITE_URL}/contact.`,
];

/** The reply email: plain text and simple HTML. Everything the admin or the requester typed is escaped. */
export function replyEmail(title: string, reply: string, ticketNumber?: string | null): { subject: string; text: string; html: string } {
  const t = plainLine(title, 180) || "Your message";
  const ref = typeof ticketNumber === "string" && TICKET_NUMBER.test(ticketNumber) ? ticketNumber : null;
  const refText = ref ? `\nYour reference: ${ref}. Please keep it in the subject if you reply.` : "";
  const text = `Hello,\n\n${reply}\n\nBest regards,\nB2BNEST Support\n\nAbout your message: "${t}"${refText}\n\n--\n${FOOTER_LINES.join("\n")}`;
  const html = `<div style="max-width:600px;margin:0 auto;font-family:Arial,sans-serif;color:#111;">
<p>Hello,</p>
<div style="white-space:normal;">${escapeHtmlMultiline(reply)}</div>
<p>Best regards,<br/>B2BNEST Support</p>
<p style="font-size:13px;color:#555;">About your message: &quot;${escapeHtml(t)}&quot;</p>${ref ? `
<p style="font-size:13px;color:#555;">Your reference: <strong>${ref}</strong>. Please keep it in the subject if you reply.</p>` : ""}
<hr style="margin-top:24px;border:none;border-top:1px solid #eee;"/>
<p style="font-size:12px;color:#777;">${FOOTER_LINES.map(escapeHtml).join("<br/>")}</p>
</div>`;
  return { subject: ref ? `Re: ${t} [${ref}]` : `Re: ${t}`, text, html };
}

const sharedQuota = memoryQuotaStore();

export async function respond(token: string, payload: unknown, deps: RespondDeps): Promise<RespondResult> {
  const log = deps.log ?? ((m: string, x?: Record<string, unknown>) => console.error(m, x ?? {}));
  if (!token) return { status: 401, body: { error: "unauthorized" } };
  const caller = await deps.getUser(token);
  if (!caller) return { status: 401, body: { error: "unauthorized" } };
  if (tokenAal(token) !== "aal2") {
    return { status: 403, body: { error: "mfa_required", message: "Enter your two-step code first, then try again." } };
  }
  const roles = await deps.roles(caller.id);
  if (!roles || !roles.some((r) => r === "admin" || r === "super_admin")) {
    return { status: 403, body: { error: "not_authorized", message: "Only admins can respond to support requests." } };
  }

  const p = (payload ?? {}) as { id?: unknown; response?: unknown; status?: unknown; email?: unknown };
  if (typeof p.id !== "string" || !UUID.test(p.id)) return { status: 400, body: { error: "bad_request", message: "Unknown request." } };
  if (typeof p.status !== "string" || !(STATUSES as readonly string[]).includes(p.status)) {
    return { status: 400, body: { error: "bad_status", message: "Choose open, in progress, completed or closed." } };
  }
  const reply = personalMessage(p.response ?? "", REPLY_MAX);
  if (reply === null) return { status: 400, body: { error: "too_long", message: `Keep the reply to ${REPLY_MAX.toLocaleString("en-GB")} characters.` } };
  const status = p.status as Status;
  const wantsEmail = p.email !== false;

  const loaded = await deps.loadRow(p.id);
  if (loaded.error) { log("admin-support-respond: load failed", { code: loaded.error }); return { status: 502, body: { error: "load_failed" } }; }
  if (!loaded.row) return { status: 404, body: { error: "not_found", message: "This request no longer exists." } };
  const row = loaded.row;

  const saved = await deps.saveRow(row.id, { admin_response: reply || null, status });
  if (!saved.ok) {
    log("admin-support-respond: save failed", { code: saved.code ?? null });
    return { status: 500, body: { error: "save_failed", message: "The reply was not saved. Nothing was emailed." } };
  }

  let email: { sent: boolean; reason?: NotSentReason; code?: string } = { sent: false, reason: "not_requested" };
  if (wantsEmail) email = await sendReply(row, reply, caller.id, deps, log);

  const timeline = await addToTimeline(row, status, reply, email, caller.id, deps, log);

  const audited = await deps.audit({
    admin_id: caller.id, admin_email: caller.email ?? null, action: AUDIT_ACTION, target_type: "feedback_requests", target_id: row.id,
    details: { status, category: row.category, emailed: email.sent, ...(email.reason ? { not_sent: email.reason } : {}) }, status: "success",
  }).catch(() => ({ ok: false, code: "exception" }));
  if (!audited.ok) log("admin-support-respond: audit row not written", { code: audited.code ?? null });

  return { status: 200, body: { saved: true, status, email, audited: audited.ok, timeline } };
}

/** The status change and the customer-facing reply (exactly the text saved and, if sent, emailed). Never throws. */
async function addToTimeline(row: SupportRow, status: Status, reply: string, email: { sent: boolean; reason?: NotSentReason },
  actor: string, deps: RespondDeps, log: NonNullable<RespondDeps["log"]>): Promise<TimelineResult> {
  if (!deps.events) return "not_available";
  const rows: TicketEvent[] = [];
  if (typeof row.status === "string" && row.status !== status) {
    rows.push({ ticket_id: row.id, actor_id: actor, kind: "status", body: null, meta: { from: row.status, to: status } });
  }
  if (reply) {
    rows.push({ ticket_id: row.id, actor_id: actor, kind: "reply", body: reply,
      meta: { emailed: email.sent, ...(email.reason ? { not_sent: email.reason } : {}) } });
  }
  if (rows.length === 0) return "nothing";
  const r = await deps.events(rows).catch(() => ({ ok: false, code: "exception" } as { ok: boolean; missing?: boolean; code?: string }));
  if (r.ok) return "saved";
  if (r.missing) return "not_available";
  log("admin-support-respond: timeline not written", { code: r.code ?? null });
  return "failed";
}

async function sendReply(row: SupportRow, reply: string, adminId: string, deps: RespondDeps, log: NonNullable<RespondDeps["log"]>):
  Promise<{ sent: boolean; reason?: NotSentReason; code?: string }> {
  if (!reply) return { sent: false, reason: "no_reply_text" };
  const to = row.user_id ? await deps.requesterEmail(row.user_id).catch(() => null) : null;
  if (!to) return { sent: false, reason: "no_email" };
  const provider = deps.mail();
  if (!provider) return { sent: false, reason: "not_set_up" };

  const store = deps.quota ?? sharedQuota;
  const quota = await reserveSend({
    store, fallback: store, now: deps.now, log,
    row: { user_id: adminId, kind: QUOTA_KIND, recipient_count: 1, subject_id: row.user_id },
    rules: [
      { name: "admin_hour", kinds: [QUOTA_KIND], windowMs: HOUR_MS, limit: LIMITS.adminHour, fallbackLimit: LIMITS.adminHour, by: { userId: adminId } },
      { name: "admin_day", kinds: [QUOTA_KIND], windowMs: DAY_MS, limit: LIMITS.adminDay, fallbackLimit: LIMITS.adminDay, by: { userId: adminId } },
      { name: "requester_day", kinds: [QUOTA_KIND], windowMs: DAY_MS, limit: LIMITS.requesterDay, fallbackLimit: LIMITS.requesterDay, by: { subjectId: row.user_id ?? undefined } },
    ],
  });
  if (!quota.ok) return { sent: false, reason: "limit", code: quota.rule ?? String(quota.status ?? "") };

  const m = replyEmail(row.title, reply, row.ticket_number);
  const r = await provider.send({
    from: SUPPORT_FROM, to, replyTo: SUPPORT_ADDRESS, subject: m.subject, text: m.text, html: m.html,
    idempotencyKey: `support-reply-${row.id}-${fingerprint(reply)}`,
  });
  log("admin-support-respond: reply email", { status: r.status, code: r.code ?? null });
  if (r.status === "accepted") return { sent: true };
  return { sent: false, reason: r.status === "failed" ? "failed" : "uncertain", ...(r.code ? { code: r.code } : {}) };
}
