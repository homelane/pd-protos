// Every SKU in the catalogue built the way the configurator builds it, and checked (PD, 21 Oct 2026: "an extensive test
// on the entire SKU creator configurator to see if all of the built catalogue is running as intended and that the
// existing pieces are all built correctly"). Through the API and @sku/core only, so it never opens the database.
//
// For each SKU's live version, and its open version when it has one:
//   the system check   the server's own (validate_sku_version and the rulebook) from its bundle
//   the build          its generator at its defaults: parts, finite numbers, sizes, its envelope against its parts and
//                      against the size it states, every part meshed as the 3D view meshes it
//   every size         each parameter at its least, most, steps and options, one at a time, and all sizes at their least
//                      and most together: still builds, a size asked for is the size built, a price at each
//   the price          a fixed MRP, or a rate on its metrics; a rate price that falls as it grows
//   cut list, drilling and costing   for a unit with a cut list, at its defaults and both corners: panels that fit an
//                      8 x 4 sheet, boards and finishes named, drilling errors, costing gaps and its margin on policy
//   materials          slots, shades, boards and hardware the vocabulary knows
//   an uploaded model  a glTF the viewer can read, its size against the stated size
//   presets            each part still live, at its live version, and building
//   npm run check:catalogue -w server [-- --json <file>] [-- --only <code prefix>]
// Exits 1 when a live SKU has an error, so it can stand in a check before a release.

import { arrangePreset, buildGeometry, computePrice, costSku, cutList, cutListContext, drilling, getGenerator, hasCutList, partExtent, partMesh,
  PRESET_KEY, resolveParams, withBoardDefaults, type GeneratorOutput, type Parameter, type ParamValue, type Part, type PresetSpec, type VersionFull } from '@sku/core';
import fs from 'node:fs';
import { rateCard } from '../services/rates.js';
import { API, authHeaders, call } from './lib/api.js';

type Level = 'error' | 'warning';
interface Finding { code: string; kind: string; category: string; status: string; version: string; level: Level; check: string; message: string }
interface Row { id: string; code: string; name: string; kind: string; status: string; category_code: string; current_version_id: string | null; latest_version_id: string; latest_state: string; error_count: number }
interface Meta { materials: { code: string; name: string }[]; shades: { code: string; name: string; finish_code: string }[]; finishes: { code: string; name: string }[]; hardware: { code: string; name: string }[] }
interface Bundle { sku: { code: string; status: string; current_version_id: string | null }; version: VersionFull; validation: { level: string; code: string; message: string }[] }

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const OUT = arg('--json'), ONLY = arg('--only');
const SHEET = { l: 2440, w: 1220 };                  // the world standard 8 x 4 board (PD, 19 Oct 2026)
const RATES = rateCard();
const findings: Finding[] = [];
let CLOSED = new Set<string>();      // SKUs closed to new designs (Catalogue control)
const counts = { skus: 0, versions: 0, builds: 0, meshes: 0, cutlists: 0, models: 0, presets: 0 };

const finite = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
const own = (ir: GeneratorOutput) => ir.parts.filter((p) => !p.context);
const SIZE: Record<string, 'w' | 'h' | 'd'> = { width_mm: 'w', height_mm: 'h', depth_mm: 'd' };

/** the values a parameter is tried at: least, most, its default, a step in from each end, the middle on a step; every option */
function tries(p: Parameter): ParamValue[] {
  if (p.type === 'boolean') return [true, false];
  if (p.type === 'enum') return (p.options ?? []).map((o) => o.value);
  if (p.type !== 'number' || p.min_value == null || p.max_value == null) return [];
  const lo = p.min_value, hi = p.max_value, st = p.step && p.step > 0 ? p.step : 1;
  const snap = (x: number) => Math.min(hi, Math.max(lo, lo + Math.round((x - lo) / st) * st));
  return [...new Set([lo, hi, Number(p.default_value), snap(lo + st), snap(hi - st), snap((lo + hi) / 2)].filter(finite))];
}

