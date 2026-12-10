// docs/public-ai-help: the browser side of the public AI help.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ invoke: vi.fn(), session: null as unknown }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  functions: { invoke: (...a: unknown[]) => st.invoke(...a) },
  auth: { getSession: async () => ({ data: { session: st.session } }) },
} }));
import {
  AI_LIMITED_FALLBACK, AI_QUESTION_TOO_LONG, askPublicAi, publicAiAvailable, PUBLIC_AI_QUESTION_MAX, readPublicAiAnswer, visitorId,
} from './publicHelpAi';

beforeEach(() => { st.invoke.mockReset(); st.session = null; window.localStorage.clear(); });

describe('readPublicAiAnswer', () => {
  it('maps every server answer; anything unexpected is failed', () => {
    expect(readPublicAiAnswer({ available: false, reason: 'off' })).toEqual({ kind: 'off' });
    expect(readPublicAiAnswer({ available: true, ok: true, answer: ' Three plans. ' })).toEqual({ kind: 'answer', text: 'Three plans.' });
    expect(readPublicAiAnswer({ ok: false, reason: 'limited', message: 'Over.' })).toEqual({ kind: 'limited', text: 'Over.' });
    expect(readPublicAiAnswer({ ok: false, reason: 'limited' })).toEqual({ kind: 'limited', text: AI_LIMITED_FALLBACK });
    expect(readPublicAiAnswer({ ok: false, reason: 'busy', message: 'One moment.' })).toEqual({ kind: 'wait', text: 'One moment.' });
    expect(readPublicAiAnswer({ error: 'question_too_long' })).toEqual({ kind: 'too_long', text: AI_QUESTION_TOO_LONG });
    for (const bad of [null, undefined, {}, { ok: true, answer: '' }, { reason: 'ai_failed' }, { reason: 'unavailable' }, 'text', { error: 'origin_not_allowed' }]) {
      expect(readPublicAiAnswer(bad)).toEqual({ kind: 'failed' });
    }
  });
});

describe('visitorId', () => {
  it('a random id, kept in localStorage, with no personal data in it', () => {
    const a = visitorId();
    expect(a).toMatch(/^v_[0-9a-f]{32}$/);
    expect(visitorId()).toBe(a);
    expect(window.localStorage.getItem('b2bnest_help_visitor')).toBe(a);
  });
  it('storage blocked: still works for this page (no crash)', () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    try {
      const a = visitorId();
      expect(a).toMatch(/^v_[0-9a-f]{32}$/);
      expect(visitorId()).toBe(a);
    } finally { get.mockRestore(); }
  });
});

describe('calls', () => {
  it('status: on only when the function says so and nobody is signed in', async () => {
    st.invoke.mockResolvedValue({ data: { available: true }, error: null });
    expect(await publicAiAvailable()).toBe(true);
    expect(st.invoke).toHaveBeenCalledWith('public-help-ai', { body: { mode: 'status' } });
    st.session = { user: { id: 'u' } };
    expect(await publicAiAvailable()).toBe(false);
    st.session = null;
    for (const r of [{ data: { available: false }, error: null }, { data: null, error: new Error('x') }, undefined]) {
      st.invoke.mockResolvedValue(r);
      expect(await publicAiAvailable()).toBe(false);
    }
    st.invoke.mockRejectedValue(new Error('network'));
    expect(await publicAiAvailable()).toBe(false);
  });

  it('a question sends only the question, the random id and the honeypot', async () => {
    st.invoke.mockResolvedValue({ data: { available: true, ok: true, answer: 'Yes.' }, error: null });
    expect(await askPublicAi('Does it work on phones?')).toEqual({ kind: 'answer', text: 'Yes.' });
    const [name, opts] = st.invoke.mock.calls[0];
    expect(name).toBe('public-help-ai');
    expect(Object.keys(opts.body).sort()).toEqual(['question', 'visitorId', 'website']);
    expect(opts.body.question).toBe('Does it work on phones?');
  });

  it('too long: refused in the browser, nothing sent', async () => {
    expect(await askPublicAi('x'.repeat(PUBLIC_AI_QUESTION_MAX + 1))).toEqual({ kind: 'too_long', text: AI_QUESTION_TOO_LONG });
    expect(st.invoke).not.toHaveBeenCalled();
  });

  it('an error answer is read from its body; a network failure is failed', async () => {
    st.invoke.mockResolvedValue({ data: null, error: { context: { json: async () => ({ error: 'question_too_long', message: 'Shorter please.' }) } } });
    expect(await askPublicAi('q?')).toEqual({ kind: 'too_long', text: 'Shorter please.' });
    st.invoke.mockRejectedValue(new Error('offline'));
    expect(await askPublicAi('q?')).toEqual({ kind: 'failed' });
  });
});
