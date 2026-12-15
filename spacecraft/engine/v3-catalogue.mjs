// SKU Creator V3's live kitchen units, for SpaceCraft to design with (PD, 11 Dec 2026: V3's work ingested into SpaceCraft,
// toward "a system which literally anybody can use to design a home"; SpaceCraft plans kitchens to V3's sizes). Not a
// preview: v3 places these units in its first designs, draws them from V3's own parts, plans the counter to V3's line and
// puts V3's parts in the cut list and BOM (js/v3_units.js). The 3D preview of every loop stays engine/v3-kitchen.mjs.
//
// Only the loops PD has made live (SKU Creator V3's data/live.json: K1, the standard base box, and K2, the base box with a
// full top, as of 11 Dec 2026). A code V3 covers through a loop not live yet keeps SpaceCraft's own unit.
//
// V3 has no price yet: each V3 unit is priced as the SpaceCraft code it stands for (SKU Creator V2's export, its cost at
// each size), on the one price version. So a code is listed with the widths both make it at: V3's range for that unit and
// the V2 code's own.
//
// Per SpaceCraft code: its V3 unit. Per V3 unit: a stable id (its loop, V3's rules version, its configuration key and the
// settings the configuration carries beyond the key), its layout and opening, V3's sizes (box, legs, depth, front), the
// widths V3 makes it at, and its parts, fronts and hardware at every width as straight runs in the width (as the preview's
// bake: a run of widths with the same parts kept as its two ends, checked every 10 mm between them). No price, cost or usage.
// Drilling stays V3's: typical, never a CID, never machine-ready, and not sent here.
//
//   node "SpaceCraft Alterego/engine/v3-catalogue.mjs"        (npm run v3-catalogue at the Protos root)
//   -> prototype-3/data/v3_catalogue.js (window.V3_CATALOGUE)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SC, PROTOS, STEP, loadLoops, scItems, baker, mapCodes, liveLoops } from './v3-units.mjs';
import { widthsFor } from './v3/src/rules/kitchen-base.mjs';
import { RUN, K13_RULES_VERSION, K13_ASSUMED } from './v3/src/rules/kitchen-run.mjs';
import { PRICING } from './v3/src/rules/pricing.mjs';   // V3's price by material, assumed rates and a multiplier (PD, 15 Dec 2026)

const OUT = path.join(SC, 'prototype-3/data/v3_catalogue.js');
// the widths V3 makes a layout at as a matter of course (PD, 11 Dec 2026: "we go with standard sizes for the more expensive
// units ... the pullouts, the tandem drawers, and some of those more expensive accessories"): a pull-out's and a basket's
// standard widths, a drawer unit's usual ones (V3's rulebook, kitchen-base.mjs widthsFor); SpaceCraft keeps such a unit to
// them when it lays a run and lets a shutter unit take up the rest (js/hl_reveal.js)
function stdOf(layout, cfg) {
  let w; try { w = widthsFor(layout); } catch { return null; }
  const list = w.kind === 'standard' ? w.list : w.usual || [];
  const pricey = /D|P/.test(String(layout).replace(/[^A-Z]/g, '')) || !!(cfg && (cfg.fitting || cfg.baskets));
  return list.length ? { list, standard: w.kind === 'standard', pricey } : (pricey ? { list: [], standard: false, pricey } : null);
}
const live = liveLoops();
const V = await loadLoops(), items = scItems(), B = baker(V.loops, { bom: true });

const { units, codes, kept } = mapCodes(V, items, B, {
  only: (loop) => live.has(loop),
  alts: true,                                                 // each unit's alternatives inside (a corner fitting, baskets)
  baseH: 750,                                                 // the kitchen's base box: 850 to its top on 100 mm legs, as near the 852 line before as V3 makes
  unit: (e, { m, row }) => {
    const { layout, opening, ...settings } = e.cfg;
    const id = `V3/${e.loop}/${m.rulesVersion}/${row.key}/${JSON.stringify(settings)}`;
    const s0 = B.shapes[e.segs[0].s], a = e.segs[0].a;
    // the unit's sizes, read off its first width (they are V3's constants: the box height, depth, front and legs)
    let i = 0; const fill = (o) => (typeof o === 'number' ? a[i++] : Array.isArray(o) ? o.map(fill) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fill(v)])) : o);
    const d = fill(s0);
    return { id, ref: `${e.loop}-${crypto.createHash('sha1').update(id).digest('hex').slice(0, 8)}`, loop: e.loop, rules: m.rulesVersion, key: row.key, layout, opening: e.opening, label: e.label,
      cfg: e.cfg, range: e.range, widths: e.widths, std: stdOf(layout, e.cfg), box: { H: d.H, legs: d.lift, D: d.D, tf: d.tf }, segs: e.segs, ...(e.v3musts ? { v3musts: e.v3musts } : {}) };
  },
});

