// The shades' colours, from Project Atom (PD, 12 Dec 2026: "I have the exact colours for the HomeLane SKU. Can you just pick
// up those colours and keep them in a record from the Atom, all the catalogue consolidation files?").
//
// SKU Creator's finish library gives a colour for only some shades; the rest drew as one placeholder grey and couldn't be
// matched to a kitchen photo. Atom (Catalogue Consolidation Alterego) has a colour for many of them: SKU Creator's Core
// Finish digitisation, or the colour of the shade's picture in a maker's catalogue, HomeLane's own catalogue folder or
// its material library (its .data/inputs.json, loop 1.2, and .data/pictures.json). This script reads those, read-only,
// and writes one record, prototype-3/data/shade_colours.js (window.SC_SHADE_COLOURS), each colour with where it is from
// and how it was matched. Only flat swatches: the material library's ball renders are left out (below). The canvas fills a shade's missing colour from it (js/finish_library.js, SCShadeColours.fill);
// a colour SKU Creator sends always wins.
//
// Matched only where it is the same shade: by its HomeLane code in the name of a picture in HomeLane's catalogue folder,
// by its maker's code and finish family, or the same décor (maker number and name both the same) in another surface.
// A number alone is never enough (Jade Black 1015 is not RAL 1015 Light Ivory). Anything else stays unmatched and is
// listed by the script. Colours only: no price, cost or use goes in the record (the 50 most used go in as an order, no counts).
//
//   node "SpaceCraft Alterego/engine/shade-colours.mjs"           write the record
//   node "SpaceCraft Alterego/engine/shade-colours.mjs" --missing also list the shades Atom has no colour for
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const HERE = import.meta.dirname, SC = path.resolve(HERE, '..'), PROTOS = path.resolve(SC, '..');
const ATOM = path.join(PROTOS, 'Catalogue Consolidation Alterego/.data');
const CATALOGUES = ['prototype-3/data/hl_catalogue.js', 'prototype-3/data/v2/hl_catalogue.js'].map((f) => path.join(SC, f));
const OUT = path.join(SC, 'prototype-3/data/shade_colours.js');
const args = new Set(process.argv.slice(2));

// HomeLane's material library shows each shade only as a rendered ball (its brightest white renders a mid grey, and Atom's
// colour for it is the whole picture's average, the ground with it: Black Current, a deep plum, came out a pale pinkish
// grey). Only two such shades have a measured colour to calibrate against, so a render's colour is a guess, and it is
// left out (PD, 12 Dec 2026: "just ... the colours that we have actual recognition for ... Not the other colours"). Only
// flat swatches count: SKU Creator's measured colours, the makers' catalogues and websites, HomeLane's own swatch images.
const render = (source) => /material library/i.test(source || '');
let renders = 0;

const N = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const HEX = /^#[0-9a-f]{6}$/i;
// the words in a shade's name that say what it is, not its surface or series
const NOISE = new Set(['HG', 'HGL', 'SD', 'SF', 'GF', 'MR', 'SU', 'AFP', 'MATT', 'MATTE', 'GLOSS', 'HIGH', 'SUEDE', 'TXT', 'LG', 'SM', 'VL', 'THE', 'AND', 'CRYSTAL', 'CONTRAST', 'PREMIUM']);
const words = (s) => String(s || '').toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !NOISE.has(w));
function sameName(a, b) {
  const A = words(a), B = words(b); if (!A.length || !B.length) return false;
  const shared = A.filter((w) => B.includes(w)).length;
  return shared >= Math.min(A.length, B.length);            // every word of the shorter name is in the longer
}
const num = (s) => (String(s || '').match(/\d{3,6}/) || [])[0] || null;
// SpaceCraft's finish (SKU Creator) to Atom's families
const FAMILY = { laminate: ['Laminate', 'Floor to ceiling', 'Other'], 'high-gloss': ['Laminate', 'Floor to ceiling', 'Other'], 'thermo-laminate': ['Laminate', 'Floor to ceiling'],
  acrylic: ['Acrylic'], pu: ['PU', 'Other'], membrane: ['Membrane'], prelam: ['Prelam', 'Laminate'], metallic: ['Laminate', 'Other'] };

