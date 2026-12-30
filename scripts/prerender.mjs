#!/usr/bin/env node
// Build-time prerender of / and /pricing (docs/prerender/README.md). Runs after `vite build` (package.json "build").
//
// Builds src/prerender/entry.tsx for Node (vite build --ssr), renders each page with react-dom/server and writes it
// into dist/: index.html, pricing.html and pricing/index.html.
//
// No browser, no network, no secrets. It NEVER fails the build: on any error it prints a warning and leaves the
// normal single-page app (dist/index.html as Vite built it). src/test/prerender.test.ts is what catches regressions.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, renderPages } from './prerender-lib.mjs';

const dist = path.join(ROOT, 'dist');
const started = Date.now();

function warn(error) {
  const line = '-'.repeat(78);
  console.warn(`\n${line}\nprerender: WARNING, skipped. The site still works as a normal single-page app, but crawlers`);
  console.warn('will only see the static fallback in index.html until this is fixed.');
  console.warn(`Reason: ${error && error.stack ? error.stack.split('\n').slice(0, 6).join('\n') : String(error)}\n${line}\n`);
}

try {
  const templatePath = path.join(dist, 'index.html');
  if (!existsSync(templatePath)) throw new Error('dist/index.html not found: run vite build first');
  // Everything is rendered before anything is written, so a failure never leaves a mix of old and new files.
  const pages = await renderPages(readFileSync(templatePath, 'utf8'));
  for (const page of pages) {
    for (const file of page.files) {
      const target = path.join(dist, file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, page.html);
    }
  }
  const written = pages.flatMap((p) => p.files.map((f) => `dist/${f}`)).join(', ');
  console.log(`prerender: wrote ${written} in ${((Date.now() - started) / 1000).toFixed(1)} s`);
} catch (error) {
  warn(error);
}
// Open handles (timers in imported modules) must not keep the build waiting.
process.exit(0);
