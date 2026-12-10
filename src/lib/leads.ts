// Visitor leads (docs/leads-ai-spend): name + email before the homepage AI help answers, and the admin list.
// The same limits and wording version are in supabase/functions/public-help-ai/handler.ts (LEAD); the retention is in
// docs/leads-ai-spend/proposal.sql (public_leads_retention_months). src/test/leadsAiSpend.test.ts keeps them equal.
import { supabase } from '@/integrations/supabase/client';
import { PUBLIC_AI_FUNCTION, visitorId } from '@/lib/publicHelpAi';

export const LEAD_NAME_MAX = 80;
export const LEAD_EMAIL_MAX = 254;
/** Bump when the form's wording (below) changes, so each consent record says which words the person saw. */
export const LEAD_CONSENT_VERSION = 'lead-form-v1';
export const LEAD_LANGUAGE = 'en-GB';
/** Leads are deleted this long after the last contact (last seen, or last contacted by us). */
export const LEAD_RETENTION_MONTHS = 24;

export const LEAD_FORM_TITLE = 'Before the AI answers';
export const LEAD_FORM_INTRO =
  'Please tell us your name and email. We use them to answer your question and to follow up about it.';
/** The separate, optional, unticked marketing checkbox. */
export const MARKETING_CONSENT_TEXT = 'Email me product news and offers. You can unsubscribe at any time.';
export const LEAD_PRIVACY_HREF = '/privacy#help-assistant-leads';
export const LEAD_FAILED_TEXT = "We couldn't save your details just now. Please try again, or use the Contact page.";

/** Same pattern as the function and the database: something@something.tld, no spaces. */
export const EMAIL_PATTERN = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;

export interface LeadInput { name: string; email: string; marketing: boolean }
export type LeadErrors = Partial<Record<'name' | 'email', string>>;

export function validateLead(v: LeadInput): LeadErrors {
  const e: LeadErrors = {};
  const name = v.name.replace(/\s+/g, ' ').trim();
  const email = v.email.trim();
  if (!name) e.name = 'Enter your name.';
  else if (name.length > LEAD_NAME_MAX) e.name = `Use ${LEAD_NAME_MAX} characters or fewer.`;
  if (!email) e.email = 'Enter your email address.';
  else if (email.length > LEAD_EMAIL_MAX || email.length < 6 || !EMAIL_PATTERN.test(email)) e.email = 'Enter a valid email address, like name@example.com.';
  return e;
}

export type LeadResult =
  | { kind: 'saved' }
  | { kind: 'limited'; text: string }
  | { kind: 'invalid'; field: 'name' | 'email' }
  | { kind: 'off' }
  | { kind: 'failed' };

export function readLeadAnswer(data: unknown): LeadResult {
  const d = (data ?? {}) as { available?: unknown; ok?: unknown; reason?: unknown; message?: unknown; error?: unknown };
  if (d.available === false) return { kind: 'off' };
  if (d.ok === true) return { kind: 'saved' };
  if (d.error === 'invalid_name') return { kind: 'invalid', field: 'name' };
  if (d.error === 'invalid_email') return { kind: 'invalid', field: 'email' };
  if (d.reason === 'limited') return { kind: 'limited', text: typeof d.message === 'string' && d.message ? d.message : LEAD_FAILED_TEXT };
  return { kind: 'failed' };
}

const sourcePath = () => {
  try {
    const p = window.location.pathname;
    return /^\/[A-Za-z0-9/_-]{0,100}$/.test(p) ? p : '/';
  } catch { return '/'; }
};

/** Sends the form to public-help-ai (mode "lead"). Name and email go only to our database, never to OpenAI. */
export async function submitLead(v: LeadInput, honeypot = ''): Promise<LeadResult> {
  try {
    const { data, error } = await supabase.functions.invoke(PUBLIC_AI_FUNCTION, {
      body: {
        mode: 'lead', visitorId: visitorId(), name: v.name.replace(/\s+/g, ' ').trim(), email: v.email.trim(),
        marketing: v.marketing === true, consentVersion: LEAD_CONSENT_VERSION, language: LEAD_LANGUAGE,
        source: sourcePath(), website: honeypot,
      },
    });
    if (error) {
      const ctx = (error as { context?: { json?: () => Promise<unknown> } }).context;
      return readLeadAnswer(ctx?.json ? await ctx.json().catch(() => null) : null);
    }
    return readLeadAnswer(data);
  } catch {
    return { kind: 'failed' };
  }
}

