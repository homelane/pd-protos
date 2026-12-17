// SpaceCraft's catalogue, written by SKU Creator V2 (PD, 15 Nov 2026: "let's bring all of V2 ... because this is what will
// actually run ultimately in the platform"): one file in the shape SpaceCraft reads (SpaceCraft Alterego/prototype-3/data/
// v2/hl_catalogue.js, its models and icons beside it), which SpaceCraft v3 and v4 read by default on this Mac, V1's release
// staying the fallback. What it holds, each part marked with where it comes from (`sources`):
//   items      V2's modular units, priced by V2's engine on Latest: V2's SpaceCraft patch (/spacecraft/patch.js) applied
//              over V1's release as SpaceCraft applies it, so a unit V2 closed or doesn't hold is in no fresh design.
//   furniture  sofas from V2: HomeLane's own lines (furniture.hlSofa@1) in every fabric they are sold in, each drawn in its
//              fabric (only those whose 3D passed its checks), at the HomeLane Store's price; V1's sofas closed to new
//              designs (kept for the homes that have them). Every other kind of piece (beds, chairs, tables, dining) is
//              V1's until V2 has it with real 3D (V2's chairs and tables are mostly stand-in boxes): marked v1.
//   the rest   (rules, surfaces, looks, props, fixtures, finish library, boards, the price policy) V1's, marked v1,
//              until V2 holds each in SpaceCraft's shape (PD: "carry from V1, marked").
// It reads V2 through its server (the running one: it opens no store) and V1's release file; it writes only its own folder.
//   npm run spacecraft:export            (V2's server on :4192; V2_API and V2_TOKEN_FILE for a copy)
//   npm run spacecraft:export -- --dry   (says what it would write)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { NEW_RANGE_FABRICS, OLD_RANGE_FABRICS, SOFAS } from '../packages/geometry/src/generators/hlsofa/data.ts';
import { BED_FINISHES } from '../packages/geometry/src/generators/hlbed/data.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const API = process.env.V2_API ?? 'http://127.0.0.1:4192';
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const SC = path.resolve(ROOT, '../SpaceCraft Alterego/prototype-3');
const V1_FILE = process.env.SC_V1_CATALOGUE ?? path.join(SC, 'data/hl_catalogue.js');
const OUT = process.env.SC_V2_OUT ?? path.join(SC, 'data/v2');
const DRY = process.argv.includes('--dry');
const H = { authorization: `Bearer ${TOKEN}`, 'x-v2-as': 'SpaceCraft export (Claude, for PD)' };
const say = (s: string) => process.stdout.write(s + '\n');

