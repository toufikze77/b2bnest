// docs/security-2 item 2: workflow-send-email limits, kill switch, recipient count, footer and the shared provider.
// Every dependency is a fake: no network, no mail server, no database.
import { describe, expect, it, vi } from 'vitest';
import {
  COMPANY_LIMIT_MESSAGE, DAILY_LIMIT_MESSAGE, DAILY_LIMITS, DISABLED_MESSAGE, limitTier, makeHandler, MAX_RECIPIENTS,
  type RunLogRow,
} from '../../supabase/functions/workflow-send-email/request';
import { finish, TEST_ENV, VERIFIED_USER, type TestDeps } from '../../supabase/functions/workflow-send-email/test_deps';
import { resendProvider } from '../../supabase/functions/_shared/mail-provider';
import { ABUSE_ADDRESS, memoryQuotaStore, QuotaTableMissing } from '../../supabase/functions/_shared/email-quota';
import { MAX_BODY_LENGTH, MAX_SUBJECT_LENGTH } from '../../supabase/functions/_shared/placeholders';

// (Deno's types for the shared SMTP code are declared once, in resendMail.test.ts.)

const ORG = 'org-1';
const req = (body: unknown) =>
  new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer good', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const one = { to: 'a@client.example', subject: 'Hello', body: 'Hi there', runId: '11111111-2222-4333-8444-555555555555' };

function setup(o: { env?: Record<string, string>; state?: string; plan?: string | null; org?: string | null; user?: TestDeps['getUser'] } = {}) {
  const mails: { to: string[]; content?: string; html?: string }[] = [];
  const logs: RunLogRow[] = [];
  const env = o.env ?? TEST_ENV;
  const quota = memoryQuotaStore();
  const d: TestDeps = {
    env: (n) => env[n],
    getUser: o.user ?? (async (t) => (t === 'good' ? VERIFIED_USER : null)),
    accessState: async () => ({ state: o.state ?? 'subscribed', plan_key: o.plan === undefined ? 'professional' : o.plan, via: 'self' }),
    send: async (_c, m) => { mails.push(m as never); },
    logRun: async (r) => { logs.push(r); },
    companyOf: async () => (o.org === undefined ? ORG : o.org),
    senderName: async () => 'Sam Owner',
    quota,
    timeoutMs: 100,
  };
  return { h: makeHandler(finish(d)), mails, logs, quota, d };
}

describe('workflow emails: kill switch', () => {
  it.each([undefined, '', 'false', 'TRUE ', 'yes', '1'])('WORKFLOW_EMAIL_ENABLED=%j refuses and sends nothing', async (v) => {
    const env: Record<string, string> = { ...TEST_ENV };
    if (v === undefined) delete env.WORKFLOW_EMAIL_ENABLED; else env.WORKFLOW_EMAIL_ENABLED = v;
    const { h, mails, logs } = setup({ env });
    const r = await h(req(one));
    const b = await r.json();
    expect([r.status, b.code, b.error, mails.length]).toEqual([503, 'disabled', DISABLED_MESSAGE, 0]);
    expect(logs[0].status).toBe('skipped');
  });

  it('"true" sends', async () => {
    const { h, mails } = setup();
    expect((await h(req(one))).status).toBe(200);
    expect(mails).toHaveLength(1);
  });
});

describe('workflow emails: recipients, lengths, verified sender', () => {
  it(`at most ${MAX_RECIPIENTS} recipients`, async () => {
    const { h, mails } = setup();
    const five = Array.from({ length: 5 }, (_, i) => `p${i}@client.example`);
    expect((await h(req({ ...one, to: five }))).status).toBe(200);
    const r = await h(req({ ...one, to: [...five, 'p6@client.example'] }));
    expect(r.status).toBe(400);
    expect((await r.json()).error).toBe('Check the email addresses (up to 5).');
    expect(mails).toHaveLength(1);
  });

  it('subject capped at 200 and message at 5,000 characters', async () => {
    expect([MAX_SUBJECT_LENGTH, MAX_BODY_LENGTH]).toEqual([200, 5000]);
    const { h, mails } = setup();
    expect((await h(req({ ...one, subject: 's'.repeat(201) }))).status).toBe(400);
    expect((await h(req({ ...one, body: 'b'.repeat(5001) }))).status).toBe(400);
    expect(mails).toHaveLength(0);
  });

  it('an unverified account email is refused', async () => {
    const { h, mails } = setup({ user: async () => ({ id: 'u1', email: 'x@acme.example', email_confirmed_at: null }) });
    const r = await h(req(one));
    expect([r.status, (await r.json()).code, mails.length]).toEqual([403, 'email_not_verified', 0]);
  });

  it('every email has the footer and the abuse line; a request for HTML is sent as plain text (docs/security-3)', async () => {
    const { h, mails } = setup();
    await h(req(one));
    await h(req({ ...one, html: true, body: '<p>Hi</p>' }));
    expect(mails[0].content).toContain('Sent by Sam Owner using B2BNEST.');
    expect(mails[0].content).toContain(ABUSE_ADDRESS);
    expect(mails[1].html).toBeUndefined();
    expect(mails[1].content).toContain('<p>Hi</p>');
    expect(mails[1].content).toContain('B2BNEST sent this email on their behalf.');
    expect(mails[1].content).toContain(ABUSE_ADDRESS);
  });
});

