// Sends drafts for Category check once they are priced and their thumbnails captured: the last step after a pricing
// script ran with HOLD=1 (publish:catalogue, price:store, build:surfaces) or add:appliances without --send.
// Lists any draft with no thumbnail or no price and skips it unless FORCE=1.
//
// Usage: npm run submit:drafts -w server -- CODE CODE ...      (or a catalogue file whose items carry code / sku_code)
//   ACTOR (default "PD via Claude") is recorded on the review events. Maker-checker: versions wait for Category check;
//   CHECKER=<name on the Category team, not ACTOR> approves them too.

import fs from 'node:fs';
import path from 'node:path';
import { call } from './lib/api.js';

const CHECKER = process.env.CHECKER;
const FORCE = process.env.FORCE === '1';
const COMMENT = process.env.COMMENT ?? 'New catalogue SKU, priced from its sources';

const args = process.argv.slice(2);
if (!args.length) { console.error('Usage: npm run submit:drafts -w server -- CODE CODE ... | <catalogue.json>'); process.exit(1); }
const codes = args.flatMap((a) => {
  if (!a.endsWith('.json')) return [a];
  const f = JSON.parse(fs.readFileSync(path.resolve(a), 'utf8')) as { items: { code?: string; sku_code?: string }[] };
  return f.items.map((i) => i.code ?? i.sku_code).filter((c): c is string => !!c);
});

interface Bundle { sku: { id: string; code: string }; version: { id: string; state: string; version_no: number; pricing: Record<string, unknown> | null; assets?: { role: string }[] }; validation?: { level: string; code: string }[] }
const ids = new Map((await call<{ id: string; code: string }[]>('GET', '/api/skus')).map((r) => [r.code, r.id]));
let sent = 0;
for (const code of codes) {
  const id = ids.get(code);
  if (!id) { console.log(`${code.padEnd(26)} no such SKU`); continue; }
  const b = await call<Bundle>('GET', `/api/skus/${id}`);
  if (b.version.state !== 'draft') { console.log(`${code.padEnd(26)} ${b.version.state}`); continue; }
  const missing = [
    ...(b.version.assets?.some((a) => a.role === 'thumbnail') ? [] : ['thumbnail']),
    ...(b.version.pricing && Object.keys(b.version.pricing).length ? [] : ['price']),
  ];
  if (missing.length && !FORCE) { console.log(`${code.padEnd(26)} held: no ${missing.join(' or ')}`); continue; }
  try {
    await call('POST', `/api/versions/${b.version.id}/submit`, { comment: COMMENT });
    if (CHECKER) await call('POST', `/api/versions/${b.version.id}/publish`, { comment: 'Published for the design canvas' }, CHECKER);
    sent++;
    console.log(`${code.padEnd(26)} ${CHECKER ? 'live' : 'to check'} v${b.version.version_no}`);
  } catch (e) { console.log(`${code.padEnd(26)} NOT sent: ${(e as Error).message}`); }
}
console.log(`\n${sent} of ${codes.length} sent${CHECKER ? ' and published' : ' for Category check'}.`);
