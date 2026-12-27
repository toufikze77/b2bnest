// The catch-all page: /for/teams (not built yet; AUDIENCE_ROUTES_LIVE is false) and any other unknown path show a
// clear "Page not found" message with links to Home and Pricing, and ask crawlers not to index the URL.
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import NotFound from './NotFound';
import { AUDIENCE_ROUTES_LIVE } from '@/lib/homepage';

const at = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/" element={<div>Home page</div>} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  </MemoryRouter>,
);

describe('Page not found', () => {
  it.each(['/for/teams', '/for/freelancers', '/no-such-page'])('%s shows the message and links to Home and Pricing', (path) => {
    at(path);
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the homepage' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'See pricing' })).toHaveAttribute('href', '/pricing');
    expect(document.title).toBe('Page not found | B2BNest');
    expect(document.head.querySelector('meta[name="robots"][data-notfound]')?.getAttribute('content')).toBe('noindex');
  });

  it('is not a full-screen box that pushes the message below the fold, and uses theme colours', () => {
    const { container } = at('/for/teams');
    const html = container.innerHTML;
    expect(html).not.toMatch(/min-h-screen|bg-gray-100|text-gray-600/);
  });

  it('the /for/* pages are still not built: no route in App.tsx and AUDIENCE_ROUTES_LIVE stays false', () => {
    const app = readFileSync(join(__dirname, '..', 'App.tsx'), 'utf8');
    expect(app).not.toMatch(/path="\/for\//);
    expect(app).toMatch(/<Route path="\*" element={<NotFound \/>} \/>/);
    expect(AUDIENCE_ROUTES_LIVE).toBe(false);
  });
});