async function get(p: string): Promise<Response> {
  const r = await fetch(API + p, { headers: H });
  if (!r.ok) throw new Error(`${p}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r;
}
const json = async <T>(p: string) => (await (await get(p)).json()) as T;
async function pool<T>(xs: T[], n: number, f: (x: T, i: number) => Promise<void>) {
  let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < xs.length) { const k = i++; await f(xs[k], k); } }));
}
type Entry = Record<string, unknown> & { id: string; sku_id: string; code: string; name?: string; category?: string; role?: string | null };

// 1. V1's release, as SpaceCraft reads it
const box: { window: { HL_CATALOGUE?: Record<string, unknown> } } = { window: {} };
vm.runInNewContext(fs.readFileSync(V1_FILE, 'utf8'), box);
const cat = structuredClone(box.window.HL_CATALOGUE!) as Record<string, unknown> & { items: Entry[]; furniture: Entry[]; release: { id: number; at: string } };
const v1Release = cat.release;
say(`V1's release ${v1Release.id} (${v1Release.at.slice(0, 10)}): ${cat.items.length} units, ${cat.furniture.length} pieces`);

// 2. V2's modular units: its SpaceCraft patch, applied as SpaceCraft applies it (spacecraft.ts, the patch's own script)
const patch = await (await get('/spacecraft/patch.js')).text();
const m = /\n\s*var P = (\{.*?\});\n/s.exec(patch);
if (!m) throw new Error('V2 patch: no payload found');
const P = JSON.parse(m[1]) as { release: Record<string, unknown> & { version: string }; items: Entry[]; furniture: Entry[]; closed: { sku_id: string; why: string }[]; gone: { sku_id: string; why: string; to: { code: string; name: string } | null }[]; not_sent: unknown[] };
for (const e of P.items) { const i = cat.items.findIndex((x) => x.sku_id === e.sku_id); if (i >= 0) cat.items[i] = e; else cat.items.push(e); }
for (const c of P.closed) for (const x of [...cat.items, ...cat.furniture]) if (x.sku_id === c.sku_id) Object.assign(x, { closed: true, closed_because: c.why });
for (const g of P.gone) for (const x of cat.items) if (x.sku_id === g.sku_id) { Object.assign(x, { closed: true, no_stand_in: true, closed_why: g.why }); if (g.to) x.closed_because = `${g.to.code}, ${g.to.name}`; else delete x.closed_because; }
// a role a first design lays that V2 has no open unit for (V2 withdrew the wardrobe-depth lofts, and has no price for the
// loft top filler or the shoe racks): V1's units for it stay, as V1's release has them, at V1's price, marked (PD, 15 Nov
// 2026: "Use V1's, marked" until V2 has its own), so no wardrobe goes up without its loft and no foyer without its rack
const v1Items = (box.window.HL_CATALOGUE as { items: Entry[] }).items;
const openRole = new Set(cat.items.filter((x) => !x.closed && !x.offer_only && x.role).map((x) => x.role));
const keptV1: string[] = [];
for (const role of new Set(v1Items.filter((x) => !x.closed && x.role).map((x) => x.role as string))) {
  if (openRole.has(role)) continue;
  for (const u of v1Items.filter((x) => x.role === role && !x.closed)) {
    const i = cat.items.findIndex((x) => x.sku_id === u.sku_id), was = i >= 0 ? cat.items[i] : null;
    const why = was && (was.closed_why || was.closed_because) ? String(was.closed_why || was.closed_because) : 'not in V2';
    const keep = { ...structuredClone(u), source: 'v1', v1_because: `kept from V1's release ${v1Release.id} until V2 has a ${role}: in V2 ${why}` };
    if (i >= 0) cat.items[i] = keep; else cat.items.push(keep);
    keptV1.push(`${u.code} (${role})`);
  }
}
const pv = P.release.version;
say(`V2 on price version ${pv}: ${P.items.length} units over V1's, ${P.gone.length} of V1's in no fresh design, ${P.not_sent.length} not sent`);
if (keptV1.length) say(`  kept from V1 where V2 has none for the role: ${keptV1.join(', ')}`);

// 3. V2's sofas: HomeLane's own lines, each fabric, drawn and checked
interface Row3D { sku_id: string; version_id: string; code: string; name: string; category_code: string; generator_key: string | null; status: string; failed?: unknown[] }
// HomeLane's own beds and sofas whose model fails only the size check, because their listing's size is wrong (width and
// depth swapped on the Maximus, Yang, Halo and Ardenwood beds and the Oasis lounger; the Elara sectional listed 9,754 mm
// high): sent on PD's look (15 Nov 2026: "They look all right. Let's just get them in and start using them"), at the
// model's own size, until the listings are put right
const OWN_LINE = new Set(['furniture.hlSofa@1', 'furniture.hlBed@1']);
const sizeOnly = (r: Row3D) => r.status === 'drawn' && OWN_LINE.has(String(r.generator_key)) && Array.isArray(r.failed) && r.failed.length > 0 && r.failed.every((f) => (typeof f === 'string' ? f : (f as { id?: string }).id) === 'size');
const usable = (r: Row3D) => r.status === 'checked' || r.status === 'approved' || sizeOnly(r);
const rows: Row3D[] = [];
for (let off = 0; ; off += 1000) {
  const r = await json<{ total: number; rows: Row3D[] }>(`/api/models/items?category=furniture.sofas&limit=1000&offset=${off}`);
  rows.push(...r.rows); if (rows.length >= r.total || !r.rows.length) break;
}
const ok3d = rows.filter((r) => r.generator_key === 'furniture.hlSofa@1' && usable(r));
say(`V2's sofas: ${rows.length}, HomeLane's own lines drawn and checked: ${ok3d.length}`);
const listing = await json<{ version: string; rows: { sku_id: string; code: string; name: string; category: string; price: number | null; cost: number | null; class: string; basis: string; closed: unknown; missing?: unknown }[] }>('/api/items');
const byId = new Map(listing.rows.map((r) => [r.sku_id, r]));
const FABRIC = new Map([...NEW_RANGE_FABRICS, ...OLD_RANGE_FABRICS].map((f) => [f.id, f]));
const SIZE = new Map(SOFAS.map((s) => [s.id, s]));
const sofas: Entry[] = [], skipped: { code: string; why: string }[] = [];
await pool(ok3d, 6, async (r) => {
  const l = byId.get(r.sku_id);
  if (!l || l.closed) return void skipped.push({ code: r.code, why: l ? 'closed in V2' : 'not live in V2' });
  if (l.price == null) return void skipped.push({ code: r.code, why: 'no whole price in V2' });
  const d = await json<{ item: { version_id: string; parameters: { key: string; default_value: unknown }[] } }>(`/api/items/${encodeURIComponent(r.sku_id)}`);
  const pm = Object.fromEntries(d.item.parameters.map((p) => [p.key, p.default_value])) as { design?: string; config?: string; fabric?: string };
  const spec = SIZE.get(pm.design as never), size = spec?.sizes[pm.config as never] as { w: number; d: number; h: number } | undefined, fab = FABRIC.get(String(pm.fabric));
  if (!spec || !size || !fab) return void skipped.push({ code: r.code, why: `no size or fabric for ${pm.design}/${pm.config}/${pm.fabric}` });
  const id = `hlf_${r.code.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
  sofas.push({
    id, catalogue: 'v2', ready_made: true, role: null, sku_id: r.sku_id, version_id: d.item.version_id, code: r.code, name: l.name, category: 'furniture.sofas',
    params: pm, live: true, price: l.price, price_basis: `SKU Creator V2, the HomeLane Store's price, on price version ${listing.version}`,
    w_mm: size.w, d_mm: size.d, h_mm: size.h, rot_y: 0, model: 'generated',
    // each variant its fabric, so a theme and a colour story can pick by colour (their names carry the fabric's)
    fabric: { id: fab.id, name: fab.name, collection: fab.collection, hex: fab.hex, kind: fab.kind }, line: { design: pm.design, config: pm.config, name: spec.name },
    price_class: l.class, price_rule: { basis: l.basis, cost: l.cost, price: l.price }, source: 'v2',
  });
});
sofas.sort((a, b) => a.code.localeCompare(b.code));
say(`  ${sofas.length} sofas to send${skipped.length ? `, ${skipped.length} left out (${[...new Set(skipped.map((s) => s.why.replace(/ for .*/, '')))].join('; ')})` : ''}`);

