// Test helper (docs/cleanup-1): the workflow tests describe a fake `send` that sees each email as it would leave. finish()
// turns that into the real Resend provider (providerFromEnv → resendProvider) over a fake fetch, plus in-memory daily
// counts, so the tests exercise the same provider code the function uses and nothing reaches the network or a database.
//
// `send` may return { status, body } to make the fake Resend answer with an error; a throw is a lost connection; a
// promise that never settles (or settles late) is a timeout.
import { providerFromEnv } from "../_shared/mail-provider.ts";
import { memoryQuotaStore } from "../_shared/email-quota.ts";
import type { Deps } from "./request.ts";

/** One email as the fake Resend received it. */
export interface FakeMail { from: string; to: string[]; subject: string; content?: string; html?: string; replyTo?: string; idempotencyKey?: string }
export type FakeAnswer = { status: number; body?: unknown };

export type TestDeps = Omit<Deps, "mail" | "quota" | "quotaFallback" | "allowedRecipients">
  & Partial<Pick<Deps, "mail" | "quota" | "quotaFallback" | "allowedRecipients">> & {
  send?: (cfg: unknown, mail: FakeMail) => Promise<void | FakeAnswer>;
};

/** A (fake) Resend key and the kill switch on. */
export const TEST_ENV: Record<string, string> = { RESEND_API_KEY: "re_test_not_a_real_key", WORKFLOW_EMAIL_ENABLED: "true" };
export const VERIFIED_USER = { id: "u1", email: "owner@acme.example", email_confirmed_at: "2026-10-01T10:00:00Z" };

export function fakeResendFetch(send: TestDeps["send"]): typeof fetch {
  return (async (_url: string, init: RequestInit) => {
    const b = JSON.parse(String(init.body));
    const h = init.headers as Record<string, string>;
    const mail: FakeMail = {
      from: b.from, to: b.to, subject: b.subject,
      ...(b.text !== undefined ? { content: b.text } : {}), ...(b.html !== undefined ? { html: b.html } : {}),
      ...(b.reply_to ? { replyTo: b.reply_to } : {}), ...(h["Idempotency-Key"] ? { idempotencyKey: h["Idempotency-Key"] } : {}),
    };
    const answer = await new Promise<void | FakeAnswer>((resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      Promise.resolve(send?.(undefined, mail)).then(resolve, reject);
    });
    const a: FakeAnswer = (answer as FakeAnswer | undefined) ?? { status: 200, body: { id: "em_test_1" } };
    return new Response(JSON.stringify(a.body ?? {}), { status: a.status, headers: { "Content-Type": "application/json" } });
  }) as unknown as typeof fetch;
}

export function finish(t: TestDeps): Deps {
  const { send, ...rest } = t;
  return {
    // Older tests predate the recipient rule (docs/security-3): every address counts as a CRM contact unless a test says otherwise.
    allowedRecipients: async (_u, _o, emails) => new Set(emails),
    quota: memoryQuotaStore(),
    quotaFallback: memoryQuotaStore(),
    mail: () => providerFromEnv(t.env, { fetch: fakeResendFetch(send), timeoutMs: t.timeoutMs }),
    ...rest,
  };
}