/** what is wrong with one build: nothing drawn, numbers that are not numbers, sizes that are not sizes */
function shapeFaults(ir: GeneratorOutput | null): string[] {
  if (!ir) return ['the generator built nothing'];
  const parts = own(ir), out: string[] = [];
  if (!parts.length) out.push('no parts');
  for (const p of parts) {
    const nums = [...p.size, ...p.at, ...(p.rot ?? [])];
    if (!nums.every(finite)) { out.push(`part ${p.id} has a size or place that is not a number`); break; }
    if (p.size.some((x) => x <= 0)) { out.push(`part ${p.id} (${p.shape}) has a size of ${p.size.map((x) => Math.round(x)).join(' x ')} mm`); break; }
    if (p.size.some((x) => x > 20000)) { out.push(`part ${p.id} is ${Math.round(Math.max(...p.size))} mm long`); break; }
  }
  if (!['w', 'h', 'd'].every((k) => finite(ir.bounds[k as 'w']) && ir.bounds[k as 'w'] > 0)) out.push(`its envelope is ${ir.bounds.w} x ${ir.bounds.h} x ${ir.bounds.d}`);
  for (const [k, x] of Object.entries(ir.metrics ?? {})) if (!finite(x)) { out.push(`metric ${k} is ${x}`); break; }
  return out;
}

function priceAt(v: VersionFull, ir: GeneratorOutput | null): number | null {
  if (v.pricing_model === 'fixed') return v.pricing?.mrp ?? null;
  const p = computePrice(v.pricing_model, v.pricing ?? {}, ir?.metrics ?? {});
  return p.complete && finite(p.total) ? p.total : null;
}

