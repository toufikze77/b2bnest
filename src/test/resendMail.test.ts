// Resend is the only way B2BNEST sends email (docs/resend-mail, docs/cleanup-1). Every dependency is a fake: no
// network, no database. The fake fetch records exactly what would have gone to api.resend.com. The guard at the end
// stops any mail-server or Gmail sending code from coming back.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  EMAIL_NOT_SET_UP, emailNotSetUpResponse, MAIL_TIMEOUT_MS, providerFromEnv, RESEND_FROM, RESEND_FROM_ADDRESS, RESEND_URL, resendProvider,
  type MailResult,
} from '../../supabase/functions/_shared/mail-provider';
import { makeHandler as documentHandler, type Deps as DocDeps, type DocRow, type LogRow, UNCERTAIN } from '../../supabase/functions/send-document-email/handler';
import { makeHandler as trialHandler, type Claimed, type Outcome } from '../../supabase/functions/trial-email-sender/handler';
import { makeHandler as spendHandler, CRON_HEADER } from '../../supabase/functions/ai-spend-check/handler';
import { alertStatusText, type AiSpendMonth } from '@/lib/aiSpend';

// send-document-email's CORS helper reads Deno.env when it runs under Deno; these tests never call that part. This lets
// the browser type-check follow the import.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Deno: any;
}

const KEY = 're_test_not_a_real_key_1234567890';
type Call = { url: string; headers: Record<string, string>; body: Record<string, unknown> };