// This browser has given its details (a hint only: the server decides, and says "lead_required" if not).
const GIVEN_KEY = 'b2bnest_help_lead_given';
export function hasGivenDetails(): boolean {
  try { return window.localStorage.getItem(GIVEN_KEY) === '1'; } catch { return false; }
}
export function rememberDetailsGiven(): void {
  try { window.localStorage.setItem(GIVEN_KEY, '1'); } catch { /* private mode: asked again next time */ }
}
export function forgetDetailsGiven(): void {
  try { window.localStorage.removeItem(GIVEN_KEY); } catch { /* nothing to forget */ }
}

/** Unsubscribe links for leads: /unsubscribe?token=ld_<64 hex>. */
export const LEAD_TOKEN = /^ld_[0-9a-f]{64}$/;

// ---------------------------------------------------------------------------------------------------------------------
// Admin (/admin/leads)
// ---------------------------------------------------------------------------------------------------------------------
export type LeadStatus = 'new' | 'contacted' | 'customer' | 'do_not_contact';
export const LEAD_STATUSES: { value: LeadStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'customer', label: 'Customer' },
  { value: 'do_not_contact', label: 'Do not contact' },
];
export const LEAD_FILTERS = [
  { value: 'all', label: 'All leads' },
  { value: 'consent', label: 'Marketing consent' },
  { value: 'no_consent', label: 'No marketing consent' },
  { value: 'unsubscribed', label: 'Unsubscribed' },
  { value: 'became_customer', label: 'Became a customer' },
  ...LEAD_STATUSES.map((s) => ({ value: s.value, label: `Status: ${s.label}` })),
] as const;
export type LeadFilter = (typeof LEAD_FILTERS)[number]['value'];

export interface LeadRow {
  id?: string; name: string; email: string; marketing_consent: boolean; consent_at: string; consent_text_version: string;
  source: string; language: string; unsubscribed_at: string | null; status: LeadStatus; first_question: string | null;
  first_seen_at: string; last_seen_at: string; contacted_at?: string | null; became_customer: boolean;
}

/** What the admin list says about contact: marketing allowed, or only about their own question. */
export function consentLabel(r: Pick<LeadRow, 'marketing_consent' | 'unsubscribed_at' | 'status'>): { text: string; marketing: boolean } {
  if (r.status === 'do_not_contact') return { text: 'Do not contact', marketing: false };
  if (r.marketing_consent) return { text: 'Marketing: yes', marketing: true };
  if (r.unsubscribed_at) return { text: 'Unsubscribed: their question only', marketing: false };
  return { text: 'No marketing: their question only', marketing: false };
}

const CSV_COLUMNS: (keyof LeadRow)[] = [
  'name', 'email', 'marketing_consent', 'consent_at', 'consent_text_version', 'source', 'language', 'unsubscribed_at',
  'status', 'became_customer', 'first_question', 'first_seen_at', 'last_seen_at',
];
/** One CSV cell: quoted, quotes doubled, and a leading = + - @ (a spreadsheet formula) neutralised with a '. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
export function leadsCsv(rows: LeadRow[]): string {
  return [CSV_COLUMNS.join(','), ...rows.map((r) => CSV_COLUMNS.map((c) => csvCell(r[c])).join(','))].join('\r\n') + '\r\n';
}
export const csvFileName = (kind: 'marketing' | 'all', today = new Date()) =>
  `b2bnest-leads-${kind === 'marketing' ? 'marketing-consent' : 'all-enquiries'}-${today.toISOString().slice(0, 10)}.csv`;

export interface LeadsSummary { total: number; last_7_days: number; marketing_consent: number; unsubscribed: number; customers: number }
export const isLeadsSummary = (v: unknown): v is LeadsSummary =>
  !!v && typeof v === 'object' && ['total', 'last_7_days', 'marketing_consent', 'unsubscribed', 'customers'].every((k) => Number.isFinite(Number((v as Record<string, unknown>)[k])) && (v as Record<string, unknown>)[k] !== undefined);
