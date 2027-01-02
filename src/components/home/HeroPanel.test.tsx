// The homepage hero's product panel (option B): tabs with sample data, a Nest AI card, and motion only in the browser
// when the visitor allows it.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HeroPanel from './HeroPanel';
import { HERO_TABS } from '@/lib/heroPanel';

const realMatchMedia = window.matchMedia;
/** Pretend the visitor asked for reduced motion (the test setup matches no media query). */
const reduceMotion = () => {
  window.matchMedia = ((q: string) => ({ ...realMatchMedia(q), matches: q.includes('prefers-reduced-motion: reduce') })) as typeof window.matchMedia;
};
afterEach(() => { window.matchMedia = realMatchMedia; vi.useRealTimers(); });

const tab = (name: string) => within(screen.getByRole('tablist', { name: 'Product screens' })).getByRole('tab', { name });
const panel = () => screen.getByRole('tabpanel');
const bar = () => screen.queryByTestId('hero-progress');
const nest = () => screen.getByTestId('hero-nest-ai');
const typed = () => screen.getByTestId('hero-nest-typed');
/** The progress line finished. jsdom has no AnimationEvent, so React listens for the prefixed event name there. */
const fill = () => fireEvent(bar()!, new Event('webkitAnimationEnd', { bubbles: true }));

describe('HeroPanel', () => {
  it('starts on CRM with its figure, four rows with status badges, the sample-data label and Nest AI', () => {
    render(<HeroPanel />);
    const group = screen.getByRole('group', { name: 'Product preview with sample data' });
    expect(within(group).getByText('Sample data')).toBeInTheDocument();
    expect(within(group).getAllByRole('tab').map((t) => t.textContent)).toEqual(['CRM', 'Invoices', 'Projects']);
    expect(tab('CRM')).toHaveAttribute('aria-selected', 'true');
    expect(panel()).toHaveAttribute('aria-labelledby', 'hero-tab-crm');
    expect(within(panel()).getByText('Open pipeline')).toBeInTheDocument();
    expect(within(panel()).getByText('£16,250')).toBeInTheDocument();
    expect(within(panel()).getAllByRole('listitem')).toHaveLength(4);
    expect(within(nest()).getByText('Nest AI')).toBeInTheDocument();
    expect(within(group).queryByRole('img')).toBeNull(); // drawn, not a screenshot
  });

  it('clicking a tab swaps the figures and the Nest AI line, and moves aria-selected', () => {
    render(<HeroPanel />);
    fireEvent.click(tab('Invoices'));
    expect(tab('Invoices')).toHaveAttribute('aria-selected', 'true');
    expect(tab('CRM')).toHaveAttribute('aria-selected', 'false');
    expect(within(panel()).getByText('£5,890')).toBeInTheDocument();
    expect(within(panel()).getByText('Overdue')).toBeInTheDocument();
    expect(nest()).toHaveTextContent(HERO_TABS[1].ai);
    fireEvent.click(tab('Projects'));
    expect(within(panel()).getByText('34 tasks')).toBeInTheDocument();
  });

  it('arrow keys, Home and End move between tabs with focus; only the selected tab is in the Tab order; focus rings show', () => {
    render(<HeroPanel />);
    expect(tab('CRM')).toHaveAttribute('tabindex', '0');
    expect(tab('Invoices')).toHaveAttribute('tabindex', '-1');
    act(() => tab('CRM').focus());
    fireEvent.keyDown(tab('CRM'), { key: 'ArrowRight' });
    expect(tab('Invoices')).toHaveFocus();
    expect(tab('Invoices')).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tab('Invoices'), { key: 'End' });
    expect(tab('Projects')).toHaveFocus();
    fireEvent.keyDown(tab('Projects'), { key: 'ArrowRight' }); // wraps round
    expect(tab('CRM')).toHaveFocus();
    fireEvent.keyDown(tab('CRM'), { key: 'ArrowLeft' });
    expect(tab('Projects')).toHaveFocus();
    fireEvent.keyDown(tab('Projects'), { key: 'Home' });
    expect(tab('CRM')).toHaveAttribute('aria-selected', 'true');
    for (const name of ['CRM', 'Invoices', 'Projects']) {
      expect(tab(name)).toHaveAttribute('type', 'button');
      expect(tab(name).className).toMatch(/focus-visible:ring-2/);
    }
  });

  it('plays by itself: a line fills under the current tab and the next tab opens when it is full, round and round', () => {
    render(<HeroPanel />);
    expect(tab('CRM')).toContainElement(bar());
    expect(bar()).toHaveStyle({ animationPlayState: 'running' });
    fill();
    expect(tab('Invoices')).toHaveAttribute('aria-selected', 'true');
    fill();
    fill();
    expect(tab('CRM')).toHaveAttribute('aria-selected', 'true');
  });

  it('Nest AI types its line while playing, and screen readers get the whole line at once', () => {
    vi.useFakeTimers();
    render(<HeroPanel />);
    const line = HERO_TABS[0].ai;
    expect(nest().querySelector('.sr-only')).toHaveTextContent(line);
    expect(typed().textContent).not.toContain(line);
    act(() => { vi.advanceTimersByTime(line.length * 40); });
    expect(typed()).toHaveTextContent(line);
  });

  it('pauses while hovered or focused, and carries on after', () => {
    render(<HeroPanel />);
    const group = screen.getByRole('group', { name: 'Product preview with sample data' });
    fireEvent.mouseEnter(group);
    expect(bar()).toHaveStyle({ animationPlayState: 'paused' });
    fireEvent.mouseLeave(group);
    expect(bar()).toHaveStyle({ animationPlayState: 'running' });
    act(() => tab('CRM').focus());
    expect(bar()).toHaveStyle({ animationPlayState: 'paused' });
    act(() => tab('CRM').blur());
    expect(bar()).toHaveStyle({ animationPlayState: 'running' });
  });

  it('choosing a tab stops it for good, with the whole Nest AI line shown', () => {
    render(<HeroPanel />);
    fireEvent.click(tab('Projects'));
    expect(bar()).toBeNull();
    expect(typed()).toHaveTextContent(HERO_TABS[2].ai);
  });

  it('with reduced motion it is still: CRM, no progress line, the whole Nest AI line, no float', () => {
    vi.useFakeTimers();
    reduceMotion();
    render(<HeroPanel />);
    act(() => { vi.advanceTimersByTime(20000); });
    expect(bar()).toBeNull();
    expect(tab('CRM')).toHaveAttribute('aria-selected', 'true');
    expect(typed()).toHaveTextContent(HERO_TABS[0].ai);
    expect(nest().className).toMatch(/motion-safe:lg:animate-hero-float/); // the float only runs when motion is allowed
  });

  it('the sample figures add up, and no Nest AI line claims something was already done', () => {
    const num = (s: string) => Number(s.replace(/[^\d.]/g, ''));
    for (const t of HERO_TABS) {
      expect(t.rows.reduce((sum, r) => sum + num(r.meta), 0), t.id).toBe(num(t.value));
      expect(t.ai, t.id).toMatch(/\?$/); // an offer, phrased as a question
    }
  });
});
