// docs/public-ai-help: the browser and the Edge Function agree, and the function's config is right.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SEAT_LIMITS_NOTE } from '@/lib/plans';
import { AI_ANSWER_LABEL, AI_LIMITED_FALLBACK, PUBLIC_AI_QUESTION_MAX } from '@/lib/publicHelpAi';

const root = join(__dirname, '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const handler = read('supabase/functions/public-help-ai/handler.ts');
const prompt = read('supabase/functions/public-help-ai/prompt.ts');

describe('public-help-ai', () => {
  it('the limits are the owner defaults, as named constants', () => {
    for (const [k, v] of [['VISITOR_PER_DAY', '5'], ['IP_PER_DAY', '20'], ['TOTAL_PER_DAY', '500'], ['QUESTION_MAX_CHARS', String(PUBLIC_AI_QUESTION_MAX)], ['MAX_TOKENS', '250'], ['TIMEOUT_MS', '12_000']]) {
      expect(handler).toMatch(new RegExp(`\\b${k}: ${v},`));
    }
  });
  it('the browser and the server use the same words', () => {
    expect(handler).toContain(`export const AI_LABEL = "${AI_ANSWER_LABEL}";`);
    expect(handler).toContain(`"${AI_LIMITED_FALLBACK}"`);
    expect(prompt).toContain(`export const SEAT_LIMITS_NOTE = "${SEAT_LIMITS_NOTE}";`);
  });
  it('is public in config.toml and off unless the secret says "true"', () => {
    expect(read('supabase/config.toml')).toMatch(/\[functions\.public-help-ai\]\nverify_jwt = false\n/);
    expect(read('supabase/functions/public-help-ai/index.ts')).toContain('enabled: Deno.env.get("PUBLIC_HELP_AI_ENABLED") === "true"');
  });
  it('index.ts narrows CORS, carries the demo guard, and never uses the Lovable gateway', () => {
    const index = read('supabase/functions/public-help-ai/index.ts');
    expect(index).toContain('guardedServe(narrowServe(stdServe');
    expect(index).toContain('https://api.openai.com/v1/chat/completions');
    expect(index + handler + prompt).not.toMatch(/lovable/i);
  });
});
