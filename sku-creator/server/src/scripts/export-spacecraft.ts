// Packs a catalogue of SKUs for the SpaceCraft home-design prototype: one data
// file with each SKU's 3D model (GLB, origin at its underside), size, price,
// materials, elevation icon and the role the auto-design places it in.
// Reads through the running API, so the catalogue is exactly what the creator shows.
//
// Usage: npm run export:spacecraft -w server [-- <manifest.json> <out.js>]
//   defaults: ../catalogues/starter.json -> $SPACECRAFT_DIR/data/hl_catalogue.js
//   SKU_API (default http://127.0.0.1:4100) points at the API.
//
// Each run is a catalogue release (services/catalogue.ts): recorded in SKU Creator, numbered, with what was added,
// changed and removed since the last one. Besides the catalogue it writes, next to it:
//   - the retired SKUs (released once, discontinued or off the canvas now) at the version they last went out at,
//     in HL_CATALOGUE.retired, so a home designed with one still shows it (marked discontinued);
//   - data/hl_catalogue_release.json, a small manifest SpaceCraft polls to see a new release;
//   - data/catalogue_impact.json, every saved home (spacecraft-homes) that uses a retired SKU, with its designer;
//   - the release number in editor.html's data/hl_catalogue.js?v= token, so browsers load the new file.
// The server runs it by itself when the live catalogue changes (SYNC_TRIGGER=schedule) or on Sync now.
//
// Props and furniture: the ones listed in catalogues/props.json and furniture.json (with their canvas roles), and
// every approved ready-made SKU filed under Loose furniture that isn't listed there (Décor goes out as a prop, in the
// room its placement names; the rest as furniture, by category). A SKU with an uploaded model goes out with that
// model as it is, its stated size and its facing (rot_y, degrees), and SpaceCraft fits it; a new version with a
// better model replaces it in every home, which keep the SKU's canvas id.
//
// Made to measure: a unit whose SKU allows a range of widths, heights or depths (a Nucleus module's, from the module
// library) goes out with those ranges (sizes.w, .h, .d, in the model's own size: min, max, step, built), its cost from
// its cut list at market rates across each (sizes.at for width, .at_h, .at_d: [size, cost]; null when it has no cut
// list) and its parts across each (sizes.shape.x, .y, .z: each drawn part's extent at the fewest sizes whose straight
// lines hold it within 0.5 mm), so SpaceCraft draws it at any size part by part: doors grow, handles and side panels
// keep their size. SpaceCraft makes it to the space it stands in, inside the ranges, and prices it from its own
// published price scaled by that cost on each axis (pro rata when there is none).
// Finish: its cost in each shutter finish it offers (finishes.cost, by finish; finishes.base, the finish its price
// is for), so SpaceCraft prices a unit in another finish (a style's high gloss, glass or mirror) by that cost.
//
// Cost and margin: what each unit costs us (cost: make, its cut list at market rates; deliver, packing, transport,
// installation and consumables at Roster's assumed rates, as a cabinet or as a piece; full, the two; by, the full cost
// by line; finishes.make, its make cost in each finish), its price against the margin policy (price_check: the margin
// at the ends and middle of SpaceCraft's discount band, and the list price that holds the margin band across it), and the
// policy itself (pricing_policy). The sizes' at curves are its indicative MRP across a range, and its make cost moves
// with them (the same finish, the same multiplier). The same unit costs go to Homebook in its one catalogue,
// hl-catalogue.js (OMS Alterego/oms-console/src/data/), so a home's margin there is taken unit by unit on the same numbers.
//
// Kitchen, wardrobe and TV unit styles: every approved one (services/kitchenStyles.ts), as canvasStyle in @sku/core makes it: each place's
// shade, its colour and finish (glossy or not), whether its code is still pending, the counter's stone, and the
// HomeLane design it is taken from. SpaceCraft paints a
// kitchen by them (base, wall, loft and tall units, open shelves, counter); a brief picks one by its moods.
//
// Every live SKU (PD, 17 Oct 2026: "make sure that all of these items are actually going through"): a unit starter.json
// doesn't list takes its room, group and role from the starter unit it is a variant of, else from its category and code
// (DERIVE); site work (partitions, panelling, a pelmet) goes out as units, priced across its sizes by its own rate where it
// has no cut list; a piece priced by a rate or a composite (a sofa by its fabric grade) at its defaults (priceAt); curtains
// and blinds (furnishings, with the fabric designs each can be made up in), wardrobe internals (internals) and false
// ceilings (ceilings) each with its price across the sizes it is made at; electrical fixtures (fixtures: an AC, fans, wall
// lights, from catalogues/fixtures-*.json) with the wiring each is quoted with (wiring, per point); and a coverage block
// saying of every live SKU whether it went out and, if not, why.
//
// EXPORT_DRY_RUN=1 builds everything and writes the files where it is told (the second argument), but records no
// release, leaves the homes report and editor.html alone: for checking an export without making one.

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import { writeHomebookCatalogue, type UnitCost } from './homebook-catalogue.js';
import fs from 'node:fs';
import path from 'node:path';
import { MAKE_NAMES, BAY_FITTINGS, wardrobeBays, type BayFitting, BOARD_ZONES, boardOptions, FINISH_BOARDS, HL_SPEC, priceCheck, readyMade, topRates, arrangePreset, buildGeometry, computePrice, canvasStyle, partExtent, partSignature, rangeOf, sampleWidths, simplifyShape, type AxisShape, type GeometryIR, catalogueOf, counterTopOf, elevationSvg, ownTopOf, partLabel, PRESET_KEY, PROP_ZONES, STAIR_KEY, STAIR_SPEC, stairVariants, type StairShape, type CanvasShade, type KitchenStyle, type MaterialSlot, type ModuleSpec, type Part, type PropZone, type SkuKind, type StyleShade, type VersionFull } from '@sku/core';
import { bmpAverage } from '../services/coreFinish.js';
import { rateCard } from '../services/rates.js';
import { API, authHeaders } from './lib/api.js';