function library() {
  const lib = new Map();
  for (const f of CATALOGUES) {
    if (!fs.existsSync(f)) continue;
    const ctx = {}; ctx.window = ctx;
    vm.runInNewContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
    for (const e of (ctx.HL_CATALOGUE && ctx.HL_CATALOGUE.finish_library) || []) if (!lib.has(e.code)) lib.set(e.code, e);
  }
  return lib;
}

// Atom's colours: each with its source, its family and the codes it can be found by
function atom() {
  const pj = JSON.parse(fs.readFileSync(path.join(ATOM, 'pictures.json'), 'utf8'));
  const phys = JSON.parse(fs.readFileSync(path.join(ATOM, 'inputs.json'), 'utf8')).categories.shades.phys;
  const byHL = new Map(), byKey = new Map(), byNum = new Map();
  const add = (m, k, v) => { if (!k) return; (m.get(k) || m.set(k, []).get(k)).push(v); };
  // HomeLane's own catalogue folder: a picture whose file name carries the HomeLane code
  for (const p of Object.values(pj.pictures)) {
    if (!HEX.test(p.hex || '')) continue;
    const c = { hex: p.hex.toLowerCase(), name: p.name, archived: !!p.archived, from: `Atom: the picture ${p.from ? p.from.replace(/^HLCatalog: /, 'in HomeLane\'s catalogue folder, ') : 'in HomeLane\'s catalogue folder'}` };
    for (const code of p.codes || []) add(byHL, N(code), c);
  }
  // each shade Atom lists (loop 1.2): SKU Creator's Core Finish colour first, else its picture's
  for (const p of Object.values(phys)) {
    const core = p.colour && HEX.test(p.colour.hex || '') ? p.colour : null, pic = p.picture && HEX.test(p.picture.hex || '') ? p.picture : null;
    if (!core && !pic) continue;
    const c = core ? { hex: core.hex.toLowerCase(), name: p.name, from: `Atom: ${core.source}` }
      : render(pic.source) ? null
      : { hex: pic.hex.toLowerCase(), name: p.name, archived: !!pic.archived, from: `Atom: the picture from ${pic.source}${pic.from ? ` (${pic.from})` : ''}` };
    if (!c) { renders++; continue; }
    const [family, code] = p.key.split('|');
    add(byKey, code, { ...c, family });
    add(byNum, num(p.code), { ...c, family, code: p.code });
  }
  // pictures matched to a shade by Atom but not in loop 1.2's list
  for (const [k, v] of Object.entries(pj.byPhysical)) {
    if (!HEX.test(v.hex || '')) continue;
    const [family, code] = k.split('|'), pic = pj.pictures[v.picture] || {};
    if ((byKey.get(code) || []).some((x) => x.family === family)) continue;
    if (render(v.source)) continue;
    add(byKey, code, { hex: v.hex.toLowerCase(), name: pic.name, family, archived: !!v.archived, from: `Atom: the picture from ${v.source}` });
  }
  return { byHL, byKey, byNum };
}

const live = (list) => list.find((x) => !x.archived) || list[0];
function match(e, A) {
  const fams = FAMILY[e.finish] || null, inFam = (x) => !fams || fams.includes(x.family);
  // 1. its HomeLane code in a picture's file name, the same shade by name
  const a = (A.byHL.get(N(e.hl_code)) || []).filter((x) => sameName(x.name, e.name));
  if (e.hl_code && a.length) return { ...live(a), how: 'its HomeLane code' };
  // 2. its maker's code in its finish family
  const b = (A.byKey.get(N(e.shade_no)) || []).filter((x) => inFam(x) && (!x.name || sameName(x.name, e.name)));
  if (e.shade_no && b.length) return { ...live(b), how: 'its maker code and finish' };
  // 3. the same décor in another surface: the maker's number and the name both the same
  const c = (A.byNum.get(num(e.shade_no)) || []).filter((x) => sameName(x.name, e.name));
  if (num(e.shade_no) && c.length) { const x = live(c); return { ...x, how: `the same décor in another surface (${x.code})` }; }
  return null;
}

const lib = library(), A = atom();
const colours = {}, missing = [], byFinish = {};
let had = 0;
for (const e of lib.values()) {
  if (e.hex) { had++; continue; }
  const m = match(e, A);
  const f = (byFinish[e.finish] = byFinish[e.finish] || { matched: 0, missing: 0 });
  if (!m) { f.missing++; missing.push(e); continue; }
  f.matched++;
  colours[e.code] = { hex: m.hex, name: e.name, how: m.how, from: m.from + (m.archived ? ' (a picture in its discontinued folder)' : '') };
}

