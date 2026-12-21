// Trial emails sender (Phase 13). Same pattern as onboarding-email-sender: service-role callers only; claims a bounded
// batch from public.trial_email_claim (which re-checks every rule and returns nothing while
// public.trial_email_settings.enabled is false); reports each outcome with public.trial_email_finish.
// Transport (docs/resend-mail): Resend by default, or the Microsoft 365 SMTP_* mailbox when MAIL_PROVIDER=smtp; never
// both for one email. A refusal before the message was taken is "failed" (retried later by the database with backoff;
// Resend's 429 "too many requests" is one of these, so the row is NOT marked sent); a lost connection or no answer
// after the request left is "uncertain" and is never resent automatically. A row is marked sent only after the
// provider accepted it. Emails go one at a time with a short pause: Resend's default limit is about 2 a second.
import { renderTrialEmail, type TrialEmailKind } from "../_shared/trial-emails.ts";
import { BATCH_SEND_GAP_MS, type MailMessage, type MailResult } from "../_shared/mail-provider.ts";

export type Claimed = { id: string; kind: TrialEmailKind; recipient_email: string; first_name: string | null; trial_ends_at: string;
  days_left: number; unsubscribe_token: string; attempts: number };
export type Outcome = "accepted_by_provider" | "failed" | "uncertain" | "cancelled";
export type Deps = {
  isServiceCall: (h: string | null) => boolean;
  claim: (n: number) => Promise<Claimed[]>;
  finish: (id: string, o: Outcome, reply: string) => Promise<void>;
  /** Sends one email through the chosen provider (index.ts: providerFromEnv). Never throws for a provider answer. */
  send: (mail: MailMessage) => Promise<MailResult>;
  /** Pause between emails (tests pass a no-op). */
  sleep?: (ms: number) => Promise<void>;
};

export const BATCH = 20;
/** Extra pause after Resend says "too many requests" (429). */
export const RATE_LIMIT_PAUSE_MS = 1500;
const KINDS: TrialEmailKind[] = ["ending_soon", "ended", "follow_up"];
const scrub = (s: string) => s.replace(/[^\s@<>]+@[^\s@<>]+/g, "[email]").slice(0, 300);

export const makeHandler = (d: Deps) => async (req: Request): Promise<Response> => {
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
  if (!d.isServiceCall(req.headers.get("Authorization"))) return json({ error: "Unauthorized" }, 401);
  const rows = await d.claim(BATCH);
  const r = { accepted: 0, failed: 0, uncertain: 0, cancelled: 0 };
  const sleep = d.sleep ?? ((ms: number) => new Promise<void>((res) => setTimeout(res, ms)));
  let sentBefore = false;
  for (const c of rows) {
    if (!KINDS.includes(c.kind) || !c.recipient_email || !/^[0-9a-f]{64}$/.test(c.unsubscribe_token ?? "")) {
      await d.finish(c.id, "cancelled", "cannot build this email"); r.cancelled++; continue;
    }
    const mail = renderTrialEmail({ kind: c.kind, to: c.recipient_email, firstName: c.first_name, trialEndsAt: c.trial_ends_at,
      daysLeft: c.days_left, unsubscribeToken: c.unsubscribe_token });
    if (sentBefore) await sleep(BATCH_SEND_GAP_MS);
    sentBefore = true;
    let res: MailResult;
    try {
      res = await d.send({
        to: c.recipient_email, subject: mail.subject, text: mail.text, html: mail.html,
        headers: { "List-Unsubscribe": `<${mail.unsubscribeUrl}>` },
        // One key per row and attempt: a repeat of this exact request within Resend's window cannot make a second email.
        idempotencyKey: `trial-${c.id}-${c.attempts}`,
      });
    } catch (e) {
      res = { status: "uncertain", provider: "smtp", stage: "unknown", reply: String((e as Error)?.message ?? e) }; // never resent automatically
    }
    if (res.status === "accepted") { await d.finish(c.id, "accepted_by_provider", scrub(res.reply)); r.accepted++; continue; }
    if (res.status === "failed") {
      await d.finish(c.id, "failed", scrub(res.reply)); r.failed++; // retried later by the database, with backoff
      if (res.code === "rate_limited") await sleep(RATE_LIMIT_PAUSE_MS);
      continue;
    }
    await d.finish(c.id, "uncertain", scrub(res.reply)); r.uncertain++;
  }
  return json({ status: "ran", claimed: rows.length, ...r });
};
