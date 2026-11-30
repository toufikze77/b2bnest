// B2BNEST is operated by NG TELECOM LTD (Company No. 11626188), trading as B2BNEST, from 30 Nov 2026. Edeals Master Ltd
// is no longer trading: no page, email, function or public file may name it, its number or its old address again.
// No incorporation date is published (none was confirmed). Dated history docs under docs/ are not scanned.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../..');
const OLD = [/\bEdeals\b/i, /15242148/, /Calvert Road/i, /TN34\s*3NG/i, /27 October 2023/i, /\bIncorporated in England/i];
const NAME = 'NG TELECOM LTD';
const NUMBER = '11626188';
const OFFICE = '1 St. Katharines Way, London, England, E1W 1UN';

function files(dir: string, keep: (f: string) => boolean): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : files(p, keep);
    return keep(p) ? [p] : [];
  });
}
const isSource = (f: string) => /\.(tsx?|jsx?|mjs|html|txt|xml|json|webmanifest|md)$/.test(f) && !/\.test\.tsx?$|_test\.ts$/.test(f);
const SCANNED = [
  ...files(path.join(ROOT, 'src'), isSource),
  ...files(path.join(ROOT, 'supabase', 'functions'), isSource),
  ...files(path.join(ROOT, 'public'), isSource),
  ...files(path.join(ROOT, 'scripts'), isSource),
  path.join(ROOT, 'index.html'),
];
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('operator details: NG TELECOM LTD, never the old company', () => {
  it('scans pages, components, functions (emails included), public files and index.html', () => {
    expect(SCANNED.length).toBeGreaterThan(300);
    for (const f of ['src/components/Footer.tsx', 'supabase/functions/_shared/trial-emails.ts', 'supabase/functions/send-2fa-email/send.ts'])
      expect(SCANNED).toContain(path.join(ROOT, f));
  });

  it.each(OLD.map((re) => [String(re), re] as const))('no user-facing file contains %s', (_name, re) => {
    const hits = SCANNED.flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').flatMap((line, i) =>
      (re.test(line) ? [`${path.relative(ROOT, f)}:${i + 1}`] : [])));
    expect(hits).toEqual([]);
  });

  it('the legal pages, footer, About, trial emails and sign-in code email name NG TELECOM LTD and its number', () => {
    for (const f of ['src/pages/PrivacyPolicy.tsx', 'src/pages/TermsOfService.tsx', 'src/pages/About.tsx', 'src/components/Footer.tsx',
      'supabase/functions/_shared/trial-emails.ts', 'supabase/functions/send-2fa-email/send.ts']) {
      const text = read(f);
      expect(text, f).toContain(NAME);
      expect(text, f).toContain(NUMBER);
      expect(text, f).not.toMatch(/Ng Telecom|NG Telecom Ltd/); // the name is written exactly as at Companies House
    }
  });

  it('the registered office is the new one wherever an address is shown', () => {
    for (const f of ['src/pages/PrivacyPolicy.tsx', 'src/pages/TermsOfService.tsx', 'src/components/Footer.tsx', 'supabase/functions/_shared/trial-emails.ts'])
      expect(read(f), f).toContain(OFFICE);
  });

  it('the legal pages give info@b2bnest.online as the contact, not another mailbox', () => {
    for (const f of ['src/pages/PrivacyPolicy.tsx', 'src/pages/TermsOfService.tsx', 'src/pages/About.tsx'])
      expect(read(f), f).not.toMatch(/admin@b2bnest|privacy@b2bnest/);
    expect(read('src/pages/TermsOfService.tsx')).toContain('Email: info@b2bnest.online');
  });
});