/** A fake fetch: answers with `status` and `body`, records each request. */
function fakeFetch(status = 200, body: unknown = { id: 'email_123' }) {
  const calls: Call[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}
/** A fetch that never answers until it is aborted (the provider's timeout). */
const hangingFetch = (async (_u: string, init: RequestInit) => new Promise<Response>((_, rej) => {
  init.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')));
})) as unknown as typeof fetch;

const msg = { to: 'person@client.example', subject: 'Hello', html: '<p>Hi</p>', text: 'Hi', idempotencyKey: 'k-1' };

afterEach(() => { vi.restoreAllMocks(); });

describe('resendProvider', () => {
  it('accepted: from the verified b2bnest.online sender, id stored as resend:<id>, the key only in the Authorization header', async () => {
    const f = fakeFetch(200, { id: 'abc-123' });
    const r = await resendProvider({ apiKey: KEY, fetch: f.fetch }).send({
      ...msg, replyTo: 'owner@acme.example', headers: { 'List-Unsubscribe': '<https://www.b2bnest.online/unsubscribe?token=x>' },
      attachments: [{ filename: 'INV-1.pdf', contentType: 'application/pdf', bytes: new TextEncoder().encode('%PDF-1.4') }],
    });
    expect(r).toMatchObject({ status: 'accepted', provider: 'resend', providerId: 'abc-123', reply: 'resend:abc-123' });
    const c = f.calls[0];
    expect(c.url).toBe(RESEND_URL);
    expect(c.headers.Authorization).toBe(`Bearer ${KEY}`);
    expect(c.headers['Idempotency-Key']).toBe('k-1');
    expect(c.body).toEqual({
      from: RESEND_FROM.replace(/^B2BNEST/, '"B2BNEST"'), to: ['person@client.example'], subject: 'Hello', html: '<p>Hi</p>', text: 'Hi',
      reply_to: 'owner@acme.example', headers: { 'List-Unsubscribe': '<https://www.b2bnest.online/unsubscribe?token=x>' },
      attachments: [{ filename: 'INV-1.pdf', content: btoa('%PDF-1.4'), content_type: 'application/pdf' }],
    });
    expect(RESEND_FROM_ADDRESS).toBe('notifications@b2bnest.online');
    expect(JSON.stringify(r)).not.toContain(KEY);
  });

  it('errors: 401/403 key or domain, 422 recipient or payload, 429 rate limit are "failed"; 409 is "uncertain"', async () => {
    const cases: [number, string, MailResult['status'], string][] = [
      [401, 'invalid_api_key', 'failed', 'auth'], [403, 'invalid_from_address', 'failed', 'auth'],
      [422, 'validation_error', 'failed', 'invalid'], [429, 'rate_limit_exceeded', 'failed', 'rate_limited'],
      [500, 'internal_server_error', 'failed', 'provider_error'], [409, 'invalid_idempotent_request', 'uncertain', 'idempotency_conflict'],
    ];
    for (const [status, name, outcome, code] of cases) {
      const f = fakeFetch(status, { statusCode: status, name, message: 'The to address person@client.example is invalid' });
      const r = await resendProvider({ apiKey: KEY, fetch: f.fetch }).send(msg);
      expect(r).toMatchObject({ status: outcome, code, httpStatus: status, reply: `resend:${status} ${name}` });
      expect(JSON.stringify(r)).not.toMatch(/@|re_test/); // Resend's message can repeat the address: never kept
    }
  });

  it('a timeout or a lost connection after the request left is "uncertain", never "nothing was sent"', async () => {
    const t = await resendProvider({ apiKey: KEY, fetch: hangingFetch, timeoutMs: 20 }).send(msg);
    expect(t).toMatchObject({ status: 'uncertain', stage: 'timeout', code: 'timeout' });
    const n = await resendProvider({ apiKey: KEY, fetch: (async () => { throw new TypeError('connection reset'); }) as unknown as typeof fetch }).send(msg);
    expect(n).toMatchObject({ status: 'uncertain', stage: 'network' });
    expect(MAIL_TIMEOUT_MS).toBe(25_000);
  });

  it('the same idempotency key is sent for the same attempt', async () => {
    const f = fakeFetch();
    const p = resendProvider({ apiKey: KEY, fetch: f.fetch });
    await p.send({ ...msg, idempotencyKey: 'doc-1-a' }); await p.send({ ...msg, idempotencyKey: 'doc-1-a' });
    expect(f.calls.map((c) => c.headers['Idempotency-Key'])).toEqual(['doc-1-a', 'doc-1-a']);
  });
});

describe('Resend is the only provider', () => {
  const env = (v: Record<string, string>) => (n: string) => v[n];
  it('RESEND_API_KEY set → Resend; missing → null (the caller answers 503), whatever the retired settings say', () => {
    expect(providerFromEnv(env({ RESEND_API_KEY: KEY }))?.name).toBe('resend');
    for (const v of [{}, { RESEND_API_KEY: '  ' }, { MAIL_PROVIDER: 'smtp', ['SMTP_' + 'USER']: 'n@b2bnest.online', ['SMTP_' + 'PASSWORD']: 'p' }, { GMAIL_USER: 'x@gmail.com', GMAIL_APP_PASSWORD: 'p' }]) {
      expect(providerFromEnv(env(v as Record<string, string>))).toBeNull();
    }
  });
  it('the 503 says email sending is not set up and that nothing was sent', async () => {
    const r = emailNotSetUpResponse({ 'X-Test': '1' });
    expect([r.status, r.headers.get('X-Test')]).toEqual([503, '1']);
    expect(await r.json()).toEqual({ success: false, code: 'email_not_set_up', sent: 'not_sent', error: EMAIL_NOT_SET_UP });
    expect(EMAIL_NOT_SET_UP).toBe("Email sending isn't set up on the server yet. Nothing was sent.");
  });
  it('a subject or header with line breaks is folded to one line (no header injection)', async () => {
    const f = fakeFetch();
    await resendProvider({ apiKey: KEY, fetch: f.fetch }).send({ ...msg, subject: 'Hi\r\nBcc: x@evil.example', headers: { 'X-A': 'a\r\nBcc: y@evil.example' } });
    expect(f.calls[0].body.subject).toBe('Hi Bcc: x@evil.example');
    expect(f.calls[0].body.headers).toEqual({ 'X-A': 'a Bcc: y@evil.example' });
  });
});

// ---------- send-document-email through Resend ----------
const ID = '0f0e0d0c-0b0a-4908-8706-050403020100';
const ATTEMPT = '11111111-2222-4333-8444-555555555555';
const PDF = btoa('%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF');
const DOC_ENV: Record<string, string> = { RESEND_API_KEY: KEY, DOCUMENT_EMAIL_ENABLED: 'true', DOCUMENT_EMAIL_ALLOWED_USERS: 'u1' };
const docRow: DocRow = {
  id: ID, user_id: 'u1', kind: 'invoice', number: 'INV-1001', status: 'draft', archived_at: null, client_email: 'accounts@client.example',
  client_name: 'Priya Shah', company_name: 'Acme Trading Ltd', total_amount: 1250, currency: 'GBP', date: '2026-11-01',
};
function docDeps(f: { fetch: typeof fetch }, vars = DOC_ENV) {
  const logs: LogRow[] = [];
  const d: DocDeps = {
    env: (n) => vars[n],
    getUser: async (t) => (t === 'good' ? { id: 'u1', email: 'owner@acme.example', email_confirmed_at: '2026-10-01T09:00:00Z' } : null),
    loadDocument: async () => docRow,
    recentCounts: async () => ({ user: 0, document: 0 }),
    log: async (r) => { logs.push(r); },
    fetch: f.fetch, newAttemptId: () => ATTEMPT, timeoutMs: 30,
  };
  return { d, logs };
}
const post = (body: Record<string, unknown>) => new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer good', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const callDoc = async (d: DocDeps, body: Record<string, unknown> = {}) => {
  const res = await documentHandler(d)(post({ kind: 'invoice', id: ID, pdf_base64: PDF, ...body }));
  return { status: res.status, body: await res.json() };
};