interface ManifestItem {
  sku_id: string; sku_code: string; module_code: string; room: string; group: string; role: string;
  mount_mm: number; seen_in_quotes: number; quoted_price: number | null;
}
interface Manifest { name: string; basis: string; items: ManifestItem[] }
interface Bundle { sku: { id: string; code: string; name: string; category_code: string; kind: SkuKind; status?: string; aliases?: string[] }; version: VersionFull; references: { id: string; source_path: string | null; title?: string; storage_key?: string | null }[] }
interface Costing {
  mrp: number; cost: number; kind: 'unit' | 'piece'; deliver: number; full: number; per_m3: number; volume_m3: number; hold_mrp: number | null;
  lines: { group: string; item: string; qty: number; unit: string; amount: number; rate_key: string }[]; gaps: string[];
}
// what a unit costs us, at the size and finish it is built in (see the header)
const BY: Record<string, string> = { Board: 'board', Finish: 'finish', 'Edge band': 'edge', Hardware: 'hardware', Profile: 'profile', Glass: 'glass', Fabrication: 'fabrication' };
function costOf(c: Costing) {
  const by: Record<string, number> = {};
  for (const l of c.lines) {
    const k = l.group === 'Delivery' ? /packing/.test(l.rate_key) ? 'packing' : /transport/.test(l.rate_key) ? 'transport' : /install/.test(l.rate_key) ? 'install' : 'consumables' : BY[l.group] ?? 'other';
    by[k] = (by[k] ?? 0) + l.amount;
  }
  return { make: c.cost, deliver: c.deliver, full: c.full, kind: c.kind, per_m3: Math.round(c.per_m3), m3: c.volume_m3, by, gaps: c.gaps.length };
}
// a unit's id on the canvas: from the code it was first known by, so a home saved before it was re-coded to its family
// code (one code per family, 19 Oct 2026) still finds it; its codes since are its aliases
const canvasId = (sku: { code: string; aliases?: string[] }) => `hl_${(sku.aliases?.[0] ?? sku.code).toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
// a fitting's image in the image library (routes/images.ts): its make and the maker's part number, else its model
const slugOf = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const modelRef = (h: { hardware_code: string; model?: string | null; part_no?: string | null }) =>
  `model:${h.hardware_code}-${h.part_no ? slugOf(h.part_no.split('+')[0]) : slugOf(h.model ?? '')}`;
const RATES = rateCard();
const POLICY = RATES.pricing.policy ?? null;
// ---- its price as SKU Creator's own pricing gives it (services/presets.ts priceOf): a fixed price is its MRP; a rate
//      (per sq ft, per running ft) or a composite (a sofa: its base and its default fabric's grade; a curtain: its
//      panels) is computePrice on its generator's metrics, at its default parameters or at the ones given
type Params = Record<string, number | string | boolean>;
function priceAt(v: VersionFull, params?: Params): { price: number | null; basis: string } {
  // a fixed price is its MRP; one with swaps (a wardrobe bay's fitting) is its MRP and the swap's difference
  if (v.pricing_model === 'fixed' && !(v.pricing?.swaps?.length && params)) return { price: (v.pricing as { mrp?: number } | null)?.mrp ?? null, basis: 'MRP' };
  let metrics: Record<string, number> = {};
  try { metrics = buildGeometry(v, params)?.metrics ?? {}; } catch { return { price: null, basis: '' }; }
  const p = computePrice(v.pricing_model, v.pricing ?? {}, metrics);
  const fmt = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
  return p.complete ? { price: p.total, basis: p.lines.map((l) => l.unit === 'unit' ? `${l.label} ${fmt(l.amount)}` : `${l.label}: ${l.qty} ${l.unit} at ${fmt(l.rate)}`).join(' + ') } : { price: null, basis: '' };
}
// every live SKU, and why one did not go out (the coverage block at the end; Protos tools/catalogue-coverage.mjs reads it)
const notSent = new Map<string, { code: string; why: string }>();
interface Meta { shades: { code: string; name: string; finish_code: string; preview_hex: string | null }[]; materials: { code: string; name: string }[]; finishes: { code: string; name: string }[] }

const DRY = process.env.EXPORT_DRY_RUN === '1';
const root = path.resolve(import.meta.dirname, '../../..');
const manifestPath = path.resolve(process.argv[2] ?? path.join(root, 'catalogues/starter.json'));
const outPath = path.resolve(process.argv[3] ?? path.join(process.env.SPACECRAFT_DIR ?? path.join(root, '../SpaceCraft Alterego/prototype-3'), 'data/hl_catalogue.js'));

async function get<T>(url: string): Promise<T> {
  const r = await fetch(API + url);
  if (!r.ok) throw new Error(`${url}: ${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
}
async function bytes(url: string): Promise<Buffer> {
  const r = await fetch(API + url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

// a rollback (PD's list, 20 Oct 2026: release change records and rollback): ROLLBACK_TO=<release no> sends that release's
// SKUs at the versions it sent, as a new release. A SKU it didn't have stays off the canvas; one discontinued since stays
// retired (a rollback brings back versions and prices, never an item switched off through its checks)
const ROLLBACK = Number(process.env.ROLLBACK_TO ?? 0) || null;
// every release says why it goes out (its change record): the Release button asks; a script run says it in SYNC_REASON
if (!DRY && !process.env.SYNC_REASON?.trim() && !ROLLBACK) {
  console.error('Release refused: say why it goes out, e.g. SYNC_REASON="Board options and the 450 mm blind corners" npm run export:spacecraft -w server (or EXPORT_DRY_RUN=1 to try it).');
  process.exit(4);
}
const PINNED = ROLLBACK ? new Map((await get<{ entries: { sku_id: string; version_id: string }[] }>(`/api/catalogue/releases/${ROLLBACK}`)).entries
  .filter((e) => !e.sku_id.startsWith('style:')).map((e) => [e.sku_id, e.version_id])) : null;
if (ROLLBACK) console.log(`rollback: release ${ROLLBACK}'s ${PINNED!.size} SKUs at the versions it sent`);

/** A SKU's live version: a newer version waiting for Category check doesn't take it off the canvas. In a rollback, the
 *  version the release rolled back to sent (published then), and a SKU it didn't have is withheld. */
// what the price rule makes of each SKU sent (services/priceRule.ts): its class, its cost and its window, kept with it
const ruleOf = new Map<string, { class: string; basis: string; full: number | null; price: number | null; window: { low: number; target: number; high: number } | null; missing: string | null }>();
async function liveBundle(skuId: string): Promise<Bundle> {
  const b = await liveBundleOf(skuId);
  const r = (b as { price_rule?: { class: string; basis: string; full: number | null; price: number | null; window: { low: number; target: number; high: number } | null; missing: string | null } | null }).price_rule;
  if (r) ruleOf.set(skuId, { class: r.class, basis: r.basis, full: r.full, price: r.price, window: r.window, missing: r.missing });
  return b;
}
async function liveBundleOf(skuId: string): Promise<Bundle> {
  if (PINNED) {
    const pin = PINNED.get(skuId);
    const b = await get<Bundle & { rules?: { results: { rule: { id: string; tier?: string }; findings: { level: string }[] }[] } }>(pin ? `/api/skus/${skuId}?version=${pin}` : `/api/skus/${skuId}`);
    // an older version that fails a must-have today (a BWR sink before std.wet-zone) stays at today's version
    const fails = (b.rules?.results ?? []).filter((r) => r.rule.tier === 'must' && r.findings.some((f) => f.level === 'error')).map((r) => r.rule.id);
    if (pin && fails.length) {
      const now = await get<Bundle & { versions: { id: string; state: string }[] }>(`/api/skus/${skuId}`);
      const liveId = now.version.state === 'published' ? now.version.id : now.versions.find((v) => v.state === 'published')?.id;
      if (liveId && liveId !== pin) { keptToday.add(`${b.sku.code} (its release-${ROLLBACK} version fails ${fails.join(', ')})`); return liveBundle0(skuId); }
    }
    return { ...b, version: { ...b.version, state: pin ? 'published' : 'withheld' } } as Bundle;
  }
  return liveBundle0(skuId);
}
const keptToday = new Set<string>();
async function liveBundle0(skuId: string): Promise<Bundle> {
  const b = await get<Bundle & { versions: { id: string; state: string }[] }>(`/api/skus/${skuId}`);
  if (b.version.state === 'published') return b;
  const pub = b.versions.find((v) => v.state === 'published');
  return pub ? get<Bundle>(`/api/skus/${skuId}?version=${pub.id}`) : b;
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Manifest;
// the rule set the catalogue was checked against (the server's: rules/ruleset.ts). A release goes out only once a rule
// change has been through the reference set: the rule set has to be the one npm run check:rules last saved as its
// baseline (PD, 20 Oct 2026: a set of reference cases runs before any rule change)
const REGISTER = await get<{ ruleset: { version: string; since: string }; spacecraft: { sent: { space: unknown; kitchen: unknown; material: unknown; budget: { kitchenTarget: number; kitchenMax: number } } } }>('/api/standards');
const RULES = REGISTER.ruleset;
{
  const file = path.join(root, 'catalogues/rules-baseline.json');
  const base = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as { ruleset: string }).ruleset : null;
  if (base !== RULES.version) {
    const why = base ? `the rules changed since their baseline (${base}, now ${RULES.version})` : 'the rules have no baseline yet';
    if (!DRY) { console.error(`Release refused: ${why}. Run npm run check:rules -w server, review what changed, and save it with -- --save.`); process.exit(3); }
    console.log(`Dry run: ${why}; a release would be refused until npm run check:rules -w server -- --save.`);
  }
}
// Protos' release gate (PD, 21 Oct 2026: "the end-to-end repercussions to the system are tested"): what this release would
// send is first written to a throwaway copy of SpaceCraft (a dry run of this script) and taken through the journey there:
// first designs and the reference designs, Homebook's catalogue, SpaceCraft's Send to Homebook, the customer app and
// Timeline, the deployed build (npm run release -- catalogue --candidate, at the Protos root). A red gate refuses the
// release; its report is Protos' tools/.release/last.json. RELEASE_GATE_SKIP="<why>" sends it anyway (PD's call only), and
// the release's reason says it went out without the gate.
if (!DRY && process.env.RELEASE_GATE !== 'inside') {
  const skip = process.env.RELEASE_GATE_SKIP?.trim();
  if (skip) {
    console.log(`Release gate skipped: ${skip}`);
    process.env.SYNC_REASON = `${process.env.SYNC_REASON ?? (ROLLBACK ? `Rollback to release ${ROLLBACK}` : '')} (sent without the release gate: ${skip})`.trim();
  } else {
    const { spawnSync } = await import('node:child_process');
    console.log('Release gate: taking what this release would send through the journey, on throwaway copies (a few minutes)…');
    const gate = spawnSync(process.execPath, [path.join(root, '..', 'tools', 'release.mjs'), 'catalogue', '--candidate'], { cwd: path.join(root, '..'), stdio: 'inherit', env: { ...process.env, RELEASE_GATE: 'inside' } });
    if (gate.status !== 0) { console.error('Release refused: the release gate is red. Its report: tools/.release/last.json at the Protos root (npm run release -- catalogue --candidate runs it again).'); process.exit(5); }
  }
}
const meta = await get<Meta>('/api/meta');
const hex = new Map(meta.shades.map((s) => [s.code, s.preview_hex]));
const shadeName = new Map(meta.shades.map((s) => [s.code, s.name]));
const matName = new Map(meta.materials.map((m) => [m.code, m.name]));
const finName = new Map(meta.finishes.map((f) => [f.code, f.name]));
const colorFor = (slots: MaterialSlot[]) => (p: Part) => {
  if (!p.slot) return p.color ?? '#c8ccd1';
  const shade = slots.find((s) => s.slot_key === p.slot)?.default_shade_code;
  return (shade && hex.get(shade)) || '#d8d2c8';
};

// counter_top: the room lays a counter over it (kitchen base units only); own_top: the unit carries its own
// (a TV unit's in the shutter finish, a vanity's granite with its basin), drawn in its model and in its price
const counterFields = (spec?: ModuleSpec) => {
  const c = spec ? counterTopOf(spec) : null, o = spec ? ownTopOf(spec) : null;
  return c ? { counter_top: c.top, basin: c.basin } : o ? { own_top: o.top, basin: o.basin } : {};
};

// ---- made to measure: its sizes, its cost across them and its parts across them (see the header)
const AXES = [{ a: 'w', key: 'width_mm', i: 0, bound: 'w' }, { a: 'h', key: 'height_mm', i: 1, bound: 'h' }, { a: 'd', key: 'depth_mm', i: 2, bound: 'd' }] as const;
const r1 = (n: number) => Math.round(n * 10) / 10;
const drawn = (ir: GeometryIR) => ir.parts.filter((p) => !p.context && !p.hidden);
/** Each drawn part's [min, max] on an axis, in the model's frame (its height from its own underside, as the GLB is). */
function extentsOn(ir: GeometryIR, i: 0 | 1 | 2): [number, number][] {
  const ex = drawn(ir).map(partExtent), base = i === 1 ? Math.min(...ex.map((e) => e.min[1])) : 0;
  return ex.map((e) => [r1(e.min[i] - base), r1(e.max[i] - base)]);
}
/** Its width, height and depth ranges (in the model's own size), its cost across each (at, at_h, at_d: [size, cost],
 *  null with no cut list) and its parts across each (shape.x, .y, .z), or null when it is one size. */
async function sizesOf(v: VersionFull, ir: GeometryIR, est: number) {
  const out: Record<string, unknown> = {}, shape: Record<string, AxisShape> = {}, sig = drawn(ir).map(partSignature).join(',');
  for (const ax of AXES) {
    const p = v.parameters.find((x) => x.key === ax.key), r = rangeOf(p);
    if (!p || !r) continue;
    const built = Math.round(Number(p.default_value)), size = Math.round(ir.bounds[ax.bound]), off = size - built, xs = sampleWidths(r, built);
    out[ax.a] = { min: r.min + off, max: r.max + off, step: r.step, built: size };
    const at: [number, number][] = [];
    for (const x of xs) {
      // its cut-list cost at that size; with no cut list (site work, panelling priced by the sq ft or running ft), its own
      // price there, so a rate prices it by what it covers and a running-ft rate leaves its height out of the price
      // (a SKU priced by a rate is priced by that rate at every size, cut list or not: a dado by the running ft)
      let c: { mrp: number } | null = null;
      if (v.pricing_model !== 'fixed') { const p = priceAt(v, { [ax.key]: x }).price; c = p ? { mrp: p } : null; }
      else c = x === built ? { mrp: est } : await get<Costing>(`/api/versions/${v.id}/costing.json?${ax.key}=${x}`).catch(() => null);
      if (!c) { at.length = 0; break; }
      at.push([x + off, c.mrp]);
    }
    out[ax.a === 'w' ? 'at' : `at_${ax.a}`] = at.length ? at : null;
    // the parts at each size where the model has the same parts (the generator keeps their order)
    const vs: number[] = [], samples: [number, number][][] = [];
    for (const x of xs) {
      const g = x === built ? ir : buildGeometry(v, { [ax.key]: x });
      if (!g || drawn(g).map(partSignature).join(',') !== sig) continue;
      vs.push(r1(g.bounds[ax.bound])); samples.push(extentsOn(g, ax.i));
    }
    if (vs.length >= 2) {
      const keep = simplifyShape(vs, samples, [vs.indexOf(r1(ir.bounds[ax.bound]))]);
      shape[({ w: 'x', h: 'y', d: 'z' } as const)[ax.a]] = { v: keep.map((i) => vs[i]), e: samples[0].map((_, pi) => keep.flatMap((i) => samples[i][pi])) };
    }
  }
  if (!out.w && !out.h && !out.d) return null;
  if (!('at' in out)) out.at = null;
  if (Object.keys(shape).length) out.shape = shape;
  return out;
}
// ---- its price by shutter finish: its cost in each finish its shutters offer (a shade of that finish in the
//      shutter slot, glass costed as lacquered glass), against its cost in the finish it is priced in
const shadeFinish = new Map(meta.shades.map((x) => [x.code, x.finish_code]));
const shadeOfFinish = (f: string) => (f === 'glass' ? meta.shades.find((x) => x.finish_code === f && /lacquer/i.test(x.name)) : null)?.code
  ?? meta.shades.find((x) => x.finish_code === f)?.code ?? null;
// every front finish a unit can be made in (PD, 21 Oct 2026: "any SKU that we can take ... if it's a post-laminate, we
// can do it in any finish. We basically have multiple finish options for pre-lam and post-lam that could be applied to
// any module"): each priced on the board that finish goes on in the unit's zone (PU and membrane on HDHMR or MDF, pre-lam
// on its own particle board), so SpaceCraft prices a unit in any finish from the library, not only those its slot lists
const FRONT_FAMILIES = ['laminate', 'high-gloss', 'thermo-laminate', 'metallic', 'acrylic', 'pu', 'membrane', 'veneer', 'prelam'];
// a family's representative shade: one the slot lists, else the first current one with a swatch, else any
const repShade = (f: string) => meta.shades.find((x) => x.finish_code === f && x.preview_hex && !/^store-/.test(x.code))?.code ?? shadeOfFinish(f);
async function finishCosts(v: VersionFull, est: number, made: number, sku?: { name: string; category_code: string }) {
  const slot = v.slots.find((x) => x.slot_key === 'shutter'), base = slot?.default_shade_code ? shadeFinish.get(slot.default_shade_code) : null;
  if (!slot || !base) return null;
  const cost: Record<string, number> = { [base]: est }, make: Record<string, number> = { [base]: made };
  const spec = (v.geometry as { module?: { module_class?: string; name?: string; construction?: string } } | null)?.module;
  const offered = [...new Set(slot.options.map((o) => o.finish_code))];
  for (const f of [...new Set([...offered, ...FRONT_FAMILIES])]) {
    if (f === base) continue;
    const shade = (f === 'glass' ? null : slot.options.find((o) => o.finish_code === f && o.shade_code)?.shade_code) ?? (f === 'glass' ? shadeOfFinish(f) : repShade(f));
    if (!shade) continue;
    // the board it goes on here: the slot's own where the finish allows it, else the zone's default for that finish
    const o = boardOptions({ moduleClass: spec?.module_class ?? sku?.category_code ?? '', name: spec?.name ?? sku?.name, construction: spec?.construction, finish: f, carcass: v.slots.find((x) => x.slot_key === 'carcass')?.substrate_code });
    const board = slot.substrate_code && o.shutter.options.includes(slot.substrate_code) ? null : o.shutter.default;
    const c = await get<Costing>(`/api/versions/${v.id}/costing.json?slot.shutter=${encodeURIComponent(shade)}${board ? `&board.shutter=${board}` : ''}`).catch(() => null);
    if (c) { cost[f] = c.mrp; make[f] = c.cost; }
  }
  return Object.keys(cost).length > 1 ? { base, cost, make, offered } : null;
}

// ---- its boards: the zone, the boards it is made of, and each option's price and make cost (as integers), per slot
interface BoardTable { options: string[]; default: string | null; cost: Record<string, number>; make: Record<string, number> }
interface BoardCosts { zone: string; base: { carcass: string | null; shutter: string | null }; mrp: number; make: number;
  carcass: BoardTable; shutter: (BoardTable & { finish: string | null; by_finish: Record<string, { options: string[]; default: string | null } | null> }) | null }
const slimBoards = (b: BoardCosts) => ({ zone: b.zone, base: b.base,
  carcass: { options: b.carcass.options, cost: b.carcass.cost, make: b.carcass.make },
  shutter: b.shutter && { options: b.shutter.options, finish: b.shutter.finish, by_finish: b.shutter.by_finish, cost: b.shutter.cost, make: b.shutter.make } });

const built: Record<string, unknown>[] = [];
const skipped: string[] = [];
const discontinuedInManifest: { b: Bundle; it: ManifestItem }[] = [];
const manifestBySku = new Map(manifest.items.map((it) => [it.sku_id, it]));
/** A unit as SpaceCraft takes it. With no cut list (site work, panelling, a pelmet) it goes out without a cost, priced
 *  across its sizes by its own rate; it fails only when it has no model to draw. */
const BAY_ROLE: Record<BayFitting, string> = { hanging: 'hanging', long_hang: 'longHang', shelves: 'shelves', drawers: 'drawers' };
function baysOf(v: VersionFull, ir: GeometryIR) {
  const ps = v.parameters.filter((p) => /^bay_\d+$/.test(p.key));
  const all = wardrobeBays(ir), open = all.filter((x) => x.open);
  // a wardrobe whose module fits every bay itself (its drawers, its fixed shelves): its interior is its own, nothing to add
  if (!ps.length) return all.length && !open.length && (v.generator_key === 'modular.wardrobe@1' || /wardrobe/i.test((v.geometry as { module?: ModuleSpec } | null)?.module?.module_class ?? '')) ? { bays: [] } : {};
  if (open.length < ps.length) return {};
  const own = priceAt(v).price ?? 0;
  return { bays: ps.map((p, i) => ({
    w: Math.round(open[i].x1 - open[i].x0), h: Math.round(open[i].y1 - open[i].y0), role: BAY_ROLE[p.default_value as BayFitting],
    swap: Object.fromEntries(BAY_FITTINGS.map(([f]) => [BAY_ROLE[f], Math.round((priceAt(v, { [p.key]: f }).price ?? own) - own)])),
  })) };
}

/** The skirting a unit's module carries: its inset kick board or its PVC skirting, with its height and length (mm). */
function skirtingOf(ir: GeometryIR): { kind: 'inset' | 'pvc'; h_mm: number; w_mm: number; finish: 'carcass' | 'pvc' } | null {
  const p = ir.parts.find((x) => x.cut && /^(Plinth \/ kick board|Skirting \(PVC\))$/.test(x.cut.name));
  if (!p?.cut) return null;
  const pvc = /PVC/.test(p.cut.name);
  return { kind: pvc ? 'pvc' : 'inset', h_mm: Math.round(p.size[1]), w_mm: Math.round(p.size[0]), finish: pvc ? 'pvc' : 'carcass' };
}

async function unitRecord(b: Bundle, it: ManifestItem, derived?: string) {
  const v = b.version;
  const cost = await get<Costing>(`/api/versions/${v.id}/costing.json`).catch(() => null);
  const glb = await bytes(`/api/versions/${v.id}/model.glb?origin=bottom`);
  const ir = buildGeometry(v);
  if (!ir) throw new Error('no geometry to draw');
  const est = cost?.mrp ?? priceAt(v).price ?? 0;
  const icon = elevationSvg(ir, { colorFor: colorFor(v.slots), showDims: false });
  const slot = (k: string) => v.slots.find((s) => s.slot_key === k);
  const carcass = slot('carcass'), shutter = slot('shutter');
  const finishes = (s?: MaterialSlot) => [...new Set((s?.options ?? []).map((o) => finName.get(o.finish_code) ?? o.finish_code))];
  const hardware = (cost?.lines ?? []).filter((l) => l.group === 'Hardware' || l.group === 'Profile' || l.group === 'Glass')
    .map((l) => `${l.item}${l.unit === 'no.' || l.unit === 'piece' || l.unit === 'pair' ? ` x${l.qty}` : ''}`);
  const materials = [
    carcass && `Carcass: ${matName.get(carcass.substrate_code ?? '') ?? 'board'}${carcass.default_shade_code ? `, ${shadeName.get(carcass.default_shade_code)}` : ''}`,
    shutter && `Fronts: ${shutter.default_shade_code ? shadeName.get(shutter.default_shade_code) : 'finish to choose'}${finishes(shutter).length ? ` (${finishes(shutter).join(' / ')})` : ''}`,
    hardware.length && hardware.slice(0, 4).join(', '),
  ].filter(Boolean).join(' · ') || b.sku.name;
  const rec = {
    id: canvasId(b.sku), aliases: b.sku.aliases ?? [], catalogue: catalogueOf(b.sku.kind), ready_made: readyMade(b.sku.kind),
    sku_id: b.sku.id, version_id: v.id, code: b.sku.code, module: it.module_code, name: b.sku.name.replace(/\s*\([^)]*\)\s*$/, ''),
    // the plinth it stands on (a kitchen floor unit's puts its counter at 850 mm: core sizes.ts), so SpaceCraft cuts its carcass to it
    plinth_mm: (v.geometry as { module?: { skirt_mm?: number | null } } | null)?.module?.skirt_mm ?? null,
    // the skirting its module carries and is priced with (PD, 6 Nov 2026: skirting under every floor unit, in the module and
    // its price): an inset kick board between its sides in the carcass colour (Skirting Update CID), or PVC on its legs;
    // null for one that stands on none. SpaceCraft's cut list cuts this, not a board of its own
    skirting: skirtingOf(ir),
    room: it.room, group: it.group, role: it.role, ...(derived ? { role_from: derived } : {}),
    // the size of the model as it is built now (the GLB's own size); the version records it when last saved
    w_mm: Math.round(ir.bounds.w), d_mm: Math.round(ir.bounds.d), h_mm: Math.round(ir.bounds.h), mount_mm: it.mount_mm,
    // built open-topped to stand under a counter top (kitchen run, vanity granite with its basin, a TV unit's top)
    ...counterFields((v.geometry as { module?: ModuleSpec } | null)?.module),
    est_mrp: est, quoted: it.quoted_price, seen_in_quotes: it.seen_in_quotes, pricing_model: v.pricing_model,
    materials, unpriced: cost ? cost.gaps.length : 0,
    // everything the unit is priced on but the making and delivery, so SpaceCraft's BOM orders all of it (the materials
    // line names only the first four fittings): [group, item, qty, unit, rate key], and the shade codes of its carcass and
    // fronts as the catalogue builds it (18 Oct 2026)
    bom: (cost?.lines ?? []).filter((l) => l.group !== 'Fabrication' && l.group !== 'Delivery').map((l) => [l.group, l.item, Math.round(l.qty * 100) / 100, l.unit, l.rate_key]),
    shade_codes: { carcass: carcass?.default_shade_code ?? null, shutter: shutter?.default_shade_code ?? null },
    // its fittings by make and model (hinges, drawer systems, runners, lift-ups: core hardware.ts), each with its image in
    // the image library (media) when there is one, so the material deck shows the hinge it gets, not a kind of hinge
    fittings: v.hardware.filter((h) => h.model).map((h) => ({ component: h.component, make: MAKE_NAMES[h.hardware_code] ?? h.hardware_code,
      model: h.model, part_no: h.part_no ?? null, ref: modelRef(h) })),
    glass: ir.parts.some((p) => p.finish === 'glass' && !p.hidden),
    shutter_hex: shutter?.default_shade_code ? hex.get(shutter.default_shade_code) ?? null : null,
    sizes: await sizesOf(v, ir, est), finishes: cost ? await finishCosts(v, cost.mrp, cost.cost, b.sku) : null, cost: cost ? costOf(cost) : null,
    // the boards its zone and finish allow, each with its price and make cost (boards.json): SpaceCraft offers them on
    // the unit and prices it by the one chosen
    boards: cost ? await get<BoardCosts>(`/api/versions/${v.id}/boards.json`).then(slimBoards).catch(() => null) : null,
    ...(cost ? {} : { cost_basis: `no cut list in SKU Creator (${b.sku.kind === 'site' ? 'site work' : 'priced by its rate'}): its cost is read off its price` }),
    // a wardrobe's bays (PD, 21 Oct 2026: internals are part of the wardrobe, only a swap): each bay's width, what it
    // holds as it is priced, and what each fitting in its place adds or takes off (SpaceCraft prices a swap by it)
    ...baysOf(v, ir),
    icon, glb: glb.toString('base64'),
  };
  console.log(`${b.sku.code.padEnd(22)} ${String(v.width_mm).padStart(5)} wide  glb ${(glb.length / 1024).toFixed(0).padStart(4)} KB  est ₹${est}${it.quoted_price ? `  quoted ₹${it.quoted_price}` : ''}${derived ? `  (${it.role}: ${derived})` : ''}`);
  return rec;
}
for (const it of manifest.items) {
  const b = await liveBundle(it.sku_id);
  const v = b.version;
  // only live SKUs go to the canvas, at their published price; a discontinued one is retired (its version stays published)
  if (v.state !== 'published') { skipped.push(`${b.sku.code} (${v.state})`); continue; }
  if (b.sku.status === 'discontinued') { discontinuedInManifest.push({ b, it }); continue; }
  try { built.push(await unitRecord(b, it)); }
  catch (e) { notSent.set(b.sku.id, { code: b.sku.code, why: `could not be exported: ${(e as Error).message}` }); console.log(`${b.sku.code}: left out, ${(e as Error).message}`); }
}

// ---- every other live unit SKU Creator makes (made to measure or site work), so none waits on a line in starter.json
//      (PD, 17 Oct 2026: every catalogue item usable in SpaceCraft): its room, group and role from the starter unit it is
//      a variant of (the same category and module family: BLC2S-950-2 is BLC2S-950's), else from its category and code
//      (DERIVE). One that matches neither is not sent, and the coverage block says why.
interface SkuRow { id: string; code: string; name: string; kind: SkuKind; status: string; category_code: string; live_version_no: number | null; live_build?: { generator_key: string | null } | null; build?: { generator_key: string | null } | null }
// the live version's generator: the list sends the live build only when it isn't the latest version, else the latest is live
const liveGenerator = (r: { live_version_no: number | null; live_build?: { generator_key: string | null } | null; build?: { generator_key: string | null } | null }) =>
  r.live_version_no == null ? null : (r.live_build ?? r.build)?.generator_key ?? null;
const allSkus = await get<SkuRow[]>('/api/skus');
const liveRows = allSkus.filter((r) => r.status === 'current' && r.live_version_no != null && (!PINNED || PINNED.has(r.id)));
const family = (code: string) => code.toUpperCase().replace(/-\d{2,4}(-[A-Z0-9]+)*$/, '');
const famOf = new Map<string, ManifestItem>();
for (const it of manifest.items) { const r = allSkus.find((x) => x.id === it.sku_id); if (r) famOf.set(`${r.category_code}|${family(r.code)}`, it); }
const DERIVE: { cat: RegExp; code?: RegExp; name?: RegExp; room: string; group: string; role: string; mount: number }[] = [
  // the blind corners with the 450 mm door (Blind Corner 2026), live 20 Oct 2026: they take the roles of the ones they
  // replace, which are closed to new designs, so a fresh kitchen gets them
  { cat: /^kitchen/, code: /^GOLA-BBC1S-LEFT/, room: 'Kitchen', group: 'Base', role: 'golaCornerBlindL', mount: 0 },
  { cat: /^kitchen/, code: /^GOLA-BBC1S-RIGHT/, room: 'Kitchen', group: 'Base', role: 'golaCornerBlindR', mount: 0 },
  { cat: /^kitchen/, code: /^BBC1S-LEFT/, room: 'Kitchen', group: 'Base', role: 'kCornerBlindL', mount: 0 },
  { cat: /^kitchen/, code: /^BBC1S-RIGHT/, room: 'Kitchen', group: 'Base', role: 'kCornerBlindR', mount: 0 },
  // a loft box has its own sides and top (the loft to use away from walls): placed by the designer, not laid over a
  // wardrobe run as the frame lofts are, so it takes no closures
  { cat: /^loft/, code: /^LBL/, room: 'Bedroom', group: 'Wardrobe', role: 'loftBox', mount: 2100 },
  { cat: /^kitchen/, code: /^GOLA-B\d*S\d*DR/, room: 'Kitchen', group: 'Base', role: 'golaBaseShutterDrawer', mount: 0 },
  { cat: /^kitchen/, code: /^B\d*S\d*DR/, room: 'Kitchen', group: 'Base', role: 'kBaseShutterDrawer', mount: 0 },
  { cat: /^kitchen/, name: /drawers?,? handleless|handleless.*drawers?/i, room: 'Kitchen', group: 'Base', role: 'golaDrawer3', mount: 0 },
  { cat: /^kitchen/, name: /oven housing/i, room: 'Kitchen', group: 'Tall', role: 'kTallHandle', mount: 0 },
  { cat: /^kitchen/, code: /^T\d*B?DR/, room: 'Kitchen', group: 'Tall', role: 'kTallDrawers', mount: 0 },
  { cat: /^storage-other-modules\.pooja/, code: /DR/, room: 'Living', group: 'Puja', role: 'pujaDrawers', mount: 0 },
  { cat: /^storage-other-modules\.pooja/, room: 'Living', group: 'Puja', role: 'pujaBase', mount: 0 },
  { cat: /^storage-other-modules\.entertainment/, code: /^FE?O?S/, room: 'Living', group: 'TV unit', role: 'tvHanging', mount: 400 },
  { cat: /^storage-other-modules\.entertainment/, code: /^TVC-/, room: 'Living', group: 'TV unit', role: 'tvHanging', mount: 250 },   // the rounded-end console (17 Oct 2026)
  { cat: /^storage-other-modules/, code: /^T\d*W?A?GS/, room: 'Living', group: 'Display', role: 'livingTallGlass', mount: 0 },
  // the foyer boxes (PD, 2 Nov 2026): roles of their own, so a first design's shoe rack stays as it is until SpaceCraft
  // lays the foyer presets by their fit (SKU Creator docs/foyer-presets.md)
  { cat: /^storage-other-modules/, code: /^(FB-|F-B\d)/, room: 'Living', group: 'Foyer', role: 'foyerBox', mount: 0 },
  { cat: /^storage-other-modules/, code: /^FT\d*S/, room: 'Living', group: 'Foyer', role: 'foyerTall', mount: 0 },
  { cat: /^storage-other-modules/, code: /^SR\dFD/, room: 'Living', group: 'Foyer', role: 'foyerRack', mount: 0 },
  { cat: /^bedroom-wardrobe\.sliding/, room: 'Bedroom', group: 'Wardrobe', role: 'wardrobeSliding', mount: 0 },
  { cat: /^bedroom-wardrobe\.hinged/, name: /loft/i, room: 'Bedroom', group: 'Wardrobe', role: 'wardrobeLofted', mount: 0 },
  { cat: /^site-work\.partitions/, code: /^WGP/, room: 'Living', group: 'Partition', role: 'glassPartition', mount: 0 },
  { cat: /^site-work\.partitions/, room: 'Living', group: 'Partition', role: 'roomDivider', mount: 0 },
  { cat: /^site-work\.wall-panelling/, code: /^WP-BEADED-PANEL/, room: 'Living', group: 'TV unit', role: 'tvBackPanel', mount: 140 },   // the beaded TV backdrop (17 Oct 2026)
  { cat: /^site-work\.wall-panelling/, code: /DADO/, room: 'Walls', group: 'Wall panelling', role: 'dado', mount: 0 },
  { cat: /^site-work\.wall-panelling/, room: 'Walls', group: 'Wall panelling', role: 'wallTrim', mount: 0 },
  { cat: /^miscellaneous-hardware\.e3/, room: 'Walls', group: 'Wall panelling', role: 'flutedPanel', mount: 0 },
  { cat: /^site-work\.other/, name: /pelmet|curtain box/i, room: 'Walls', group: 'Curtains', role: 'pelmet', mount: 2250 },
];
// the ones another list carries (furniture, décor, curtains, internals, ceilings, surfaces, presets, appliances)
const UNIT_CAT = /^(kitchen|loft|bedroom-wardrobe(?!\.wardrobe-internals)|storage-other-modules|vanity|ceiling\.wall-panelling|miscellaneous-hardware\.(jaali|e3)|site-work)/;
for (const r of liveRows) {
  if (manifestBySku.has(r.id) || !['parametric', 'site'].includes(r.kind) || !UNIT_CAT.test(r.category_code) || liveGenerator(r) === PRESET_KEY) continue;
  if (/^appliances/.test(r.category_code)) continue;
  if (/^site-work\.electrical/.test(r.category_code)) continue;   // wiring goes out with the fixtures it is quoted with
  const sib = famOf.get(`${r.category_code}|${family(r.code)}`);
  const rule = sib ? null : DERIVE.find((d) => d.cat.test(r.category_code) && (!d.code || d.code.test(r.code)) && (!d.name || d.name.test(r.name)));
  if (!sib && !rule) { notSent.set(r.id, { code: r.code, why: `no SpaceCraft role for ${r.category_code} (${r.code})` }); continue; }
  const b = await liveBundle(r.id);
  if (b.version.state !== 'published') continue;
  if (b.sku.status === 'discontinued') continue;
  const it: ManifestItem = sib ? { ...sib, sku_id: r.id, sku_code: r.code, module_code: family(r.code), quoted_price: null, seen_in_quotes: 0 }
    : { sku_id: r.id, sku_code: r.code, module_code: family(r.code), room: rule!.room, group: rule!.group, role: rule!.role, mount_mm: rule!.mount, quoted_price: null, seen_in_quotes: 0 };
  try { built.push(await unitRecord(b, it, sib ? `a variant of ${sib.sku_code}` : `from its category and code`)); }
  catch (e) { notSent.set(r.id, { code: r.code, why: `could not be exported: ${(e as Error).message}` }); console.log(`${r.code}: left out, ${(e as Error).message}`); }
}

// Price: the SKU's published price and what it was confirmed against (publish:catalogue sets both)
const pairs: number[] = [];
let factor = 1;
for (const x of built) {
  const v = (await liveBundle(x.sku_id as string));
  const ev = v.version.evidence.find((e) => e.field_path === 'pricing');
  const fromQuote = v.references.find((r) => r.id === ev?.reference_id)?.source_path?.includes('quote-prices');
  const own = priceAt(v.version);
  x.price = own.price ?? 0;
  x.price_basis = fromQuote ? `HomeLane quote (Apr 2026 price version): ${ev?.locator ?? ''}`
    : v.version.pricing_model !== 'fixed' ? `at its default size, by its rate: ${own.basis}${ev?.locator ? ` (${ev.locator})` : ''}` : (ev?.locator ?? 'estimate');
  if (fromQuote) pairs.push((x.price as number) / (x.est_mrp as number));
  const full = (x.cost as { full: number } | undefined)?.full;
  if (POLICY && full && x.price) x.price_check = priceCheck(x.price as number, full, POLICY, RATES.gst_pct);
  const f = /x(\d+(\.\d+)?)/.exec(ev?.locator ?? ''); if (!fromQuote && f) factor = Number(f[1]);
}

// A ready-made piece's published price and the store product it was priced from (price:store sets both);
// drafts carry no price
// (a composite one, such as a HomeLane sofa priced by its fabric grade, at its defaults: its base and its default
// fabric's grade, as SKU Creator prices it; the store's own price for that fabric where it was read from the store)
const storePrice = (b: Bundle) => {
  if (b.version.state !== 'published') return { live: false, price: null, price_basis: null };
  const ev = b.version.evidence.find((e) => e.field_path === 'pricing');
  const said = (ev?.quote ?? ev?.locator ?? '').replace(/Rs /g, '₹');
  if (b.version.pricing_model && b.version.pricing_model !== 'fixed') {
    const own = priceAt(b.version);
    return { live: true, price: own.price, price_basis: own.price ? `at its defaults: ${own.basis}${said ? ` (${said})` : ''}` : said || null };
  }
  return { live: true, price: (b.version.pricing as { mrp?: number }).mrp ?? null, price_basis: said || null };
};

/** The model SpaceCraft draws: an uploaded GLB as it is, with its stated size and facing (SpaceCraft turns it by
 *  rot_y and fits it to the size), or the generator's geometry baked with its origin at the underside. */
async function modelOf(v: VersionFull): Promise<{ glb: Buffer; w_mm: number; d_mm: number; h_mm: number; rot_y: number; model: 'uploaded' | 'generated' } | null> {
  const up = v.geometry?.model;
  if (v.assets?.some((a) => a.role === 'model') && up) {
    const glb = await bytes(`/api/versions/${v.id}/model.glb`);
    const k = 1000 * (up.uniform_scale || 1);
    return { glb, w_mm: Math.round(v.width_mm ?? up.bbox_m.x * k), d_mm: Math.round(v.depth_mm ?? up.bbox_m.z * k), h_mm: Math.round(v.height_mm ?? up.bbox_m.y * k), rot_y: up.rot_y_deg ?? 0, model: 'uploaded' };
  }
  const ir = buildGeometry(v);
  if (!ir) return null;
  const glb = await bytes(`/api/versions/${v.id}/model.glb?origin=bottom`);
  return { glb, w_mm: Math.round(ir.bounds.w), d_mm: Math.round(ir.bounds.d), h_mm: Math.round(ir.bounds.h), rot_y: 0, model: 'generated' };
}
const noModel: string[] = [];
const canvasModel = (m: NonNullable<Awaited<ReturnType<typeof modelOf>>>) => ({ w_mm: m.w_mm, d_mm: m.d_mm, h_mm: m.h_mm, rot_y: m.rot_y, model: m.model, glb: m.glb.toString('base64') });
const slug = (code: string) => code.toLowerCase().replace(/[^a-z0-9]+/g, '_');

/** The room a prop dresses: as its placement says, else from how it mounts and what it is. */
function zoneOf(b: Bundle): PropZone {
  const z = (b.version.placement as { zone?: string } | null)?.zone;
  if (z && (PROP_ZONES as string[]).includes(z)) return z as PropZone;
  if (b.version.mount === 'wall') return 'wall';
  const n = b.sku.name.toLowerCase();
  return /kitchen|kettle|spice|canister|chopping|fruit|herb|utensil|jar/.test(n) ? 'kitchen'
    : /soap|towel|bath|toothbrush/.test(n) ? 'bath' : /bedside|pillow|throw|alarm/.test(n) ? 'bedroom' : 'living';
}

// Electrical fixtures (catalogues/fixtures-*.json: an AC, ceiling fans, wall lights) go out as fixtures, below, not as
// furniture or appliances
interface FixtureItem { code: string; role: string; type: string; brand: string; mount_mm: number; mount_basis: string; wiring_code?: string; assumed?: Record<string, string> }
const fixtureItems: FixtureItem[] = fs.readdirSync(path.dirname(manifestPath)).filter((n) => /^fixtures-.*\.json$/.test(n))
  .flatMap((f) => (JSON.parse(fs.readFileSync(path.join(path.dirname(manifestPath), f), 'utf8')) as { items: FixtureItem[] }).items);
const fixtureCodes = new Set(fixtureItems.map((it) => it.code));

// A staircase (stair.prop@1, PD 2 Nov 2026): its layout at every floor-to-floor height a home's stair is made for (core
// stairVariants), each with its treads and landings, the cutout the floor above takes and that cutout's edges (against
// the wall, open for a guard rail, or where you step off), so the canvas draws it to its home's floors. Climbing left is
// the same mirrored in x.
function stairOf(v: VersionFull): Record<string, unknown> {
  if (v.generator_key !== STAIR_KEY) return {};
  const p = Object.fromEntries(v.parameters.map((q) => [q.key, q.default_value]));
  const o = { shape: String(p.shape) as StairShape, width_mm: Number(p.width_mm), tread_mm: Number(p.tread_mm) };
  return { stair: { ...o, spec: STAIR_SPEC, variants: stairVariants(o).map(({ shape: _s, turn: _t, width_mm: _w, tread_mm: _d, ...rest }) => rest) } };
}

// Styling props for staging rooms; a prop priced from the store is live, but props stay out of quotes
const propsPath = path.join(path.dirname(manifestPath), 'props.json');
const props: Record<string, unknown>[] = [];
const listedIds = new Set<string>();
if (fs.existsSync(propsPath)) {
  for (const it of (JSON.parse(fs.readFileSync(propsPath, 'utf8')) as { items: { sku_id: string; prop: string; zone: string; name: string }[] }).items) {
    listedIds.add(it.sku_id);
    const b = await liveBundle(it.sku_id);
    if ((b.version.state as string) === 'withheld') continue;
    const m = await modelOf(b.version);
    if (!m) { noModel.push(b.sku.code); continue; }
    props.push({ id: `prop_${it.prop}`, catalogue: catalogueOf(b.sku.kind), ready_made: readyMade(b.sku.kind), sku_id: b.sku.id, version_id: b.version.id, code: b.sku.code, prop: it.prop, zone: it.zone, name: it.name, ...storePrice(b), ...canvasModel(m), ...stairOf(b.version) });
  }
}
// Modern loose furniture (furniture.modern@1): beds, TVs, sofas, tables, dining sets; the canvas swaps these in for its demo models
const furniturePath = path.join(path.dirname(manifestPath), 'furniture.json');
const furniture: Record<string, unknown>[] = [];
if (fs.existsSync(furniturePath)) {
  for (const it of (JSON.parse(fs.readFileSync(furniturePath, 'utf8')) as { items: { sku_id: string; piece: string; role: string; name: string; category: string }[] }).items) {
    listedIds.add(it.sku_id);
    const b = await liveBundle(it.sku_id);
    // never published: closed to new designs, kept for the designs that already have it (a design used the breakfast
    // island while it was still a draft; nothing a booked home uses is taken away: PD, 17 Oct 2026)
    const draft = b.version.state !== 'published';
    if (draft) skipped.push(`${b.sku.code} (${b.version.state}, kept closed)`);
    const m = await modelOf(b.version);
    if (!m) { noModel.push(b.sku.code); continue; }
    const params = Object.fromEntries(b.version.parameters.map((p) => [p.key, p.default_value]));
    furniture.push({ id: `hlf_${it.piece}`, catalogue: catalogueOf(b.sku.kind), ready_made: readyMade(b.sku.kind), role: it.role, sku_id: b.sku.id, version_id: b.version.id, code: b.sku.code, name: b.sku.name, category: it.category, params, ...storePrice(b), ...canvasModel(m),
      ...(draft ? { closed: true, closed_because: 'not published in SKU Creator: kept for the designs that already have it, never offered for a new one' } : {}) });
  }
}
// Every other approved ready-made SKU under Loose furniture (the ones people add, with a model of their own or a
// generator): Décor as a prop in the room its placement names, the rest as furniture by category
// (curtains and blinds are made to measure, under Décor: they go out as furnishings, below)
const looseRows = allSkus
  .filter((r) => r.kind === 'fixed' && r.status === 'current' && r.live_version_no != null && !listedIds.has(r.id) && !fixtureCodes.has(r.code)
    && (r.category_code === 'furniture' || r.category_code.startsWith('furniture.')));
let addedProps = 0, addedFurniture = 0;
for (const r of looseRows) {
  const b = await liveBundle(r.id);
  if (b.version.state !== 'published') continue;
  const m = await modelOf(b.version);
  if (!m) { noModel.push(b.sku.code); continue; }
  const name = b.sku.name.replace(/\s*\([^)]*\)\s*$/, '');
  if (r.category_code === 'furniture.decor') {
    props.push({ id: `prop_${slug(b.sku.code)}`, catalogue: catalogueOf(b.sku.kind), ready_made: readyMade(b.sku.kind), sku_id: b.sku.id, version_id: b.version.id, code: b.sku.code, prop: null, zone: zoneOf(b), name, ...storePrice(b), ...canvasModel(m) });
    addedProps++;
  } else {
    const params = Object.fromEntries(b.version.parameters.map((p) => [p.key, p.default_value]));
    furniture.push({ id: `hlf_${slug(b.sku.code)}`, catalogue: catalogueOf(b.sku.kind), ready_made: readyMade(b.sku.kind), role: null, sku_id: b.sku.id, version_id: b.version.id, code: b.sku.code, name, category: r.category_code, params, ...storePrice(b), ...canvasModel(m) });
    addedFurniture++;
  }
}
console.log(`${props.length} styling props (${addedProps} beyond props.json), ${furniture.length} furniture pieces (${addedFurniture} beyond furniture.json), ${furniture.filter((f) => f.live).length} priced${props.concat(furniture).some((x) => x.model === 'uploaded') ? `; uploaded models: ${props.concat(furniture).filter((x) => x.model === 'uploaded').map((x) => x.code).join(', ')}` : ''}`);
if (noModel.length) console.log(`no model or generator, left out: ${noModel.join(', ')}`);
// Nucleus surfaces (live only): paints with their shades, wallpapers with their pattern; priced per sq ft
const surfacesPath = path.join(path.dirname(manifestPath), 'surfaces.json');
const surfaces: Record<string, unknown>[] = [];
if (fs.existsSync(surfacesPath)) {
  for (const it of (JSON.parse(fs.readFileSync(surfacesPath, 'utf8')) as { items: { sku_id?: string; role: string; params: Record<string, string> }[] }).items) {
    if (!it.sku_id || !['paint', 'wallpaper'].includes(it.role)) continue;
    const b = await liveBundle(it.sku_id);
    if (b.version.state !== 'published') continue;
    const slot = b.version.slots.find((sl) => sl.slot_key === 'surface');
    const shades = (slot?.options ?? []).map((o) => ({ code: o.shade_code, name: shadeName.get(o.shade_code ?? '') ?? o.shade_code, hex: hex.get(o.shade_code ?? '') ?? '#dddddd' }));
    surfaces.push({ id: `hls_${b.sku.code.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`, catalogue: catalogueOf(b.sku.kind), ready_made: readyMade(b.sku.kind), role: it.role, sku_id: b.sku.id, code: b.sku.code, name: b.sku.name,
      rate_per_sqft: (b.version.pricing as { rate_per_sqft?: number }).rate_per_sqft ?? null, pattern: it.params.pattern ?? 'plain', accent: it.params.accent ?? null,
      shades, default_shade: slot?.default_shade_code ?? null, hex: hex.get(slot?.default_shade_code ?? '') ?? null });
  }
  console.log(`${surfaces.length} surfaces (paint and wallpaper)`);
}
// Ready-made appliances (catalogues/fridges-*.json): live ones only, each with its role (fridge1D, fridge2D,
// fridgeSxS, fridge4D ...), the size its source states, its store price and its model
const appliances: Record<string, unknown>[] = [];
const byCode = new Map((await get<{ id: string; code: string }[]>('/api/skus')).map((r) => [r.code, r.id]));
for (const f of fs.readdirSync(path.dirname(manifestPath)).filter((n) => /^(fridges|kitchen-appliances)-.*\.json$/.test(n))) {
  for (const it of (JSON.parse(fs.readFileSync(path.join(path.dirname(manifestPath), f), 'utf8')) as { items: { code: string; role: string; type: string; brand: string }[] }).items) {
    const id = byCode.get(it.code);
    if (!id) continue;
    const b = await liveBundle(id);
    if (b.version.state !== 'published') { skipped.push(`${it.code} (${b.version.state})`); continue; }
    const glb = await bytes(`/api/versions/${b.version.id}/model.glb?origin=bottom`);
    appliances.push({ id: `hla_${it.code.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`, catalogue: catalogueOf(b.sku.kind), ready_made: readyMade(b.sku.kind), role: it.role, type: it.type, brand: it.brand,
      sku_id: b.sku.id, version_id: b.version.id, code: b.sku.code, name: b.sku.name, ...storePrice(b),
      w_mm: b.version.width_mm, d_mm: b.version.depth_mm, h_mm: b.version.height_mm, glb: glb.toString('base64') });
  }
}
// and every other live appliance no appliance file lists, its role from its category
// (PD, 20 Oct 2026: every live SKU usable in SpaceCraft, the store's appliances too): each kind its role (one id a role in
// SpaceCraft), the room the finder files it under, and for one that hangs or stands on the counter the height it goes at
// (mount_mm, its underside off the floor). Those heights are where SpaceCraft puts it first, the designer moves it.
const APL_ROLE: Record<string, (name: string) => { role: string; room: string; mount_mm?: number }> = {
  'appliances.refrigerators': () => ({ role: 'fridge2D', room: 'Kitchen' }), 'appliances.hobs': () => ({ role: 'hob3', room: 'Kitchen' }),
  'appliances.chimneys': () => ({ role: 'chimneyCurved90', room: 'Kitchen' }), 'appliances.built-in-ovens': () => ({ role: 'ovenBuiltIn2', room: 'Kitchen' }),
  'appliances.microwaves': () => ({ role: 'microwaveBuiltIn2', room: 'Kitchen' }),
  'appliances.sinks': (n) => ({ role: /double|2 bowl|two bowl/i.test(n) ? 'sinkDouble' : 'sinkSingle', room: 'Kitchen' }),
  'appliances.dishwashers': (n) => ({ role: /built.?in|integrated|semi.?integrated/i.test(n) ? 'dishwasherBuiltIn' : 'dishwasherFree', room: 'Kitchen' }),
  'appliances.washing-machines': (n) => ({ role: /top.?load/i.test(n) ? 'washerTopLoad' : 'washerFrontLoad', room: 'Utility' }),
  'appliances.water-purifiers': () => ({ role: 'waterPurifier', room: 'Kitchen', mount_mm: 1200 }),
  'appliances.geysers': () => ({ role: 'geyser', room: 'Bathroom', mount_mm: 1800 }),
  'appliances.televisions': () => ({ role: 'tvWall', room: 'Living', mount_mm: 900 }),
  'appliances.small': () => ({ role: 'smallAppliance', room: 'Kitchen', mount_mm: 900 }),
};
// SpaceCraft takes the last appliance of a role as that role's (HL_APPLIANCES, HL_APPLIANCE_UNIT): the ones above, chosen
// for their role (the hob, chimney and fridge a first design uses), go after these, so a store chimney never takes the
// curated chimney's place (20 Oct 2026: four reference designs had swapped theirs)
const fromCategory: Record<string, unknown>[] = [];
for (const r of liveRows.filter((x) => x.kind === 'fixed' && /^appliances\./.test(x.category_code) && !fixtureCodes.has(x.code) && !appliances.some((a) => a.sku_id === x.id))) {
  const place = APL_ROLE[r.category_code]?.(r.name);
  if (!place) { notSent.set(r.id, { code: r.code, why: `no SpaceCraft role for ${r.category_code}` }); continue; }
  const role = place.role;
  const b = await liveBundle(r.id);
  if (b.version.state !== 'published' || b.sku.status === 'discontinued') continue;
  const glb = await bytes(`/api/versions/${b.version.id}/model.glb?origin=bottom`).catch(() => null);
  if (!glb) { notSent.set(r.id, { code: r.code, why: 'no model to draw' }); continue; }
  fromCategory.push({ id: `hla_${slug(r.code)}`, catalogue: catalogueOf(b.sku.kind), ready_made: readyMade(b.sku.kind), role, role_from: 'its category', room: place.room, ...(place.mount_mm ? { mount_mm: place.mount_mm } : {}),
    type: r.category_code.replace(/^appliances\./, ''), brand: (b.sku as { brand?: string | null }).brand || b.sku.name.split(' ')[0],
    sku_id: b.sku.id, version_id: b.version.id, code: b.sku.code, name: b.sku.name, ...storePrice(b),
    w_mm: b.version.width_mm, d_mm: b.version.depth_mm, h_mm: b.version.height_mm, glb: glb.toString('base64') });
}
appliances.unshift(...fromCategory);
console.log(`${appliances.length} appliances in ${new Set(appliances.map((a) => a.role)).size} roles (${fromCategory.length} by their category)`);

