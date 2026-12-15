// Project Atom: the working catalogue, A and B for each brand, category by category (PD, 1 Dec 2026: "the overarching count
// for catalogue A/B for HomeLane and catalogue A/B for DesignCafe, for each of the categories, in cards ... a list of all the
// different categories ... the pre-work should already be done, and somebody from category should be able to add, delete
// from that, and take it forward. We will order things based on combined utilisation across both brands ... the count of
// projects where it was used").
//   npm run abc        writes .data/abc.json (the server reads it; the page's changes are kept apart, in abc-choices.json)
// Every row is an item of last year's R2P quotes (.data/sim-base.json), or, for boards and decorative prelam, the item the
// 1 Dec review settled on with the codes it folds in. Each row carries the projects that used it in each brand (every home
// that reached R2P in the 12 months, on its R2P quote), its use in its own unit, and the pre-work: A, B or nothing for each
// brand, and why. The pre-work comes from:
//   boards               the 6 boards of the 1 Dec review: HDHMR 16 (shutters), BWR ply 16 (carcass), BWP 16 (wet areas),
//                        MDF-R 16 (HomeLane's laminate fronts), a 6 mm dry back panel and a 6 mm wet-area back panel, A for
//                        both brands (boards are invisible: one spec); each folds in today's codes of that grade and job,
//                        DesignCafe's 12 mm backing ply and 12 mm HDHMR shutters included. Top boards and 18 mm front cores
//                        are left open.
//   prelam colours       the decorative colours only (chosen for a front), one range for both brands (1 Dec): the 15 that
//                        build the most HomeLane projects in full, A for HomeLane and B for DesignCafe (PD, 1 Dec 2026:
//                        "Keep DesignCafe's prelam colours at B, not A"). Inside colours (Frosty White, Lucent Acacia)
//                        are not decorative choices.
//   decorative laminates and fronts (acrylic, membrane, PU and duco, floor to ceiling): the laminate rule
//                        (src/laminates.mjs, 2 Dec 2026): each brand on its own homes, A to 70% of its choices, B to 90%
//                        for HomeLane and 95% for DesignCafe, DesignCafe's Signature shades kept at B, an item in one
//                        brand's A kept at B in the other if its homes chose it; each row with its vendor and swatch.
//   everything else      the 70% scenario: the platform's rules (src/solver.mjs), each brand solved on its own homes.
// Nothing here is a decision: it is a starting point the category team changes on the page.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { forAgent } from './simapi.mjs';
import { finishRange, LAM_RULE } from './laminates.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, '.data');
export const OUT = path.join(DATA, 'abc.json');
const read = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
const readIf = (f) => { try { return read(f); } catch { return null; } };
const BRANDS = ['HL', 'DC'];