describe('send-document-email with Resend', () => {
  it('accepted: logged accepted_by_provider with resend:<id> and the attempt id; From keeps the business display name', async () => {
    const f = fakeFetch(200, { id: 'em_1' });
    const { d, logs } = docDeps(f);
    const r = await callDoc(d);
    expect([r.status, r.body.status, r.body.sent]).toEqual([200, 'accepted_by_provider', 'accepted']);
    expect(logs).toEqual([{ user_id: 'u1', document_kind: 'invoice', document_id: ID, recipient_domain: 'client.example', status: 'accepted_by_provider', error_stage: null, provider_reply: `resend:em_1 attempt=${ATTEMPT}` }]);
    const b = f.calls[0].body;
    expect(b.from).toBe('"B2BNEST on behalf of Acme Trading Ltd" <notifications@b2bnest.online>');
    expect([b.to, b.reply_to]).toEqual([['accounts@client.example'], 'owner@acme.example']);
    expect((b.attachments as { filename: string; content: string }[])[0]).toMatchObject({ filename: 'INV-1001.pdf', content: PDF });
    expect(f.calls[0].headers['Idempotency-Key']).toBe(`doc-${ID}-${ATTEMPT}`);
  });

  it('the browser attempt id gives the same key on a retry; a bad attempt id is refused', async () => {
    const f = fakeFetch();
    const { d } = docDeps(f);
    const mine = '22222222-3333-4444-8555-666666666666';
    await callDoc(d, { attempt_id: mine }); await callDoc(d, { attempt_id: mine });
    expect(f.calls.map((c) => c.headers['Idempotency-Key'])).toEqual([`doc-${ID}-${mine}`, `doc-${ID}-${mine}`]);
    expect((await callDoc(d, { attempt_id: 'not-a-uuid' })).status).toBe(400);
  });

  it('Resend errors are "failed", nothing sent, with a plain reason; a timeout is "uncertain"', async () => {
    const cases: [number, string, RegExp][] = [
      [401, 'provider_auth_rejected', /sending key or the sending domain/], [403, 'provider_auth_rejected', /sending key/],
      [422, 'recipient_rejected', /customer's email address/], [429, 'provider_rate_limited', /busy/],
    ];
    for (const [status, code, text] of cases) {
      const { d, logs } = docDeps(fakeFetch(status, { name: 'validation_error', message: 'bad accounts@client.example' }));
      const r = await callDoc(d);
      expect([r.status, r.body.code, r.body.sent]).toEqual([502, code, 'not_sent']);
      expect(r.body.error).toMatch(text);
      expect(logs.map((l) => l.status)).toEqual(['failed']);
      expect(JSON.stringify([r.body, logs])).not.toMatch(/accounts@client|re_test/);
    }
    const { d, logs } = docDeps({ fetch: hangingFetch });
    const t = await callDoc(d);
    expect([t.status, t.body.code, t.body.stage, t.body.sent, t.body.error]).toEqual([504, 'uncertain', 'timeout', 'unknown', UNCERTAIN]);
    expect(logs.map((l) => [l.status, l.error_stage])).toEqual([['uncertain', 'timeout']]);
  });

  it('no email address or key reaches the console', async () => {
    const out: string[] = [];
    for (const k of ['log', 'error', 'warn'] as const) vi.spyOn(console, k).mockImplementation((...a: unknown[]) => { out.push(JSON.stringify(a)); });
    await callDoc(docDeps(fakeFetch()).d);
    await callDoc(docDeps(fakeFetch(422, { name: 'validation_error', message: 'accounts@client.example' })).d);
    await callDoc(docDeps({ fetch: hangingFetch }).d);
    expect(out.length).toBeGreaterThan(0);
    expect(out.join('\n')).not.toMatch(/@|re_test/);
  });
});

// ---------- trial-email-sender through Resend ----------
describe('trial-email-sender with Resend', () => {
  const TOKEN = 'a'.repeat(64);
  const row = (o: Partial<Claimed> = {}): Claimed => ({ id: crypto.randomUUID(), kind: 'ending_soon', recipient_email: 'person@example.test', first_name: 'Sam', trial_ends_at: '2026-11-01T09:00:00Z', days_left: 3, unsubscribe_token: TOKEN, attempts: 1, ...o });
  const run = async (rows: Claimed[], f: { fetch: typeof fetch }) => {
    const finished: [string, Outcome, string][] = [];
    const p = resendProvider({ apiKey: KEY, fetch: f.fetch });
    const res = await trialHandler({
      isServiceCall: () => true, claim: async () => rows, finish: async (...a) => { finished.push(a); }, send: (m) => p.send(m), sleep: async () => {},
    })(new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer s' } }));
    return { body: await res.json(), finished };
  };
  it('List-Unsubscribe goes as a header; accepted rows are finished with resend:<id>', async () => {
    const f = fakeFetch(200, { id: 'tr_1' });
    const r = row();
    const { finished } = await run([r], f);
    expect(f.calls[0].body.headers).toEqual({ 'List-Unsubscribe': `<https://www.b2bnest.online/unsubscribe?token=${TOKEN}>` });
    expect(f.calls[0].body.from).toBe('"B2BNEST" <notifications@b2bnest.online>');
    expect(f.calls[0].headers['Idempotency-Key']).toBe(`trial-${r.id}-1`);
    expect(finished).toEqual([[r.id, 'accepted_by_provider', 'resend:tr_1']]);
  });
  it('429: the row is "failed" (retried later), never marked sent', async () => {
    const { body, finished } = await run([row()], fakeFetch(429, { name: 'rate_limit_exceeded' }));
    expect([body.accepted, body.failed]).toEqual([0, 1]);
    expect(finished[0][1]).toBe('failed');
  });
});

// ---------- ai-spend-check through Resend ----------
describe('ai-spend-check with Resend', () => {
  const SECRET = 's'.repeat(40);
  const spend = { month: '2026-12', gbp: 52.5, threshold_gbp: 50, percent: 105, warn_percent: 80, gbp_per_usd: 0.8, calls: 10, level: 'limit', by_feature: [] };
  const run = async (f: { fetch: typeof fetch }) => {
    const finish: unknown[][] = [];
    const p = resendProvider({ apiKey: KEY, fetch: f.fetch, timeoutMs: 20 });
    await spendHandler({
      cronSecret: SECRET, due: async () => ({ due: { month: '2026-12-01', level: 'limit', to: 'alerts@example.test' }, spend }),
      finish: async (...a) => { finish.push(a); }, send: (m) => p.send(m), log: () => {},
    })(new Request('http://x', { method: 'POST', headers: { [CRON_HEADER]: SECRET } }));
    return finish;
  };
  it('accepted → marked sent; goes only to the saved alert address', async () => {
    const f = fakeFetch();
    expect(await run(f)).toEqual([['2026-12-01', 'limit', true, null]]);
    expect(f.calls[0].body.to).toEqual(['alerts@example.test']);
  });
  it('a failed or uncertain send is never marked sent', async () => {
    expect(await run(fakeFetch(500, { name: 'internal_server_error' }))).toEqual([['2026-12-01', 'limit', false, 'send_failed']]);
    expect(await run({ fetch: hangingFetch })).toEqual([['2026-12-01', 'limit', false, 'send_uncertain']]);
  });
  it('the admin page explains the new codes', () => {
    const s = (last_error: string) => ({ alert_email_set: true, alerts: [{ level: 'limit', status: 'failed', attempts: 1, last_error, sent_at: null }] }) as unknown as AiSpendMonth;
    expect(alertStatusText(s('send_uncertain'))).toMatch(/may or may not have been sent/);
    expect(alertStatusText(s('resend_auth_rejected'))).toMatch(/sending key or domain/);
    expect(alertStatusText(s('resend_not_configured'))).toMatch(/Resend\) is not set up/);
  });
});

// ---------- the guard: no mail server, no Gmail sending, anywhere ----------
// docs/cleanup-1: Resend is the only provider. This scans supabase/functions, src, scripts, index.html and
// supabase/config.toml for any trace of a mail-server client (SMTP, nodemailer, denomailer, raw TLS sockets),
// Microsoft 365's SMTP host, the SMTP_* or MAIL_PROVIDER settings, or Gmail sending settings.
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|js|mjs|cjs|toml|html|json)$/.test(name)) out.push(p);
  }
  return out;
}
const FORBIDDEN = /smtp|nodemailer|denomailer|connectTls|office365\.com|MAIL_PROVIDER|GMAIL_(USER|APP_PASSWORD|FROM)\b/i;
const isTest = (f: string) => /(_test|_fixture|test_deps)\.ts$|\.test\.tsx?$|\/test\//.test(f);
// Files allowed to name these words, each for a stated reason:
const ALLOW = new Map<string, string>([
  ['supabase/functions/_shared/mail-provider.ts', 'its header comment records that the mail-server path and MAIL_PROVIDER were retired'],
]);