// Electrical fixtures (PD, 17 Oct 2026: an AC, ceiling fans and wall lights from the HomeLane Store, "add that in the
// floor plans"): live ones only, each with its role (acSplit, ceilingFan, wallLight), how it mounts and where (mount_mm:
// a wall fixture's underside off the floor, a fan's drop below the ceiling; usual practice, as mount_basis says), its
// stated size (the sizes no page states named in assumed), its store price, the wiring service quoted with it
// (wiring_code) and its model and picture as files beside the catalogue (data/models, data/thumbs), as loose furniture's
const fixtures: Record<string, unknown>[] = [];
for (const it of fixtureItems) {
  const id = byCode.get(it.code);
  if (!id) continue;
  const b = await liveBundle(id);
  if (b.version.state !== 'published' || b.sku.status === 'discontinued') { skipped.push(`${it.code} (${b.version.state})`); continue; }
  const m = await modelOf(b.version);
  if (!m) { notSent.set(id, { code: it.code, why: 'no model to draw' }); continue; }
  const params = Object.fromEntries(b.version.parameters.map((p) => [p.key, p.default_value]));
  fixtures.push({ id: `hlx_${slug(it.code)}`, catalogue: catalogueOf(b.sku.kind), ready_made: readyMade(b.sku.kind), room: 'Any', group: 'Electrical', role: it.role, type: it.type, brand: it.brand, fixture: params.fixture ?? null,
    sku_id: b.sku.id, version_id: b.version.id, code: b.sku.code, name: b.sku.name, ...storePrice(b),
    mount: b.version.mount, mount_mm: it.mount_mm, mount_basis: it.mount_basis, assumed: Object.keys(it.assumed ?? {}), wiring_code: it.wiring_code ?? null,
    ...canvasModel(m), w_mm: b.version.width_mm, d_mm: b.version.depth_mm, h_mm: b.version.height_mm });
}
// the wiring a fixture is quoted with (catalogues/electrical-*.json, HomeLane Store electrical services): its rate per
// point, the fixture roles that name it, and what it includes and leaves out (its notes)
const wiring: Record<string, unknown>[] = [];
for (const f of fs.readdirSync(path.dirname(manifestPath)).filter((n) => /^electrical-.*\.json$/.test(n))) {
  for (const it of (JSON.parse(fs.readFileSync(path.join(path.dirname(manifestPath), f), 'utf8')) as { items: { code: string; role: string }[] }).items) {
    const id = byCode.get(it.code);
    if (!id) continue;
    const b = await liveBundle(id);
    if (b.version.state !== 'published' || b.sku.status === 'discontinued') { skipped.push(`${it.code} (${b.version.state})`); continue; }
    const p = storePrice(b);
    wiring.push({ id: `hlw_${slug(it.code)}`, catalogue: catalogueOf(b.sku.kind), ready_made: readyMade(b.sku.kind), room: 'Any', group: 'Electrical', role: it.role, sku_id: b.sku.id, version_id: b.version.id, code: b.sku.code, name: b.sku.name,
      ...p, rate: p.price, unit: 'point', goes_with: [...new Set(fixtureItems.filter((x) => x.wiring_code === it.code).map((x) => x.role))], notes: b.version.notes ?? null });
  }
}
console.log(`${fixtures.length} electrical fixtures${fixtures.length ? ` (${fixtures.map((x) => x.role).join(', ')})` : ''}, ${wiring.length} wiring services`);

