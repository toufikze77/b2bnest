// docs/ticket-status-emails: moving a platform ticket to completed (resolved) or closed emails the requester once,
// whether or not a reply was written. One email per action, never two; nothing for in_progress or open; no repeats.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AUDIT_ACTION, type AuditRow, respond, type RespondDeps, statusEmail, type SupportRow, type TicketEvent,
} from '../../supabase/functions/admin-support-respond/handler';
import type { MailMessage, MailProvider } from '../../supabase/functions/_shared/mail-provider';
import { memoryQuotaStore } from '../../supabase/functions/_shared/email-quota';

const ADMIN = '11111111-2222-4333-8444-555555555555';
const ID = '6f1c2a1e-1b2c-4d3e-8f90-123456789abc';
const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = `${b64({ alg: 'HS256' })}.${b64({ sub: ADMIN, aal: 'aal2' })}.sig`;

function fake(o: { row?: Partial<SupportRow>; email?: string | null; events?: 'ok' | 'missing' | 'none'; seen?: boolean } = {}) {
  const sent: MailMessage[] = []; const saves: unknown[] = []; const audits: AuditRow[] = []; const events: TicketEvent[][] = [];
  const checks: string[] = [];
  const p: MailProvider = {
    name: 'resend', fromAddress: 'notifications@b2bnest.online',
    send: async (m) => { sent.push(m); return { status: 'accepted', provider: 'resend', stage: 'sent', reply: 'resend:x' }; },
  };
  const deps: RespondDeps = {
    getUser: async () => ({ id: ADMIN, email: 'admin@b2bnest.online' }),
    roles: async () => ['super_admin'],
    loadRow: async () => ({ row: { id: ID, user_id: 'u2', title: 'Invoices', category: 'Bug Report', status: 'in_progress', ticket_number: 'BN-000123', ...o.row } }),
    saveRow: async (_id, patch) => { saves.push(patch); return { ok: true }; },
    requesterEmail: async () => (o.email === undefined ? 'sam@acme.example' : o.email),
    audit: async (r) => { audits.push(r); return { ok: true }; },
    mail: () => p,
    quota: memoryQuotaStore(),
    now: () => Date.parse('2026-12-24T15:00:00Z'),
    log: () => {},
    ...(o.events === 'none' ? {} : {
      events: async (rows: TicketEvent[]) => { events.push(rows); return o.events === 'missing' ? { ok: false, missing: true, code: 'PGRST205' } : { ok: true }; },
      statusEmailedSince: async (_t: string, status: string, since: string) => {
        checks.push(`${status}@${since}`);
        return o.events === 'missing' ? { found: false, missing: true, code: 'PGRST205' } : { found: !!o.seen };
      },
    }),
  };
  return { deps, sent, saves, audits, events, checks };
}
const statusOnly = (status: string, extra: Record<string, unknown> = {}) => ({ id: ID, status, notify: true, ...extra });

