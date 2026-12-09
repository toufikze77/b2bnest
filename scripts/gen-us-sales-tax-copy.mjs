// Regenerates supabase/functions/_shared/us-sales-tax-rates.ts from src/lib/usSalesTax.ts (docs/region-followup).
// Run: node --experimental-strip-types scripts/gen-us-sales-tax-copy.mjs
// src/test/usSalesTaxCopy.test.ts fails until the copy matches the app table.
import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const m = await import(pathToFileURL(join(root, 'src/lib/usSalesTax.ts')).href);
const rows = m.US_STATE_RATES.map((s) =>
  `  { code: ${JSON.stringify(s.code)}, name: ${JSON.stringify(s.name)}, rate: ${s.rate}, confirmed: ${s.confirmed}${s.note ? `, note: ${JSON.stringify(s.note)}` : ''} },`).join('\n');
const out = `// GENERATED COPY of the state rates in src/lib/usSalesTax.ts (docs/region-followup/README.md), for the Edge Functions,
// which are deployed on their own and cannot import from src/. Do not edit by hand: change src/lib/usSalesTax.ts, then
// regenerate (see the README). src/test/usSalesTaxCopy.test.ts fails if the two differ.

export const US_SALES_TAX_TABLE_VERSION = ${m.US_SALES_TAX_TABLE_VERSION};
export const lastReviewed = ${JSON.stringify(m.lastReviewed)};
export const US_SALES_TAX_DISCLAIMER = ${JSON.stringify(m.US_SALES_TAX_DISCLAIMER)};

export interface UsStateRateCopy { code: string; name: string; rate: number; confirmed: boolean; note?: string }

export const US_STATE_RATES: readonly UsStateRateCopy[] = [
${rows}
];

export const usStateRate = (code: string | null | undefined): UsStateRateCopy | undefined =>
  code ? US_STATE_RATES.find((s) => s.code === code) : undefined;
`;
writeFileSync(join(root, 'supabase/functions/_shared/us-sales-tax-rates.ts'), out);
console.log(`us-sales-tax-rates.ts: ${m.US_STATE_RATES.length} states written.`);
