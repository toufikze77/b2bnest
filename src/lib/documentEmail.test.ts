import { describe, expect, it, vi } from 'vitest';
import { attachmentName, bytesToBase64, defaultEmailMessage, defaultEmailSubject, documentEmailApi, emailAvailability, formatBytes } from './documentEmail';

describe('emailAvailability', () => {
  const draft = { status: 'draft', client_email: 'accounts@client.example', archived_at: null };
  const ON = { configured: true, sender: 'notifications@b2bnest.online' };
  it('not configured (or not known yet): "not available yet" with an honest reason, whatever the document', () => {
    for (const c of [{ configured: false }, { configured: false, reason: 'not_configured' as const }, null]) {
      const a = emailAvailability('invoice', draft, c);
      expect(a).toMatchObject({ label: 'Email to customer (not available yet)', enabled: false });
      expect(a.reason).toBe('Emailing from B2BNEST isn’t switched on yet. Download the PDF and send it yourself.');
    }
  });
  it('not on the allowlist, or email not verified: the same "not available yet" item with the right reason', () => {
    expect(emailAvailability('invoice', draft, { configured: false, reason: 'not_allowed' })).toEqual({
      label: 'Email to customer (not available yet)', enabled: false, again: false,
      reason: 'Emailing from B2BNEST isn’t switched on for your account yet. Download the PDF and send it yourself.',
    });
    expect(emailAvailability('quote', draft, { configured: false, reason: 'email_not_verified' })).toEqual({
      label: 'Email to customer (not available yet)', enabled: false, again: false, reason: 'Verify your email address to use this.',
    });
  });
  it('disabled with a reason: archived, paid invoice, no email, invalid email', () => {
    expect(emailAvailability('invoice', { ...draft, archived_at: '2026-10-16T00:00:00Z' }, ON)).toMatchObject({ enabled: false, reason: 'Archived invoices can’t be emailed. Restore it first.' });
    expect(emailAvailability('invoice', { ...draft, status: 'paid' }, ON)).toMatchObject({ enabled: false, reason: 'This invoice is paid, so it isn’t emailed.' });
    expect(emailAvailability('quote', { ...draft, client_email: '  ' }, ON)).toMatchObject({ enabled: false, reason: 'Add the customer’s email address first (Edit the quote).' });
    for (const bad of ['nope', 'a@b', 'a@b.com, c@d.com', 'Name <a@b.com>', 'a@b.com\nBcc: x@y.com']) {
      expect(emailAvailability('invoice', { ...draft, client_email: bad }, ON)).toMatchObject({ enabled: false, reason: 'The customer email address isn’t valid. Edit the invoice to fix it.' });
    }
  });
  it('drafts: Email to customer; already sent (or overdue): Email again with the extra line', () => {
    expect(emailAvailability('invoice', draft, ON)).toEqual({ label: 'Email to customer', enabled: true, again: false });
    expect(emailAvailability('invoice', { ...draft, status: null }, ON)).toEqual({ label: 'Email to customer', enabled: true, again: false });
    expect(emailAvailability('invoice', { ...draft, status: 'sent' }, ON)).toEqual({ label: 'Email again', enabled: true, again: true });
    expect(emailAvailability('quote', { ...draft, status: 'sent' }, ON)).toEqual({ label: 'Email again', enabled: true, again: true });
  });
});

describe('default wording (same as the server)', () => {
  const inv = { kind: 'invoice' as const, number: 'INV-1001', clientName: 'Priya Shah', business: 'Acme Trading Ltd', total: 1250, currency: 'GBP', date: '2026-11-01' };
  it('subject and message', () => {
    expect(defaultEmailSubject(inv)).toBe('Invoice INV-1001 from Acme Trading Ltd');
    expect(defaultEmailMessage(inv)).toBe('Hello Priya Shah,\n\nPlease find invoice INV-1001 attached, total 1,250.00 GBP, due 1 Nov 2026.\n\nSent by Acme Trading Ltd using B2BNEST.');
    expect(defaultEmailMessage({ ...inv, kind: 'quote', number: 'Q-501', date: '2026-11-15', clientName: null }))
      .toBe('Hello there,\n\nPlease find quote Q-501 attached, total 1,250.00 GBP, valid until 15 Nov 2026.\n\nSent by Acme Trading Ltd using B2BNEST.');
    expect(defaultEmailSubject({ ...inv, kind: 'quote', number: 'Q-501', business: null })).toBe('Quote Q-501');
    expect(defaultEmailSubject({ ...inv, business: 'Evil\r\nBcc: x@y.com <a>' })).toBe('Invoice INV-1001 from Evil Bcc: x@y.com a');
  });
  it('attachment name and size', () => {
    expect(attachmentName('invoice', 'INV-1001')).toBe('INV-1001.pdf');
    expect(attachmentName('invoice', '../../etc/pass wd\r\n"x')).toBe('etc-pass-wd-x.pdf');
    expect(attachmentName('quote', null)).toBe('quote.pdf');
    expect([formatBytes(900), formatBytes(34_000), formatBytes(2_500_000)]).toEqual(['900 bytes', '33 KB', '2.4 MB']);
    expect(atob(bytesToBase64(new TextEncoder().encode('%PDF-1.4')))).toBe('%PDF-1.4');
  });
});