// ---------- the 6 boards (1 Dec 2026), and where every other board goes
export const SIX = [
  { id: 'hdhmr16', name: 'HDHMR 16 mm', d: 'Raw, 8x4. Shutters, both brands.' },
  { id: 'bwr16', name: 'BWR ply 16 mm', d: "Raw, 8x4. The ply carcass: DesignCafe's commercial ply 16 mm is issued as BWR in the factory." },
  { id: 'bwp16', name: 'BWP 16 mm', d: 'Raw, 8x4. Wet areas: one waterproof grade.' },
  { id: 'mdfr16', name: 'MDF-R 16 mm', d: "Raw, 8x4. Moisture-resistant MDF under HomeLane's laminate fronts." },
  { id: 'back6dry', name: '6 mm back panel, dry areas', d: 'Raw, 8x4. Commercial ply or MDF: the material is the category team\'s call.' },
  { id: 'back6wet', name: '6 mm back panel, wet areas', d: 'Raw, 8x4. BWR or BWP.' },
];
const SIX_WHY = 'One of the 6 boards (1 Dec review): boards are invisible to the customer, so one board per job serves both brands.';
/** which of the 6 a raw board folds into, or the group it is left in (by its Nucleus type, finish and thickness) */
export function boardGroup(e, it, typeName) {
  const t = [it?.type?.name, typeName, e.name].join(' '), fin = it?.finish ?? '', th = it?.thickness ?? e.thickness;
  if (/acrylic/i.test(t)) return { g: 'other', why: 'Acrylic sheet: a front material, decided with the fronts.' };
  if (/solid|rubber/i.test(t)) return { g: 'other', why: 'Solid or rubber wood: special parts, outside the 6 boards.' };
  if (/birch/i.test(t)) return { g: 'other', why: 'Birch ply: outside the 6 boards.' };
  if (/PB-Junior|particle/i.test(t)) return { g: 'other', why: 'Particle board: outside the 6 boards.' };
  if (fin === 'BSL') return { g: 'prelam' };
  const raw = !/OSL|BSF/.test(fin);
  if (raw && (th === 16 || th === 12)) {
    if (/HGP|Hydroguard|HYDMR/i.test(t)) return { g: 'hdhmr16' };
    if (/AQS-MDF-R|Aqua Shield-MDF-R/i.test(t)) return { g: 'mdfr16' };
    if (/Waterproof \+|BWP|Super|Promax|Max/i.test(t) && !/Q BWR|Waterproof {2}Ply/i.test(t)) return { g: 'bwp16' };
    if (/BWR|Commercial|Q[ -]?STD|Q Standard|Waterproof/i.test(t)) return { g: 'bwr16' };
  }
  if (raw && th === 6) {
    if (/Waterproof|BWR|BWP|Super/i.test(t)) return { g: 'back6wet' };
    if (/Commercial|MDF/i.test(t)) return { g: 'back6dry' };
  }
  if (th >= 20) return { g: 'other', why: 'Open: one top board for both brands (HomeLane uses Commercial Ply 23.5 mm, DesignCafe HYDMR 25 mm).' };
  if (th === 18) return { g: 'other', why: 'Front core: decided with the acrylic, membrane and PU fronts.' };
  return { g: 'other', why: 'Outside the 6 boards.' };
}

// ---------- decorative prelam: one range for both brands (1 Dec 2026)
export const PRELAM_15 = ['Peanut', 'Rosa Walnut', 'Snow White', 'Tan', 'Wool', 'Pale Grey', 'Autumn Leaf', 'Toned Blue', 'Ivory', 'Caramel Teak', 'Desert Maple Light', 'Somber Acacia', 'Loto Green', 'Blush', 'Silver Grey'];
export const PRELAM_INSIDE = ['Frosty white', 'Frosty White', 'Lucent Acacia'];
const PRELAM_WHY = 'One prelam range for both brands (1 Dec review): among the 15 colours that build the most HomeLane projects in full. A for HomeLane; B for DesignCafe, whose customers have not chosen prelam before.';
const colourName = (n) => String(n ?? '').replace(/^Samber Acacia \/ /, '').trim();
const isPrelamColour = (e) => e.list === 'laminates' && /^(Prelam colour|pre)$/.test((e.sub ?? '').split(' · ')[0]);

