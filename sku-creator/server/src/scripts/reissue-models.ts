// When the model generator changes, a live SKU's model changes with it (the model is built from the
// approved definition), but the size its version recorded does not. This finds every live library-module
// SKU whose recorded size no longer matches the model built now, and re-issues it: a new version, saved
// (the size is measured again, the rules and model checks run), sent for Category check.
//
// Usage: npm run reissue:models -w server              lists what changed
//        npm run reissue:models -w server -- --send    re-issues them for Category check
//   ACTOR (default "PD via Claude") is the maker; a Category checker approves in the app (or CHECKER=<name>).

import { buildGeometry, toDraft, type Sku, type VersionFull } from '@sku/core';
import { call } from './lib/api.js';

const CHECKER = process.env.CHECKER;
const send = process.argv.includes('--send');

interface Bundle { sku: Sku; version: VersionFull; versions: { id: string; state: string }[] }

const rows = await call<{ id: string; code: string }[]>('GET', '/api/skus');
const changed: { code: string; b: Bundle; was: string; now: string }[] = [];
for (const r of rows) {
  const b = await call<Bundle>('GET', `/api/skus/${r.id}`);
  const v = b.version;
  if (v.state !== 'published' || v.generator_key !== 'nucleus.module@1') continue;
  const ir = buildGeometry(v);
  if (!ir) continue;
  const now = [ir.bounds.w, ir.bounds.d, ir.bounds.h].map((x) => Math.round(x * 10) / 10);
  const was = [v.width_mm, v.depth_mm, v.height_mm].map((x) => Number(x));
  if (now.every((x, i) => Math.abs(x - was[i]) < 0.6)) continue;
  changed.push({ code: r.code, b, was: was.join(' x '), now: now.join(' x ') });
}
for (const c of changed) console.log(`${c.code.padEnd(20)} recorded ${c.was.padEnd(20)} model ${c.now}`);
if (!send) { console.log(`\n${changed.length} live SKU${changed.length === 1 ? '' : 's'} to re-issue; run with --send to send them for Category check.`); process.exit(0); }

for (const c of changed) {
  let b = c.b;
  if (b.versions.some((x) => x.state === 'draft' || x.state === 'in_review')) { console.log(`${c.code.padEnd(20)} already has a version in progress, skipped`); continue; }
  b = await call<Bundle>('POST', `/api/skus/${b.sku.id}/new-version`, {});
  const d = toDraft(b.sku, b.version);
  // saving measures the model again and runs the rules
  await call('PUT', `/api/versions/${b.version.id}`, { sku: d.sku, version: { ...d.body, label: 'Model corrected (Oct 2026)' } });
  await call('POST', `/api/versions/${b.version.id}/submit`, { comment: `The model generator was corrected; the model now measures ${c.now} mm (was recorded ${c.was}).` });
  if (CHECKER) await call('POST', `/api/versions/${b.version.id}/publish`, { comment: 'Model correction approved' }, CHECKER);
  console.log(`${c.code.padEnd(20)} v${b.version.version_no} ${CHECKER ? 'approved' : 'sent for Category check'}`);
}
