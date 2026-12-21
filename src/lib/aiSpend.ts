// AI spend this month (docs/leads-ai-spend): what the admin card, banner and settings read. The amounts come from
// admin_ai_spend_month (the AI ledger's cost in US dollars, converted at the admin-set rate: an estimate).
export interface SpendFeature { feature: string; calls: number; usd_micros: number; gbp: number | string }
export interface AiSpendMonth {
  month: string; gbp: number | string; gbp_per_usd: number | string; calls: number; unpriced_calls: number;
  threshold_gbp: number | string; warn_percent: number; percent: number | string; level: 'ok' | 'warning' | 'limit';
  by_feature: SpendFeature[]; updated_at: string; public_help_paused: boolean | null; alert_email_set?: boolean;
  alerts?: { level: 'warning' | 'limit'; status: 'pending' | 'sent' | 'failed' | 'superseded'; attempts: number; last_error: string | null; sent_at: string | null }[];
}
export interface AiSpendSettings {
  threshold_gbp: number | string; warn_percent: number; gbp_per_usd: number | string; alert_email_masked: string | null;
  auto_pause_public_help: boolean; public_help_paused_month: string | null; updated_at: string;
}

/** Defaults (also the database's): £50 threshold, warning at 80%, £0.80 per $1. */
export const SPEND_DEFAULTS = Object.freeze({ THRESHOLD_GBP: 50, WARN_PERCENT: 80, GBP_PER_USD: 0.8 });

/** Same names as the alert email (supabase/functions/ai-spend-check/email.ts; a test keeps them equal). */
export const FEATURE_NAMES: Record<string, string> = {
  ai_assistant: 'AI assistant',
  legal_document: 'AI contracts and legal notices',
  template: 'AI templates',
  business_insights: 'Business insights',
  public_help: 'Homepage AI help (signed-out visitors)',
  other: 'Other',
};
export const featureName = (f: string) => FEATURE_NAMES[f] ?? f.replace(/_/g, ' ');

export function gbp(v: number | string, pence = true): string {
  const n = Number(v);
  const whole = !pence && Number.isInteger(n);
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(n);
}

export type BannerState = { tone: 'limit' | 'warning'; text: string } | null;
/** Red at or over the threshold, amber from the warning level, nothing below. */
export function spendBanner(s: AiSpendMonth | null): BannerState {
  if (!s) return null;
  const pct = Math.round(Number(s.percent));
  if (s.level === 'limit') {
    return { tone: 'limit', text: `AI spend this month is ${gbp(s.gbp)} (estimate): ${pct}% of the ${gbp(s.threshold_gbp, false)} threshold.${s.public_help_paused ? ' The homepage AI help is paused for the rest of the month.' : ''}` };
  }
  if (s.level === 'warning') {
    return { tone: 'warning', text: `AI spend this month is ${gbp(s.gbp)} (estimate): ${pct}% of the ${gbp(s.threshold_gbp, false)} threshold.` };
  }
  return null;
}

export const spendPercent = (s: AiSpendMonth) => Math.max(0, Math.min(100, Number(s.percent)));

/** A short line about the alert emails this month (never the address). */
/** Why the alert email has not gone yet (ai_spend_alerts.last_error, written by ai-spend-check). */
const ALERT_ERROR_TEXT: Record<string, string> = {
  smtp_not_configured: 'Alert email not sent: email sending (SMTP) is not set up. It is retried every 30 minutes.',
  resend_not_configured: 'Alert email not sent: email sending (Resend) is not set up. It is retried every 30 minutes.',
  resend_auth_rejected: 'Alert email not sent: the email service refused the sending key or domain. It is retried every 30 minutes.',
  rate_limited: 'Alert email not sent yet: the email service was busy. It is retried every 30 minutes.',
  send_uncertain: 'Alert email may or may not have been sent: the email service gave no clear answer. Check your inbox. It is retried every 30 minutes.',
};

export function alertStatusText(s: AiSpendMonth): string | null {
  if (s.alert_email_set === false) return 'No alert email set: add one in Admin, AI.';
  const failed = s.alerts?.find((a) => a.status === 'failed');
  if (failed) return ALERT_ERROR_TEXT[failed.last_error ?? ''] ?? 'Alert email not sent yet. It is retried every 30 minutes.';
  const sent = s.alerts?.filter((a) => a.status === 'sent').map((a) => (a.level === 'limit' ? 'threshold' : 'warning'));
  return sent?.length ? `Alert email sent this month: ${sent.join(' and ')}.` : null;
}

/** True when an answer looks like admin_ai_spend_month's (anything else is treated as not available). */
export function isAiSpendMonth(v: unknown): v is AiSpendMonth {
  const o = v as Partial<AiSpendMonth> | null;
  return !!o && typeof o === 'object' && typeof o.month === 'string' && Array.isArray(o.by_feature)
    && ['ok', 'warning', 'limit'].includes(String(o.level)) && Number.isFinite(Number(o.gbp)) && Number.isFinite(Number(o.threshold_gbp));
}
