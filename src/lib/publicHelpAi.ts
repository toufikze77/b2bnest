// Public AI help (docs/public-ai-help): the browser side of supabase/functions/public-help-ai. Used by the homepage Help
// assistant for signed-out visitors, and only for questions the fixed answers (helpAssistant.ts) don't recognise.
import { supabase } from '@/integrations/supabase/client';
import { CONTACT_LINK, HELP_LINK, PRICING_LINK, type HelpLink } from '@/lib/helpAssistant';

export const PUBLIC_AI_FUNCTION = 'public-help-ai';
/** Same limit as the function (LIMITS.QUESTION_MAX_CHARS). */
export const PUBLIC_AI_QUESTION_MAX = 300;
export const AI_ANSWER_LABEL = 'AI answer. May be wrong.';
export const THINKING_TEXT = 'Thinking…';
export const AI_PRIVACY_NOTE =
  "Questions you type here are sent to our AI provider (OpenAI) to answer them. Don't include personal or confidential information.";
export const AI_QUESTION_TOO_LONG = `Please keep your question under ${PUBLIC_AI_QUESTION_MAX} characters.`;
export const AI_LIMITED_FALLBACK =
  "You've asked as many AI questions as we can answer for now. The Help page has more answers, you can contact the team, or start a free trial to use the AI tools inside B2BNEST.";
export const SIGN_UP_LINK: HelpLink = { label: 'Start free trial', to: '/auth?mode=signup' };
export const PRICING_SHORT_LINK: HelpLink = { ...PRICING_LINK, label: 'Pricing' };
export const HELP_SHORT_LINK: HelpLink = { ...HELP_LINK, label: 'Help' };
export const CONTACT_SHORT_LINK: HelpLink = { ...CONTACT_LINK, label: 'Contact' };
/** The link row under every AI answer. */
export const AI_ANSWER_LINKS: HelpLink[] = [PRICING_SHORT_LINK, HELP_SHORT_LINK, CONTACT_SHORT_LINK, SIGN_UP_LINK];
/** Over a limit: Contact and Sign up (and Help). */
export const AI_LIMITED_LINKS: HelpLink[] = [HELP_SHORT_LINK, CONTACT_SHORT_LINK, SIGN_UP_LINK];

const STORAGE_KEY = 'b2bnest_help_visitor';
let memoryId: string | null = null;
const randomId = () => {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return `v_${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
};
/** A random id for this browser (no meaning, no personal data). Kept in localStorage when allowed, else for this page. */
export function visitorId(): string {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored && /^[A-Za-z0-9_-]{16,64}$/.test(stored)) return stored;
    const id = randomId();
    window.localStorage.setItem(STORAGE_KEY, id);
    return id;
  } catch {
    memoryId ??= randomId();
    return memoryId;
  }
}

export type PublicAiResult =
  | { kind: 'answer'; text: string }
  | { kind: 'limited'; text: string }
  | { kind: 'wait'; text: string }
  | { kind: 'too_long'; text: string }
  /** docs/leads-ai-spend: this browser hasn't given name + email yet (the widget shows the form). */
  | { kind: 'lead_required' }
  | { kind: 'off' }
  | { kind: 'failed' };

/** True only when the function says AI mode is on and nobody is signed in (signed-in people have the AI Advisor). */
export async function publicAiAvailable(): Promise<boolean> {
  try {
    const { data: s } = await supabase.auth.getSession();
    if (s?.session) return false;
    const { data, error } = await supabase.functions.invoke(PUBLIC_AI_FUNCTION, { body: { mode: 'status' } });
    return !error && data?.available === true;
  } catch {
    return false;
  }
}

/** Reads a function answer into what the widget shows. Anything unexpected is 'failed' (the widget says "I don't know"). */
export function readPublicAiAnswer(data: unknown): PublicAiResult {
  const d = (data ?? {}) as { available?: unknown; ok?: unknown; answer?: unknown; reason?: unknown; message?: unknown; error?: unknown };
  const msg = typeof d.message === 'string' && d.message.trim() ? d.message.trim() : null;
  if (d.available === false) return { kind: 'off' };
  if (d.error === 'question_too_long') return { kind: 'too_long', text: msg ?? AI_QUESTION_TOO_LONG };
  if (d.ok === true && typeof d.answer === 'string' && d.answer.trim()) return { kind: 'answer', text: d.answer.trim() };
  if (d.reason === 'lead_required') return { kind: 'lead_required' };
  if (d.reason === 'limited') return { kind: 'limited', text: msg ?? AI_LIMITED_FALLBACK };
  if ((d.reason === 'busy' || d.reason === 'too_soon') && msg) return { kind: 'wait', text: msg };
  return { kind: 'failed' };
}

export async function askPublicAi(question: string, honeypot = ''): Promise<PublicAiResult> {
  if (question.length > PUBLIC_AI_QUESTION_MAX) return { kind: 'too_long', text: AI_QUESTION_TOO_LONG };
  try {
    const { data, error } = await supabase.functions.invoke(PUBLIC_AI_FUNCTION, { body: { question, visitorId: visitorId(), website: honeypot } });
    if (error) {
      const ctx = (error as { context?: { json?: () => Promise<unknown> } }).context;
      const body = ctx?.json ? await ctx.json().catch(() => null) : null;
      return readPublicAiAnswer(body);
    }
    return readPublicAiAnswer(data);
  } catch {
    return { kind: 'failed' };
  }
}
