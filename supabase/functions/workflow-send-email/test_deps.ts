// Test helper (docs/security-2): the workflow tests describe a fake SMTP `send`, as before. finish() turns that into
// the real shared mail provider (providerFromEnv → smtpProvider) with the fake underneath, plus in-memory daily counts,
// so the tests exercise the same provider code the function uses and nothing reaches a mail server or a database.
import { providerFromEnv } from "../_shared/mail-provider.ts";
import { memoryQuotaStore } from "../_shared/email-quota.ts";
import type { Mail, SmtpConfig } from "./handler.ts";
import type { Deps } from "./request.ts";

export type TestDeps = Omit<Deps, "mail" | "quota" | "quotaFallback"> & Partial<Pick<Deps, "mail" | "quota" | "quotaFallback">> & {
  send?: (cfg: SmtpConfig, mail: Mail) => Promise<void>;
};

/** Microsoft 365 settings (no RESEND_API_KEY, so the SMTP provider is chosen) and the kill switch on. */
export const TEST_ENV: Record<string, string> = {
  SMTP_USER: "notifications@b2bnest.online", SMTP_PASSWORD: "x", WORKFLOW_EMAIL_ENABLED: "true",
};
export const VERIFIED_USER = { id: "u1", email: "owner@acme.example", email_confirmed_at: "2026-10-01T10:00:00Z" };

export function finish(t: TestDeps): Deps {
  const { send, ...rest } = t;
  return {
    quota: memoryQuotaStore(),
    quotaFallback: memoryQuotaStore(),
    mail: () => providerFromEnv(t.env, {
      smtpSend: async (c, m) => { await send?.(c, m); return { reply: "250 2.0.0 OK queued" }; },
      timeoutMs: t.timeoutMs,
    }),
    ...rest,
  };
}