// V1's sofas: closed to new designs, kept for the homes that have them; each says which V2 line takes its place
const lineOf = (code: string) => /^HL-SOFA-(.+)$/.exec(code)?.[1].toLowerCase().replace(/-/g, '_') ?? null;
let closedV1 = 0;
for (const x of cat.furniture) {
  if (x.category !== 'furniture.sofas' || x.closed || x.source === 'v2') continue;
  // (only where V2 sends its line: a sofa V2 has no checked 3D for yet, Renzo, stays V1's and open)
  const ln = lineOf(x.code), heir = ln ? sofas.find((s) => `${(s.line as { design: string }).design}_${(s.line as { config: string }).config}` === ln) : null;
  if (!heir) { x.source = 'v1'; continue; }
  Object.assign(x, { closed: true, closed_because: `SpaceCraft on SKU Creator V2: ${(heir.line as { name: string }).name} ${(heir.line as { config: string }).config} in every fabric, from V2`,
    v2_line: { design: (heir.line as { design: string }).design, config: (heir.line as { config: string }).config } });
  closedV1++;
}
// the sofa roles the rules lay (a 3-seater, a 2-seater, a sectional): a V2 line nearest V1's role piece in price, in a
// light neutral fabric (a theme or a colour story picks its own fabric over it)
const neutral = (s: Entry) => { const h = String((s.fabric as { hex: string }).hex).slice(1); const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); return Math.max(r, g, b) - Math.min(r, g, b) < 40 && r + g + b > 330; };
const roles: Record<string, string> = {};
for (const [role, config] of [['sofa', /^3s$/], ['sofaCompact', /^2s$/], ['sofaPremium', /^(sectional_[lr]|3s_lounger_[lr])$/]] as [string, RegExp][]) {
  const was = cat.furniture.find((x) => x.role === role); if (!was) continue;
  const pool0 = sofas.filter((s) => config.test(String((s.line as { config: string }).config)));
  const pick = (pool0.filter(neutral).length ? pool0.filter(neutral) : pool0).sort((a, b) => Math.abs(Number(a.price) - Number(was.price)) - Math.abs(Number(b.price) - Number(was.price)))[0];
  if (!pick) continue;
  was.role = null; pick.role = role; roles[role] = `${pick.code} (${pick.name}), was ${was.code}`;
}

