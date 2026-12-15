// SKU Creator V3's modules, released into SpaceCraft's backend (PD, 11 Dec 2026: "Loops were only to create the modules.
// It should now go and sit in Spacecraft backend, from where we can serve it"). The loops are the factory: this bakes
// every module every built loop makes into SpaceCraft's own module library, SpaceCraft Alterego/modules/, which
// SpaceCraft's server serves (/api/modules, serve-spacecraft.py) with no V3 code at serve time.
//
// A module is one of a loop's configurations without its width (its layout, opening, height, depth, hand and the settings
// the loop carries), on the standard drawer platform (Hettich InnoTech) where the loop offers a maker. Its parts, fronts
// and hardware at every width it is made at are straight runs in the width (SpaceCraft's own format, engine/v3-units.mjs
// drawn() and baker(): a run of widths with the same make-up kept as its two ends, checked every 10 mm between them), so
// SpaceCraft works any width out by itself. The wardrobe internals (WI) go in as their own layer: each wardrobe box with
// each purpose it takes. No price, cost or usage (PD: pricing is a later loop). Live or not is each loop's state in
// data/live.json; a loop not live yet is released marked so (making one live stays PD's review).
//
//   node scripts/spacecraft-modules.mjs [K1 K2 ...]     (all built loops when none is named)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { LOOPS } from '../src/loop.mjs';
import { flatSliding } from '../src/sliding.mjs';
import { baker } from '../../SpaceCraft Alterego/engine/v3-units.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, '../SpaceCraft Alterego/modules');
const LAYERS = new Set(['FX', 'WF', 'K13']);            // layers and the run's parts: not modules of their own
const CLASS = { K1: 'base', K2: 'base', K3: 'base', K4: 'base', K5: 'base', K6: 'base', K7: 'wall', K8: 'wall', K9: 'wall', K10: 'wall', K11: 'wall', K12: 'tall', W1: 'loft', W2: 'wardrobe', W3: 'wardrobe', W4: 'storage', WI: 'internals' };
const live = new Map(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/live.json'), 'utf8')).loops.map((l) => [l.id, l.live_since]));
const asked = process.argv.slice(2);
const ids = Object.keys(LOOPS).filter((id) => !LAYERS.has(id) && (!asked.length || asked.includes(id)));
fs.mkdirSync(OUT, { recursive: true });

// the loop as SpaceCraft's baker reads it: a sliding wardrobe as one unit (its checks still on V3's own build)
// and a wardrobe with its internals as one unit: the box's parts and every internal part (shelves, drawers, packers), each
// rail drawn as a part too (SpaceCraft's drawn() keeps fittings for the hardware list only)
const key6 = (p) => `${p.name}|${(p.box ?? []).join(',')}`;
function withInternals(u) {
  const seen = new Set(u.parts.map(key6)), parts = [...u.parts];
  for (const p of u.internals?.parts ?? []) if (!seen.has(key6(p))) { seen.add(key6(p)); parts.push(p); }
  for (const p of [...parts]) if (p.role === 'fitting' && p.box) parts.push({ ...p, role: 'rail', id: `${p.id ?? p.name}.drawn` });
  return { ...u, parts, _s: u };
}
const wrap = (id, m) => (id === 'W3' ? { ...m, build: (c) => { const s = m.build(c); return Object.assign(flatSliding(s), { _s: s }); }, check: (u) => m.check(u._s ?? u) }
  : id === 'WI' ? { ...m, build: (c) => withInternals(m.build(c)), check: (u) => m.check(u._s ?? u) } : m);
const labelOf = (L, c) => { try { const ls = typeof L.layouts === 'function' ? L.layouts() : L.layouts; return ls?.find((l) => l.key === c.layout && (!l.box || !c.family || l.box === c.family))?.label ?? ls?.find((l) => l.key === c.layout)?.label ?? c.layout; } catch { return c.layout; } };
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 10);

const index = { made: new Date().toISOString(), source: 'SKU Creator V3, scripts/spacecraft-modules.mjs (read-only from V3; never edit)', format: 'engine/v3-units.mjs drawn() shapes; segs are straight runs in the width', loops: {}, modules: [] };
if (fs.existsSync(path.join(OUT, 'index.json'))) { const old = JSON.parse(fs.readFileSync(path.join(OUT, 'index.json'), 'utf8')); if (asked.length) { index.loops = old.loops; index.modules = old.modules.filter((x) => !asked.includes(x.loop)); } }

