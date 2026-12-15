// SKU Creator V3: writes data/fronts-offer.json, the front types every unit offers, for SpaceCraft's front picker (loop
// FX over the kitchen and storage units, loop WF over the loft and wardrobes; PD 11 Dec 2026: "the fascia change will be
// enabled on the Spacecraft frontend ... based on which units allow for it").
// Per loop, layout and opening: the class's types (never more: a type the class doesn't take is not listed, so it is
// never shown), each with its glass shades and the sizes it is refused at, with why in plain words. SpaceCraft shows a
// unit the types listed for it, greyed with the reason at a size that is refused. The live answer for one unit at any
// size is GET /api/fronts on V3's server; this file is the whole catalogue at once, rebuilt with the rules.
import fs from 'node:fs';
import path from 'node:path';
import * as FX from '../src/loops/fx.mjs';
import * as WF from '../src/loops/wf.mjs';
import { CLASSES, OFFER, classOf, typeKey, FX_RULES_VERSION } from '../src/rules/fronts-offer.mjs';
import { FINISHES, GLASSES, TINTS, LACQUER, WF_RULES_VERSION } from '../src/rules/finishes.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const units = {};
const one = (c, why) => {
  const k = `${c.base}|${c.layout}|${c.opening}`;
  const u = (units[k] ??= { loop: c.base, cls: classOf(c.base), layout: c.layout, opening: c.opening, types: {} });
  const x = (u.types[typeKey(c)] ??= { built: 0, refused: [] });
  if (why) x.refused.push({ W: c.W, H: c.H, D: c.D ?? null, why: why[0] }); else x.built++;
};
for (const L of [FX, WF]) { const s = L.sweepAll(); for (const c of s.built) one(c, null); for (const r of s.refused) one(r.c, r.why); }

const typeOf = (id) => { const [finish, glass = null] = id.split(':'), F = FINISHES[finish], G = glass ? GLASSES[glass] : null;
  return { id, finish, glass, label: G ? `${F.label}, ${G.label.toLowerCase()}` : F.label, family: F.family,
    shades: G?.shades ? G.shades.map((s) => ({ id: `${glass}:${s}`, label: (glass === 'lacquered' ? LACQUER[s] : TINTS[s]).label })) : null }; };
const out = {
  made: new Date().toISOString(), rules: { FX: FX_RULES_VERSION, WF: WF_RULES_VERSION },
  how: 'Show a unit only the types listed for its loop, layout and opening. A type offered: "always" is always made; "by size" is refused at the sizes listed (greyed, with why); "never" is refused at every size V3 tried.',
  classes: Object.fromEntries(Object.entries(CLASSES).map(([k, c]) => [k, { ...c, types: OFFER[k].types, why: OFFER[k].why ?? null }])),
  types: Object.fromEntries([...new Set(Object.values(units).flatMap((u) => Object.keys(u.types)))].map((id) => [id, typeOf(id)])),
  units: Object.values(units).map((u) => ({ ...u, types: Object.fromEntries(Object.entries(u.types).map(([id, x]) => [id, {
    offered: !x.refused.length ? 'always' : x.built ? 'by size' : 'never',
    refused: x.refused.length ? { at: x.refused.slice(0, 12), n: x.refused.length, why: [...new Set(x.refused.map((r) => r.why.replace(/\d+(\.\d+)? x \d+(\.\d+)?/g, 'n x n')))] } : null,
  }])) })),
};
fs.writeFileSync(path.join(ROOT, 'data/fronts-offer.json'), JSON.stringify(out, null, 1));
const n = (w) => out.units.reduce((a, u) => a + Object.values(u.types).filter((t) => t.offered === w).length, 0);
console.log(`data/fronts-offer.json: ${out.units.length} units (loop, layout, opening); type offers always ${n('always')}, by size ${n('by size')}, never ${n('never')}`);
