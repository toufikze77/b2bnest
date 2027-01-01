// The workflow email step's request handling (Workflow Studio → "Send an email"). Dependencies are injected so tests
// never contact a real mail server. Shared mail helpers stay in handler.ts, which the email senders also import.
import { renderTemplate } from "../_shared/placeholders.ts";
import { NO_REPLY_ADDRESS, replyToAddress } from "../_shared/reply-to.ts";
import { COMPANY_TRIAL_ENDED_MESSAGE, SUSPENDED_MESSAGE, TRIAL_ENDED_MESSAGE } from "../_shared/access.ts";
import {
  WORKFLOW_PLAN_CHECK_FAILED, WORKFLOWS_NOT_INCLUDED_COMPANY_MESSAGE, WORKFLOWS_NOT_INCLUDED_MESSAGE, workflowAccess, WorkflowAccessInput,
} from "../_shared/workflow-access.ts";
import { corsHeaders, Deps as BaseDeps, redactEmails, sanitizeError, UNKNOWN_STATUS } from "./handler.ts";
import { EMAIL_NOT_SET_UP, EMAIL_NOT_SET_UP_CODE, type MailProvider, type MailResult } from "../_shared/mail-provider.ts";
import { DAILY_LIMITS, MAX_RECIPIENTS } from "../_shared/workflow-email-limits.ts";

export { DAILY_LIMITS, MAX_RECIPIENTS };
import {
  abuseFooter, DAY_MS, envLimit, LIMIT_UNAVAILABLE_MESSAGE, plainLine, QuotaRule, QuotaStore, reserveSend,
} from "../_shared/email-quota.ts";

export interface Deps extends BaseDeps {
  /** Resend (_shared/mail-provider.ts). null = RESEND_API_KEY is not set: 503, nothing sent. */
  mail: () => MailProvider | null;
  /** Daily counts (public.email_send_log, service role), and the in-memory stand-in while that table is missing. */
  quota: QuotaStore;
  quotaFallback: QuotaStore;
  /** The caller's company (first active membership), for the per-company limit. null = no company. */
  companyOf?: (userId: string) => Promise<string | null>;
  /** The caller's name from their profile, for the footer. */
  senderName?: (userId: string) => Promise<string | null>;
  /** The company's name, for the footer ("Sent by Sam of Acme Ltd using B2BNEST"). */
  companyName?: (orgId: string) => Promise<string | null>;
  /**
   * docs/security-3 (C5): which of these addresses (lower case) the caller may email: their own address, an active
   * member of their company, or a CRM contact saved by them or by an active member of their company. A throw refuses
   * (nothing sent). The owner can lift this with the secret WORKFLOW_EMAIL_ANY_RECIPIENT=true.
   */
  allowedRecipients: (userId: string, orgId: string | null, emails: string[]) => Promise<Set<string>>;
  now?: () => number;
  /**
   * The caller's row of public._access_state_for(uid), read with the service role (Phase 19). Workflows are included
   * on the trial, for owners/master accounts and on Business or Scale (_shared/workflow-access.ts). Required: there is
   * no way to skip the check, and a failed lookup refuses (nothing sent).
   */
  accessState: (userId: string) => Promise<WorkflowAccessInput | null>;
  /** false = this user has sent too many emails in the last minute. Omitted = no limit (tests). */
  rateLimit?: (userId: string) => boolean;
  /** Writes one public.workflow_run_logs row (service role). Best effort: a failure never changes the send result. */
  logRun?: (row: RunLogRow) => Promise<void>;
}

/** What Run history stores per email step: counts and the server's own reason. Never addresses or message text. */
export interface RunLogRow {
  user_id: string; workflow_id: string | null; run_id: string; step_index: number; step: "email.send";
  status: "ok" | "error" | "unknown" | "skipped"; provider: string;
  request_summary: { recipients: number; subject_length: number; body_length: number; placeholders: number };
  response_summary: { code: string; message: string };
}

/** Per-instance limiter (best effort, like workflow-execute's): `limit` sends per user per window. */
export function memoryRateLimit(limit = 30, windowMs = 60_000, now = () => Date.now()) {
  const bucket = new Map<string, { count: number; reset: number }>();
  return (userId: string) => {
    const t = now(); const b = bucket.get(userId);
    if (!b || b.reset < t) { bucket.set(userId, { count: 1, reset: t + windowMs }); return true; }
    if (b.count >= limit) return false;
    b.count++; return true;
  };
}

export const RATE_LIMITED = "You've sent a lot of emails in the last minute. Nothing was sent. Wait a minute, then try again.";