for (const id of ids) {
  const t0 = Date.now(), L = LOOPS[id], m = wrap(id, L);
  let cs = L.configs();
  if (id === 'WI') cs = cs.filter((c) => c.purpose);       // the internals by purpose (the grammar's free specs stay V3's page)
  // one module per configuration without its width, on the standard maker where there is a choice
  const groups = new Map();
  for (const c of cs) { const { W, maker, ...rest } = c, k = JSON.stringify(rest); const g = groups.get(k); if (!g) groups.set(k, { rest, makers: new Map([[maker, [W]]]) }); else (g.makers.get(maker) ?? g.makers.set(maker, []).get(maker)).push(W); }
  const loops = { [id]: { m, configs: cs } }, B = baker(loops, { bom: true }), units = {};
  let n = 0, empty = 0;
  for (const { rest, makers } of groups.values()) {
    const maker = makers.has('hettich') ? 'hettich' : [...makers.keys()][0];
    let widths = [...new Set(makers.get(maker))].sort((a, b) => a - b);
    // a sliding wardrobe splits its width into boxes in whole millimetres (not a straight line): baked at every millimetre
    if (id === 'W3') widths = Array.from({ length: widths.at(-1) - widths[0] + 1 }, (_, i) => widths[0] + i);
    const tpl = { ...rest, ...(maker !== undefined ? { maker } : {}) };
    const key = `${id}|${L.rulesVersion ?? ''}|${JSON.stringify(tpl)}`;
    let b; try { b = B.bake(id, { tpl, widths }); } catch (e) { empty++; continue; }
    if (!b.segs.length) { empty++; continue; }
    const mid = `${id}-${hash(key)}`;
    units[mid] = { segs: b.segs, ...(b.known.length ? { v3musts: b.known } : {}) };
    index.modules.push({ id: mid, loop: id, class: CLASS[id], live: live.has(id), label: labelOf(L, tpl), layout: tpl.layout ?? null, opening: tpl.opening ?? null,
      H: tpl.H ?? null, D: tpl.D ?? null, hand: tpl.hand ?? null, maker: maker ?? null, makers: [...makers.keys()].filter(Boolean), settings: tpl, widths: [b.made[0], b.made.at(-1)], madeAt: b.made.length });
    n++;
  }
  const file = `${id.toLowerCase()}.json`;
  fs.writeFileSync(path.join(OUT, file), JSON.stringify({ loop: id, rules: L.rulesVersion ?? null, shapes: B.shapes, units }));
  index.loops[id] = { title: L.title, class: CLASS[id], box: L.box ?? null, rules: L.rulesVersion ?? null, live: live.has(id), liveSince: live.get(id) ?? null, file, modules: n, refused: empty };
  console.log(`${id}: ${n} modules (${empty} made at no width), ${B.shapes.length} shapes, ${Math.round(fs.statSync(path.join(OUT, file)).size / 1024)} KB, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

// the front types' own rules, for SpaceCraft's server to put a front type on a module (its thickness, look, frame, the
// largest front it is made to, and the glasses): V3's src/rules/finishes.mjs, as numbers
{
  const { FINISHES, GLASSES } = await import('../src/rules/finishes.mjs');
  const pick = (f) => ({ label: f.label, family: f.family, kind: f.kind, t: f.t, look: f.look, frame: f.frame ?? null, max: f.max ?? null, min: f.min ?? null, edge: f.edge ?? null });
  fs.writeFileSync(path.join(OUT, 'front-types.json'), JSON.stringify({ source: 'SKU Creator V3 src/rules/finishes.mjs', finishes: Object.fromEntries(Object.entries(FINISHES).map(([k, f]) => [k, pick(f)])),
    glasses: Object.fromEntries(Object.entries(GLASSES).map(([k, g]) => [k, { label: g.label, mm: g.mm, look: g.look ?? null, shades: g.shades ?? null }])) }));
}
// the front types each unit takes (SpaceCraft's front picker) and the HomeLane and DesignCafe modules each stands for
for (const f of ['fronts-offer.json', 'module-links.json']) { const p = path.join(ROOT, 'data', f); if (fs.existsSync(p)) fs.copyFileSync(p, path.join(OUT, f)); }
index.modules.sort((a, b) => a.loop.localeCompare(b.loop, 'en', { numeric: true }) || String(a.label).localeCompare(String(b.label)));
index.counts = Object.fromEntries(Object.entries(index.loops).map(([k, v]) => [k, v.modules]));
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index));
fs.writeFileSync(path.join(OUT, 'README.md'), `# SpaceCraft's module library (from SKU Creator V3)

Generated by \`node scripts/spacecraft-modules.mjs\` in SKU Creator V3: never edit. V3's loops make the modules; SpaceCraft
keeps and serves them (\`serve-spacecraft.py\`: \`/api/modules\`, \`/api/modules/<loop>\`, \`/api/modules/unit/<id>?W=<mm>\`).

- \`index.json\`: every module (loop, class, live or not yet, layout, opening, height, depth, hand, the widths it is made at)
- \`<loop>.json\`: each module's parts, fronts and hardware at every width, as straight runs in the width over shared shapes
- \`fronts-offer.json\`: the front types each unit takes; \`module-links.json\`: the HomeLane and DesignCafe modules each stands for

No price, cost or usage. Drilling is V3's, typical, never machine-ready, and not here.
`);
console.log(`${index.modules.length} modules in ${Object.keys(index.loops).length} loops -> ${path.relative(path.resolve(ROOT, '..'), OUT)}`);
