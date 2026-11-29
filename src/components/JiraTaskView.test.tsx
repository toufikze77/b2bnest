// The task detail window's Save button and save status: title and description are pending until saved (header Save,
// Ctrl+S, clicking away from the title, or closing the window); status, priority, assignee and due date save at once.
// Nothing is ever discarded silently: a failed save keeps the text on screen and says so.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React, { createContext, useContext } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => {
  const chain: Record<string, unknown> = {};
  ['select', 'eq'].forEach((m) => { chain[m] = () => chain; });
  (chain as { then: unknown }).then = (res: (v: unknown) => void) => res({ data: [], error: null });
  return { supabase: { from: () => chain } };
});
vi.mock('@/utils/profileUtils', () => ({ batchGetUserDisplayInfo: async () => [] }));
vi.mock('@/contexts/OrganizationContext', () => ({ useActiveOrganization: () => ({ organizationId: 'org1' }) }));
vi.mock('@/components/ShareTaskDialog', () => ({ default: () => null }));
vi.mock('./enhanced-todos/TodoComments', () => ({ TodoComments: () => null }));
// Radix Select is hard to drive in jsdom: each option becomes a plain button that picks its value.
vi.mock('@/components/ui/select', () => {
  const Ctx = createContext<(v: string) => void>(() => {});
  return {
    Select: ({ onValueChange, children }: { onValueChange: (v: string) => void; children: React.ReactNode }) =>
      <Ctx.Provider value={onValueChange}><div>{children}</div></Ctx.Provider>,
    SelectTrigger: () => null,
    SelectValue: () => null,
    SelectContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => {
      const pick = useContext(Ctx);
      return <button type="button" data-testid={`option-${value}`} onClick={() => pick(value)}>{children}</button>;
    },
  };
});

import JiraTaskView from './JiraTaskView';

const TASK = { id: 'abcdef12-0000-4000-8000-000000000001', title: 'Send invoice', description: 'To Acme', status: 'todo', priority: 'medium', due_date: null, subtasks: [] };

function open(onUpdate = vi.fn(async () => {}), onClose = vi.fn()) {
  render(<JiraTaskView task={TASK} onClose={onClose} onUpdate={onUpdate} />);
  return { onUpdate, onClose };
}
const save = () => screen.getByRole('button', { name: 'Save task' });
const status = () => screen.getByTestId('task-save-status');
const editTitle = (text: string) => {
  fireEvent.click(screen.getByRole('heading', { name: 'Send invoice' }));
  fireEvent.change(screen.getByDisplayValue('Send invoice'), { target: { value: text } });
};

afterEach(() => { vi.restoreAllMocks(); });

