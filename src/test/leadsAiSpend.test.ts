// docs/leads-ai-spend: the browser, the Edge Functions and the SQL agree; nothing reads the new tables directly.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  consentLabel, csvCell, csvFileName, EMAIL_PATTERN, LEAD_CONSENT_VERSION, LEAD_EMAIL_MAX, LEAD_LANGUAGE, LEAD_NAME_MAX,
  LEAD_RETENTION_MONTHS, LEAD_TOKEN, leadsCsv, MARKETING_CONSENT_TEXT, readLeadAnswer, validateLead, type LeadRow,
} from '@/lib/leads';
import { alertStatusText, FEATURE_NAMES, gbp, spendBanner, spendPercent, SPEND_DEFAULTS, type AiSpendMonth } from '@/lib/aiSpend';
import { readPublicAiAnswer } from '@/lib/publicHelpAi';
import { FEATURE_NAMES as EMAIL_FEATURE_NAMES } from '../../supabase/functions/ai-spend-check/email';

const root = join(__dirname, '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const sql = read('docs/leads-ai-spend/proposal.sql');
const fn = read('supabase/functions/public-help-ai/handler.ts');

describe('the same numbers and words everywhere', () => {
  it('lead limits and the consent wording version: browser = Edge Function', () => {
    expect(fn).toContain(`NAME_MAX_CHARS: ${LEAD_NAME_MAX},`);
    expect(fn).toContain(`EMAIL_MAX_CHARS: ${LEAD_EMAIL_MAX},`);
    expect(fn).toContain(`CONSENT_VERSION: "${LEAD_CONSENT_VERSION}",`);
    expect(fn).toContain(`LANGUAGE: "${LEAD_LANGUAGE}",`);
  });
  it('retention: 24 months in the browser, the SQL and the privacy policy', () => {
    expect(LEAD_RETENTION_MONTHS).toBe(24);
    expect(sql).toMatch(/public_leads_retention_months\(\) RETURNS integer[\s\S]{0,120}SELECT 24 --/);
    expect(read('src/pages/PrivacyPolicy.tsx')).toContain('we delete these details 24 months after we were last in touch');
  });
  it('the database checks the same name, email, version and language rules', () => {
    expect(sql).toContain("length(name) BETWEEN 1 AND 80");
    expect(sql).toContain("length(email) BETWEEN 6 AND 254");
    expect(sql).toContain("^[^[:space:]@]{1,64}@[^[:space:]@]+\\.[^[:space:]@]{2,}$");
    expect(EMAIL_PATTERN.source).toBe('^[^\\s@]{1,64}@[^\\s@]+\\.[^\\s@]{2,}$');
  });
  it('spend defaults: £50, 80%, 0.80 in the browser and the SQL', () => {
    expect(SPEND_DEFAULTS).toEqual({ THRESHOLD_GBP: 50, WARN_PERCENT: 80, GBP_PER_USD: 0.8 });
    expect(sql).toMatch(/threshold_gbp numeric\(10,2\) NOT NULL DEFAULT 50,/);
    expect(sql).toMatch(/warn_percent integer NOT NULL DEFAULT 80,/);
    expect(sql).toMatch(/gbp_per_usd numeric\(8,4\) NOT NULL DEFAULT 0\.80,/);
  });
  it('feature names: the admin card = the alert email', () => {
    expect(FEATURE_NAMES).toEqual(EMAIL_FEATURE_NAMES);
  });
  it('the marketing wording is the one asked for', () => {
    expect(MARKETING_CONSENT_TEXT).toBe('Email me product news and offers. You can unsubscribe at any time.');
  });
});

describe('the alert address is never in the repository', () => {
  it('not in the SQL, the functions or the front end (an admin types it in Admin, AI)', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(join(root, d))) { const p = `${d}/${f}`; if (statSync(join(root, p)).isDirectory()) walk(p); else files.push(p); } };
    walk('docs/leads-ai-spend'); walk('supabase/functions/ai-spend-check'); walk('src/lib'); walk('src/components/admin'); walk('src/pages/admin');
    for (const f of files) expect(read(f), f).not.toMatch(/gmail\.com/i);
    expect(sql).toMatch(/alert_email text,\n/); // no default address
  });
});