// 3b. the HomeLane Store pieces V2 sends with their 3D (PD, 15 Nov 2026: beds, dining, sofas, centre tables, lights, wall
// cladding and wallpaper, "Create the 3Ds for them first so that we can serve them in Spacecraft", then "add them to
// SpaceCraft's export"): the list in tools/spacecraft-pieces.json, each sent only with 3D that passed its checks. Furniture
// goes in as furniture (no role: a designer adds it; the rules' roles stay V1's pieces), lights as fixtures (a ceiling
// light's top against the ceiling, a wall light at an assumed height), wallpaper and cladding as wall surfaces a designer
// picks for an accent wall, priced by the square foot from the store's price.
const LIST = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/spacecraft-pieces.json'), 'utf8')) as Record<string, string[]>;
interface ItemFull { version_id: string; name: string; size: { width_mm: number | null; depth_mm: number | null; height_mm: number | null } | null; parameters: { key: string; default_value: unknown }[]; generator: string | null }
const pieceRow = async (code: string) => (await json<{ rows: Row3D[] }>(`/api/models/items?q=${encodeURIComponent(code)}`)).rows.find((r) => r.code === code) ?? null;
const pieceItem = async (sku: string) => (await json<{ item: ItemFull }>(`/api/items/${encodeURIComponent(sku)}`)).item;
const idOf = (code: string) => `v2p_${code.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
const pieces: Entry[] = [], pieceFixtures: Entry[] = [], pieceSurfaces: Entry[] = [], piecesOut: { code: string; why: string }[] = [];
const LIGHT_TYPE: Record<string, [string, string]> = {
  panel_round: ['ceilingLight', 'Recessed slim panel light, round'], panel_square: ['ceilingLight', 'Recessed slim panel light, square'],
  surface_round: ['ceilingLight', 'Surface ceiling light, round'], surface_square: ['ceilingLight', 'Surface ceiling light, square'],
  cob_downlight: ['ceilingLight', 'Recessed COB downlight'], track_laser: ['trackLight', 'Magnetic track spot, folding'], track_spot: ['trackLight', 'Track spot'],
  wall_two_tulip: ['wallLight', 'Decorative wall light, 2 heads'], wall_globe_rod: ['wallLight', 'Decorative wall light, 1 head'], wall_box_updown: ['wallLight', 'Wall light, lit up and down'],
};
const hexOf = (pm: Record<string, unknown>, k: string, d: string) => (/^#[0-9a-f]{6}$/i.test(String(pm[k] ?? '')) ? String(pm[k]).toLowerCase() : d);
const usedHex = new Set((cat.surfaces as Entry[] | undefined ?? []).map((x) => String(x.hex ?? '').toLowerCase()));
/** a colour no other wall surface has (SpaceCraft finds a wallpaper by its colour): nudged a step where one does */
const ownHex = (h: string) => { let v = parseInt(h.slice(1), 16); while (usedHex.has('#' + v.toString(16).padStart(6, '0'))) v = (v + 1) & 0xffffff; const out = '#' + v.toString(16).padStart(6, '0'); usedHex.add(out); return out; };
for (const [kind, codes] of Object.entries(LIST)) {
  if (!Array.isArray(codes)) continue;
  for (const code of codes) {
    const r = await pieceRow(code), l = r ? byId.get(r.sku_id) : null;
    if (!r || !l) { piecesOut.push({ code, why: 'not live in V2' }); continue; }
    if (l.closed) { piecesOut.push({ code, why: 'closed in V2' }); continue; }
    if (r.status !== 'checked' && r.status !== 'approved') { piecesOut.push({ code, why: `its 3D is ${r.status}` }); continue; }
    if (l.price == null) { piecesOut.push({ code, why: 'no whole price in V2' }); continue; }
    // a sofa V2 already sends in every fabric (HomeLane's own lines) is not sent twice
    if (kind === 'sofas' && sofas.some((x) => x.sku_id === r.sku_id)) continue;
    const it = await pieceItem(r.sku_id), pm = Object.fromEntries(it.parameters.map((x) => [x.key, x.default_value])) as Record<string, unknown>;
    const sz = it.size ?? { width_mm: null, depth_mm: null, height_mm: null };
    const base: Entry = { id: idOf(code), catalogue: 'v2', sku_id: r.sku_id, version_id: it.version_id, code, name: l.name, live: true, price: l.price,
      price_basis: `SKU Creator V2, the HomeLane Store's price, on price version ${listing.version}`, price_class: l.class, price_rule: { basis: l.basis, cost: l.cost, price: l.price }, source: 'v2' } as Entry;
    if (kind === 'wallpaper' || kind === 'wall_cladding') {
      // a wall surface: its look (pattern, colours) from its 3D settings, its rate per square foot from the store's price
      // the store's unit for its price: a roll (its listing's average use), per sq ft, a box of panels, or (none said) one piece
      const util = /utili[sz]ation\D{0,4}(\d+(?:\.\d+)?)\s*s(?:q\.?\s*f|ft)/i.exec(l.name), area = sz.width_mm && sz.height_mm ? (sz.width_mm * sz.height_mm) / 92903 : null;
      let sqft: number | null = null, unit = '', assumedRate = false;
      if (kind === 'wallpaper') { sqft = util ? Number(util[1]) : null; unit = 'a roll'; }
      else {
        const fam = await json<{ family: { unit?: string | null }; details?: { label: string; value: string }[] }>(`/api/catalogue/family/${encodeURIComponent(`s:${code}`)}`).catch(() => null);
        const per = Number((fam?.details ?? []).find((d) => /panels per box/i.test(d.label))?.value ?? 1) || 1, u = String(fam?.family.unit ?? '').toLowerCase();
        if (/sq\.?\s*ft/.test(u)) { sqft = 1; unit = 'a sq ft (the store\'s unit)'; }
        else if (u === 'box' || per > 1) { sqft = area ? area * per : null; unit = `a box of ${per} panels`; }
        else { sqft = area; unit = 'a piece (the store gives no unit: taken as one panel)'; assumedRate = true; }
      }
      if (!sqft) { piecesOut.push({ code, why: kind === 'wallpaper' ? 'no area a roll covers in its listing' : 'no stated size to price it by area' }); continue; }
      const ground = kind === 'wallpaper' ? hexOf(pm, 'ground', '#e8e1d4') : hexOf(pm, 'colour', '#8a7a66'), hx = ownHex(ground);
      const pattern = String(kind === 'wallpaper' ? pm.pattern ?? 'texture' : pm.pattern ?? 'flutes');
      pieceSurfaces.push({ ...base, ready_made: false, role: 'wallpaper', kind: kind === 'wallpaper' ? 'wallpaper' : 'cladding',
        name: `${kind === 'wallpaper' ? 'Wallpaper' : 'Wall cladding'}, ${l.name.replace(/\s*\(Avg\.[^)]*\)\s*/i, ' ').trim()}`,
        rate_per_sqft: Math.round(l.price / sqft), rate_basis: sqft === 1 ? `₹${l.price} ${unit}` : `₹${l.price} ${unit}, over ${Math.round(sqft * 10) / 10} sq ft${kind === 'wallpaper' ? ' (its listing\'s average use a roll)' : ' (its stated size)'}`, ...(assumedRate ? { assumed: ['rate_per_sqft'] } : {}),
        pattern, accent: kind === 'wallpaper' ? hexOf(pm, 'accent', '#b49a6a') : hexOf(pm, 'accent', '#3a2e24'), accent2: kind === 'wallpaper' ? hexOf(pm, 'accent2', '#7d8a6a') : null,
        print: pm.print ?? null, scale_mm: pm.scale_mm ?? pm.pitch_mm ?? null,
        shades: [{ code: `v2-${code.toLowerCase()}`, name: l.name, hex: hx }], default_shade: `v2-${code.toLowerCase()}`, hex: hx, category: r.category_code });
      continue;
    }
    // its size as stated, or (a piece whose design type builds from its own settings, as HomeLane's beds) its model's own
    let W = sz.width_mm ?? 0, D = sz.depth_mm ?? 0, H = sz.height_mm ?? 0;
    if (!W || !D || !H) {
      const kept = (await json<{ kept: { ok: boolean; report: { bounds_mm: { w: number; d: number; h: number } } }[] }>(`/api/models/item/${encodeURIComponent(r.sku_id)}`)).kept.find((k) => k.ok);
      if (kept) ({ w: W, d: D, h: H } = { w: Math.round(kept.report.bounds_mm.w), d: Math.round(kept.report.bounds_mm.d), h: Math.round(kept.report.bounds_mm.h) });
      if (!W || !D || !H) { piecesOut.push({ code, why: 'no size, stated or measured' }); continue; }
    }
    const lt = kind === 'lights' ? LIGHT_TYPE[String(pm.design)] : null;
    if (lt) {
      const ceiling = lt[0] !== 'wallLight';
      pieceFixtures.push({ ...base, ready_made: true, room: 'Any', group: 'Electrical', role: lt[0], type: lt[1], brand: l.name.split(/\s+/)[0], fixture: null,
        mount: ceiling ? 'ceiling' : 'wall', mount_mm: ceiling ? H : 1580, mount_basis: ceiling ? 'at the ceiling: its top against it' : 'assumed: its centre about 1700 mm off the floor (usual practice), so its underside about 1580 mm',
        assumed: ceiling ? [] : ['mount_mm'], wiring_code: 'SW-ELEC-WIRE-1-5', w_mm: W, d_mm: D, h_mm: H, rot_y: 0, model: 'generated', category: r.category_code });
      continue;
    }
    pieces.push({ ...base, ready_made: true, role: null, category: kind === 'lights' ? 'furniture.decor' : r.category_code, params: pm, w_mm: W, d_mm: D, h_mm: H, rot_y: 0, model: 'generated' });
  }
}
// one already in the file under the same code (V1's) is taken over in place, keeping its id, so a home that has it keeps it
const takeOver = (list: Entry[], into: Entry[]) => { for (const e of list) { const i = into.findIndex((x) => x.code === e.code); if (i >= 0) { e.id = into[i].id; into[i] = e; } else into.push(e); } };
// 3c. everything else V2 has drawn and checked that SpaceCraft can already show (PD, 15 Nov 2026: "yes, start with step 1"):
// HomeLane's own beds in every fabric and finish (furniture.hlBed@1, as the sofas are), and V2's appliances with V2's own
// models. A bed goes in with no role (the rules' beds stay V1's); an appliance V1's release has under the same code takes
// V2's model and price in place, keeping its id and role; one V1 doesn't have is added for a designer to pick (an AC or a
// fan as a fixture, marked by_hand so the rules keep placing V1's), ahead of V1's so each role's default stays V1's.
const ok3dStatus = (s: string) => s === 'checked' || s === 'approved';
async function rowsWith(qs: string): Promise<Row3D[]> {
  const out: Row3D[] = [];
  for (let off = 0; ; off += 1000) {
    const r = await json<{ total: number; rows: Row3D[] }>(`/api/models/items?${qs}&limit=1000&offset=${off}`);
    out.push(...r.rows); if (out.length >= r.total || !r.rows.length) break;
  }
  return out;
}
const keptSize = async (sku: string) => {
  // (V2's own model: an uploaded one, a real bed from 3D Studio, is measured with its bedding hanging over the frame; the
  // footprint a layout and its clearances are worked from stays the frame's, PD 23 Nov 2026)
  const ks = (await json<{ kept: { generator_key: string; ok: boolean; report: { bounds_mm: { w: number; d: number; h: number } } }[] }>(`/api/models/item/${encodeURIComponent(sku)}`)).kept.filter((x) => !x.generator_key.startsWith('upload:'));
  // the model that passed its checks, else (one sent on PD's look, failing only on its listing's size) the one kept
  const k = ks.find((x) => x.ok) ?? ks.find((x) => x.report?.bounds_mm);
  return k ? { w: Math.round(k.report.bounds_mm.w), d: Math.round(k.report.bounds_mm.d), h: Math.round(k.report.bounds_mm.h) } : null;
};
const sentSku = new Set([...pieces, ...pieceFixtures, ...sofas].map((x) => x.sku_id));
const beds: Entry[] = [], appl: Entry[] = [], applFix: Entry[] = [], moreOut: { code: string; why: string }[] = [];
const priced = (r: Row3D) => {
  const l = byId.get(r.sku_id);
  if (!l) { moreOut.push({ code: r.code, why: 'not live in V2' }); return null; }
  if (l.closed) { moreOut.push({ code: r.code, why: 'closed in V2' }); return null; }
  if (l.price == null) { moreOut.push({ code: r.code, why: 'no whole price in V2' }); return null; }
  return l;
};
const v2base = (r: Row3D, l: NonNullable<ReturnType<typeof byId.get>>, version_id: string) => ({ catalogue: 'v2', sku_id: r.sku_id, version_id, code: r.code, name: l.name, live: true, price: l.price,
  price_basis: `SKU Creator V2, the HomeLane Store's price, on price version ${listing.version}`, price_class: l.class, price_rule: { basis: l.basis, cost: l.cost, price: l.price }, source: 'v2', model: 'generated' });
