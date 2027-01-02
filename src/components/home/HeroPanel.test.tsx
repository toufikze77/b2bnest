// The homepage hero's product panel (option A): the four steps from first contact to paid, with no sample records, and
// motion only in the browser when the visitor allows it.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HeroPanel from './HeroPanel';
import { HERO_DONE_MS, HERO_HOLD_MS, HERO_STEPS, HERO_WORK_MS } from '@/lib/heroPanel';
import { HOW_IT_WORKS } from '@/lib/homepage';

const realMatchMedia = window.matchMedia;
const reduceMotion = () => {
  window.matchMedia = ((q: string) => ({ ...realMatchMedia(q), matches: q.includes('prefers-reduced-motion: reduce') })) as typeof window.matchMedia;
};
afterEach(() => { window.matchMedia = realMatchMedia; vi.useRealTimers(); });

const board = () => screen.getByRole('group', { name: 'From first contact to paid, in one workspace' });
const statuses = () => screen.getAllByTestId('hero-step').map((li) => li.getAttribute('data-status'));
const badges = () => screen.getAllByTestId('hero-step').map((li) => li.querySelectorAll('span.rounded-full.border')[0]?.textContent);
const pop = () => screen.getByTestId('hero-pop');
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe('HeroPanel', () => {
  it('lists the four real steps, in the same words as How it works, and where each happens', () => {
    reduceMotion();
    render(<HeroPanel />);
    const items = within(board()).getAllByRole('listitem');
    expect(items.map((li) => li.querySelector('p')?.textContent)).toEqual(HOW_IT_WORKS.map((s) => s.title));
    expect(HERO_STEPS.map((s) => s.where)).toEqual(['CRM', 'Quotes', 'Projects', 'Invoices']);
    for (const s of HERO_STEPS) expect(within(board()).getAllByText(s.where).length).toBeGreaterThan(0);
    expect(within(board()).getByText('From first contact to paid')).toBeInTheDocument();
  });

  it('shows no sample labels, records, amounts, avatars or pictures', () => {
    reduceMotion();
    const { container } = render(<HeroPanel />);
    const text = container.textContent ?? '';
    expect(text).not.toMatch(/sample/i);
    expect(text).not.toMatch(/[£$€]\s?\d|\d{2,}/);
    expect(container.querySelector('img, svg[role="img"]')).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('under reduced motion it is still: every step done, the last pop-up showing, nothing changes over time', () => {
    vi.useFakeTimers();
    reduceMotion();
    render(<HeroPanel />);
    expect(statuses()).toEqual(['done', 'done', 'done', 'done']);
    expect(badges()).toEqual(['Done', 'Done', 'Done', 'Done']);
    expect(pop()).toHaveTextContent('Invoices');
    expect(pop()).toHaveTextContent('Invoice marked paid');
    wait(20000);
    expect(statuses()).toEqual(['done', 'done', 'done', 'done']);
  });

  it('plays by itself: each step goes To do, Working, Done in turn, with its pop-up, then holds and starts again', () => {
    vi.useFakeTimers();
    render(<HeroPanel />);
    expect(statuses()).toEqual(['working', 'todo', 'todo', 'todo']);
    expect(badges()).toEqual(['Working', 'To do', 'To do', 'To do']);
    expect(pop()).toHaveTextContent('Deal moved to Won');
    wait(HERO_WORK_MS);
    expect(statuses()).toEqual(['done', 'todo', 'todo', 'todo']);
    wait(HERO_DONE_MS);
    expect(statuses()).toEqual(['done', 'working', 'todo', 'todo']);
    expect(pop()).toHaveTextContent('Quote sent as a PDF');
    wait(HERO_WORK_MS); wait(HERO_DONE_MS);
    expect(pop()).toHaveTextContent('Tasks shared with the team');
    wait(HERO_WORK_MS); wait(HERO_DONE_MS); wait(HERO_WORK_MS);
    expect(statuses()).toEqual(['done', 'done', 'done', 'done']);
    expect(pop()).toHaveTextContent('Invoice marked paid');
    wait(HERO_HOLD_MS - 1);
    expect(statuses()).toEqual(['done', 'done', 'done', 'done']);
    wait(1);
    expect(statuses()).toEqual(['working', 'todo', 'todo', 'todo']);
  });

  it('pauses while hovered and carries on when the pointer leaves', () => {
    vi.useFakeTimers();
    render(<HeroPanel />);
    fireEvent.mouseEnter(board());
    wait(10000);
    expect(statuses()).toEqual(['working', 'todo', 'todo', 'todo']);
    fireEvent.mouseLeave(board());
    wait(HERO_WORK_MS);
    expect(statuses()).toEqual(['done', 'todo', 'todo', 'todo']);
  });

  it('the pop-up only shows from the lg breakpoint, is hidden from screen readers, and the two layers use inverted theme tokens', () => {
    reduceMotion();
    render(<HeroPanel />);
    expect(pop()).toHaveAttribute('aria-hidden', 'true');
    expect(pop().className).toMatch(/\bhidden\b.*\blg:flex\b|\blg:flex\b.*\bhidden\b/);
    const card = board().firstElementChild as HTMLElement;
    // Board on foreground (dark in light mode, light in dark mode); pop-up on card (the opposite), so each stands out.
    expect(card.className).toMatch(/\bbg-foreground\b/);
    expect(card.className).toMatch(/\btext-background\b/);
    expect(pop().className).toMatch(/\bbg-card\b/);
    expect(pop().className).toMatch(/\btext-foreground\b|\bborder-primary\b/);
    expect(card.className).not.toMatch(/#[0-9a-f]{3,6}/i);
  });
});
