// Real product screenshots on the homepage (src/lib/productShots.ts). The fixtures below are fictional manifest entries:
// no image file is read or drawn, only the markup is checked.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { FeatureShowcase } from './HomeSections';
import ProductShots from './ProductShots';
import { galleryShots, PRODUCT_SHOTS, SHOT_FILES, tabShots, type ProductShot } from '@/lib/productShots';

const root = join(__dirname, '..', '..', '..');
const shot = (id: ProductShot['id'], w = 1440, h = 900): ProductShot =>
  ({ id, file: `${id}.webp`, alt: `Fictional ${id} screen used only in this test`, caption: `${id} caption`, width: w, height: h, readableWidth: 800 });
const CRM = shot('crm'), PROJECTS = shot('projects'), QUOTES = shot('quotes', 1280, 800), INVOICES = shot('invoices'), TEAM = shot('team');

const show = (el: React.ReactElement) => render(<MemoryRouter>{el}</MemoryRouter>);
const openTab = (name: string) => fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0, ctrlKey: false });
const panel = () => screen.getByRole('tabpanel');

describe('feature tabs', () => {
  it('a tab with a real shot shows an img with alt, width and height, lazy loaded, and no "Sample data" label', () => {
    show(<FeatureShowcase shots={[CRM]} />);
    const img = within(panel()).getByRole('img', { name: CRM.alt });
    expect(img).toHaveAttribute('src', '/screenshots/crm.webp');
    expect(img).toHaveAttribute('width', '1440');
    expect(img).toHaveAttribute('height', '900');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).not.toHaveAttribute('fetchpriority');
    expect(within(panel()).queryByText('Sample data')).toBeNull();
  });

  it('a tab without a real shot keeps its sample-data preview and label', () => {
    show(<FeatureShowcase shots={[CRM]} />);
    openTab('Finance and cash flow');
    expect(within(panel()).getByText('Sample data')).toBeInTheDocument();
    expect(within(panel()).queryByRole('img')).toBeNull();
  });

  it('Quotes and invoices uses both shots, in that order, with captions; one alone is shown alone', () => {
    const { unmount } = show(<FeatureShowcase shots={[INVOICES, QUOTES]} />);
    openTab('Quotes and invoices');
    expect(within(panel()).getAllByRole('img').map((i) => i.getAttribute('alt'))).toEqual([QUOTES.alt, INVOICES.alt]);
    expect(within(panel()).getByText('quotes caption')).toBeInTheDocument();
    expect(within(panel()).queryByText('Sample data')).toBeNull();
    unmount();
    show(<FeatureShowcase shots={[INVOICES]} />);
    openTab('Quotes and invoices');
    expect(within(panel()).getAllByRole('img')).toHaveLength(1);
  });

  it('an empty manifest leaves every tab on its sample-data preview', () => {
    show(<FeatureShowcase shots={[]} />);
    for (const name of ['CRM', 'Projects and tasks', 'Quotes and invoices']) {
      openTab(name);
      expect(within(panel()).getByText('Sample data')).toBeInTheDocument();
      expect(within(panel()).queryByRole('img')).toBeNull();
    }
  });
});

