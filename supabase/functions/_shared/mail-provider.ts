// One way to send an email, through Resend (default) or the Microsoft 365 SMTP mailbox (fallback), for the three senders
// in docs/resend-mail: send-document-email, trial-email-sender and ai-spend-check. Every other sender is unchanged.
//
// Which provider: the secret MAIL_PROVIDER = "resend" or "smtp". Unset (or anything else), Resend is used when
// RESEND_API_KEY is set, otherwise SMTP. There is NO automatic fallback from one to the other: after an uncertain
// result a second provider could deliver a second copy. Switching back is a secret change only (MAIL_PROVIDER=smtp).
//
// Honest results, the same rules as the SMTP senders have always had:
// - "accepted":  the provider accepted the message (Resend answered with an id; SMTP answered 250 after DATA).
//                That is not proof of inbox delivery.
// - "failed":    the provider refused before taking the message: nothing was sent.
// - "uncertain": the request left, then the connection broke or no answer came in time: it may or may not have been
//                sent. Resend: the Idempotency-Key makes a retry with the SAME key safe within Resend's window (it
//                returns the first email instead of sending a second), but callers still ask people to check first.
//
// Never logged or returned: the API key, the body, the attachment or a full email address. Replies hold an id, an HTTP
// status and Resend's error name only (its error message can repeat the recipient, so it is left out).
import { classifySmtpError, resolveSmtp, sanitizeError, type Mail, type SmtpConfig } from "../workflow-send-email/handler.ts";
import { buildMixedMessage } from "../workflow-send-email/smtp.ts";
import { buildAlternativeMessage } from "../trial-email-sender/mime.ts";
import { FROM as RESEND_FROM } from "../send-2fa-email/send.ts";

export type ProviderName = "resend" | "smtp";
export type MailStatus = "accepted" | "failed" | "uncertain";

export interface MailMessage {
  /** Display name and address. Omitted: the provider's usual sender (Resend: RESEND_FROM; SMTP: SMTP_FROM as today). */
  from?: { name?: string; address: string };
  /** One address, or a few (workflow emails: at most 5) that all go in one email's To line. */
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string;
  /** Extra headers, e.g. List-Unsubscribe. */
  headers?: Record<string, string>;
  attachments?: { filename: string; contentType: string; bytes: Uint8Array }[];
  /** Resend only: the same key within Resend's window never makes a second email. At most 256 characters. */
  idempotencyKey?: string;
}

export interface MailResult {
  status: MailStatus;
  provider: ProviderName;
  /** Resend's email id when accepted. */
  providerId?: string;
  /** Where it stopped: "sent", "timeout", "network", "response", or an SMTP stage such as "auth" or "data_end". */
  stage: string;
  /** Short, safe text for the logs and the database: never the key, the body or an email address. */
  reply: string;
  /**
   * Resend: "auth" (401/403: key or domain), "invalid" (400/422: recipient or payload), "rate_limited" (429),
   * "idempotency_conflict" (409), "provider_error" (other), "timeout", "network", "no_id". SMTP: classifySmtpError's code.
   */
  code?: string;
  httpStatus?: number;
  /** SMTP only: the original error, so a caller's existing describeFailure() keeps working. */
  error?: unknown;
}

export interface MailProvider {
  name: ProviderName;
  /** The address part of the sender this provider uses by default. */
  fromAddress: string;
  send(message: MailMessage): Promise<MailResult>;
}

/** 25 seconds (it was 20 for the document emails): after that the result is "uncertain". */
export const MAIL_TIMEOUT_MS = 25_000;
export const RESEND_URL = "https://api.resend.com/emails";
/** The verified b2bnest.online sender that send-2fa-email uses: "B2BNEST <notifications@b2bnest.online>". */
export { RESEND_FROM };
export const addressOf = (s: string) => (s.match(/<([^>]+)>/)?.[1] ?? s).trim();
export const RESEND_FROM_ADDRESS = addressOf(RESEND_FROM);
const RESEND_FROM_NAME = (RESEND_FROM.match(/^\s*"?([^"<]*?)"?\s*</)?.[1] ?? "").trim();

/** MAIL_PROVIDER, else Resend when RESEND_API_KEY is set, else SMTP. */
export function chooseProvider(env: (name: string) => string | undefined): ProviderName {
  const v = String(env("MAIL_PROVIDER") ?? "").trim().toLowerCase();
  if (v === "resend" || v === "smtp") return v;
  return env("RESEND_API_KEY") ? "resend" : "smtp";
}