// the 50 most used (PD, 13 Dec 2026: "let's only keep the most used 50 shades for now"): the shutter shades with a colour we
// know, ranked by the HomeLane homes that chose each on a front in the last 12 months (Atom's loop 1.2, from the quotes),
// matched as the colours are (its maker's code in its finish family, the name agreeing). Only the order goes in the record,
// never a count. The pickers offer only these (SCShadeColours.offered); a design that already has another keeps it.
const TOP = 50;
const useOf = (() => {
  const phys = JSON.parse(fs.readFileSync(path.join(ATOM, 'inputs.json'), 'utf8')).categories.shades.phys, by = new Map();
  for (const p of Object.values(phys)) { const [family, code] = p.key.split('|'); (by.get(code) || by.set(code, []).get(code)).push({ ...p, family }); }
  return (e) => { const fams = FAMILY[e.finish] || null;
    const hit = (by.get(N(e.shade_no)) || []).filter((p) => (!fams || fams.includes(p.family)) && (!p.name || sameName(p.name, e.name)));
    return { keys: hit.map((p) => p.key).sort().join(','), n: hit.reduce((s, p) => s + ((p.use && p.use.HL && p.use.HL.front) || 0), 0) }; };
})();
const ranked = [...lib.values()].filter((e) => (e.use || []).includes('shutter') && !['glass', 'mirror', 'metallic'].includes(e.finish))
  .map((e) => ({ e, known: !!(e.hex || colours[e.code]), ...useOf(e) })).filter((r) => r.n > 0).sort((a, b) => b.n - a.n);
const seenKeys = new Set(), top = [], unknownTop = [];
for (const r of ranked) {
  if (top.length >= TOP) break;
  if (!r.known) { unknownTop.push(r.e); continue; }                // used a lot, but no colour we can trust: left out
  const k = `${r.e.finish}|${r.keys}`; if (seenKeys.has(k)) continue; seenKeys.add(k);   // the same shade sent twice
  top.push(r.e.code);
}

const record = { made: new Date().toISOString(), source: 'Project Atom (Catalogue Consolidation Alterego/.data: inputs.json loop 1.2 and pictures.json), read by SpaceCraft Alterego/engine/shade-colours.mjs',
  shades: lib.size, hadColour: had, matched: Object.keys(colours).length, missing: missing.length, top, colours };
const body = `// GENERATED by SpaceCraft Alterego/engine/shade-colours.mjs from Project Atom: do not edit; run it again.
// The colour of each finish library shade SKU Creator sends without one (PD, 12 Dec 2026), with where it is from and how it was
// matched. js/finish_library.js fills a missing colour from it (SCShadeColours.fill); a colour SKU Creator sends always wins.
window.SC_SHADE_COLOURS=${JSON.stringify(record, null, 0).replace(/\},"/g, '},\n"')};
window.SCShadeColours={ fill(cat){ const L=(cat||window.HL_CATALOGUE||{}).finish_library||[], C=window.SC_SHADE_COLOURS.colours; let n=0;
  for(const f of L){ const c=!f.hex && C[f.code]; if(c){ f.hex=c.hex; f.hex_from=c.from; n++; } } return n; },
  // the ${TOP} most used shutter shades are the only colours offered for now (PD, 13 Dec 2026); glass, mirror and metal are not colours
  offered(f){ const T=window.SC_SHADE_COLOURS.top; return !f || !T || !T.length || ['glass','mirror','metallic'].includes(f.finish) || T.includes(f.code); },
  rank(code){ const i=(window.SC_SHADE_COLOURS.top||[]).indexOf(code); return i<0 ? 999 : i; } };
if(window.HL_CATALOGUE) window.SCShadeColours.fill(window.HL_CATALOGUE);
`;
fs.writeFileSync(OUT, body);

