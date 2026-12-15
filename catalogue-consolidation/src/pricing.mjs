// Catalogue Consolidation, step 2: pricing and margins (loop 2.3; PD, 28 Nov 2026: "go ahead with pricing and margins").
// For every module of every set: what it sells for and what its materials cost, two ways:
//   - on quotes (scripts/modules-margins.sql, .data/modules-use/margins.json): the list price homes were quoted, the net
//     price after each home's own discount, and the buying cost of every line (SAP's valuation price for the line's own
//     item where its RM code gives it, else its line type's measured ratio of buying price to Nucleus base rate);
//   - on the catalogue (src/modules.mjs): Nucleus's bill at the size homes chose most, every line costed at its item's
//     buying price (.data/modules-use/buying.json) or its type's ratio; net at the brand's median discount.
// The margin here is the material margin: net price less the materials' buying cost, over net price. Factory conversion,
// logistics, installation, design and overheads are not in it (no source this tool reads carries them), so a module's
// gross margin is lower than its material margin; a module under the floor on materials is under it on gross margin too.
// Nucleus's base rate is not HomeLane's cost: boards, laminates and hardware buy at about 0.37 to 0.42 of it (measured
// here), which is why the base rate is never used as cost. DesignCafe's lines carry almost no SAP code SAP's views hold,
// so until 1 Dec 2026 its costs took HomeLane's measured ratios (labelled assumed); now (PD: "plug all four in the most
// relevant place") each of its keys is costed on DesignCafe's own buying price from its SKU Insights where its codes or
// descriptions match, else its own ratio for the class (src/designcafe.mjs), and each module's cost moves by its keys'
// change (the cube's module-by-key costs). DesignCafe's factory processing, installation and logistics (SKU Insights,
// April to October 2026, as a share of its modular value) come off its material margin as the margin after conversion;
// HomeLane's are still in no source this tool reads.
// Run: npm run pricing (after npm run modules and npm run designcafe). Writes .data/pricing.json. Reads only.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { dcFactors } from './designcafe.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, '.data');
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const r0 = Math.round, r3 = (n) => Math.round(n * 1000) / 1000;
const mg = (net, cost) => (net > 0 ? r3(1 - cost / net) : null);
export const BANDS = [[-Infinity, 0.3, 'under 30%'], [0.3, 0.4, '30 to 40%'], [0.4, 0.5, '40 to 50%'], [0.5, 0.6, '50 to 60%'], [0.6, 0.7, '60 to 70%'], [0.7, 0.8, '70 to 80%'], [0.8, Infinity, '80% and over']];
const SETS = ['kitchen', 'wardrobes', 'other'];
/** two margins rows of one module (from extracts over different categories) added together */
export function addRows(a, b) {
  const layers = { ...a.layers };
  for (const [k, l] of Object.entries(b.layers)) { const x = layers[k] ?? { list: 0, net: 0, base: 0, cost: 0, known: 0 }; layers[k] = Object.fromEntries(Object.keys(x).map((f) => [f, x[f] + l[f]])); }
  const sum = (f) => a[f] + b[f];
  return { ...a, homes: sum('homes'), list: sum('list'), net: sum('net'), base: sum('base'), cost: sum('cost'), known: sum('known'), own: sum('own'), service: { list: a.service.list + b.service.list, net: a.service.net + b.service.net }, layers };
}
export const bandOf = (m) => BANDS.find(([a, b]) => m >= a && m < b)?.[2] ?? null;

/** a margins row, unpacked: [br, id, homes, list, net, base, cost, known, own, layers] */
export function marginRow(p) {
  const [br, id, homes, sp, net, base, cost, known, own, ly] = p;
  const layers = {};
  for (const x of (ly || '').split(';').filter(Boolean)) { const [k, a, b, c, d, e] = x.split(':'); layers[k] = { list: +a, net: +b, base: +c, cost: +d, known: +e }; }
  // service lines (DesignCafe's assembly and installation charges, any processing charge) are labour, not materials:
  // HomeLane's labour sits inside its markup, so for like for like they are kept out of the material margin and shown apart
  const sv = layers.service ?? { list: 0, net: 0, base: 0, cost: 0, known: 0 };
  return { br, id: +id, homes: +homes, list: +sp - sv.list, net: +net - sv.net, base: +base - sv.base, cost: +cost - sv.cost, known: +known, own: +own, service: { list: sv.list, net: sv.net }, layers: Object.fromEntries(Object.entries(layers).filter(([k]) => k !== 'service')) };
}