// the widths SpaceCraft may make each code at as V3's unit: V3's range and the V2 code's own, both (a code that shares none
// stays SpaceCraft's own)
const out = {};
for (const [k, c] of Object.entries(codes)) {
  const U = units[c.u], it = items.get(k), w = it.sizes?.w;
  // V3's own range, in 1 mm steps (PD, 14 Dec 2026: "all the units that we build here should have a min/max and a 1 mm step
  // jump allowed"; "focus on V3"): no longer cut to the V2 code's widths. Past the code's own range it is priced as the code
  // scaled, an estimate until V3 prices by material (PD: "When we price, it will be based on the amount of material used")
  const lo = U.range[0], hi = U.range[1];
  out[k] = { ...c, w: [lo, hi], code: w ? [w.min, w.max] : [it.w, it.w] };
}
const withAlts = (us) => new Set(us.flatMap((u) => [u, ...((units[u] && units[u].alts) || []).map((a) => a.u)]));
const used = withAlts(Object.values(out).map((c) => c.u));
for (const u of Object.keys(units)) if (!used.has(u)) delete units[u];

// the kitchen's base line, V3's (PD, 11 Dec 2026: SpaceCraft plans kitchens to it): the box most of the live base units
// (K1 to K6, on legs) stand on. Every loop came live on 11 Dec 2026 (PD: "Bring all of V3's units ... into Spacecraft as a
// first step", 12 Dec 2026), so the wall units, the tall units and the lofts come too, each on its own box (unit.box: its
// height, legs, depth and front); a base unit V3 builds on another box (the other grades' 650 and 550 mm boxes) would stand
// off the counter's line, and keeps SpaceCraft's own unit, said why
const BASE_LOOPS = new Set(['K1', 'K2', 'K3', 'K4', 'K5', 'K6']);
const isBase = (u) => BASE_LOOPS.has(u.loop);
const tally = new Map(); for (const c of Object.values(out)) { const u = units[c.u]; if (isBase(u)) { const k = JSON.stringify(u.box); tally.set(k, (tally.get(k) || 0) + 1); } }
if (!tally.size) { console.error('v3 catalogue: no live base unit: the kitchen has no line'); process.exit(1); }
const box = JSON.parse([...tally.entries()].sort((a, b) => b[1] - a[1])[0][0]);
for (const [k, c] of Object.entries(out)) { const u = units[c.u]; if (isBase(u) && JSON.stringify(u.box) !== JSON.stringify(box)) { kept[k] = `${u.loop} builds it on a ${u.box.H} mm box, off the kitchen's ${box.H} mm line`; delete out[k]; } }
const used2 = withAlts(Object.values(out).map((c) => c.u));
for (const u of Object.keys(units)) if (!used2.has(u)) delete units[u];
const line = { box: box.H, legs: box.legs, top: box.H + box.legs, D: box.D, tf: box.tf, depth: box.D + box.tf };

const loopsOut = Object.fromEntries([...live.keys()].filter((id) => V.loops[id]).map((id) => { const { m } = V.loops[id]; return [id, { title: m.title, box: m.box, rules: m.rulesVersion ?? null, since: live.get(id) }]; }));
// the run's own parts, loop K13 (live 11 Dec 2026): its counter top (600 deep, slabs at most 3,000 long, no piece under 300,
// joints at a unit's edge at least 100 clear of a sink's or a hob's cut-out) and its fillers, as V3's rulebook has them;
// SpaceCraft lays a V3 kitchen's counter by them (js/v3_units.js SCV3.counter)
const run = live.has('K13') ? { loop: 'K13', rules: K13_RULES_VERSION, counter: RUN.counter, filler: RUN.filler, endPanel: RUN.endPanel, skirting: RUN.skirting, assumed: K13_ASSUMED } : null;
const res = { made: new Date().toISOString(), source: 'SKU Creator V3 (read-only), its live loops', step: STEP, loops: loopsOut, line, run, shapes: B.shapes, units, codes: out, kept, pricing: PRICING };
fs.writeFileSync(OUT, `/* generated by engine/v3-catalogue.mjs (${res.made.slice(0, 10)}) from SKU Creator V3's live loops, read-only: never edit. SpaceCraft designs with these units (js/v3_units.js), each priced by material on V3's assumed rates (pricing). */\nwindow.V3_CATALOGUE=${JSON.stringify(res)};\n`);

const byLoop = {}; for (const c of Object.values(out)) { const l = units[c.u].loop; byLoop[l] = (byLoop[l] || 0) + 1; }
console.log(`v3 catalogue: ${Object.keys(out).length} SpaceCraft kitchen codes made as ${Object.keys(units).length} live V3 units (${Object.entries(byLoop).map(([l, n]) => `${l} ${n}`).join(', ')}), on V3's line: box ${line.box} on ${line.legs} legs (${line.top} to its top), ${line.D} deep + ${line.tf} front -> ${path.relative(PROTOS, OUT)} (${Math.round(fs.statSync(OUT).size / 1024)} KB)`);
const flagged = Object.values(units).filter((u) => u.v3musts);
if (flagged.length) console.log(`  V3's own checks fail a must on ${flagged.length} of them at its own widths (as V3 builds them): ${[...new Set(flagged.flatMap((u) => u.v3musts))].join(', ')}`);
const narrowed = Object.entries(out).filter(([k, c]) => { const it = items.get(k), w = it.sizes?.w; return w && (c.w[0] > w.min || c.w[1] < w.max); });
if (narrowed.length) console.log(`  ${narrowed.length} made in fewer widths than SpaceCraft's own (V3's range): ${narrowed.slice(0, 8).map(([k, c]) => `${k} ${c.w[0]}-${c.w[1]}`).join(', ')}${narrowed.length > 8 ? ' …' : ''}`);