describe('enlarging a shot', () => {
  it('click opens a dialog with the full-size image and a caption; Escape closes it and focus returns to the shot', async () => {
    show(<FeatureShowcase shots={[CRM]} />);
    expect(screen.queryByRole('dialog')).toBeNull(); // nothing rendered until opened
    const shot = screen.getByTestId('enlarge-crm');
    expect(shot).toHaveAccessibleName(`Enlarge: ${CRM.alt}`);
    act(() => shot.focus());
    fireEvent.click(shot);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'crm caption' })).toBeInTheDocument();
    const big = within(dialog).getByRole('img', { name: CRM.alt });
    expect(big).toHaveAttribute('width', String(CRM.width));
    expect(big.style.width).toBe(`${CRM.width}px`); // natural width, in a scrollable area
    expect(big.parentElement!.className).toMatch(/overflow-auto/);
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('enlarge-crm')).toHaveFocus();
  });

  it('Enter on the shot opens it (it is a real button) and the "Enlarge" hint shows on hover and focus', async () => {
    show(<FeatureShowcase shots={[CRM]} />);
    const shot = screen.getByTestId('enlarge-crm');
    expect(shot.tagName).toBe('BUTTON');
    const hint = screen.getByTestId('enlarge-hint');
    expect(hint).toHaveAttribute('aria-hidden', 'true');
    expect(hint).toHaveTextContent('Enlarge');
    expect(hint.className).toMatch(/group-hover\/frame:opacity-100/);
    expect(hint.className).toMatch(/group-focus-within\/frame:opacity-100/);
    expect(hint.className).toMatch(/motion-safe:transition-opacity/);
    fireEvent.keyDown(shot, { key: 'Enter' });
    fireEvent.click(shot); // a button turns Enter into a click in browsers; jsdom does not
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('feature-tab shots (the sideways-scroll frame) and gallery shots open the same way', async () => {
    const a = show(<FeatureShowcase shots={[CRM]} />);
    const frame = within(panel()).getByRole('region', { name: /scroll sideways/ });
    fireEvent.click(within(frame).getByTestId('enlarge-crm'));
    expect(within(await screen.findByRole('dialog')).getByRole('img', { name: CRM.alt })).toBeInTheDocument();
    a.unmount();
    show(<ProductShots shots={[CRM, TEAM]} />);
    fireEvent.click(screen.getByTestId('enlarge-team'));
    expect(within(await screen.findByRole('dialog')).getByRole('heading', { name: 'team caption' })).toBeInTheDocument();
  });
});

describe('"See it" gallery', () => {
  it('renders nothing for an empty manifest, or when every shot is already in a tab', () => {
    const a = show(<ProductShots shots={[]} />);
    expect(a.container).toBeEmptyDOMElement();
    a.unmount();
    const b = show(<ProductShots shots={[CRM, PROJECTS, QUOTES, INVOICES]} />);
    expect(b.container).toBeEmptyDOMElement();
  });

  it('shows only the shots no tab uses, with alt, size and caption', () => {
    show(<ProductShots shots={[CRM, TEAM]} />);
    const section = screen.getByRole('region', { name: 'See it' });
    const imgs = within(section).getAllByRole('img');
    expect(imgs.map((i) => i.getAttribute('alt'))).toEqual([TEAM.alt]);
    expect(imgs[0]).toHaveAttribute('width', '1440');
    expect(imgs[0]).toHaveAttribute('loading', 'lazy');
    expect(within(section).getByText('team caption')).toBeInTheDocument();
    expect(within(section).queryByText('Sample data')).toBeNull();
  });
});

describe('selection rules', () => {
  it('tabs and gallery pick the right shots', () => {
    expect(tabShots('crm', [CRM])).toEqual([CRM]);
    expect(tabShots('finance', [CRM, TEAM])).toEqual([]);
    expect(galleryShots([CRM, PROJECTS, QUOTES, INVOICES, TEAM])).toEqual([TEAM]);
  });
});

describe('the real manifest', () => {
  it('every registered shot is a WebP that exists, with its real size and a specific alt text', () => {
    const ids = new Set<string>();
    for (const s of PRODUCT_SHOTS) {
      expect(ids.has(s.id), `${s.id} registered twice`).toBe(false);
      ids.add(s.id);
      expect(s.file).toMatch(/\.webp$/);
      expect(existsSync(join(root, 'public', 'screenshots', s.file)), s.file).toBe(true);
      expect(s.width).toBeGreaterThan(0);
      expect(s.height).toBeGreaterThan(0);
      expect(s.alt.length, `${s.id} alt`).toBeGreaterThan(15);
      expect(s.alt).not.toMatch(/screenshot|image of|picture of/i);
    }
  });

  it('the conversion script expects the same files as the manifest', () => {
    const script = readFileSync(join(root, 'scripts', 'screenshots-to-webp.py'), 'utf8');
    for (const [id, file] of Object.entries(SHOT_FILES)) expect(script).toContain(`"${id}": "${file}"`);
  });
});
