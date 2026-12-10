// docs/leads-ai-spend: name + email before the first AI answer; marketing is separate, optional and unticked.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ available: vi.fn(), ask: vi.fn(), submit: vi.fn() }));
vi.mock('@/lib/publicHelpAi', async (orig) => ({
  ...(await orig<typeof import('@/lib/publicHelpAi')>()),
  publicAiAvailable: () => st.available(),
  askPublicAi: (...a: unknown[]) => st.ask(...a),
}));
vi.mock('@/lib/leads', async (orig) => ({
  ...(await orig<typeof import('@/lib/leads')>()),
  submitLead: (...a: unknown[]) => st.submit(...a),
}));
import AIDocumentAssistant from './AIDocumentAssistant';
import { LEAD_FAILED_TEXT, LEAD_PRIVACY_HREF, MARKETING_CONSENT_TEXT } from '@/lib/leads';
import { UNKNOWN_ANSWER } from '@/lib/helpAssistant';

const open = async (aiOn = true) => {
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
const fill = (dialog: HTMLElement, name: string, email: string) => {
  fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: name } });
  fireEvent.change(within(dialog).getByLabelText('Email'), { target: { value: email } });
};
const lastReply = (dialog: HTMLElement) => Array.from(dialog.querySelectorAll('[data-from="assistant"]')).at(-1) as HTMLElement;

beforeEach(() => {
  st.available.mockReset(); st.ask.mockReset(); st.submit.mockReset();
  window.localStorage.clear();
  st.ask.mockResolvedValue({ kind: 'answer', text: 'Yes, small shops use it.' });
});

describe('Help assistant: name + email before the first AI answer', () => {
  it('an unknown question opens the form (name focused), with the unticked marketing box and a privacy link; nothing sent yet', async () => {
    const dialog = await open();
    ask(dialog, 'Is it good for a bakery?');
    const form = within(dialog).getByTestId('lead-form');
    expect(within(form).getByLabelText('Name')).toHaveFocus();
    const box = within(form).getByRole('checkbox');
    expect(box).not.toBeChecked();
    expect(form).toHaveTextContent(MARKETING_CONSENT_TEXT);
    expect(within(form).getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', LEAD_PRIVACY_HREF);
    expect(st.ask).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('button', { name: 'Send' })).toBeDisabled();
  });

  it('a fixed answer never needs the form', async () => {
    const dialog = await open();
    ask(dialog, 'What plans do you offer?');
    expect(within(dialog).queryByTestId('lead-form')).toBeNull();
  });

  it('checks the fields before sending: name required, email format', async () => {
    const dialog = await open();
    ask(dialog, 'Is it good for a bakery?');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(dialog).toHaveTextContent('Enter your name.');
    fill(dialog, 'Ann', 'not-an-email');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(dialog).toHaveTextContent('Enter a valid email address');
    expect(within(dialog).getByLabelText('Email')).toHaveFocus();
    expect(st.submit).not.toHaveBeenCalled();
  });

  it('without the marketing tick: saved with marketing false, then the AI answers the waiting question', async () => {
    st.submit.mockResolvedValue({ kind: 'saved' });
    const dialog = await open();
    ask(dialog, 'Is it good for a bakery?');
    fill(dialog, 'Ann Example', 'ann@example.test');
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' })); });
    expect(st.submit).toHaveBeenCalledWith({ name: 'Ann Example', email: 'ann@example.test', marketing: false }, '');
    await waitFor(() => expect(lastReply(dialog)).toHaveTextContent('Yes, small shops use it.'));
    expect(st.ask).toHaveBeenCalledWith('Is it good for a bakery?', '');
    expect(within(dialog).queryByTestId('lead-form')).toBeNull();
    ask(dialog, 'And for a florist?');
    expect(within(dialog).queryByTestId('lead-form')).toBeNull();
    expect(st.ask).toHaveBeenCalledTimes(2);
  });

  it('with the tick: marketing true', async () => {
    st.submit.mockResolvedValue({ kind: 'saved' });
    const dialog = await open();
    ask(dialog, 'Is it good for a bakery?');
    fill(dialog, 'Ann', 'ann@example.test');
    fireEvent.click(within(dialog).getByRole('checkbox'));
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' })); });
    expect(st.submit.mock.calls[0][0]).toEqual({ name: 'Ann', email: 'ann@example.test', marketing: true });
  });

  it('"Not now": no details, no AI, the usual "I don\'t know" answer', async () => {
    const dialog = await open();
    ask(dialog, 'Is it good for a bakery?');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Not now' }));
    expect(lastReply(dialog)).toHaveTextContent(UNKNOWN_ANSWER.text);
    expect(st.submit).not.toHaveBeenCalled();
    expect(st.ask).not.toHaveBeenCalled();
  });

  it('a failed save keeps the form with a message; over the limit gives the friendly message with links', async () => {
    st.submit.mockResolvedValueOnce({ kind: 'failed' });
    const dialog = await open();
    ask(dialog, 'Is it good for a bakery?');
    fill(dialog, 'Ann', 'ann@example.test');
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' })); });
    expect(within(dialog).getByRole('alert')).toHaveTextContent(LEAD_FAILED_TEXT);
    st.submit.mockResolvedValueOnce({ kind: 'limited', text: "We can't take more details from here today." });
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' })); });
    expect(lastReply(dialog)).toHaveTextContent("We can't take more details from here today.");
    expect(within(lastReply(dialog)).getByRole('link', { name: 'Contact' })).toHaveAttribute('href', '/contact');
    expect(st.ask).not.toHaveBeenCalled();
  });

  it('the server says details are needed (a new browser id): the form opens again for the same question', async () => {
    window.localStorage.setItem('b2bnest_help_lead_given', '1');
    st.ask.mockResolvedValueOnce({ kind: 'lead_required' });
    const dialog = await open();
    ask(dialog, 'Is it good for a bakery?');
    await waitFor(() => expect(within(dialog).getByTestId('lead-form')).toBeInTheDocument());
    expect(within(dialog).queryByTestId('ai-thinking')).toBeNull();
    expect(window.localStorage.getItem('b2bnest_help_lead_given')).toBeNull();
  });

  it('AI mode off: never the form', async () => {
    const dialog = await open(false);
    ask(dialog, 'Is it good for a bakery?');
    expect(within(dialog).queryByTestId('lead-form')).toBeNull();
    expect(lastReply(dialog)).toHaveTextContent(UNKNOWN_ANSWER.text);
  });
});