async function checkVersion(row: Row, b: Bundle, which: 'live' | 'open', meta: Meta, live: Map<string, Row>) {
  const v = b.version, out: Omit<Finding, 'code' | 'kind' | 'category' | 'status' | 'version'>[] = [];
  const add = (level: Level, check: string, message: string) => out.push({ level, check, message });
  counts.versions++;

  // the server's own system check
  // (a discontinued SKU's own status is no fault of its build: saved designs still quote it)
  // (one closed to new designs keeps its live version for the projects using it; its findings are why it was closed)
  for (const i of b.validation.filter((x) => x.level === 'error' && !x.code.startsWith('E_BUILD') && !/^[EW]_PRICE/.test(x.code) && !(x.code === 'E_SKU_STATUS' && row.status === 'discontinued')))
    add(CLOSED.has(row.code) ? 'warning' : 'error', CLOSED.has(row.code) ? 'closed' : 'system check', `${i.code}: ${i.message}`);
  // its price against the price rule (services/priceRule.ts): under the floor an error, over the ceiling a warning, a
  // bought piece with no buying price counted apart
  for (const i of b.validation.filter((x) => /^[EW]_PRICE/.test(x.code)))
    add(i.level === 'error' && !CLOSED.has(row.code) ? 'error' : 'warning', i.code === 'W_PRICE_NO_COST' ? 'no cost' : 'margin', i.message);
  if (which === 'live' && v.state !== 'published') add('error', 'state', `the live version is ${v.state}`);

  // vocabulary: every slot's board and shade, and every hardware line, known
  const mats = new Set(meta.materials.map((m) => m.code)), shades = new Set(meta.shades.map((s) => s.code)), hw = new Set(meta.hardware.map((h) => h.code));
  for (const s of v.slots) {
    if (s.substrate_code && !mats.has(s.substrate_code)) add('error', 'materials', `slot ${s.slot_key} is on board ${s.substrate_code}, which is not a material`);
    if (s.default_shade_code && !shades.has(s.default_shade_code)) add('error', 'materials', `slot ${s.slot_key} has shade ${s.default_shade_code}, which is not a shade`);
  }
  for (const h of v.hardware ?? []) if (h.hardware_code && !hw.has(h.hardware_code)) add('warning', 'materials', `hardware ${h.hardware_code} is not in the hardware list`);

  const gen = v.generator_key ? getGenerator(v.generator_key) : undefined;
  const model = v.assets.find((a) => a.role === 'model');
  if (v.generator_key && !gen) add('error', 'build', `generator ${v.generator_key} does not exist`);
  if (!gen && !model) add(row.kind === 'site' ? 'warning' : 'error', 'build', 'no generator and no model: nothing to draw');

  // an uploaded model: a glTF the viewer reads, at the size it states
  if (model) {
    counts.models++;
    try {
      const r = await fetch(`${API}/api/versions/${v.id}/model.glb`, { headers: authHeaders() });
      const buf = Buffer.from(await r.arrayBuffer());
      if (!r.ok || buf.readUInt32LE(0) !== 0x46546c67) add('error', 'model', `the uploaded model is not a glTF binary (${r.status})`);
      else {
        const box = glbBox(buf);
        const stated = [v.width_mm, v.height_mm, v.depth_mm];
        if (box && stated.every((x) => x && x > 0)) {
          const off = box.map((x, i) => Math.abs(x - (stated[i] as number)) / (stated[i] as number));
          if (Math.max(...off) > 0.1) add('warning', 'model', `the model is ${box.map(Math.round).join(' x ')} mm; it states ${stated.join(' x ')} (w x h x d)`);
        }
      }
    } catch (e) { add('error', 'model', `the model did not load: ${(e as Error).message}`); }
  }

  if (gen) {
    // at its defaults
    let ir: GeneratorOutput | null = null;
    try { ir = buildGeometry(v); counts.builds++; } catch (e) { add('error', 'build', `throws at its defaults: ${(e as Error).message}`); }
    if (ir) {
      for (const f of shapeFaults(ir)) add('error', 'build', `at its defaults: ${f}`);
      const parts = own(ir);
      if (parts.length) {
        // parts drawn outside its envelope (SpaceCraft places and clashes by the envelope); an envelope bigger than its
        // parts (a fan's sweep, a curtain's stack) is its own. Measured part to part, not from the floor: a wall unit hangs
        const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (const p of parts) { const e = partExtent(p); for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], e.min[i]); hi[i] = Math.max(hi[i], e.max[i]); } }
        const m = { w: hi[0] - lo[0], h: hi[1] - lo[1], d: hi[2] - lo[2] };
        const gap = (['w', 'h', 'd'] as const).filter((k) => m[k] - ir!.bounds[k] > 5);
        if (gap.length) add('warning', 'envelope', `its parts ${Math.round(m.w)} x ${Math.round(m.h)} x ${Math.round(m.d)} go outside its envelope ${ir.bounds.w} x ${ir.bounds.h} x ${ir.bounds.d} (${gap.join(', ')})`);
        const stated = { w: v.width_mm, h: v.height_mm, d: v.depth_mm };
        const off = (['w', 'h', 'd'] as const).filter((k) => { const s = stated[k]; return s && s > 0 && Math.abs(ir!.bounds[k] - s) > Math.max(10, s * 0.03); });
        if (off.length) add('warning', 'stated size', `it states ${v.width_mm} x ${v.height_mm} x ${v.depth_mm} (w x h x d) and builds ${ir.bounds.w} x ${ir.bounds.h} x ${ir.bounds.d}`);
        const slotKeys = new Set(v.slots.map((s) => s.slot_key));
        const loose = [...new Set(parts.filter((p) => p.slot && !slotKeys.has(p.slot)).map((p) => p.slot))];
        if (loose.length && v.slots.length) add('warning', 'materials', `parts on slots the version has not got: ${loose.join(', ')} (drawn without a shade)`);
      }
      // every part meshed, as the 3D view meshes it
      for (const p of parts) {
        try {
          const md = partMesh(p as Part); counts.meshes++;
          if (!md.idx.length || !md.pos.every(finite)) { add('error', 'mesh', `part ${p.id} (${p.shape}) meshes to ${md.idx.length / 3} triangles${md.pos.every(finite) ? '' : ' with points that are not numbers'}`); break; }
        } catch (e) { add('error', 'mesh', `part ${p.id} (${p.shape}) does not mesh: ${(e as Error).message}`); break; }
      }
    }

    // its price at its defaults
    const price = priceAt(v, ir);
    if (row.kind !== 'site' || v.pricing_model) {
      if (price == null || price <= 0) add(which === 'live' ? 'error' : 'warning', 'price', v.pricing_model === 'fixed' ? 'no MRP' : `its ${v.pricing_model ?? 'missing'} pricing gives no price at its defaults`);
    }

    // every size and option, one at a time; all sizes at their least and most together
    const defs = v.parameters.length ? v.parameters : gen.params;
    const base = resolveParams(defs);
    const runs: { label: string; o: Record<string, ParamValue> }[] = [];
    for (const p of defs) for (const x of tries(p)) if (x !== base[p.key]) runs.push({ label: `${p.key} ${x}`, o: { [p.key]: x } });
    const sized = defs.filter((p) => SIZE[p.key] && p.type === 'number' && p.min_value != null && p.max_value != null);
    if (sized.length > 1) {
      runs.push({ label: 'every size at its least', o: Object.fromEntries(sized.map((p) => [p.key, p.min_value as number])) });
      runs.push({ label: 'every size at its most', o: Object.fromEntries(sized.map((p) => [p.key, p.max_value as number])) });
    }
    const bad = new Map<string, string[]>();
    const note = (check: string, what: string) => { const l = bad.get(check) ?? []; l.push(what); bad.set(check, l); };
    const widthPrices: [number, number][] = [];
    // a size asked for against the size built: a steady difference is the unit's own (a plinth under the stated height,
    // a shutter in front of the depth); one that changes with the size, or a size that does not change, is a fault
    // (an L corner's depth is its arms' depth: its footprint stays and its parts change, so parts are compared too)
    const shapeOf = (g: GeneratorOutput) => own(g).map((q) => [...q.size, ...q.at].map((x) => Math.round(x)).join(',')).join('|');
    const track = new Map<string, [number, number, string][]>();
    if (ir) for (const p of defs) if (SIZE[p.key] && p.type === 'number') track.set(p.key, [[Number(base[p.key]), ir.bounds[SIZE[p.key]], shapeOf(ir)]]);
    for (const r of runs) {
      let x: GeneratorOutput | null = null;
      try { x = buildGeometry(v, r.o); counts.builds++; } catch (e) { note('throws', `${r.label} (${(e as Error).message.slice(0, 80)})`); continue; }
      const f = shapeFaults(x);
      if (f.length) { note('breaks', `${r.label}: ${f[0]}`); continue; }
      if (Object.keys(r.o).length === 1) for (const [k, x2] of Object.entries(r.o)) {
        const axis = SIZE[k];
        if (axis && typeof x2 === 'number') track.set(k, [...(track.get(k) ?? []), [Number(resolveParams(defs, r.o)[k]), x!.bounds[axis], shapeOf(x!)]]);
      }
      if (v.pricing_model && v.pricing_model !== 'fixed') {
        const p = priceAt(v, x);
        if (p == null || p <= 0) note('price', r.label);
        else if (Object.keys(r.o).length === 1 && r.o.width_mm != null) widthPrices.push([r.o.width_mm as number, p]);
      }
    }
    if (bad.get('throws')) add('error', 'other settings', `throws at ${bad.get('throws')!.slice(0, 4).join('; ')}${bad.get('throws')!.length > 4 ? ` and ${bad.get('throws')!.length - 4} more` : ''}`);
    if (bad.get('breaks')) add('error', 'other settings', `builds wrong at ${bad.get('breaks')!.slice(0, 3).join('; ')}${bad.get('breaks')!.length > 3 ? ` and ${bad.get('breaks')!.length - 3} more` : ''}`);
    for (const [k, pts] of track) {
      if (pts.length < 2) continue;
      const offs = pts.map(([a, b2]) => b2 - a), spread = Math.max(...offs) - Math.min(...offs);
      const asked = new Set(pts.map((x) => x[0])).size, built = new Set(pts.map((x) => Math.round(x[1]))).size, shapes = new Set(pts.map((x) => x[2])).size;
      if (asked > 1 && shapes === 1) add('error', 'sizes', `${k} does nothing: ${pts.map(([a]) => a).join(', ')} all build the same parts`);
      else if (built > 1 && spread > 5) add('warning', 'sizes', `${k} is not followed: ${pts.slice(0, 5).map(([a, b2]) => `${a} builds ${Math.round(b2)}`).join(', ')}`);
    }
    if (bad.get('price')) add(which === 'live' ? 'error' : 'warning', 'price', `no price at ${bad.get('price')!.slice(0, 4).join('; ')}`);
    widthPrices.sort((a, b2) => a[0] - b2[0]);
    for (let i = 1; i < widthPrices.length; i++) if (widthPrices[i][1] < widthPrices[i - 1][1] - 1) { add('warning', 'price', `costs less wider: ₹${Math.round(widthPrices[i - 1][1])} at ${widthPrices[i - 1][0]} mm, ₹${Math.round(widthPrices[i][1])} at ${widthPrices[i][0]} mm`); break; }

    // a unit with a cut list: panels, drilling and costing at its defaults and at both corners
    if (ir && hasCutList(ir)) {
      const vb = withBoardDefaults(v, Object.fromEntries(meta.shades.map((s) => [s.code, s.finish_code])));
      const corners: [string, Record<string, ParamValue>][] = [['its defaults', {}],
        ...(sized.length ? [['its least', Object.fromEntries(sized.map((p) => [p.key, p.min_value as number]))], ['its most', Object.fromEntries(sized.map((p) => [p.key, p.max_value as number]))]] as [string, Record<string, ParamValue>][] : [])];
      const costs: [string, number][] = [];
      for (const [label, o] of corners) {
        try {
          const cir = buildGeometry(vb, o);
          if (!cir) continue;
          const cl = cutList(cir, cutListContext(meta, vb.slots, {}, vb.hardware)); counts.cutlists++;
          const big = cl.panels.filter((p) => Math.max(p.length, p.width) > SHEET.l + 0.5 || Math.min(p.length, p.width) > SHEET.w + 0.5);
          if (big.length) add('warning', 'cut list', `at ${label} ${big.length} panel${big.length > 1 ? 's' : ''} bigger than an 8 x 4 sheet (${big[0].name} ${Math.round(big[0].length)} x ${Math.round(big[0].width)})`);
          const neg = cl.panels.filter((p) => !(p.length > 0 && p.width > 0 && p.thickness > 0 && p.qty > 0));
          if (neg.length) add('error', 'cut list', `at ${label} ${neg.length} panel${neg.length > 1 ? 's' : ''} with no size (${neg[0].name} ${neg[0].length} x ${neg[0].width} x ${neg[0].thickness})`);
          if (label === 'its defaults') {
            const BOARD = new Set(['carcass', 'front', 'back', 'shelf', 'drawer']);
            const noBoard = [...new Set(cl.panels.filter((p) => BOARD.has(p.group) && /not stated/i.test(p.material)).map((p) => p.name))];
            if (noBoard.length) add('warning', 'cut list', `board not stated for ${noBoard.slice(0, 4).join(', ')}`);
            const noFinish = [...new Set(cl.panels.filter((p) => BOARD.has(p.group) && /not set/i.test(p.finish)).map((p) => p.name))];
            if (noFinish.length) add('warning', 'cut list', `finish not set for ${noFinish.slice(0, 4).join(', ')}`);
          }
          const d = drilling(cir);
          const derr = d.issues.filter((i) => i.level === 'error');
          if (derr.length) add('error', 'drilling', `at ${label} ${derr.length} drilling error${derr.length > 1 ? 's' : ''}: ${derr[0].message}`);
          const c = costSku(cir, cl, d, RATES, { mount: vb.mount });
          if (!finite(c.full) || c.full <= 0) add('error', 'costing', `at ${label} it costs ${c.full}`);
          else costs.push([label, c.full]);
          if (label === 'its defaults') {
            if (c.gaps.length) add('warning', 'costing', `the estimate could not price: ${c.gaps.slice(0, 3).join('; ')}`);
          }
        } catch (e) { add('error', 'cut list', `at ${label}: ${(e as Error).message}`); }
      }
      const lo = costs.find((c) => c[0] === 'its least'), hi = costs.find((c) => c[0] === 'its most');
      if (lo && hi && hi[1] < lo[1]) add('warning', 'costing', `costs less at its most (₹${Math.round(hi[1])}) than its least (₹${Math.round(lo[1])})`);
    }

    // a preset: its parts still live, at their live versions, and each building
    if (v.generator_key === PRESET_KEY) {
      counts.presets++;
      const spec = (v.geometry as { preset?: PresetSpec } | null)?.preset;
      if (!spec?.components?.length) add('error', 'preset', 'it has no parts');
      for (const c of spec?.components ?? []) {
        const r = live.get(c.sku_id);
        if (!r) add('error', 'preset', `part ${c.code} is no longer in the catalogue`);
        else if (r.status !== 'current') add('error', 'preset', `part ${c.code} is ${r.status}`);
        else if (r.current_version_id !== c.version_id) add('warning', 'preset', `part ${c.code} is at v${c.version_no}; a newer version is live (refresh the preset)`);
        let pir: GeneratorOutput | null = null;
        try { pir = buildGeometry({ ...c.build, parameters: c.build.parameters ?? [] }, c.params ?? {}); } catch { pir = null; }
        if (!pir || !own(pir).length) add('error', 'preset', `part ${c.code} builds nothing`);
      }
      try {
        const placed = arrangePreset(spec);
        const within = (x: (typeof placed)[number], y: (typeof placed)[number]) => { const pl = (x.c as { place?: { at: string; of?: number } }).place; return !!pl && ['inside', 'face', 'on'].includes(pl.at) && pl.of === y.index; };
        for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
          const a = placed[i], c = placed[j];
          if (within(a, c) || within(c, a)) continue;
          const ov = [0, 1, 2].map((k) => Math.min(a.max[k], c.max[k]) - Math.max(a.min[k], c.min[k]));
          if (ov.every((x) => x > 20)) add('warning', 'preset', `${a.c.code} and ${c.c.code} overlap by ${ov.map(Math.round).join(' x ')} mm`);
        }
      } catch (e) { add('error', 'preset', `it does not arrange: ${(e as Error).message}`); }
    }
  }

  for (const f of out) findings.push({ code: row.code, kind: row.kind, category: row.category_code, status: row.status, version: `${which} v${v.version_no}`, ...f });
}

