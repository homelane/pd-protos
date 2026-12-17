// Phase 6's check against Nucleus, with what this Mac holds of it: the Nucleus dump (HLCatalog, read only). Every live
// module joined to its Nucleus cabinet by Nucleus's own id (the module spec keeps CSubTID): its size ranges and steps,
// its flags (wall, tall, base, Gola, suspended, aluminium frame, legs, corner) and its construction, field by field.
// Then the factory outputs of every live module at its own setting: its cut list, a DXF of its panels with their holes,
// and its SAP lines with the codes HomeLane's own lists give. Real orders (the exit's 20) need Nucleus's own output for
// them, which is not on this Mac: that part waits for it.
//   npm run phase6:nucleus      (v2's own server stopped: it runs on a copy of the store)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ModuleSpec, VersionFull } from '@v2/geometry';
import { factoryOf } from '../../packages/server/src/factory.ts';
import { copyStore, ROOT } from '../../phase2/scripts/lib.ts';

const DUMP = process.env.V2_NUCLEUS_DUMP ?? path.join(os.homedir(), 'Downloads/HLCatalog/Catalogue Awareness AI - Base Data/Nucleus Dump AI');
const cells = (l: string) => [...l.matchAll(/"((?:[^"]|"")*)"|([^,]+)|(?<=,)(?=,|$)/g)].map((m) => (m[1] ?? m[2] ?? '').replace(/""/g, '"'));
const lines = fs.readFileSync(path.join(DUMP, 'All_Cabinets.csv'), 'utf8').split(/\r?\n/).filter(Boolean);
const head = cells(lines[0]);
const cabs = new Map(lines.slice(1).map((l) => { const c = cells(l); const r = Object.fromEntries(head.map((h, i) => [h, c[i]])); return [r.CSubTID, r]; }));

const WORK = path.join(ROOT, 'phase6/work');
const store = await copyStore(path.join(WORK, 'store'));
const t0 = performance.now();
try {
  const items = await store.items();
  const live = (await store.live()).map((l) => items.get(`${l.sku_id}|${l.version_id}`)!).filter((it) => it.version.generator_key === 'nucleus.module@1');
  const fields = ['width range', 'width step', 'height range', 'height step', 'depth range', 'depth step', 'wall', 'tall', 'base', 'gola', 'suspended', 'aluminium frame', 'legs', 'corner', 'construction'] as const;
  const tally = Object.fromEntries(fields.map((f) => [f, { same: 0, differs: 0, examples: [] as string[] }]));
  let joined = 0, unjoined: string[] = [];
  const b = (x: string | undefined) => x === 'true';
  for (const it of live) {
    const m = (it.version.geometry as { module: ModuleSpec }).module, n = cabs.get(String(m.id));
    if (!n) { unjoined.push(it.code); continue; }
    joined++;
    const p = (k: string) => (it.version as VersionFull).parameters.find((x) => x.key === k);
    const say = (f: (typeof fields)[number], same: boolean, ours: unknown, theirs: unknown) => { const t = tally[f]; if (same) t.same++; else { t.differs++; if (t.examples.length < 5) t.examples.push(`${it.code}: V2 ${ours}, Nucleus ${theirs}`); } };
    for (const [axis, mn, mx, st, allow] of [['width', 'MinWidth', 'MaxWidth', 'NSWidthStep', 'AllowNonStdWidth'], ['height', 'MinHeight', 'MaxHeight', 'NSHeightStep', 'AllowNonStdHeight'], ['depth', 'MinDepth', 'MaxDepth', 'NSDepthStep', 'AllowNonStdDepth']] as const) {
      const q = p(`${axis}_mm`);
      say(`${axis} range` as never, Number(q?.min_value) === Number(n[mn]) && Number(q?.max_value) === Number(n[mx]), `${q?.min_value} to ${q?.max_value}`, `${n[mn]} to ${n[mx]}`);
      const nStep = b(n[allow]) ? Number(n[st]) || 1 : Number(n[mx]) - Number(n[mn]) || 0;
      say(`${axis} step` as never, (q?.step ?? 0) === nStep || (!q?.step && !nStep), q?.step ?? 'none', b(n[allow]) ? nStep : 'standard sizes only');
    }
    for (const [f, col, flag] of [['wall', 'IsWallMounted', 'wall'], ['tall', 'IsTallCabinet', 'tall'], ['base', 'IsBaseCabinet', 'base'], ['gola', 'IsGola', 'gola'], ['suspended', 'IsSuspended', 'suspended'], ['aluminium frame', 'HasAluFrame', 'alu_frame'], ['legs', 'HasLegs', 'legs'], ['corner', 'IsCorner', 'corner']] as const)
      say(f, !!(m.flags as Record<string, boolean>)[flag] === b(n[col]), (m.flags as Record<string, boolean>)[flag], n[col]);
    say('construction', (m.construction ?? '').trim().toLowerCase() === (n.ConstructionType ?? '').trim().toLowerCase(), m.construction, n.ConstructionType);
  }
  const parity = { modules: live.length, joined, not_in_dump: unjoined, fields: tally, ms: Math.round(performance.now() - t0) };

  // the factory outputs of every live module at its own setting
  const t1 = performance.now();
  const factory = { modules: 0, built: 0, panels: 0, holes: 0, dxf_kb: 0, sap_lines: 0, sap_coded: 0, drilling_issues: 0, failed: [] as string[] };
  for (const it of live) {
    factory.modules++;
    try {
      const f = await factoryOf(store, it.sku_id);
      if (!f.made || !f.dxf || !f.cut_list) { factory.failed.push(`${it.code}: no cut list`); continue; }
      factory.built++; factory.panels += f.cut_list.totals.panels; factory.holes += f.drilling?.holes ?? 0; factory.dxf_kb += f.dxf.length / 1024;
      factory.sap_lines += f.sap.of; factory.sap_coded += f.sap.coded; factory.drilling_issues += (f.drilling?.issues ?? []).filter((x) => x.level === 'error').length;
    } catch (e) { factory.failed.push(`${it.code}: ${(e as Error).message}`); }
  }
  const out = { at: new Date().toISOString(), dump: DUMP, parity, factory: { ...factory, dxf_kb: Math.round(factory.dxf_kb), ms: Math.round(performance.now() - t1) }, orders: 'not on this Mac: the exit\'s 20 real orders need Nucleus\'s own cut lists and BOQs for them' };
  fs.mkdirSync(path.join(ROOT, 'phase6/results'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'phase6/results/nucleus-check.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ modules: parity.modules, joined, not_in_dump: unjoined.length, fields: Object.fromEntries(Object.entries(tally).map(([k, v]) => [k, `${v.same}/${v.same + v.differs}`])), factory: out.factory }, null, 1));
} finally {
  await store.close();
  fs.rmSync(path.join(WORK, 'store'), { recursive: true, force: true });
}
