// docs/security-2 item 1: share-project and share-task (supabase/functions/_shared/share-email.ts).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { makeShareHandler, shareLink, SHARE_DEFAULTS } from '../../supabase/functions/_shared/share-email';
import { ABUSE_ADDRESS, QuotaTableMissing, SITE_URL } from '../../supabase/functions/_shared/email-quota';
import {
  OTHER_PROJECT, PROJECT, shareFixture, shareReq, STRANGER, TASK, TEAMMATE,
} from '../../supabase/functions/_shared/share-email_fixture';

const project = (fx: ReturnType<typeof shareFixture>) => makeShareHandler('project', fx.deps, {});
const task = (fx: ReturnType<typeof shareFixture>) => makeShareHandler('task', fx.deps, {});
const emailShare = (extra: Record<string, unknown> = {}) =>
  ({ projectId: PROJECT, method: 'email', recipientEmail: 'client@example.com', ...extra });

describe('share emails: who can share what', () => {
  it("another person's project (not returned by row security) is refused and nothing is sent", async () => {
    const fx = shareFixture();
    const r = await project(fx)(shareReq(emailShare({ projectId: OTHER_PROJECT })));
    expect(r.status).toBe(403);
    expect(fx.sent).toHaveLength(0);
    expect(fx.logs).toHaveLength(0);
  });

  it("another person's task is refused", async () => {
    const fx = shareFixture();
    const r = await task(fx)(shareReq({ taskId: OTHER_PROJECT, method: 'email', recipientEmail: 'a@example.com' }));
    expect(r.status).toBe(403);
    expect(fx.sent).toHaveLength(0);
  });

  it('signed out: 401, nothing sent', async () => {
    const fx = shareFixture();
    expect((await project(fx)(shareReq(emailShare(), 'bad'))).status).toBe(401);
    expect(fx.sent).toHaveLength(0);
  });

  it('in-platform: only someone in the same company; a stranger is refused', async () => {
    const fx = shareFixture();
    const bad = await project(fx)(shareReq({ projectId: PROJECT, method: 'in_platform', recipientUserId: STRANGER }));
    expect(bad.status).toBe(403);
    expect(fx.notes).toHaveLength(0);
    const good = await project(fx)(shareReq({ projectId: PROJECT, method: 'in_platform', recipientUserId: TEAMMATE }));
    expect(good.status).toBe(200);
    expect(fx.notes).toHaveLength(1);
  });
});

describe('share emails: content comes from the server', () => {
  it('a changed name, description, link or sender in the request is ignored', async () => {
    const fx = shareFixture();
    const r = await project(fx)(shareReq(emailShare({
      projectName: 'Pay this invoice now', projectDescription: 'evil text', shareUrl: 'https://evil.example/login',
      senderName: 'Your bank', message: 'Hello from me',
    })));
    expect(r.status).toBe(200);
    const m = fx.sent[0];
    const all = `${m.subject}\n${m.html}\n${m.text}`;
    for (const bad of ['Pay this invoice now', 'evil text', 'evil.example', 'Your bank']) expect(all).not.toContain(bad);
    expect(m.subject).toBe('Sam Owner shared a project: Website relaunch');
    expect(m.html).toContain('Real description from the database');
    expect(m.html).toContain(`${SITE_URL}/project-management?project=${PROJECT}`);
    expect(m.text).toContain('Hello from me');
  });

  it('the task link is built from the fixed site address', () => {
    expect(shareLink('task', TASK)).toBe(`https://www.b2bnest.online/project-management?task=${TASK}`);
  });

  it('the message is escaped and capped at 500 characters', async () => {
    const fx = shareFixture();
    await project(fx)(shareReq(emailShare({ message: '<script>alert(1)</script>' })));
    expect(fx.sent[0].html).not.toContain('<script>');
    expect(fx.sent[0].html).toContain('&lt;script&gt;');
    const r = await project(fx)(shareReq(emailShare({ message: 'x'.repeat(501) })));
    expect(r.status).toBe(400);
    expect(fx.sent).toHaveLength(1);
  });

  it('every email has the footer, the abuse line and Reply-To set to the caller', async () => {
    const fx = shareFixture();
    await project(fx)(shareReq(emailShare()));
    const m = fx.sent[0];
    for (const part of [m.html!, m.text!]) {
      expect(part).toContain('Sent by Sam Owner using B2BNEST.');
      expect(part).toContain('B2BNEST sent this email on their behalf.');
      expect(part).toContain(ABUSE_ADDRESS);
    }
    expect(m.replyTo).toBe('caller@acme.example');
    expect(m.from).toBeUndefined();
  });

  it('the share log is still written for a project', async () => {
    const fx = shareFixture();
    await project(fx)(shareReq(emailShare()));
    expect(fx.logs).toEqual([expect.objectContaining({ project_id: PROJECT, share_method: 'email', recipient_email: 'client@example.com' })]);
  });
});

