// Shared by the two outbox senders (onboarding-email-sender, support-email-sender; docs/cleanup-1): the sender line and
// how a Resend result becomes the outbox row's outcome. Resend is the only provider (_shared/mail-provider.ts).
import { RESEND_FROM_ADDRESS, type MailMessage, type MailResult } from "./mail-provider.ts";
import { plainLine } from "./email-quota.ts";

export type Outcome = "accepted_by_provider" | "failed" | "uncertain" | "cancelled";

/** `"B2BNEST on behalf of <name>" <notifications@b2bnest.online>`: the company's name, B2BNEST's verified address. */
export function onBehalfOf(name: string): NonNullable<MailMessage["from"]> {
  const who = plainLine(name, 80);
  return { name: who ? `B2BNEST on behalf of ${who}` : "B2BNEST", address: RESEND_FROM_ADDRESS };
}

/**
 * accepted → "accepted_by_provider" with resend:<id>; refused before Resend took it → "failed" (the database retries
 * with backoff, at most 5 attempts); anything else (timeout, lost connection, 409) → "uncertain", never resent
 * automatically. The reply never holds an address (mail-provider keeps Resend's error name only).
 */
export function outcomeOf(r: MailResult): { outcome: Outcome; reply: string } {
  const reply = scrub(r.reply);
  if (r.status === "accepted") return { outcome: "accepted_by_provider", reply };
  if (r.status === "failed") return { outcome: "failed", reply: `${reply}${r.code ? ` (${r.code})` : ""}` };
  return { outcome: "uncertain", reply: `${reply}${r.code ? ` (${r.code})` : ""}` };
}

export const scrub = (s: unknown) => String(s ?? "").replace(/[^\s@<>]+@[^\s@<>]+/g, "[email]").slice(0, 300);
