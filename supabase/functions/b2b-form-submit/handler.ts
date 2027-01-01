// The public B2B lead form (docs/security-2). Dependencies are injected so the tests never reach a database or the
// paid AI gateway.
//
// - Bot friction without a new service: a hidden honeypot field ("website") and a minimum time on the page
//   ("elapsed_ms", measured by the page itself, so the visitor's clock does not matter). Either one rejects QUIETLY:
//   the answer looks like a success, nothing is stored and no AI is called.
// - 10 submissions per IP address per day, stored only as a keyed hash (ip_hash, docs/security-2/proposal-b2b-form-ip.sql).
//   Before that column exists, a per-instance count in memory stands in, and the logs say so.
//   The address is the one the platform sets (docs/security-3, D1): cf-connecting-ip, written by Cloudflare in front of
//   Supabase Edge (it replaces any value the caller sends), then x-real-ip. x-forwarded-for is never read: the caller can
//   put anything first in it. With neither header, every such request shares the one "unknown" bucket (fails safe).
// - The visitor gets back only { success, message }: no id, no AI score, no analysis (docs/security-3, D1). The quiet
//   bot rejection answers the same, so the two cannot be told apart.
// - The paid AI score is capped per day (B2B_FORM_AI_DAILY_CAP, default 100), counted from the stored submissions that
//   have an AI analysis. Over the cap, or if any count fails, the lead is STILL stored, without an AI score (fail closed
//   on the paid part only).

export const IP_DAILY_LIMIT = 10;
export const AI_DAILY_CAP_DEFAULT = 100;
/** Less than this on the page before sending looks like a bot. */
export const MIN_ELAPSED_MS = 3_000;
export const HONEYPOT_FIELD = "website";
export const SUCCESS_MESSAGE = "B2B form submitted successfully";
export const RATE_LIMITED_MESSAGE = "Rate limit exceeded. Maximum 10 submissions per day.";

export interface Lead {
  company_name: string; contact_name: string; email: string; phone: string | null; industry: string | null;
  company_size: string | null; message: string; priority: string;
}

export interface FormDeps {
  env: (name: string) => string | undefined;
  /** Keyed hash of the IP address (never stored or logged in clear). */
  hashIp: (ip: string) => Promise<string>;
  /** Today's submissions from this IP hash. Throws "column_missing" before the SQL is applied. */
  countForIp: (ipHash: string, since: Date) => Promise<number>;
  /** Today's submissions that have an AI analysis. */
  countAiScored: (since: Date) => Promise<number>;
  /** Stores the lead; ipHash is left out when the column does not exist yet. Returns the new id. */
  insert: (row: Lead & { ai_analysis: unknown; ai_score: number | null; ip_hash?: string }) => Promise<string>;
  /** The paid AI call. null = no answer. */
  scoreLead: (lead: Lead) => Promise<{ analysis: unknown; score: number | null } | null>;
  now?: () => number;
  log?: (msg: string, extra?: Record<string, unknown>) => void;
}

export class ColumnMissing extends Error { constructor() { super("column_missing"); this.name = "ColumnMissing"; } }

/** Per-instance stand-in for the IP count while ip_hash does not exist. */
export function memoryIpCounter(now: () => number = () => Date.now()) {
  const seen = new Map<string, number[]>();
  return {
    count(ipHash: string, since: Date) { return (seen.get(ipHash) ?? []).filter((t) => t >= since.getTime()).length; },
    add(ipHash: string) { seen.set(ipHash, [...(seen.get(ipHash) ?? []), now()]); },
  };
}

/** Platform-set client address headers, most trusted first. Never x-forwarded-for. */
export const CLIENT_IP_HEADERS = ["cf-connecting-ip", "x-real-ip"] as const;
export const clientIp = (headers: Headers): string => {
  for (const name of CLIENT_IP_HEADERS) {
    const ip = (headers.get(name) ?? "").trim();
    if (/^[0-9a-fA-F:.]{2,45}$/.test(ip)) return ip.toLowerCase();
  }
  return "unknown";
};

export const startOfUtcDay = (t: number) => { const d = new Date(t); d.setUTCHours(0, 0, 0, 0); return d; };

export function aiDailyCap(env: FormDeps["env"]): number {
  const raw = String(env("B2B_FORM_AI_DAILY_CAP") ?? "").trim();
  return /^\d{1,6}$/.test(raw) ? Number(raw) : AI_DAILY_CAP_DEFAULT;
}

const sanitizeString = (str: string): string => str.replace(/[<>]/g, "").trim();
const validateEmail = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
const validatePhone = (phone: string): boolean => /^[+]?[(]?[0-9]{1,4}[)]?[-\s.]?[(]?[0-9]{1,4}[)]?[-\s.]?[0-9]{1,15}$/.test(phone);
const containsSqlInjection = (str: string): boolean =>
  /(\bUNION\b|\bSELECT\b|\bDROP\b|\bINSERT\b|\bUPDATE\b|\bDELETE\b|\bEXEC\b|\bEXECUTE\b|--|\/\*|\*\/|;)/i.test(str);
const str = (v: unknown) => (typeof v === "string" ? v : "");

