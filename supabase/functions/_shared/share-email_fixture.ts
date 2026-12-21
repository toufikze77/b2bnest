// Test fixture for share-email.ts, shared by the Deno test (share-email_test.ts) and Vitest (src/test/shareEmail.test.ts).
import { memoryQuotaStore, QuotaStore } from "./email-quota.ts";
import type { MailMessage, MailProvider, MailResult } from "./mail-provider.ts";
import type { ShareDeps, ShareItem } from "./share-email.ts";

export const CALLER = "11111111-1111-4111-8111-111111111111";
export const TEAMMATE = "22222222-2222-4222-8222-222222222222";
export const STRANGER = "33333333-3333-4333-8333-333333333333";
export const ORG = "44444444-4444-4444-8444-444444444444";
export const PROJECT = "55555555-5555-4555-8555-555555555555";
export const OTHER_PROJECT = "66666666-6666-4666-8666-666666666666";
export const TASK = "77777777-7777-4777-8777-777777777777";

export const ITEMS: Record<string, ShareItem> = {
  [PROJECT]: { id: PROJECT, title: "Website relaunch", description: "Real description from the database", organization_id: ORG, user_id: CALLER, project_id: PROJECT },
  [TASK]: { id: TASK, title: "Write the brief", description: "Task description from the database", organization_id: ORG, user_id: CALLER, project_id: PROJECT },
};

export function fakeProvider(status: MailResult["status"] = "accepted") {
  const sent: MailMessage[] = [];
  const provider: MailProvider = {
    name: "resend", fromAddress: "notifications@b2bnest.online",
    send: (m) => { sent.push(m); return Promise.resolve({ status, provider: "resend", stage: status === "accepted" ? "sent" : "response", reply: "resend:x" }); },
  };
  return { provider, sent };
}

export function shareFixture(over: Omit<Partial<ShareDeps>, "env" | "quota"> & { env?: Record<string, string>; status?: MailResult["status"]; quota?: QuotaStore } = {}) {
  const { env: envVars, status, quota, ...rest } = over;
  const { provider, sent } = fakeProvider(status);
  const notes: unknown[] = [];
  const logs: Record<string, unknown>[] = [];
  const env = envVars ?? {};
  const deps: ShareDeps = {
    env: (n) => env[n],
    getUser: (t) => Promise.resolve(t === "good" ? { id: CALLER, email: "caller@acme.example", email_confirmed_at: "2026-01-01T00:00:00Z" } : null),
    // Row security stand-in: the caller sees only ITEMS.
    loadAsCaller: (t, id) => Promise.resolve(t === "good" ? ITEMS[id] ?? null : null),
    senderName: () => Promise.resolve("Sam Owner"),
    recipientAllowed: (_item, uid) => Promise.resolve(uid === TEAMMATE),
    notify: (row) => { notes.push(row); return Promise.resolve(); },
    logShare: (row) => { logs.push(row); return Promise.resolve(); },
    quota: quota ?? memoryQuotaStore(),
    quotaFallback: memoryQuotaStore(),
    mail: () => provider,
    ...rest,
  };
  return { deps, sent, notes, logs };
}

export const shareReq = (body: unknown, token = "good") =>
  new Request("http://x", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
