// The SpaceCraft designs behind the estimates, and the two gated files the estimate endpoint reads:
//   spacecraft-projects.raw.json  each design, room by room, as SpaceCraft's quote reads it
//   rates.json                    per-room ranges by tier
//   designs.json                  SpaceCraft designs shown as "estimates for homes like yours"
// Run: node scripts/spacecraft-estimates.mjs          designs them with SpaceCraft's design engine, then derives
//      node scripts/spacecraft-estimates.mjs --raw    derives from spacecraft-projects.raw.json as it is (e.g. what
//                                                     scripts/spacecraft-capture.js posted from the browser)
//
// The designs come from SpaceCraft's single design engine (SpaceCraft Alterego/engine): the designer's canvas run
// headless, so each template home is laid out for each sample brief by the canvas's own buildDesign (its kitchen
// styles, the plan's lessons, the budget fit), on the catalogue release SpaceCraft runs today. Nothing is saved there.
// The plan pictures (public/spacecraft/*.jpg) need a screen: refresh them with scripts/spacecraft-capture.js.
//
// Estimate = SpaceCraft list price of the made-to-measure units, less the discount every
// client gets on the woodwork, plus the design fee (less its discount): the one price
// version every app prices by (SKU Creator's price policy as the engine applied it to each
// design, PD 21 Oct 2026). GST is included in
// SpaceCraft's list prices. The budget-steered discount SpaceCraft applies for a named
// customer is left out, so every design is priced the same way.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const RAW = join(ROOT, 'src/server/gated/spacecraft-projects.raw.json');
const ENGINE = join(ROOT, '../../SpaceCraft Alterego/engine/index.mjs');
const FROM_RAW = process.argv.includes('--raw');

// Each template home for each design-ready sample brief at its own starting grade, and the Kapoor brief again at
// Signature grade (as scripts/spacecraft-capture.js does in the browser). The four homes the site shows (their plan
// pictures are in public/spacecraft); SpaceCraft's test plans stay out.
const HOMES = ['lakeside-3bhk', 'type-b3', 'open-kitchen-3bhk', 'compact-2bhk'];
async function designAll() {
  const { createEngine } = await import(pathToFileURL(ENGINE).href);
  const E = await createEngine();
  const templates = E.run('HOME_TEMPLATES.map(t => ({ id:t.id, name:t.name, bhk:t.bhk, line:t.line }))').filter((t) => HOMES.includes(t.id));
  if (templates.length !== HOMES.length) throw new Error(`SpaceCraft has no template ${HOMES.filter((h) => !templates.some((t) => t.id === h)).join(', ')}`);
  const release = (E.catalogue().release || {}).id, fee = E.run('(window.HL_POLICY && HL_POLICY.design_fee) || null');
  const read = E.run(`(function(t, customer, grade){
    const data = buildQuoteData(), q = quoteTotals();
    const sum = (items, f) => Math.round(items.filter(f).reduce((s, i) => s + (i.price || 0), 0));
    return { template:t.id, home:t.name, bhk:t.bhk, line:t.line, customer, persona:currentParams && currentParams.summary, grade, finish:currentParams && currentParams.finish, budget:q.budget,
      rooms: Object.entries(data).map(([room, items]) => ({ room,
        modular: sum(items, i => i.kind === 'mod' && i.cat === 'modular'), appliance: sum(items, i => i.cat === 'appliance'), furnAccepted: sum(items, i => i.kind === 'furn' && i.accepted),
        units: items.filter(i => i.kind === 'mod').reduce((s, i) => s + (i.parts || 1), 0), names: items.filter(i => i.kind === 'mod').map(i => i.name).slice(0, 12) })),
      totals: { modules:Math.round(q.modules), appliances:Math.round(q.appliances), services:Math.round(q.services), designFee:Math.round(q.designFee), acceptedFurn:Math.round(q.acceptedFurn), listCore:Math.round(q.listCore), payable:q.payable, gst:q.gst, dMod:+q.dMod.toFixed(3), disc:+q.disc.toFixed(3),
        stdMod:q.bands ? +q.bands.mod[0].toFixed(4) : null, dFee:q.dFee != null ? +q.dFee.toFixed(4) : null, offer:q.offer || null },
      unitsPlaced: layer.find('.modular').length }; })`);
  const runs = [];
  for (const k of ['mehta', 'kapoor', 'reddy', 'rao']) for (const t of templates) runs.push({ k, t, luxe: false });
  for (const t of templates) runs.push({ k: 'kapoor', t, luxe: true });
  const out = [];
  for (const { k, t, luxe } of runs) {
    await E.designFromBrief({ brief: k, plan: t.id });
    if (luxe) E.run(`setAllGrade('luxe'); updateSummary();`);
    out.push(Object.assign(JSON.parse(JSON.stringify(read(t, k, luxe ? 'luxe' : E.run('currentParams.startGrade')))), { release, by: 'engine', fee }));
    process.stdout.write('.');
  }
  process.stdout.write('\n');
  await writeFile(RAW, JSON.stringify(out, null, 2) + '\n');
  return out;
}
const raw = FROM_RAW ? JSON.parse(await readFile(RAW, 'utf8')) : await designAll();
// the design fee's rule as the release has it, for a raw file written before it was kept with each design
if (raw[0] && !raw[0].fee) {
  const { default: vm } = await import('node:vm'), ctx = { window: {} };
  vm.runInNewContext(await readFile(join(ROOT, '../../SpaceCraft Alterego/prototype-3/data/hl_catalogue.js'), 'utf8'), ctx);
  const fee = (ctx.window.HL_CATALOGUE.pricing_policy || {}).design_fee || null;
  for (const p of raw) p.fee = fee;
}
const RELEASE = raw[0] && raw[0].release;