// docs/security-2: workflow emails go from B2BNEST's own address, so they are limited, switched by a secret, and only
// for people whose email address is verified.
export const DISABLED_MESSAGE = "Workflow emails are switched off at the moment. Nothing was sent.";
export const NOT_VERIFIED_MESSAGE =
  "Verify your account email address before sending workflow emails. Nothing was sent.";
export const DAILY_LIMIT_MESSAGE =
  "You have reached today's limit for workflow emails. Nothing was sent. The limit resets over the next 24 hours.";
export const RECIPIENT_NOT_ALLOWED_MESSAGE =
  "Workflow emails can go only to you, people in your company, or contacts saved in your CRM. Add the address to your CRM contacts, then try again. Nothing was sent.";
export const RECIPIENT_CHECK_FAILED_MESSAGE = "We couldn't check the recipients just now. Nothing was sent. Try again in a minute.";
export const COMPANY_LIMIT_MESSAGE =
  "Your company has reached today's limit for workflow emails. Nothing was sent. The limit resets over the next 24 hours.";
export type LimitTier = keyof typeof DAILY_LIMITS;

/** The limit tier from the caller's access row: trial, Business ('professional'), Scale ('enterprise') or owner (Scale). */
export function limitTier(row: WorkflowAccessInput | null | undefined): LimitTier {
  if (row?.state === "trial") return "trial";
  if (row?.state === "owner") return "scale";
  return String(row?.plan_key ?? "").trim().toLowerCase() === "enterprise" ? "scale" : "business";
}

export function workflowRules(env: (n: string) => string | undefined, tier: LimitTier, userId: string, orgId: string | null): QuotaRule[] {
  const secret = { trial: "WORKFLOW_EMAIL_DAILY_LIMIT_TRIAL", business: "WORKFLOW_EMAIL_DAILY_LIMIT_BUSINESS", scale: "WORKFLOW_EMAIL_DAILY_LIMIT_SCALE" }[tier];
  const limit = envLimit(env, secret, DAILY_LIMITS[tier]);
  const kinds = ["workflow_email"];
  return [
    { name: "workflow_daily", kinds, windowMs: DAY_MS, limit, fallbackLimit: 10, by: { userId } },
    ...(orgId ? [{ name: "workflow_company_daily", kinds, windowMs: DAY_MS, limit, fallbackLimit: 20, by: { organizationId: orgId } }] : []),
  ];
}

/** A provider result as the response the Studio shows: never "Nothing was sent" unless that is certain. */
function describeResult(r: MailResult): { status: number; code: string; sent: "not_sent" | "unknown"; error: string } {
  if (r.status === "uncertain" && r.stage === "timeout") return { status: 504, code: "timeout", sent: "unknown", error: UNKNOWN_STATUS };
  if (r.status === "uncertain") return { status: 502, code: "provider_error", sent: "unknown", error: UNKNOWN_STATUS };
  if (r.code === "auth") return { status: 502, code: "provider_auth_rejected", sent: "not_sent", error: "The email provider rejected B2BNEST's sending account. Nothing was sent." };
  if (r.code === "invalid") return { status: 502, code: "provider_rejected", sent: "not_sent", error: "The email provider refused the message. Check the addresses. Nothing was sent." };
  if (r.code === "rate_limited") return { status: 502, code: "provider_temporary", sent: "not_sent", error: "The email provider is busy. Nothing was sent; try again later." };
  return { status: 502, code: "provider_error", sent: "not_sent", error: "The email provider refused the message. Nothing was sent." };
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...corsHeaders } });