// ---------- the categories, in the order the page shows them
export const CATS = [
  ['boards', 'Boards', 'sq ft', 'The 6 boards of the 1 Dec review, each folding in today\'s codes of its grade and job; every other board below them.'],
  ['prelam-colours', 'Prelam: decorative colours', 'sq ft', 'Colours chosen for a front. One range for both brands; the inside colours are listed apart.'],
  ['prelam-boards', 'Prelam boards: carcass, inside and back', 'sq ft', 'Prelaminated boards in the carcass, inside and back panel colours.'],
  ['lam-decorative', 'Laminates: decorative', 'sq ft', 'Laminates chosen for a front or a visible face. From the laminate rule (2 Dec): each brand on its own homes, with its vendor and swatch.'],
  ['lam-carcass', 'Laminates: carcass and liners', 'sq ft', 'The inside colours laminated on raw boards. From the 70% scenario.'],
  ['lam-other', 'Other finishes', 'sq ft', 'Metal and other finishes, and finishes on quote lines without a matched shade. From the 70% scenario.'],
  ['fronts', 'Acrylic, membrane, PU and floor-to-ceiling', 'sq ft', 'From the laminate rule (2 Dec), each finish family lined up on its own; front lines with no matched shade from the 70% scenario.'],
  ['edgebands', 'Edge bands', 'm', 'From the 70% scenario.'],
  ['handles', 'Handles', 'pieces', 'From the 70% scenario.'],
  ['hardware', 'Hardware and accessory parts', 'pieces', 'From the 70% scenario.'],
  ['glass', 'Glass and legs', 'pieces', 'From the 70% scenario.'],
  ['cabinets', 'Modules', 'pieces', 'Each module family, all its sizes. From the 70% scenario.'],
  ['parts', 'Parts cut to the site', 'pieces', 'From the 70% scenario.'],
];
const lamCat = (e) => { const s = (e.sub ?? '').split(' · ')[0]; return /^(Decorative laminate|dec)$/.test(s) ? 'lam-decorative' : /^(Carcass and liner laminate|car)$/.test(s) ? 'lam-carcass' : 'lam-other'; };
const tierOf = (t) => (t === 'A' || t === 'B' ? t : null);

