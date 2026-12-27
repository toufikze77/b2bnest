// Wide screens: the header, every homepage section and the footer share one 1200px content width, centred, so all
// left edges line up at 1440px and 1920px. (Measured in a browser for this change: sections, logo and footer all start
// at 120px at 1440 and 360px at 1920. jsdom has no layout, so this checks the classes that produce it.)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

describe('one content width across the homepage', () => {
  it('sections use the centred 1200px wrapper', () => {
    expect(src('components/home/HomeSections.tsx')).toContain("const WRAP = 'mx-auto max-w-[1200px]';");
    expect(src('components/HeroSection.tsx')).toMatch(/mx-auto grid max-w-\[1200px\]/);
    expect(src('pages/Index.tsx')).toMatch(/mx-auto flex max-w-\[1200px\]/);
    expect(src('components/home/ProductShots.tsx')).toMatch(/mx-auto max-w-\[1200px\]/);
  });

  it('the header box is 1264px with 32px padding inside (= 1200px content), and the footer box is 1200px', () => {
    const header = src('components/Header.tsx');
    expect(header).toMatch(/max-w-\[1264px\] mx-auto px-4 sm:px-6 lg:px-8/);
    expect(header).not.toMatch(/max-w-7xl/);
    const footer = src('components/Footer.tsx');
    expect(footer).toMatch(/<footer className="[^"]*px-4 sm:px-6 lg:px-8">/);
    expect(footer).toMatch(/max-w-\[1200px\] mx-auto/);
    expect(footer).not.toMatch(/max-w-7xl/);
  });
});