describe('no direct table access from the app', () => {
  it('the browser never reads or writes the new tables; only the admin_* functions and lead_unsubscribe', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(join(root, d))) { const p = `${d}/${f}`; if (statSync(join(root, p)).isDirectory()) walk(p); else if (/\.tsx?$/.test(p) && !/\.test\./.test(p)) files.push(p); } };
    walk('src');
    for (const f of files) {
      expect(read(f), f).not.toMatch(/from\(['"](public_leads|public_lead_visitors|ai_spend_settings|ai_spend_alerts|ai_spend_monthly)['"]\)/);
    }
  });
  it('the admin page sits under the admin layout (super admin + two-step sign-in), next to the other admin pages', () => {
    const app = read('src/App.tsx');
    const admin = app.slice(app.indexOf('<Route path="/admin"'), app.indexOf('</Route>', app.indexOf('<Route path="/admin"')));
    expect(admin).toContain('<Route path="leads" element={<AdminLeads />} />');
    expect(read('src/pages/admin/AdminLayout.tsx')).toContain("{ to: '/admin/leads', label: 'Leads', icon: Contact }");
  });
});

describe('lead form helpers', () => {
  it('validation: name required and at most 80 characters; email format and length', () => {
    expect(validateLead({ name: '', email: '', marketing: false })).toEqual({ name: 'Enter your name.', email: 'Enter your email address.' });
    expect(validateLead({ name: 'n'.repeat(81), email: 'a@b.co', marketing: false }).name).toMatch(/80 characters/);
    for (const email of ['a@b', 'a b@c.co', 'abc', `${'x'.repeat(250)}@e.co`, `${'x'.repeat(65)}@example.test`]) {
      expect(validateLead({ name: 'A', email, marketing: false }).email, email).toMatch(/valid email/);
    }
    expect(validateLead({ name: '  Ann  ', email: ' Ann@Example.test ', marketing: false })).toEqual({});
  });
  it('reads the function answers', () => {
    expect(readLeadAnswer({ available: true, ok: true })).toEqual({ kind: 'saved' });
    expect(readLeadAnswer({ available: false, reason: 'off' })).toEqual({ kind: 'off' });
    expect(readLeadAnswer({ error: 'invalid_email' })).toEqual({ kind: 'invalid', field: 'email' });
    expect(readLeadAnswer({ available: true, ok: false, reason: 'limited', message: 'Later.' })).toEqual({ kind: 'limited', text: 'Later.' });
    expect(readLeadAnswer(null)).toEqual({ kind: 'failed' });
    expect(readPublicAiAnswer({ available: true, ok: false, reason: 'lead_required' })).toEqual({ kind: 'lead_required' });
    expect(readPublicAiAnswer({ available: false, reason: 'paused' })).toEqual({ kind: 'off' });
  });
  it('unsubscribe tokens for leads', () => {
    expect(LEAD_TOKEN.test(`ld_${'0'.repeat(64)}`)).toBe(true);
    expect(LEAD_TOKEN.test('0'.repeat(64))).toBe(false);
    expect(sql).toContain("unsubscribe_token ~ '^ld_[0-9a-f]{64}$'");
  });
});

