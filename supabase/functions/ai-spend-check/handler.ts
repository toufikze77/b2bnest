// AI spend check (docs/leads-ai-spend), run every 30 minutes by pg_cron (schedule.sql). Only the x-ai-spend-cron-secret
// header opens it (the Vault secret pattern of the calendar sync jobs; constant-time comparison); a person's sign-in
// never does. Dependencies are injected so tests never touch the database or a mail server.
//
// 1. ai_spend_alert_due: the highest level this month has reached that has not been emailed, claimed for this run.
// 2. Send ONE email to the alert address, through Resend, or the Microsoft 365 SMTP mailbox when MAIL_PROVIDER=smtp
//    (docs/resend-mail). The Idempotency-Key "ai-spend-<month>-<level>" stops a retry from making a second email
//    within Resend's window.
// 3. ai_spend_alert_finish: sent only when the provider accepted it; otherwise "failed" with a short code, and the
//    next run tries again. The admin banner does not depend on any of this: it reads the spend directly.
// Logs hold the level and reason codes only: never the address, the amounts per person, or the mail server's reply.
import { cronSecretOk } from "../google-calendar-sync/secret.ts";
import { alertEmail, type AlertLevel, type Spend } from "./email.ts";
import type { MailMessage, MailResult } from "../_shared/mail-provider.ts";

export const CRON_HEADER = "x-ai-spend-cron-secret";

export interface Due { due: { month: string; level: AlertLevel; to: string } | null; spend: Spend & { level: string }; reason?: string }

export interface Deps {
  /** AI_SPEND_CRON_SECRET (at least 32 characters, or every call is refused). */
  cronSecret: string | undefined;
  due: () => Promise<Due>;
  finish: (month: string, level: AlertLevel, ok: boolean, error: string | null) => Promise<void>;
  /**
   * Sends through the chosen provider. A provider that is not set up answers status "failed" with code
   * "not_configured" (index.ts); a throw counts as a failed send.
   */
  send: (mail: MailMessage) => Promise<MailResult>;
  log?: (event: string, meta?: Record<string, unknown>) => void;
}

/** The code stored in ai_spend_alerts.last_error (^[a-z0-9_]{1,60}$): never the provider's reply, which can hold the address. */
export function errorCode(r: MailResult): string {
  if (r.code === "not_configured") return r.provider === "smtp" ? "smtp_not_configured" : "resend_not_configured";
  if (r.status === "uncertain") return "send_uncertain";
  if (r.code === "rate_limited") return "rate_limited";
  if (r.provider === "resend" && r.code === "auth") return "resend_auth_rejected";
  return "send_failed";
}

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export function makeHandler(deps: Deps) {
  const log = deps.log ?? ((e, m) => console.log(`ai-spend-check: ${e}`, m ?? {}));
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
    if (!cronSecretOk(req.headers.get(CRON_HEADER), deps.cronSecret)) return json(401, { error: "Unauthorized" });

    let d: Due;
    try { d = await deps.due(); } catch { log("error", { reason: "due" }); return json(500, { error: "check_failed" }); }
    if (!d.due) {
      log("checked", { level: d.spend?.level ?? null, sent: false, reason: d.reason ?? null });
      return json(200, { checked: true, level: d.spend?.level ?? null, sent: false, reason: d.reason ?? null });
    }

    const { month, level, to } = d.due;
    const mail = alertEmail(d.spend, level);
    let error: string | null = null;
    try {
      const r = await deps.send({ to, subject: mail.subject, text: mail.text, idempotencyKey: `ai-spend-${month}-${level}` });
      if (r.status !== "accepted") error = errorCode(r);
    } catch {
      error = "send_failed";
    }
    // Recorded either way. If this write fails after a successful send, the claim lapses in 5 minutes and the next run
    // could send again: one retry here keeps that rare.
    for (let i = 0; i < 2; i++) {
      try { await deps.finish(month, level, error === null, error); break; } catch { if (i === 1) log("error", { reason: "finish" }); }
    }
    log("checked", { level, sent: error === null, reason: error });
    return json(200, { checked: true, level, sent: error === null, reason: error });
  };
}
