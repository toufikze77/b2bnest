// docs/security-1: Slack and Coinbase (crypto) were removed on 21 Dec 2026. This fails if either comes back in the app
// code, the Edge Functions or supabase/config.toml. Tests may still name them (to check they stay hidden), and the
// generated database types are left alone.
// docs/cleanup-1: every crypto leftover is wiped too (staking, wallets, crypto news, crypto payments). The crypto words
// below fail the build outside the allow-list: tests (which name them to check they stay out), the generated database
// types (regenerated only after docs/cleanup-1/proposal-crypto.sql is applied) and the docs (docs/cleanup-1/crypto-audit.md).
// Encryption code (supabase/functions/shared/crypto.ts, _shared/hmrc/crypto.ts, token-refresh.ts, calendar-feed/token.ts)
// is not cryptocurrency and does not use these words, so it needs no exception.
// docs/cleanup-2 (23 Dec 2026): the Gmail, Notion and Trello connections and the dead truelayer-integration and
// activate-trial functions were removed. Their function names, API hosts, provider ids and secret names fail the build
// in the app, public files, Edge Functions, config.toml and index.html. Allowed: the tests, the generated database types,
// the old migrations and the docs (docs/cleanup-2/README.md is the audit of what was removed and why).
// "Notion" and "Trello" as plain words (e.g. "Migrating from HubSpot and Trello") are not connections and stay allowed.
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
/** Cryptocurrency words (whole words, so "mistaking" or "stakeholder" do not count). */
const CRYPTO = /\b(coinbase|staking|user_stakes|bitcoin|ethereum|cryptocurrenc\w*|crypto[ -]?payments?|blockchain|web3|metamask|walletconnect|news_articles|get_user_staking_tier|preview_user_emissions)\b/i;
/** npm packages for crypto wallets or the retired PayPal checkout. */
const CRYPTO_PACKAGES = /"(@paypal\/[^"]+|ethers|web3|wagmi|viem|@walletconnect\/[^"]+|@coinbase\/[^"]+|@solana\/[^"]+|@metamask\/[^"]+|bitcoinjs-lib)"\s*:/;

/** docs/cleanup-2: retired connections and dead functions. */
const RETIRED_FUNCTIONS = ['oauth-gmail-init', 'oauth-gmail-callback', 'oauth-notion', 'oauth-trello', 'notion-sync', 'trello-import',
  'sync-note-to-email', 'truelayer-integration', 'activate-trial'];
const RETIRED = new RegExp([
  ...RETIRED_FUNCTIONS.map((f) => f.replace(/-/g, '\\-')),
  'GMAIL_CLIENT_(ID|SECRET)', 'NOTION_[A-Z0-9_]+', 'TRELLO_[A-Z0-9_]+',
  'api\\.notion\\.com', 'api\\.trello\\.com', 'trello\\.com/1/', 'gmail\\.googleapis\\.com',
  '[\'"`](gmail|notion|trello)[\'"`]',
].join('|'), 'i');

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

  it('no crypto words in the app, public files, Edge Functions or config (docs/cleanup-1)', () => {
    const files = [...walk(join(root, 'src')), ...walk(join(root, 'public')), ...walk(join(root, 'supabase', 'functions'))]
      .filter((p) => !isTest(p) && !p.endsWith(join('integrations', 'supabase', 'types.ts')));
    files.push(join(root, 'index.html'), join(root, 'supabase', 'config.toml'));
    expect(files.filter((p) => CRYPTO.test(readFileSync(p, 'utf8'))).map((p) => p.slice(root.length + 1))).toEqual([]);
    expect(readdirSync(join(root, 'supabase', 'functions')).filter((d) => /coinbase|sumup|stak|crypto-|wallet/i.test(d))).toEqual([]);
  });

  it('the guard itself catches the words it should and not ordinary ones', () => {
    for (const bad of ['Stake to earn: staking tiers', 'Pay with Bitcoin', 'crypto payment', 'Cryptocurrency news', 'get_user_staking_tier']) expect(CRYPTO.test(bad), bad).toBe(true);
    for (const fine of ['Kick off with stakeholders', 'If you think this is a mistake', 'crypto.randomUUID()', 'crypto.subtle.digest', 'Gift card wallet']) expect(CRYPTO.test(fine), fine).toBe(false);
  });

  it('no crypto wallet or PayPal package is installed', () => {
    const pkg = readFileSync(join(root, 'package.json'), 'utf8');
    expect(pkg).not.toMatch(CRYPTO_PACKAGES);
  });

  it('the crypto tables and functions are gone from the code and the data export lists', () => {
    const tables = readFileSync(join(root, 'supabase', 'functions', '_shared', 'data-rights', 'tables.ts'), 'utf8');
    for (const t of ['staking_rewards', 'staking_transactions', 'staking_wallet_links', 'user_stakes', 'user_documents']) expect(tables, t).not.toContain(`'${t}'`);
    const types = readFileSync(join(root, 'src', 'integrations', 'supabase', 'types.ts'), 'utf8');
    for (const t of ['staking_tiers', 'user_stakes', 'news_articles', 'get_user_staking_tier', 'preview_user_emissions', 'user_documents']) expect(types, t).not.toMatch(new RegExp(`\\b${t}: \\{`));
  });

  it('the dead PayPal checkout is gone', () => {
    expect(existsSync(join(root, 'src', 'components', 'checkout', 'PayPalCheckout.tsx'))).toBe(false);
  });

  it('the Gmail, Notion and Trello connections and the dead functions stay removed (docs/cleanup-2)', () => {
    const fns = join(root, 'supabase', 'functions');
    expect(readdirSync(fns).filter((d) => RETIRED_FUNCTIONS.includes(d) || /gmail|notion|trello|truelayer/i.test(d))).toEqual([]);
    expect(existsSync(join(fns, 'shared', 'token-refresh.ts'))).toBe(false);
    for (const f of ['note-pro/EmailIntegration.tsx', 'integrations/OAuthConnectCard.tsx']) expect(existsSync(join(root, 'src', 'components', f)), f).toBe(false);
    const files = [...walk(join(root, 'src')), ...walk(join(root, 'public')), ...walk(fns)]
      .filter((p) => !isTest(p) && !p.endsWith(join('integrations', 'supabase', 'types.ts')));
    files.push(join(root, 'index.html'), join(root, 'supabase', 'config.toml'));
    expect(files.filter((p) => RETIRED.test(readFileSync(p, 'utf8'))).map((p) => p.slice(root.length + 1))).toEqual([]);
  });

  it('the cleanup-2 guard catches what it should and not ordinary words', () => {
    for (const bad of ["invoke('oauth-gmail-init')", 'functions/v1/notion-sync', "Deno.env.get('NOTION_CLIENT_ID')", 'TRELLO_CLIENT_SECRET',
      'GMAIL_CLIENT_ID', 'https://api.notion.com/v1/oauth/authorize', 'https://trello.com/1/authorize', 'https://gmail.googleapis.com/gmail/v1',
      "provider: 'notion'", 'integration_name === "gmail"', 'truelayer-integration', "invoke('activate-trial')", "'trello'"]) expect(RETIRED.test(bad), bad).toBe(true);
    for (const fine of ['Migrating from HubSpot and Trello', 'like Notion, but smarter', 'Gmail may fold repeat emails', 'GOOGLE_CLIENT_ID',
      'oauth-google-calendar', 'oauth-outlook-init', "provider: 'google_calendar'", 'TrueLayer']) expect(RETIRED.test(fine), fine).toBe(false);
  });
});