// ---- made to measure for the room it goes in (PD, 17 Oct 2026: site work, curtains and wardrobe internals through to
//      SpaceCraft): each with its price across the sizes it is made at, from its own generator and pricing (priceAt),
//      so SpaceCraft prices it at the window, bay or room it is made for without a formula of its own. A value between two
//      sampled sizes takes the next one up (a curtain's panels come in whole numbers).
const param = (v: VersionFull, k: string) => v.parameters.find((p) => p.key === k);
const pnum = (v: VersionFull, k: string, d = 0) => Number(param(v, k)?.default_value ?? d);
const stepsOf = (v: VersionFull, k: string, step: number, lo?: number, hi?: number) => {
  const p = param(v, k), a = Math.max(lo ?? -Infinity, Number(p?.min_value ?? lo ?? 0)), b = Math.min(hi ?? Infinity, Number(p?.max_value ?? hi ?? 0));
  const out: number[] = []; for (let x = Math.ceil(a / step) * step; x <= b + 1e-6; x += step) out.push(x); return out;
};
const defaults = (v: VersionFull) => Object.fromEntries(v.parameters.map((p) => [p.key, p.default_value]));
// curtains and blinds (Décor, generator furnishing.curtain@1): its price across widths at its default drop; a blind or a
// curtain priced by the sq ft scales with the drop too (per_area), a panel curtain does not
const furnishings: Record<string, unknown>[] = [];
for (const r of liveRows.filter((x) => x.kind === 'parametric' && x.category_code === 'furniture.decor')) {
  const b = await liveBundle(r.id);
  if (b.version.state !== 'published' || b.sku.status === 'discontinued') continue;
  const v = b.version, d = defaults(v) as Params;
  if (!param(v, 'width_mm') || !param(v, 'drop_mm')) { notSent.set(r.id, { code: r.code, why: 'a décor piece with no width and drop to make it to' }); continue; }
  const style = String(d.style ?? 'eyelet'), blind = /roller|roman|blind/.test(style) || /^BLD/.test(r.code), fabric = String(d.fabric ?? 'plain');
  const at = stepsOf(v, 'width_mm', 75).map((w) => [w, priceAt(v, { width_mm: w }).price]).filter((x) => x[1] != null);
  const own = priceAt(v);
  // its fabric designs (add-fabrics: geometry.fabrics), the first its own: each its colour (a pattern's ground and print),
  // its price per panel and price_k, that over the SKU's own (it scales at[] and price exactly: a curtain is priced by
  // the panel); its swatch is written to data/finishes below
  // (price_k: a design over its own, the first, by their store panel prices: the price rule prices its own fabric)
  const designs = (v.geometry as { fabrics?: { id: string; name: string; colour: string; accent?: string; pattern: string; panel_price: number; url: string; photo_ref: string }[] } | null)?.fabrics ?? [];
  const ownPanel = designs[0]?.panel_price ?? null;
  const fabrics = designs
    .map((f) => ({ id: f.id, name: f.name, colour: f.colour, accent: f.accent ?? null, pattern: f.pattern, panel_price: f.panel_price,
      price_k: ownPanel ? Math.round((f.panel_price / ownPanel) * 10000) / 10000 : null, url: f.url, photo_key: b.references.find((r) => r.id === f.photo_ref)?.storage_key ?? null }));
  // its price at each width and drop (the price rule: fabric by the metre grows with the drop, the rod with the width)
  const drops = stepsOf(v, 'drop_mm', 150), widths = stepsOf(v, 'width_mm', 75);
  const grid = drops.map((dmm) => widths.map((w) => priceAt(v, { width_mm: w, drop_mm: dmm }).price ?? 0));
  const rr = ruleOf.get(r.id);
  furnishings.push({ id: `hlc_${slug(b.sku.code)}`, catalogue: catalogueOf(b.sku.kind), ready_made: readyMade(b.sku.kind), sku_id: b.sku.id, version_id: v.id, code: b.sku.code, name: b.sku.name.replace(/\s*\([^)]*\)\s*$/, ''),
    room: 'Walls', group: 'Curtains', role: blind ? (style === 'roman' ? 'blindRoman' : 'blindRoller') : fabric === 'sheer' ? 'curtainSheer' : fabric === 'blackout' ? 'curtainBlackout' : 'curtain',
    kind: blind ? 'blind' : 'curtain', style, fabric, color: d.fabric_color ?? null, fullness: d.fullness ?? null, panel_mm: d.panel_width_mm ?? null,
    w_mm: pnum(v, 'width_mm'), drop_mm: pnum(v, 'drop_mm'), w_range: [Number(param(v, 'width_mm')?.min_value), Number(param(v, 'width_mm')?.max_value)],
    // how it hangs (the canvas draws it so): a rod with finials, a track, or a track behind a curtain box
    header: blind ? null : String(d.header ?? 'rod'),
    pricing_model: v.pricing_model, by_drop: true, at, drops, widths, grid, price: own.price, price_basis: `at ${pnum(v, 'width_mm')} x ${pnum(v, 'drop_mm')} mm: ${own.basis}`,
    cost: rr?.full ?? null, cost_basis: rr?.full ? 'the price rule: fabric, stitching, rod or track and fitting at market rates' : 'no cost inputs', fabrics: fabrics.length ? fabrics : null });
}
// wardrobe internals (hosted in a wardrobe's bay): its price across bay widths and heights, and what it costs us across
// widths at its default height (its cut list at market rates). SpaceCraft breaks a wardrobe's price into them (PD: the
// wardrobe's price takes them in), so they show inside the wardrobe and add nothing on top.
const internals: Record<string, unknown>[] = [];
for (const r of liveRows.filter((x) => x.kind === 'hosted' && x.category_code === 'bedroom-wardrobe.wardrobe-internals')) {
  const b = await liveBundle(r.id);
  if (b.version.state !== 'published' || b.sku.status === 'discontinued') continue;
  const v = b.version, ws = stepsOf(v, 'bay_w_mm', 50), hs = stepsOf(v, 'bay_h_mm', 150), h0 = pnum(v, 'bay_h_mm', 2064);
  const grid = hs.map((h) => ws.map((w) => priceAt(v, { bay_w_mm: w, bay_h_mm: h }).price ?? 0));
  const costAt: [number, number, number][] = [];
  for (const w of stepsOf(v, 'bay_w_mm', 150)) { const c = await get<Costing>(`/api/versions/${v.id}/costing.json?bay_w_mm=${w}`).catch(() => null); if (c) costAt.push([w, Math.round(c.cost), c.gaps.length]); }
  const own = priceAt(v), c0 = await get<Costing>(`/api/versions/${v.id}/costing.json`).catch(() => null);
  const kind = /DRW/.test(r.code) ? 'drawers' : /LNG/.test(r.code) ? 'longHang' : /HNG/.test(r.code) ? 'hanging' : 'shelves';
  internals.push({ id: `hli_${slug(b.sku.code)}`, catalogue: catalogueOf(b.sku.kind), ready_made: readyMade(b.sku.kind), sku_id: b.sku.id, version_id: v.id, code: b.sku.code, name: b.sku.name.replace(/\s*\([^)]*\)\s*$/, '').replace(/^Wardrobe internal:\s*/i, ''),
    room: 'Bedroom', group: 'Wardrobe internals', role: kind, kind, params: defaults(v),
    bay: { w: ws, h: hs, h0 }, grid, price: own.price, price_basis: `at a ${pnum(v, 'bay_w_mm')} x ${h0} mm bay: ${own.basis} (SKU Creator's internals rates are illustrative samples)`,
    cost: c0 ? costOf(c0) : null, cost_at: costAt });
}
// false ceilings (hosted by a room, generator ceiling.falseCeiling@1): its price across room widths and depths (the
// band, the cove and the downlights it lays in that room)
const ceilings: Record<string, unknown>[] = [];
for (const r of liveRows.filter((x) => x.kind === 'hosted' && /^ceiling\.false-ceiling/.test(x.category_code))) {
  const b = await liveBundle(r.id);
  if (b.version.state !== 'published' || b.sku.status === 'discontinued') continue;
  const v = b.version, ws = stepsOf(v, 'room_w_mm', 250), ds = stepsOf(v, 'room_d_mm', 250);
  const grid = ds.map((dd) => ws.map((w) => priceAt(v, { room_w_mm: w, room_d_mm: dd }).price ?? 0));
  const own = priceAt(v), dflt = defaults(v);
  ceilings.push({ id: `hlfc_${slug(b.sku.code)}`, catalogue: catalogueOf(b.sku.kind), ready_made: readyMade(b.sku.kind), sku_id: b.sku.id, version_id: v.id, code: b.sku.code, name: b.sku.name.replace(/\s*\([^)]*\)\s*$/, ''),
    room: 'Ceiling', group: 'False ceiling', role: dflt.cove ? 'falseCeilingCove' : 'falseCeiling', layout: dflt.layout ?? null, band_mm: dflt.band_mm ?? null, drop_mm: dflt.drop_mm ?? null, cove: !!dflt.cove, downlights: !!dflt.downlights,
    // a two-step ceiling's inner step, a round cove's circle (0: as wide as the band allows); 17 Oct 2026
    step_mm: dflt.layout === 'stepped' ? dflt.step_mm ?? null : null, step_drop_mm: dflt.layout === 'stepped' ? dflt.step_drop_mm ?? null : null, round_d_mm: dflt.layout === 'round' ? dflt.round_d_mm ?? 0 : null,
    room_w: ws, room_d: ds, grid, price: own.price, price_basis: `in a ${pnum(v, 'room_w_mm')} x ${pnum(v, 'room_d_mm')} mm room: ${own.basis}`, cost: null, cost_basis: 'site work: no cut list in SKU Creator' });
}
// the plain peripheral band first, the one a room takes when none is chosen (SpaceCraft once priced every room at the
// first in the list), then by layout; 17 Oct 2026
const LAYOUT_ORDER = ['peripheral', 'full', 'island', 'stepped', 'round'];
ceilings.sort((x, y) => (LAYOUT_ORDER.indexOf(String(x.layout)) + 1 || 99) - (LAYOUT_ORDER.indexOf(String(y.layout)) + 1 || 99) || String(x.code).localeCompare(String(y.code)));
// surfaces no surfaces.json line names (lacquered glass wall panelling): live ones, by the sq ft
for (const r of liveRows.filter((x) => x.kind === 'surface' && !surfaces.some((s) => s.sku_id === x.id))) {
  const b = await liveBundle(r.id);
  if (b.version.state !== 'published' || b.sku.status === 'discontinued') continue;
  const slot = b.version.slots.find((sl) => sl.slot_key === 'surface'), rate = (b.version.pricing as { rate_per_sqft?: number }).rate_per_sqft ?? null;
  const role = /glass/i.test(r.code + r.name) ? 'glassPanel' : /^surfaces\.paint/.test(r.category_code) ? 'paint' : /^surfaces\.wallpaper/.test(r.category_code) ? 'wallpaper' : 'surface';
  surfaces.push({ id: `hls_${slug(b.sku.code)}`, catalogue: catalogueOf(b.sku.kind), ready_made: readyMade(b.sku.kind), role, sku_id: b.sku.id, code: b.sku.code, name: b.sku.name, rate_per_sqft: rate,
    pattern: 'plain', accent: null, shades: (slot?.options ?? []).map((o) => ({ code: o.shade_code, name: shadeName.get(o.shade_code ?? '') ?? o.shade_code, hex: hex.get(o.shade_code ?? '') ?? '#dddddd' })),
    default_shade: slot?.default_shade_code ?? null, hex: hex.get(slot?.default_shade_code ?? '') ?? null });
}
console.log(`${furnishings.length} curtains and blinds, ${internals.length} wardrobe internals, ${ceilings.length} false ceilings, ${surfaces.length} surfaces in all`);
if (skipped.length) console.log(`not live, left out: ${skipped.join(', ')}`);

