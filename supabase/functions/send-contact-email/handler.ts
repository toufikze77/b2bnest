// The signed-in contact form (docs/security-2). Dependencies are injected so the tests never send email.
//
// Two emails, both through the shared mail provider (Resend only, docs/cleanup-1):
// - the message to B2BNEST's own inbox (CONTACT_EMAIL_TO, default info@b2bnest.online), Reply-To the address the
//   person typed;
// - a confirmation to the person's OWN verified account email. Until 21 Dec 2026 it went to whatever address the form
//   held, so anyone signed in could make B2BNEST email their text to any address. Not verified: no confirmation.
//   Its Reply-To is the support inbox (docs/support-loop), so a reply to the confirmation reaches the support team.
//
// docs/support-loop: every message is also stored as one public.feedback_requests row (category "contact", service
// role), so it shows in Admin, Support. A message is never lost because one of the two failed: the row is written
// even when the team email failed or is uncertain, and the answer is success when either reached us. The same user,
// subject and message within 10 minutes is stored once (a double click, or a retry after a timeout).
import { escapeHtml, escapeHtmlMultiline } from "../_shared/html.ts";
import { EMAIL_NOT_SET_UP, EMAIL_NOT_SET_UP_CODE, type MailProvider } from "../_shared/mail-provider.ts";
import { isSafeReplyAddress, replyToAddress } from "../_shared/reply-to.ts";

export const DEFAULT_INBOX = "info@b2bnest.online";
/** Replies to the confirmation go here (docs/support-loop). */
export const SUPPORT_ADDRESS = "support@b2bnest.online";
export const CONFIRMATION_FOOTER = "You can reply to this email and it will reach our support team.";
export const CONTACT_CATEGORY = "contact";
export const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

/** The row stored for one contact message. Plain text: the admin page shows it as text, never as HTML. */
export interface ContactRow {
  user_id: string;
  type: "feedback";
  category: typeof CONTACT_CATEGORY;
  title: string;
  description: string;
  priority: "medium";
  status: "open";
}

/** docs/admin-tickets: a platform ticket number, BN-000123. Made only by the database; anything else is ignored. */
export const TICKET_NUMBER = /^BN-[0-9]{6,}$/;
export const ticketOrNull = (v: unknown): string | null => (typeof v === "string" && TICKET_NUMBER.test(v) ? v : null);

/** public.feedback_requests through the service role. Errors are reported, never thrown. */
export interface ContactStore {
  /**
   * Whether the same row was stored since `sinceIso`: false, or true / that row's ticket number when it was.
   * null: could not check (then it is stored anyway).
   */
  recentDuplicate(row: ContactRow, sinceIso: string): Promise<boolean | string | null>;
  /** ticket_number: the number the database gave the row (docs/admin-tickets), or null before that SQL is applied. */
  insert(row: ContactRow): Promise<{ ok: boolean; code?: string; ticket_number?: string | null }>;
}

/** The subjects, with the ticket number when there is one and exactly as before when there is not. */
export function contactSubjects(subject: string, ticket: string | null): { team: string; confirmation: string } {
  return ticket
    ? { team: `[B2BNest Contact] ${subject} [${ticket}]`, confirmation: `We received your message [${ticket}]` }
    : { team: `[B2BNest Contact] ${subject}`, confirmation: "We received your message - B2BNest" };
}

/** The text stored in feedback_requests.description: who wrote, the address they typed, then their message. */
export function contactDescription(name: string, email: string, message: string): string {
  return `Name: ${name}\nEmail (as typed): ${email}\n\n${message}`;
}

export interface ContactDeps {
  env: (name: string) => string | undefined;
  getUser: (token: string) => Promise<{ id: string; email?: string | null; email_confirmed_at?: string | null } | null>;
  mail: () => MailProvider | null;
  /** Where messages are stored. Left out only by older tests: then nothing is stored. */
  store?: ContactStore;
  now?: () => number;
  log?: (msg: string, extra?: Record<string, unknown>) => void;
}

type Stored = { outcome: "stored" | "duplicate" | "failed"; ticket: string | null };

/** Stores the row unless the same one was stored in the last 10 minutes. Never throws. */
async function storeMessage(store: ContactStore, row: ContactRow, now: number, log: NonNullable<ContactDeps["log"]>): Promise<Stored> {
  try {
    const dup = await store.recentDuplicate(row, new Date(now - DEDUPE_WINDOW_MS).toISOString());
    if (dup === true || typeof dup === "string") return { outcome: "duplicate", ticket: ticketOrNull(dup) };
    if (dup === null) log("send-contact-email: duplicate check failed; storing anyway");
    const r = await store.insert(row);
    if (r.ok) return { outcome: "stored", ticket: ticketOrNull(r.ticket_number) };
    log("send-contact-email: storing the message failed", { code: r.code ?? null });
    return { outcome: "failed", ticket: null };
  } catch (e) {
    log("send-contact-email: storing the message failed", { code: e instanceof Error ? e.name : "unknown" });
    return { outcome: "failed", ticket: null };
  }
}