describe('documentEmailApi', () => {
  const client = (invoke: (name: string, opts?: { method?: string; body?: unknown }) => Promise<{ data: unknown; error: unknown }>) => ({ functions: { invoke: vi.fn(invoke) } });
  it('access(): a GET to send-document-email; the sender comes from the server; anything odd means not available', async () => {
    const c = client(async () => ({ data: { configured: true, sender: 'notifications@b2bnest.online' }, error: null }));
    expect(await documentEmailApi(c).access()).toEqual({ configured: true, sender: 'notifications@b2bnest.online' });
    expect(c.functions.invoke).toHaveBeenCalledWith('send-document-email', { method: 'GET' });
    const get = (data: unknown, error: unknown = null) => documentEmailApi(client(async () => ({ data, error }))).access();
    expect(await get({ configured: true })).toEqual({ configured: true }); // no sender reported: none invented
    expect(await get({ configured: true, sender: 'Display <x@y.example>' })).toEqual({ configured: true }); // only a plain address is used
    expect(await get({ configured: false, reason: 'not_allowed' })).toEqual({ configured: false, reason: 'not_allowed' });
    expect(await get({ configured: false, reason: 'email_not_verified' })).toEqual({ configured: false, reason: 'email_not_verified' });
    expect(await get({ configured: false, reason: 'something-else' })).toEqual({ configured: false, reason: 'not_configured' });
    expect(await get(null, { message: 'Function not found' })).toEqual({ configured: false, reason: 'not_configured' }); // not deployed
    expect(await documentEmailApi(client(async () => { throw new Error('offline'); })).access()).toEqual({ configured: false, reason: 'not_configured' });
  });
  it('send(): only kind, id, subject, message, the PDF and an attempt id are sent, never an address', async () => {
    const c = client(async () => ({ data: { success: true, status: 'accepted_by_provider', recipient: 'accounts@client.example' }, error: null }));
    const r = await documentEmailApi(c).send({ kind: 'invoice', id: 'i1', subject: 'S', message: 'M', pdfBase64: 'JVBERg==' });
    expect(r).toEqual({ ok: true, recipient: 'accounts@client.example' });
    const body = c.functions.invoke.mock.calls[0][1]!.body as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['attempt_id', 'id', 'kind', 'message', 'pdf_base64', 'subject']);
  });
  it('send(): the attempt id is reused only to retry an unknown outcome; any clear answer starts a fresh one', async () => {
    const answers = [
      { data: null, error: { context: { json: async () => ({ success: false, code: 'uncertain', sent: 'unknown', error: 'Check first' }) } } },
      { data: { success: true, status: 'accepted_by_provider', recipient: 'a@client.example' }, error: null },
      { data: { success: true, status: 'accepted_by_provider', recipient: 'a@client.example' }, error: null },
    ];
    const c = client(async () => answers.shift()!);
    const api = documentEmailApi(c);
    const input = { kind: 'invoice' as const, id: 'doc-retry', subject: 's', message: 'm', pdfBase64: 'x' };
    await api.send(input); await api.send(input); await api.send(input);
    const ids = c.functions.invoke.mock.calls.map((call) => (call[1]!.body as { attempt_id: string }).attempt_id);
    expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(ids[1]).toBe(ids[0]); // retry after "may or may not have been sent": same key, no second email
    expect(ids[2]).not.toBe(ids[0]); // after a success: a new attempt
  });
  it('send(): the server’s plain reason is passed on; unknown outcomes are never shown as success', async () => {
    const httpError = (b: unknown) => ({ data: null, error: { context: { json: async () => b } } });
    let r = await documentEmailApi(client(async () => httpError({ success: false, code: 'provider_auth_rejected', sent: 'not_sent', error: 'Wrong password' }))).send({ kind: 'invoice', id: 'i', subject: 's', message: 'm', pdfBase64: 'x' });
    expect(r).toEqual({ ok: false, error: 'Wrong password', code: 'provider_auth_rejected', sent: 'not_sent' });
    r = await documentEmailApi(client(async () => httpError({ success: false, code: 'uncertain', sent: 'unknown', error: 'Check first' }))).send({ kind: 'invoice', id: 'i', subject: 's', message: 'm', pdfBase64: 'x' });
    expect(r).toMatchObject({ ok: false, sent: 'unknown', error: 'Check first' });
    r = await documentEmailApi(client(async () => ({ data: null, error: { context: { json: async () => { throw new Error('not json'); } } } }))).send({ kind: 'invoice', id: 'i', subject: 's', message: 'm', pdfBase64: 'x' });
    expect(r).toMatchObject({ ok: false, sent: 'not_sent' });
    r = await documentEmailApi(client(async () => ({ data: { success: true }, error: null }))).send({ kind: 'invoice', id: 'i', subject: 's', message: 'm', pdfBase64: 'x' });
    expect(r).toMatchObject({ ok: false, sent: 'unknown' });
    r = await documentEmailApi(client(async () => { throw new Error('offline'); })).send({ kind: 'invoice', id: 'i', subject: 's', message: 'm', pdfBase64: 'x' });
    expect(r).toMatchObject({ ok: false, sent: 'not_sent' });
  });
});
