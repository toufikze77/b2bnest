// Shared by scripts/prerender.mjs (the build) and src/test/prerender.test.ts: builds src/prerender/entry.tsx for Node
// and renders every prerendered page from an index.html template. Throws on any failure.
import { rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Returns [{ path, files, html }] for every page in src/prerender/entry.tsx. */
export async function renderPages(template, { cacheDir = path.join(ROOT, 'node_modules', '.cache', 'b2bnest-prerender') } = {}) {
  const { build } = await import('vite');
  try {
    await build({
      root: ROOT,
      configFile: path.join(ROOT, 'vite.config.ts'),
      mode: 'production',
      logLevel: 'warn',
      build: {
        ssr: 'src/prerender/entry.tsx',
        outDir: cacheDir,
        emptyOutDir: true,
        copyPublicDir: false,
        minify: false,
        sourcemap: false,
        rollupOptions: { output: { entryFileNames: 'entry.mjs' } },
      },
    });
    // No cache-busting query: the lazy chunks import entry.mjs back, and a second copy would split React contexts.
    const { prerender } = await import(pathToFileURL(path.join(cacheDir, 'entry.mjs')).href);
    return await prerender(template);
  } finally {
    try { rmSync(cacheDir, { recursive: true, force: true }); } catch { /* best effort */ }
  }
}