// the page of every shade with a colour we know (PD, 12 Dec 2026: "show me all the colours that we have actual recognition
// for ... We'll just use those"): prototype-3/shade-colours.html, made with the record, on this Mac
const PAGE = path.join(SC, 'prototype-3/shade-colours.html');
// colour maths, as js/kitchen_photo.js has it (CIEDE2000)
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
function lab(hex) { const [r, g, b] = rgb(hex).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  const X = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, Y = r * 0.2126 + g * 0.7152 + b * 0.0722, Z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]; }
function dE(l1, l2) { const [L1, a1, b1] = l1, [L2, a2, b2] = l2, rad = Math.PI / 180, deg = 180 / Math.PI;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cm = (C1 + C2) / 2, G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const a1p = a1 * (1 + G), a2p = a2 * (1 + G), C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const h = (b, a) => { if (!a && !b) return 0; const v = Math.atan2(b, a) * deg; return v < 0 ? v + 360 : v; }, h1p = h(b1, a1p), h2p = h(b2, a2p);
  const dLp = L2 - L1, dCp = C2p - C1p; let dhp = 0; if (C1p * C2p) { dhp = h2p - h1p; if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360; }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp * rad / 2), Lm = (L1 + L2) / 2, Cmp = (C1p + C2p) / 2;
  let hm = h1p + h2p; if (C1p * C2p) hm = Math.abs(h1p - h2p) > 180 ? (h1p + h2p < 360 ? (h1p + h2p + 360) / 2 : (h1p + h2p - 360) / 2) : (h1p + h2p) / 2;
  const T = 1 - 0.17 * Math.cos((hm - 30) * rad) + 0.24 * Math.cos(2 * hm * rad) + 0.32 * Math.cos((3 * hm + 6) * rad) - 0.2 * Math.cos((4 * hm - 63) * rad);
  const SL = 1 + 0.015 * (Lm - 50) ** 2 / Math.sqrt(20 + (Lm - 50) ** 2), SCc = 1 + 0.045 * Cmp, SH = 1 + 0.015 * Cmp * T;
  const RT = -2 * Math.sqrt(Cmp ** 7 / (Cmp ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((hm - 275) / 25) ** 2)) * rad);
  return Math.sqrt((dLp / SL) ** 2 + (dCp / SCc) ** 2 + (dHp / SH) ** 2 + RT * (dCp / SCc) * (dHp / SH)); }
// a colour's family, for grouping Merino's (hue from Lab)
function family(hex) { const [L, a, b] = lab(hex), C = Math.hypot(a, b), H = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360;
  if (C < 9) return L > 88 ? 'Whites' : L < 25 ? 'Blacks and charcoals' : 'Greys and greiges';
  if (H >= 35 && H < 75 && L < 62) return 'Browns and woods';
  if (H < 35 || H >= 345) return L < 45 ? 'Reds, wines and maroons' : 'Pinks, corals and terracottas';
  if (H < 75) return 'Beiges and creams';
  if (H < 100) return 'Yellows and mustards';
  if (H < 190) return 'Greens and olives';
  if (H < 255) return 'Teals and blues';
  return 'Purples and mauves'; }
// Merino's Play e-catalogue 2025 (PD, 12 Dec 2026: "if we have access to the Merino catalogue, let's find colours that suit
// us"): Atom cut every swatch from the PDF (Catalogue Consolidation Alterego/.data/maker-catalogues/merino, its
// scripts/catalogue-pdf.py), each with its colour. Those we already sell are marked; the rest, a colour none of our known
// shades is close to, are listed as candidates for the Category team (a proposal only: SpaceCraft never offers them).
const MERINO = path.join(PROTOS, 'Catalogue Consolidation Alterego/.data/maker-catalogues/merino/index.json');
const GAP = 8;                                   // CIEDE2000: past this, nothing we have looks like it
const merinoGaps = () => { if (!fs.existsSync(MERINO)) return null;
  const idx = JSON.parse(fs.readFileSync(MERINO, 'utf8')), ours = new Set([...lib.values()].map((e) => (String(e.shade_no || e.hl_code || '').match(/\d{5}/) || [])[0]).filter(Boolean));
  const mine = [...lib.values()].filter((e) => (e.use || []).includes('shutter')).map((e) => ({ e, hex: e.hex || (colours[e.code] || {}).hex })).filter((k) => k.hex).map((k) => ({ ...k, L: lab(k.hex) }));
  const seen = new Set(), out = [];
  for (const l of idx.labels) {
    if (!HEX.test(l.hex || '') || seen.has(l.code)) continue; seen.add(l.code);
    const L = lab(l.hex), fam = family(l.hex);
    if (fam === 'Whites') continue;                                    // no white (PD, 15 Oct 2026)
    let near = null, d = 1e9; for (const k of mine) { const x = dE(L, k.L); if (x < d) { d = x; near = k; } }
    out.push({ ...l, fam, ours: ours.has(l.code), near: near && `${near.e.name} (${LABEL[near.e.finish] || near.e.finish})`, d: Math.round(d) });
  }
  return { title: idx.title, all: out, gaps: out.filter((x) => !x.ours && x.d >= GAP) }; };
