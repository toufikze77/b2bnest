// docs/support-loop: contact messages are stored for Admin, Support; replies to the confirmation reach support@;
// an admin's reply is saved and emailed by admin-support-respond.
import { describe, expect, it } from 'vitest';
import {
  CONFIRMATION_FOOTER, type ContactRow, type ContactStore, DEFAULT_INBOX, makeContactHandler, SUPPORT_ADDRESS,
} from '../../supabase/functions/send-contact-email/handler';
import { AUDIT_ACTION, type AuditRow, LIMITS, respond, type RespondDeps, type SupportRow } from '../../supabase/functions/admin-support-respond/handler';
import type { MailMessage, MailProvider, MailStatus } from '../../supabase/functions/_shared/mail-provider';
import { memoryQuotaStore } from '../../supabase/functions/_shared/email-quota';

function provider(statuses: MailStatus[] = []) {
  const sent: MailMessage[] = [];
  const p: MailProvider = {
    name: 'resend', fromAddress: 'notifications@b2bnest.online',
    send: async (m) => { sent.push(m); const status = statuses[sent.length - 1] ?? 'accepted'; return { status, provider: 'resend', stage: 'sent', reply: 'resend:x', ...(status === 'failed' ? { code: 'invalid' } : {}) }; },
  };
  return { p, sent };
}

// ------------------------------------------------------------------------------------------------ send-contact-email
describe('send-contact-email stores every message', () => {
  const user = { id: 'u1', email: 'me@acme.example', email_confirmed_at: '2026-01-01' };
  const form = { name: 'Sam <b>', email: 'sam@typed.example', subject: 'Invoices', message: 'Hello <script>x</script>\nSecond line' };
  const req = (body: unknown = form) => new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer t' }, body: JSON.stringify(body) });

  function memStore(o: { insertFails?: boolean; throws?: boolean } = {}) {
    const rows: (ContactRow & { at: string })[] = [];
    let clock = Date.parse('2026-12-23T10:00:00Z');
    const store: ContactStore = {
      recentDuplicate: async (r, since) => rows.some((x) => x.user_id === r.user_id && x.title === r.title && x.description === r.description && x.at >= since),
      insert: async (r) => {
        if (o.throws) throw new Error('boom');
        if (o.insertFails) return { ok: false, code: '42501' };
        rows.push({ ...r, at: new Date(clock).toISOString() }); return { ok: true };
      },
    };
    return { store, rows, tick: (ms: number) => { clock += ms; }, now: () => clock };
  }

  it('stores one feedback_requests row and sends two emails', async () => {
    const s = memStore(); const m = provider(); const logs: string[] = [];
    const h = makeContactHandler({ env: () => undefined, getUser: async () => user, mail: () => m.p, store: s.store, now: s.now, log: (x) => logs.push(x) }, {});
    const res = await h(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, stored: 'stored', team_email: 'sent', confirmation: 'sent' });
    expect(m.sent.map((x) => x.to)).toEqual([DEFAULT_INBOX, 'me@acme.example']);
    expect(s.rows).toHaveLength(1);
    expect(s.rows[0]).toMatchObject({
      user_id: 'u1', type: 'feedback', category: 'contact', title: 'Invoices', priority: 'medium', status: 'open',
      description: 'Name: Sam <b>\nEmail (as typed): sam@typed.example\n\nHello <script>x</script>\nSecond line',
    });
  });

  it('the confirmation has Reply-To support@ and says replies reach the support team', async () => {
    const m = provider();
    const h = makeContactHandler({ env: () => undefined, getUser: async () => user, mail: () => m.p, store: memStore().store }, {});
    await h(req());
    const confirmation = m.sent[1];
    expect(SUPPORT_ADDRESS).toBe('support@b2bnest.online');
    expect(confirmation.replyTo).toBe('support@b2bnest.online');
    expect(confirmation.from).toBeUndefined(); // the default sender, notifications@
    expect(confirmation.html).toContain(CONFIRMATION_FOOTER);
    expect(confirmation.text).toContain('You can reply to this email and it will reach our support team.');
    expect(`${confirmation.html} ${confirmation.text}`).not.toMatch(/do not reply/i);
    // The message to the team still replies to the address typed in the form.
    expect(m.sent[0].replyTo).toBe('sam@typed.example');
  });

  it('a failed insert does not fail the request when the email was sent, and is logged', async () => {
    for (const o of [{ insertFails: true }, { throws: true }]) {
      const s = memStore(o); const m = provider(); const logs: string[] = [];
      const h = makeContactHandler({ env: () => undefined, getUser: async () => user, mail: () => m.p, store: s.store, log: (x) => logs.push(x) }, {});
      const res = await h(req());
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ success: true, stored: 'failed', team_email: 'sent' });
      expect(logs.some((l) => l.includes('storing the message failed'))).toBe(true);
    }
  });

  it('the same user, subject and message within 10 minutes is stored once; after 10 minutes again', async () => {
    const s = memStore(); const m = provider();
    const h = makeContactHandler({ env: () => undefined, getUser: async () => user, mail: () => m.p, store: s.store, now: s.now }, {});
    await h(req()); s.tick(60_000);
    expect(await (await h(req())).json()).toMatchObject({ stored: 'duplicate' });
    await h(req({ ...form, message: 'A different message' }));
    expect(s.rows).toHaveLength(2);
    s.tick(10 * 60_000);
    await h(req());
    expect(s.rows).toHaveLength(3);
  });

  it('a message is never lost: stored even when the team email failed or is uncertain, and that counts as received', async () => {
    for (const status of ['failed', 'uncertain'] as const) {
      const s = memStore(); const m = provider([status]);
      const res = await makeContactHandler({ env: () => undefined, getUser: async () => user, mail: () => m.p, store: s.store }, {})(req());
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ stored: 'stored', team_email: status });
      expect(s.rows).toHaveLength(1);
    }
  });

  it('email not set up: stored and answered; neither worked: the old errors', async () => {
    const s = memStore();
    const ok = await makeContactHandler({ env: () => undefined, getUser: async () => user, mail: () => null, store: s.store }, {})(req());
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ stored: 'stored', team_email: 'not_set_up', confirmation: 'skipped' });
    const none = await makeContactHandler({ env: () => undefined, getUser: async () => user, mail: () => null, store: memStore({ insertFails: true }).store }, {})(req());
    expect(none.status).toBe(503);
    const failed = await makeContactHandler({ env: () => undefined, getUser: async () => user, mail: () => provider(['failed']).p, store: memStore({ insertFails: true }).store }, {})(req());
    expect(failed.status).toBe(502);
  });
});