// the default woodwork discount and the design fee as the engine priced each design (SKU Creator's price policy),
// the fee spread over the design's woodwork. The fallbacks for a raw file from before the policy are not in this copy.
const STD = (p) => p.totals.stdMod ?? 0, FEE_DISC = (p) => p.totals.dFee ?? 0; // value removed for the public copy
const FEE = (p) => (p.totals.designFee && p.totals.modules ? p.totals.designFee / p.totals.modules : (p.fee && p.fee.pct) ?? 0); // value removed for the public copy
const FACTOR = (p) => 1 - STD(p) + FEE(p) * (1 - FEE_DISC(p));

// Which SpaceCraft runs stand for which tier. Kapoor at Premium is left out: the
// same brief at Signature is the Luxury example.
const TIER = { economy: 'essential', standard: 'comfort', premium: 'comfort', luxe: 'luxury' };
const USE = (p) => !(p.customer === 'kapoor' && p.grade === 'premium');

const BRIEF = {
  mehta: 'Planned for a couple on a firm budget who wanted storage first',
  reddy: 'Planned for a working professional who wanted it practical and tight on cost',
  rao: 'Planned for a family who wanted it to last, with more storage where they use it daily',
  kapoor: 'Planned for a family who wanted it done right once, with premium finishes throughout',
};
const GRADE_WORDS = { economy: 'Pre-lam', standard: 'Standard', premium: 'Premium', luxe: 'Signature' };

const bucket = (label) =>
  label === 'Kitchen' || label === 'Utility' ? 'kitchen'
  : /Bedroom|^Dress$/.test(label) ? 'wardrobe'
  : /Living|Dining/.test(label) ? 'living'
  : /Vestibule|Foyer/.test(label) ? 'entrance'
  : /Toilet|Bathroom|Powder/.test(label) ? 'vanity'
  : 'other';
const isBedroom = (label) => /Bedroom/.test(label);
const isBath = (label) => /Toilet|Bathroom|Powder/.test(label);

const round = (n) => Math.round(n / 5000) * 5000;
const projects = raw.filter(USE).map((p) => {
  const b = { kitchen: 0, wardrobe: 0, living: 0, entrance: 0, vanity: 0, other: 0 };
  let bedrooms = 0, baths = 0;
  for (const r of p.rooms) {
    if (r.modular <= 0) continue;
    b[bucket(r.room)] += r.modular;
    if (isBedroom(r.room)) bedrooms++;
    if (isBath(r.room)) baths++;
  }
  // Entrance storage counts with living and dining, but only where SpaceCraft planned living storage.
  if (b.living > 0) { b.living += b.entrance; b.entrance = 0; }
  const units = Object.values(b).reduce((s, v) => s + v, 0) * FACTOR(p);
  // Whole design as SpaceCraft priced it (appliances, services, furniture), at the default discount.
  const full = p.totals.payable + p.totals.modules * (p.totals.dMod - STD(p));
  const hasDress = p.rooms.some((r) => r.room === 'Dress' && r.modular > 0);
  const rooms = [
    b.kitchen && 'Kitchen',
    b.wardrobe && `Wardrobes in ${bedrooms} bedroom${bedrooms === 1 ? '' : 's'}${hasDress ? ' and a dressing area' : ''}`,
    b.living && 'Living, dining and entrance storage',
    b.entrance && 'Shoe storage at the entrance',
    b.vanity && `Vanities in ${baths} bathroom${baths === 1 ? '' : 's'}`,
  ].filter(Boolean);
  return {
    id: `${p.template}-${p.grade}`,
    template: p.template,
    home: p.home,
    bhk: Number(p.bhk.replace(/\D/g, '')),
    line: p.line,
    tier: TIER[p.grade],
    grade: GRADE_WORDS[p.grade],
    brief: BRIEF[p.customer],
    rooms,
    unitCount: p.unitsPlaced,
    units: round(units),
    full: round(full),
    perUnit: {
      kitchen: b.kitchen ? b.kitchen * FACTOR(p) : null,
      wardrobe: bedrooms ? (b.wardrobe * FACTOR(p)) / bedrooms : null,
      living: b.living ? b.living * FACTOR(p) : null,
      vanity: baths ? (b.vanity * FACTOR(p)) / baths : null,
    },
    image: `/spacecraft/${p.template}-${p.grade}.jpg`,
  };
});