// Presets (live SKUs put together, generator preset.assembly@1): every live one, as one unit with its own model and
// price (the sum of its parts), its room and canvas role, and where each part sits in it (mm, x from its centre,
// y from the floor) so the canvas can lay a counter top over the parts that take one. A preset made to fit a wall (the
// foyer presets, PD 2 Nov 2026) carries its fit: the parts that repeat, by their index, at which widths, how many, and
// how the parts over them follow (core fitPreset lays it out)
const presetRows = (await get<{ id: string; code: string; status: string; live_version_no: number | null; live_build?: { generator_key: string | null } | null; build?: { generator_key: string | null } | null }[]>('/api/skus'))
  .filter((r) => r.status === 'current' && r.live_version_no != null && liveGenerator(r) === PRESET_KEY && (!PINNED || PINNED.has(r.id)));
for (const r of presetRows) {
  const b = await liveBundle(r.id);
  const v = b.version;
  const spec = v.geometry?.preset;
  if (!spec) continue;
  const ir = buildGeometry(v)!;
  const glb = await bytes(`/api/versions/${v.id}/model.glb?origin=bottom`);
  const shutter = v.slots.find((s) => s.slot_key === 'shutter');
  const placed = arrangePreset(spec);
  const parts = placed.map((pc) => ({
    index: pc.index, code: pc.c.code, label: partLabel(spec, pc.index), name: pc.c.name.replace(/\s*\([^)]*\)\s*$/, ''), version: pc.c.version_no, price: pc.c.price,
    min: pc.min.map(Math.round), max: pc.max.map(Math.round),
    ...counterFields((pc.c.build.geometry as { module?: ModuleSpec } | null)?.module),
  }));
  built.push({
    id: `hlp_${b.sku.code.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`, catalogue: catalogueOf(b.sku.kind), ready_made: readyMade(b.sku.kind), preset: true,
    sku_id: b.sku.id, version_id: v.id, code: b.sku.code, module: 'Preset', name: b.sku.name,
    room: spec.room ?? 'Living', group: 'Preset', role: spec.role ?? 'preset',
    w_mm: Math.round(ir.bounds.w), d_mm: Math.round(ir.bounds.d), h_mm: Math.round(ir.bounds.h), mount_mm: 0,
    price: (v.pricing as { mrp?: number }).mrp ?? 0, price_basis: `sum of its parts: ${parts.map((p) => `${p.label} ₹${(p.price ?? 0).toLocaleString('en-IN')}`).join(' + ')}`,
    materials: `Preset of ${parts.length}: ${parts.map((p) => `${p.label} (${p.name})`).join(' + ')}${shutter?.default_shade_code ? ` · Fronts: ${shadeName.get(shutter.default_shade_code) ?? shutter.default_shade_code}` : ''}`,
    parts, ...(spec.fit ? { fit: spec.fit } : {}), unpriced: 0, glass: ir.parts.some((p) => p.finish === 'glass' && !p.hidden),
    shutter_hex: shutter?.default_shade_code ? hex.get(shutter.default_shade_code) ?? null : null,
    icon: elevationSvg(ir, { colorFor: colorFor(v.slots), showDims: false }), glb: glb.toString('base64'),
  });
  console.log(`${b.sku.code.padEnd(22)} preset of ${parts.length}  glb ${(glb.length / 1024).toFixed(0).padStart(4)} KB  ₹${(v.pricing as { mrp?: number }).mrp ?? 0}`);
}

