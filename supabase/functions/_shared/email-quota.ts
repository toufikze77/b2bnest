// Daily and hourly limits on the emails a signed-in person can make B2BNEST send (docs/security-2): share-project,
// share-task and workflow-send-email; and the per-company daily cap on invitation emails (docs/cleanup-1). Counts live in public.email_send_log (docs/security-2/proposal-email-send-log.sql),
// written and read only with the service role, so every instance of a function sees the same numbers.
//
// Before that table exists (the SQL is not applied yet) the functions keep working: the limit falls back to a SMALL
// per-instance count kept in memory, and says so in the logs. Any other database error refuses (fail closed): an
// email is never sent without a limit being checked.
//
// A send is "reserved" before it goes out: the row is written first, so two requests at the same moment cannot both
// slip under the limit by much, and a failed send still counts (it may have been delivered).

/** The fixed site address every link in these emails is built from. Never the request's Origin header. */
export const SITE_URL = "https://www.b2bnest.online";
/** Where people report a B2BNEST email they did not want. */
export const ABUSE_ADDRESS = "info@b2bnest.online";

export interface SendLogRow {
  /** null for emails a scheduled job sends for a company (invitations, docs/cleanup-1). */
  user_id: string | null;
  kind: string;
  recipient_count: number;
  organization_id?: string | null;
  /** The project or task an email was about (share emails), for the per-item limit. */
  subject_id?: string | null;
}

export interface QuotaFilter {
  kinds: string[];
  since: Date;
  userId?: string;
  organizationId?: string;
  subjectId?: string;
}

export interface QuotaStore {
  /** Sum of recipient_count for the rows that match. */
  sum(filter: QuotaFilter): Promise<number>;
  record(row: SendLogRow): Promise<void>;
}

/** Thrown by a store when public.email_send_log does not exist yet. */
export class QuotaTableMissing extends Error {
  constructor() { super("email_send_log is missing"); this.name = "QuotaTableMissing"; }
}

export interface QuotaRule {
  /** Short name, used in the logs and the 429 answer's code. */
  name: string;
  kinds: string[];
  windowMs: number;
  limit: number;
  /** The smaller limit used while the table is missing (per instance). */
  fallbackLimit: number;
  by: { userId?: string; organizationId?: string; subjectId?: string };
}

/** ok: recorded (mode says where). Refused: status 429 names the full rule; 503 = the count could not be read. */
export interface QuotaResult { ok: boolean; mode?: "db" | "memory"; status?: 429 | 503; rule?: string }

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

/** A whole number from a secret (0 to 100,000), else the default. */
export function envLimit(env: (name: string) => string | undefined, name: string, fallback: number): number {
  const raw = String(env(name) ?? "").trim();
  if (!/^\d{1,6}$/.test(raw)) return fallback;
  const n = Number(raw);
  return n <= 100_000 ? n : fallback;
}

/** Counts kept in memory: the stand-in while the table is missing, and the store the tests use. */
export function memoryQuotaStore(now: () => number = () => Date.now()): QuotaStore & { rows: (SendLogRow & { at: number })[] } {
  const rows: (SendLogRow & { at: number })[] = [];
  return {
    rows,
    sum(f) {
      const since = f.since.getTime();
      let total = 0;
      for (const r of rows) {
        if (r.at < since || !f.kinds.includes(r.kind)) continue;
        if (f.userId && r.user_id !== f.userId) continue;
        if (f.organizationId && r.organization_id !== f.organizationId) continue;
        if (f.subjectId && r.subject_id !== f.subjectId) continue;
        total += r.recipient_count;
      }
      return Promise.resolve(total);
    },
    record(row) { rows.push({ ...row, at: now() }); return Promise.resolve(); },
  };
}

// PostgREST answers PGRST205 ("Could not find the table") or Postgres 42P01 when the table does not exist.
const isMissing = (e: { code?: string; message?: string } | null | undefined) =>
  !!e && (e.code === "PGRST205" || e.code === "42P01" || /email_send_log/.test(e.message ?? "") && /does not exist|could not find/i.test(e.message ?? ""));

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- supabase-js's query builder type changes with every filter.
type Admin = { from: (t: string) => any };

