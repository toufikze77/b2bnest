// Real product screenshots on the homepage (src/lib/productShots.ts). The fixtures below are fictional manifest entries:
// no image file is read or drawn, only the markup is checked.
import { fireEvent, render, screen, within } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { FeatureShowcase } from './HomeSections';
import ProductShots from './ProductShots';
import HeroSection from '@/components/HeroSection';
import { galleryShots, heroShots, PRODUCT_SHOTS, SHOT_FILES, tabShots, type ProductShot } from '@/lib/productShots';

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

describe('hero', () => {
  const realFigures = () => document.querySelectorAll('[data-testid^="real-shot-"]');

  it('uses the CRM and invoice shots only when both exist; the first loads eagerly with high priority', () => {
    show(<HeroSection shots={[CRM, INVOICES, PROJECTS]} />);
    const group = screen.getByRole('group', { name: 'Product preview' });
    const imgs = within(group).getAllByRole('img');
    expect(imgs.map((i) => i.getAttribute('alt'))).toEqual([CRM.alt, INVOICES.alt, PROJECTS.alt]);
    expect(imgs[0]).toHaveAttribute('loading', 'eager');
    expect(imgs[0]).toHaveAttribute('fetchpriority', 'high');
    expect(imgs[1]).toHaveAttribute('loading', 'lazy');
    for (const i of imgs) { expect(i).toHaveAttribute('width'); expect(i).toHaveAttribute('height'); }
    expect(within(group).queryByText('Sample data')).toBeNull();
  });

  it('without projects.png the project card stays sample data, in its own card, never inside a real shot', () => {
    show(<HeroSection shots={[CRM, INVOICES]} />);
    const group = screen.getByRole('group', { name: 'Product preview' });
    expect(within(group).getAllByRole('img')).toHaveLength(2);
    expect(within(group).getAllByText('Sample data')).toHaveLength(1);
    for (const f of realFigures()) expect(within(f as HTMLElement).queryByText('Sample data')).toBeNull();
  });

  it('with only one of the two, the hero keeps the layered sample-data preview', () => {
    show(<HeroSection shots={[CRM, PROJECTS]} />);
    const group = screen.getByRole('group', { name: 'Product preview with sample data' });
    expect(within(group).queryByRole('img')).toBeNull();
    expect(within(group).getAllByText('Sample data').length).toBeGreaterThanOrEqual(3);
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
  it('tabs, hero and gallery pick the right shots', () => {
    expect(tabShots('crm', [CRM])).toEqual([CRM]);
    expect(tabShots('finance', [CRM, TEAM])).toEqual([]);
    expect(heroShots([CRM])).toBeNull();
    expect(heroShots([INVOICES, CRM])).toEqual({ crm: CRM, invoices: INVOICES, projects: null });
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