// Kitchen styles (approved only): which shade goes where, with its colour and finish, and the design it comes from
const styleSet = await get<{ styles: KitchenStyle[]; shades: Record<string, StyleShade> }>('/api/kitchen-styles?status=approved');
const kitchen_styles = styleSet.styles.filter((st) => (st.room ?? 'kitchen') === 'kitchen').map((st) => canvasStyle(st, styleSet.shades, RATES));
const wardrobe_styles = styleSet.styles.filter((st) => st.room === 'wardrobe').map((st) => canvasStyle(st, styleSet.shades, RATES));
const tv_styles = styleSet.styles.filter((st) => st.room === 'tv').map((st) => canvasStyle(st, styleSet.shades, RATES));
console.log(`${kitchen_styles.length} kitchen styles, ${wardrobe_styles.length} wardrobe styles, ${tv_styles.length} TV unit styles`);

// ---- switched off in SKU Creator's catalogue: still made and quoted for the designs that have them, never offered for a new one
// - a SKU closed to new designs (its own switch, or an input it can't do without): SpaceCraft leaves it out of the Add
//   panel, the swaps and fresh designs;
// - a style with a shade (or the sheet shade it is) or a finish family switched off: not offered or picked for a brief;
// - a unit's finish families switched off (closed_finishes): not offered as its fronts.
const closed = new Map((await get<{ code: string; because: string | null }[]>('/api/control/closed').catch(() => [])).map((c) => [c.code, c.because]));
for (const x of [...built, ...furniture, ...appliances, ...fixtures, ...wiring, ...props, ...furnishings, ...internals, ...ceilings]) if (closed.has(x.code as string)) Object.assign(x, { closed: true, closed_because: closed.get(x.code as string) ?? null });
const offInputs = new Map((await get<{ ref: string; state: string; label: string }[]>('/api/control/closed-inputs').catch(() => [])).map((c) => [c.ref, c]));
const sheetOf = new Map((await get<{ shades: { code: string; sheet_code: string | null }[] }>('/api/shades').catch(() => ({ shades: [] }))).shades.map((x) => [x.code, x.sheet_code]));
const famRef = (f: string) => (/^(glass|mirror|saint-gobain)/.test(f) ? `glass:${f}` : `finish:${f}`);
let closedStyles = 0;
for (const st of [...kitchen_styles, ...wardrobe_styles, ...tv_styles] as Record<string, unknown>[]) {
  const why = Object.values(st).filter((v): v is { code: string; finish?: string | null } => !!v && typeof v === 'object' && 'code' in (v as object) && 'hex' in (v as object))
    .map((c) => offInputs.get(`shade:${c.code}`) ?? (sheetOf.get(c.code) ? offInputs.get(`shade:${sheetOf.get(c.code)}`) : undefined) ?? (c.finish ? offInputs.get(famRef(c.finish)) : undefined))
    .find(Boolean);
  if (why) { Object.assign(st, { closed: true, closed_because: why.label }); closedStyles++; }
}
let closedFin = 0;
for (const x of built) {
  const F = x.finishes as { cost?: Record<string, number> } | undefined;
  const off = Object.keys(F?.cost ?? {}).filter((f) => offInputs.has(famRef(f)));
  if (off.length) { x.closed_finishes = off; closedFin++; }
}
if (closed.size || closedStyles || closedFin) console.log(`Switched off: ${closed.size} SKUs closed to new designs, ${closedStyles} styles, ${closedFin} units with a finish closed`);

