// Atom v1.1: each module's price and cost by size (PD, 2 Dec 2026: "add the pricing piece to the modules ... just the
// direct cost price of goods used without calculating wastage and the selling price based on different sizes. Just plug it
// in the modules tab"; on the Vercel copy too, his pick). From Project Atom's module pricing (.data/prices.json, npm run
// prices there, read-only): for every module with a box, at each width step and at its smallest and largest size,
//   list price  Nucleus's own bill with the module's markup (the October 2026 price version, Bengaluru, before any
//               discount), in the reference configuration (Prelam BWR Ply 18 Frosty White carcass; BWP 16 front in Solid
//               Hi Gloss on a suede balancer; its hinge, handle and leg). DesignCafe's modules carry no markup in Nucleus,
//               so they have no list price.
//   cost        the materials in that bill at HomeLane's buying price, as the bill counts them (no wastage, which Nucleus's
//               bill does not add), and no factory work, logistics or installation.
// Each split the way the Modules pages split a module (src/split.mjs): structure and facade (the box, its fronts and
// fillers, every drawer whole with its front and its box, channels and drawer systems, and the hardware on them such as
// hinges) and internals (the inner set and its accessories: pull-outs, baskets, inserts, corner units, bins, which Atom's
// prices keep as one layer). These are Atom's own two sides (SIDE_INNER and SIDE_FRONT in its src/prices.mjs), the box
// moved to the front's side. Only these totals go into this app's .data/prices.json: never a markup, a rate or an input's
// price.
//   npm run prices
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const ATOM = process.env.ATOM_DIR ?? path.resolve(ROOT, '../Catalogue Consolidation Alterego');
export const OUT = path.join(ROOT, '.data', 'prices.json');
const SF = ['box', 'drawer', 'drawer front', 'front', 'filler'], IN = ['inner', 'accessory'];

/** the compact prices: per module id, rows of [width, height, depth, structure and facade list, internals list,
 * structure and facade cost, internals cost], list prices null where the module has none */
export function buildPrices(src) {
  const ix = (k) => src.row.indexOf(k), r0 = (x) => Math.round(x);
  for (const k of [...SF, ...IN]) if (ix(k) < 0 || ix(`${k} cost`) < 0) throw new Error(`prices: no ${k} column in Atom's prices`);
  const row = (r, listed) => { const s = (ks, c) => r0(ks.reduce((n, k) => n + (r[ix(c ? `${k} cost` : k)] ?? 0), 0));
    return [r[0], r[1], r[2], listed ? s(SF) : null, listed ? s(IN) : null, s(SF, true), s(IN, true)]; };
  const modules = {};
  for (const st of src.structures) for (const m of st.modules) {
    if (!m.ladder?.length) continue;
    const listed = !!m.priced;
    modules[m.id] = { b: m.brand, l: listed ? 1 : 0, steps: m.ladder.map((r) => row(r, listed)), small: m.small ? row(m.small, listed) : null, large: m.large ? row(m.large, listed) : null };
  }
  return { made: new Date().toISOString(), from: src.made, version: src.version, city: src.city, config: String(src.config ?? '').replace(/,?\s*V2 boq\.ts TODAY/, ''), columns: ['width', 'height', 'depth', 'structure and facade, list', 'internals, list', 'structure and facade, cost', 'internals, cost'], modules };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const f = path.join(ATOM, '.data/prices.json');
  if (!fs.existsSync(f)) { console.error("No module prices in Atom yet (npm run prices in Catalogue Consolidation Alterego)."); process.exit(1); }
  const out = buildPrices(JSON.parse(fs.readFileSync(f, 'utf8')));
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(out));
  const ms = Object.values(out.modules);
  console.log(JSON.stringify({ modules: ms.length, withListPrice: ms.filter((m) => m.l).length, HL: ms.filter((m) => m.b === 'HL').length, DC: ms.filter((m) => m.b === 'DC').length, mb: (fs.statSync(OUT).size / 1e6).toFixed(2), version: out.version }));
}
