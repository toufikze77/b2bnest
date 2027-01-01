// docs/security-3: items reported as already fixed or not present. These pin what was confirmed by reading the code
// (1 Jan 2027), so a later change that undoes it fails here.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8');

describe('C1, C2: share-project and share-task', () => {
  const deps = read('supabase/functions/_shared/share-email-deps.ts');
  const rules = read('supabase/functions/_shared/share-email.ts');
  it('load the item as the caller (their own token, so row security applies)', () => {
    expect(deps).toContain('const asCaller = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });');
    expect(deps).toContain('asCaller.from("projects")');
    expect(deps).toContain('asCaller.from("todos")');
  });
  it('need a signed-in caller, escape what is shown, limit sends, and add the abuse footer', () => {
    expect(rules).toContain('return json(401, { error: "Please sign in again." })');
    expect(rules).toContain('escapeHtml(title)');
    expect(rules).toContain('escapeHtmlMultiline(message)');
    expect(rules).toContain('reserveSend(');
    expect(rules).toContain('abuseFooter(sender)');
  });
  it('both functions use the shared rules', () => {
    expect(read('supabase/functions/share-project/index.ts')).toContain('makeShareHandler("project"');
    expect(read('supabase/functions/share-task/index.ts')).toContain('makeShareHandler("task"');
  });
});

describe('C3, C6: send-task-notification', () => {
  const src = read('supabase/functions/send-task-notification/index.ts');
  it('needs a signed-in caller and refuses unless caller AND recipient are related to the task', () => {
    expect(src).toContain('supabaseAuth.auth.getUser()');
    expect(src).toContain('if (!relatedIds.has(user.id) || !relatedIds.has(recipientUserId))');
    expect(src).toMatch(/status: 403/);
  });
  it('escapes every user-controlled string in the email', () => {
    expect(src).toContain('escapeHtml(params.taskTitle)');
    expect(src).toContain('escapeHtml(params.recipientName)');
  });
});

describe('C4, D2: not present', () => {
  it('both were removed and stay removed (repo and config)', () => {
    expect(existsSync('supabase/functions/send-invitation-email')).toBe(false); // removed 21 Dec 2026
    expect(existsSync('supabase/functions/slack-commands')).toBe(false); // removed 21 Dec 2026
    expect(read('supabase/config.toml')).not.toMatch(/send-invitation-email|slack-commands/); // removed functions
  });
});