// Finish images: a style's colour the Category team has said is a Core Finish Sheet shade carries that shade's image (from
// HomeLane's finish images), written beside the catalogue as data/finishes/<shade>.jpg and loaded by SpaceCraft when a
// design uses it. An image no style uses any more is removed.
const FIN_DIR = path.join(path.dirname(outPath), 'finishes'), finishFiles = new Set<string>();
fs.mkdirSync(FIN_DIR, { recursive: true });
for (const st of [...kitchen_styles, ...wardrobe_styles, ...tv_styles]) for (const v of Object.values(st)) {
  const c = v as CanvasShade | null;
  if (!c || typeof c !== 'object' || !c.tex) continue;
  const name = `${c.code}.jpg`;
  if (!finishFiles.has(name)) {
    const r = await fetch(`${API}/files/${c.tex}`).catch(() => null);
    if (!r || !r.ok) { delete c.tex; delete c.tex_mm; continue; }
    fs.writeFileSync(path.join(FIN_DIR, name), Buffer.from(await r.arrayBuffer())); finishFiles.add(name);
  }
  c.tex = `data/finishes/${name}`;
}
// The finish library (PD, 21 Oct 2026: "a finishes section which allows one to apply different kinds of finishes, not
// just the styles, but also the general pickout list from all of our laminate, membrane, PU, and all of those options"):
// every current front, pre-lam and glass shade with its finish, family, surface, vendor and HomeLane code, its colour and
// HomeLane's image of it, made 512 px beside the catalogue as data/finishes/lib/<code>.jpg. A shade with an image and no
// colour takes the image's average; one with neither says it has no swatch (never a colour guessed from its name).
const LIB_FAMILIES = new Set([...FRONT_FAMILIES, 'glass', 'mirror']);
const LIB_DIR = path.join(FIN_DIR, 'lib'), libFiles = new Set<string>();
fs.mkdirSync(LIB_DIR, { recursive: true });
interface ShadeRow { code: string; finish_code: string; name: string; preview_hex: string | null; status: string; vendor: string | null; family: string | null; surface: string | null;
  hl_code: string | null; shade_no: string | null; use_on: string[] | null; availability: string | null; texture_url: string | null }
const finish_library: Record<string, unknown>[] = [];
for (const x of (await get<{ shades: ShadeRow[] }>('/api/shades')).shades) {
  if (x.status !== 'current' || /^store-/.test(x.code) || !LIB_FAMILIES.has(x.finish_code)) continue;
  let tex: string | null = null, hexOf: string | null = x.preview_hex, from = x.preview_hex ? 'its colour' : null;
  if (x.texture_url) {
    const name = `${x.code.replace(/[^a-z0-9_-]/gi, '_')}.jpg`, out = path.join(LIB_DIR, name);
    try {
      const r = await fetch(`${API}${x.texture_url}`);
      if (r.ok) {
        const tmp = path.join(LIB_DIR, `.${name}`);
        fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
        execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-Z', '512', tmp, '--out', out], { stdio: 'ignore' });
        if (!hexOf) { const bmp = `${tmp}.bmp`; execFileSync('sips', ['-s', 'format', 'bmp', '-z', '16', '16', tmp, '--out', bmp], { stdio: 'ignore' }); hexOf = bmpAverage(fs.readFileSync(bmp)); from = 'its image'; fs.rmSync(bmp, { force: true }); }
        fs.rmSync(tmp, { force: true });
        tex = `data/finishes/lib/${name}`; libFiles.add(name);
      }
    } catch { /* no image: its colour only */ }
  }
  finish_library.push({ code: x.code, name: x.name, finish: x.finish_code, finish_name: finName.get(x.finish_code) ?? x.finish_code, family: x.family, surface: x.surface,
    vendor: x.vendor, hl_code: x.hl_code, shade_no: x.shade_no, use: x.use_on ?? [], availability: x.availability, hex: hexOf, hex_from: from, tex, swatch: !!(hexOf || tex) });
}
for (const n of fs.readdirSync(LIB_DIR)) if (!n.startsWith('.') && !libFiles.has(n)) fs.rmSync(path.join(LIB_DIR, n));
console.log(`Finish library: ${finish_library.length} shades (${finish_library.filter((f) => f.swatch).length} with a swatch, ${libFiles.size} images)`);
// and each curtain fabric's swatch, as data/finishes/fabric_<design>.jpg
for (const fu of furnishings) for (const f of (fu.fabrics as { id: string; photo_key: string | null; photo?: string | null }[] | null) ?? []) {
  const key = f.photo_key, name = `fabric_${f.id}.jpg`;
  delete (f as { photo_key?: string | null }).photo_key;
  f.photo = null;
  if (!key) continue;
  if (!finishFiles.has(name)) {
    const r = await fetch(`${API}/files/${key}`).catch(() => null);
    if (!r || !r.ok) continue;
    fs.writeFileSync(path.join(FIN_DIR, name), Buffer.from(await r.arrayBuffer())); finishFiles.add(name);
  }
  f.photo = `data/finishes/${name}`;
}
for (const f of fs.readdirSync(FIN_DIR)) if (!f.startsWith('.') && f !== 'lib' && !finishFiles.has(f)) fs.rmSync(path.join(FIN_DIR, f));   // (lib: the finish library's own)
if (finishFiles.size) { const sw = [...finishFiles].filter((n) => n.startsWith('fabric_')).length; console.log(`${finishFiles.size - sw} finish images for the styles, ${sw} fabric swatches -> ${path.relative(process.cwd(), FIN_DIR)}`); }

// The image library (routes/images.ts; PD, 7 Nov 2026: "Imagine that we have a DB of those, and we are essentially putting
// out the material deck from there"): every image in it, made 480 px beside the catalogue as data/media/<ref>.jpg, with
// what it is, whose image it is (HomeLane's own, the maker's, the laminate maker's, the store's) and how close it is to
// the thing itself. A catalogue input says which rate key it is priced on (rate), so a unit's BOM line finds its picture.
// SpaceCraft's material deck shows these; a shade with no picture here shows its finish image or its colour. Only what a
// design can show goes out: a live input's (a part, board, finish, shade), and a fitting's a unit names by make and model;
// the rest of the library (HomeLane's whole handle range, its accessories) stays in SKU Creator until a unit uses it.
const MEDIA_DIR = path.join(path.dirname(outPath), 'media'), mediaFiles = new Set<string>();
fs.mkdirSync(MEDIA_DIR, { recursive: true });
interface ImageRow { ref: string; source: string; title: string; match: string; make: string | null; code: string | null; kind: string | null; url: string }
const rateOf = new Map<string, string>();
const usable = new Set<string>();
for (const x of (await get<{ inputs: { ref: string; rate_key: string | null; state: string }[] }>('/api/control').catch(() => ({ inputs: [] }))).inputs) {
  if (x.rate_key) rateOf.set(x.ref, x.rate_key);
  if (x.state !== 'discontinued') usable.add(x.ref);
}
for (const it of built) for (const f of (it.fittings as { ref: string }[] | undefined) ?? []) usable.add(f.ref);
// and SpaceCraft's own palette finishes (Warm oak and the like, a unit's finish where no style or shade is chosen)
const usableRef = (ref: string) => usable.has(ref) || ref.startsWith('finish:palette-');
const media: Record<string, { src: string; title: string; source: string; match: string; make: string | null; code: string | null; kind: string | null; rate: string | null }> = {};
for (const x of (await get<{ images: ImageRow[] }>('/api/images').catch(() => ({ images: [] as ImageRow[] }))).images) {
  if (!usableRef(x.ref)) continue;
  const name = `${x.ref.replace(/[^a-z0-9_.-]+/gi, '_')}.jpg`, out = path.join(MEDIA_DIR, name), tmp = path.join(MEDIA_DIR, `.${name}`);
  try {
    const r = await fetch(`${API}${x.url}`);
    if (!r.ok) continue;
    fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
    // a drawn swatch (scripts/draw-swatches.ts) is a stand-in, sent smaller: its texture needs no more to read
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', x.source === 'drawn' ? '76' : '80', '-Z', x.source === 'drawn' ? '320' : '480', tmp, '--out', out], { stdio: 'ignore' });
    fs.rmSync(tmp, { force: true });
  } catch { fs.rmSync(tmp, { force: true }); continue; }
  mediaFiles.add(name);
  media[x.ref] = { src: `data/media/${name}`, title: x.title, source: x.source, match: x.match, make: x.make, code: x.code, kind: x.kind, rate: rateOf.get(x.ref) ?? null };
}
for (const n of fs.readdirSync(MEDIA_DIR)) if (!n.startsWith('.') && !mediaFiles.has(n)) fs.rmSync(path.join(MEDIA_DIR, n));
console.log(`Image library: ${mediaFiles.size} images -> ${path.relative(process.cwd(), MEDIA_DIR)}`);

// a style's colours by their sheet codes, so giving one its code shows as a change to the style
const sheetSig = (x: Record<string, unknown>) => { const c = Object.values(x).map((v) => (v && typeof v === 'object' && 'hl_code' in v ? (v as CanvasShade).hl_code : null)).filter(Boolean);
  return c.length ? `#${c.join(',')}` : ''; };
// ---- the release: what went out, recorded in SKU Creator (numbered, with the changes and the retired SKUs)
const canvasFields = (x: Record<string, unknown>) => ({ canvas_id: x.id as string, room: x.room, group: x.group, role: x.role, mount_mm: x.mount_mm, module: x.module });
const entries = [
  ...built.map((x) => ({ code: x.code as string, sku_id: x.sku_id as string, version_id: x.version_id as string, price: (x.price as number) ?? null, name: x.name as string, kind: x.preset ? 'preset' : 'unit', ...canvasFields(x) })),
  ...appliances.map((x) => ({ code: x.code as string, sku_id: x.sku_id as string, version_id: x.version_id as string, price: (x.price as number) ?? null, name: x.name as string, kind: 'appliance', canvas_id: x.id as string })),
  ...furniture.filter((x) => x.live).map((x) => ({ code: x.code as string, sku_id: x.sku_id as string, version_id: x.version_id as string, price: (x.price as number) ?? null, name: x.name as string, kind: 'furniture', canvas_id: x.id as string })),
  ...props.filter((x) => x.live).map((x) => ({ code: x.code as string, sku_id: x.sku_id as string, version_id: x.version_id as string, price: (x.price as number) ?? null, name: x.name as string, kind: 'prop', canvas_id: x.id as string })),
  ...([['fixture', fixtures], ['wiring', wiring]] as const).flatMap(([kind, list]) => list.map((x) => ({ code: x.code as string, sku_id: x.sku_id as string, version_id: x.version_id as string, price: (x.price as number) ?? null, name: x.name as string, kind, canvas_id: x.id as string, role: x.role as string }))),
  ...([['furnishing', furnishings], ['internal', internals], ['ceiling', ceilings]] as const).flatMap(([kind, list]) => list.map((x) => ({ code: x.code as string, sku_id: x.sku_id as string, version_id: x.version_id as string, price: (x.price as number) ?? null, name: x.name as string, kind, canvas_id: x.id as string }))),
  // a style is not a SKU: its code and when it last changed stand in for the SKU and version
  ...[...kitchen_styles, ...wardrobe_styles, ...tv_styles].map((x) => ({ code: `style:${x.code}`, sku_id: `style:${x.code}`, version_id: `${x.code}@${x.updated_at}${sheetSig(x)}`, price: null, name: x.name, kind: 'style', canvas_id: x.id })),
].filter((e) => e.version_id);
const post = async <T>(url: string, body: unknown): Promise<T> => {
  const r = await fetch(API + url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-actor': process.env.SYNC_ACTOR ?? 'SKU Creator export', ...authHeaders() }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${url}: ${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
};
interface Rel { id: number; no: number; created_at: string; changes: { added: { code: string; name?: string }[]; changed: { code: string; name?: string; from: number | null; to: number | null; price_from: number | null; price_to: number | null }[]; removed: { code: string; name?: string }[] };
  retired: { code: string; sku_id: string; version_id: string; name?: string; canvas_id?: string; kind?: string; reason: string; since: number; room?: string; group?: string; role?: string; mount_mm?: number; module?: string }[] }
const trigger = (['schedule', 'manual'] as const).find((t) => t === process.env.SYNC_TRIGGER) ?? 'script';
const release: Rel = DRY
  ? { id: 0, no: 0, created_at: new Date().toISOString(), changes: { added: [], changed: [], removed: [] }, retired: [] }
  : await post<Rel>('/api/catalogue/releases', { entries, trigger, reason: process.env.SYNC_REASON ?? (ROLLBACK ? `Rollback to release ${ROLLBACK}` : null), rollback_of: ROLLBACK });
if (keptToday.size) console.log(`rollback: ${keptToday.size} kept at today's version, failing a must-have at the version rolled back to: ${[...keptToday].join('; ')}`);
if (DRY) console.log(`dry run: ${entries.length} entries (${['unit', 'preset', 'appliance', 'furniture', 'prop', 'style'].map((k) => `${entries.filter((e) => e.kind === k).length} ${k}`).join(', ')}); no release recorded`);
const retiredList: Rel['retired'] = [...release.retired, ...discontinuedInManifest.filter(({ b }) => !release.retired.some((r) => r.code === b.sku.code))
  .map(({ b, it }) => ({ code: b.sku.code, sku_id: b.sku.id, version_id: b.version.id, name: b.sku.name.replace(/\s*\([^)]*\)\s*$/, ''), kind: 'unit',
    canvas_id: canvasId(b.sku), reason: 'discontinued', since: release.no, room: it.room, group: it.group, role: it.role, mount_mm: it.mount_mm, module: it.module_code }))];

// retired units and presets go out at the version they last went out at, marked discontinued, so a home designed
// with one still shows it (and the designer is told to replace it); they are not offered for new designs
const retired: Record<string, unknown>[] = [];
for (const r of retiredList.filter((x) => x.kind === 'unit' || x.kind === 'preset')) {
  const b = await get<Bundle>(`/api/skus/${r.sku_id}?version=${r.version_id}`).catch(() => null);
  if (!b) continue;
  const v = b.version, ir = buildGeometry(v);
  if (!ir) continue;
  const glb = await bytes(`/api/versions/${v.id}/model.glb?origin=bottom`).catch(() => null);
  if (!glb) continue;
  const m = manifestBySku.get(r.sku_id);
  const rc = await get<Costing>(`/api/versions/${v.id}/costing.json`).catch(() => null);
  retired.push({
    id: r.canvas_id ?? canvasId(b.sku), catalogue: catalogueOf(b.sku.kind), ready_made: readyMade(b.sku.kind), discontinued: true, retired_reason: r.reason, retired_since: r.since,
    sku_id: b.sku.id, version_id: v.id, code: b.sku.code, module: r.module ?? m?.module_code ?? null, name: b.sku.name.replace(/\s*\([^)]*\)\s*$/, ''),
    room: r.room ?? m?.room ?? null, group: r.group ?? m?.group ?? null, role: r.role ?? m?.role ?? null,
    w_mm: Math.round(ir.bounds.w), d_mm: Math.round(ir.bounds.d), h_mm: Math.round(ir.bounds.h), mount_mm: r.mount_mm ?? m?.mount_mm ?? 0,
    ...counterFields((v.geometry as { module?: ModuleSpec } | null)?.module),
    price: (v.pricing as { mrp?: number }).mrp ?? 0, price_basis: `discontinued (${r.reason}); its last live price`, cost: rc ? costOf(rc) : null,
    materials: `Discontinued: ${b.sku.code} v${v.version_no} is no longer in the live catalogue`, unpriced: 0,
    glass: ir.parts.some((p) => p.finish === 'glass' && !p.hidden), shutter_hex: null,
    icon: elevationSvg(ir, { colorFor: colorFor(v.slots), showDims: false }), glb: glb.toString('base64'),
  });
}
if (retiredList.length) console.log(`retired (discontinued or off the canvas): ${retiredList.map((r) => `${r.code} (${r.reason})`).join(', ')}`);

