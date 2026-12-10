// docs/public-ai-help: the homepage Help assistant's AI mode. Fixed answers first; AI only for the rest, labelled.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ available: vi.fn(), ask: vi.fn() }));
vi.mock('@/lib/publicHelpAi', async (orig) => ({
  ...(await orig<typeof import('@/lib/publicHelpAi')>()),
  publicAiAvailable: () => st.available(),
  askPublicAi: (...a: unknown[]) => st.ask(...a),
}));
import AIDocumentAssistant from './AIDocumentAssistant';
import { AI_ANSWER_LABEL, AI_PRIVACY_NOTE, THINKING_TEXT } from '@/lib/publicHelpAi';
import { UNKNOWN_ANSWER } from '@/lib/helpAssistant';

const open = async (aiOn: boolean) => {
  st.available.mockResolvedValue(aiOn);
  render(<MemoryRouter><AIDocumentAssistant /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Open the help assistant' }));
  const dialog = screen.getByRole('dialog', { name: 'Help assistant' });
  await waitFor(() => expect(st.available).toHaveBeenCalled());
  await act(async () => {});
  return dialog;
};
const ask = (dialog: HTMLElement, q: string) => {
  const box = within(dialog).getByRole('textbox', { name: 'Your question' });
  fireEvent.change(box, { target: { value: q } });
  fireEvent.keyDown(box, { key: 'Enter', code: 'Enter' });
};
const lastReply = (dialog: HTMLElement) => Array.from(dialog.querySelectorAll('[data-from="assistant"]')).at(-1) as HTMLElement;

// docs/leads-ai-spend: these visitors have already given name + email (AIDocumentAssistant.lead.test.tsx covers the form).
beforeEach(() => { st.available.mockReset(); st.ask.mockReset(); window.localStorage.setItem('b2bnest_help_lead_given', '1'); });

describe('Help assistant: AI mode on', () => {
  it('says so in the header and shows the privacy note in the footer', async () => {
    const dialog = await open(true);
    expect(dialog).toHaveTextContent('Fixed answers to common questions, AI answers for the rest.');
    expect(within(dialog).getByTestId('assistant-footer')).toHaveTextContent(AI_PRIVACY_NOTE);
    expect(within(dialog).getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy#help-assistant-ai');
  });

  it('a question with a fixed answer never calls the AI', async () => {
    const dialog = await open(true);
    for (const q of ['What plans do you offer?', 'Is there a free trial?', 'How do I get started?', 'Can I buy more credits?', 'What happens after my trial?']) ask(dialog, q);
    expect(st.ask).not.toHaveBeenCalled();
    expect(dialog.querySelector('[data-testid="ai-answer-label"]')).toBeNull();
  });

  it('an unknown question: "Thinking…", then the AI answer with its label and the link row', async () => {
    let resolve: (v: unknown) => void = () => {};
    st.ask.mockReturnValue(new Promise((r) => { resolve = r; }));
    const dialog = await open(true);
    ask(dialog, 'Is it good for a bakery?');
    expect(st.ask).toHaveBeenCalledWith('Is it good for a bakery?', '');
    expect(within(dialog).getByTestId('ai-thinking')).toHaveTextContent(THINKING_TEXT);
    expect(within(dialog).getByRole('button', { name: 'Send' })).toBeDisabled();
    expect(within(dialog).getByRole('textbox', { name: 'Your question' })).not.toBeDisabled();
    await act(async () => { resolve({ kind: 'answer', text: 'Yes, small shops use it for invoices and tasks.' }); });
    const reply = lastReply(dialog);
    expect(reply).toHaveTextContent('Yes, small shops use it for invoices and tasks.');
    expect(within(reply).getByTestId('ai-answer-label')).toHaveTextContent(AI_ANSWER_LABEL);
    expect(within(reply).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Pricing', '/pricing'], ['Help', '/help'], ['Contact', '/contact'], ['Start free trial', '/auth?mode=signup'],
    ]);
    expect(within(dialog).queryByTestId('ai-thinking')).toBeNull();
  });

  it('over a limit: the friendly message with Help, Contact and Start free trial (no error page, no label)', async () => {
    st.ask.mockResolvedValue({ kind: 'limited', text: "You've asked as many AI questions as we can answer for now." });
    const dialog = await open(true);
    ask(dialog, 'Is it good for a bakery?');
    await waitFor(() => expect(lastReply(dialog)).toHaveTextContent('as many AI questions'));
    const reply = lastReply(dialog);
    expect(within(reply).getByRole('link', { name: 'Contact' })).toHaveAttribute('href', '/contact');
    expect(within(reply).getByRole('link', { name: 'Start free trial' })).toHaveAttribute('href', '/auth?mode=signup');
    expect(within(reply).queryByTestId('ai-answer-label')).toBeNull();
  });

  it('switched off meanwhile, or failed: the usual "I don\'t know" answer, and off stays off', async () => {
    for (const r of [{ kind: 'failed' }, { kind: 'off' }]) {
      st.ask.mockReset(); st.ask.mockResolvedValue(r);
      const dialog = await open(true);
      ask(dialog, 'Is it good for a bakery?');
      await waitFor(() => expect(lastReply(dialog)).toHaveTextContent("Sorry, I don't know the answer to that."));
      if (r.kind === 'off') {
        expect(dialog).toHaveTextContent('Answers to common questions. Not an AI.');
        ask(dialog, 'What about tablets?');
        expect(st.ask).toHaveBeenCalledTimes(1);
      }
      document.body.innerHTML = '';
    }
  });

  it('the hidden honeypot is passed on when a bot fills it', async () => {
    st.ask.mockResolvedValue({ kind: 'failed' });
    const dialog = await open(true);
    fireEvent.change(within(dialog).getByTestId('assistant-hp'), { target: { value: 'spam' } });
    ask(dialog, 'Is it good for a bakery?');
    expect(st.ask).toHaveBeenCalledWith('Is it good for a bakery?', 'spam');
    expect(within(dialog).getByTestId('assistant-hp')).toHaveAttribute('tabindex', '-1');
  });
});

describe('Help assistant: AI mode off (the default)', () => {
  it('behaves exactly as before: "Not an AI", the old footer, the honest fallback and no AI call', async () => {
    const dialog = await open(false);
    expect(dialog).toHaveTextContent('Answers to common questions. Not an AI.');
    expect(within(dialog).getByTestId('assistant-footer')).toHaveTextContent('Fixed answers to common questions. Not an AI.');
    ask(dialog, 'What is the weather in Leeds?');
    expect(lastReply(dialog)).toHaveTextContent(UNKNOWN_ANSWER.text);
    expect(st.ask).not.toHaveBeenCalled();
  });
});