/** the working catalogue's rows and pre-work, from the sim base, the inputs and the 70% scenario */
export function buildAbc() {
  const A = forAgent(), B = A.base, EL = B.elements, E = (i) => EL[i], sc = A.scen('default'), run = A.run(sc.rules, sc.pins);
  const P = new Map(run.placements.map((p) => [p.e, p]));
  const IN = read('inputs.json'), I = IN.categories.boards, byKey = new Map(I.items.map((x) => [x.key, x]));
  const F = finishRange({ base: B, inputs: IN, wb: readIf('workbooks/finishes.json') });
  // a decorative laminate's or front's pre-work from the laminate rule, with its vendor, range, the team's ABC and swatch
  const fromFinish = (i) => { const f = F.byElement.get(i); if (!f) return null; const x = f.info; return { p: f.p, w: f.w, img: x.img ?? E(i).pic ?? null, hex: x.hex, v: [x.HL.vendor, x.DC.vendor], rg: [x.HL.range, x.DC.range], t: [x.HL.abc, x.DC.abc], sh: f.share, ...(x.note ? { nt: x.note } : {}) }; };
  const TY = new Map((Array.isArray(I.types) ? I.types : Object.values(I.types)).map((t) => [t.id, t]));
  const rows = new Map(), ofEl = new Map();
  const row = (cat, key, init) => { const k = `${cat}|${key}`; if (!rows.has(k)) { const { n, d, p, w, ...more } = init; rows.set(k, { cat, k, n, d: d ?? '', h: [0, 0], u: [0, 0], p: p ?? [null, null], w: w ?? '', of: [], els: [], ...more }); } return rows.get(k); };
  const fromScenario = (e) => { const p = P.get(e); return { p: BRANDS.map((b) => tierOf(p?.[b])), w: BRANDS.map((b) => (tierOf(p?.[b]) ? p.why?.[b]?.[0] ?? '' : '')) }; };
  // decorative colours: which names are decorative (a front choice), to keep their prelam boards with the colour
  const decoColours = new Set(EL.filter(isPrelamColour).map((e) => colourName(e.name)).filter((n) => !PRELAM_INSIDE.includes(n)));
  for (const n of PRELAM_15) if (!decoColours.has(n)) throw new Error(`prelam: ${n} is not a decorative colour in this year's quotes`);
  for (const s of SIX) row('boards', `six:${s.id}`, { n: s.name, d: s.d, p: ['A', 'A'], w: SIX_WHY });
  // every colour's row first, with its pre-work, so the boards made in it join the same row
  for (const e of EL.filter(isPrelamColour)) {
    const col = colourName(e.name), inside = PRELAM_INSIDE.includes(col), in15 = PRELAM_15.includes(col);
    const r = row('prelam-colours', `colour:${col}`, { n: col, d: inside ? 'An inside colour' : '', p: in15 ? ['A', 'B'] : [null, null], w: in15 ? PRELAM_WHY : inside ? "HomeLane's inside colour: its boards are under Prelam boards." : 'Not in the 15.' });
    if (!r.img && e.pic) { r.img = e.pic; r.hex = e.hex ?? null; }
  }
  EL.forEach((e, i) => {
    let r = null;
    if (e.list === 'boards' || e.list === 'prelam') {
      const it = byKey.get(e.key), ty = TY.get(it?.type?.id);
      const g = e.list === 'prelam' ? { g: 'prelam' } : boardGroup(e, it, ty?.name);
      if (g.g === 'prelam') {
        // a prelam board in a decorative colour, on a board a shutter can be made of, is that colour's; the rest are carcass, inside and back
        const col = colourName(it?.colour ?? '');
        if (decoColours.has(col) && ty?.shutter) { r = row('prelam-colours', `colour:${col}`, { n: col }); r.of.push(e.name); ofEl.set(i, r); return; }
        r = row('prelam-boards', e.key, { n: e.name, d: [ty?.name, it?.backPanel ? 'back panel' : null].filter(Boolean).join(' · '), ...fromScenario(i) });
      } else if (g.g === 'other') r = row('boards', e.key, { n: e.name, d: ty?.name ?? '', p: [null, null], w: g.why });
      else { r = rows.get(`boards|six:${g.g}`); r.of.push(`${e.name}${e.homes.HL ? ' (HomeLane)' : ''}${e.homes.DC ? ' (DesignCafe)' : ''}`); }
    } else if (isPrelamColour(e)) r = rows.get(`prelam-colours|colour:${colourName(e.name)}`);
    else if (F.byElement.get(i)?.into != null) { const t = F.byElement.get(i).into, te = EL[t]; r = row(lamCat(te), te.key, { n: te.name, d: (te.sub ?? '').split(' · ').slice(1).join(' · '), ...fromFinish(t) }); r.of.push(`${e.name} (${(e.sub ?? '').split(' · ').slice(2).join(' · ') || e.key.split('|').pop()}): ${F.byElement.get(i).w[0]}`); }
    else if (e.list === 'laminates') r = row(lamCat(e), e.key, { n: e.name, d: [(e.sub ?? '').split(' · ').slice(1).join(' · '), lamCat(e) === 'lam-other' && !e.sub ? 'not matched to a Nucleus shade' : ''].filter(Boolean).join(' · '), ...(fromFinish(i) ?? { ...fromScenario(i), img: e.pic ?? null, hex: e.hex ?? null }) });
    else r = row(e.list, e.key, { n: e.name, d: e.sub ?? '', ...(fromFinish(i) ?? fromScenario(i)), ...(e.list === 'fronts' && !F.byElement.has(i) ? { img: e.pic ?? null, hex: e.hex ?? null } : {}) });
    r.els.push(i); ofEl.set(i, r);
    BRANDS.forEach((b, j) => { r.u[j] += e.units[b] ?? 0; });
  });
  // projects: every home counted once per row, from its quote's needs
  for (const [b, ns] of B.homeNeeds) {
    const j = BRANDS.indexOf(b), hit = new Set();
    for (const k of ns) { const r = ofEl.get(B.needs[k][0]); if (r && r.els.includes(B.needs[k][0])) hit.add(r); }
    for (const r of hit) r.h[j]++;
  }
  const cats = CATS.map(([id, label, unit, note]) => {
    const rs = [...rows.values()].filter((r) => r.cat === id).map(({ cat, els, ...r }) => ({ ...r, u: r.u.map((x) => Math.round(x * 10) / 10), of: r.of.length ? r.of : undefined }))
      .sort((a, c) => (c.h[0] + c.h[1]) - (a.h[0] + a.h[1]) || (c.u[0] + c.u[1]) - (a.u[0] + a.u[1]) || a.n.localeCompare(c.n));
    const g = id === 'lam-decorative' ? 'laminates' : id === 'fronts' ? 'fronts' : null;
    // the laminate rule's tabs carry their prep, so the server can work the pre-work out again at lines tried on the page
    const prep = g ? { ...F.prep[g], items: F.prep[g].items.map(({ e, ek, ...x }) => ({ k: `${id}|${ek}`, ...x })) } : null;
    return { id, label, unit, note, rows: rs, ...(g ? { summary: F.summary[g], prep, rule: { lines: LAM_RULE.lines, projects: LAM_RULE.projects, explain: LAM_RULE.explain, version: LAM_RULE.version } } : {}) };
  });
  return {
    made: new Date().toISOString(),
    rule: 'every home that reached R2P in the 12 months to 28 Nov 2026, on its R2P quote; a row\'s projects are the homes that used it',
    homes: B.homes,
    sources: { base: B.made, scenario: "the platform's rules (the 70% scenario), each brand solved on its own homes", review: '1 Dec 2026: the 6 boards and one prelam range for both brands; 2 Dec 2026: decorative laminates and fronts by the laminate rule', vendors: "the category team's finishes workbook (Sub-category Map and All Decorative), else the maker in Nucleus", swatches: "HomeLane's catalogue folder, HomeLane's material library (material_dump_ap.csv), the makers' sites and e-catalogues" },
    cats,
  };
}