describe('share emails: limits', () => {
  it('3 per project per day by default; the 4th is 429 and nothing is sent', async () => {
    const fx = shareFixture();
    const h = project(fx);
    for (let i = 0; i < SHARE_DEFAULTS.perItemDaily; i++) expect((await h(shareReq(emailShare()))).status).toBe(200);
    const r = await h(shareReq(emailShare()));
    expect(r.status).toBe(429);
    expect((await r.json()).code).toBe('share_item_daily');
    expect(fx.sent).toHaveLength(3);
  });

  it('5 per hour per person across projects and tasks', async () => {
    const fx = shareFixture({ env: { SHARE_EMAIL_PER_ITEM_DAILY_LIMIT: '10' } });
    for (let i = 0; i < 3; i++) await project(fx)(shareReq(emailShare()));
    for (let i = 0; i < 2; i++) await task(fx)(shareReq({ taskId: TASK, method: 'email', recipientEmail: 'a@example.com' }));
    const r = await task(fx)(shareReq({ taskId: TASK, method: 'email', recipientEmail: 'a@example.com' }));
    expect(r.status).toBe(429);
    expect((await r.json()).code).toBe('share_hourly');
    expect(fx.sent).toHaveLength(5);
  });

  it('the daily limit can be changed by a secret', async () => {
    const fx = shareFixture({ env: { SHARE_EMAIL_DAILY_LIMIT: '1' } });
    expect((await project(fx)(shareReq(emailShare()))).status).toBe(200);
    expect((await project(fx)(shareReq(emailShare()))).status).toBe(429);
    expect(fx.sent).toHaveLength(1);
  });

  it('before the table exists: the smaller in-memory limit is used (and logged)', async () => {
    const missing = { sum: () => Promise.reject(new QuotaTableMissing()), record: () => Promise.reject(new QuotaTableMissing()) };
    const fx = shareFixture({ quota: missing, env: { SHARE_EMAIL_PER_ITEM_DAILY_LIMIT: '50' } });
    const h = project(fx);
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await h(shareReq(emailShare()))).status);
    expect(codes).toEqual([200, 200, 429, 429, 429]); // per-item fallback: 2 (smaller than the 50 the secret allows)
  });

  it('any other limit error refuses (503) and sends nothing', async () => {
    const broken = { sum: () => Promise.reject(new Error('db down')), record: () => Promise.resolve() };
    const fx = shareFixture({ quota: broken });
    const r = await project(fx)(shareReq(emailShare()));
    expect(r.status).toBe(503);
    expect(fx.sent).toHaveLength(0);
  });
});

describe('share functions: no Gmail, shared provider', () => {
  it.each(['share-project', 'share-task'])('%s uses the shared handler and no SMTP code', (fn) => {
    const src = readFileSync(`supabase/functions/${fn}/index.ts`, 'utf8');
    expect(src).toContain('makeShareHandler');
    expect(src).not.toMatch(/GMAIL_|SMTPClient|denomailer/);
  });

  it('the dialogs send only the id, never the name, description or link', () => {
    for (const f of ['src/components/ShareProjectDialog.tsx', 'src/components/ShareTaskDialog.tsx']) {
      const src = readFileSync(f, 'utf8');
      expect(src).not.toMatch(/shareUrl|projectName:|projectDescription:|taskTitle:|taskDescription:/);
    }
  });
});
