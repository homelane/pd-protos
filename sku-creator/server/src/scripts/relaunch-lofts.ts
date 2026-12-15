// Frame-and-shutter lofts sit on the unit below with their shutters in line with that unit's shutters
// (Loft CID V3). This re-issues the starter catalogue's lofts with the depth of the unit they sit on
// (bay_mm: 560 on a wardrobe, 330 on kitchen wall units), carrying price and sources over, and adds the
// kitchen lofts that sit on tall units (bay 560), priced from the same quote lines as their wall-unit twins.
// --push adds the push-to-open twin of each kitchen loft (the library's LF&SPO modules, same size and bay), so a
// handleless kitchen's lofts open by a push like its Gola units (PD, 14 Oct 2026: no handles on the lofts over a Gola
// kitchen). They have no quote line of their own, so publish:catalogue prices them from their estimate (ONLY=).
//
// Usage: npm run lofts -w server              prepares the drafts (capture their thumbnails in the editor)
//        npm run lofts -w server -- --publish  submits and publishes them
//        npm run lofts -w server -- --push     prepares the push-to-open drafts only; then thumbnails and
//                                              ONLY=LF-SPO-2S-750,... npm run publish:catalogue -w server
//   ACTOR (default "PD via Claude") is recorded on the confirmations and review events.
//   Maker-checker: versions are sent for Category check; CHECKER=<name on the Category team, not ACTOR> approves them too.

import fs from 'node:fs';
import path from 'node:path';
import { toDraft, upsertEv, type Parameter, type Sku, type VersionFull } from '@sku/core';
import { ACTOR, call } from './lib/api.js';

// maker-checker: a Category checker (CHECKER, never the maker) approves; without one, versions wait for Category check
const CHECKER = process.env.CHECKER;
const root = path.resolve(import.meta.dirname, '../../..');
const manifestPath = path.join(root, 'catalogues/starter.json');
const QUOTES = 'catalogues/quote-prices-2026-04.csv';
const publish = process.argv.includes('--publish');
const push = process.argv.includes('--push');

interface Bundle { sku: Sku; version: VersionFull; versions: { id: string; state: string }[]; references: { id: string; title: string; source_path: string | null; notes?: string | null }[] }

const BAY: Parameter = { key: 'bay_mm', label: 'Depth of the unit below', type: 'number', scope: 'sku', unit: 'mm', min_value: 100, max_value: 650, step: 1, default_value: 560 } as Parameter;
// existing lofts and the unit each sits on
const RELAUNCH: [code: string, bay: number, on: string][] = [
  ['LF-S-2S-1000', 560, 'a wardrobe'], ['LF-S-2S-750', 330, 'kitchen wall units'], ['LF-S-1S-525', 330, 'kitchen wall units'],
];
// kitchen lofts on tall units: same module and size as the wall-unit twin, deeper bay
const TALL = [
  { code: 'LF-S-2S-750-T', twin: 'LF-S-2S-750', role: 'loftTall2' },
  { code: 'LF-S-1S-525-T', twin: 'LF-S-1S-525', role: 'loftTall1' },
];
// push-to-open twins of the kitchen lofts: the library's push-open module at the twin's size and bay, no handle
const PUSH = [
  { code: 'LF-SPO-2S-750', twin: 'LF-S-2S-750', module_id: 10380, module_code: 'LF&SPO-2S', role: 'loftPush2' },
  { code: 'LF-SPO-1S-525', twin: 'LF-S-1S-525', module_id: 10387, module_code: 'LF&SPO-1S', role: 'loftPush1' },
  { code: 'LF-SPO-2S-750-T', twin: 'LF-S-2S-750-T', module_id: 10380, module_code: 'LF&SPO-2S', role: 'loftPushTall2' },
  { code: 'LF-SPO-1S-525-T', twin: 'LF-S-1S-525-T', module_id: 10387, module_code: 'LF&SPO-1S', role: 'loftPushTall1' },
];
const TALL_MOUNT = 2020;   // top of the tall units (oven tower, pantry)
const WALL_MOUNT = 2000;   // top of the kitchen wall units (1400 + 600)

const codes = new Map((await call<{ id: string; code: string }[]>('GET', '/api/skus')).map((r) => [r.code, r.id]));
const get = (code: string) => call<Bundle>('GET', `/api/skus/${codes.get(code)}`);
const withBay = (d: ReturnType<typeof toDraft>, bay: number) => {
  const ps = d.body.parameters.filter((p) => p.key !== 'bay_mm');
  d.body.parameters = [...ps, { ...BAY, default_value: bay, sort_order: ps.length }];
};

