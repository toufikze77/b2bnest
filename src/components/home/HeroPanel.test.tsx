// The homepage hero's product panel (option B, layered layout): tabs with sample data, a small AI Studio card, decorative
// layers around them, and motion only in the browser when the visitor allows it.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HeroPanel from './HeroPanel';
import { HERO_CHIPS, HERO_SATELLITE_INVOICE, HERO_SATELLITE_PROJECTS, HERO_TABS } from '@/lib/heroPanel';

const realMatchMedia = window.matchMedia;
/** Pretend the visitor asked for reduced motion (the test setup matches no media query). */
const reduceMotion = () => {
  window.matchMedia = ((q: string) => ({ ...realMatchMedia(q), matches: q.includes('prefers-reduced-motion: reduce') })) as typeof window.matchMedia;
};
afterEach(() => { window.matchMedia = realMatchMedia; vi.useRealTimers(); });

const tab = (name: string) => within(screen.getByRole('tablist', { name: 'Product screens' })).getByRole('tab', { name });
const panel = () => screen.getByRole('tabpanel');
const bar = () => screen.queryByTestId('hero-progress');
const studio = () => screen.getByTestId('hero-ai-studio');
const typed = () => screen.getByTestId('hero-ai-studio-typed');
/** The progress line finished. jsdom has no AnimationEvent, so React listens for the prefixed event name there. */
const fill = () => fireEvent(bar()!, new Event('webkitAnimationEnd', { bubbles: true }));

