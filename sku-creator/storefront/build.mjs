// The storefront prototype's data (PD, 21 Oct 2026: an internal storefront, "every unit must have a textual description,
// which we can use to drive most of the design work via LLMs", and "a price-setting system that gives us justification
// of why it's priced at what"). For each unit picks.mjs names, from SpaceCraft's catalogue release (prototype-3/data/
// hl_catalogue.js: its sizes, finishes, boards, models) and SKU Creator's API (its live version, the price rule's cost
// lines, the rate card those cite), it writes a card:
//   facts      what SKU Creator holds, as it holds it (sizes, boards, finishes, what it is built with)
//   text       the card in words, written from the facts here and never by hand, so it cannot drift from the SKU
//   why        its price: every cost line with its rate's source and whether it is assumed, the markup by class and
//              who decided it, the rule's price and window, the stated price and the reason it differs
//   checks     what the price does not explain: under the floor, over the ceiling, an assumed rate, a jump between two
//              sizes, the same build priced twice, a cove with no cove costed, delivery outweighing the unit
// Every live SKU (PD, 21 Oct 2026: "The storefront should show every SKU, but also you can sort and filter by families,
// groups, and more"), with its MRP struck out and its offer price: the discount every client gets by default, on orders
// of OFFER.min_order and above.
// Writes site/data/index.json (every card, light, for the grid and search), site/data/cards/<code>.json (each card in
// full), site/data/catalogue.txt (every card as text, for an LLM) and site/models/ (the GLBs the release carries inside
// it; SpaceCraft's model and photo files are served from SpaceCraft, not copied). Reads only: nothing changes.
//   node storefront/build.mjs            (SKU Creator's API running on SKU_API, default http://127.0.0.1:4100)

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { DESIGN_FEE, GROUPS, OFFER, TYPES, classify, familyOf, plainName } from './picks.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SC = path.resolve(HERE, '../../SpaceCraft Alterego/prototype-3');
const API = (process.env.SKU_API ?? 'http://127.0.0.1:4100').replace(/\/$/, '');
const SITE = path.join(HERE, 'site'), DATA = path.join(SITE, 'data'), MODELS = path.join(SITE, 'models'), PHOTOS = path.join(SITE, 'photos');

async function get(url, as = 'json') {
  const r = await fetch(API + url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return as === 'json' ? r.json() : Buffer.from(await r.arrayBuffer());
}
const inr = (n) => (n == null || !isFinite(n) ? '' : `₹${Math.round(n).toLocaleString('en-IN')}`);
const pct = (x) => `${x >= 0 ? '+' : ''}${Math.round(x * 1000) / 10}%`;
const r1 = (n) => Math.round(n * 10) / 10;
const mm = (n) => `${Math.round(n).toLocaleString('en-IN')}`;
const x2 = (n) => Math.round(n * 100) / 100;
const lc = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

// ---- the release and the rate card
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(SC, 'data/hl_catalogue.js'), 'utf8'), ctx);
const C = ctx.window.HL_CATALOGUE;
const RATES = await get('/api/rates');
const POLICY = C.pricing_policy;
// the one price version: SKU Creator's offer as the release sent it, else the storefront's stand-in
const OFFER_P = { ...OFFER, ...(POLICY.offer ?? {}), from: POLICY.offer ? `SKU Creator's price policy, release ${C.release?.id}` : 'the storefront (not yet in a release)' };
const CLASS = {
  modular: { label: 'woodwork', made_by: 'Made in our factory' },
  services: { label: 'site services', made_by: 'Done on site' },
  furnishings: { label: 'curtains and soft furnishings', made_by: 'Made to order' },
  furniture: { label: 'loose furniture and décor', made_by: 'Bought' },
  appliances: { label: 'appliances', made_by: 'Bought' },
};
const policyOf = (cls) => POLICY.classes?.[cls] ?? null;
// SpaceCraft's quote engine (engine/quote.js): a piece's offer is priced by the same maths as every quote
const QUOTE = createRequire(import.meta.url)(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'SpaceCraft Alterego', 'engine', 'quote.js'));
const markupOf = (p) => (1 + POLICY.gst_pct / 100) / ((1 - p.discount.max) * (1 - p.margin.target));

/** A cost line's rate as the rate card holds it: its range, its sources, whether it is assumed. */
function rateOf(source) {
  if (!source) return null;
  if (/^https?:/.test(source)) return { link: source };
  if (/^assumed/i.test(source)) return { assumed: true, note: source };
  let x = RATES;
  for (const k of source.split('.')) x = x?.[k];
  if (!x || typeof x !== 'object') return null;
  const link = (x.sources ?? []).find((s) => /^https?:/.test(s)) ?? null;
  return { label: x.label, low: x.low, typical: x.typical, high: x.high, unit: x.unit, assumed: !!x.assumed, note: x.note ?? (x.sources ?? []).find((s) => !/^https?:/.test(s)) ?? null, link };
}
const GROUP_OF = [
  [/^boards\./, 'Board'], [/^(finishes\.|liner|stone)/, 'Finish'], [/^edge_band/, 'Edge band'], [/^hardware\./, 'Hardware'],
  [/^labour\./, 'Fabrication'], [/^delivery\./, 'Delivery and fitting'], [/^site\./, 'Site work'], [/^soft\./, 'Fabric, stitching and fitting'],
  [/^bought\./, 'Delivery and fitting'], [/^assumed/i, 'Buying price'], [/^https?:/, 'Bought in'],
];
const groupOf = (l) => /fixing factory-made wall panels/i.test(l.label) ? 'Delivery and fitting' : (GROUP_OF.find(([re]) => re.test(l.source ?? ''))?.[1] ?? 'Other');
const BOARD = { 'bwr-plywood': 'BWR plywood', 'bwp-plywood': 'BWP plywood', hdhmr: 'HDHMR', mdf: 'MDF', 'particle-board': 'pre-lam particle board' };
const FAMILY = { laminate: 'laminate', 'high-gloss': 'high-gloss laminate', 'thermo-laminate': 'thermo laminate', metallic: 'metallic laminate', acrylic: 'acrylic', pu: 'PU', membrane: 'membrane', veneer: 'veneer', prelam: 'pre-lam', glass: 'lacquered glass' };