export function makeHandler(deps: Deps) {
  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

    const auth = req.headers.get("Authorization");
    if (!auth?.startsWith("Bearer ")) return json(401, { success: false, error: "Please sign in again." });
    const user = await deps.getUser(auth.slice(7).trim()).catch(() => null);
    if (!user) return json(401, { success: false, error: "Please sign in again." });

    let body: {
      to?: unknown; subject?: unknown; body?: unknown; html?: unknown; probe?: unknown;
      template?: { subject?: unknown; body?: unknown }; values?: unknown; runId?: unknown; stepIndex?: unknown; workflowId?: unknown;
    };
    try { body = await req.json(); } catch { return json(400, { success: false, error: "Invalid request." }); }

    // Connection check for platform admins: says whether Resend is set up. Never sends mail.
    if (body.probe === true) {
      const admin = deps.isSuperAdmin ? await deps.isSuperAdmin(user.id).catch(() => false) : false;
      if (!admin) return json(403, { success: false, error: "Only platform admins can run the connection check." });
      // Resend has no sign-in to test without sending: report whether it is set up, and never send.
      if (!deps.mail()) return json(503, { success: false, code: EMAIL_NOT_SET_UP_CODE, sent: false, error: EMAIL_NOT_SET_UP });
      return json(200, { success: true, provider: "resend", sent: false,
        probe: { ok: true, stage: "configured", host: "api.resend.com", port: 443, reply: "Resend is set up. No test email was sent." } });
    }

    const to = (Array.isArray(body.to) ? body.to : String(body.to ?? "").split(","))
      .map((r) => String(r).trim()).filter(Boolean);
    const subject = String(body.subject ?? "").trim(), text = String(body.body ?? "");

    // Run history (Workflow Studio): one row per email step, written only when the call names a run.
    const runId = typeof body.runId === "string" && UUID.test(body.runId) ? body.runId : null;
    const stepIndex = Number.isInteger(body.stepIndex) && (body.stepIndex as number) >= 0 && (body.stepIndex as number) < 10 ? body.stepIndex as number : 0;
    const workflowId = typeof body.workflowId === "string" && UUID.test(body.workflowId) ? body.workflowId : null;
    let summary = { recipients: to.length, subject_length: subject.length, body_length: text.length, placeholders: 0 };
    const respond = async (status: number, payload: Record<string, unknown>, log: RunLogRow["status"], provider = "none") => {
      if (runId && deps.logRun) {
        const message = redactEmails(String(payload.error ?? payload.message ?? "")).slice(0, 300);
        await deps.logRun({
          user_id: user.id, workflow_id: workflowId, run_id: runId, step_index: stepIndex, step: "email.send", status: log, provider,
          request_summary: summary, response_summary: { code: String(payload.code ?? payload.status ?? ""), message },
        }).catch((e) => console.error("workflow-send-email: run log not written", { error: sanitizeError(e) }));
      }
      return json(status, payload);
    };

    // Phase 19: Workflow Studio is a Business and Scale feature (plus the trial and owners). This is the real gate: the
    // plan is read on the server from the caller's account, never from the request. Refused or unchecked = nothing sent,
    // recorded in Run history as skipped.
    // Kill switch: anything but "true" refuses (docs/security-2). Recorded in Run history as skipped.
    if (String(deps.env("WORKFLOW_EMAIL_ENABLED") ?? "").trim() !== "true") {
      return respond(503, { success: false, code: "disabled", sent: "not_sent", error: DISABLED_MESSAGE }, "skipped");
    }

    let accessRow: WorkflowAccessInput | null = null;
    const access = await deps.accessState(user.id).then((r) => { accessRow = r; return workflowAccess(r); }, (e) => {
      console.error("workflow-send-email: plan check failed", { error: sanitizeError(e) });
      return null;
    });
    if (!access || !access.included) {
      const skip = (status: number, code: string, error: string) =>
        respond(status, { success: false, code, sent: "not_sent", error }, "skipped");
      if (!access || access.reason === "unknown_state") return skip(503, "plan_check_failed", WORKFLOW_PLAN_CHECK_FAILED);
      if (access.reason === "suspended") return skip(403, "account_suspended", SUSPENDED_MESSAGE);
      if (access.reason === "trial_ended") return skip(402, "trial_ended", access.via === "company" ? COMPANY_TRIAL_ENDED_MESSAGE : TRIAL_ENDED_MESSAGE);
      if (access.reason === "unknown_plan") console.error("workflow-send-email: unknown plan key, workflows refused (fail closed)");
      return skip(403, "plan_not_included", access.via === "company" ? WORKFLOWS_NOT_INCLUDED_COMPANY_MESSAGE : WORKFLOWS_NOT_INCLUDED_MESSAGE);
    }

    if (deps.rateLimit && !deps.rateLimit(user.id)) {
      return json(429, { success: false, code: "rate_limited", sent: "not_sent", error: RATE_LIMITED });
    }

    if (!to.length || !subject || !text.trim()) return respond(400, { success: false, code: "invalid_request", sent: "not_sent", error: "To, subject and message are required." }, "error");
    if (to.length > MAX_RECIPIENTS || !to.every((r) => EMAIL.test(r))) return respond(400, { success: false, code: "invalid_request", sent: "not_sent", error: `Check the email addresses (up to ${MAX_RECIPIENTS}).` }, "error");

    // Placeholders are filled HERE with the same function the preview uses (_shared/placeholders.ts). With a template,
    // the subject and message sent must equal the preview the user confirmed; without one, any {{...}} is refused.
    const tpl = body.template && typeof body.template === "object"
      ? { subject: String(body.template.subject ?? ""), body: String(body.template.body ?? "") }
      : { subject, body: text };
    const values = body.values && typeof body.values === "object" && !Array.isArray(body.values) ? body.values as Record<string, string> : {};
    // docs/security-3 (C5): workflow emails are plain text only. The Studio never asks for HTML; a request that does is
    // sent as text, so no caller-written markup reaches a recipient.
    const rendered = renderTemplate(tpl, values);
    summary = { ...summary, placeholders: rendered.used.length };
    if (!rendered.ok) {
      const errors = "errors" in rendered ? rendered.errors : [];
      return respond(400, { success: false, code: "invalid_details", sent: "not_sent", error: `${errors.join(" ")} Nothing was sent.`, errors: errors }, "error");
    }
    if (body.template && (rendered.subject !== subject || rendered.body !== text)) {
      return respond(409, { success: false, code: "preview_mismatch", sent: "not_sent", error: "The email changed after the preview. Nothing was sent. Check the preview and run it again." }, "error");
    }

    const provider = deps.mail();
    if (!provider) return respond(503, { success: false, code: EMAIL_NOT_SET_UP_CODE, sent: "not_sent", error: EMAIL_NOT_SET_UP }, "error");

    // Replies go to the sender's own verified account email (from the auth server, never the request body). The From
    // address stays B2BNEST's. Since docs/security-2 a verified, safe address is required to send at all.
    const replyTo = replyToAddress(user);
    if (!replyTo) return respond(403, { success: false, code: "email_not_verified", sent: "not_sent", error: NOT_VERIFIED_MESSAGE, replyNote: NO_REPLY_ADDRESS }, "skipped");

    const orgId = deps.companyOf ? await deps.companyOf(user.id).catch(() => null) : null;

    // Recipients: the caller, their company's people, or their company's CRM contacts (checked before any count).
    if (String(deps.env("WORKFLOW_EMAIL_ANY_RECIPIENT") ?? "").trim() !== "true") {
      const wanted = to.map((r) => r.toLowerCase());
      let allowed: Set<string>;
      try { allowed = await deps.allowedRecipients(user.id, orgId, wanted); } catch (e) {
        console.error("workflow-send-email: recipient check failed", { error: sanitizeError(e) });
        return respond(503, { success: false, code: "recipient_check_failed", sent: "not_sent", error: RECIPIENT_CHECK_FAILED_MESSAGE }, "skipped");
      }
      const blocked = wanted.filter((r) => !allowed.has(r));
      if (blocked.length) {
        return respond(403, { success: false, code: "recipient_not_allowed", sent: "not_sent", error: RECIPIENT_NOT_ALLOWED_MESSAGE, blocked: blocked.length }, "skipped");
      }
    }

    // Daily limits per person and per company, counted per recipient, kept in public.email_send_log.
    const quota = await reserveSend({
      store: deps.quota, fallback: deps.quotaFallback, now: deps.now,
      rules: workflowRules(deps.env, limitTier(accessRow), user.id, orgId),
      row: { user_id: user.id, kind: "workflow_email", recipient_count: to.length, organization_id: orgId },
    });
    if (!quota.ok) {
      if (quota.status === 503) return respond(503, { success: false, code: "limit_unavailable", sent: "not_sent", error: LIMIT_UNAVAILABLE_MESSAGE }, "skipped");
      const company = quota.rule === "workflow_company_daily";
      return respond(429, { success: false, code: quota.rule, sent: "not_sent", error: company ? COMPANY_LIMIT_MESSAGE : DAILY_LIMIT_MESSAGE }, "skipped");
    }

    // Every workflow email says who sent it, that B2BNEST sent it for them, and where to report abuse.
    // docs/security-3 (C5): the footer also names the sending company.
    const person = plainLine(deps.senderName ? await deps.senderName(user.id).catch(() => null) : null, 60) || replyTo;
    const company = orgId && deps.companyName ? plainLine(await deps.companyName(orgId).catch(() => null), 60) : "";
    const footer = abuseFooter(company ? `${person} of ${company}` : person);
    const result = await provider.send({ to, subject: rendered.subject, replyTo, text: rendered.body + footer.text });

    if (result.status !== "accepted") {
      const d = describeResult(result);
      console.error("workflow-send-email: provider error", {
        provider: result.provider, stage: result.stage, code: d.code, sent: d.sent, reply: redactEmails(result.reply).slice(0, 200),
      });
      return respond(d.status, { success: false, code: d.code, sent: d.sent, error: d.error }, d.sent === "unknown" ? "unknown" : "error", result.provider);
    }

    console.log("workflow-send-email: accepted", { provider: result.provider, recipients: to.length });
    return respond(200, { success: true, status: "accepted", message: "Accepted by the email provider. Inbox delivery isn't confirmed.", replyTo }, "ok", result.provider);
  };
}