/** public.email_send_log through the service-role client. */
export function supabaseQuotaStore(admin: Admin): QuotaStore {
  return {
    async sum(f) {
      let q = admin.from("email_send_log").select("recipient_count").in("kind", f.kinds).gte("created_at", f.since.toISOString());
      if (f.userId) q = q.eq("user_id", f.userId);
      if (f.organizationId) q = q.eq("organization_id", f.organizationId);
      if (f.subjectId) q = q.eq("subject_id", f.subjectId);
      const { data, error } = await q.limit(10_000);
      if (error) throw isMissing(error) ? new QuotaTableMissing() : new Error(`email_send_log read: ${error.code ?? ""}`);
      return (data as { recipient_count: number }[] | null ?? []).reduce((s, r) => s + (Number(r.recipient_count) || 0), 0);
    },
    async record(row) {
      const { error } = await admin.from("email_send_log").insert({
        user_id: row.user_id, kind: row.kind, recipient_count: row.recipient_count,
        organization_id: row.organization_id ?? null, subject_id: row.subject_id ?? null,
      });
      if (error) throw isMissing(error) ? new QuotaTableMissing() : new Error(`email_send_log write: ${error.code ?? ""}`);
    },
  };
}

async function check(store: QuotaStore, rules: QuotaRule[], count: number, now: number, fallback: boolean): Promise<string | null> {
  for (const r of rules) {
    const used = await store.sum({ kinds: r.kinds, since: new Date(now - r.windowMs), ...r.by });
    if (used + count > (fallback ? Math.min(r.limit, r.fallbackLimit) : r.limit)) return r.name;
  }
  return null;
}

/**
 * Checks every rule for `row.recipient_count` more emails, then records the row. 429 names the first rule that is
 * full; nothing is recorded then. 503 = the count could not be read: refuse, send nothing.
 */
export async function reserveSend(
  o: { store: QuotaStore; fallback: QuotaStore; rules: QuotaRule[]; row: SendLogRow; now?: () => number; log?: (msg: string, extra?: Record<string, unknown>) => void },
): Promise<QuotaResult> {
  const now = (o.now ?? Date.now)();
  const log = o.log ?? ((m, x) => console.warn(m, x ?? {}));
  try {
    const full = await check(o.store, o.rules, o.row.recipient_count, now, false);
    if (full) return { ok: false, status: 429, rule: full };
    await o.store.record(o.row);
    return { ok: true, mode: "db" };
  } catch (e) {
    if (!(e instanceof QuotaTableMissing)) {
      log("email-quota: limit could not be checked, nothing sent", { error: e instanceof Error ? e.message.slice(0, 120) : "unknown" });
      return { ok: false, status: 503 };
    }
  }
  log("email-quota: public.email_send_log is missing; using the smaller in-memory limit for this instance", { kind: o.row.kind });
  const full = await check(o.fallback, o.rules, o.row.recipient_count, now, true);
  if (full) return { ok: false, status: 429, rule: full };
  await o.fallback.record(o.row);
  return { ok: true, mode: "memory" };
}

export const LIMIT_REACHED_MESSAGE =
  "You have reached the limit for these emails for now. Nothing was sent. Try again later.";
export const LIMIT_UNAVAILABLE_MESSAGE =
  "We couldn't check your email limit just now, so nothing was sent. Please try again in a moment.";

// ---------------------------------------------------------------------------------------------------------------
// The footer every email sent on someone's behalf carries.

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Control characters (U+0000–U+001F, U+007F) become one space per run; line feeds stay when `keepNewlines` is set. */
export function blankControls(s: string, keepNewlines: boolean): string {
  let out = "", inRun = false;
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    if ((c < 0x20 || c === 0x7f) && !(keepNewlines && c === 0x0a)) {
      if (!inRun) out += " ";
      inRun = true;
    } else {
      out += ch;
      inRun = false;
    }
  }
  return out;
}

/** One line of plain text: control characters removed, spaces squeezed, at most `max` characters. */
export function plainLine(v: unknown, max: number): string {
  return blankControls(String(v ?? ""), false).replace(/\s+/g, " ").trim().slice(0, max);
}

/**
 * A person's own short message: plain text, line breaks kept, other control characters removed. null when it is over
 * `max` characters (the caller refuses rather than cutting someone's words).
 */
export function personalMessage(v: unknown, max = 500): string | null {
  const s = blankControls(String(v ?? "").replace(/\r\n?/g, "\n"), true).trim();
  return s.length > max ? null : s;
}

export function abuseFooter(senderName: string): { text: string; html: string } {
  const name = plainLine(senderName, 130) || "A B2BNEST user";
  const lines = [
    `Sent by ${name} using B2BNEST.`,
    "B2BNEST sent this email on their behalf.",
    `If you did not expect it, or want to report abuse, email ${ABUSE_ADDRESS}.`,
  ];
  return {
    text: `\n\n--\n${lines.join("\n")}`,
    html: `<hr style="margin-top:24px;border:none;border-top:1px solid #eee;"/><p style="font-size:12px;color:#777;">${
      lines.map(escape).join("<br/>")}</p>`,
  };
}