/** a glTF binary's overall size, mm, from its meshes' bounds through the node tree (w, h, d) */
function glbBox(buf: Buffer): [number, number, number] | null {
  const len = buf.readUInt32LE(12);
  const j = JSON.parse(buf.subarray(20, 20 + len).toString('utf8')) as { scenes?: { nodes: number[] }[]; scene?: number; nodes?: { mesh?: number; children?: number[]; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }[]; meshes?: { primitives: { attributes: { POSITION?: number } }[] }[]; accessors?: { min?: number[]; max?: number[] }[] };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const mul = (a: number[], b: number[]) => { const o = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
  const trs = (n: NonNullable<typeof j.nodes>[number]) => {
    if (n.matrix) return n.matrix;
    const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
    return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
      2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
  };
  const walk = (i: number, m: number[]) => {
    const n = j.nodes?.[i]; if (!n) return;
    const mm = mul(m, trs(n));
    for (const p of n.mesh != null ? j.meshes?.[n.mesh]?.primitives ?? [] : []) {
      const a = p.attributes.POSITION != null ? j.accessors?.[p.attributes.POSITION] : undefined;
      if (!a?.min || !a.max) continue;
      for (const cx of [a.min[0], a.max[0]]) for (const cy of [a.min[1], a.max[1]]) for (const cz of [a.min[2], a.max[2]]) {
        const v = [0, 1, 2].map((r) => mm[r] * cx + mm[4 + r] * cy + mm[8 + r] * cz + mm[12 + r]);
        for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); }
      }
    }
    for (const c of n.children ?? []) walk(c, mm);
  };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const r of j.scenes?.[j.scene ?? 0]?.nodes ?? []) walk(r, I);
  if (!Number.isFinite(lo[0])) return null;
  const size = [0, 1, 2].map((k) => hi[k] - lo[k]);
  const s = Math.max(...size) < 50 ? 1000 : 1;       // glTF is in metres; a model drawn in mm is left as it is
  return [size[0] * s, size[1] * s, size[2] * s];
}