describe('HeroPanel', () => {
  it('starts on CRM with its figure, four rows with status badges, the sample-data label and the AI Studio card', () => {
    render(<HeroPanel />);
    const group = screen.getByRole('group', { name: 'Product preview with sample data' });
    expect(within(group).getByText('Sample data')).toBeInTheDocument();
    expect(within(group).getAllByRole('tab').map((t) => t.textContent)).toEqual(['CRM', 'Invoices', 'Projects']);
    expect(tab('CRM')).toHaveAttribute('aria-selected', 'true');
    expect(panel()).toHaveAttribute('aria-labelledby', 'hero-tab-crm');
    expect(within(panel()).getByText('Open pipeline')).toBeInTheDocument();
    expect(within(panel()).getByText('£16,250')).toBeInTheDocument();
    expect(within(panel()).getAllByRole('listitem')).toHaveLength(4);
    expect(within(studio()).getByText('AI Studio')).toBeInTheDocument();
    expect(within(studio()).getByText('Business Advisor')).toBeInTheDocument();
    expect(within(studio()).getByText('Sample question and answer')).toBeInTheDocument();
    expect(within(studio()).getByText('General advice. Does not read your data.')).toBeInTheDocument();
    expect(within(studio()).getByText('How can I improve customer retention?')).toBeInTheDocument();
    expect(within(group).queryByRole('img')).toBeNull(); // drawn, not a screenshot
  });

  it("clicking a tab swaps the figures and the advisor's question and answer, and moves aria-selected", () => {
    render(<HeroPanel />);
    fireEvent.click(tab('Invoices'));
    expect(tab('Invoices')).toHaveAttribute('aria-selected', 'true');
    expect(tab('CRM')).toHaveAttribute('aria-selected', 'false');
    expect(within(panel()).getByText('£5,890')).toBeInTheDocument();
    expect(within(panel()).getByText('Overdue')).toBeInTheDocument();
    expect(studio()).toHaveTextContent('How can I reduce operational costs?');
    expect(studio()).toHaveTextContent(HERO_TABS[1].advisor.answer);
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

  it('the answer is typed out while playing, and screen readers get the whole answer at once', () => {
    vi.useFakeTimers();
    render(<HeroPanel />);
    const line = HERO_TABS[0].advisor.answer;
    expect(studio().querySelector('.sr-only')).toHaveTextContent(line);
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

  it('choosing a tab stops it for good, with the whole answer shown', () => {
    render(<HeroPanel />);
    fireEvent.click(tab('Projects'));
    expect(bar()).toBeNull();
    expect(typed()).toHaveTextContent(HERO_TABS[2].advisor.answer);
  });

  it('with reduced motion it is still: CRM, no progress line, the whole answer, no float', () => {
    vi.useFakeTimers();
    reduceMotion();
    render(<HeroPanel />);
    act(() => { vi.advanceTimersByTime(20000); });
    expect(bar()).toBeNull();
    expect(tab('CRM')).toHaveAttribute('aria-selected', 'true');
    expect(typed()).toHaveTextContent(HERO_TABS[0].advisor.answer);
    expect(studio().className).toMatch(/motion-safe:lg:animate-hero-float/); // the float only runs when motion is allowed
  });

  it('the sample figures add up', () => {
    const num = (s: string) => Number(s.replace(/[^\d.]/g, ''));
    for (const t of HERO_TABS) expect(t.rows.reduce((sum, r) => sum + num(r.meta), 0), t.id).toBe(num(t.value));
  });

  it("uses the advisor's real quick questions, and the answers are general: one short sentence, no mention of the sample rows, no claim to read data or act", () => {
    expect(HERO_TABS.map((t) => t.advisor.question)).toEqual([
      'How can I improve customer retention?',
      'How can I reduce operational costs?',
      'What growth strategies should I consider?',
    ]);
    const sampleWords = HERO_TABS.flatMap((t) => t.rows.map((r) => r.name));
    for (const t of HERO_TABS) {
      const a = t.advisor.answer;
      expect(a.match(/[.!?](\s|$)/g), t.id).toHaveLength(1);
      expect(a.length, t.id).toBeLessThanOrEqual(90);
      expect(a, t.id).not.toMatch(/\bI\b|\bI'|\bwe\b|want me|draft|noticed|your data|your numbers|overdue|INV-|£|\d/i);
      for (const w of sampleWords) expect(a, t.id).not.toContain(w);
    }
  });

  it('the AI Studio card is compact (260px at lg, 272px from xl, one-line footer) and overlaps the panel only at the bottom right', () => {
    render(<HeroPanel />);
    expect(studio().className).toMatch(/lg:w-\[260px\]/);
    expect(studio().className).toMatch(/xl:w-\[272px\]/);
    expect(studio().className).toMatch(/lg:ml-auto/);
    expect(studio().className).toMatch(/\bp-3\b/);
    expect(studio().className).toMatch(/lg:-mt-8/); // less than the panel's lg:pb-10, so it never reaches the rows
    expect(screen.getByTestId('hero-ai-studio-note').className).toMatch(/whitespace-nowrap/);
  });

  it('dark mode uses theme tokens only: a raised, bordered panel and a deep-blue AI Studio card, never a white block', () => {
    render(<HeroPanel />);
    const card = screen.getByRole('tabpanel').closest('.rounded-xl') as HTMLElement;
    expect(card.className).toMatch(/dark:border-primary\/45/);
    expect(card.className).toMatch(/dark:bg-secondary\b/);
    expect(studio().className).toMatch(/dark:bg-\[color-mix\(in_hsl,hsl\(var\(--background\)\),hsl\(var\(--primary\)\)/);
    expect(studio().className).toMatch(/dark:text-foreground/);
    for (const el of [card, studio()]) expect(el.className).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });

  const LAYERS = ['hero-backdrop', 'hero-chip-layer', 'hero-satellite-invoice', 'hero-satellite-projects'];

  it('the decorative layers are aria-hidden, hold nothing focusable and ignore the pointer', () => {
    render(<HeroPanel />);
    for (const id of LAYERS) {
      const el = screen.getByTestId(id);
      expect(el, id).toHaveAttribute('aria-hidden', 'true');
      expect(el.className, id).toMatch(/pointer-events-none/);
      expect(el.querySelectorAll('a, button, input, select, textarea, [tabindex]'), id).toHaveLength(0);
    }
    // Screen readers still get the panel: the tabs and rows are outside the layers.
    expect(screen.getAllByRole('tab')).toHaveLength(3);
  });

  it('the satellites show the same sample data as the panel: a Sent invoice from the Invoices tab and two projects from the Projects tab', () => {
    render(<HeroPanel />);
    const invoiceRow = HERO_TABS[1].rows.find((r) => r.name === `${HERO_SATELLITE_INVOICE.number} ${HERO_SATELLITE_INVOICE.client}`);
    expect(invoiceRow).toBeDefined();
    expect(invoiceRow!.meta).toBe(HERO_SATELLITE_INVOICE.amount);
    expect(invoiceRow!.status).toBe(HERO_SATELLITE_INVOICE.status);
    const inv = screen.getByTestId('hero-satellite-invoice');
    for (const t of [HERO_SATELLITE_INVOICE.number, HERO_SATELLITE_INVOICE.client, HERO_SATELLITE_INVOICE.amount, HERO_SATELLITE_INVOICE.status]) expect(inv).toHaveTextContent(t);

    expect(HERO_SATELLITE_PROJECTS).toHaveLength(2);
    const projectNames = HERO_TABS[2].rows.map((r) => r.name);
    const proj = screen.getByTestId('hero-satellite-projects');
    for (const p of HERO_SATELLITE_PROJECTS) {
      expect(projectNames).toContain(p.name);
      expect(p.progress).toBeGreaterThan(0);
      expect(p.progress).toBeLessThanOrEqual(100);
      expect(proj).toHaveTextContent(`${p.name}${p.progress}%`);
    }
  });

  it('the floating chip names a sample product event and changes with the tab', () => {
    render(<HeroPanel />);
    expect(screen.getByTestId('hero-chip')).toHaveTextContent(HERO_CHIPS.crm);
    fireEvent.click(tab('Invoices'));
    expect(screen.getByTestId('hero-chip')).toHaveTextContent(HERO_CHIPS.invoices);
    fireEvent.click(tab('Projects'));
    expect(screen.getByTestId('hero-chip')).toHaveTextContent(HERO_CHIPS.projects);
    expect(Object.values(HERO_CHIPS)).toEqual(['Quote sent', 'Invoice paid', 'Task done']);
  });

  it('tilt and float run only when motion is allowed; the layers and tilt exist only from lg up', () => {
    render(<HeroPanel />);
    const main = screen.getByTestId('hero-main-card');
    // The tilt is behind motion-safe and lg: reduced motion and phones get a flat panel.
    expect(main.className).toMatch(/lg:motion-safe:\[transform:rotateY\(-5deg\)_rotateX\(2deg\)\]/);
    expect(main.className).not.toMatch(/(^|\s)(lg:)?\[transform:/);
    for (const id of ['hero-satellite-invoice', 'hero-satellite-projects']) {
      const cls = screen.getByTestId(id).className;
      expect(cls, id).toMatch(/motion-safe:animate-hero-drift/);
      expect(cls, id).not.toMatch(/(^|\s)animate-/);
    }
    expect(screen.getByTestId('hero-chip').className).toMatch(/motion-safe:animate-hero-chip/);
    for (const id of LAYERS) expect(screen.getByTestId(id).className, id).toMatch(/\bhidden\b.*\blg:block\b/);
  });

  it('under reduced motion nothing in the layers moves over time and the CRM chip stays', () => {
    vi.useFakeTimers();
    reduceMotion();
    render(<HeroPanel />);
    act(() => { vi.advanceTimersByTime(20000); });
    expect(screen.getByTestId('hero-chip')).toHaveTextContent(HERO_CHIPS.crm);
  });
});