export function makeContactHandler(deps: ContactDeps, corsHeaders: Record<string, string>) {
  const json = (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...corsHeaders } });

  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
    const auth = req.headers.get("Authorization");
    if (!auth?.startsWith("Bearer ")) return json(401, { error: "Unauthorized" });
    const user = await deps.getUser(auth.slice(7).trim()).catch(() => null);
    if (!user) return json(401, { error: "Unauthorized" });

    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json(400, { error: "Invalid request" }); }
    const name = String(body?.name ?? "").trim().slice(0, 200);
    const email = String(body?.email ?? "").trim().slice(0, 320);
    const subject = String(body?.subject ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
    const message = String(body?.message ?? "").trim().slice(0, 5000);
    if (!name || !email || !subject || !message) return json(400, { error: "Missing required fields" });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { error: "Invalid email format" });

    const log = deps.log ?? ((m: string, x?: Record<string, unknown>) => console.error(m, x ?? {}));
    const row: ContactRow = {
      user_id: user.id, type: "feedback", category: CONTACT_CATEGORY, title: subject,
      description: contactDescription(name, email, message), priority: "medium", status: "open",
    };
    const store = (): Promise<Stored> =>
      deps.store ? storeMessage(deps.store, row, (deps.now ?? Date.now)(), log) : Promise.resolve({ outcome: "failed", ticket: null });
    const withTicket = (t: string | null) => (t ? { ticket_number: t } : {});

    const provider = deps.mail();
    if (!provider) {
      // Email is not set up: the message is still kept for Admin, Support. Without a stored row, nothing reached us.
      const s = await store();
      if (s.outcome === "failed") return json(503, { code: EMAIL_NOT_SET_UP_CODE, error: EMAIL_NOT_SET_UP });
      return json(200, { success: true, message: "Message received", stored: s.outcome, team_email: "not_set_up", confirmation: "skipped", ...withTicket(s.ticket) });
    }

    // Stored first (whatever the emails do, a typed message is never lost; de-duplicated for 10 minutes), so both
    // emails can carry the ticket number. Without a number (the docs/admin-tickets SQL is not applied, or storing
    // failed) the emails are exactly as before.
    const s = await store();
    const stored = s.outcome;
    const ticket = s.ticket;
    const subjects = contactSubjects(subject, ticket);

    const inbox = String(deps.env("CONTACT_EMAIL_TO") ?? "").trim();
    const to = isSafeReplyAddress(inbox) ? inbox : DEFAULT_INBOX;
    const safeName = escapeHtml(name), safeEmail = escapeHtml(email), safeSubject = escapeHtml(subject), safeMessage = escapeHtmlMultiline(message);

    const toUs = await provider.send({
      to,
      subject: subjects.team,
      ...(isSafeReplyAddress(email) ? { replyTo: email } : {}),
      html: `
        <div style="max-width: 600px; margin: 0 auto; padding: 20px; font-family: Arial, sans-serif;">
          <h2 style="color: #2563eb;">New Contact Form Submission</h2>
          <p><strong>From:</strong> ${safeName}</p>
          <p><strong>Email (as typed):</strong> ${safeEmail}</p>
          <p><strong>Signed-in account:</strong> ${escapeHtml(user.id)}</p>
          <p><strong>Subject:</strong> ${safeSubject}</p>${ticket ? `
          <p><strong>Reference:</strong> ${ticket}</p>` : ""}
          <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;">
          <p><strong>Message:</strong></p>
          <div style="background-color: #f5f5f5; padding: 15px; border-radius: 5px; margin: 10px 0;">${safeMessage}</div>
        </div>`,
    });
    console.log("send-contact-email: to inbox", { provider: toUs.provider, status: toUs.status, code: toUs.code ?? null });
    if (toUs.status !== "accepted" && stored === "failed") {
      if (toUs.status === "failed") return json(502, { error: "Failed to send email" });
      return json(504, { error: "We couldn't confirm your message was sent. Please wait a moment before trying again." });
    }

    // The confirmation goes only to the person's own verified account email, never to the address typed in the form.
    const own = replyToAddress(user);
    let confirmation: "sent" | "skipped" | "failed" = "skipped";
    if (own) {
      const r = await provider.send({
        to: own,
        subject: subjects.confirmation,
        replyTo: SUPPORT_ADDRESS,
        html: `
          <h1 style="color: #2563eb;">Thank you for contacting us, ${safeName}!</h1>
          <p>We have received your message about "<strong>${safeSubject}</strong>" and will get back to you as soon as possible.</p>${ticket ? `
          <p>Your reference: <strong>${ticket}</strong>. Please keep it in the subject if you reply.</p>` : ""}
          <h2>Your Message:</h2>
          <div style="background-color: #f5f5f5; padding: 15px; border-radius: 5px; margin: 10px 0;">${safeMessage}</div>
          <p>Best regards,<br>The B2BNest Team</p>
          <hr>
          <p><small>${CONFIRMATION_FOOTER}</small></p>`,
        text: `Thank you for contacting us, ${name}.\n\nWe have received your message about "${subject}" and will get back to you as soon as possible.\n\n${ticket ? `Your reference: ${ticket}. Please keep it in the subject if you reply.\n\n` : ""}Your message:\n${message}\n\nBest regards,\nThe B2BNest Team\n\n--\n${CONFIRMATION_FOOTER}`,
      });
      confirmation = r.status === "failed" ? "failed" : "sent";
    }
    return json(200, {
      success: true, message: "Message received", stored,
      team_email: toUs.status === "accepted" ? "sent" : toUs.status, confirmation, ...withTicket(ticket),
    });
  };
}
