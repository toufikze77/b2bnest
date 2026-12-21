// The one way B2BNEST sends email: Resend (docs/cleanup-1). Every sender in supabase/functions goes through here.
// The Microsoft 365 mailbox and Gmail sending were retired, and there is no MAIL_PROVIDER switch: without RESEND_API_KEY a
// sender answers 503 with EMAIL_NOT_SET_UP and sends nothing. It never falls back to anything else.
//
// Honest results:
// - "accepted":  Resend answered with an id. That is not proof of inbox delivery.
// - "failed":    Resend refused before taking the message: nothing was sent.
// - "uncertain": the request left, then the connection broke or no answer came in time: it may or may not have been
//                sent. The Idempotency-Key makes a retry with the SAME key safe within Resend's window (it returns the
//                first email instead of sending a second), but callers still ask people to check first.
//
// Never logged or returned: the API key, the body, the attachment or a full email address. Replies hold an id, an HTTP
// status and Resend's error name only (its error message can repeat the recipient, so it is left out).
import { FROM as RESEND_FROM } from "../send-2fa-email/send.ts";

export type ProviderName = "resend";
export type MailStatus = "accepted" | "failed" | "uncertain";

export interface MailMessage {
  /** Display name and address. Omitted: RESEND_FROM. */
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
  /** The same key within Resend's window never makes a second email. At most 256 characters. */
  idempotencyKey?: string;
}

export interface MailResult {
  status: MailStatus;
  provider: ProviderName;
  /** Resend's email id when accepted. */
  providerId?: string;
  /** Where it stopped: "sent", "timeout", "network" or "response". */
  stage: string;
  /** Short, safe text for the logs and the database: never the key, the body or an email address. */
  reply: string;
  /**
   * "auth" (401/403: key or domain), "invalid" (400/422: recipient or payload), "rate_limited" (429),
   * "idempotency_conflict" (409), "provider_error" (other), "timeout", "network", "no_id".
   */
  code?: string;
  httpStatus?: number;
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

/** What a sender answers (503) when RESEND_API_KEY is missing. Nothing is sent and nothing else is tried. */
export const EMAIL_NOT_SET_UP = "Email sending isn't set up on the server yet. Nothing was sent.";
export const EMAIL_NOT_SET_UP_CODE = "email_not_set_up";

export interface ProviderDeps {
  /** fetch for Resend (tests pass a fake, so nothing reaches the network). */
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/** Resend, or null when RESEND_API_KEY is not set (the caller answers 503 EMAIL_NOT_SET_UP). */
export function providerFromEnv(env: (name: string) => string | undefined, deps: ProviderDeps = {}): MailProvider | null {
  const apiKey = String(env("RESEND_API_KEY") ?? "").trim();
  return apiKey ? resendProvider({ apiKey, fetch: deps.fetch, timeoutMs: deps.timeoutMs }) : null;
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

/** Pause between sends in a batch: Resend's default limit is about 2 requests a second. */
export const BATCH_SEND_GAP_MS = 600;

/** The 503 a sender answers when RESEND_API_KEY is missing: a clear reason, nothing sent, nothing else tried. */
export function emailNotSetUpResponse(headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ success: false, code: EMAIL_NOT_SET_UP_CODE, sent: "not_sent", error: EMAIL_NOT_SET_UP }), {
    status: 503, headers: { "Content-Type": "application/json", ...headers },
  });
}
