import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1', email: 'sam@example.com' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import ContactForm from './ContactForm';

const LABELS = ['Account and sign-in', 'Billing and plans', 'Technical problem', 'Feature request', 'Security concern', 'Other'];

beforeAll(() => {
  // Radix Select needs these, and jsdom does not have them.
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
});
beforeEach(() => invoke.mockReset().mockResolvedValue({ error: null }));

const fillBasics = () => {
  fireEvent.change(screen.getByLabelText('Name *'), { target: { value: 'Sam Taylor' } });
  fireEvent.change(screen.getByLabelText('Email *'), { target: { value: 'sam@example.com' } });
  fireEvent.change(screen.getByLabelText('Message *'), { target: { value: 'Please help me with this.' } });
};
const subject = () => screen.getByRole('combobox', { name: 'Subject *' });
const choose = async (label: string) => {
  fireEvent.keyDown(subject(), { key: 'Enter' });
  const option = await screen.findByRole('option', { name: label });
  fireEvent.keyDown(option, { key: 'Enter' });
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
};
const send = async () => {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Send Message/ })); });
};

describe('ContactForm subject', () => {
  it('is a dropdown with the six options in order', async () => {
    render(<ContactForm />);
    expect(screen.queryByRole('textbox', { name: /Subject/ })).toBeNull();
    fireEvent.keyDown(subject(), { key: 'Enter' });
    const options = await screen.findAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual(LABELS);
  });

  it.each(LABELS.filter((l) => l !== 'Other'))('"%s" sends its label as the subject, with no extra box', async (label) => {
    render(<ContactForm />);
    fillBasics();
    await choose(label);
    expect(screen.queryByLabelText('Tell us the subject *')).toBeNull();
    await send();
    expect(invoke).toHaveBeenCalledWith('send-contact-email', {
      body: { name: 'Sam Taylor', email: 'sam@example.com', subject: label, message: 'Please help me with this.' },
    });
  });

  it('asks for a subject when none is chosen', async () => {
    render(<ContactForm />);
    fillBasics();
    await send();
    expect(await screen.findByText('Please choose a subject')).toBeInTheDocument();
    expect(subject()).toHaveAttribute('aria-invalid', 'true');
    expect(invoke).not.toHaveBeenCalled();
  });

  it('"Other" reveals a required text box, focuses it, and sends the typed text', async () => {
    render(<ContactForm />);
    fillBasics();
    await choose('Other');
    const other = screen.getByLabelText('Tell us the subject *');
    expect(other).toHaveAttribute('autocomplete', 'off');
    expect(other).toHaveAttribute('maxlength', '200');
    await waitFor(() => expect(other).toHaveFocus());

    await send();
    expect(await screen.findByText('Please tell us the subject')).toBeInTheDocument();
    expect(other).toHaveAttribute('aria-invalid', 'true');
    expect(invoke).not.toHaveBeenCalled();

    fireEvent.change(other, { target: { value: '  Moving my data from another tool  ' } });
    await send();
    expect(invoke).toHaveBeenCalledWith('send-contact-email', {
      body: { name: 'Sam Taylor', email: 'sam@example.com', subject: 'Moving my data from another tool', message: 'Please help me with this.' },
    });
  });

  it('resets the subject after sending', async () => {
    render(<ContactForm />);
    fillBasics();
    await choose('Other');
    fireEvent.change(screen.getByLabelText('Tell us the subject *'), { target: { value: 'A question' } });
    await send();
    await waitFor(() => expect(screen.queryByLabelText('Tell us the subject *')).toBeNull());
    expect(subject()).toHaveTextContent('What is this about?');
    expect(screen.getByLabelText('Message *')).toHaveValue('');
  });
});