// ---- the units: picked by code, or spread across a category's prices
const ENTRIES = { items: C.items, internals: C.internals, ceilings: C.ceilings, surfaces: C.surfaces, wiring: C.wiring, furnishings: C.furnishings, furniture: C.furniture, appliances: C.appliances, fixtures: C.fixtures, props: C.props };
const byCode = (arr, code) => arr.find((x) => x.code === code || (x.aliases ?? []).includes(code));
function autoPick(t) {
  const all = ENTRIES[t.from].filter((x) => x.live !== false && x.price > 0 && !x.closed
    && (!t.auto.category || x.category === t.auto.category) && (!t.auto.type || x.type === t.auto.type) && (!t.auto.name || t.auto.name.test(x.name)));
  // store-sourced first (a real photo and a real price), sample pieces only to fill
  const real = all.filter((x) => (x.thumb_url || x.glb) && !/sample/i.test(`${x.brand ?? ''} ${x.price_basis ?? ''} ${x.name}`) && x.model !== 'generated');
  const pool = (real.length >= t.auto.n ? real : all).slice().sort((a, b) => a.price - b.price);
  const at = t.auto.n === 1 ? [0.5] : t.auto.n === 2 ? [0.3, 0.75] : [0.15, 0.5, 0.85];
  return [...new Set(at.map((q) => pool[Math.min(pool.length - 1, Math.floor(q * pool.length))]).filter(Boolean))].map((e) => ({ code: e.code, name: cleanName(e.name) }));
}
const cleanName = (s) => String(s).replace(/\s*\|.*$/, '').replace(/\s*\((?:sample|[A-Z0-9-]{6,})\)\s*/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
const inCatalogue = (t) => t.auto ? ENTRIES[t.from].filter((x) => x.live !== false && (!t.auto.category || x.category === t.auto.category) && (!t.auto.type || x.type === t.auto.type)).length : null;

// ---- sizes and their prices (as SpaceCraft prices them: its published price scaled by its cost at that size)
const costAt = (at, x) => { if (x <= at[0][0]) return at[0][1]; for (let i = 1; i < at.length; i++) { const [x1, y1] = at[i - 1], [x2, y2] = at[i]; if (x <= x2) return y1 + ((y2 - y1) * (x - x1)) / (x2 - x1); } return at[at.length - 1][1]; };
const AXIS = { w: ['Width', 'at'], h: ['Height', 'at_h'], d: ['Depth', 'at_d'] };
function sizesOf(t, e, list) {
  if (t.from === 'items' && e.sizes) {
    return Object.entries(AXIS).filter(([a]) => e.sizes[a]).map(([a, [label, key]]) => {
      const r = e.sizes[a], at = e.sizes[key], k = (x) => (at && at.length > 1 ? costAt(at, x) / costAt(at, r.built) : x / r.built);
      return { axis: a, label, min: r.min, max: r.max, step: r.step, ref: r.built, at_min: Math.round(list * k(r.min)), at_max: Math.round(list * k(r.max)), by: at && at.length > 1 ? 'its cut-list cost at each size' : 'pro rata' };
    });
  }
  if (t.from === 'ceilings' && e.grid) {
    const W = e.room_w, D = e.room_d, g = typeof e.grid === 'string' ? JSON.parse(e.grid) : e.grid;
    const at = (w, d) => g[Math.max(0, W.findIndex((x) => x >= w))][Math.max(0, D.findIndex((x) => x >= d))];
    return [{ axis: 'room', label: 'Room', min: `${mm(W[0])} × ${mm(D[0])}`, max: `${mm(W.at(-1))} × ${mm(D.at(-1))}`, step: W[1] - W[0], ref: '3,600 × 3,000', at_min: at(W[0], D[0]), at_max: at(W.at(-1), D.at(-1)), by: 'its rates at each room size' }];
  }
  if (t.from === 'furnishings' && e.at) {
    const [lo, hi] = e.w_range ?? [e.at[0][0], e.at.at(-1)[0]];
    return [{ axis: 'w', label: 'Window width', min: lo, max: hi, step: e.at[1][0] - e.at[0][0], ref: e.w_mm, at_min: costAt(e.at, lo), at_max: costAt(e.at, hi), by: 'its fabric, panels, rod and fitting at each width (whole panels)' },
      ...(e.drops?.length ? [{ axis: 'drop', label: 'Drop', min: Math.min(...e.drops), max: Math.max(...e.drops), step: null, ref: e.drop_mm, at_min: null, at_max: null, by: 'the drops it is made in' }] : [])];
  }
  if (t.from === 'internals' && e.bay) return [{ axis: 'bay', label: 'Bay width', min: e.bay.w[0], max: e.bay.w.at(-1), step: e.bay.w[1] - e.bay.w[0], ref: e.params?.bay_w_mm, at_min: null, at_max: null, by: 'its board and fittings at each bay size' }];
  return [];
}

/** How its price follows its size, in a phrase. */
function shapeOf(t, e, v) {
  const model = v?.pricing_model ?? e.pricing_model;
  if (t.from === 'surfaces') return { key: 'rate', label: 'By the sq ft' };
  if (t.from === 'wiring') return { key: 'rate', label: 'By the point' };
  if (t.from === 'ceilings') return { key: 'made', label: 'Made to the room' };
  if (t.from === 'furnishings') return { key: 'made', label: 'Made to the window' };
  if (t.from === 'internals') return { key: 'made', label: 'Made to the bay' };
  if (/^PRE-/.test(e.code)) return { key: 'set', label: 'A set of units' };
  if (['furniture', 'appliances', 'fixtures', 'props'].includes(t.from)) return { key: 'bought', label: 'Ready-made' };
  if (e.sizes) return { key: 'made', label: model === 'per_length' ? 'Made to measure, by the running ft' : model === 'per_area' ? 'Made to measure, by the sq ft' : 'Made to measure' };
  return { key: 'one', label: 'One size' };
}

// ---- its stage in the photo room: where it stands, hangs or covers
const APPLIANCE_STAGE = { chimneys: ['wall', 1600], geysers: ['wall', 1500], 'water-purifiers': ['wall', 1200], televisions: ['wall', 900], hobs: ['counter'], sinks: ['counter'], microwaves: ['counter'], 'built-in-ovens': ['counter'], small: ['counter'] };
function stageOf(t, e) {
  if (t.from === 'surfaces') return { mount: 'surface', hex: e.hex, pattern: e.pattern, gloss: /glass/i.test(e.role ?? '') };
  if (t.from === 'wiring') return { mount: 'none' };
  if (t.from === 'ceilings') return { mount: 'ceiling', room_w: 3600, room_d: 3000 };
  if (t.from === 'furnishings') return { mount: 'window', w: e.w_mm, drop: e.drop_mm, kind: e.kind };
  if (t.from === 'fixtures') return e.mount === 'ceiling' ? { mount: 'ceiling-hung' } : { mount: 'wall', y: e.mount_mm ?? 1500 };
  if (t.from === 'appliances') { const [m, y] = APPLIANCE_STAGE[e.type] ?? ['floor']; return { mount: m, y, rot_y: e.rot_y ?? 0 }; }
  if (t.from === 'props') return /WALL-ART/.test(e.code) ? { mount: 'wall', y: 1300 } : /KETTLE/.test(e.code) ? { mount: 'counter' } : { mount: 'floor' };
  if (t.from === 'furniture') return { mount: 'floor', rot_y: e.rot_y ?? 0 };
  return e.mount_mm > 0 ? { mount: 'wall', y: e.mount_mm, rot_y: e.rot_y ?? 0 } : { mount: 'floor', rot_y: e.rot_y ?? 0 };
}

// ---- the price, its justification and its checks
function verdictReason(basis) {
  const b = String(basis ?? '');
  if (/raised to hold the margin floor/i.test(b)) return 'raised to hold the margin floor at the deepest discount (PD, 21 Oct 2026)';
  if (/^override: kb\.price/i.test(b)) return "set to the construction rulebook's price";
  if (/^override/i.test(b)) return b.replace(/^override:\s*/i, '').slice(0, 160);
  if (/HomeLane quote/i.test(b)) return `taken from a HomeLane quote (${(b.match(/\(([^)]*price version[^)]*)\)/) ?? [])[1] ?? 'quoted price'})`;
  if (/price rule/i.test(b)) return 'set by the price rule';
  if (/market-rate estimate/i.test(b)) return 'a market-rate estimate from before the price rule';
  if (/sum of its parts/i.test(b)) return 'the sum of its parts';
  if (/^SKU SER-|store/i.test(b)) return `the HomeLane Store's price (${b.replace(/\s*Title:.*$/, '').slice(0, 80)})`;
  if (/^₹|price|special|regular|mrp|offer/i.test(b)) return `the store's selling price (${b.slice(0, 60)})`;
  if (/^Costs ₹/.test(b)) return 'set by the price rule';
  return b.slice(0, 160) || 'not stated';
}

function whyOf(t, e, b, list) {
  const pr = b.price_rule;
  if (!pr) return null;
  const cls = pr.class, p = policyOf(cls);
  const lines = (pr.lines ?? []).map((l) => ({ label: l.label, qty: l.qty, unit: l.unit, rate: l.rate, amount: Math.round(l.amount), class: l.class ?? cls, group: groupOf(l), source: l.source ?? null, rate_card: rateOf(l.source), code: l.code ?? null }));
  const groups = [];
  for (const l of lines) { const g = groups.find((x) => x.group === l.group && x.class === l.class); if (g) g.amount += l.amount; else groups.push({ group: l.group, class: l.class, amount: l.amount }); }
  const byClass = (pr.by_class ?? []).map((x) => ({ ...x, label: CLASS[x.class]?.label ?? x.class }));
  const w = pr.window;
  // a rate (by the sq ft, by the point) is compared on the quantity the rule costed
  const qty = ['surfaces', 'wiring'].includes(t.from) ? (pr.lines?.[0]?.qty ?? 1) : 1, stated = list == null ? null : list * qty;
  const diff = pr.price && stated ? stated / pr.price - 1 : null;
  const reason = verdictReason(e.price_basis);
  const parts = [];
  if (pr.basis === 'parts') parts.push(`A set: each of its ${lines.length || 'several'} parts is priced by the rule at the size it is made at here, and the set is their sum.`);
  else if (pr.full != null) {
    const made = groups.filter((g) => !/Delivery/.test(g.group)).reduce((a, g) => a + g.amount, 0), dl = groups.filter((g) => /Delivery/.test(g.group)).reduce((a, g) => a + g.amount, 0);
    parts.push(pr.basis === 'made' ? `It costs ${inr(pr.full)} made, delivered and fitted: ${inr(made)} to make${dl ? ` and ${inr(dl)} to deliver and fit` : ''}.`
      : /assumed/i.test(lines[0]?.source ?? '') ? `It costs an assumed ${inr(pr.full)} bought, delivered and fitted: its buying price is worked back from its own price at the ${CLASS[cls]?.label} floor, until procurement gives one.`
      : `It costs ${inr(pr.full)} in what goes into it, done and fitted.`);
    if (byClass.length > 1) parts.push(`It is marked up part by part, each part as what it is: ${byClass.map((x) => `${x.label} ${inr(x.cost)} × ${x.markup} = ${inr(x.price)}`).join(', ')}.`);
    else if (p) parts.push(`The markup for ${CLASS[cls]?.label} is ${x2(markupOf(p))}×: a ${Math.round(p.margin.target * 100)}% margin at the deepest discount SpaceCraft gives it (${Math.round(p.discount.max * 100)}%), GST in. Decided by ${p.decided.replace(/^PD, /, 'PD on ')}.`);
  }
  if (pr.price) parts.push(`That makes ${inr(pr.price)}${w ? `, inside a window of ${inr(w.low)} (its ${Math.round(p.margin.floor * 100)}% floor) to ${inr(w.high)} (its ${Math.round(p.margin.ceiling * 100)}% ceiling)` : ''}.`);
  const listed = qty !== 1 ? `${inr(list)} a sq ft, ${inr(stated)} for the ${r1(qty)} sq ft the rule costs` : inr(stated);
  if (stated && pr.price) parts.push(Math.abs(diff) < 0.01 ? `It is listed at ${listed}, the rule's price.` : `It is listed at ${listed} (${pct(diff)} on the rule): ${reason}.`);
  return { class: cls, class_label: CLASS[cls]?.label ?? cls, basis: pr.basis, policy: p ? { margin: p.margin, discount_max: p.discount.max, decided: p.decided, markup: x2(markupOf(p)) } : null,
    lines, groups, by_class: byClass, full: pr.full, rule_price: pr.price, window: w, stated, diff, reason, summary: parts.join(' '), missing: pr.missing ?? null };
}

/** A unit's numbers against each other: what its price does not explain. */
function checksOf(t, e, b, why, list, sizes, costing, twins) {
  const out = [], add = (level, text) => out.push({ level, text });
  const v = b.validation ?? [];
  const under = v.find((i) => i.code === 'E_PRICE_UNDER'), over = v.find((i) => i.code === 'W_PRICE_OVER'), nocost = v.find((i) => i.code === 'W_PRICE_NO_COST'), parts = v.find((i) => i.code === 'W_PRICE_PARTS');
  const w = why?.window;
  if (list == null) { add('info', 'Not sold: a styling piece SpaceCraft places to dress a room, so it has no price to check.'); return out; }
  if (under) add('fail', `Under its margin floor: ${inr(list)} against a floor of ${inr(w?.low)}. It loses money at SpaceCraft's deepest discount.`);
  else if (over) add('warn', `Over its margin ceiling: ${inr(list)} against a ceiling of ${inr(w?.high)} (the rule says ${inr(why?.rule_price)}).`);
  else if (nocost) add('warn', `The price rule could not cost it: ${nocost.message}`);
  else if (parts) add('info', 'Priced by its parts, which follow their own prices.');
  else if (w) add('pass', `Inside its window: ${inr(w.low)} to ${inr(w.high)}.`);
  const assumed = (why?.lines ?? []).filter((l) => l.rate_card?.assumed && l.group !== 'Delivery and fitting' && l.group !== 'Buying price');
  if ((why?.lines ?? []).some((l) => l.group === 'Buying price')) add('info', why.basis === 'parts' ? 'A bought part of the set has an assumed buying price, worked back from its own price.' : "Its buying price is assumed, worked back from its own price at its class's floor, so its price check passes by construction until procurement gives a real one.");
  if (assumed.length) { const amt = assumed.reduce((a, l) => a + l.amount, 0); add(why?.full && amt / why.full > 0.05 ? 'warn' : 'info', `${assumed.length} cost line${assumed.length > 1 ? 's are' : ' is'} assumed (${inr(amt)} of ${inr(why?.full)}): ${assumed.map((l) => `${l.label} at ${inr(l.rate)}`).join('; ')}.`); }
  if ((why?.lines ?? []).some((l) => l.group === 'Delivery and fitting' && l.rate_card?.assumed)) add('info', "Delivery and fitting are Homebook's assumed rates until finance sets them.");
  const dl = (why?.groups ?? []).filter((g) => g.group === 'Delivery and fitting').reduce((a, g) => a + g.amount, 0);
  if (why?.full && dl / why.full > 0.45 && t.from !== 'wiring') add('warn', `Delivery and fitting are ${Math.round((dl / why.full) * 100)}% of what it costs (${inr(dl)} of ${inr(why.full)}): it is delivered and fitted as a whole cabinet.`);
  // a jump between two sizes its other steps do not have
  for (const a of t.from === 'items' && e.sizes ? Object.keys(AXIS) : []) {
    const at = e.sizes[AXIS[a][1]];
    if (!at || at.length < 4) continue;
    const seg = at.slice(1).map(([x, y], i) => ({ from: at[i][0], to: x, rise: y / at[i][1] - 1, per: (y / at[i][1] - 1) / (x - at[i][0]) }));
    const med = seg.map((s) => s.per).sort((p, q) => p - q)[Math.floor(seg.length / 2)];
    const big = seg.filter((s) => med > 0 && s.per > 2.5 * med && s.rise > 0.04).sort((p, q) => q.per - p.per)[0];
    if (big) add('warn', `${AXIS[a][0]} ${mm(big.from)} to ${mm(big.to)} mm: the price rises ${pct(big.rise)}, against about ${pct(med * (big.to - big.from))} for a step that size elsewhere. Its cut list changes there; worth a look.`);
  }
  const model = b.version?.pricing_model;
  if (why?.class === 'modular' && model === 'per_length' && e.sizes && (e.sizes.h || e.sizes.d) && !/dado/i.test(e.role ?? '')) add('warn', "Priced by the running foot: its height and depth don't move its price, though they move its cost.");
  if (t.from === 'ceilings' && e.cove && !(why?.lines ?? []).some((l) => /cove band|with cove/i.test(l.label))) add('fail', 'It has a cove light, but no cove band is costed: the ceiling generator counts none for this layout, so its price leaves the cove out.');
  for (const x of twins) add('warn', `The same build as ${x.code} (${x.name}), priced at ${inr(x.price)}: ${pct(x.price / list - 1)} apart.`);
  if (costing?.check && costing.per_rft != null) {
    const c = costing.check;
    if (/IKEA/i.test(c.label)) add('info', `Market check against ${c.label}: being rechecked. The rate card's IKEA figures are out of date (its 80 cm base links to a 60 cm cabinet).`);
    else add('info', `Market, indicative (${c.label}): ${c.detail}.`);
  }
  if (e.closed) add('info', `Closed to new designs${e.closed_because ? `: ${e.closed_because}` : ''}. Saved designs keep it.`);
  return out;
}

// the same build twice: ceilings and furnishings with the same settings at different prices
const SIG = {
  ceilings: (x) => JSON.stringify([x.layout, x.band_mm, x.drop_mm, x.cove, x.downlights, x.step_mm, x.step_drop_mm, x.round_d_mm]),
  furnishings: (x) => JSON.stringify([x.kind, x.style, x.fabric, x.w_mm, x.drop_mm, x.header]),
};
const twinsOf = (t, e) => (SIG[t.from] ? ENTRIES[t.from].filter((x) => x.code !== e.code && SIG[t.from](x) === SIG[t.from](e) && Math.abs(x.price / e.price - 1) > 0.02) : []);

// ---- the card in words
function facts(t, e, b, costing) {
  const v = b.version, lines = b.price_rule?.lines ?? [], f = {};
  const FIXINGS = /minifix|dowel|shelf support|hanging brackets|anti.?tip|against tipping/i;
  const hw = lines.filter((l) => /^hardware\./.test(l.source ?? '') && !FIXINGS.test(l.label)).map((l) => `${l.unit === 'm' ? `${r1(l.qty)} m of` : r1(l.qty)} ${lc(l.label)}`);
  if (hw.length && !/^PRE-/.test(e.code)) f.hardware = hw;
  const comps = v.geometry?.preset?.components;
  if (comps?.length) f.parts = comps.map((x) => { const pe = Object.values(ENTRIES).flat().find((y) => y.code === x.code); return { code: x.code, name: pe?.name ?? x.code, price: x.price ?? pe?.price ?? null }; });
  const brd = e.boards;
  if (brd?.carcass) f.boards = { zone: brd.zone, carcass: brd.base?.carcass, carcass_options: brd.carcass.options, shutter: brd.base?.shutter, shutter_options: brd.shutter?.options ?? [], by_finish: brd.shutter?.by_finish ?? null };
  if (e.finishes?.cost) {
    const base = e.finishes.base, list = e.price;
    f.finishes = { base, offered: e.finishes.offered ?? [], ladder: Object.entries(e.finishes.cost).map(([fam, c]) => ({ family: fam, label: FAMILY[fam] ?? fam, price: Math.round(list * (c / e.finishes.cost[base])), offered: (e.finishes.offered ?? []).includes(fam), base: fam === base })).sort((p, q) => p.price - q.price) };
  }
  if (e.counter_top === 'kitchen') f.not_included = [`the worktop, priced by the sq ft (board ${inr(POLICY.tops.board_sqft)}, stone ${inr(POLICY.tops.stone_sqft)})`];
  if (lines.some((l) => /^(delivery|bought)\./.test(l.source ?? '') || /deliver/i.test(l.label))) f.included = ['delivery and installation'];
  const ref = (b.references ?? []).find((r) => r.url) ?? null;
  if (ref) f.source = { title: ref.title, url: ref.url };
  if (b.sku.brand) f.brand = b.sku.brand;
  return f;
}

function describe(t, e, b, c) {
  const s = [];
  const dims = e.w_mm && e.h_mm ? `${mm(e.w_mm)} × ${mm(e.h_mm)}${e.d_mm ? ` × ${mm(e.d_mm)}` : ''} mm (W × H × D)` : null;
  if (c.shape.key === 'made' && c.sizes.length && t.from === 'items') s.push(`Made to measure: ${c.sizes.map((z) => `${z.label.toLowerCase()} ${mm(z.min)} to ${mm(z.max)} mm`).join(', ')}.`);
  else if (t.from === 'ceilings') s.push(`Made to the room it is in, from ${c.sizes[0]?.min} mm to ${c.sizes[0]?.max} mm; priced here in a 3,600 × 3,000 mm room, ${e.band_mm} mm band, ${e.drop_mm} mm drop${e.cove ? ', cove light' : ''}${e.downlights ? ', downlights' : ''}.`);
  else if (t.from === 'furnishings') s.push(`Made to the window: ${mm(c.sizes[0]?.min)} to ${mm(c.sizes[0]?.max)} mm wide${e.drops?.length ? `, in drops from ${mm(Math.min(...e.drops))} to ${mm(Math.max(...e.drops))} mm` : ''}; ${e.style} heading, ${e.fabric} fabric, ${e.fullness ? `${e.fullness}× fullness` : ''}, on a ${e.header}.`.replace(/, ,/g, ','));
  else if (t.from === 'internals') s.push(`Fits a wardrobe bay ${mm(c.sizes[0]?.min)} to ${mm(c.sizes[0]?.max)} mm wide; priced here in a ${mm(e.params?.bay_w_mm)} × ${mm(e.params?.bay_h_mm)} mm bay.`);
  else if (dims && c.shape.key !== 'rate') s.push(`${c.shape.key === 'bought' ? '' : 'One size: '}${dims}.`.replace(/^./, (x) => x.toUpperCase()));
  if (c.facts.boards) {
    const bd = c.facts.boards, more = (opts, d) => opts.filter((o) => o !== d).map((o) => BOARD[o] ?? o);
    const pu = bd.by_finish?.pu?.options;
    s.push(`Carcass in ${BOARD[bd.carcass] ?? bd.carcass}${more(bd.carcass_options, bd.carcass).length ? ` (${more(bd.carcass_options, bd.carcass).join(' or ')} on request)` : ''}${bd.shutter ? `; shutters in ${BOARD[bd.shutter] ?? bd.shutter}${more(bd.shutter_options, bd.shutter).length ? ` (${more(bd.shutter_options, bd.shutter).join(' or ')} on request)` : ''}` : ''}${pu?.length === 1 ? `; PU goes on ${BOARD[pu[0]] ?? pu[0]} only` : ''}.`);
  }
  if (c.facts.finishes) { const l = c.facts.finishes.ladder; s.push(`Priced in ${FAMILY[c.facts.finishes.base] ?? c.facts.finishes.base}; can be made in any front finish in the library, ${l.length} families from ${inr(l[0].price)} (${l[0].label}) to ${inr(l.at(-1).price)} (${l.at(-1).label}).`); }
  if (c.facts.hardware && !c.facts.parts) s.push(`Hardware: ${c.facts.hardware.join(', ')}.`);
  if (c.facts.parts) s.push(`Its parts: ${c.facts.parts.map((x) => `${cleanName(x.name)} (${x.code}${x.price ? `, ${inr(x.price)}` : ''})`).join('; ')}.`);
  if (t.from === 'surfaces') s.push(`Priced by the sq ft of wall it covers: ${inr(e.rate_per_sqft)} a sq ft, ${b.price_rule?.lines?.map((l) => l.label.toLowerCase()).join(', ')}.`);
  if (t.from === 'wiring') s.push(`${e.name}. Priced by the point: ${inr(e.rate)} a ${e.unit}.${e.goes_with?.length ? ` Quoted with each ${e.goes_with.join(', ')}.` : ''}`);
  if (c.shape.key === 'bought') s.push(`${c.facts.brand ? `By ${c.facts.brand}. ` : ''}Bought ready-made${c.facts.source ? ` (${c.facts.source.title.replace(/^HomeLane Store:\s*/, 'HomeLane Store: ')})` : ''}.`);
  if (c.shape.key === 'set') s.push('Designed to go together; each part is made and priced on its own, and the set is their sum.');
  if (c.facts.included) s.push('The price includes delivery and installation.');
  if (c.facts.not_included) s.push(`Not included: ${c.facts.not_included.join('; ')}.`);
  return s.join(' ');
}

function asText(c) {
  const L = [];
  L.push(`# ${c.name}`);
  L.push(`code: ${c.code}${c.aliases?.length ? ` (also ${c.aliases.join(', ')})` : ''} · SKU Creator v${c.version_no} · ${c.closed ? 'closed to new designs' : 'live'} · release ${C.release?.id ?? ''} · name ${c.named}`);
  if (c.family_n > 1) L.push(`family: ${c.family_name} (${c.family_n} SKUs: ${c.family_members.slice(0, 6).map((m) => m.code).join(', ')}${c.family_n > 6 ? ' …' : ''})`);
  L.push(`type: ${c.group_label} > ${c.type_label} · ${c.made_by.toLowerCase()} · ${c.shape.label.toLowerCase()}`);
  L.push(`what: ${c.type_what}`);
  L.push(`description: ${c.description}`);
  if (c.sizes.length) L.push(`sizes: ${c.sizes.map((z) => `${z.label.toLowerCase()} ${typeof z.min === 'number' ? mm(z.min) : z.min} to ${typeof z.max === 'number' ? mm(z.max) : z.max} mm${z.step ? ` (${mm(z.step)} mm steps)` : ''}${z.at_min != null && z.at_min !== z.at_max ? `, ${inr(z.at_min)} to ${inr(z.at_max)}` : ''}`).join('; ')}`);
  if (c.facts.finishes) L.push(`finishes: ${c.facts.finishes.ladder.map((x) => `${x.label} ${inr(x.price)}${x.base ? ' (priced in)' : ''}`).join(', ')}`);
  L.push(`price: ${c.price.text}`);
  if (c.why) L.push(`why: ${c.why.summary}`);
  if (c.why?.lines?.length) L.push(`cost lines: ${c.why.lines.map((l) => `${l.label} ${r1(l.qty)} ${l.unit} × ${inr(l.rate)} = ${inr(l.amount)}${l.rate_card?.assumed ? ' (assumed)' : ''}`).join('; ')}`);
  const flags = c.checks.filter((x) => x.level === 'fail' || x.level === 'warn');
  L.push(`checks: ${flags.length ? flags.map((x) => `${x.level === 'fail' ? 'FAIL' : 'look'}: ${x.text}`).join(' | ') : 'none to look at'}`);
  L.push(`search: ${c.search.join(', ')}`);
  return L.join('\n');
}

// ---- build: every live SKU, filed under its type, its family, its offer price
fs.mkdirSync(DATA, { recursive: true }); fs.mkdirSync(MODELS, { recursive: true }); fs.rmSync(PHOTOS, { recursive: true, force: true });
fs.rmSync(path.join(DATA, 'cards'), { recursive: true, force: true }); fs.mkdirSync(path.join(DATA, 'cards'), { recursive: true });
const t0 = Date.now();
const LIVE = new Set((C.coverage?.live ?? []).map((x) => x.id));
const ORDER = ['items', 'internals', 'ceilings', 'surfaces', 'wiring', 'furnishings', 'fixtures', 'appliances', 'furniture', 'props'];
const typeOf = new Map(TYPES.map((t) => [t.key, t]));
const todo = [], seen = new Set();
for (const from of ORDER) for (const e of ENTRIES[from]) {
  if (!LIVE.has(e.sku_id) || seen.has(e.sku_id)) continue;
  seen.add(e.sku_id);
  todo.push({ from, e, t: typeOf.get(classify(from, e)) });
}
// the units each type shows first, with their proposed names
const featured = new Map();
for (const t of TYPES) {
  const mine = todo.filter((x) => x.t === t);
  const picks = t.units ?? (t.auto ? autoPick(t) : (() => { const p = mine.filter((x) => x.e.price > 0).sort((a, b) => a.e.price - b.e.price); return [...new Set([0.15, 0.5, 0.85].map((q) => p[Math.floor(q * p.length)]).filter(Boolean))].map((x) => ({ code: x.e.code, name: null })); })());
  picks.forEach((pk, i) => featured.set(pk.code, { name: t.units ? pk.name : null, rank: i }));
}
const written = new Set();
/** Writes a built file only when it changed (a photo is retaken when its model is newer). */
function writeModel(code, buf) {
  const f = path.join(MODELS, `${code}.glb`);
  written.add(`${code}.glb`);
  if (!fs.existsSync(f) || !buf.equals(fs.readFileSync(f))) fs.writeFileSync(f, buf);
  return `models/${code}.glb`;
}
const nameOf = (from, e) => featured.get(e.code)?.name ?? (from === 'items' ? plainName(e) : from === 'internals' ? `Wardrobe bay: ${e.name}` : cleanName(e.name));

/** One unit's card, from its release entry and its bundle. */
async function cardOf({ from, e, t }) {
  const b = await get(`/api/skus/${e.sku_id}${e.version_id ? `?version=${e.version_id}` : ''}`);
  const v = b.version;
  const costing = b.price_rule?.basis === 'made' && ['items', 'internals'].includes(from) && v.id ? await get(`/api/versions/${v.id}/costing.json`).catch(() => null) : null;
  const list = from === 'surfaces' ? e.rate_per_sqft : from === 'wiring' ? e.rate : (e.price ?? null);
  const shape = shapeOf(t, e, v), sizes = sizesOf(t, e, list);
  const c = {
    code: e.code, aliases: e.aliases ?? b.sku.aliases ?? [], sku_id: e.sku_id, version_id: v.id, version_no: v.version_no, closed: !!e.closed,
    group: t.group, group_label: GROUPS.find((g) => g.key === t.group).label, type: t.key, type_label: t.label, type_what: t.what,
    name: nameOf(from, e), named: featured.get(e.code)?.name ? 'proposed' : ['items', 'internals'].includes(from) ? 'by rule' : 'store', store_name: e.name, category: b.sku.category_name, shape, sizes,
    made_by: CLASS[b.price_rule?.class ?? e.price_class]?.made_by ?? 'Made', price_class: b.price_rule?.class ?? e.price_class,
    dims: { w: e.w_mm ?? null, h: e.h_mm ?? null, d: e.d_mm ?? null }, featured: featured.has(e.code) ? featured.get(e.code).rank : null,
    family: familyOf(from, e, b.sku),
  };
  c.facts = facts(t, e, b, costing);
  c.why = whyOf(t, e, b, list);
  const p = policyOf(c.price_class);
  // the offer: the MRP struck out, the default discount, on orders of the minimum and above; priced by SpaceCraft's quote
  // engine, the one copy of the price maths every app uses (PD, 28 Oct 2026)
  const q = list ? QUOTE.offerFor(list, c.price_class, { ...POLICY, offer: OFFER_P }) : null;
  const deepest = q?.deepest ?? null, off = q?.offer_pct ?? null, offer = q?.offer ?? null;
  const offSmall = q?.small_pct ?? null, small = q?.small ?? null;
  const qty = c.why && ['surfaces', 'wiring'].includes(from) ? (b.price_rule?.lines?.[0]?.qty ?? 1) : 1;
  const offerMargin = offer && c.why?.full ? 1 - c.why.full / ((offer * qty) / (1 + POLICY.gst_pct / 100)) : null;
  c.price = {
    mrp: list, unit: from === 'surfaces' ? 'sq ft' : from === 'wiring' ? e.unit : null, offer, offer_pct: off, offer_margin: offerMargin, min_order: OFFER_P.min_order,
    small, small_pct: offSmall,
    deepest, discount_max: p?.discount.max ?? null,
    at: from === 'ceilings' ? 'in a 3,600 × 3,000 mm room' : from === 'furnishings' ? `for a ${mm(e.w_mm)} mm window, ${mm(e.drop_mm)} mm drop` : from === 'internals' ? `in a ${mm(e.params?.bay_w_mm)} mm bay` : shape.key === 'made' && e.sizes ? `at ${mm(e.w_mm)} × ${mm(e.h_mm)} × ${mm(e.d_mm)}${e.finishes?.base ? `, in ${FAMILY[e.finishes.base] ?? e.finishes.base}` : ''}` : null,
  };
  const per = c.price.unit ? ` a ${c.price.unit}` : '';
  c.price.text = list == null ? 'not priced: a styling piece SpaceCraft places, not sold'
    : `MRP ${inr(list)}${per}, struck out. ${OFFER_P.label} ${inr(offer)}${per}${c.price.at ? ` ${c.price.at}` : ''}: ${Math.round(off * 1000) / 10}% off, the discount every client gets, on orders of ${inr(OFFER_P.min_order)} and above${offerMargin != null ? ` (a ${Math.round(offerMargin * 100)}% margin)` : ''}; ${inr(small)}${per} on an order under ${inr(OFFER_P.min_order)} (${Math.round(offSmall * 1000) / 10}% off, half). To fit a budget SpaceCraft can go to ${inr(deepest)}${per} (${Math.round(p.discount.max * 100)}% off) on an order of ${inr(OFFER_P.min_order)} or more, never under the floor.`;
  c.checks = checksOf(t, e, b, c.why, list, sizes, costing, twinsOf(t, e));
  c.description = describe(t, e, b, c);
  c.search = [...new Set([...(t.words ?? []), t.label.toLowerCase(), c.category?.toLowerCase(), c.facts.brand?.toLowerCase(), ...(c.aliases ?? []).map((a) => a.toLowerCase())].filter(Boolean))];
  c.stage = stageOf(t, e);
  // its model, as SpaceCraft draws it: in the release (written here), SpaceCraft's model files (served from there), or
  // SKU Creator's generator (ceilings, curtains, wardrobe bays)
  try {
    if (e.glb && typeof e.glb === 'string' && e.glb.length > 100) c.model = writeModel(e.code, Buffer.from(e.glb, 'base64'));
    else if (e.glb_url && fs.existsSync(path.join(SC, e.glb_url.replace(/\?.*$/, '')))) c.model = `sc/${e.glb_url.replace(/^data\//, '').replace(/\?.*$/, '')}`;
    else if (['ceilings', 'furnishings', 'internals'].includes(from) && v.id) c.model = writeModel(e.code, await get(`/api/versions/${v.id}/model.glb`, 'buf'));
  } catch { c.model = null; }
  if (e.thumb_url && fs.existsSync(path.join(SC, e.thumb_url.replace(/\?.*$/, '')))) c.photo = `sc/${e.thumb_url.replace(/^data\//, '').replace(/\?.*$/, '')}`;
  if (!c.model && c.stage.mount !== 'none' && c.stage.mount !== 'surface') c.checks.push({ level: 'info', text: 'No 3D model to photograph.' });
  c.shot = c.stage.mount === 'none' ? null : `shots/${e.code}.jpg`;
  return c;
}

// a few at a time: SKU Creator's API is one process
const cards = [], missing = [];
let next = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (next < todo.length) {
    const x = todo[next++];
    try { cards.push(await cardOf(x)); } catch (err) { missing.push(`${x.e.code}: ${err.message}`); }
  }
}));
// by type; in a type, the units it shows first, then open ones before those closed to new designs, then by offer price
cards.sort((a, b) => TYPES.findIndex((t) => t.key === a.type) - TYPES.findIndex((t) => t.key === b.type) || (a.featured ?? 99) - (b.featured ?? 99) || a.closed - b.closed || (a.price.offer ?? 0) - (b.price.offer ?? 0));