const LABELS = { kitchen: 'Kitchen', wardrobe: 'Wardrobe, per bedroom', living: 'Living, dining and entrance storage', vanity: 'Bathroom vanity, per bathroom' };
// Size bands: up to 2BHK reads the compact 2BHK designs; 3BHK and up reads the three 3BHK homes.
const BANDS = { small: (p) => p.bhk <= 2, large: (p) => p.bhk >= 3 };
const rooms = {};
for (const key of Object.keys(LABELS)) {
  rooms[key] = { label: LABELS[key] };
  for (const [band, inBand] of Object.entries(BANDS)) {
    rooms[key][band] = {};
    for (const tier of ['essential', 'comfort', 'luxury']) {
      const v = projects.filter((p) => inBand(p) && p.tier === tier && p.perUnit[key]).map((p) => p.perUnit[key]);
      if (!v.length) { rooms[key][band][tier] = null; continue; }
      let lo = Math.min(...v), hi = Math.max(...v);
      if (hi - lo < lo * 0.15) { const mid = (lo + hi) / 2; lo = mid * 0.9; hi = mid * 1.1; }
      rooms[key][band][tier] = [round(lo), round(hi)];
    }
  }
}

const today = new Date().toLocaleDateString('en-CA');
const made = raw[0] && raw[0].by === 'engine' ? `SpaceCraft's design engine, headless, on catalogue release ${RELEASE}` : 'SpaceCraft prototype-3 in the browser';
const head = (about) => ({ _about: about, status: 'awaiting', checked: today, source: `${raw.length} SpaceCraft projects: 4 template homes designed for 4 customer briefs, plus one brief at Signature grade (${made}, ${today})` });

await writeFile(join(ROOT, 'src/server/gated/rates.json'), JSON.stringify({
  ...head(`GATED. Server-only per-room ranges by tier, rupees including GST and design fee. Derived from SpaceCraft designs (scripts/spacecraft-estimates.mjs): list price less the ${STD(raw[0]) * 100}% discount every client gets plus the design fee (${raw[0].fee && raw[0].fee.on === 'order' ? `${raw[0].fee.pct * 100}% of the order${raw[0].fee.large_from ? `, ${raw[0].fee.large_pct * 100}% from ₹${raw[0].fee.large_from / 1e5}L` : ''}, at most ₹${raw[0].fee.cap / 1e5}L` : `${FEE(raw[0]) * 100}% of the woodwork`}, spread over the woodwork), SKU Creator's one price version. Never import from a page or island.`),
  method: { standardDiscount: STD(raw[0]), designFee: raw[0].fee && raw[0].fee.on === 'order' ? raw[0].fee : FEE(raw[0]), feeDiscount: FEE_DISC(raw[0]), factor: +FACTOR(raw[0]).toFixed(3), offer: raw[0].totals.offer ? { min_order: raw[0].totals.offer.min_order, below: raw[0].totals.offer.below } : null, priceVersion: `SKU Creator's price policy, catalogue release ${RELEASE}`, tiers: TIER, bands: { small: 'up to 2BHK: compact 2BHK designs', large: '3BHK and up: three 3BHK homes' } },
  rooms,
}, null, 2) + '\n');

await writeFile(join(ROOT, 'src/server/gated/designs.json'), JSON.stringify({
  ...head('GATED. SpaceCraft designs shown after the phone number as estimates for homes like yours. Estimates, not customer quotes. Never import from a page or island.'),
  designs: projects.map((d) => ({ ...d, perUnit: Object.fromEntries(Object.entries(d.perUnit).map(([k, v]) => [k, v == null ? null : Math.round(v)])) })),
}, null, 2) + '\n');

console.log(`${projects.length} designs`);
const fmt = (r) => (r ? r.map((n) => (n / 1e5).toFixed(1) + 'L').join('-') : 'none');
for (const [k, r] of Object.entries(rooms)) for (const band of Object.keys(BANDS)) console.log(k.padEnd(9), band.padEnd(6), ['essential', 'comfort', 'luxury'].map((t) => `${t} ${fmt(r[band][t])}`).join(' | '));
for (const p of projects) console.log(p.id.padEnd(34), p.tier.padEnd(9), `units ${(p.units / 1e5).toFixed(1)}L`, `full ${(p.full / 1e5).toFixed(1)}L`, p.rooms.join('; '));