/** the Nucleus id of a bill line's item (45 + core rate, 21 + edge band, 25 + hardware, 24 + handle, 27 + leg) and its type */
export function lineItem(key) {
  const [k, id] = String(key).split('.');
  if (k === 'core') return { nid: Number(`45${id}`), type: 'Core Material' };
  if (k === 'front') return { nid: Number(`45${String(id).split('+')[0]}`), type: 'Core Material' };
  if (k === 'eb') return { nid: Number(`21${id}`), type: 'Edgeband' };
  if (k === 'hw') return { nid: Number(`25${id}`), type: 'Hardware' };
  if (k === 'handle') return { nid: Number(`24${id}`), type: 'Hardware' };
  if (k === 'leg') return { nid: Number(`27${id}`), type: 'Hardware' };
  return { nid: null, type: null };
}

/** a bill's buying cost: each line's base cost times its item's own ratio, else its type's (edge band: every line's) */
export function billBuying(lines, buyById, ratios) {
  let cost = 0, known = 0;
  for (const l of lines ?? []) {
    const { nid, type } = lineItem(l.key), b = nid != null ? buyById.get(nid) : null;
    const r = b ? b.buy / b.base : ratios[type] ?? ratios.all;
    cost += l.cost * r; if (b) known += l.cost * r;
  }
  return { cost: r0(cost), known: r0(known) };
}