// Loose furniture's models and pictures beside the catalogue, not in it: the furniture models were 49 of its 56 MB, and
// every page parsed every one of them on opening. Each piece's model goes to data/models/<id>.glb and its picture (SKU
// Creator's thumbnail) to data/thumbs/<id>.png; SpaceCraft loads a model when the piece is placed (prototype-3
// js/editor.js loadSKUs). The cabinet units keep theirs inline (4.5 MB; v5 serves them from this file). A file no piece
// uses any more is removed. The headless engine sizes pieces from their stated size either way (engine/canvas.cjs).
{
  const MODEL_DIR = path.join(path.dirname(outPath), 'models'), THUMB_DIR = path.join(path.dirname(outPath), 'thumbs');
  fs.mkdirSync(MODEL_DIR, { recursive: true }); fs.mkdirSync(THUMB_DIR, { recursive: true });
  const thumbs = new Map((await get<{ sku_id: string; assets?: Record<string, { storage_key?: string }> }[]>('/api/catalogue'))
    .filter((r) => r.assets?.thumbnail?.storage_key).map((r) => [r.sku_id, r.assets!.thumbnail!.storage_key!]));
  const keep = { models: new Set<string>(), thumbs: new Set<string>() };
  // (appliances keep their model in the catalogue, SpaceCraft parses it as it loads; their picture is a file too, the
  // store's photo, so the Add panel shows the product: PD, 21 Oct 2026)
  for (const f of [...furniture, ...fixtures, ...appliances]) {
    const glb = appliances.includes(f) ? undefined : f.glb as string | undefined;
    if (glb) {
      const buf = Buffer.from(glb, 'base64'), name = `${f.id}.glb`;
      fs.writeFileSync(path.join(MODEL_DIR, name), buf); keep.models.add(name);
      f.glb_url = `data/models/${name}?h=${crypto.createHash('sha1').update(buf).digest('hex').slice(0, 10)}`;   // a new model, a new address: no stale copy
      f.glb_kb = Math.round(buf.length / 1024); delete f.glb;
    }
    const tk = thumbs.get(f.sku_id as string);
    if (tk) {
      const r = await fetch(`${API}/files/${tk}`).catch(() => null);
      if (r && r.ok) { const buf = Buffer.from(await r.arrayBuffer()), name = `${f.id}.png`; fs.writeFileSync(path.join(THUMB_DIR, name), buf); keep.thumbs.add(name);
        f.thumb_url = `data/thumbs/${name}?h=${crypto.createHash('sha1').update(buf).digest('hex').slice(0, 10)}`; }
    }
  }
  for (const [dir, set] of [[MODEL_DIR, keep.models], [THUMB_DIR, keep.thumbs]] as const)
    for (const n of fs.readdirSync(dir)) if (!n.startsWith('.') && !set.has(n)) fs.rmSync(path.join(dir, n));
  console.log(`${keep.models.size} furniture and fixture models -> ${path.relative(process.cwd(), MODEL_DIR)}, ${keep.thumbs.size} pictures -> ${path.relative(process.cwd(), THUMB_DIR)}`);
}

// each SKU sent says how the price rule prices it: its class (the quote bucket its discount comes from), its cost and its
// window; a bought piece with no buying price says it has none (PD, 21 Oct 2026: one price rule across the board)
for (const list of [built, furniture, props, surfaces, appliances, fixtures, wiring, furnishings, internals, ceilings] as Record<string, unknown>[][])
  for (const x of list) { const r = x.sku_id ? ruleOf.get(x.sku_id as string) : undefined; if (r) Object.assign(x, { price_class: r.class, price_rule: { basis: r.basis, cost: r.full, price: r.price, window: r.window, missing: r.missing } }); }

const data = {
  name: manifest.name, basis: manifest.basis, source: 'SKU Creator', api: API,
  generated: new Date().toISOString(), calibration: { factor, compared: pairs.length },
  // the margin band, and what has no SKU costs: tops by the sq ft (market rates), a piece's and a cabinet's delivery and fitting
  pricing_policy: POLICY && { ...POLICY, gst_pct: RATES.gst_pct, tops: topRates(RATES),
    // each price class's discount band and margin (core priceRule.ts): a quote's buckets hold their own
    classes: RATES.pricing.classes ?? null,
    // the one price version (PD, 21 Oct 2026): the offer's order minimum and the share of each band under it, and the
    // design fee; SpaceCraft's quote (engine/quote.js) prices every app by these
    offer: RATES.pricing.offer ?? null, design_fee: RATES.pricing.design_fee ?? null,
    delivery: RATES.delivery && Object.fromEntries(Object.entries(RATES.delivery).map(([k, r]) => [k, r.typical])) },
  release: { id: release.no, at: release.created_at, count: entries.length },
  // the rule set every SKU in it passed (SKU Creator rules/ruleset.ts): a home designed on this release can say so
  rules: { version: RULES.version, since: RULES.since,
    // SpaceCraft's own rules, on SKU Creator's one register (core rules/spacecraft.ts): it plans with these
    space: REGISTER.spacecraft.sent.space, kitchen: REGISTER.spacecraft.sent.kitchen, material: REGISTER.spacecraft.sent.material,
    // the budget fit (PD, 28 Oct 2026); budgetSplit is the name SpaceCraft's budget_fit.js read it by first
    budget: REGISTER.spacecraft.sent.budget, budgetSplit: { kitchenTarget: REGISTER.spacecraft.sent.budget.kitchenTarget, kitchenMax: REGISTER.spacecraft.sent.budget.kitchenMax } },
  // the board rule (packages/core/src/boards.ts): each board's name and standard, each zone's boards and why, the
  // boards each front finish goes on; SpaceCraft's unit panel and material rules read it
  boards: { names: Object.fromEntries(Object.entries(HL_SPEC.boards).map(([k, x]) => [k, { name: x.name, standard: x.standard, wet: x.wet }])),
    zones: BOARD_ZONES, finishes: FINISH_BOARDS },
  items: built, retired, props, furniture, surfaces, appliances, fixtures, wiring, furnishings, internals, ceilings, kitchen_styles, wardrobe_styles, tv_styles,
  // every front, pre-lam and glass shade a unit can be made in, beyond the styles (SpaceCraft's Finishes panel)
  finish_library,
  // the image library: a real picture of each finish, handle, fitting and board, for the material deck
  media,
  coverage: null as unknown,
};
// ---- coverage: every live SKU, and for one that did not go out, why (Protos `npm run coverage` and `npm run doctor`
//      read it when SKU Creator isn't running). Closed to new designs and retired are their own states, not missing.
{
  const sentIds = new Set<string>();
  for (const list of [built, furniture, props, surfaces, appliances, fixtures, wiring, furnishings, internals, ceilings]) for (const x of list) if (x.sku_id) sentIds.add(x.sku_id as string);
  const retiredIds = new Set([...retired.map((x) => x.sku_id as string), ...retiredList.map((r) => r.sku_id)]);
  const whyNot = (r: SkuRow) => notSent.get(r.id)?.why ?? (skipped.some((s) => s.startsWith(`${r.code} `)) ? 'its live version is not published' : r.kind === 'fixed' ? 'no model to draw, or not a piece SpaceCraft places' : `no export path for ${r.kind} SKUs in ${r.category_code}`);
  data.coverage = {
    live: liveRows.map((r) => ({ id: r.id, code: r.code, name: r.name, kind: r.kind, category: r.category_code })),
    not_sent: liveRows.filter((r) => !sentIds.has(r.id) && !retiredIds.has(r.id)).map((r) => ({ sku_id: r.id, code: r.code, why: whyNot(r) })),
    closed: [...closed.keys()], retired: [...retiredIds],
  };
  const ns = (data.coverage as { not_sent: unknown[] }).not_sent.length;
  console.log(`coverage: ${liveRows.length} live SKUs, ${liveRows.length - ns} sent${ns ? `, ${ns} not sent` : ''}`);
}
const banner = `/* ===================== data/hl_catalogue.js =====================
   GENERATED by SKU Creator (npm run export:spacecraft). Do not edit by hand.
   ${manifest.name}: ${built.length} SKUs. ${manifest.basis}
   Each unit carries its own GLB (base64, metres, origin at its underside), size, price and role; loose furniture's models and\n   pictures are files beside this one (data/models, data/thumbs), loaded when a piece is placed. */\n`;
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, `${banner}window.HL_CATALOGUE = ${JSON.stringify(data)};\n`);
console.log(`\n${built.length} SKUs -> ${outPath} (${(fs.statSync(outPath).size / 1024 / 1024).toFixed(1)} MB); price calibration x${factor} from ${pairs.length} quoted modules`);

// Homebook's one catalogue (scripts/homebook-catalogue.ts): every live SKU as SKU Creator holds it, with what each unit
// costs us (every live and retired unit by code, at its built size, with its make cost across its ranges and finishes;
// Homebook takes a home's margin on these) and where SpaceCraft puts it. A dry run writes it only where
// HOMEBOOK_CATALOGUE_OUT says.
const homebookOut = process.env.HOMEBOOK_CATALOGUE_OUT ?? (DRY ? null : path.join(root, '../OMS Alterego/oms-console/src/data/hl-catalogue.js'));
if (homebookOut && fs.existsSync(path.dirname(homebookOut))) {
  type Out = { code: string; name: string; w_mm: number; h_mm: number; d_mm: number; price: number; cost?: ReturnType<typeof costOf> | null; est_mrp?: number; discontinued?: boolean;
    sizes?: { at?: [number, number][] | null; at_h?: [number, number][] | null; at_d?: [number, number][] | null } | null; finishes?: { base: string; make?: Record<string, number> } | null };
  const units: Record<string, UnitCost> = {};
  for (const x of [...retired, ...built] as unknown as Out[]) {
    if (!x.cost) continue;
    // its make cost across a range: the indicative MRP curve scaled to its make cost at the built size
    const k = x.est_mrp ? x.cost.make / x.est_mrp : null, scale = (a?: [number, number][] | null) => (k && a ? a.map(([s, m]) => [s, Math.round(m * k)]) : null);
    units[x.code] = { name: x.name, w: x.w_mm, h: x.h_mm, d: x.d_mm, price: x.price, ...x.cost, discontinued: !!x.discontinued,
      at: scale(x.sizes?.at), at_h: scale(x.sizes?.at_h), at_d: scale(x.sizes?.at_d), finish: x.finishes?.make ? { base: x.finishes.base, make: x.finishes.make } : null };
  }
  const placed: Record<string, { room?: string | null; group?: string | null; role?: string | null }> = {};
  for (const x of [...built, ...furniture, ...appliances, ...fixtures, ...wiring, ...props, ...surfaces, ...furnishings, ...internals, ...ceilings] as { code?: string; room?: string; group?: string; role?: string }[])
    if (x.code) placed[x.code] = { room: x.room ?? null, group: x.group ?? null, role: x.role ?? null };
  // a dry run records no release: its file says the last one recorded
  const releaseNo = DRY ? (await get<{ no: number }[]>('/api/catalogue/releases').catch(() => []))[0]?.no ?? 0 : release.no;
  const hb = await writeHomebookCatalogue({ api: API, out: homebookOut, release: releaseNo, policy: data.pricing_policy, costs: units, placed });
  console.log(`${hb.items} SKUs for Homebook (${hb.costed} with their cost) -> ${homebookOut}`);
}

// the manifest SpaceCraft polls, and the homes to act on
const brief = (x: { code: string; name?: string }) => ({ code: x.code, name: x.name ?? x.code });
fs.writeFileSync(path.join(path.dirname(outPath), 'hl_catalogue_release.json'), JSON.stringify({
  release: release.no, at: release.created_at, count: entries.length, trigger,
  added: release.changes.added.map(brief), changed: release.changes.changed.map((c) => ({ ...brief(c), from: c.from, to: c.to, price_from: c.price_from, price_to: c.price_to })),
  removed: release.changes.removed.map(brief), retired: retiredList.map((r) => ({ ...brief(r), canvas_id: r.canvas_id ?? null, reason: r.reason, since: r.since })),
  homes_to_act_on: null,
}, null, 1));
// the homes that use a retired SKU, and their designers' asks in Roster: the server works them out (services/catalogueImpact.ts)
const impact = DRY ? [] : (await post<{ homes: unknown[]; roster: { raised: number; closed: number; failed: string[] } | null }>('/api/catalogue/impact', process.env.SYNC_LEDGER ? { ledger: process.env.SYNC_LEDGER } : {})).homes;
// browsers load the new catalogue: the release number in editor.html's token (that one token, nothing else)
const editorPath = path.join(path.dirname(outPath), '../editor.html');
if (!DRY && fs.existsSync(editorPath)) {
  const html = fs.readFileSync(editorPath, 'utf8'), next = html.replace(/data\/hl_catalogue\.js\?v=[^"']*/, `data/hl_catalogue.js?v=r${release.no}`);
  if (next !== html) fs.writeFileSync(editorPath, next);
}
console.log(`release ${release.no}: +${release.changes.added.length} added, ${release.changes.changed.length} changed, ${release.changes.removed.length} removed; ${retiredList.length} retired; ${impact.length} home${impact.length === 1 ? '' : 's'} to act on`);
