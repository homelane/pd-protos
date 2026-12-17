// Adds High-gloss laminate and Glass to the shutter finishes of every live kitchen unit, loft and wardrobe (and
// Mirror to wardrobes), so the kitchen and wardrobe styles' glossy, glass and mirror colours can be chosen on them
// (asked for by PD, 11 Oct 2026). Each is re-issued: a new version with the options added, saved (the rules run),
// sent for Category check. The price is not changed: it stays the version's approved price.
//
// Usage: npm run add:shutter-finishes -w server              lists what would change
//        npm run add:shutter-finishes -w server -- --send    re-issues them for Category check
//        ... -- --send --only W1S-600                        just that one
//        ... -- --living                                     the living-room modules too (TV units, crockery, wall units:
//                                                            the Storage & Other Modules category itself), for the TV unit styles
//   ACTOR (default "PD via Claude") is the maker; a Category checker approves in the app.

import { toDraft, type Sku, type VersionFull } from '@sku/core';
import { call } from './lib/api.js';

const send = process.argv.includes('--send');
const living = process.argv.includes('--living');
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1]?.toUpperCase() : null;

interface Bundle { sku: Sku; version: VersionFull; versions: { id: string; state: string }[] }

/** The shutter finishes a unit in this category gains. */
function wanted(category: string): string[] {
  if (category.startsWith('bedroom-wardrobe') && category !== 'bedroom-wardrobe.wardrobe-internals') return ['high-gloss', 'glass', 'mirror'];
  if (category === 'kitchen' || category.startsWith('kitchen.') || category === 'loft' || category.startsWith('loft.')) return ['high-gloss', 'glass'];
  if (living && category === 'storage-other-modules') return ['high-gloss', 'glass'];
  return [];
}

const rows = await call<{ id: string; code: string; status: string; category_code: string; live_version_no: number | null }[]>('GET', '/api/skus');
const todo: { code: string; b: Bundle; add: string[] }[] = [];
for (const r of rows) {
  const want = wanted(r.category_code);
  if (!want.length || r.status !== 'current' || r.live_version_no == null || (only && r.code !== only)) continue;
  const b = await call<Bundle>('GET', `/api/skus/${r.id}`);
  if (b.version.state !== 'published') continue;
  const slot = b.version.slots.find((s) => s.slot_key === 'shutter');
  if (!slot) continue;
  const add = want.filter((f) => !slot.options.some((o) => o.finish_code === f));
  if (add.length) todo.push({ code: r.code, b, add });
}
for (const t of todo) console.log(`${t.code.padEnd(22)} ${t.b.sku.category_code.padEnd(34)} + ${t.add.join(', ')}`);
if (!send) { console.log(`\n${todo.length} live SKU${todo.length === 1 ? '' : 's'} to re-issue; run with --send to send them for Category check.`); process.exit(0); }

let sent = 0;
const failed: string[] = [];
for (const t of todo) {
  if (t.b.versions.some((x) => x.state === 'draft' || x.state === 'in_review')) { console.log(`${t.code.padEnd(22)} already has a version in progress, skipped`); continue; }
  try {
    const b = await call<Bundle>('POST', `/api/skus/${t.b.sku.id}/new-version`, {});
    const d = toDraft(b.sku, b.version);
    d.body.slots = d.body.slots.map((s) => s.slot_key !== 'shutter' ? s : { ...s, options: [...s.options, ...t.add.map((f) => ({ finish_code: f, shade_code: null }))] });
    await call('PUT', `/api/versions/${b.version.id}`, { sku: d.sku, version: { ...d.body, label: 'High-gloss and glass shutters (Oct 2026)' } });
    await call('POST', `/api/versions/${b.version.id}/submit`, {
      comment: `Adds ${t.add.map((f) => ({ 'high-gloss': 'High-gloss laminate', glass: 'Glass', mirror: 'Mirror' })[f] ?? f).join(', ')} to the shutter finishes, for the kitchen and wardrobe styles. Nothing else changes; the price stays as approved.`,
    });
    sent++;
    console.log(`${t.code.padEnd(22)} v${b.version.version_no} sent for Category check`);
  } catch (e) { failed.push(`${t.code}: ${(e as Error).message}`); console.log(`${t.code.padEnd(22)} FAILED ${(e as Error).message}`); }
}
console.log(`\n${sent} sent for Category check${failed.length ? `; ${failed.length} failed` : ''}.`);