// ------------------------------------------------------------------------------------------------------------------
const started = Date.now();
// (closed from Catalogue control itself: the standards register's list is empty while it is being worked out again)
const [library, meta, closed] = await Promise.all([call<Row[]>('GET', '/api/skus'), call<Meta>('GET', '/api/meta'), call<{ code: string }[]>('GET', '/api/control/closed')]);
CLOSED = new Set(closed.map((c) => c.code));
const byId = new Map(library.map((r) => [r.id, r]));
const todo = library.filter((r) => r.status !== 'archived' && (!ONLY || r.code.startsWith(ONLY)));
const codes = new Map<string, number>();
for (const r of library) codes.set(r.code, (codes.get(r.code) ?? 0) + 1);
for (const [c, n] of codes) if (n > 1) findings.push({ code: c, kind: '', category: '', status: '', version: '', level: 'error', check: 'codes', message: `${n} SKUs share this code` });

let next = 0, done = 0;
async function worker() {
  while (next < todo.length) {
    const r = todo[next++];
    counts.skus++;
    try {
      const jobs: ['live' | 'open', string][] = [];
      if (r.current_version_id) jobs.push(['live', r.current_version_id]);
      if (r.latest_version_id && r.latest_version_id !== r.current_version_id && ['draft', 'in_review'].includes(r.latest_state)) jobs.push(['open', r.latest_version_id]);
      if (r.status === 'current' && !r.current_version_id) findings.push({ code: r.code, kind: r.kind, category: r.category_code, status: r.status, version: '', level: 'error', check: 'state', message: 'live with no live version' });
      for (const [which, vid] of jobs) await checkVersion(r, await call<Bundle>('GET', `/api/skus/${r.id}?version=${vid}`), which, meta, byId);
    } catch (e) { findings.push({ code: r.code, kind: r.kind, category: r.category_code, status: r.status, version: '', level: 'error', check: 'load', message: (e as Error).message }); }
    if (++done % 250 === 0) console.log(`  ${done} of ${todo.length} SKUs`);
  }
}
await Promise.all(Array.from({ length: 4 }, worker));