const bedRows = (await rowsWith('category=furniture.beds')).filter((r) => r.generator_key === 'furniture.hlBed@1' && usable(r) && !sentSku.has(r.sku_id));
await pool(bedRows, 6, async (r) => {
  const l = priced(r); if (!l) return;
  const it = await pieceItem(r.sku_id), pm = Object.fromEntries(it.parameters.map((x) => [x.key, x.default_value])) as Record<string, unknown>;
  // its model's own size: a bed's listing states its base (1865 x 2065 x 350 for a queen Bruno), not the headboard on it
  const s = await keptSize(r.sku_id);
  if (!s) return void moreOut.push({ code: r.code, why: 'no checked model to measure' });
  // its fabric or finish (a design picks a bedroom's by its colour; no white: PD, 15 Oct 2026)
  const fin = BED_FINISHES.find((f) => f.id === pm.finish);
  beds.push({ id: idOf(r.code), ...v2base(r, l, it.version_id), ready_made: true, role: null, category: 'furniture.beds', params: pm, w_mm: s.w, d_mm: s.d, h_mm: s.h, rot_y: 0,
    ...(fin ? { fabric: { id: fin.id, name: fin.name, collection: fin.collection, hex: fin.hex, kind: fin.kind } } : {}) } as Entry);
});
beds.sort((a, b) => a.code.localeCompare(b.code));
const v1Appl = (cat.appliances ?? []) as Entry[], v1Fix = (cat.fixtures ?? []) as Entry[];
const commonRole = (type: string) => { const n = new Map<string, number>(); for (const a of v1Appl) if (a.type === type && a.role) n.set(a.role, (n.get(a.role) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; };
// the role a design places it as, by what it is (PD, 15 Nov 2026: "Make the design place V2 [pieces] by default. Make sure
// that the location ... is correctly placed"): a hob by its burners, a chimney by its width and kind, an oven or microwave
// built in or on the counter, a dishwasher or washer by how it stands or loads, a sink by its bowls; else its category's
const roleOf = (type: string, name: string, w: number, fallback: string | null): string | null => {
  const n = name.toLowerCase(), burners = Number(/(\d)\s*-?\s*burner/.exec(n)?.[1] ?? 0);
  if (type === 'hobs') return /induction/.test(n) ? (/built.?in|\bzone/.test(n) || w >= 550 ? 'inductionHob' : 'induction') : burners === 1 ? 'hotPlate' : burners >= 5 ? 'hob5' : burners === 4 ? 'hob4' : burners === 3 ? 'hob3' : burners === 2 ? 'hob2' : w > 0 && w < 450 ? 'hob2' : w >= 850 ? 'hob5' : w >= 700 ? 'hob3' : w > 0 ? 'hob4' : (fallback ?? 'hob3');   // no count in its name: by its width (a 31 cm domino is two burners)
  if (type === 'chimneys') return /island/.test(n) ? 'chimneyIsland' : /filterless|auto.?clean/.test(n) && w >= 850 ? 'chimneyFilterless' : w >= 850 ? 'chimneyCurved90' : 'chimneyStraight60';
  if (type === 'built-in-ovens') return 'ovenBuiltIn';
  if (type === 'microwaves' || type === 'oven') return /built.?in/.test(n) ? (/microwave/.test(n) ? 'microwaveBuiltIn' : 'ovenBuiltIn') : /microwave/.test(n) ? 'microwaveConvection' : /\botg\b|toaster/.test(n) ? 'otg' : 'ovenBuiltIn';
  if (type === 'dishwashers') return /built.?in|integrated/.test(n) ? 'dishwasherBuiltIn' : 'dishwasherFree';
  if (type === 'washing-machines') return /top load/.test(n) ? 'washerTopLoad' : 'washerFrontLoad';
  if (type === 'sinks') return /double|two bowl|2 bowl/.test(n) ? 'sinkDouble' : 'sinkSingle';
  if (type === 'water-purifiers') return 'waterPurifier';
  if (type === 'geysers') return 'geyser';
  if (type === 'televisions') return 'tvWall';
  return fallback;
};
const ROOM: Record<string, string> = { 'washing-machines': 'Utility', geysers: 'Bathroom', televisions: 'Living', 'air-conditioners': 'Any', fan: 'Any' };
const applRows = (await rowsWith('status=checked')).concat(await rowsWith('status=approved')).filter((r) => r.category_code.startsWith('appliances.') && !sentSku.has(r.sku_id));
await pool(applRows, 6, async (r) => {
  const l = priced(r); if (!l) return;
  const it = await pieceItem(r.sku_id), type = r.category_code.slice('appliances.'.length);
  const s = it.size?.width_mm && it.size.depth_mm && it.size.height_mm ? { w: it.size.width_mm, d: it.size.depth_mm, h: it.size.height_mm } : await keptSize(r.sku_id);
  if (!s) return void moreOut.push({ code: r.code, why: 'no size, stated or measured' });
  const b = { ...v2base(r, l, it.version_id), w_mm: s.w, d_mm: s.d, h_mm: s.h, rot_y: 0 };
  const was = v1Appl.find((x) => x.code === r.code);
  if (was) { const e = { ...was, ...b, role: roleOf(type, l.name, s.w, (was.role as string) ?? null), role_from: 'what it is (V2)', v1_model_replaced: true } as Entry; delete e.glb; appl.push(e); return; }
  const fixRole = type === 'air-conditioners' ? 'acSplit' : type === 'fan' ? 'ceilingFan' : null;
  if (fixRole) {
    const like = v1Fix.find((x) => x.role === fixRole);
    applFix.push({ id: idOf(r.code), ...b, ready_made: true, room: 'Any', group: 'Electrical', role: fixRole, by_hand: true, brand: l.name.split(/\s+/)[0],
      type: fixRole === 'acSplit' ? 'Split AC' : 'Ceiling fan', fixture: null, mount: like?.mount ?? (fixRole === 'acSplit' ? 'wall' : 'ceiling'), mount_mm: like?.mount_mm ?? null,
      mount_basis: like?.mount_basis ?? null, assumed: (like?.assumed as string[] | undefined) ?? [], wiring_code: like?.wiring_code ?? 'SW-ELEC-WIRE-1-5', category: r.category_code } as Entry);
    return;
  }
  const role = roleOf(type, l.name, s.w, null) ?? commonRole(type) ?? (type === 'oven' ? (/microwave/i.test(l.name) ? 'microwaveConvection' : 'ovenBuiltIn') : type === 'small' ? 'smallAppliance' : type === 'tap' ? 'tap' : type);
  appl.push({ id: `hla_${r.code.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`, ...b, ready_made: true, role, role_from: 'its category (V2)', by_hand: true, room: ROOM[type] ?? 'Kitchen', type, brand: l.name.split(/\s+/)[0] } as Entry);
});
takeOver(beds, cat.furniture);
{ const into = (cat.appliances ??= []) as Entry[], fresh: Entry[] = [];
  for (const e of appl) { const i = into.findIndex((x) => x.code === e.code); if (i >= 0) into[i] = e; else fresh.push(e); }
  into.unshift(...fresh.sort((a, b) => a.code.localeCompare(b.code))); }
takeOver(applFix, (cat.fixtures ??= []) as Entry[]);
say(`V2's beds in every fabric: ${beds.length}; V2's appliances: ${appl.filter((x) => x.v1_model_replaced).length} of V1's on V2's model, ${appl.filter((x) => !x.v1_model_replaced).length + applFix.length} added (${applFix.length} as fixtures)${moreOut.length ? `; left out: ${moreOut.length} (${[...new Set(moreOut.map((x) => x.why))].join('; ')})` : ''}`);

takeOver(pieces, cat.furniture); takeOver(pieceFixtures, (cat.fixtures ??= []) as Entry[]); takeOver(pieceSurfaces, (cat.surfaces ??= []) as Entry[]);
say(`V2's pieces for SpaceCraft: ${pieces.length} furniture, ${pieceFixtures.length} lights, ${pieceSurfaces.length} wall surfaces${piecesOut.length ? `; left out: ${piecesOut.map((x) => `${x.code} (${x.why})`).join(', ')}` : ''}`);

// 4. the file: V1's parts marked, V2's parts in
cat.furniture.push(...sofas);
const sources = {
  items: `V2 (price version ${pv}) over V1's release ${v1Release.id}: V2's units, V1's units V2 doesn't hold closed to fresh designs, except those for a role V2 has no unit for (kept, marked source v1: ${keptV1.length})`,
  furniture: { sofas: `V2 (price version ${listing.version}): HomeLane's own lines in every fabric`, pieces: `V2: ${pieces.length} HomeLane Store pieces with their 3D (tools/spacecraft-pieces.json)`, beds: `V2: ${beds.length} of HomeLane's own beds in every fabric and finish, with their 3D`, rest: `V1's release ${v1Release.id} (beds, chairs, tables, dining, kids, storage: V2's are mostly without 3D)` },
  appliances_v2: `V2: ${appl.length} appliances on V2's own 3D and price (${appl.filter((x) => x.v1_model_replaced).length} of them V1's entries taken over), the rest V1's`, fixtures_v2: `V2: ${applFix.length} ACs and fans a designer adds (by_hand)`,
  pieces: { fixtures: `V2: ${pieceFixtures.length} lights`, surfaces: `V2: ${pieceSurfaces.length} wallpapers and wall cladding, as wall surfaces` },
  ...Object.fromEntries(['rules', 'pricing_policy', 'boards', 'surfaces', 'appliances', 'fixtures', 'wiring', 'furnishings', 'internals', 'ceilings', 'kitchen_styles', 'wardrobe_styles', 'tv_styles', 'finish_library', 'props', 'media', 'calibration']
    .filter((k) => k in cat).map((k) => [k, `V1's release ${v1Release.id}`])),
};
const at = new Date().toISOString();
Object.assign(cat, {
  name: 'HomeLane catalogue, from SKU Creator V2', source: 'SKU Creator V2', api: API, generated: at,
  release: { id: `v2-${pv}`, at, count: cat.items.length + cat.furniture.length, base_v1: v1Release.id, price_version: pv },
  v2: { ...P.release, full: true }, sources, roles,
});

// 5. models and icons: each sofa's, made by V2 from its own geometry (a version never changes, so a file kept is reused)
if (DRY) { say(`dry run: would write ${OUT}/hl_catalogue.js, ${sofas.length + pieces.length + pieceFixtures.length + beds.length + appl.length + applFix.length} models and icons`); process.exit(0); }
fs.mkdirSync(path.join(OUT, 'models'), { recursive: true }); fs.mkdirSync(path.join(OUT, 'thumbs'), { recursive: true });
let made = 0, kept = 0;
await pool([...sofas, ...pieces, ...pieceFixtures, ...beds, ...appl, ...applFix], 6, async (s) => {
  const q = `sku=${encodeURIComponent(s.sku_id)}&version=${encodeURIComponent(String(s.version_id))}`;
  const glb = path.join(OUT, 'models', `${s.id}.glb`), svg = path.join(OUT, 'thumbs', `${s.id}.svg`), tag = path.join(OUT, 'models', `${s.id}.version`);
  // kept by its version and the uploaded model it shows, if any (a real bed swapped in, or taken back, is fetched again)
  const up = (await json<{ upload: string | null }>(`/spacecraft/model-source?${q}`)).upload, want = up ? `${s.version_id}|${up}` : String(s.version_id);
  if (fs.existsSync(glb) && fs.existsSync(svg) && fs.existsSync(tag) && fs.readFileSync(tag, 'utf8') === want) kept++;
  else {
    fs.writeFileSync(glb, Buffer.from(await (await get(`/spacecraft/model?${q}`)).arrayBuffer()));
    fs.writeFileSync(svg, await (await get(`/spacecraft/icon?${q}`)).text());
    fs.writeFileSync(tag, want); made++;
  }
  if (up) s.model_source = 'real';   // (SpaceCraft and the renders know a real model from a drawn one)
  const h = crypto.createHash('sha256').update(fs.readFileSync(glb)).digest('hex').slice(0, 10);
  Object.assign(s, { glb_url: `data/v2/models/${s.id}.glb?h=${h}`, glb_kb: Math.round(fs.statSync(glb).size / 1024), thumb_url: `data/v2/thumbs/${s.id}.svg` });
});
// and the units V2 places by rule, whose model its patch fetched when one was placed (glb_path, from V2's server, which a
// page off this Mac or with V2 down never reaches; 15 Nov 2026: without the patch they drew as plain boxes, a wardrobe with
// no skirting): each a file beside the catalogue, loaded when it is placed (js/hl_catalogue.js), as the sofas are
const lazy = cat.items.filter((x) => x.glb_path && !x.glb && !x.closed);
let uMade = 0, uKept = 0, uFailed = 0;
await pool(lazy, 6, async (u) => {
  const id = `u_${String(u.sku_id).toLowerCase().replace(/[^a-z0-9]+/g, '_')}`, glb = path.join(OUT, 'models', `${id}.glb`), tag = path.join(OUT, 'models', `${id}.version`);
  try {
    if (fs.existsSync(glb) && fs.existsSync(tag) && fs.readFileSync(tag, 'utf8') === String(u.version_id)) uKept++;
    else { fs.writeFileSync(glb, Buffer.from(await (await get(String(u.glb_path))).arrayBuffer())); fs.writeFileSync(tag, String(u.version_id)); uMade++; }
    const h = crypto.createHash('sha256').update(fs.readFileSync(glb)).digest('hex').slice(0, 10);
    Object.assign(u, { glb_url: `data/v2/models/${id}.glb?h=${h}` }); delete u.glb_path;
  } catch (e) { uFailed++; say(`  no model for ${u.code}: ${(e as Error).message.slice(0, 120)}`); }
});
say(`units' models: ${uMade} made, ${uKept} kept${uFailed ? `, ${uFailed} failed (drawn as boxes)` : ''}`);
const body = `/* SpaceCraft's catalogue from SKU Creator V2 (tools/spacecraft-export.ts in SKU Creator V2; generated, never edit by hand).
   ${at}: V2 price version ${pv} over V1's release ${v1Release.id}; ${sofas.length} sofas from V2, ${closedV1} of V1's closed to new designs.
   Where each part comes from: window.HL_CATALOGUE.sources. */
window.HL_CATALOGUE = ${JSON.stringify(cat)};
`;
fs.writeFileSync(path.join(OUT, 'hl_catalogue.js.tmp'), body); fs.renameSync(path.join(OUT, 'hl_catalogue.js.tmp'), path.join(OUT, 'hl_catalogue.js'));
// Homebook learns V2's units (PD, 16 Nov 2026: "Add V2's units"): SpaceCraft designs on V2 and Send hands Homebook V2's
// codes (HW-2S-S, the washrooms' vanities...), which its catalogue, generated from V1's releases, didn't know. Each unit V2
// sends, in the shape of Homebook's catalogue (OMS src/data/hl-catalogue.js): its name, category, room, group, size, V2's
// price, its finishes, its role and its cost as V2 holds it (margins only); parts null (V2's cut list is its own, not in
// Homebook's parts list). Homebook takes one only where V1's release has no unit of that code (src/data/catalogue.js).
{
  const HB = process.env.HOMEBOOK_V2_OUT ?? path.resolve(ROOT, '../OMS Alterego/oms-console/src/data/hl-catalogue-v2.js');
  const units: Record<string, unknown> = {};
  for (const e of P.items) {
    const l = byId.get(e.sku_id), f = e.finishes as { base?: string; cost?: Record<string, number> } | null, c = e.cost as Record<string, unknown> | null;
    const codes = e.code ? [String(e.code)] : [];
    for (const code of codes) units[code] = {
      name: e.name, kind: 'parametric', line: 'spacecraft-pro', source: 'v2', category: l?.category ?? null, room: e.room ?? null, group: e.group ?? null, brand: null,
      w: e.w_mm, h: e.h_mm, d: e.d_mm, price: e.price, state: e.closed ? 'closed' : 'live', ...(e.closed ? { because: e.closed_because ?? null } : {}),
      finish: f ? { offered: Object.keys(f.cost ?? {}), default: f.base ?? null, shade: (e.shade_codes as { shutter?: string } | undefined)?.shutter ?? null, shade_name: null, gloss: false } : null,
      handles: null, parts: null, role: e.role ?? null,
      // (a cost only where V2 makes it: GBR, a grab-rails module, has no make cost in its bill)
      ...(c && Number(c.make) > 0 ? { cost: { name: e.name, w: e.w_mm, h: e.h_mm, d: e.d_mm, price: e.price, ...c } } : {}),
    };
  }
  const hb = `// GENERATED by SKU Creator V2's SpaceCraft export (tools/spacecraft-export.ts) on price version ${pv}. Do not edit by hand.
// The units SpaceCraft takes from SKU Creator V2, for Homebook to know a design Send hands it (PD, 16 Nov 2026): each
// joins CATALOGUE (hl-catalogue.js, V1's release) only where V1 has no unit of its code. Prices and costs are V2's.
import { CATALOGUE } from './hl-catalogue.js'
export const CATALOGUE_V2_VERSION = ${JSON.stringify(pv)}
const V2_UNITS = ${JSON.stringify(units)}
for (const [code, u] of Object.entries(V2_UNITS)) if (!(code in CATALOGUE)) CATALOGUE[code] = u
`;
  fs.writeFileSync(HB + '.tmp', hb); fs.renameSync(HB + '.tmp', HB);
  say(`wrote Homebook's V2 units (${Object.keys(units).length}, ${(hb.length / 1e6).toFixed(1)} MB): ${path.relative(path.resolve(ROOT, '..'), HB)}`);
}
// and the design engine's (SpaceCraft v4 for visitors, which designs every home afresh in a worker held to 1.5 GB): the same
// without the units only a designer adds by hand (offer_only: placed by no rule), so a big home designs in time (15 Nov 2026:
// on the whole file, a first design took 1.8 times as long and 280 MB more, and 29 of 198 public homes timed out or stopped)
// (kept: the by-hand units a design lays by code, the washrooms' common basin vanities: SpaceCraft's js/hl_reveal.js
// VANITY_STYLES, PD 15 Nov 2026 "some more common options for the washbasin washrooms"; still in no role list)
const LAID_BY_CODE = new Set(['VSSWB2WDR', 'VSSWB1WDR1TO', 'VSSB1S-V1']);
const byHand = (x: Entry) => !!x.offer_only && !LAID_BY_CODE.has(String(x.code));
const lean = { ...cat, items: cat.items.filter((x) => !byHand(x)), engine: { left_out: cat.items.filter(byHand).length, why: 'units only a designer adds by hand (offer_only)' } };
const leanBody = `/* SpaceCraft's catalogue from SKU Creator V2, for the design engine (generated, never edit by hand): hl_catalogue.js without the
   ${lean.engine.left_out} units only a designer adds by hand. ${at}. */
window.HL_CATALOGUE = ${JSON.stringify(lean)};
`;
fs.writeFileSync(path.join(OUT, 'hl_catalogue.engine.js.tmp'), leanBody); fs.renameSync(path.join(OUT, 'hl_catalogue.engine.js.tmp'), path.join(OUT, 'hl_catalogue.engine.js'));
say(`wrote the engine's, without ${lean.engine.left_out} units only a designer adds (${(leanBody.length / 1e6).toFixed(1)} MB)`);
say(`wrote ${path.relative(path.resolve(ROOT, '..'), path.join(OUT, 'hl_catalogue.js'))} (${(body.length / 1e6).toFixed(1)} MB): ${made} models made, ${kept} kept`);
for (const [r, v] of Object.entries(roles)) say(`  role ${r}: ${v}`);