describe('guard: Resend only (docs/cleanup-1)', () => {
  it('the pattern catches what it should', () => {
    for (const bad of ['import { SMTPClient } from "denomailer"', 'Deno.connectTls({ hostname })', 'smtp.office365.com', 'env("SMTP_HOST")', 'MAIL_PROVIDER=smtp', 'require("nodemailer")', 'GMAIL_APP_PASSWORD'])
      expect(FORBIDDEN.test(bad), bad).toBe(true);
    for (const fine of ['resendProvider', 'GMAIL_CLIENT_ID', 'Outlook Calendar', 'notifications@b2bnest.online']) expect(FORBIDDEN.test(fine), fine).toBe(false);
  });

  it('no file outside the tests and the allow-list names a mail server, the SMTP settings or Gmail sending', () => {
    const scanned = [...walk('supabase/functions'), ...walk('src'), ...walk('scripts'), 'index.html', 'supabase/config.toml', 'package.json'];
    const hits = scanned.filter((f) => !isTest(f) && !ALLOW.has(f)).filter((f) => FORBIDDEN.test(readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });

  it('the old mail-server files are gone', () => {
    for (const f of ['workflow-send-email/smtp.ts', 'workflow-send-email/probe.ts', 'trial-email-sender/mime.ts'])
      expect(() => statSync(join('supabase/functions', f)), f).toThrow();
  });

  it('every email sender goes through the shared Resend module', () => {
    for (const fn of ['onboarding-email-sender', 'support-email-sender', 'send-document-email', 'trial-email-sender', 'ai-spend-check',
      'workflow-send-email', 'send-contact-email', 'send-task-notification']) {
      const dir = join('supabase/functions', fn);
      const src = readdirSync(dir).filter((f) => f.endsWith('.ts') && !isTest(f)).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
      expect(src, fn).toMatch(/providerFromEnv\(/);
    }
    expect(readFileSync('supabase/functions/_shared/share-email-deps.ts', 'utf8')).toMatch(/providerFromEnv\(env\)/);
  });

  it('the only Gmail code left saves a draft in the person\'s own mailbox (Note Pro), never sends for B2BNEST', () => {
    const gmail = walk('supabase/functions').filter((f) => !isTest(f) && /gmail\.googleapis\.com/.test(readFileSync(f, 'utf8')));
    expect(gmail).toEqual(['supabase/functions/sync-note-to-email/index.ts']);
    expect(readFileSync(gmail[0], 'utf8')).toContain('/gmail/v1/users/me/drafts');
    expect(readFileSync(gmail[0], 'utf8')).not.toMatch(/messages\/send/);
  });
});