// ------------------------------------------------------------------------------------------------------------------
const liveErr = findings.filter((f) => f.level === 'error' && f.status === 'current' && !f.version.startsWith('open'));
console.log(`\nCatalogue check: ${counts.skus} SKUs, ${counts.versions} versions; ${counts.builds.toLocaleString('en-IN')} builds, ${counts.meshes.toLocaleString('en-IN')} parts meshed, ${counts.cutlists} cut lists, ${counts.models} uploaded models, ${counts.presets} presets (${Math.round((Date.now() - started) / 1000)} s)`);
const by = new Map<string, Finding[]>();
for (const f of findings) { const k = `${f.level}|${f.check}`; by.set(k, [...(by.get(k) ?? []), f]); }
for (const level of ['error', 'warning'] as const) {
  const keys = [...by.keys()].filter((k) => k.startsWith(level)).sort((a, b) => by.get(b)!.length - by.get(a)!.length);
  console.log(`\n${level === 'error' ? 'Errors' : 'Warnings'}: ${keys.reduce((a, k) => a + by.get(k)!.length, 0)}`);
  for (const k of keys) {
    const l = by.get(k)!, skus = new Set(l.map((f) => f.code));
    console.log(`  ${k.split('|')[1].padEnd(14)} ${String(l.length).padStart(5)} on ${skus.size} SKU${skus.size > 1 ? 's' : ''}`);
    for (const f of l.slice(0, level === 'error' ? 6 : 3)) console.log(`      ${f.code} (${f.version || f.status}): ${f.message.slice(0, 200)}`);
  }
}
if (OUT) { fs.writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), counts, findings }, null, 1)); console.log(`\nfindings -> ${OUT}`); }
console.log(liveErr.length ? `\n${liveErr.length} errors on live SKUs.` : '\nNo errors on live SKUs.');
process.exit(liveErr.length ? 1 : 0);
