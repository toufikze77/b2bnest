// The signed-in contact form (docs/security-2). Dependencies are injected so the tests never send email.
//
// Two emails, both through the shared mail provider (Resend only, docs/cleanup-1):
// - the message to B2BNEST's own inbox (CONTACT_EMAIL_TO, default info@b2bnest.online), Reply-To the address the
//   person typed;
// - a confirmation to the person's OWN verified account email. Until 21 Dec 2026 it went to whatever address the form
//   held, so anyone signed in could make B2BNEST email their text to any address. Not verified: no confirmation.
import { escapeHtml, escapeHtmlMultiline } from "../_shared/html.ts";
import { EMAIL_NOT_SET_UP, EMAIL_NOT_SET_UP_CODE, type MailProvider } from "../_shared/mail-provider.ts";
import { isSafeReplyAddress, replyToAddress } from "../_shared/reply-to.ts";

export const DEFAULT_INBOX = "info@b2bnest.online";

export interface ContactDeps {
  env: (name: string) => string | undefined;
  getUser: (token: string) => Promise<{ id: string; email?: string | null; email_confirmed_at?: string | null } | null>;
  mail: () => MailProvider | null;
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

    const provider = deps.mail();
    if (!provider) return json(503, { code: EMAIL_NOT_SET_UP_CODE, error: EMAIL_NOT_SET_UP });

    const inbox = String(deps.env("CONTACT_EMAIL_TO") ?? "").trim();
    const to = isSafeReplyAddress(inbox) ? inbox : DEFAULT_INBOX;
    const safeName = escapeHtml(name), safeEmail = escapeHtml(email), safeSubject = escapeHtml(subject), safeMessage = escapeHtmlMultiline(message);

    const toUs = await provider.send({
      to,
      subject: `[B2BNest Contact] ${subject}`,
      ...(isSafeReplyAddress(email) ? { replyTo: email } : {}),
      html: `
        <div style="max-width: 600px; margin: 0 auto; padding: 20px; font-family: Arial, sans-serif;">
          <h2 style="color: #2563eb;">New Contact Form Submission</h2>
          <p><strong>From:</strong> ${safeName}</p>
          <p><strong>Email (as typed):</strong> ${safeEmail}</p>
          <p><strong>Signed-in account:</strong> ${escapeHtml(user.id)}</p>
          <p><strong>Subject:</strong> ${safeSubject}</p>
          <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;">
          <p><strong>Message:</strong></p>
          <div style="background-color: #f5f5f5; padding: 15px; border-radius: 5px; margin: 10px 0;">${safeMessage}</div>
        </div>`,
    });
    console.log("send-contact-email: to inbox", { provider: toUs.provider, status: toUs.status, code: toUs.code ?? null });
    if (toUs.status === "failed") return json(502, { error: "Failed to send email" });
    if (toUs.status === "uncertain") return json(504, { error: "We couldn't confirm your message was sent. Please wait a moment before trying again." });

    // The confirmation goes only to the person's own verified account email, never to the address typed in the form.
    const own = replyToAddress(user);
    let confirmation: "sent" | "skipped" | "failed" = "skipped";
    if (own) {
      const r = await provider.send({
        to: own,
        subject: "We received your message - B2BNest",
        html: `
          <h1 style="color: #2563eb;">Thank you for contacting us, ${safeName}!</h1>
          <p>We have received your message about "<strong>${safeSubject}</strong>" and will get back to you as soon as possible.</p>
          <h2>Your Message:</h2>
          <div style="background-color: #f5f5f5; padding: 15px; border-radius: 5px; margin: 10px 0;">${safeMessage}</div>
          <p>Best regards,<br>The B2BNest Team</p>
          <hr>
          <p><small>This is an automated confirmation. Please do not reply to this email.</small></p>`,
      });
      confirmation = r.status === "failed" ? "failed" : "sent";
    }
    return json(200, { success: true, message: "Email sent successfully", confirmation });
  };
}
