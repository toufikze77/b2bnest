// share-project and share-task (docs/security-2): one handler, two kinds. Dependencies are injected so the Deno and
// Vitest tests never reach a database or a mail provider.
//
// The rules:
// - The project or task is loaded AS THE CALLER (a client built with their own token), so row security decides. Not
//   returned = 403, nothing sent.
// - Everything shown in the email comes from that row or the server: the name, the description, the link (built from
//   SITE_URL and the id) and the sender's name (their profile). The request's projectName, projectDescription,
//   taskTitle, taskDescription, shareUrl and any sender name are ignored. The only free text is the person's own
//   message: plain text, at most 500 characters, escaped.
// - In-platform shares go only to someone in the same company (or project) as the item.
// - Email shares are limited (_shared/email-quota.ts) and carry the "sent on their behalf" footer and abuse line.
//   Reply-To is the caller's own verified email. They go through the shared mail provider (Resend by default).
import {
  abuseFooter, DAY_MS, envLimit, HOUR_MS, LIMIT_REACHED_MESSAGE, LIMIT_UNAVAILABLE_MESSAGE, personalMessage, plainLine,
  QuotaRule, QuotaStore, reserveSend, SITE_URL,
} from "./email-quota.ts";
import { escapeHtml, escapeHtmlMultiline } from "./html.ts";
import { EMAIL_NOT_SET_UP, EMAIL_NOT_SET_UP_CODE, type MailProvider } from "./mail-provider.ts";
import { isSafeReplyAddress, replyToAddress } from "./reply-to.ts";

export type ShareKind = "project" | "task";

export interface ShareItem {
  id: string;
  title: string;
  description: string | null;
  organization_id: string | null;
  /** The owner (projects.user_id / todos.user_id). */
  user_id: string | null;
  /** A task's project, if any. A project's own id for a project. */
  project_id: string | null;
}

export interface ShareUser { id: string; email?: string | null; email_confirmed_at?: string | null }