describe('JiraTaskView: Save button and save status', () => {
  it('nothing changed: Save is disabled and the status says "All changes saved" (announced politely)', () => {
    open();
    expect(save()).toBeDisabled();
    expect(status()).toHaveTextContent('All changes saved');
    expect(status()).toHaveAttribute('aria-live', 'polite');
  });

  it('editing the title enables Save and shows "Unsaved changes"', () => {
    open();
    editTitle('Send invoice 42');
    expect(save()).toBeEnabled();
    expect(status()).toHaveTextContent('Unsaved changes');
  });

  it('Save sends one onUpdate with only the changed fields, then "All changes saved"', async () => {
    const { onUpdate } = open();
    // Description first: opening it moves the focus, and leaving the title would save the title on its own (safety net).
    fireEvent.click(screen.getByText('To Acme'));
    fireEvent.change(screen.getByDisplayValue('To Acme'), { target: { value: 'To Acme Ltd' } });
    editTitle('Send invoice 42');
    fireEvent.click(save());
    await waitFor(() => expect(status()).toHaveTextContent('All changes saved'));
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledWith(TASK.id, { title: 'Send invoice 42', description: 'To Acme Ltd' });
    expect(save()).toBeDisabled();
  });

  it('only the description changed: only the description is sent', async () => {
    const { onUpdate } = open();
    fireEvent.click(screen.getByText('To Acme'));
    fireEvent.change(screen.getByDisplayValue('To Acme'), { target: { value: 'New notes' } });
    fireEvent.click(save());
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(TASK.id, { description: 'New notes' }));
  });

  it('a failing save keeps the text on screen and shows "Could not save. Try again."; a retry then works', async () => {
    const onUpdate = vi.fn().mockRejectedValueOnce(new Error('Failed to update task')).mockResolvedValue(undefined);
    open(onUpdate);
    editTitle('Send invoice 42');
    fireEvent.click(save());
    await waitFor(() => expect(status()).toHaveTextContent('Could not save. Try again.'));
    expect(screen.getByDisplayValue('Send invoice 42')).toBeInTheDocument();
    expect(save()).toBeEnabled();
    fireEvent.click(save());
    await waitFor(() => expect(status()).toHaveTextContent('All changes saved'));
    expect(onUpdate).toHaveBeenCalledTimes(2);
  });

  it('closing with unsaved changes saves them first, then closes', async () => {
    const order: string[] = [];
    const onUpdate = vi.fn(async () => { order.push('update'); });
    const onClose = vi.fn(() => { order.push('close'); });
    open(onUpdate, onClose);
    editTitle('Send invoice 42');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(order).toEqual(['update', 'close']);
    expect(onUpdate).toHaveBeenCalledWith(TASK.id, { title: 'Send invoice 42' });
  });

  it('closing when the save fails stays open with the error (never discards silently)', async () => {
    const onUpdate = vi.fn(async () => { throw new Error('nope'); });
    const { onClose } = open(onUpdate);
    editTitle('Send invoice 42');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(status()).toHaveTextContent('Could not save. Try again.'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closing with nothing pending closes without a save', async () => {
    const { onUpdate, onClose } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('Ctrl+S saves (and stops the browser save dialog)', async () => {
    const { onUpdate } = open();
    editTitle('Send invoice 42');
    const ev = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true });
    act(() => { window.dispatchEvent(ev); });
    expect(ev.defaultPrevented).toBe(true);
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(TASK.id, { title: 'Send invoice 42' }));
    await waitFor(() => expect(status()).toHaveTextContent('All changes saved'));
  });

  it('clicking away from the title still saves it, once (Enter then blur does not save twice)', async () => {
    const { onUpdate } = open();
    editTitle('Send invoice 42');
    const input = screen.getByDisplayValue('Send invoice 42');
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.blur(input);
    await waitFor(() => expect(status()).toHaveTextContent('All changes saved'));
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledWith(TASK.id, { title: 'Send invoice 42' });
  });

  it('clicking away from an unchanged title saves nothing', () => {
    const { onUpdate } = open();
    fireEvent.click(screen.getByRole('heading', { name: 'Send invoice' }));
    fireEvent.blur(screen.getByDisplayValue('Send invoice'));
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('changing the status saves at once, shows "Saving..." then "All changes saved"', async () => {
    let finish: () => void = () => {};
    const onUpdate = vi.fn(() => new Promise<void>((r) => { finish = r; }));
    open(onUpdate);
    fireEvent.click(screen.getByTestId('option-done'));
    expect(onUpdate).toHaveBeenCalledWith(TASK.id, { status: 'done' });
    await waitFor(() => expect(status()).toHaveTextContent('Saving...'));
    expect(save()).toBeDisabled();
    await act(async () => { finish(); });
    await waitFor(() => expect(status()).toHaveTextContent('All changes saved'));
  });

  it('a status change while the title is unsaved keeps the title pending', async () => {
    const { onUpdate } = open();
    editTitle('Send invoice 42');
    fireEvent.click(screen.getByTestId('option-high'));
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(TASK.id, { priority: 'high' }));
    await waitFor(() => expect(status()).toHaveTextContent('Unsaved changes'));
    expect(screen.getByDisplayValue('Send invoice 42')).toBeInTheDocument();
  });

  it('the description Cancel goes back to the last saved text', async () => {
    const { onUpdate } = open();
    fireEvent.click(screen.getByText('To Acme'));
    fireEvent.change(screen.getByDisplayValue('To Acme'), { target: { value: 'Saved notes' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(TASK.id, { description: 'Saved notes' }));
    fireEvent.click(screen.getByText('Saved notes'));
    fireEvent.change(screen.getByDisplayValue('Saved notes'), { target: { value: 'Draft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Saved notes')).toBeInTheDocument();
    expect(status()).toHaveTextContent('All changes saved');
  });
});
