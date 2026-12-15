// Creates SKUs from module-library entries and adds them to the starter catalogue, so the usual steps
// (thumbnails in the editor, then `publish:catalogue` to price them and send them for Category check) follow.
// Skips codes that already exist. Each entry: module_id, module_code, code, width/height/depth, room, group, role, mount_mm;
// optional own_top (a kitchen base unit made for another room) and category_code.
//
// Usage: npm run add:modules -w server -- <additions.json>   (API must be running; ACTOR defaults to "PD via Claude")

import fs from 'node:fs';
import path from 'node:path';
import { call } from './lib/api.js';

const root = path.resolve(import.meta.dirname, '../../..');
const file = process.argv[2];
if (!file) { console.error('Usage: npm run add:modules -w server -- <additions.json>'); process.exit(1); }
const manifestPath = path.join(root, 'catalogues/starter.json');

interface Entry { module_id: number; module_code: string; code: string; width_mm: number; height_mm: number; depth_mm: number; room: string; group: string; role: string; mount_mm: number; own_top?: boolean; category_code?: string }

const adds = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) as { items: Entry[] };
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { items: Record<string, unknown>[] };
const codes = new Map((await call<{ id: string; code: string }[]>('GET', '/api/skus')).map((r) => [r.code, r.id]));
for (const e of adds.items) {
  let id = codes.get(e.code);
  if (!id) {
    id = (await call<{ sku_id: string }>('POST', `/api/modules/${e.module_id}/skus`, { code: e.code, width_mm: e.width_mm, height_mm: e.height_mm, depth_mm: e.depth_mm, ...(e.own_top ? { own_top: true } : {}), ...(e.category_code ? { category_code: e.category_code } : {}) })).sku_id;
    console.log(`${e.code.padEnd(24)} created from ${e.module_code} at ${e.width_mm} x ${e.depth_mm} x ${e.height_mm}`);
  } else console.log(`${e.code.padEnd(24)} exists`);
  if (!manifest.items.some((i) => i.sku_code === e.code))
    manifest.items.push({ sku_id: id, sku_code: e.code, module_id: e.module_id, module_code: e.module_code, room: e.room, group: e.group, role: e.role, mount_mm: e.mount_mm, seen_in_quotes: 0, quoted_price: null });
}
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
console.log(`\n${manifestPath}: ${manifest.items.length} items`);