export interface ShareDeps {
  env: (name: string) => string | undefined;
  getUser: (token: string) => Promise<ShareUser | null>;
  /** The item as the caller sees it (their own token, row security). null = not visible to them. */
  loadAsCaller: (token: string, id: string) => Promise<ShareItem | null>;
  /** The caller's name from their profile (service role). */
  senderName: (userId: string) => Promise<string | null>;
  /** Service role: is this person in the item's company, a member of its project, or its owner? */
  recipientAllowed: (item: ShareItem, recipientUserId: string) => Promise<boolean>;
  notify: (row: { user_id: string; title: string; message: string; type: string }) => Promise<void>;
  /** share-project only: the share log (GDPR audit trail). */
  logShare?: (row: Record<string, unknown>) => Promise<void>;
  quota: QuotaStore;
  quotaFallback: QuotaStore;
  /** null = the chosen provider is not set up. */
  mail: () => MailProvider | null;
  now?: () => number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MESSAGE_MAX = 500;

export const SHARE_DEFAULTS = { daily: 20, hourly: 5, perItemDaily: 3 } as const;

export function shareRules(env: ShareDeps["env"], kind: ShareKind, userId: string, itemId: string): QuotaRule[] {
  const kinds = ["share_project", "share_task"];
  return [
    { name: "share_hourly", kinds, windowMs: HOUR_MS, limit: envLimit(env, "SHARE_EMAIL_HOURLY_LIMIT", SHARE_DEFAULTS.hourly), fallbackLimit: 3, by: { userId } },
    { name: "share_daily", kinds, windowMs: DAY_MS, limit: envLimit(env, "SHARE_EMAIL_DAILY_LIMIT", SHARE_DEFAULTS.daily), fallbackLimit: 5, by: { userId } },
    {
      name: "share_item_daily", kinds: [`share_${kind}`], windowMs: DAY_MS,
      limit: envLimit(env, "SHARE_EMAIL_PER_ITEM_DAILY_LIMIT", SHARE_DEFAULTS.perItemDaily), fallbackLimit: 2, by: { subjectId: itemId },
    },
  ];
}

export const shareLink = (kind: ShareKind, id: string) =>
  `${SITE_URL}/project-management?${kind === "project" ? "project" : "task"}=${encodeURIComponent(id)}`;

const NOT_FOUND = { project: "Project not found, or you can't see it.", task: "Task not found, or you can't see it." };
const LABEL = { project: "project", task: "task" };

export function buildShareEmail(kind: ShareKind, item: ShareItem, sender: string, message: string) {
  const title = plainLine(item.title, 150) || `Untitled ${LABEL[kind]}`;
  const desc = String(item.description ?? "").slice(0, 1000).trim();
  const link = shareLink(kind, item.id);
  const footer = abuseFooter(sender);
  const subject = `${plainLine(sender, 80)} shared a ${LABEL[kind]}: ${title}`.slice(0, 200);
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">
      <h2 style="color:#1e40af;">${escapeHtml(plainLine(sender, 80))} shared a ${LABEL[kind]} with you</h2>
      <h3>${escapeHtml(title)}</h3>
      ${desc ? `<p style="color:#555;">${escapeHtmlMultiline(desc)}</p>` : ""}
      ${message ? `<div style="background:#f3f4f6;padding:12px;border-radius:6px;margin:16px 0;"><strong>Message:</strong><br/>${escapeHtmlMultiline(message)}</div>` : ""}
      <p><a href="${escapeHtml(link)}" style="background:#2563eb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block;">Open ${LABEL[kind]}</a></p>
      <p style="font-size:12px;color:#777;">You need to sign in to B2BNEST, and to have access to this ${LABEL[kind]}, to open it.</p>
      ${footer.html}
    </div>`;
  const text = [
    `${plainLine(sender, 80)} shared a ${LABEL[kind]} with you: ${title}`,
    ...(desc ? ["", desc] : []),
    ...(message ? ["", "Message:", message] : []),
    "", `Open it: ${link}`,
  ].join("\n") + footer.text;
  return { subject, html, text, link };
}

export function makeShareHandler(kind: ShareKind, deps: ShareDeps, corsHeaders: Record<string, string>) {
  const json = (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...corsHeaders } });
  const idField = kind === "project" ? "projectId" : "taskId";

  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
    const auth = req.headers.get("Authorization");
    if (!auth?.startsWith("Bearer ")) return json(401, { error: "Please sign in again." });
    const token = auth.slice(7).trim();
    const user = await deps.getUser(token).catch(() => null);
    if (!user) return json(401, { error: "Please sign in again." });

    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json(400, { error: "Invalid request." }); }
    if (!body || typeof body !== "object") return json(400, { error: "Invalid request." });

    const id = String(body[idField] ?? "");
    const method = body.method;
    if (!UUID.test(id) || (method !== "in_platform" && method !== "email")) return json(400, { error: "Missing required fields" });
    const message = personalMessage(body.message, MESSAGE_MAX);
    if (message === null) return json(400, { error: `The message is too long (${MESSAGE_MAX} characters at most). Nothing was sent.` });

    const recipientUserId = method === "in_platform" ? String(body.recipientUserId ?? "") : "";
    const recipientEmail = method === "email" ? String(body.recipientEmail ?? "").trim() : "";
    if (method === "in_platform" && !UUID.test(recipientUserId)) return json(400, { error: "recipientUserId required" });
    if (method === "email" && !isSafeReplyAddress(recipientEmail)) return json(400, { error: "Enter one valid email address." });

    // Row security decides: loaded with the caller's own token.
    const item = await deps.loadAsCaller(token, id).catch(() => null);
    if (!item || item.id !== id) return json(403, { error: NOT_FOUND[kind] });

    const profileName = await deps.senderName(user.id).catch(() => null);
    const sender = plainLine(profileName, 80) || (user.email_confirmed_at && user.email ? plainLine(user.email, 80) : "") || "A B2BNEST user";
    const title = plainLine(item.title, 150) || `Untitled ${LABEL[kind]}`;

    if (method === "in_platform") {
      const allowed = await deps.recipientAllowed(item, recipientUserId).catch(() => false);
      if (!allowed) return json(403, { error: `That person isn't in this ${LABEL[kind]}'s company. Nothing was shared.` });
      await deps.notify({
        user_id: recipientUserId,
        title: `${kind === "project" ? "Project" : "Task"} shared with you: ${title}`,
        message: `${sender} shared the ${LABEL[kind]} "${title}" with you.${message ? ` Message: ${message}` : ""}`,
        type: `${kind}_shared`,
      });
      await deps.logShare?.({
        project_id: id, shared_by: user.id, share_method: method, recipient_user_id: recipientUserId,
        recipient_email: null, message: message || null, ip_address: clientIp(req),
      }).catch((e) => console.error(`share-${kind}: share log not written`, { error: String(e?.message ?? e).slice(0, 120) }));
      return json(200, { success: true });
    }

    const provider = deps.mail();
    if (!provider) return json(503, { code: EMAIL_NOT_SET_UP_CODE, error: EMAIL_NOT_SET_UP });

    const quota = await reserveSend({
      store: deps.quota, fallback: deps.quotaFallback, now: deps.now,
      rules: shareRules(deps.env, kind, user.id, id),
      row: { user_id: user.id, kind: `share_${kind}`, recipient_count: 1, organization_id: item.organization_id, subject_id: id },
    });
    if (!quota.ok) {
      return quota.status === 429
        ? json(429, { error: LIMIT_REACHED_MESSAGE, code: quota.rule })
        : json(503, { error: LIMIT_UNAVAILABLE_MESSAGE, code: "limit_unavailable" });
    }

    const mail = buildShareEmail(kind, { ...item, title }, sender, message);
    const replyTo = replyToAddress(user);
    const result = await provider.send({
      to: recipientEmail, subject: mail.subject, html: mail.html, text: mail.text, ...(replyTo ? { replyTo } : {}),
    });
    console.log(`share-${kind}: send`, { provider: result.provider, status: result.status, stage: result.stage, code: result.code ?? null });

    if (result.status !== "failed") {
      await deps.logShare?.({
        project_id: id, shared_by: user.id, share_method: method, recipient_user_id: null,
        recipient_email: recipientEmail, message: message || null, ip_address: clientIp(req),
      }).catch((e) => console.error(`share-${kind}: share log not written`, { error: String(e?.message ?? e).slice(0, 120) }));
    }
    if (result.status === "accepted") return json(200, { success: true });
    if (result.status === "uncertain") {
      return json(504, { error: "We couldn't confirm the email was sent. Check with the recipient before sending again.", sent: "unknown" });
    }
    return json(502, { error: "The email provider refused the message. Nothing was sent.", sent: "not_sent" });
  };
}

function clientIp(req: Request): string | null {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  return /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : null;
}