// families: a store product in its sizes and colours, a paint in its colours; named from what its members share
const fams = new Map();
for (const c of cards) (fams.get(c.family) ?? fams.set(c.family, []).get(c.family)).push(c);
const families = {};
for (const [k, ms] of fams) {
  const brand = ms[0].facts.brand;
  const stem = (s) => String(s).split(/\s+-\s+|\s*\(|\s+by\s+|\s*\|/)[0].trim();
  const name = ms.length === 1 ? ms[0].name : k === 'PNT' ? 'Wall paint, premium matt emulsion' : `${stem(ms[0].store_name)}${brand && !stem(ms[0].store_name).includes(brand) ? ` (${brand})` : ''}`;
  const offers = ms.map((c) => c.price.offer).filter((x) => x != null);
  families[k] = { name, n: ms.length, type: ms[0].type, from: offers.length ? Math.min(...offers) : null, to: offers.length ? Math.max(...offers) : null };
  for (const c of ms) { c.family_name = name; c.family_n = ms.length; c.family_members = ms.slice(0, 80).map((m) => ({ code: m.code, name: m.name, offer: m.price.offer })); }
}
for (const c of cards) { c.text = asText(c); fs.writeFileSync(path.join(DATA, 'cards', `${c.code}.json`), JSON.stringify(c)); }
for (const f of fs.readdirSync(MODELS)) if (!written.has(f)) fs.rmSync(path.join(MODELS, f));

const types = TYPES.map((t) => ({ key: t.key, group: t.group, label: t.label, what: t.what, n: cards.filter((c) => c.type === t.key).length })).filter((t) => t.n);
const light = (c) => ({ code: c.code, name: c.name, named: c.named, group: c.group, type: c.type, family: c.family, shape: c.shape, made_by: c.made_by, price_class: c.price_class,
  mrp: c.price.mrp, offer: c.price.offer, offer_pct: c.price.offer_pct, small: c.price.small, small_pct: c.price.small_pct, unit: c.price.unit, at: c.price.at, range: c.sizes.filter((z) => typeof z.min === 'number' || z.axis === 'room').map((z) => `${z.axis === 'room' ? 'Room' : z.axis === 'drop' ? 'Drop' : z.axis === 'bay' ? 'Bay' : z.axis.toUpperCase()} ${typeof z.min === 'number' ? mm(z.min) : z.min} to ${typeof z.max === 'number' ? mm(z.max) : z.max}`).join(' · '),
  dims: c.dims, fail: c.checks.filter((x) => x.level === 'fail').length, warn: c.checks.filter((x) => x.level === 'warn').length, closed: c.closed, featured: c.featured,
  shot: c.shot, photo: c.photo ?? null, version_no: c.version_no,
  find: [c.code, ...(c.aliases ?? []), c.name, c.store_name, c.type_label, c.group_label, c.family_name, c.category, c.facts.brand, ...c.search, c.description.slice(0, 280)].filter(Boolean).join(' | ') });
const live = LIVE.size;
const meta = { built_at: new Date().toISOString(), release: C.release, live_skus: live, api: API, units: cards.length, missing, offer: OFFER_P,
  design_fee: POLICY.design_fee?.on === 'order' ? POLICY.design_fee : DESIGN_FEE,
  policy: { gst_pct: POLICY.gst_pct, classes: Object.fromEntries(Object.entries(POLICY.classes).map(([k, p]) => [k, { ...p, label: CLASS[k]?.label, markup: x2(markupOf(p)) }])) } };
fs.writeFileSync(path.join(DATA, 'index.json'), JSON.stringify({ meta, groups: GROUPS, types, families, cards: cards.map(light) }));
fs.rmSync(path.join(DATA, 'catalogue.json'), { force: true });
const head = [`HomeLane catalogue: every live SKU (${cards.length}), ${meta.built_at.slice(0, 10)}.`,
  'Each card is written from SKU Creator\'s data, not by hand. The MRP is struck out: each unit sells at its offer price, the discount every client gets, on orders of ' + inr(OFFER_P.min_order) + ' and above, and at half that discount under it (PD, 21 Oct 2026: one price version for every app). "why" gives what it costs us and the markup by class; "checks" lists what the price does not explain.',
  `Markups by class: ${Object.entries(meta.policy.classes).map(([k, p]) => `${p.label} ${p.markup}× (margin ${Math.round(p.margin.floor * 100)}-${Math.round(p.margin.ceiling * 100)}%, offer ${Math.round(p.discount.min * 100)}% off, deepest ${Math.round(p.discount.max * 100)}% off)`).join('; ')}.`, ''];
fs.writeFileSync(path.join(DATA, 'catalogue.txt'), head.join('\n') + cards.map((c) => c.text).join('\n\n') + '\n');
console.log(`${cards.length} of ${live} live SKUs in ${types.length} types and ${Object.keys(families).length} families, ${((Date.now() - t0) / 1000).toFixed(0)} s; ${cards.filter((c) => c.model).length} with a model, ${cards.filter((c) => c.photo).length} with a store photo`);
console.log(`checks: ${cards.filter((c) => c.checks.some((x) => x.level === 'fail')).length} fail, ${cards.filter((c) => c.checks.some((x) => x.level === 'warn')).length} to look at`);
if (missing.length) console.log(`not built: ${missing.slice(0, 20).join('; ')}`);