// ---------- the page's changes: per row and brand, the tier a person set, kept apart from the pre-work
const TIERS = ['A', 'B', null];
export const who = (s) => { const x = String(s ?? '').trim().slice(0, 60); if (!x || !/^[\p{L}\p{N} .,'()-]+$/u.test(x)) throw new Error('your name: letters, numbers, spaces'); return x; };
/** one change: { key, brand, tier, as } sets that brand's tier (A, B or null for none); { key, brand, reset: true, as } takes it back to the pre-work */
export function applyChoice(cur, b, keys) {
  const c = { rows: {}, log: [], ...(cur ?? {}) }, by = who(b.as), key = String(b.key ?? '');
  if (!keys.has(key)) throw new Error('key: no such row');
  if (!BRANDS.includes(b.brand)) throw new Error('brand: HL or DC');
  const at = new Date().toISOString(), was = c.rows[key]?.[b.brand]?.t;
  if (b.reset) { if (c.rows[key]) { delete c.rows[key][b.brand]; if (!Object.keys(c.rows[key]).length) delete c.rows[key]; } }
  else { const t = b.tier ?? null; if (!TIERS.includes(t)) throw new Error('tier: A, B or none'); c.rows[key] = { ...(c.rows[key] ?? {}), [b.brand]: { t, by, at } }; }
  c.log = [...(c.log ?? []), { key, brand: b.brand, from: was === undefined ? 'pre-work' : was, to: b.reset ? 'pre-work' : b.tier ?? null, by, at }].slice(-5000);
  return c;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const t = Date.now(), out = buildAbc();
  fs.writeFileSync(OUT, JSON.stringify(out));
  const cnt = (rs, j, t) => rs.filter((r) => r.p[j] === t).length;
  console.log(JSON.stringify({ s: (Date.now() - t) / 1000, mb: (fs.statSync(OUT).size / 1e6).toFixed(2), cats: out.cats.map((c) => ({ id: c.id, rows: c.rows.length, HL: [cnt(c.rows, 0, 'A'), cnt(c.rows, 0, 'B')], DC: [cnt(c.rows, 1, 'A'), cnt(c.rows, 1, 'B')] })) }));
}