if (push) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { items: Record<string, unknown>[] };
  for (const t of PUSH) {
    const twin = await get(t.twin);
    const tp = Object.fromEntries(twin.version.parameters.map((x) => [x.key, x.default_value]));
    if (!codes.has(t.code)) {
      const made = await call<{ sku_id: string }>('POST', `/api/modules/${t.module_id}/skus`, {
        code: t.code,
        width_mm: tp.width_mm, height_mm: tp.height_mm, depth_mm: tp.depth_mm,
      });
      codes.set(t.code, made.sku_id);
    }
    const b = await get(t.code);
    if (b.version.state === 'draft') {
      const d = toDraft(b.sku, b.version);
      if (/-T$/.test(t.code) && !/tall units/.test(d.sku.name)) d.sku.name = d.sku.name.replace(/ \(/, ', on tall units (');
      withBay(d, Number(tp.bay_mm));
      d.body.parameters = d.body.parameters.map((p) => (p.key === 'handle' ? { ...p, default_value: 'none' } : p));
      await call('PUT', `/api/versions/${b.version.id}`, { sku: d.sku, version: d.body });
    }
    const item = manifest.items.find((i) => i.sku_code === t.twin)!;
    if (!manifest.items.some((i) => i.sku_code === t.code))
      manifest.items.splice(manifest.items.indexOf(item) + 1, 0, { ...item, sku_id: b.sku.id, sku_code: t.code, module_id: t.module_id, module_code: t.module_code, role: t.role, seen_in_quotes: 0, quoted_price: null });
    console.log(`${t.code.padEnd(16)} ${b.version.state}: push to open, as ${t.twin} (${tp.width_mm} x ${tp.height_mm}, bay ${tp.bay_mm} mm)`);
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
  console.log(`\nCapture each draft's thumbnail in the editor, then: ONLY=${PUSH.map((t) => t.code).join(',')} npm run publish:catalogue -w server`);
} else if (!publish) {
  for (const [code, bay, on] of RELAUNCH) {
    let b = await get(code);
    if (b.version.state === 'published') b = await call<Bundle>('POST', `/api/skus/${b.sku.id}/new-version`, {});
    if (b.version.state !== 'draft') { console.log(`${code.padEnd(16)} ${b.version.state}, skipped`); continue; }
    const d = toDraft(b.sku, b.version);
    withBay(d, bay);
    await call('PUT', `/api/versions/${b.version.id}`, { sku: d.sku, version: d.body });
    console.log(`${code.padEnd(16)} draft v${b.version.version_no}: shutters in line with ${on} (bay ${bay} mm)`);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { items: Record<string, unknown>[] };
  for (const t of TALL) {
    const twin = await get(t.twin);
    const item = manifest.items.find((i) => i.sku_code === t.twin)!;
    let b: Bundle;
    if (codes.has(t.code)) b = await get(t.code);
    else {
      const p = Object.fromEntries(twin.version.parameters.map((x) => [x.key, x.default_value]));
      const made = await call<{ sku_id: string }>('POST', `/api/modules/${item.module_id}/skus`, {
        code: t.code, name: twin.sku.name.replace(/ \(/, ', on tall units ('),
        width_mm: p.width_mm, height_mm: p.height_mm, depth_mm: p.depth_mm,
      });
      codes.set(t.code, made.sku_id);
      b = await get(t.code);
    }
    if (b.version.state === 'draft') {
      let refs = b.references;
      const tq = twin.references.find((r) => r.source_path === QUOTES)!;
      if (!refs.some((r) => r.source_path === QUOTES))
        refs = (await call<Bundle>('POST', `/api/skus/${b.sku.id}/references`, { ref_type: 'other', title: tq.title, source_path: QUOTES, notes: tq.notes ?? null })).references;
      const d = toDraft(b.sku, b.version);
      withBay(d, 560);
      const tp = Object.fromEntries(twin.version.parameters.map((x) => [x.key, x.default_value]));
      d.body.parameters = d.body.parameters.map((p) => (p.key === 'handle' || p.key === 'hinge_side') && tp[p.key] != null ? { ...p, default_value: tp[p.key] } : p);
      d.body.pricing_model = 'fixed';
      d.body.pricing = { ...twin.version.pricing };
      const ev = twin.version.evidence.find((e) => e.field_path === 'pricing')!;
      upsertEv(d.body, { ...ev, reference_id: refs.find((r) => r.source_path === QUOTES)!.id, confirmed_by: ACTOR, confirmed_at: new Date().toISOString() });
      await call('PUT', `/api/versions/${b.version.id}`, { sku: d.sku, version: d.body });
    }
    if (!manifest.items.some((i) => i.sku_code === t.code))
      manifest.items.splice(manifest.items.indexOf(item) + 1, 0, { ...item, sku_id: b.sku.id, sku_code: t.code, role: t.role, mount_mm: TALL_MOUNT });
    console.log(`${t.code.padEnd(16)} draft: on tall units (bay 560 mm), Rs ${(twin.version.pricing as { mrp: number }).mrp} as ${t.twin}`);
  }
  // wall-unit lofts sit on the wall units, not above them
  for (const i of manifest.items) if (i.role === 'loft2' || i.role === 'loft1') i.mount_mm = WALL_MOUNT;
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
  console.log('\nCapture each draft\'s thumbnail in the editor, then run with --publish.');
} else {
  for (const code of [...RELAUNCH.map((r) => r[0]), ...TALL.map((t) => t.code)]) {
    const b = await get(code);
    if (b.version.state !== 'draft') { console.log(`${code.padEnd(16)} ${b.version.state}`); continue; }
    try {
      await call('POST', `/api/versions/${b.version.id}/submit`, { comment: 'Loft lines up with the unit below (Loft CID V3)' });
      if (CHECKER) await call('POST', `/api/versions/${b.version.id}/publish`, { comment: 'Published for the design canvas' }, CHECKER);
      console.log(`${code.padEnd(16)} ${CHECKER ? 'live' : 'waiting for Category check,'} v${b.version.version_no}`);
    } catch (e) { console.log(`${code.padEnd(16)} NOT published: ${(e as Error).message}`); }
  }
}