export type SmtpSend = (cfg: SmtpConfig, mail: Mail, raw?: string) => Promise<{ reply: string }>;
export interface ProviderDeps {
  /** fetch for Resend (tests pass a fake, so nothing reaches the network). */
  fetch?: typeof fetch;
  /** sendSmtp for SMTP (tests pass a fake). */
  smtpSend: SmtpSend;
  timeoutMs?: number;
}

/**
 * The provider the settings choose, or null when that provider is not set up (Resend without RESEND_API_KEY, or SMTP
 * without the Microsoft 365 SMTP_* settings: the retired app-password fallback is gone). Never falls back to the other one.
 */
export function providerFromEnv(env: (name: string) => string | undefined, deps: ProviderDeps): MailProvider | null {
  if (chooseProvider(env) === "resend") {
    const apiKey = env("RESEND_API_KEY");
    return apiKey ? resendProvider({ apiKey, fetch: deps.fetch, timeoutMs: deps.timeoutMs }) : null;
  }
  const cfg = resolveSmtp(env);
  if (!cfg || cfg.provider !== "smtp") return null;
  return smtpProvider({ cfg, send: deps.smtpSend, timeoutMs: deps.timeoutMs });
}

const b64 = (bytes: Uint8Array) => {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").trim();
/** Header-safe display name: no line breaks, quotes, angle brackets or backslashes. */
const safeName = (s: string) => s.replace(/[\r\n<>"\\]+/g, " ").replace(/\s+/g, " ").trim();
const safeErrorName = (v: unknown) => (typeof v === "string" && /^[a-z_]{1,40}$/.test(v) ? v : "error");

/** Resend through its HTTP API (fetch, so the Idempotency-Key header can be sent; npm:resend@2.0.0 has no option for it). */
export function resendProvider(o: { apiKey: string; fetch?: typeof fetch; timeoutMs?: number; url?: string }): MailProvider {
  const doFetch = o.fetch ?? fetch;
  const ms = o.timeoutMs ?? MAIL_TIMEOUT_MS;
  return {
    name: "resend",
    fromAddress: RESEND_FROM_ADDRESS,
    async send(m) {
      const name = m.from ? safeName(m.from.name ?? "") : RESEND_FROM_NAME;
      const address = m.from ? m.from.address : RESEND_FROM_ADDRESS;
      const body: Record<string, unknown> = {
        from: name ? `"${name}" <${address}>` : address,
        to: Array.isArray(m.to) ? m.to : [m.to],
        subject: oneLine(m.subject),
        ...(m.html !== undefined ? { html: m.html } : {}),
        ...(m.text !== undefined ? { text: m.text } : {}),
        ...(m.replyTo ? { reply_to: m.replyTo } : {}),
        ...(m.headers && Object.keys(m.headers).length
          ? { headers: Object.fromEntries(Object.entries(m.headers).map(([k, v]) => [k, oneLine(v)])) } : {}),
        ...(m.attachments?.length
          ? { attachments: m.attachments.map((a) => ({ filename: oneLine(a.filename), content: b64(a.bytes), content_type: a.contentType })) } : {}),
      };
      const headers: Record<string, string> = { Authorization: `Bearer ${o.apiKey}`, "Content-Type": "application/json" };
      if (m.idempotencyKey) headers["Idempotency-Key"] = m.idempotencyKey.slice(0, 256);

      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), ms);
      let res: Response;
      let data: Record<string, unknown> | null = null;
      try {
        res = await doFetch(o.url ?? RESEND_URL, { method: "POST", headers, body: JSON.stringify(body), signal: ctl.signal });
        try { const j = await res.json(); data = j && typeof j === "object" ? (j as Record<string, unknown>) : null; } catch { data = null; }
      } catch (_e) {
        // The request may have reached Resend: uncertain, never "nothing was sent".
        const timedOut = ctl.signal.aborted;
        return {
          status: "uncertain", provider: "resend", stage: timedOut ? "timeout" : "network", code: timedOut ? "timeout" : "network",
          reply: timedOut ? "resend: no answer in time" : "resend: connection lost",
        };
      } finally { clearTimeout(timer); }

      if (res.ok) {
        const id = typeof data?.id === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(data.id) ? data.id : null;
        return id
          ? { status: "accepted", provider: "resend", providerId: id, stage: "sent", reply: `resend:${id}`, httpStatus: res.status }
          : { status: "uncertain", provider: "resend", stage: "response", code: "no_id", reply: `resend:${res.status} no id`, httpStatus: res.status };
      }
      const s = res.status;
      const errName = safeErrorName(data?.name);
      const reply = `resend:${s} ${errName}`;
      // 409: this Idempotency-Key was already used (a send in progress, or one with different content): the first one
      // may have been sent, so this is "uncertain", never "nothing was sent".
      if (s === 409) return { status: "uncertain", provider: "resend", stage: "response", code: "idempotency_conflict", reply, httpStatus: s };
      const code = s === 401 || s === 403 ? "auth" : s === 400 || s === 422 ? "invalid" : s === 429 ? "rate_limited" : "provider_error";
      return { status: "failed", provider: "resend", stage: "response", code, reply, httpStatus: s };
    },
  };
}

/** Same display-name encoding as send-document-email has always used for SMTP. */
const encodeName = (s: string) => {
  if (/^[\x20-\x7e]*$/.test(s)) return `"${s}"`;
  const bytes = new TextEncoder().encode(s); let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return `=?UTF-8?B?${btoa(bin)}?=`;
};

/**
 * The Microsoft 365 mailbox, through the existing SMTP code unchanged. The message format is the one each sender used:
 * an attachment → buildMixedMessage (document emails); text + HTML → buildAlternativeMessage with List-Unsubscribe
 * (trial emails); otherwise buildMessage (the spend alert's plain text).
 */
export function smtpProvider(o: { cfg: SmtpConfig; send: SmtpSend; timeoutMs?: number }): MailProvider {
  const { cfg } = o;
  const ms = o.timeoutMs ?? MAIL_TIMEOUT_MS;
  return {
    name: "smtp",
    fromAddress: addressOf(cfg.from),
    async send(m) {
      const toList = Array.isArray(m.to) ? m.to : [m.to];
      const toLine = toList.join(", ");
      const fromHeader = m.from ? (m.from.name ? `${encodeName(safeName(m.from.name))} <${m.from.address}>` : m.from.address) : cfg.from;
      let raw: string | undefined;
      const att = m.attachments?.[0];
      if (att) {
        raw = buildMixedMessage({
          from: fromHeader, to: toLine, ...(m.replyTo ? { replyTo: m.replyTo } : {}), subject: m.subject,
          text: m.text ?? "", html: m.html ?? "", attachment: { filename: att.filename, contentType: att.contentType, bytes: att.bytes },
        });
      } else if (m.text !== undefined && m.html !== undefined) {
        const lu = m.headers?.["List-Unsubscribe"];
        raw = buildAlternativeMessage({
          from: fromHeader, to: toLine, subject: m.subject, text: m.text, html: m.html, ...(m.replyTo ? { replyTo: m.replyTo } : {}),
          ...(lu ? { listUnsubscribe: lu.replace(/^<|>$/g, "") } : {}),
        });
      }
      // Without a prebuilt message, sendSmtp builds buildMessage(mail) itself, exactly as before.
      // A Reply-To only when the caller passes one (workflow and share emails); the other senders never do.
      const mail: Mail = { from: fromHeader, to: toList, subject: m.subject, ...(raw ? {} : { content: m.text, ...(m.html !== undefined ? { html: m.html } : {}), ...(m.replyTo ? { replyTo: m.replyTo } : {}) }) };

      let timer: number | undefined;
      try {
        const r = await Promise.race([
          o.send(cfg, mail, raw),
          new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error("__timeout__")), ms) as unknown as number; }),
        ]);
        return { status: "accepted", provider: "smtp", stage: "sent", reply: r.reply };
      } catch (e) {
        if (e instanceof Error && e.message === "__timeout__")
          return { status: "uncertain", provider: "smtp", stage: "timeout", code: "timeout", reply: "No answer from the mail server in time" };
        const err = e as { stage?: string; afterData?: boolean };
        const c = classifySmtpError(e);
        const uncertain = err?.afterData === true || c.sent === "unknown";
        return {
          status: uncertain ? "uncertain" : "failed", provider: "smtp", stage: typeof err?.stage === "string" ? err.stage : "unknown",
          code: c.code, reply: sanitizeError(e, cfg), error: e,
        };
      } finally { clearTimeout(timer); }
    },
  };
}

/** Pause between sends in a batch: Resend's default limit is about 2 requests a second. */
export const BATCH_SEND_GAP_MS = 600;