describe('workflow emails: daily limits', () => {
  it('plan tiers: trial, Business, Scale, owner', () => {
    expect(limitTier({ state: 'trial' })).toBe('trial');
    expect(limitTier({ state: 'subscribed', plan_key: 'professional' })).toBe('business');
    expect(limitTier({ state: 'subscribed', plan_key: 'enterprise' })).toBe('scale');
    expect(limitTier({ state: 'owner' })).toBe('scale');
    expect(DAILY_LIMITS).toEqual({ trial: 20, business: 100, scale: 300 });
  });

  it('trial: 20 recipients a day, counted per recipient; the next one is 429 and nothing is sent', async () => {
    const { h, mails, logs } = setup({ state: 'trial', plan: null });
    const five = Array.from({ length: 5 }, (_, i) => `p${i}@client.example`);
    for (let i = 0; i < 4; i++) expect((await h(req({ ...one, to: five }))).status).toBe(200);
    const r = await h(req(one));
    const b = await r.json();
    expect([r.status, b.code, b.error]).toEqual([429, 'workflow_daily', DAILY_LIMIT_MESSAGE]);
    expect(mails).toHaveLength(4);
    expect(logs.at(-1)?.status).toBe('skipped');
  });

  it('the company limit counts every member', async () => {
    const env = { ...TEST_ENV, WORKFLOW_EMAIL_DAILY_LIMIT_BUSINESS: '2' };
    const a = setup({ env });
    // Another member of the same company already sent 2 today.
    await a.quota.record({ user_id: 'someone-else', kind: 'workflow_email', recipient_count: 2, organization_id: ORG });
    const r = await a.h(req(one));
    const b = await r.json();
    expect([r.status, b.code, b.error]).toEqual([429, 'workflow_company_daily', COMPANY_LIMIT_MESSAGE]);
    expect(a.mails).toHaveLength(0);
  });

  it('the limit can be changed by a secret', async () => {
    const { h } = setup({ env: { ...TEST_ENV, WORKFLOW_EMAIL_DAILY_LIMIT_BUSINESS: '1' } });
    expect((await h(req(one))).status).toBe(200);
    expect((await h(req(one))).status).toBe(429);
  });

  it('a broken limit store refuses (503), sends nothing', async () => {
    const { d } = setup();
    const sent: unknown[] = [];
    const h = makeHandler(finish({ ...d, send: async (_c, m) => { sent.push(m); }, quota: { sum: () => Promise.reject(new Error('db')), record: () => Promise.resolve() } }));
    const r = await h(req(one));
    expect([r.status, (await r.json()).code, sent.length]).toEqual([503, 'limit_unavailable', 0]);
  });

  it('before the table exists: the smaller in-memory limit (10 a day per person)', async () => {
    const { d } = setup();
    const missing = { sum: () => Promise.reject(new QuotaTableMissing()), record: () => Promise.reject(new QuotaTableMissing()) };
    const h = makeHandler(finish({ ...d, quota: missing, quotaFallback: memoryQuotaStore() }));
    const five = Array.from({ length: 5 }, (_, i) => `p${i}@client.example`);
    expect((await h(req({ ...one, to: five }))).status).toBe(200);
    expect((await h(req({ ...one, to: five }))).status).toBe(200);
    expect((await h(req(one))).status).toBe(429);
  });
});

describe('workflow emails: the shared provider', () => {
  it('Resend (the default when RESEND_API_KEY is set): one email to all recipients, Reply-To the sender', async () => {
    const calls: Record<string, unknown>[] = [];
    const fetch = vi.fn(async (_u: string, init: RequestInit) => {
      calls.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ id: 'email_1' }), { status: 200 });
    }) as unknown as typeof globalThis.fetch;
    const { d } = setup();
    const h = makeHandler(finish({ ...d, mail: () => resendProvider({ apiKey: 're_test_x', fetch }) }));
    const r = await h(req({ ...one, to: ['a@client.example', 'b@client.example'] }));
    expect(r.status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ to: ['a@client.example', 'b@client.example'], reply_to: VERIFIED_USER.email, subject: 'Hello' });
    expect(String(calls[0].text)).toContain(ABUSE_ADDRESS);
  });

  it('a Resend refusal is reported as not sent', async () => {
    const fetch = (async () => new Response(JSON.stringify({ name: 'validation_error' }), { status: 422 })) as unknown as typeof globalThis.fetch;
    const { d } = setup();
    const r = await makeHandler(finish({ ...d, mail: () => resendProvider({ apiKey: 're_test_x', fetch }) }))(req(one));
    const b = await r.json();
    expect([r.status, b.code, b.sent]).toEqual([502, 'provider_rejected', 'not_sent']);
  });
});
