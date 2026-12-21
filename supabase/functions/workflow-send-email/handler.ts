// Small helpers for the workflow email step (request handling is in request.ts). Sending is Resend only, through
// _shared/mail-provider.ts (docs/cleanup-1); the old mail-server code is gone. Dependencies are injected so tests never
// reach the network.

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export interface Deps {
  /** The signed-in user. `email` and `email_confirmed_at` come from the auth server, never from the request. */
  getUser: (token: string) => Promise<{ id: string; email?: string | null; email_confirmed_at?: string | null } | null>;
  env: (name: string) => string | undefined;
  isSuperAdmin?: (userId: string) => Promise<boolean>;
  timeoutMs?: number;
}

export const UNKNOWN_STATUS = "Delivery status unknown. Check your inbox before trying again.";

/** Replaces anything that looks like an email address (provider replies can echo recipients). */
export function redactEmails(s: string): string {
  return s.replace(/[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g, "[email]");
}

/** Exception text safe for logs: email addresses removed, length capped. */
export function sanitizeError(e: unknown): string {
  const name = e instanceof Error ? e.name : typeof e;
  const msg = e instanceof Error ? e.message : (() => { try { return JSON.stringify(e); } catch { return String(e); } })();
  return redactEmails(`${name}: ${msg}`).replace(/\s+/g, " ").slice(0, 400);
}
