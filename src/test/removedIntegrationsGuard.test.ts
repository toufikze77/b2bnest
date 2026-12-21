// docs/security-1: Slack and Coinbase (crypto) were removed on 21 Dec 2026. This fails if either comes back in the app
// code, the Edge Functions or supabase/config.toml. Tests may still name them (to check they stay hidden), and the
// generated database types are left alone.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..', '..');
const isTest = (p: string) => /\.test\.tsx?$|_test\.ts$|[/\\]test[/\\]/.test(p);
const walk = (d: string, out: string[] = []) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|js|jsx|html|json|toml)$/.test(f)) out.push(p);
  }
  return out;
};
const BANNED = /slack|coinbase/i;

describe('removed integrations stay removed', () => {
  it('no Slack or Coinbase in the app code or public files', () => {
    const files = [...walk(join(root, 'src')), ...walk(join(root, 'public'))]
      .filter((p) => !isTest(p) && !p.endsWith(join('integrations', 'supabase', 'types.ts')));
    expect(files.filter((p) => BANNED.test(readFileSync(p, 'utf8'))).map((p) => p.slice(root.length + 1))).toEqual([]);
  });

  it('no Slack or Coinbase Edge Function, code or config entry', () => {
    const fns = join(root, 'supabase', 'functions');
    expect(readdirSync(fns).filter((d) => BANNED.test(d))).toEqual([]);
    const code = walk(fns).filter((p) => !isTest(p));
    expect(code.filter((p) => BANNED.test(readFileSync(p, 'utf8'))).map((p) => p.slice(root.length + 1))).toEqual([]);
    expect(readFileSync(join(root, 'supabase', 'config.toml'), 'utf8')).not.toMatch(BANNED);
  });

  it('the dead PayPal checkout is gone', () => {
    expect(existsSync(join(root, 'src', 'components', 'checkout', 'PayPalCheckout.tsx'))).toBe(false);
  });
});
