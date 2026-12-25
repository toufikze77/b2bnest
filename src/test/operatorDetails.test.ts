// B2BNEST is operated by B2BNEST LTD (Company No. 17653697), registered office 66 Paul Street, London, England,
// EC2A 4NA, from 25 Dec 2026. These details are AS GIVEN BY THE OWNER on 25 Dec 2026 and were not checked against
// Companies House here: the owner compares them with the certificate (docs/operator-change/README.md).
// The earlier operators, NG TELECOM LTD and before it Edeals Master Ltd, must never come back in a page, email,
// function or public file. Dated history under docs/ and supabase/remediation/ is not scanned (it records what was
// true then), and tests are not scanned (they name the old values to forbid them).
import fs from 'node:fs';
import path from 'node:path';
import { createElement, type ReactNode } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { OPERATOR } from '@/lib/operator';
import { OPERATOR as FUNCTIONS_OPERATOR } from '../../supabase/functions/_shared/operator';
import { renderTrialEmail } from '../../supabase/functions/_shared/trial-emails';
import { codeEmail } from '../../supabase/functions/send-2fa-email/send';

const seo: { description?: string } = {};
vi.mock('@/hooks/useAccess', () => ({ useAccess: () => ({ state: 'unknown', loading: false }) }));
vi.mock('@/components/ShareButton', () => ({ default: () => null }));
vi.mock('@/components/media/VideoTutorialSection', () => ({ default: () => null }));
vi.mock('@/components/SEOHead', () => ({ default: (p: { description?: string }) => { seo.description = p.description; return null; } }));

import Footer from '@/components/Footer';
import About from '@/pages/About';
import PrivacyPolicy from '@/pages/PrivacyPolicy';
import TermsOfService from '@/pages/TermsOfService';

const ROOT = path.resolve(__dirname, '../..');
// As given by the owner, 25 Dec 2026.
const NAME = 'B2BNEST LTD';
const NUMBER = '17653697';
const OFFICE = '66 Paul Street, London, England, EC2A 4NA';

const EDEALS = [/\bEdeals\b/i, /15242148/, /Calvert Road/i, /TN34\s*3NG/i, /27 October 2023/i, /\bIncorporated in England/i];
const NG_TELECOM = [/NG TELECOM/i, /11626188/, /St\.? Katharine/i, /E1W\s*1UN/i];

function files(dir: string, keep: (f: string) => boolean): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : files(p, keep);
    return keep(p) ? [p] : [];
  });
}
const isSource = (f: string) => /\.(tsx?|jsx?|mjs|html|txt|xml|json|webmanifest|md|toml)$/.test(f) && !/\.test\.tsx?$|_test\.ts$/.test(f);
const SCANNED = [
  ...files(path.join(ROOT, 'src'), isSource),
  ...files(path.join(ROOT, 'supabase', 'functions'), isSource),
  ...files(path.join(ROOT, 'public'), isSource),
  ...files(path.join(ROOT, 'scripts'), isSource),
  path.join(ROOT, 'index.html'),
  path.join(ROOT, 'supabase', 'config.toml'),
];
const hitsFor = (re: RegExp) => SCANNED.flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').flatMap((line, i) =>
  (re.test(line) ? [`${path.relative(ROOT, f)}:${i + 1}`] : [])));
const page = (node: ReactNode) => render(createElement(MemoryRouter, null, node)).container.textContent ?? '';
const squash = (s: string) => s.replace(/\s+/g, ' ');

describe('operator details: B2BNEST LTD, never an earlier operator', () => {
  it('the app and the Edge Functions hold identical operator values (one edit each, nothing drifts)', () => {
    expect(FUNCTIONS_OPERATOR).toEqual(OPERATOR);
    expect(OPERATOR).toMatchObject({ legalName: NAME, companyNumber: NUMBER, registeredOffice: OFFICE,
      registeredOfficeFull: '66 Paul Street, London, England, United Kingdom, EC2A 4NA', jurisdiction: 'England & Wales',
      privacyEmail: 'info@b2bnest.online', supportEmail: 'support@b2bnest.online' });
    expect(OPERATOR.registeredOfficeLines.join(', ')).toBe(OFFICE);
  });

  it('scans pages, components, functions (emails included), public files, index.html and config.toml', () => {
    expect(SCANNED.length).toBeGreaterThan(300);
    for (const f of ['src/components/Footer.tsx', 'supabase/functions/_shared/trial-emails.ts', 'supabase/functions/send-2fa-email/send.ts', 'public/llms.txt'])
      expect(SCANNED).toContain(path.join(ROOT, f));
  });

  it.each([...NG_TELECOM, ...EDEALS].map((re) => [String(re), re] as const))('no live file contains %s', (_n, re) => {
    expect(hitsFor(re)).toEqual([]);
  });

  it('it trades under its own name: no "trading as" or "a brand of" anywhere live', () => {
    expect(hitsFor(/trading as B2BNEST|a brand of\b/i)).toEqual([]);
  });

  it('the footer shows the new name, number and registered office', () => {
    const text = squash(page(createElement(Footer)));
    expect(text).toContain(`${new Date().getFullYear()} ${NAME} (Company No. ${NUMBER}). All rights reserved.`);
    expect(text).toContain(`Registered in England & Wales. Registered office: ${OFFICE}`);
  });

  it('About names the new operator in the page and the meta description', () => {
    const text = squash(page(createElement(About)));
    expect(text).toContain(`operated by ${NAME} (Company No. ${NUMBER})`);
    expect(seo.description).toContain(`operated by ${NAME}`);
  });

  it.each([['Privacy Policy', PrivacyPolicy], ['Terms of Service', TermsOfService]] as const)('%s: name, number, office, 25 December 2026', (_n, Page) => {
    const text = squash(page(createElement(Page)));
    expect(text).toContain(`operated by ${NAME} (Company No. ${NUMBER})`);
    expect(text).toContain(`${NAME} (Company No. ${NUMBER})Registered in England & Wales`);
    expect(text).toContain(`Registered office: ${OFFICE}`);
    expect(text).toContain('Last updated: 25 December 2026');
    expect(text).toContain('info@b2bnest.online');
  });

  it('the trial emails and the sign-in code email carry the new details', () => {
    const m = renderTrialEmail({ kind: 'ended', to: 'p@example.test', firstName: 'Pat', trialEndsAt: '2026-12-20T00:00:00Z', unsubscribeToken: 't' } as never);
    expect(m.text).toContain(`${NAME} (Company No. ${NUMBER}). Registered office: ${OFFICE}.`);
    expect(m.html).toContain(OFFICE);
    for (const type of ['verification', 'login'] as const) expect(codeEmail(type, '123456').html).toContain(`${NAME} (Company No. ${NUMBER}).`);
  });

  it('the legal pages give info@b2bnest.online as the contact, not another mailbox', () => {
    for (const f of ['src/pages/PrivacyPolicy.tsx', 'src/pages/TermsOfService.tsx', 'src/pages/About.tsx'])
      expect(fs.readFileSync(path.join(ROOT, f), 'utf8'), f).not.toMatch(/admin@b2bnest|privacy@b2bnest/);
    expect(fs.readFileSync(path.join(ROOT, 'src/pages/TermsOfService.tsx'), 'utf8')).toContain('Email: info@b2bnest.online');
  });
});