export function buildPricing() {
  const buying = read(path.join(DATA, 'modules-use/buying.json'), null), margins = read(path.join(DATA, 'modules-use/margins.json'), null), more = read(path.join(DATA, 'modules-use/margins-other.json'), { rows: [] });
  if (!buying || !margins) throw new Error('no buying table or margins extract in .data/modules-use (scripts/modules-margins.sql)');
  const ratios = buying.ratios, disc = buying.discountMedian;
  const buyById = new Map(buying.items.map((b) => [b.nid, b]));
  // the four main categories' extract and the rest's, a module's rows added where it was quoted in both
  const q = new Map();
  for (const p of [...margins.rows, ...more.rows]) { const r = marginRow(p), k = `${r.br}|${r.id}`; q.set(k, q.has(k) ? addRows(q.get(k), r) : r); }
  const names = new Map();
  for (const set of SETS) for (const [br, type, nid, name] of read(path.join(DATA, `modules-use/${set}-materials.json`), { rows: [] }).rows) if (!names.has(Number(nid))) names.set(Number(nid), { name, br, type });
  // DesignCafe's own costs (src/designcafe.mjs): each module's cost moves by its keys' change, from the cube's module-by-key
  // costs at HomeLane's ratios; the share on DesignCafe's own buying prices; its conversion as a share of modular value
  const DCB = read(path.join(DATA, 'designcafe.json'), null), dcf = dcFactors(DCB), dict = read(path.join(DATA, 'cube/keys.json'), []);
  const kOf = new Map(dict.filter((d) => d.br === 'DC').map((d) => [d.k, d.mk])), dcMod = new Map();
  for (const r of read(path.join(DATA, 'cube/module-input.json'), [])) {
    if (r.br !== 'DC' || r.m == null) continue; const x = dcMod.get(r.m) ?? { was: 0, now: 0, own: 0 };
    for (const [k, c] of r.pairs) { const mk = kOf.get(k), f = dcf.get(mk) ?? 1, v = c * f; x.was += c; x.now += v; if (DCB?.keys?.[mk]?.src === 'd') x.own += v; }
    dcMod.set(r.m, x);
  }
  const conv = DCB?.conversion?.allOfModular ?? null;
  const out = { made: new Date().toISOString(), loop: '2.3', ratios, discount: disc, rule: margins.rule, sets: {},
    designcafe: DCB ? { made: DCB.made, months: DCB.conversion?.months ?? [], conversion: DCB.conversion, total: DCB.total } : null };

  for (const set of SETS) {
    const M = read(path.join(DATA, `modules-${set}.json`), null); if (!M) continue;
    const mods = {}, live = M.modules.filter((m) => m.live);
    for (const m of live) {
      const br = m.brand === 'HL' ? 'HL' : 'DC', u0 = q.get(`${br}|${m.id}`), pcs = m.use?.pieces ?? 0;
      // a DesignCafe module on DesignCafe's own costs: its cost and every layer's by its keys' change
      const dm = br === 'DC' ? dcMod.get(m.id) : null, fm = dm?.was > 0 ? dm.now / dm.was : 1;
      const u = u0 && br === 'DC' && fm !== 1 ? { ...u0, cost: u0.cost * fm, layers: Object.fromEntries(Object.entries(u0.layers).map(([k, l]) => [k, { ...l, cost: l.cost * fm }])) } : u0;
      const own = br === 'DC' ? (dm?.now > 0 ? dm.own / dm.now : 0) : null, cv = br === 'DC' && conv != null && u ? u.net * conv : null;
      const hwSp = Object.values(m.use?.layers ?? {}).reduce((a, l) => a + (l.byType?.Hardware?.sp ?? 0), 0), allSp = Object.values(m.use?.layers ?? {}).reduce((a, l) => a + l.sp, 0);
      const quote = u && u.net > 0 ? {
        pieces: pcs, homes: u.homes, list: u.list, net: u.net, cost: u.cost, known: u.known, own: u.own, service: u.service.net ? r0(u.service.net) : 0,
        perPiece: pcs ? { list: r0(u.list / pcs), net: r0(u.net / pcs), cost: r0(u.cost / pcs) } : null,
        margin: mg(u.net, u.cost), listMargin: mg(u.list, u.cost), discount: r3(1 - u.net / u.list), baseOverList: r3(u.base / u.list),
        hwShare: allSp ? r3(hwSp / allSp) : null, assumed: br === 'DC' ? own < 0.5 : u.known < u.cost * 0.5, dcOwn: own != null ? r3(own) : undefined,
        conv: cv != null ? r0(cv) : undefined, afterConv: cv != null ? mg(u.net, u.cost + cv) : undefined,
        layers: Object.fromEntries(Object.entries(u.layers).map(([k, l]) => [k, { net: r0(l.net), cost: r0(l.cost), margin: mg(l.net, l.cost) }])),
      } : null;
      const b = m.bill, bb = b?.lines ? billBuying(b.lines, buyById, ratios) : null, f = disc[br];
      const ratio = bb && b.cost ? bb.cost / b.cost : null;
      const bill = bb ? {
        size: b.size, list: b.total, base: b.cost, buy: bb.cost, known: bb.known,
        marginList: b.total ? mg(b.total, bb.cost) : null, marginNet: b.total ? mg(b.total * f, bb.cost) : null,
        widths: b.total && ratio ? (m.byWidth ?? []).filter((w) => w[1]).map(([w, p, c]) => [w, mg(p * f, c * ratio)]) : [],
      } : null;
      mods[m.id] = { id: m.id, code: m.code, name: m.name, brand: m.brand, group: m.group ?? m.kind, kind: m.kind, carcass: m.carcass, box: m.box, boxDesc: m.boxDesc, quote, bill };
    }
    const all = Object.values(mods);
    // totals, layers, groups and bands, by brand
    const agg = (f) => {
      const o = {};
      for (const br of ['HL', 'DC']) {
        const ms = all.filter((x) => (x.brand === 'HL') === (br === 'HL') && x.quote), keys = new Map();
        for (const x of ms) for (const [k, v] of f(x)) { const a = keys.get(k) ?? { list: 0, net: 0, cost: 0, known: 0, modules: 0, pieces: 0, service: 0, conv: 0 }; a.list += v.list ?? 0; a.net += v.net; a.cost += v.cost; a.known += v.known ?? 0; a.modules++; a.pieces += v.pieces ?? 0; a.service += v.service ?? 0; a.conv += v.conv ?? 0; keys.set(k, a); }
        o[br] = Object.fromEntries([...keys].map(([k, a]) => [k, { ...Object.fromEntries(Object.entries(a).map(([kk, v]) => [kk, r0(v)])), margin: mg(a.net, a.cost), afterConv: a.conv ? mg(a.net, a.cost + a.conv) : null, discount: a.list ? r3(1 - a.net / a.list) : null }]));
      }
      return o;
    };
    const whole = (x) => [['all', { list: x.quote.list, net: x.quote.net, cost: x.quote.cost, known: x.brand === 'HL' ? x.quote.known : x.quote.cost * (x.quote.dcOwn ?? 0), pieces: x.quote.pieces, service: x.quote.service, conv: x.quote.conv ?? 0 }]];
    const totals = agg(whole), groups = agg((x) => [[x.carcass ? x.group : 'Panels and fillers', whole(x)[0][1]]]);
    const layers = agg((x) => Object.entries(x.quote.layers).map(([k, l]) => [k, { net: l.net, cost: l.cost }]));
    const bands = agg((x) => [[bandOf(x.quote.margin), whole(x)[0][1]]]);
    const hwBands = agg((x) => [[x.quote.hwShare == null ? 'unknown' : x.quote.hwShare < 0.1 ? 'under 10%' : x.quote.hwShare < 0.25 ? '10 to 25%' : x.quote.hwShare < 0.5 ? '25 to 50%' : '50% and over', whole(x)[0][1]]]);
    // boxes: every module on a box, weighted by what homes paid
    const byBox = new Map(); for (const x of all.filter((y) => y.box)) byBox.set(x.box, [...(byBox.get(x.box) ?? []), x]);
    const boxes = [...byBox].map(([id, v]) => { const w = v.filter((x) => x.quote), net = w.reduce((a, x) => a + x.quote.net, 0), cost = w.reduce((a, x) => a + x.quote.cost, 0), ms = w.map((x) => x.quote.margin);
      return { box: id, group: v[0].carcass ? v[0].group : 'Panels and fillers', desc: v[0].boxDesc, modules: v.length, used: w.length, net: r0(net), margin: mg(net, cost), lo: ms.length ? Math.min(...ms) : null, hi: ms.length ? Math.max(...ms) : null, top: w.sort((a, b) => b.quote.net - a.quote.net).slice(0, 4).map((x) => x.code) }; })
      .filter((b) => b.used).sort((a, b) => b.net - a.net);
    out.sets[set] = { scope: M.scope, loop: M.loop, totals, groups, layers, bands, hwBands, boxes, modules: mods };
  }
  // the buying table, named
  out.items = buying.items.map((b) => ({ ...b, ratio: r3(b.buy / b.base), name: names.get(b.nid)?.name ?? null }));
  out.checks = checks(out);
  out.principles = pricingPrinciples(out);
  return out;
}