const esc = (t) => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const known = [...lib.values()].filter((e) => e.hex || colours[e.code]).map((e) => ({ e, hex: (e.hex || colours[e.code].hex).toLowerCase(),
  src: e.hex ? `SKU Creator${e.hex_from ? `: ${e.hex_from}` : ''}` : colours[e.code].from.replace(/^Atom: /, 'Atom: '), atom: !e.hex }));
const ORDER = ['laminate', 'high-gloss', 'thermo-laminate', 'acrylic', 'pu', 'membrane', 'veneer', 'prelam', 'metallic', 'glass', 'mirror'];
const LABEL = { laminate: 'Laminate', 'high-gloss': 'High gloss laminate', 'thermo-laminate': 'Thermo laminate', acrylic: 'Acrylic', pu: 'PU', membrane: 'Membrane', veneer: 'Veneer', prelam: 'Pre-lam', metallic: 'Metallic', glass: 'Glass', mirror: 'Mirror' };
const lum = (h) => { const n = parseInt(h.slice(1), 16); return 0.2126 * (n >> 16 & 255) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255); };
const groups = [...new Set(known.map((k) => k.e.finish))].sort((a, b) => (ORDER.indexOf(a) + 99 * (ORDER.indexOf(a) < 0)) - (ORDER.indexOf(b) + 99 * (ORDER.indexOf(b) < 0)));
const shutters = known.filter((k) => (k.e.use || []).includes('shutter'));
const merino = merinoGaps();
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Shade colours we know</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font:14px/1.4 Lato,Arial,sans-serif;margin:24px;color:#111;background:#fff}h1{font-size:22px;margin:0 0 4px}p.s{color:#646363;margin:0 0 18px}
h2{font-size:16px;margin:26px 0 8px;color:#284180}h2 small{color:#646363;font-weight:400}
.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.c{border:1px solid #e4e2dc;border-radius:6px;overflow:hidden;background:#faf9f5}.w{height:70px;display:flex;align-items:flex-end;justify-content:flex-end;padding:4px 6px;font:11px ui-monospace,monospace}
.n{padding:6px 8px 7px}.n b{display:block;font-size:13px}.n span{display:block;color:#646363;font-size:11px}.a{color:#3777B6}.n span.t{color:#284180;font-weight:700}
.f{margin:0 0 14px}.f label{margin-right:14px;color:#333}</style></head><body>
<h1>Shade colours we know</h1>
<p class="s">${known.length} shades in SpaceCraft's finish library have a real colour: ${known.length - Object.keys(colours).length} sent by SKU Creator, ${Object.keys(colours).length} from Atom (Catalogue Consolidation). ${shutters.length} of them are shutter shades. Only these are matched to a kitchen photo or drawn in their colour; the ${missing.length} shades without a recognised colour are left out (HomeLane's material library shows many only as a rendered ball, whose colour can't be read reliably). Made ${record.made.slice(0, 10)} by <code>npm run shade-colours</code>. Hover a swatch for its source. For now SpaceCraft offers only the ${top.length} shutter shades with a colour that the most HomeLane homes chose on their fronts in the last 12 months (PD, 13 Dec 2026), each marked with its place; a design that already has another shade keeps it.</p>
<div class="f"><label><input type="checkbox" id="sh" checked> Shutter shades only</label><label><input type="checkbox" id="at"> From Atom only</label><label><input type="checkbox" id="tp"> The ${top.length} offered only</label></div>
${groups.map((g) => { const L = known.filter((k) => k.e.finish === g).sort((a, b) => lum(b.hex) - lum(a.hex));
  return `<section data-g="${esc(g)}"><h2>${esc(LABEL[g] || g)} <small>${L.length}</small></h2><div class="g">${L.map((k) => `<div class="c" data-sh="${(k.e.use || []).includes('shutter') ? 1 : 0}" data-at="${k.atom ? 1 : 0}" data-top="${top.includes(k.e.code) ? 1 : 0}" title="${esc(k.src)}"><div class="w" style="background:${k.hex};color:${lum(k.hex) > 140 ? '#000' : '#fff'}">${k.hex}</div><div class="n"><b>${esc(k.e.name)}</b><span>${esc(k.e.shade_no || k.e.hl_code || '')}${k.e.vendor ? ` · ${esc(k.e.vendor)}` : ''}</span><span class="${k.atom ? 'a' : ''}">${k.atom ? 'Atom' : 'SKU Creator'}</span>${top.includes(k.e.code) ? `<span class="t">Offered, no. ${top.indexOf(k.e.code) + 1} by use</span>` : ''}</div></div>`).join('')}</div></section>`; }).join('\n')}
${merino ? `<section data-g="merino" id="merino"><h2 style="margin-top:40px">From Merino's ${esc(merino.title)}: colours we don't have <small>${merino.gaps.length}</small></h2>
<p class="s">Every Merino swatch (whites left out) whose colour none of our ${shutters.length} known shutter shades comes close to (CIEDE2000 ${GAP} or more), by colour family. Candidates for the Category team to bring in, not offered in SpaceCraft. Hover one for the nearest shade we have. ${merino.all.filter((x) => x.ours).length} of Merino's codes we already sell; ${merino.all.filter((x) => !x.ours && x.d < GAP).length} more are close to a shade we have.</p>
${[...new Set(merino.gaps.map((x) => x.fam))].map((fm) => { const L = merino.gaps.filter((x) => x.fam === fm).sort((a, b) => lum(b.hex) - lum(a.hex));
  return `<h2 style="font-size:14px">${esc(fm)} <small>${L.length}</small></h2><div class="g">${L.map((x) => `<div class="c m" title="Nearest we have: ${esc(x.near)}, ${x.d} apart"><div class="w" style="background:${x.hex};color:${lum(x.hex) > 140 ? '#000' : '#fff'}">${x.hex}</div><div class="n"><b>${esc(x.name)}</b><span>${esc(x.code)} ${esc(x.finish)} · Merino, page ${x.page}</span><span>nearest: ${esc(x.near)}</span></div></div>`).join('')}</div>`; }).join('')}</section>` : ''}
<script>const f=()=>{ const sh=document.getElementById('sh').checked, at=document.getElementById('at').checked, tp=document.getElementById('tp').checked;
document.querySelectorAll('.c:not(.m)').forEach(c=>{ c.style.display=((!sh||c.dataset.sh==='1')&&(!at||c.dataset.at==='1')&&(!tp||c.dataset.top==='1'))?'':'none'; });
document.querySelectorAll('section:not(#merino)').forEach(s=>{ const n=[...s.querySelectorAll('.c')].filter(c=>c.style.display!=='none').length; s.style.display=n?'':'none'; s.querySelector('small').textContent=n; }); };
document.querySelectorAll('input').forEach(i=>i.onchange=f); f();</script></body></html>`;
fs.writeFileSync(PAGE, page);
console.log(`(Atom's ball renders from HomeLane's material library left out: ${renders}, their colour a guess)`);
console.log(`${lib.size} shades in the finish library: ${had} with a colour from SKU Creator, ${record.matched} given one from Atom, ${missing.length} still without.`);
for (const [f, n] of Object.entries(byFinish)) console.log(`  ${f}: ${n.matched} matched, ${n.missing} without`);
if (args.has('--missing')) for (const e of missing) console.log(`  no colour: ${e.finish} ${e.name} (${e.shade_no || e.hl_code || e.code}, ${e.vendor || 'no maker'})`);
console.log(`The ${top.length} most used shutter shades with a colour are offered; ${unknownTop.length} used as much have no colour and are left out${unknownTop.length ? `: ${unknownTop.map((e) => e.name).join(', ')}` : ''}.`);
console.log(`Wrote ${path.relative(PROTOS, OUT)} and ${path.relative(PROTOS, path.join(SC, 'prototype-3/shade-colours.html'))}`);
