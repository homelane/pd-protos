// Builds the mock quote backend from the sample PDFs: parses each one with the same parser the upload
// path uses and writes data/seed/quotes/<quoteUuid>.json. Run: npm run seed [-- <folder with PDFs>]
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseQuotePdf } from '../src/parse/quotePdf.js';

const here = dirname(fileURLToPath(import.meta.url));
const src = process.argv[2] || join(process.env.HOME, 'Downloads', 'Homelane Quote Samples');
const out = join(here, '..', 'data', 'seed', 'quotes');
mkdirSync(out, { recursive: true });

let failed = 0;
for (const f of readdirSync(src).filter((x) => x.toLowerCase().endsWith('.pdf'))) {
  const t = Date.now();
  const quote = await parseQuotePdf(readFileSync(join(src, f)), { fileName: f });
  quote.source = { ...quote.source, kind: 'mock_backend', fileName: f };
  const ok = quote.checks.allRoomsReconcile;
  if (!ok) failed++;
  writeFileSync(join(out, `${quote.quoteUuid}.json`), JSON.stringify(quote, null, 1));
  const items = quote.rooms.reduce((n, r) => n + r.sections.reduce((m, s) => m + s.groups.reduce((k, g) => k + g.items.length, 0), 0), 0);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${quote.customerId}  ${quote.quoteUuid}  ${quote.rooms.length} rooms, ${items} items, ₹${quote.summary.finalQuoteValue}  (${Date.now() - t} ms)  ${f}`);
}
if (failed) { console.error(`${failed} quote(s) did not reconcile to their room totals`); process.exit(1); }