export function validateInput(data: FormInput): { valid: boolean; error?: string } {
  const company = str(data.company_name), contact = str(data.contact_name), email = str(data.email), message = str(data.message);
  if (!company.trim()) return { valid: false, error: "Company name is required" };
  if (!contact.trim()) return { valid: false, error: "Contact name is required" };
  if (!email.trim()) return { valid: false, error: "Email is required" };
  if (!message.trim()) return { valid: false, error: "Message is required" };
  if (company.length > 200) return { valid: false, error: "Company name must be 200 characters or less" };
  if (contact.length > 100) return { valid: false, error: "Contact name must be 100 characters or less" };
  if (message.length > 5000) return { valid: false, error: "Message must be 5000 characters or less" };
  if (!validateEmail(email.trim())) return { valid: false, error: "Invalid email format" };
  if (data.phone && !validatePhone(str(data.phone))) return { valid: false, error: "Invalid phone number format" };
  if (containsSqlInjection(company) || containsSqlInjection(contact) || containsSqlInjection(message)) {
    return { valid: false, error: "Invalid characters detected" };
  }
  if (data.industry && str(data.industry).length > 100) return { valid: false, error: "Industry must be 100 characters or less" };
  if (data.company_size && str(data.company_size).length > 50) return { valid: false, error: "Company size must be 50 characters or less" };
  return { valid: true };
}

/** Why a submission looks like a bot, or null. */
export function botReason(data: FormInput | null | undefined): string | null {
  if (str(data?.[HONEYPOT_FIELD]).trim() !== "") return "honeypot";
  const elapsed = Number(data?.elapsed_ms);
  if (!Number.isFinite(elapsed)) return "no_timing";
  if (elapsed < MIN_ELAPSED_MS) return "too_fast";
  return null;
}

export function makeFormHandler(deps: FormDeps, corsHeaders: Record<string, string>, ipFallback = memoryIpCounter()) {
  const json = (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  const log = deps.log ?? ((m, x) => console.warn(m, x ?? {}));

  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
    let data: FormInput;
    try { data = await req.json(); } catch { return json(400, { error: "Invalid request" }); }
    if (!data || typeof data !== "object") return json(400, { error: "Invalid request" });

    // Bots: answer as if it worked, store nothing, call no AI.
    const bot = botReason(data);
    if (bot) {
      log("b2b-form-submit: quietly rejected", { reason: bot });
      return json(200, { success: true, message: SUCCESS_MESSAGE });
    }

    const validation = validateInput(data);
    if (!validation.valid) return json(400, { error: validation.error });

    const now = (deps.now ?? Date.now)();
    const since = startOfUtcDay(now);
    const ipHash = await deps.hashIp(clientIp(req.headers));

    // 10 per IP per day. A failed count still stores the lead but skips the paid AI.
    let limiterOk = true;
    let ipColumn = true;
    try {
      const n = await deps.countForIp(ipHash, since);
      if (n >= IP_DAILY_LIMIT) return json(429, { error: RATE_LIMITED_MESSAGE });
    } catch (e) {
      if (e instanceof ColumnMissing) {
        ipColumn = false;
        log("b2b-form-submit: ip_hash column missing; using the per-instance IP count");
        if (ipFallback.count(ipHash, since) >= IP_DAILY_LIMIT) return json(429, { error: RATE_LIMITED_MESSAGE });
      } else {
        limiterOk = false;
        log("b2b-form-submit: IP limit could not be checked; storing without AI", { error: e instanceof Error ? e.message.slice(0, 100) : "unknown" });
      }
    }

    const lead: Lead = {
      company_name: sanitizeString(str(data.company_name)),
      contact_name: sanitizeString(str(data.contact_name)),
      email: str(data.email).trim().toLowerCase(),
      phone: data.phone ? sanitizeString(str(data.phone)) : null,
      industry: data.industry ? sanitizeString(str(data.industry)) : null,
      company_size: data.company_size ? sanitizeString(str(data.company_size)) : null,
      message: sanitizeString(str(data.message)),
      priority: ["low", "medium", "high", "urgent"].includes(str(data.priority)) ? str(data.priority) : "medium",
    };

    // The paid AI: only under the daily cap, and only when every count worked.
    let analysis: unknown = null;
    let score: number | null = null;
    let aiAllowed = limiterOk;
    if (aiAllowed) {
      try {
        const used = await deps.countAiScored(since);
        aiAllowed = used < aiDailyCap(deps.env);
        if (!aiAllowed) log("b2b-form-submit: AI daily cap reached; storing without a score", { used });
      } catch {
        aiAllowed = false;
        log("b2b-form-submit: AI cap could not be checked; storing without a score");
      }
    }
    if (aiAllowed) {
      const r = await deps.scoreLead(lead).catch(() => null);
      if (r) { analysis = r.analysis; score = r.score; }
    }

    try {
      await deps.insert({ ...lead, ai_analysis: analysis, ai_score: score, ...(ipColumn ? { ip_hash: ipHash } : {}) });
    } catch {
      return json(500, { error: "Failed to submit form" });
    }
    if (!ipColumn) ipFallback.add(ipHash);
    return json(200, { success: true, message: SUCCESS_MESSAGE });
  };
}

/** The JSON body as sent; every field is checked before use. */
export type FormInput = Record<string, unknown>;