function checks(o) {
  const ms = Object.values(o.sets).flatMap((s) => Object.values(s.modules)), wq = ms.filter((x) => x.quote), hl = wq.filter((x) => x.brand === 'HL');
  const known = hl.reduce((a, x) => a + x.quote.known, 0) / Math.max(1, hl.reduce((a, x) => a + x.quote.cost, 0));
  const own = hl.reduce((a, x) => a + x.quote.own, 0) / Math.max(1, hl.reduce((a, x) => a + x.quote.list, 0));
  const odd = wq.filter((x) => x.quote.margin < -0.5 || x.quote.margin > 0.98);
  const nobill = ms.filter((x) => x.brand === 'HL' && x.bill && x.bill.list && x.bill.marginList == null);
  const pct = (n) => `${Math.round(n * 100)}%`;
  return [
    { t: 'Buying prices measured on clean matches only', ok: true, say: `${o.items.length} items with their own SAP buying price (boards and laminates by sheet size, hardware a piece, ratios kept between 0.05 and 1.5 of the base rate); buying over base: boards ${o.ratios['Core Material']}, laminates ${o.ratios['Family & Variant']}, hardware ${o.ratios.Hardware}, every line ${o.ratios.all}` },
    { t: 'HomeLane\'s quoted cost from items\' own buying prices', ok: known > 0.5 ? true : null, say: `${pct(known)} of HomeLane's material cost on quotes is from items' own buying prices; the rest at their type's ratio (edge bands always)` },
    { t: 'Each home\'s own discount', ok: own > 0.9 ? true : null, say: `${pct(own)} of HomeLane's list value is on homes with their own discount figure; the rest take the brand's median (HomeLane ${o.discount.HL}, DesignCafe ${o.discount.DC} of list)` },
    o.designcafe ? { t: 'DesignCafe on its own costs', ok: true, say: `DesignCafe's modules are costed on its own buying prices from its SKU Insights (${o.designcafe.conversion?.period ?? ''}), its codes or descriptions matched, else its own ratio for the class (${pct(o.designcafe.total.d / o.designcafe.total.cost)} of its material cost at its own price, ${pct(o.designcafe.total.e / o.designcafe.total.cost)} at its ratio, ${pct(o.designcafe.total.hl / o.designcafe.total.cost)} still at HomeLane's: acrylic, membrane, PU and aluminium fronts). Its assembly and installation lines on the quote are labour charged to the home, kept out of the material margin and shown apart` }
      : { t: 'DesignCafe costs at HomeLane\'s ratios', ok: null, say: 'DesignCafe\'s lines carry almost no SAP code SAP\'s views hold, so its costs are assumed at HomeLane\'s measured ratios. Its assembly and installation lines are labour, kept out of the material margin (HomeLane\'s labour sits inside its markup) and shown apart' },
    ...(o.designcafe?.conversion?.allOfModular != null ? [{ t: 'DesignCafe\'s factory, installation and logistics', ok: null, say: `From DesignCafe's SKU Insights, ${o.designcafe.conversion.period}: factory processing ${pct(o.designcafe.conversion.ofModular.factory)}, installation ${pct(o.designcafe.conversion.ofModular.installation)} and logistics ${pct(o.designcafe.conversion.ofModular.logistics)} of modular value (₹${Math.round(o.designcafe.conversion.all / 1e5).toLocaleString('en-IN')} L over ${o.designcafe.conversion.homes.toLocaleString('en-IN')} homes handed over; modular is ${pct(o.designcafe.conversion.modularShare)} of DesignCafe's order value). Spread on each module by what homes paid for it, so a module's margin after conversion is an allocation, not a measured cost; HomeLane's are in no source this tool reads` }] : []),
    { t: 'No margin out of range', ok: !odd.length ? true : null, say: odd.length ? `${odd.length} module${odd.length > 1 ? 's' : ''} with a material margin under -50% or over 98%, to look at` : 'none', list: odd.map((x) => `${x.code} (${x.brand}): ${Math.round(x.quote.margin * 100)}%`) },
    { t: 'Every priced bill has a buying cost', ok: !nobill.length, say: nobill.length ? `${nobill.length} without` : `${hl.length.toLocaleString('en-IN')} HomeLane modules on quotes; every priced bill costed` },
  ];
}