describe('ticket status emails', () => {
  it('status-only change to closed: exactly one email with the number in the subject; the saved reply is kept', async () => {
    const f = fake();
    const r = await respond(jwt, statusOnly('closed'), f.deps);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ saved: true, status: 'closed', email: { sent: true, kind: 'status' }, notice: { sent: true }, timeline: 'saved' });
    expect(f.saves).toEqual([{ status: 'closed' }]);
    expect(f.sent).toHaveLength(1);
    const m = f.sent[0];
    expect(m.subject).toBe('Your request is closed [BN-000123]');
    expect(m.text).toContain('Your request BN-000123 (Invoices) is now closed. If you still need help, reply to this email or send a new message from our contact page.');
    expect(m.from).toEqual({ name: 'B2BNEST Support', address: 'notifications@b2bnest.online' });
    expect(m.replyTo).toBe('support@b2bnest.online');
    expect(m.to).toBe('sam@acme.example');
    expect(m.idempotencyKey).toMatch(/^support-status-.+-closed-\d+$/);
    expect(f.events).toEqual([[{ ticket_id: ID, actor_id: ADMIN, kind: 'status', body: null, meta: { from: 'in_progress', to: 'closed', emailed: true } }]]);
    expect(f.audits).toEqual([expect.objectContaining({ action: AUDIT_ACTION,
      details: { status: 'closed', category: 'Bug Report', emailed: true, status_only: true, status_notice: 'sent' } })]);
    expect(JSON.stringify(f.audits)).not.toMatch(/acme|Invoices|closed\. If/);
  });

  it('resolved wording, escaped in the HTML, and plain wording without a number', () => {
    const m = statusEmail('completed', 'Bills <b>', 'BN-000123');
    expect(m.subject).toBe('Your request is resolved [BN-000123]');
    expect(m.text).toContain('We have marked your request BN-000123 (Bills <b>) as resolved. If this did not solve it, reply to this email and we will look again.');
    expect(m.html).toContain('Bills &lt;b&gt;');
    expect(m.html).not.toContain('<b>)');
    expect(statusEmail('closed', 'Bills', null).subject).toBe('Your request is closed');
    expect(`${m.subject}${m.text}${m.html}`).not.toContain('—');
  });

  it('with reply text: ONE combined email, the reply plus a line naming the new status', async () => {
    const f = fake();
    const r = await respond(jwt, { id: ID, response: 'Refund issued.', status: 'completed', email: true, notify: true }, f.deps);
    expect(f.sent).toHaveLength(1);
    expect(f.sent[0].subject).toBe('Re: Invoices [BN-000123]');
    expect(f.sent[0].text).toMatch(/Refund issued\.\n\nWe have marked this request as resolved\./);
    expect(r.body).toMatchObject({ email: { sent: true, kind: 'reply_and_status' }, notice: { sent: true } });
    expect(f.events[0].map((e) => [e.kind, e.meta])).toEqual([
      ['status', { from: 'in_progress', to: 'completed', emailed: true, via: 'reply' }],
      ['reply', { emailed: true }],
    ]);
  });

  it('in_progress or back to open sends nothing', async () => {
    for (const [from, to] of [['open', 'in_progress'], ['closed', 'open']]) {
      const f = fake({ row: { status: from } });
      const r = await respond(jwt, statusOnly(to), f.deps);
      expect(r.body).toMatchObject({ saved: true, email: { sent: false, reason: 'no_reply_text' } });
      expect(r.body.notice).toBeUndefined();
      expect(f.sent).toHaveLength(0);
      expect(f.events[0][0].meta).toEqual({ from, to });
    }
  });

  it('unticked: sends nothing and records not_requested', async () => {
    const f = fake();
    const r = await respond(jwt, statusOnly('closed', { notify: false }), f.deps);
    expect(f.sent).toHaveLength(0);
    expect(r.body).toMatchObject({ saved: true, notice: { sent: false, reason: 'not_requested' } });
    expect(f.events[0][0].meta).toEqual({ from: 'in_progress', to: 'closed', emailed: false, not_sent: 'not_requested' });
    // A reply emailed but the status box unticked: the reply goes alone, without the status line.
    const g = fake();
    await respond(jwt, { id: ID, response: 'Done.', status: 'closed', email: true, notify: false }, g.deps);
    expect(g.sent).toHaveLength(1);
    expect(g.sent[0].text).not.toContain('now closed');
  });

  it('the same status again sends nothing and saves nothing', async () => {
    const f = fake({ row: { status: 'closed' } });
    const r = await respond(jwt, statusOnly('closed'), f.deps);
    expect(r.body).toMatchObject({ saved: false, unchanged: true });
    expect(f.saves).toHaveLength(0);
    expect(f.sent).toHaveLength(0);
    expect(f.audits).toHaveLength(0);
  });

  it('a notice for this ticket and status in the last hour: no second email, recorded as duplicate', async () => {
    const f = fake({ seen: true });
    const r = await respond(jwt, statusOnly('closed'), f.deps);
    expect(f.checks).toEqual(['closed@2026-12-24T14:00:00.000Z']);
    expect(f.sent).toHaveLength(0);
    expect(r.body).toMatchObject({ saved: true, notice: { sent: false, reason: 'duplicate' } });
    expect(f.events[0][0].meta).toMatchObject({ emailed: false, not_sent: 'duplicate' });
  });

  it('no account email (a contact ticket from someone without an account): records no_email', async () => {
    for (const f of [fake({ email: null }), fake({ row: { user_id: null } })]) {
      const r = await respond(jwt, statusOnly('completed'), f.deps);
      expect(f.sent).toHaveLength(0);
      expect(r.body).toMatchObject({ saved: true, notice: { sent: false, reason: 'no_email' } });
      expect(f.events[0][0].meta).toMatchObject({ emailed: false, not_sent: 'no_email' });
    }
  });

  it('works when the events table is missing: saves and emails, no duplicate check possible', async () => {
    for (const events of ['missing', 'none'] as const) {
      const f = fake({ events });
      const r = await respond(jwt, statusOnly('closed'), f.deps);
      expect(r.body).toMatchObject({ saved: true, notice: { sent: true }, timeline: 'not_available' });
      expect(f.sent).toHaveLength(1);
    }
  });

  it('older callers that send only `email` still decide the notice with it', async () => {
    const f = fake();
    await respond(jwt, { id: ID, response: '', status: 'closed', email: false }, f.deps);
    expect(f.sent).toHaveLength(0);
    const g = fake();
    await respond(jwt, { id: ID, response: '', status: 'closed', email: true }, g.deps);
    expect(g.sent).toHaveLength(1);
    expect(g.sent[0].subject).toBe('Your request is closed [BN-000123]');
  });

  it('the live function checks the timeline for an emailed status event in the window', () => {
    const src = readFileSync('supabase/functions/admin-support-respond/index.ts', 'utf8');
    expect(src).toMatch(/eq\("meta->>emailed", "true"\)/);
    expect(src).toMatch(/gte\("created_at", sinceIso\)/);
  });
});
