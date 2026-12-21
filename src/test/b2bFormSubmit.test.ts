// docs/security-2 item 4: the public lead form (supabase/functions/b2b-form-submit/handler.ts). Fakes only: no database,
// no paid AI.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  AI_DAILY_CAP_DEFAULT, ColumnMissing, firstForwardedIp, IP_DAILY_LIMIT, makeFormHandler, MIN_ELAPSED_MS, RATE_LIMITED_MESSAGE,
  type FormDeps,
} from '../../supabase/functions/b2b-form-submit/handler';

const lead = {
  company_name: 'Acme Ltd', contact_name: 'Sam', email: 'sam@acme.example', message: 'We need help with invoices.',
  website: '', elapsed_ms: 20_000,
};
const req = (body: unknown, ip = '203.0.113.7, 10.0.0.1') =>
  new Request('http://x', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify(body) });

function setup(o: { env?: Record<string, string>; ipColumn?: boolean; ipCountFails?: boolean; aiCountFails?: boolean } = {}) {
  const rows: Record<string, unknown>[] = [];
  let aiCalls = 0;
  const deps: FormDeps = {
    env: (n) => o.env?.[n],
    hashIp: async (ip) => `h:${ip}`,
    countForIp: async (h) => {
      if (o.ipColumn === false) throw new ColumnMissing();
      if (o.ipCountFails) throw new Error('db');
      return rows.filter((r) => r.ip_hash === h).length;
    },
    countAiScored: async () => {
      if (o.aiCountFails) throw new Error('db');
      return rows.filter((r) => r.ai_analysis !== null).length;
    },
    insert: async (row) => { rows.push({ ...row }); return `id-${rows.length}`; },
    scoreLead: async () => { aiCalls++; return { analysis: { score: 80 }, score: 80 }; },
    log: () => {},
  };
  return { h: makeFormHandler(deps, {}), rows, aiCalls: () => aiCalls };
}

describe('lead form: bot friction', () => {
  it('a filled honeypot is quietly accepted but nothing is stored and no AI is called', async () => {
    const s = setup();
    const r = await s.h(req({ ...lead, website: 'https://spam.example' }));
    expect(r.status).toBe(200);
    expect((await r.json()).success).toBe(true);
    expect([s.rows.length, s.aiCalls()]).toEqual([0, 0]);
  });

  it(`sent less than ${MIN_ELAPSED_MS / 1000} seconds after the page opened, or with no timing: quietly dropped`, async () => {
    const s = setup();
    expect((await s.h(req({ ...lead, elapsed_ms: 500 }))).status).toBe(200);
    const { elapsed_ms: _drop, ...noTiming } = lead;
    expect((await s.h(req(noTiming))).status).toBe(200);
    expect(s.rows).toHaveLength(0);
  });

  it('a real visitor is stored with an AI score', async () => {
    const s = setup();
    const b = await (await s.h(req(lead))).json();
    expect(b).toMatchObject({ success: true, id: 'id-1', ai_score: 80 });
    expect(s.rows).toHaveLength(1);
  });
});

describe('lead form: 10 per IP per day', () => {
  it('uses the first x-forwarded-for address', () => {
    expect(firstForwardedIp(new Headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }))).toBe('203.0.113.7');
  });

  it('the 11th from the same IP is 429; another IP still works', async () => {
    const s = setup({ env: { B2B_FORM_AI_DAILY_CAP: '0' } });
    for (let i = 0; i < IP_DAILY_LIMIT; i++) expect((await s.h(req(lead))).status).toBe(200);
    const r = await s.h(req(lead));
    expect([r.status, (await r.json()).error]).toEqual([429, RATE_LIMITED_MESSAGE]);
    expect((await s.h(req(lead, '198.51.100.9'))).status).toBe(200);
  });

  it('before the ip_hash column exists: a per-instance count still limits, and leads are stored without ip_hash', async () => {
    const s = setup({ ipColumn: false, env: { B2B_FORM_AI_DAILY_CAP: '0' } });
    for (let i = 0; i < IP_DAILY_LIMIT; i++) expect((await s.h(req(lead))).status).toBe(200);
    expect((await s.h(req(lead))).status).toBe(429);
    expect(s.rows.every((r) => !('ip_hash' in r))).toBe(true);
  });
});

describe('lead form: the paid AI is capped', () => {
  it(`default cap ${AI_DAILY_CAP_DEFAULT}; over the cap the lead is STILL stored, without a score`, async () => {
    const s = setup({ env: { B2B_FORM_AI_DAILY_CAP: '2' } });
    for (const ip of ['1.1.1.1', '2.2.2.2', '3.3.3.3']) await s.h(req(lead, ip));
    expect(s.rows).toHaveLength(3);
    expect(s.aiCalls()).toBe(2);
    expect(s.rows[2]).toMatchObject({ ai_analysis: null, ai_score: null });
  });

  it('if the cap cannot be counted: stored, no AI', async () => {
    const s = setup({ aiCountFails: true });
    expect((await s.h(req(lead))).status).toBe(200);
    expect([s.rows.length, s.aiCalls()]).toEqual([1, 0]);
  });

  it('if the IP limiter errors: stored, no AI', async () => {
    const s = setup({ ipCountFails: true });
    expect((await s.h(req(lead))).status).toBe(200);
    expect([s.rows.length, s.aiCalls()]).toEqual([1, 0]);
  });
});

describe('lead form: page and function', () => {
  it('the page sends the honeypot and the time on the page', () => {
    const src = readFileSync('src/pages/B2BForm.tsx', 'utf8');
    expect(src).toContain('elapsed_ms: Date.now() - openedAt.current');
    expect(src).toMatch(/name="website"[^>]*tabIndex=\{-1\}/);
  });

  it('CORS stays narrowed', () => {
    expect(readFileSync('supabase/functions/b2b-form-submit/index.ts', 'utf8')).toContain('narrowServe(stdServe)');
  });
});
