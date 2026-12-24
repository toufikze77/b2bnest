// docs/admin-tickets: the contact emails and the admin reply carry the platform ticket number (BN-000123) when the
// database gave one, and are exactly as before when it did not; admin-support-respond adds the reply and status change
// to the timeline, and keeps working when that table does not exist yet.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type ContactStore, contactSubjects, makeContactHandler } from '../../supabase/functions/send-contact-email/handler';
import { replyEmail, respond, type RespondDeps, type SupportRow, type TicketEvent } from '../../supabase/functions/admin-support-respond/handler';
import type { MailMessage, MailProvider } from '../../supabase/functions/_shared/mail-provider';
import { memoryQuotaStore } from '../../supabase/functions/_shared/email-quota';

function provider() {
  const sent: MailMessage[] = [];
  const p: MailProvider = {
    name: 'resend', fromAddress: 'notifications@b2bnest.online',
    send: async (m) => { sent.push(m); return { status: 'accepted', provider: 'resend', stage: 'sent', reply: 'resend:x' }; },
  };
  return { p, sent };
}

describe('send-contact-email: the ticket number in both emails', () => {
  const user = { id: 'u1', email: 'me@acme.example', email_confirmed_at: '2026-01-01' };
  const form = { name: 'Sam', email: 'sam@typed.example', subject: 'Invoices', message: 'Hello' };
  const req = () => new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer t' }, body: JSON.stringify(form) });
  const store = (o: { ticket?: string | null; fails?: boolean; dup?: boolean | string } = {}): ContactStore & { inserted: number } => {
    const s = {
      inserted: 0,
      recentDuplicate: async () => o.dup ?? false,
      insert: async () => { s.inserted++; return o.fails ? { ok: false, code: '42501' } : { ok: true, ticket_number: o.ticket ?? null }; },
    };
    return s;
  };

  it('with a number: team subject "[B2BNest Contact] <subject> [BN-…]", confirmation "We received your message [BN-…]", reference in the body', async () => {
    const m = provider();
    const res = await makeContactHandler({ env: () => undefined, getUser: async () => user, mail: () => m.p, store: store({ ticket: 'BN-000123' }) }, {})(req());
    expect(await res.json()).toMatchObject({ success: true, stored: 'stored', ticket_number: 'BN-000123' });
    expect(m.sent.map((x) => x.subject)).toEqual(['[B2BNest Contact] Invoices [BN-000123]', 'We received your message [BN-000123]']);
    expect(m.sent[0].html).toContain('<strong>Reference:</strong> BN-000123');
    expect(m.sent[1].text).toContain('Your reference: BN-000123');
    expect(m.sent[1].html).toContain('Your reference: <strong>BN-000123</strong>');
  });

  it('without a number (SQL not applied, or storing failed): exactly the old subjects and no reference line', async () => {
    for (const s of [store({ ticket: null }), store({ fails: true })]) {
      const m = provider();
      const res = await makeContactHandler({ env: () => undefined, getUser: async () => user, mail: () => m.p, store: s }, {})(req());
      expect(res.status).toBe(200);
      expect(await res.json()).not.toHaveProperty('ticket_number');
      expect(m.sent.map((x) => x.subject)).toEqual(['[B2BNest Contact] Invoices', 'We received your message - B2BNest']);
      expect(m.sent.map((x) => `${x.text ?? ''}${x.html}`).join('')).not.toMatch(/reference/i);
    }
  });

  it('a number that is not BN-digits is never used (the database is the only source)', async () => {
    const m = provider();
    await makeContactHandler({ env: () => undefined, getUser: async () => user, mail: () => m.p, store: store({ ticket: 'BN-12<script>' }) }, {})(req());
    expect(m.sent[0].subject).toBe('[B2BNest Contact] Invoices');
    expect(contactSubjects('X', null)).toEqual({ team: '[B2BNest Contact] X', confirmation: 'We received your message - B2BNest' });
  });

  it('a double send within 10 minutes is stored once and both emails carry the first message\'s number', async () => {
    const m = provider(); const s = store({ dup: 'BN-000007' });
    const res = await makeContactHandler({ env: () => undefined, getUser: async () => user, mail: () => m.p, store: s }, {})(req());
    expect(await res.json()).toMatchObject({ stored: 'duplicate', ticket_number: 'BN-000007' });
    expect(s.inserted).toBe(0);
    expect(m.sent[1].subject).toBe('We received your message [BN-000007]');
  });

  it('email not set up: the number is still returned', async () => {
    const res = await makeContactHandler({ env: () => undefined, getUser: async () => user, mail: () => null, store: store({ ticket: 'BN-000009' }) }, {})(req());
    expect(await res.json()).toMatchObject({ team_email: 'not_set_up', ticket_number: 'BN-000009' });
  });

  it('the live function picks its own id and reads the number back separately, so a missing column never makes a second insert', () => {
    const src = readFileSync('supabase/functions/send-contact-email/index.ts', 'utf8');
    expect(src).toMatch(/crypto\.randomUUID\(\)/);
    expect(src).toMatch(/select\("ticket_number"\)\.eq\("id", id\)/);
    expect(src.match(/\.insert\(/g)).toHaveLength(1);
  });
});

const ADMIN = '11111111-2222-4333-8444-555555555555';
const REQ_ID = '6f1c2a1e-1b2c-4d3e-8f90-123456789abc';
const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = `${b64({ alg: 'HS256' })}.${b64({ sub: ADMIN, aal: 'aal2' })}.sig`;

function fake(o: { row?: Partial<SupportRow>; events?: 'ok' | 'missing' | 'fails' | 'none' } = {}) {
  const m = provider(); const events: TicketEvent[][] = []; const logs: string[] = [];
  const deps: RespondDeps = {
    getUser: async () => ({ id: ADMIN, email: 'admin@b2bnest.online' }),
    roles: async () => ['super_admin'],
    loadRow: async () => ({ row: { id: REQ_ID, user_id: 'u2', title: 'Invoices', category: 'contact', status: 'open', ...o.row } }),
    saveRow: async () => ({ ok: true }),
    requesterEmail: async () => 'sam@acme.example',
    audit: async () => ({ ok: true }),
    mail: () => m.p,
    quota: memoryQuotaStore(),
    log: (x) => logs.push(x),
    ...(o.events === 'none' ? {} : {
      events: async (rows: TicketEvent[]) => {
        events.push(rows);
        if (o.events === 'missing') return { ok: false, missing: true, code: 'PGRST205' };
        if (o.events === 'fails') return { ok: false, code: '42501' };
        return { ok: true };
      },
    }),
  };
  return { deps, sent: m.sent, events, logs };
}
const body = { id: REQ_ID, response: 'All fixed.', status: 'completed', email: true };

describe('admin-support-respond: the number and the timeline', () => {
  it('subject "Re: <title> [BN-…]" and the reference in the body', async () => {
    const f = fake({ row: { ticket_number: 'BN-000123' } });
    await respond(jwt, body, f.deps);
    expect(f.sent[0].subject).toBe('Re: Invoices [BN-000123]');
    expect(f.sent[0].text).toContain('Your reference: BN-000123');
    expect(f.sent[0].html).toContain('Your reference: <strong>BN-000123</strong>');
  });

  it('no number: the subject and body are exactly as before', async () => {
    const f = fake({ row: { ticket_number: null } });
    await respond(jwt, body, f.deps);
    expect(f.sent[0].subject).toBe('Re: Invoices');
    expect(replyEmail('Invoices', 'All fixed.')).toEqual(replyEmail('Invoices', 'All fixed.', null));
    expect(replyEmail('Invoices', 'x', 'BN-1<b>').subject).toBe('Re: Invoices');
  });

  it('writes a status event and a reply event with exactly the emailed text', async () => {
    const f = fake({ row: { ticket_number: 'BN-000123' } });
    const r = await respond(jwt, body, f.deps);
    expect(r.body).toMatchObject({ saved: true, email: { sent: true }, timeline: 'saved' });
    expect(f.events).toEqual([[
      { ticket_id: REQ_ID, actor_id: ADMIN, kind: 'status', body: null, meta: { from: 'open', to: 'completed', emailed: true, via: 'reply' } },
      { ticket_id: REQ_ID, actor_id: ADMIN, kind: 'reply', body: 'All fixed.', meta: { emailed: true } },
    ]]);
    expect(f.sent[0].text).toContain('All fixed.');
  });

  it('a reply saved but not emailed is recorded as such; the same status writes no status event', async () => {
    const f = fake({ row: { status: 'completed' } });
    await respond(jwt, { ...body, email: false }, f.deps);
    expect(f.events).toEqual([[{ ticket_id: REQ_ID, actor_id: ADMIN, kind: 'reply', body: 'All fixed.', meta: { emailed: false, not_sent: 'not_requested' } }]]);
  });

  it('without the events table (SQL not applied): saves, emails and answers exactly as before, logging nothing', async () => {
    for (const events of ['missing', 'none'] as const) {
      const f = fake({ events });
      const r = await respond(jwt, body, f.deps);
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ saved: true, status: 'completed', email: { sent: true }, audited: true, timeline: 'not_available' });
      expect(f.sent).toHaveLength(1);
      expect(f.logs.filter((l) => l.includes('timeline'))).toEqual([]);
    }
  });

  it('a timeline write that fails is logged by code only and never undoes the reply', async () => {
    const f = fake({ events: 'fails' });
    const r = await respond(jwt, body, f.deps);
    expect(r.body).toMatchObject({ saved: true, email: { sent: true }, timeline: 'failed' });
    expect(f.logs).toContain('admin-support-respond: timeline not written');
  });

  it('the live function feature-detects the column and the table', () => {
    const src = readFileSync('supabase/functions/admin-support-respond/index.ts', 'utf8');
    expect(src).toMatch(/"42703"/);
    expect(src).toMatch(/"PGRST205"/);
    expect(src).toMatch(/from\("platform_ticket_events"\)\.insert/);
  });
});