describe('admin list and exports', () => {
  const row = (over: Partial<LeadRow> = {}): LeadRow => ({
    name: 'Ann', email: 'ann@example.test', marketing_consent: false, consent_at: '2026-12-10T10:00:00Z', consent_text_version: 'lead-form-v1',
    source: '/', language: 'en-GB', unsubscribed_at: null, status: 'new', first_question: 'Invoices?', first_seen_at: '2026-12-10T10:00:00Z',
    last_seen_at: '2026-12-10T10:00:00Z', became_customer: false, ...over,
  });
  it('consent status is clear: marketing, their question only, unsubscribed, do not contact', () => {
    expect(consentLabel(row({ marketing_consent: true }))).toEqual({ text: 'Marketing: yes', marketing: true });
    expect(consentLabel(row())).toEqual({ text: 'No marketing: their question only', marketing: false });
    expect(consentLabel(row({ unsubscribed_at: '2026-12-10' }))).toEqual({ text: 'Unsubscribed: their question only', marketing: false });
    expect(consentLabel(row({ marketing_consent: true, status: 'do_not_contact' }))).toEqual({ text: 'Do not contact', marketing: false });
  });
  it('CSV: a header, quoted cells, formulas neutralised, no token column', () => {
    const csv = leadsCsv([row({ name: '=HYPERLINK("x")', first_question: 'Say "hi", please' })]);
    const [head, line] = csv.trim().split('\r\n');
    expect(head).toBe('name,email,marketing_consent,consent_at,consent_text_version,source,language,unsubscribed_at,status,became_customer,first_question,first_seen_at,last_seen_at');
    expect(line.startsWith('"\'=HYPERLINK(""x"")","ann@example.test","false"')).toBe(true);
    expect(line).toContain('"Say ""hi"", please"');
    expect(csv).not.toMatch(/token/);
    expect([csvCell(null), csvCell('+1'), csvCell('-2'), csvCell('@x')]).toEqual(['""', '"\'+1"', '"\'-2"', '"\'@x"']);
    expect(csvFileName('marketing', new Date('2026-12-10T12:00:00Z'))).toBe('b2bnest-leads-marketing-consent-2026-12-10.csv');
    expect(csvFileName('all', new Date('2026-12-10T12:00:00Z'))).toBe('b2bnest-leads-all-enquiries-2026-12-10.csv');
  });
});

describe('AI spend: banner states, currency, alert status', () => {
  const s = (over: Partial<AiSpendMonth> = {}): AiSpendMonth => ({
    month: '2026-12', gbp: 10, gbp_per_usd: 0.8, calls: 3, unpriced_calls: 0, threshold_gbp: 50, warn_percent: 80, percent: 20,
    level: 'ok', by_feature: [], updated_at: '2026-12-10T12:00:00Z', public_help_paused: false, ...over,
  });
  it('no banner below the warning level; amber from 80%; red at 100%', () => {
    expect(spendBanner(null)).toBeNull();
    expect(spendBanner(s())).toBeNull();
    expect(spendBanner(s({ gbp: 40, percent: 80, level: 'warning' }))).toEqual({ tone: 'warning', text: 'AI spend this month is £40.00 (estimate): 80% of the £50 threshold.' });
    expect(spendBanner(s({ gbp: 50, percent: 100, level: 'limit' }))?.tone).toBe('limit');
    expect(spendBanner(s({ gbp: 61.25, percent: 122.5, level: 'limit', public_help_paused: true }))?.text)
      .toBe('AI spend this month is £61.25 (estimate): 123% of the £50 threshold. The homepage AI help is paused for the rest of the month.');
  });
  it('the progress bar is capped at 100', () => {
    expect([spendPercent(s({ percent: 122.5 })), spendPercent(s({ percent: 40 }))]).toEqual([100, 40]);
  });
  it('pounds', () => {
    expect([gbp(6.4), gbp(50, false), gbp(50.5, false), gbp('1234.5')]).toEqual(['£6.40', '£50', '£50.50', '£1,234.50']);
  });
  it('alert email status, never the address', () => {
    expect(alertStatusText(s({ alert_email_set: false }))).toBe('No alert email set: add one in Admin, AI.');
    expect(alertStatusText(s({ alert_email_set: true, alerts: [{ level: 'warning', status: 'failed', attempts: 2, last_error: 'resend_not_configured', sent_at: null }] })))
      .toMatch(/Resend\) is not set up\. It is retried every 30 minutes/);
    expect(alertStatusText(s({ alert_email_set: true, alerts: [{ level: 'limit', status: 'sent', attempts: 1, last_error: null, sent_at: 'x' }, { level: 'warning', status: 'sent', attempts: 1, last_error: null, sent_at: 'x' }] })))
      .toBe('Alert email sent this month: threshold and warning.');
    expect(alertStatusText(s({ alert_email_set: true, alerts: [] }))).toBeNull();
  });
});
