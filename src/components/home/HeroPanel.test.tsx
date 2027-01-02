// The homepage hero's board: the four steps from first contact to paid, with no sample records, high-contrast theme
// tokens, and motion only in the browser when the visitor allows it.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HeroPanel from './HeroPanel';
import { HERO_DONE_MS, HERO_HOLD_MS, HERO_STEPS, HERO_STILL_STEP, HERO_WORK_MS } from '@/lib/heroPanel';
import { HOW_IT_WORKS } from '@/lib/homepage';

const realMatchMedia = window.matchMedia;
const reduceMotion = () => {
  window.matchMedia = ((q: string) => ({ ...realMatchMedia(q), matches: q.includes('prefers-reduced-motion: reduce') })) as typeof window.matchMedia;
};
afterEach(() => { window.matchMedia = realMatchMedia; vi.useRealTimers(); });

const board = () => screen.getByRole('group', { name: 'From first contact to paid, in one workspace' });
const rows = () => screen.getAllByTestId('hero-step');
const statuses = () => rows().map((li) => li.getAttribute('data-status'));
const pills = () => rows().map((li) => li.querySelector('span.rounded-full')?.textContent);
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const STILL = ['done', 'done', 'working', 'todo'];

describe('HeroPanel', () => {
  it('has the title and the four real steps, in the same words as How it works, each with where it happens', () => {
    reduceMotion();
    render(<HeroPanel />);
    expect(within(board()).getByTestId('hero-board-title')).toHaveTextContent('From first contact to paid');
    expect(within(board()).getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getAllByTestId('hero-step-title').map((e) => e.textContent)).toEqual(HOW_IT_WORKS.map((s) => s.title));
    expect(screen.getAllByTestId('hero-step-where').map((e) => e.textContent)).toEqual(['in CRM', 'in Quotes', 'in Projects', 'in Invoices']);
    expect(HERO_STEPS.map((s) => s.icon)).toEqual(['users', 'file', 'kanban', 'receipt']);
  });

  it('is only the board: no sample labels, records, amounts, pictures, AI card, pop-up or decorative layers', () => {
    reduceMotion();
    const { container } = render(<HeroPanel />);
    const text = container.textContent ?? '';
    expect(text).not.toMatch(/sample|advisor/i);
    expect(text).not.toMatch(/\bAI\b/);
    expect(text).not.toMatch(/[£$€]\s?\d|\d{2,}/);
    expect(screen.queryByRole('img')).toBeNull();
    expect(container.querySelector('[class*="absolute"], [class*="rotate"], [class*="animate-"]')).toBeNull();
    expect(screen.queryByTestId('hero-pop')).toBeNull();
    // Icons are decoration inside the tiles.
    for (const tile of screen.getAllByTestId('hero-step-icon')) expect(tile).toHaveAttribute('aria-hidden', 'true');
  });

  it('under reduced motion it is a still frame (two done, one working, one to do) that never changes', () => {
    vi.useFakeTimers();
    reduceMotion();
    render(<HeroPanel />);
    expect(statuses()).toEqual(STILL);
    expect(pills()).toEqual(['Done', 'Done', 'Working', 'To do']);
    wait(30000);
    expect(statuses()).toEqual(STILL);
  });

  it('the working row has a 2px accent outline and a solid accent icon tile; the others do not', () => {
    reduceMotion();
    render(<HeroPanel />);
    rows().forEach((li, i) => {
      const tile = li.querySelector('[data-testid="hero-step-icon"]')!;
      if (i === HERO_STILL_STEP) {
        expect(li.className).toMatch(/\bring-2\b/);
        expect(li.className).toMatch(/\bring-primary\b/);
        expect(tile.className).toMatch(/\bbg-primary\b/);
        expect(tile.className).toMatch(/\btext-primary-foreground\b/);
      } else {
        expect(li.className).not.toMatch(/\bring-2\b/);
        expect(tile.className).not.toMatch(/\bbg-primary\b(?!\/)/);
      }
    });
  });

  it('plays by itself from the still frame, about 2.8 seconds a step, then holds and starts again', () => {
    expect(HERO_WORK_MS + HERO_DONE_MS).toBeGreaterThanOrEqual(2500);
    expect(HERO_WORK_MS + HERO_DONE_MS).toBeLessThanOrEqual(3000);
    vi.useFakeTimers();
    render(<HeroPanel />);
    expect(statuses()).toEqual(STILL);
    wait(HERO_WORK_MS);
    expect(statuses()).toEqual(['done', 'done', 'done', 'todo']);
    wait(HERO_DONE_MS);
    expect(statuses()).toEqual(['done', 'done', 'done', 'working']);
    wait(HERO_WORK_MS);
    expect(statuses()).toEqual(['done', 'done', 'done', 'done']);
    wait(HERO_HOLD_MS - 1);
    expect(statuses()).toEqual(['done', 'done', 'done', 'done']);
    wait(1);
    expect(statuses()).toEqual(['working', 'todo', 'todo', 'todo']);
    expect(pills()).toEqual(['Working', 'To do', 'To do', 'To do']);
    wait(HERO_WORK_MS);
    wait(HERO_DONE_MS);
    expect(statuses()).toEqual(['done', 'working', 'todo', 'todo']);
  });

  it('pauses while hovered or focused from the keyboard, and carries on after', () => {
    vi.useFakeTimers();
    render(<HeroPanel />);
    expect(board()).toHaveAttribute('tabindex', '0');
    fireEvent.mouseEnter(board());
    wait(10000);
    expect(statuses()).toEqual(STILL);
    fireEvent.mouseLeave(board());
    fireEvent.focus(board());
    wait(10000);
    expect(statuses()).toEqual(STILL);
    fireEvent.blur(board());
    wait(HERO_WORK_MS);
    expect(statuses()).toEqual(['done', 'done', 'done', 'todo']);
  });

  it('uses the inverted board tokens only: card and rows in board colours with board text, tinted pills, text no smaller than 12px', () => {
    reduceMotion();
    const { container } = render(<HeroPanel />);
    const card = board().firstElementChild as HTMLElement;
    expect(card.className).toMatch(/\bbg-board\b(?!-)/);
    expect(card.className).toMatch(/\btext-board-foreground\b/);
    expect(card.className).not.toMatch(/\bbg-card\b|\bbg-background\b/);
    for (const li of rows()) expect(li.className).toMatch(/\bbg-board-row\b/);
    for (const e of screen.getAllByTestId('hero-step-title')) expect(e.className).toMatch(/\btext-board-foreground\b/);
    for (const e of screen.getAllByTestId('hero-step-where')) expect(e.className).toMatch(/\btext-board-muted\b/);
    const [done, , working, todo] = rows().map((li) => li.querySelector('span.rounded-full')!.className);
    expect(done).toMatch(/bg-board-success\/15/);
    expect(done).toMatch(/\btext-board-success\b/);
    expect(working).toMatch(/\bbg-primary\b/);
    expect(working).toMatch(/\btext-primary-foreground\b/);
    expect(todo).toMatch(/\btext-board-muted\b/);
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(/i);
    // Sizes: title 16px, step 15px, muted line 13px, pills 12px; nothing smaller.
    expect(container.innerHTML.match(/text-\[(\d+)px\]/g)?.map((m) => Number(m.match(/\d+/)![0])).every((n) => n >= 13)).toBe(true);
    expect(container.innerHTML).not.toMatch(/text-\[1[01]px\]|text-\[\d(\.\d+)?rem\]/);
  });

  it('is at most about 430px wide from sm up and full width on phones', () => {
    render(<HeroPanel />);
    expect(board().className).toMatch(/\bw-full\b/);
    expect(board().className).toMatch(/sm:max-w-\[430px\]/);
  });
});
