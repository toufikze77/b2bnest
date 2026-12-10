// AI spend alert email (docs/leads-ai-spend). Pure: builds the subject and plain-text body from ai_spend_month's answer.
// No Deno imports, so Vitest can check the wording too.

export const SITE_URL = "https://www.b2bnest.online";
export const ADMIN_AI_URL = `${SITE_URL}/admin/ai`;
export const PUBLIC_HELP_SWITCH = "PUBLIC_HELP_AI_ENABLED";
/** How many features the email lists. */
export const TOP_FEATURES = 3;

export interface SpendFeature { feature: string; calls: number; gbp: number | string }
export interface Spend {
  month: string; // YYYY-MM (Europe/London)
  gbp: number | string; threshold_gbp: number | string; percent: number | string; warn_percent: number;
  gbp_per_usd: number | string; calls: number; by_feature: SpendFeature[]; public_help_paused?: boolean;
}
export type AlertLevel = "warning" | "limit";

export const FEATURE_NAMES: Record<string, string> = {
  ai_assistant: "AI assistant",
  legal_document: "AI contracts and legal notices",
  template: "AI templates",
  business_insights: "Business insights",
  public_help: "Homepage AI help (signed-out visitors)",
  other: "Other",
};
export const featureName = (f: string) => FEATURE_NAMES[f] ?? f.replace(/_/g, " ");

/** £1,234.50 / £50 (no pence when whole). */
export function gbp(v: number | string, alwaysPence = true): string {
  const n = Number(v);
  const whole = Number.isInteger(n) && !alwaysPence;
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(n);
}
const monthName = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
};

export function alertSubject(s: Spend): string {
  return `B2BNEST AI spend alert: ${gbp(s.gbp)} of ${gbp(s.threshold_gbp, false)} this month`;
}

export function alertEmail(s: Spend, level: AlertLevel): { subject: string; text: string } {
  const threshold = gbp(s.threshold_gbp, false);
  const pct = Math.round(Number(s.percent));
  const top = [...s.by_feature].sort((a, b) => Number(b.gbp) - Number(a.gbp)).slice(0, TOP_FEATURES);
  const lines = [
    level === "limit"
      ? `AI spend for ${monthName(s.month)} has reached ${gbp(s.gbp)}: ${pct}% of your ${threshold} monthly threshold.`
      : `AI spend for ${monthName(s.month)} has reached ${gbp(s.gbp)}: ${pct}% of your ${threshold} monthly threshold (warning level ${s.warn_percent}%).`,
    "",
    `This is an estimate. The AI ledger records each call's cost in US dollars; it is converted at £${Number(s.gbp_per_usd).toFixed(2)} per $1, a rate you can change in Admin, AI. Months follow UK time.`,
    `AI calls this month: ${Number(s.calls).toLocaleString("en-GB")}.`,
    "",
    "Top features:",
    ...(top.length ? top.map((f) => `- ${featureName(f.feature)}: ${gbp(f.gbp)} (${Number(f.calls).toLocaleString("en-GB")} calls)`) : ["- none"]),
    "",
    `Details: ${ADMIN_AI_URL}`,
    "",
    `To turn off the AI answers for signed-out visitors on the homepage: in Supabase, open Edge Functions, Secrets, and set ${PUBLIC_HELP_SWITCH} to false (or delete it). The Help assistant then gives its fixed answers only. Signed-in AI features are not affected.`,
    ...(s.public_help_paused ? ["", "The homepage AI help has been paused automatically for the rest of this month (the automatic pause is on in Admin, AI)."] : []),
    "",
    "You get at most one email at the warning level and one at the threshold each month.",
  ];
  return { subject: alertSubject(s), text: lines.join("\n") };
}
