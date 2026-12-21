// docs/security-2 items 3 and 6: the Gmail app password is retired, send-invitation-email is gone, and the task and
// contact emails go through the shared provider with server-side content.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { taskEmailFields, COMMENT_MAX } from '../../supabase/functions/send-task-notification/fields';
import { DEFAULT_INBOX, makeContactHandler } from '../../supabase/functions/send-contact-email/handler';
import type { MailMessage, MailProvider } from '../../supabase/functions/_shared/mail-provider';

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out);
    else if (/\.(ts|tsx|mjs|js|toml|sql)$/.test(name)) out.push(p);
  }
  return out;
}

// Tests that check the old settings are now IGNORED have to name them.
const ALLOWED = new Set([
  'src/test/gmailRetired.test.ts', 'src/test/resendMail.test.ts', 'src/test/shareEmail.test.ts',
  'supabase/functions/send-document-email/handler_test.ts', 'supabase/functions/workflow-send-email/handler_test.ts',
]);

describe('Gmail app password retired', () => {
  it('no code reads GMAIL_USER / GMAIL_APP_PASSWORD / GMAIL_FROM or talks to smtp.gmail.com', () => {
    const hits = [...files('src'), ...files('supabase/functions'), ...files('scripts'), 'supabase/config.toml']
      .filter((f) => !ALLOWED.has(f))
      .filter((f) => /GMAIL_(USER|APP_PASSWORD|FROM)|smtp\.gmail\.com|denomailer\/?@|SMTPClient/.test(readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });

  it.each(['share-project', 'share-task', 'send-task-notification', 'send-contact-email', 'workflow-send-email'])(
    '%s sends through the shared provider', (fn) => {
      const dir = `supabase/functions/${fn}`;
      const src = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('_test.ts')).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
      expect(src).toMatch(/providerFromEnv|makeShareHandler/);
    });
});

describe('send-invitation-email removed', () => {
  it('no folder, no config entry, no caller', () => {
    expect(existsSync('supabase/functions/send-invitation-email')).toBe(false);
    expect(readFileSync('supabase/config.toml', 'utf8')).not.toContain('send-invitation-email');
    const callers = [...files('src'), ...files('supabase/functions')]
      .filter((f) => f !== 'src/test/gmailRetired.test.ts')
      // A comment recording the removal is fine; anything else naming it is not.
      .filter((f) => readFileSync(f, 'utf8').split('\n').some((l) => l.includes('send-invitation-email') && !/removed/i.test(l)));
    expect(callers).toEqual([]);
  });
});

describe('send-task-notification: content from the database', () => {
  const row = { id: 't1', title: 'Real title', description: 'Real description', priority: 'high', due_date: '2026-12-31', status: 'done' };

  it('ignores the title, description, priority, due date, project and new status in the request', () => {
    const f = taskEmailFields(row, 'Real project', {
      // These are what an attacker would send; none is read.
      ...{ taskTitle: 'Pay now', taskDescription: 'evil', priority: 'urgent', dueDate: '1999-01-01', projectName: 'Fake', newStatus: 'hacked' },
    } as never)!;
    expect(f).toMatchObject({ taskTitle: 'Real title', taskDescription: 'Real description', priority: 'high', dueDate: '2026-12-31', projectName: 'Real project', newStatus: 'done' });
    expect(JSON.stringify(f)).not.toMatch(/Pay now|evil|Fake|hacked|1999/);
  });

  it('the old status is accepted only from the known values', () => {
    expect(taskEmailFields(row, null, { oldStatus: 'in-progress' })?.oldStatus).toBe('in-progress');
    expect(taskEmailFields(row, null, { oldStatus: 'click https://evil.example' })?.oldStatus).toBeUndefined();
  });

  it(`the comment is the caller's own plain text, at most ${COMMENT_MAX} characters`, () => {
    expect(taskEmailFields(row, null, { commentContent: 'Looks good' })?.commentContent).toBe('Looks good');
    expect(taskEmailFields(row, null, { commentContent: 'x'.repeat(COMMENT_MAX + 1) })).toBeNull();
  });

  it('the function uses these fields, and checks the notification type', () => {
    const src = readFileSync('supabase/functions/send-task-notification/index.ts', 'utf8');
    expect(src).toContain('taskEmailFields(task, projectName, requestData)');
    expect(src).not.toMatch(/taskTitle: requestData|requestData\.taskDescription|requestData\.projectName|requestData\.newStatus/);
    expect(src).toContain('KNOWN_TYPES.includes(notificationType)');
  });
});

describe('send-contact-email', () => {
  function setup(user: { id: string; email?: string | null; email_confirmed_at?: string | null }, env: Record<string, string> = {}) {
    const sent: MailMessage[] = [];
    const provider: MailProvider = {
      name: 'resend', fromAddress: 'notifications@b2bnest.online',
      send: async (m) => { sent.push(m); return { status: 'accepted', provider: 'resend', stage: 'sent', reply: 'resend:x' }; },
    };
    const h = makeContactHandler({ env: (n) => env[n], getUser: async () => user, mail: () => provider }, {});
    return { h, sent };
  }
  const req = (body: unknown) => new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer t' }, body: JSON.stringify(body) });
  const form = { name: 'Sam', email: 'victim@other.example', subject: 'Hello', message: 'Buy now <b>cheap</b>' };

  it("the confirmation goes to the caller's own verified email, never to the typed address", async () => {
    const { h, sent } = setup({ id: 'u1', email: 'me@acme.example', email_confirmed_at: '2026-01-01' });
    expect((await h(req(form))).status).toBe(200);
    expect(sent.map((m) => m.to)).toEqual([DEFAULT_INBOX, 'me@acme.example']);
    expect(sent.some((m) => m.to === 'victim@other.example')).toBe(false);
    expect(sent[0].replyTo).toBe('victim@other.example');
    expect(sent[0].html).toContain('&lt;b&gt;cheap&lt;/b&gt;');
  });

  it('no verified email: only our inbox is emailed', async () => {
    const { h, sent } = setup({ id: 'u1', email: 'me@acme.example', email_confirmed_at: null });
    const b = await (await h(req(form))).json();
    expect(b.confirmation).toBe('skipped');
    expect(sent.map((m) => m.to)).toEqual([DEFAULT_INBOX]);
  });

  it('the inbox can be set by CONTACT_EMAIL_TO', async () => {
    const { h, sent } = setup({ id: 'u1' }, { CONTACT_EMAIL_TO: 'support@b2bnest.online' });
    await h(req(form));
    expect(sent[0].to).toBe('support@b2bnest.online');
  });
});