/** the pricing rules the configuration tool will follow, from this loop's evidence: drafts until PD confirms */
function pricingPrinciples(o) {
  const P = [], pct = (n) => (n == null ? 'n/a' : `${Math.round(n * 100)}%`), fmt = (n) => Math.round(n).toLocaleString('en-IN');
  const add = (id, title, rule, evidence, exceptions = '', source = 'This loop: quotes, SAP buying prices and Nucleus\'s bill') => P.push({ id, area: 'Pricing', title, rule, evidence, exceptions, source, status: 'draft' });
  const k = o.sets.kitchen, w = o.sets.wardrobes, ot = o.sets.other, L = (s, br, l) => s?.layers?.[br]?.[l]?.margin;
  const all = (br) => { const t = [k, w, ot].map((s) => s?.totals?.[br]?.all).filter(Boolean); const net = t.reduce((a, x) => a + x.net, 0), cost = t.reduce((a, x) => a + x.cost, 0), list = t.reduce((a, x) => a + x.list, 0); return { net, cost, list, margin: net ? 1 - cost / net : null, disc: list ? 1 - net / list : null }; };
  const hl = all('HL'), dc = all('DC');
  const hw = (s, br, b) => s?.hwBands?.[br]?.[b]?.margin;
  add('P1', 'How Nucleus makes a price', 'A module\'s price is the sum of its lines: each panel\'s board and laminates at their base rate times the module\'s markup for its product and city; edge band and hardware at their base rate, with no markup.', `On quotes every line is quantity x base rate x markup exactly. Markup figures are left out of this public copy.`, 'DesignCafe modules carry no markup in Nucleus\'s module tables; their quoted lines carry one.', 'Quote lines; Nucleus\'s bill through SKU Creator V2');
  add('P2', 'The base rate is not the cost', 'The tool prices on Nucleus\'s base rates and costs on buying prices, never one for the other.', `SAP's buying price over Nucleus's base rate: boards ${o.ratios['Core Material']}, laminates ${o.ratios['Family & Variant']}, hardware ${o.ratios.Hardware} (${o.items.length} items measured).`, 'Edge bands have no buying price on quote lines; they take the measured average until their own codes are matched.');
  add('P3', 'Discounts are part of the price', 'A margin is read after the home\'s discount, not at list.', `HomeLane homes paid ${pct(1 - hl.disc)} of list on woodwork overall (median home ${pct(o.discount.HL)}); DesignCafe homes ${pct(1 - dc.disc)} of their quoted list (median ${pct(o.discount.DC)}).`, 'DesignCafe\'s quoted list already sits close to what homes pay; its own MRP is higher.', 'CATEGORY_WW_AND_ACC; DC_LEAD_CATEGORY_HANDOVER_DATA');
  const dcc = o.designcafe?.conversion?.allOfModular;
  add('P4', 'Material margin by brand', 'Every module shows its material margin after discount; gross margin is lower by factory conversion, logistics, installation and overheads.', `On quotes over 12 months, materials are ${pct(hl.cost / hl.net)} of HomeLane's net price (material margin ${pct(hl.margin)}, ₹${fmt(hl.net / 1e7)} Cr net) and ${pct(dc.cost / dc.net)} of DesignCafe's (${pct(dc.margin)}, ₹${fmt(dc.net / 1e7)} Cr net, ${o.designcafe ? 'on DesignCafe\'s own buying prices' : 'costs assumed'}).${dcc != null ? ` DesignCafe's factory processing, installation and logistics come to ${pct(dcc)} of its modular value, so its margin after conversion is ${pct(dc.margin - dcc)}.` : ''}`, dcc != null ? 'HomeLane\'s factory, logistics and installation cost is in no source this tool reads; DesignCafe\'s is a lump sum a month, spread on modules by value.' : 'No source this tool reads carries factory, logistics or installation cost by module.');
  add('P5', 'Hardware carries the margin down', 'Hardware sells at its base rate with no markup, so a module\'s margin falls as its hardware share rises; drawer systems, pull-outs and accessories are priced to hold a floor on their own.', `HomeLane kitchen modules by hardware share of list: under 10% at ${pct(hw(k, 'HL', 'under 10%'))}, 10 to 25% at ${pct(hw(k, 'HL', '10 to 25%'))}, 25 to 50% at ${pct(hw(k, 'HL', '25 to 50%'))}, 50% and over at ${pct(hw(k, 'HL', '50% and over'))}. Layers: box ${pct(L(k, 'HL', 'box'))}, fronts ${pct(L(k, 'HL', 'front'))}, drawers ${pct(L(k, 'HL', 'drawer'))}, accessories ${pct(L(k, 'HL', 'accessory'))}.`);
  add('P6', 'A configuration\'s price follows its parts', 'Changing an inner set, drawer or front changes the price by that part\'s own lines (its panels at the markup, its hardware at base), and its margin with it, so the tool shows both as the change is made.', `Wardrobes on quotes: box ${pct(L(w, 'HL', 'box'))}, inner set ${pct(L(w, 'HL', 'inner'))}, fronts ${pct(L(w, 'HL', 'front'))}, drawers ${pct(L(w, 'HL', 'drawer'))} material margin (HomeLane).`, '', 'This loop; PD, 28 Nov 2026 (the inner set widget)');
  add('P7', 'Cities are a multiple', 'A city\'s price is Bengaluru\'s times the module\'s city markup; buying prices are one for every city until SAP gives them by plant.', 'Kitchen modules run close to Bengaluru (loop 2.1; figures left out of this public copy).', 'SAP\'s valuation price here is averaged over plants.');
  add('P8', 'A floor every module holds', 'Every configuration holds a floor margin after the usual discount; one under it is repriced or redesigned before it is offered. The floor is PD\'s to set.', 'The page marks modules under the floor set there (no default in this public copy; applied to material margin, which is higher than gross margin).', 'Until the floor is set, it is a marker, not a rule.', 'PD, 13 Oct 2026 (prototypes); to confirm for the catalogue');
  return P;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const t = Date.now(), r = buildPricing();
  fs.writeFileSync(path.join(DATA, 'pricing.json'), JSON.stringify(r));
  for (const [k, s] of Object.entries(r.sets)) { const h = s.totals.HL?.all, d = s.totals.DC?.all; console.log(`pricing (${s.scope}): HomeLane net ₹${(h.net / 1e7).toFixed(1)} Cr, material margin ${Math.round(h.margin * 100)}%; DesignCafe net ₹${(d.net / 1e7).toFixed(1)} Cr, ${Math.round(d.margin * 100)}%`); }
  console.log(`${r.items.length} buying prices; ${((Date.now() - t) / 1000).toFixed(1)} s`);
}