// ------------------------------------------------------------------------------------------------ admin-support-respond
const ADMIN = '11111111-2222-4333-8444-555555555555';
const REQ_ID = '6f1c2a1e-1b2c-4d3e-8f90-123456789abc';
const REQUESTER = '22222222-3333-4444-8555-666666666666';
const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = (aal: string) => `${b64({ alg: 'HS256' })}.${b64({ sub: ADMIN, aal })}.sig`;

function adminFake(o: { roles?: string[] | null; row?: SupportRow | null; email?: string | null; saveFails?: boolean; mail?: MailStatus[]; noProvider?: boolean } = {}) {
  const m = provider(o.mail);
  const saves: unknown[] = []; const audits: AuditRow[] = []; const logs: string[] = [];
  const deps: RespondDeps = {
    getUser: async () => ({ id: ADMIN, email: 'admin@b2bnest.online' }),
    roles: async () => (o.roles === undefined ? ['super_admin'] : o.roles),
    loadRow: async () => ({ row: o.row === undefined ? { id: REQ_ID, user_id: REQUESTER, title: 'Invoices <help>', category: 'contact' } : o.row }),
    saveRow: async (_id, patch) => { saves.push(patch); return o.saveFails ? { ok: false, code: 'x' } : { ok: true }; },
    requesterEmail: async () => (o.email === undefined ? 'sam@acme.example' : o.email),
    audit: async (row) => { audits.push(row); return { ok: true }; },
    mail: () => (o.noProvider ? null : m.p),
    quota: memoryQuotaStore(),
    log: (x) => logs.push(x),
  };
  return { deps, sent: m.sent, saves, audits, logs };
}
const body = (over: Record<string, unknown> = {}) => ({ id: REQ_ID, response: 'Thanks <b>Sam</b> & team\nAll fixed.', status: 'completed', email: true, ...over });

describe('admin-support-respond', () => {
  it('refuses anyone who is not an admin (403), and saves and sends nothing', async () => {
    for (const roles of [['user'], ['owner', 'manager'], [], null]) {
      const f = adminFake({ roles });
      const r = await respond(jwt('aal2'), body(), f.deps);
      expect(r.status).toBe(403);
      expect(r.body.error).toBe('not_authorized');
      expect(f.saves).toHaveLength(0);
      expect(f.sent).toHaveLength(0);
    }
    expect((await respond('', body(), adminFake().deps)).status).toBe(401);
    expect((await respond(jwt('aal1'), body(), adminFake().deps)).body.error).toBe('mfa_required');
  });

  it('an admin or super admin: saves, emails the requester and writes the audit row', async () => {
    for (const roles of [['admin'], ['super_admin']]) {
      const f = adminFake({ roles });
      const r = await respond(jwt('aal2'), body(), f.deps);
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ saved: true, status: 'completed', email: { sent: true }, audited: true });
      expect(f.saves).toEqual([{ admin_response: 'Thanks <b>Sam</b> & team\nAll fixed.', status: 'completed' }]);
      expect(f.sent).toHaveLength(1);
      const m = f.sent[0];
      expect(m.to).toBe('sam@acme.example');
      expect(m.from).toEqual({ name: 'B2BNEST Support', address: 'notifications@b2bnest.online' });
      expect(m.replyTo).toBe('support@b2bnest.online');
      expect(m.subject).toBe('Re: Invoices <help>');
      expect(f.audits).toEqual([expect.objectContaining({ admin_id: ADMIN, action: AUDIT_ACTION, target_type: 'feedback_requests', target_id: REQ_ID,
        details: expect.objectContaining({ status: 'completed', emailed: true }) })]);
    }
  });

  it('escapes HTML in the reply and the title; the plain text keeps the words', async () => {
    const f = adminFake();
    await respond(jwt('aal2'), body(), f.deps);
    const m = f.sent[0];
    expect(m.html).toContain('Thanks &lt;b&gt;Sam&lt;/b&gt; &amp; team<br>All fixed.');
    expect(m.html).not.toContain('<b>Sam</b>');
    expect(m.html).toContain('Invoices &lt;help&gt;');
    expect(m.text).toContain('Thanks <b>Sam</b> & team\nAll fixed.');
    expect(m.text).toContain('report abuse, email info@b2bnest.online');
    expect(m.text).toContain('https://www.b2bnest.online/contact');
  });

  it('no email address, unticked, or no reply text: saved only, with the reason', async () => {
    const noEmail = adminFake({ email: null });
    expect((await respond(jwt('aal2'), body(), noEmail.deps)).body).toMatchObject({ saved: true, email: { sent: false, reason: 'no_email' } });
    expect(noEmail.saves).toHaveLength(1);
    const unticked = adminFake();
    expect((await respond(jwt('aal2'), body({ email: false }), unticked.deps)).body).toMatchObject({ email: { sent: false, reason: 'not_requested' } });
    expect(unticked.sent).toHaveLength(0);
    const empty = adminFake();
    expect((await respond(jwt('aal2'), body({ response: '  ', status: 'in_progress' }), empty.deps)).body).toMatchObject({ email: { sent: false, reason: 'no_reply_text' } });
    expect(empty.saves).toEqual([{ admin_response: null, status: 'in_progress' }]);
    expect((await respond(jwt('aal2'), body(), adminFake({ noProvider: true }).deps)).body).toMatchObject({ email: { sent: false, reason: 'not_set_up' } });
  });

  it('a failed or uncertain email is reported, not hidden', async () => {
    expect((await respond(jwt('aal2'), body(), adminFake({ mail: ['failed'] }).deps)).body).toMatchObject({ saved: true, email: { sent: false, reason: 'failed', code: 'invalid' } });
    expect((await respond(jwt('aal2'), body(), adminFake({ mail: ['uncertain'] }).deps)).body).toMatchObject({ email: { sent: false, reason: 'uncertain' } });
  });

  it('only the real statuses; a failed save emails nothing; an unknown request is 404', async () => {
    for (const status of ['pending', 'resolved', '']) expect((await respond(jwt('aal2'), body({ status }), adminFake().deps)).status).toBe(400);
    const fails = adminFake({ saveFails: true });
    expect((await respond(jwt('aal2'), body(), fails.deps)).status).toBe(500);
    expect(fails.sent).toHaveLength(0);
    expect((await respond(jwt('aal2'), body(), adminFake({ row: null }).deps)).status).toBe(404);
    expect((await respond(jwt('aal2'), body({ response: 'x'.repeat(5001) }), adminFake().deps)).status).toBe(400);
  });

  it(`rate limited: at most ${LIMITS.requesterDay} reply emails a day to one requester (the reply is still saved)`, async () => {
    const f = adminFake();
    for (let i = 0; i < LIMITS.requesterDay; i++) await respond(jwt('aal2'), body({ response: `Reply ${i}` }), f.deps);
    const r = await respond(jwt('aal2'), body({ response: 'One more' }), f.deps);
    expect(r.body).toMatchObject({ saved: true, email: { sent: false, reason: 'limit' } });
    expect(f.sent).toHaveLength(LIMITS.requesterDay);
  });
});
