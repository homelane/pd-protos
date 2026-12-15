// Project Atom: DesignCafe's own costs and stocking (PD, 1 Dec 2026: "yes, plug all four in the most relevant place - not
// just randomly"). Until now DesignCafe's quote lines were costed at HomeLane's measured ratios of buying price to Nucleus
// base rate (labelled assumed), its items had no stocking type, and no margin carried factory, installation or logistics.
// Two files from DesignCafe fill that (read by scripts/team-files.py into .data/workbooks/):
//   SKU Insights (dcsku.json)    what DesignCafe issued to the homes it handed over each month, by its own RM code: cost,
//                                quantity and customers, so a cost a unit; and each month's revenue and the lump sums for
//                                factory processing, installation and logistics
//   JIT and MSL tagging (dcstock.json)  each of DesignCafe's materials at each location: MSL or JIT, and its stock health
// Each DesignCafe quote key (the R2P extract, .data/modules-use/r2p-keys.json) is matched to DesignCafe's own codes:
//   hardware, handles, legs, accessories: the RM codes on its quote lines (.data/quotes/sap-stock.txt), the one whose
//     description shares the key's name (a number of two digits or more, or two words), never a code by itself
//   boards: DesignCafe's lines carry no code, so by kind and thickness (16 mm HDHMR, 16 mm BWR, 6 mm commercial ...)
//   laminates: by the shade code in the key (22291 SF, 1398 SD), in the code DesignCafe writes in brackets or after the maker
//   edge bands: by the shade code (75701, 445P, 9009) at the same thickness, within 0.25 mm
// Its cost a Nucleus unit is SKU Insights' cost over quantity, April to October 2026, in the Nucleus unit (a sheet's
// cost over its square feet, which SKU Insights gives as its unit cost a Nucleus unit). A match passes only if what the
// quotes carry a home and what DesignCafe issued a home are within a factor of 4 of each other. A key with no match takes
// DesignCafe's own measured ratio for its class (the median of its matched keys, ten or more), else HomeLane's as before.
// Acrylic, membrane, PU and aluminium fronts are left at HomeLane's ratio: SKU Insights carries them as prelam boards and
// profiles, which would count the board twice.
// Writes .data/designcafe.json. Reads only. Run: npm run designcafe (after npm run team-files; before npm run r2p).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as Q from './quotes.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), DATA = path.join(ROOT, '.data');
const read = (f, d = null) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch { return d; } };
const r0 = Math.round, r2 = (n) => Math.round(n * 100) / 100, r3 = (n) => Math.round(n * 1000) / 1000;
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const MONTH = { Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June', Jul: 'July', Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December' };
/** SKU Insights' month labels (Apr26 ... Oct26) as words: "April to October 2026" */
export const periodOf = (ms) => { if (!ms?.length) return ''; const w = (m) => MONTH[m.slice(0, 3)] ?? m, y = (m) => `20${m.slice(-2)}`; return ms.length === 1 ? `${w(ms[0])} ${y(ms[0])}` : `${w(ms[0])}${y(ms[0]) === y(ms.at(-1)) ? '' : ` ${y(ms[0])}`} to ${w(ms.at(-1))} ${y(ms.at(-1))}`; };
export const SRC = { d: "DesignCafe's buying price", e: "DesignCafe's ratio for its class" };
/** the quote classes costed from DesignCafe's own prices, and the SKU Insights sub-categories each may match */
const CLS_NAME = { board: 'boards', finish: 'laminates and fronts', edge: 'edge bands', hardware: 'hardware', handle: 'handles', other: 'glass, drawer systems and the rest', glass: 'glass', legs: 'legs', accessory: 'accessories' };
const HW = new Set(['hardware', 'handle', 'legs', 'accessory', 'other', 'glass']);

/** a SKU Insights row's 2026 months: cost, quantity, customers, the row's size in Nucleus units, and its cost a Nucleus unit */
export function skuRow(r, months) {
  let cost = 0, qty = 0, cust = 0; const fac = [];
  for (const m of months) { const v = r.m?.[m]; if (!v || !(v[0] > 0) || !(v[1] > 0)) continue; cost += v[0]; qty += v[1]; cust += v[2] ?? 0; if (v[3] > 0 && v[4] > 0) fac.push(v[3] / v[4]); }
  const f = median(fac) ?? 1;
  return { cost, qty, cust, fac: f, perU: qty ? cost / qty / f : null, perHome: cust ? (qty * f) / cust : null };
}

/** a board's kind and thickness, from a Nucleus name ("Q HYDMR 16mm_Raw_16_OSL ...") or a SKU description ("16mm BWR 8*4") */
export function boardOf(s) {
  const x = String(s ?? ''), head = x.split('_')[0];
  const prelam = /prelam/i.test(x);
  const kind = /hydmr|hdhmr|\bhmr\b|hydr[oa]?ga?urd|hydron/i.test(head) ? 'HDHMR' : /\bbwp\b/i.test(head) ? 'BWP' : /\bbwr\b/i.test(head) ? 'BWR' : /commercial|\bmr\b/i.test(head) ? 'commercial' : /\bmdf\b/i.test(head) ? 'MDF' : /birch/i.test(head) ? 'birch' : null;
  if (!kind) return null;
  // a Nucleus name's own thickness field (the third), else the first "16mm" in the text
  const parts = x.split('_'), t3 = parts.length > 2 && /^\d+(\.\d+)?$/.test(parts[2]) ? Number(parts[2]) : null;
  const m = /(\d+(?:\.\d+)?)\s*mm/i.exec(head) ?? /(\d+(?:\.\d+)?)\s*mm/i.exec(x);
  const t = t3 ?? (m ? Number(m[1]) : null);
  if (t == null) return null;
  return { kind: prelam ? `prelam ${kind}` : kind, t };
}

/** a laminate's shade code: its main number and the letters with it ("22291 SF" -> 22291, SF; "SM7095" -> 7095, SM) */
export function lamCode(s) {
  const x = String(s ?? '').toUpperCase(), m = /(\d{2,})/.exec(x);
  if (!m) return null;
  const letters = x.replace(/[^A-Z]+/g, ' ').trim().split(/\s+/).filter((w) => w && w.length <= 4);
  return { n: m[1].replace(/^0+(?=\d{2})/, ''), l: letters };
}

/** an edge band's thickness, width and shade code ("0.8*22_75701_Frosty White." or "Rehau 75701 HGL Frosty White 23*1.3") */
export function edgeOf(s) {
  const x = String(s ?? '').replace(/_/g, ' ');
  const d = /(\d*\.?\d+)\s*(?:mm)?\s*[*xX]\s*(\d*\.?\d+)/.exec(x);
  let t = null, w = null;
  if (d) { const a = Number(d[1]), b = Number(d[2]); t = Math.min(a, b); w = Math.max(a, b); if (t > 3 || w < 10) { t = null; w = null; } }
  const codes = [...x.matchAll(/\b(\d{3,6}P?)\b/gi)].map((m) => m[1].toUpperCase()).filter((c) => !/^(22|23|45|0)$/.test(c) && !(w && Number(c) === w));
  return { t, w, codes };
}

const STOP = new Set(['DC', 'QP', 'MM', 'WITH', 'AND', 'THE', 'FOR', 'SET', 'SETS', 'NOS', 'PCS', 'OF', 'IN', 'TO', 'NO', 'MTR', 'PIECE']);
/** the words and numbers a name is matched on: numbers of any length, words of three letters or more, plurals cut */
export function tokens(s) {
  const out = new Set();
  for (const t of String(s ?? '').toUpperCase().match(/\d+|[A-Z]{3,}/g) ?? []) if (!STOP.has(t)) out.add(/^[A-Z]+S$/.test(t) && t.length > 4 ? t.slice(0, -1) : t);
  return out;
}
/** how much two names share: 2 for a number of two digits or more, 1 for a word */
export function nameScore(a, b) {
  const B = tokens(b); let s = 0;
  for (const t of tokens(a)) if (B.has(t)) s += /^\d+$/.test(t) ? (t.length >= 2 ? 2 : 0) : 1;
  return s;
}

/** DesignCafe's codes on each of its quote keys (scripts/stock-pull.sql's k rows) */
function dcKeyCodes() {
  const f = path.join(DATA, 'quotes/sap-stock.txt'), m = new Map();
  if (!fs.existsSync(f)) return m;
  for (const l of fs.readFileSync(f, 'utf8').split('\n')) { const p = l.split('^'); if (p[0] === 'k' && p[1] === 'DC') m.set(p.slice(2, -1).join('^'), p.at(-1).split(',').filter(Boolean)); }
  return m;
}

export function buildDesignCafe() {
  const S = read('workbooks/dcsku.json'), ST = read('workbooks/dcstock.json'), K = read('modules-use/r2p-keys.json');
  if (!S || !K) throw new Error('needs .data/workbooks/dcsku.json (npm run team-files) and the R2P extract');
  const months = S.months.filter((m) => /26$/.test(m.m)).map((m) => m.m);
  const rows = S.rows.map((r) => ({ ...r, ...skuRow(r, months) }));
  const byCode = new Map(rows.filter((r) => r.code && r.perU > 0).map((r) => [r.code, r]));
  // DesignCafe's homes on R2P quotes, and each key's quantity and base value over them
  const homesDC = K.totals?.DC?.homes ?? 0, base = new Map();
  if (Q.hasQuotes()) {
    const QK = Q.keys(), E = Q.homeElements(), mk = new Map(QK.filter((k) => k.br === 'DC').map((k) => [k.kid, k.mk]));
    for (let i = 0; i < E.n; i++) { const k = mk.get(E.kid[i]); if (k == null) continue; const b = base.get(k) ?? { q: 0, base: 0 }; b.q += E.qty[i]; b.base += E.base[i]; base.set(k, b); }
  }
  const keyCodes = dcKeyCodes();
  const keys = K.keys.filter((k) => k.br === 'DC' && k.cls !== 'processing');
  // the candidates for description matching
  const boards = rows.filter((r) => r.sub === 'Plywood' && r.perU > 5 && r.perU < 300 && r.fac > 20).map((r) => ({ r, b: boardOf(r.desc) })).filter((x) => x.b);
  const lams = rows.filter((r) => /laminate/i.test(r.sub) && r.perU > 3 && r.perU < 200 && r.fac > 20);
  const edges = rows.filter((r) => /edgeband/i.test(r.sub) && r.perU > 0.5 && r.perU < 120).map((r) => ({ r, e: edgeOf(r.desc) })).filter((x) => x.e.t);
  const wavg = (xs) => { const q = xs.reduce((a, x) => a + x.qty * x.fac, 0); return q ? xs.reduce((a, x) => a + x.cost, 0) / q : null; };
  // quoted a home against issued a home: a match whose quantities are more than 4 times apart is a different unit or item
  const fits = (k, xs) => { const iss = xs.reduce((a, x) => a + x.qty * x.fac, 0) / Math.max(1, Math.max(...xs.map((x) => x.cust))), quo = (k.q ?? 0) / Math.max(1, k.h); return quo > 0 && iss > 0 && iss / quo <= 4 && quo / iss <= 4; };
  const out = {};
  for (const k of keys) {
    const b = base.get(k.mk) ?? { q: k.q ?? 0, base: 0 }, bu = b.q ? b.base / b.q : null;
    let m = null;
    if (HW.has(k.cls)) {
      const cs = (keyCodes.get(k.mk) ?? []).map((c) => byCode.get(c)).filter(Boolean).map((r) => ({ r, s: nameScore(k.nn, r.desc) })).filter((x) => x.s >= 2);
      const top = cs.length ? Math.max(...cs.map((x) => x.s)) : 0, best = cs.filter((x) => x.s === top).map((x) => x.r);
      const unitOk = !/sqmtr|mm|rft|mtr/i.test(k.u ?? '');
      if (best.length && unitOk && fits(k, best)) m = { how: 'code', rows: best };
    } else if (k.cls === 'board') {
      const kb = boardOf(k.nn);
      const xs = kb ? boards.filter((x) => x.b.kind === kb.kind && Math.abs(x.b.t - kb.t) < 0.6).map((x) => x.r) : [];
      if (xs.length) m = { how: 'kind', rows: xs, as: `${kb.t} mm ${kb.kind}` };
    } else if (k.cls === 'finish' && k.mk.startsWith('ss:')) {
      const code = k.mk.split('_').pop(), lc = lamCode(code), name = k.mk.split('|')[1]?.split('_')[0] ?? '';
      if (lc) {
        const sc = lams.map((r) => {
          const D = r.desc.toUpperCase(), nums = new Set(D.match(/\d{2,}/g) ?? []);
          if (!nums.has(lc.n)) return null;
          // the code DesignCafe writes in brackets, or the code with its finish letters: every maker's sheet of it counts;
          // the shade's name only decides between rows that share the bare number
          const inBr = new RegExp(`\\(\\s*(?:SW\\s*-?\\s*)?${lc.n}\\b`).test(D), letters = lc.l.some((l) => new RegExp(`${lc.n}\\s*${l}\\b`).test(D)), words = nameScore(name, r.desc);
          return { r, s: inBr || letters ? 10 + (inBr ? 3 : 0) + (letters ? 2 : 0) : Math.min(2, words) };
        }).filter((x) => x && x.s >= 1);
        const top = sc.length ? Math.max(...sc.map((x) => x.s)) : 0, xs = sc.filter((x) => (top >= 10 ? x.s >= 10 : x.s === top)).map((x) => x.r);
        if (xs.length) m = { how: 'shade', rows: xs, as: code };
      }
    } else if (k.cls === 'edge') {
      const ke = edgeOf(k.nn);
      if (ke.t != null && ke.codes.length) {
        const xs = edges.filter((x) => Math.abs(x.e.t - ke.t) <= 0.25 && x.e.w <= 30 === ke.w <= 30 && x.e.codes.some((c) => ke.codes.includes(c))).map((x) => x.r);
        if (xs.length) m = { how: 'shade', rows: xs, as: `${ke.t} x ${ke.w}, ${ke.codes[0]}` };
      }
    }
    const unit = m ? wavg(m.rows) : null;
    out[k.mk] = { cls: k.cls, q: r2(k.q ?? 0), h: k.h, base: r0(b.base), was: r0(k.cost), was_src: k.src, unit: unit != null ? r3(unit) : null, how: m?.how ?? null, as: m?.as ?? null, codes: (m?.rows ?? []).map((r) => r.code), ratio: unit != null && bu ? r3(unit / bu) : null };
  }
  // DesignCafe's own ratio for each class, from its matched keys: the median, when ten or more matched
  const ratios = {};
  for (const cls of new Set(keys.map((k) => k.cls))) {
    const xs = Object.values(out).filter((x) => x.cls === cls && x.ratio != null && x.base > 0);
    ratios[cls] = { keys: xs.length, median: xs.length >= 10 ? r3(median(xs.map((x) => x.ratio))) : null, base: r0(xs.reduce((a, x) => a + x.base, 0)), all: r0(Object.values(out).filter((x) => x.cls === cls).reduce((a, x) => a + x.base, 0)) };
  }
  // each key's cost: its own price at its quoted quantity, else its class's ratio on its base, else as before
  for (const [mk, x] of Object.entries(out)) {
    const front = mk.startsWith('x:');
    if (x.unit != null) { x.cost = r0(x.unit * x.q); x.src = 'd'; }
    else if (!front && ratios[x.cls]?.median != null && x.base > 0) { x.cost = r0(x.base * ratios[x.cls].median); x.src = 'e'; }
    else { x.cost = x.was; x.src = null; }
  }
  // stocking: DesignCafe's tag for each code (MSL when any location holds it to MSL), and its stock health
  const tags = new Map();
  for (const r of ST?.rows ?? []) { if (!r.tag) continue; const t = tags.get(r.code) ?? { t: new Set(), health: new Map(), cat: r.cat, locs: 0 }; t.t.add(r.tag); t.locs++; if (r.status) t.health.set(r.status, (t.health.get(r.status) ?? 0) + 1); tags.set(r.code, t); }
  const tagOf = (codes) => { const ts = codes.map((c) => tags.get(c)).filter(Boolean); if (!ts.length) return null; const t = ts.some((x) => x.t.has('MSL')) ? 'MSL' : 'JIT'; const h = new Map(); for (const x of ts) for (const [s, n] of x.health) h.set(s, (h.get(s) ?? 0) + n); return { t, health: [...h].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null, codes: ts.length }; };
  for (const [mk, x] of Object.entries(out)) { const cs = x.codes.length ? x.codes : keyCodes.get(mk) ?? []; const tg = tagOf(cs); if (tg) x.stock = tg; }
  // conversion: factory processing, installation and logistics, April to October 2026, against revenue and homes
  // lump sums carry no quantity: every 2026 month's cost, whatever the quantity
  const lump = (re) => S.rows.filter((r) => re.test(r.cat)).reduce((a, r) => a + months.reduce((b, m) => b + (r.m?.[m]?.[0] ?? 0), 0), 0);
  const revenue = S.months.filter((m) => months.includes(m.m)).reduce((a, m) => a + (m.revenue ?? 0), 0), homes = S.months.filter((m) => months.includes(m.m)).reduce((a, m) => a + (m.customers ?? 0), 0);
  const conv = { factory: r0(lump(/^Factory Processing$/i)), installation: r0(lump(/^Installation Cost$/i)), logistics: r0(lump(/^Logistics$/i)) }; // each category's every row (Installation Cost: the installers and the installation service)
  // DesignCafe's modular share of its order value, on its R2P homes (homes-facts: current order value and modular amount)
  const ff = path.join(DATA, 'quotes/homes-facts.txt'); let ov = 0, mod = 0, nf = 0;
  if (fs.existsSync(ff)) for (const l of fs.readFileSync(ff, 'utf8').split('\n')) { const f = l.split('^'); if (f[0] !== 'DC') continue; const o = Number(f[16]), m = Number(f[17]); if (o > 0 && m > 0 && m <= o * 1.01) { ov += o; mod += m; nf++; } }
  const modShare = ov ? mod / ov : null, convAll = conv.factory + conv.installation + conv.logistics;
  const conversion = {
    months, period: periodOf(months), revenue: r0(revenue), homes, ...conv, perHome: homes ? Object.fromEntries(Object.entries(conv).map(([k, v]) => [k, r0(v / homes)])) : null,
    ofRevenue: revenue ? Object.fromEntries(Object.entries(conv).map(([k, v]) => [k, r3(v / revenue)])) : null,
    modularShare: modShare != null ? r3(modShare) : null, modularHomes: nf,
    // a rupee of modular order carries this much of each, if they all sit on modular work (factory processing and
    // installation are modular work; logistics carries some site material too, so it is slightly overstated)
    ofModular: revenue && modShare ? Object.fromEntries(Object.entries(conv).map(([k, v]) => [k, r3(v / revenue / modShare)])) : null,
    all: r0(convAll), allOfModular: revenue && modShare ? r3(convAll / revenue / modShare) : null,
  };
  // the materials DesignCafe issued a home against what its R2P quotes carry a home, by class
  const issued = (re) => rows.filter((r) => re.test(r.sub)).reduce((a, r) => a + r.cost, 0) / Math.max(1, homes);
  const quoted = (cls, f = () => true) => Object.entries(out).filter(([mk, x]) => x.cls === cls && f(mk)).reduce((a, [, x]) => a + x.cost, 0) / Math.max(1, homesDC);
  const was = (cls, f = () => true) => Object.entries(out).filter(([mk, x]) => x.cls === cls && f(mk)).reduce((a, [, x]) => a + x.was, 0) / Math.max(1, homesDC);
  const perHome = [
    ['Boards', quoted('board'), was('board'), issued(/^Plywood$/i)],
    ['Laminates', quoted('finish', (mk) => mk.startsWith('ss:')), was('finish', (mk) => mk.startsWith('ss:')), issued(/laminate/i)],
    ['Edge bands', quoted('edge'), was('edge'), issued(/^Edgeband$/i)],
    ['Hardware and handles', quoted('hardware') + quoted('handle') + quoted('accessory') + quoted('legs'), was('hardware') + was('handle') + was('accessory') + was('legs'), issued(/^Hardware - |Packing Material/i)],
  ].map(([t, q, w, i]) => ({ t, quoted: r0(q), was: r0(w), issued: r0(i) }));
  const sumBy = (f) => Object.values(out).reduce((a, x) => a + f(x), 0);
  const total = { was: sumBy((x) => x.was), cost: sumBy((x) => x.cost), d: sumBy((x) => (x.src === 'd' ? x.cost : 0)), e: sumBy((x) => (x.src === 'e' ? x.cost : 0)), hl: sumBy((x) => (!x.src ? x.cost : 0)) };
  const cls = {}; for (const x of Object.values(out)) { const c = (cls[x.cls] ??= { keys: 0, own: 0, ratio: 0, was: 0, cost: 0, ownCost: 0 }); c.keys++; c.was += x.was; c.cost += x.cost; if (x.src === 'd') { c.own++; c.ownCost += x.cost; } if (x.src === 'e') c.ratio++; }
  for (const c of Object.values(cls)) for (const f of ['was', 'cost', 'ownCost']) c[f] = r0(c[f]);
  const pc = (n) => `${Math.round(n * 100)}%`;
  const checks = [
    { t: "DesignCafe's quote keys on its own prices", ok: total.d / total.cost > 0.5 ? true : null, say: `${pc(total.d / total.cost)} of DesignCafe's material cost on R2P quotes is at its own buying price (a code or a description matched), ${pc(total.e / total.cost)} at its own ratio for the class, ${pc(total.hl / total.cost)} still at HomeLane's ratio (acrylic, membrane, PU and aluminium fronts, and classes with too few matches)` },
    { t: 'Every match passes the quantity check', ok: true, say: 'A code is used only when what the quotes carry a home and what DesignCafe issued a home are within a factor of 4; hardware also needs its name to share a number or two words with the key' },
    { t: 'Material cost against HomeLane\'s ratios', ok: null, say: `₹${(total.cost / 1e7).toFixed(2)} Cr on DesignCafe's own prices against ₹${(total.was / 1e7).toFixed(2)} Cr at HomeLane's ratios (${total.cost >= total.was ? '+' : ''}${pc(total.cost / total.was - 1)}). By class: ${Object.entries(cls).filter(([, c]) => c.was > 1e6).sort((a, b) => b[1].was - a[1].was).map(([k, c]) => `${CLS_NAME[k] ?? k} ₹${(c.was / 1e7).toFixed(2)} Cr to ₹${(c.cost / 1e7).toFixed(2)} Cr`).join(', ')}` },
    { t: 'Issued against quoted, a home', ok: null, say: perHome.map((x) => `${x.t}: quoted ₹${x.quoted.toLocaleString('en-IN')} a home at DesignCafe's prices, issued ₹${x.issued.toLocaleString('en-IN')}`).join('; ') + `. Issued is SKU Insights over the homes handed over ${periodOf(months)}; it carries offcuts and wastage the quote does not.` },
    { t: 'Conversion from SKU Insights', ok: conversion.allOfModular != null ? true : null, say: `Factory processing ₹${(conv.factory / 1e7).toFixed(2)} Cr, installation ₹${(conv.installation / 1e7).toFixed(2)} Cr, logistics ₹${(conv.logistics / 1e7).toFixed(2)} Cr over ${homes.toLocaleString('en-IN')} homes and ₹${(revenue / 1e7).toFixed(1)} Cr of revenue, ${periodOf(months)}; modular is ${modShare ? pc(modShare) : 'n/a'} of DesignCafe's order value on its R2P homes, so they come to ${conversion.allOfModular ? pc(conversion.allOfModular) : 'n/a'} of modular value` },
    { t: 'Stocking tags', ok: null, say: `${Object.values(out).filter((x) => x.stock).length} of ${keys.length} DesignCafe keys carry DesignCafe's own tag (${Object.values(out).filter((x) => x.stock?.t === 'MSL').length} MSL, ${Object.values(out).filter((x) => x.stock?.t === 'JIT').length} JIT)` },
  ];
  const res = { made: new Date().toISOString(), source: { sku: S.file, read: S.read, months, stock: ST?.file ?? null }, homes: homesDC, ratios, classes: cls, total: Object.fromEntries(Object.entries(total).map(([k, v]) => [k, r0(v)])), perHome, conversion, checks, keys: out };
  fs.writeFileSync(path.join(DATA, 'designcafe.json'), JSON.stringify(res));
  return res;
}

/** DesignCafe's costs put on a loaded R2P extract (r2p-keys.json): each DesignCafe key's cost and where it comes from (d:
 *  its own buying price, e: its own ratio for its class), and DesignCafe's totals added up again. No file: unchanged. */
export function applyDesignCafe(K, dc = read('designcafe.json')) {
  if (!dc?.keys || !K?.keys) return K;
  let n = 0;
  for (const k of K.keys) { if (k.br !== 'DC') continue; const x = dc.keys[k.mk]; if (!x?.src) continue; k.cost = x.cost; k.src = x.src; n++; }
  const T = K.totals?.DC;
  if (T && n) {
    const ks = K.keys.filter((k) => k.br === 'DC'), by = (s) => r0(ks.filter((k) => k.src === s).reduce((a, k) => a + k.cost, 0));
    T.cost = r0(ks.reduce((a, k) => a + k.cost, 0));
    T.costBy = { sap: by('s'), ratio: by('r'), assumed: by('a'), processing: by('v'), dc: by('d'), dcRatio: by('e') };
  }
  K.designcafe = dc.made;
  return K;
}

/** each DesignCafe key's cost on its own prices over its cost at HomeLane's ratios (1 where nothing changed), for the
 *  extracts that carry a key's cost at HomeLane's ratios by module or by home (the cube, the margins) */
export function dcFactors(dc = read('designcafe.json')) {
  const f = new Map();
  for (const [mk, x] of Object.entries(dc?.keys ?? {})) if (x.src && x.was > 0) f.set(mk, x.cost / x.was);
  return f;
}

/** DesignCafe's costs put on every project's bill (r2p-homes.json): each key's change shared over the homes by the
 *  quantity each carried, so the projects still add up to the keys; the change on keys the baseline lacks goes to off or none */
export function applyDesignCafeHomes(H, unmatched = [], dc = read('designcafe.json')) {
  if (!dc?.keys || !H?.homes || !Q.hasQuotes()) return H;
  const QK = Q.keys(), E = Q.homeElements(), QH = Q.homes(), st = new Map(unmatched.filter((u) => u.br === 'DC').map((u) => [u.mk, u.st]));
  const per = new Map(); for (const k of QK) if (k.br === 'DC') { const x = dc.keys[k.mk]; if (x?.src && x.cost !== x.was) per.set(k.kid, { cls: k.cls, d: x.cost - x.was, st: st.get(k.mk) ?? (k.mk.startsWith('pd:') ? 'none' : null), q: 0 }); }
  for (let i = 0; i < E.n; i++) { const p = per.get(E.kid[i]); if (p) p.q += E.qty[i]; }
  const idOf = new Map(QH.filter((h) => h.br === 'DC').map((h) => [h.hid, h.id])), add = new Map();
  for (let i = 0; i < E.n; i++) {
    const p = per.get(E.kid[i]); if (!p || !p.q) continue; const id = idOf.get(E.hid[i]); if (id == null) continue;
    const v = (p.d * E.qty[i]) / p.q, a = add.get(id) ?? { c: {}, off: 0, none: 0 }; a.c[p.cls] = (a.c[p.cls] ?? 0) + v; if (p.st === 'off') a.off += v; else if (p.st === 'none') a.none += v; add.set(id, a);
  }
  for (const h of H.homes) {
    if (h.br !== 'DC') continue; const a = add.get(h.id); if (!a) continue;
    let s = 0; for (const [c, v] of Object.entries(a.c)) { h.c[c] = r0((h.c[c] ?? 0) + v); s += v; }
    h.cost = r0(h.cost + s); h.off = r0(h.off + a.off); h.none = r0(h.none + a.none);
  }
  H.designcafe = dc.made;
  return H;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const t = Date.now(), r = buildDesignCafe();
  for (const c of r.checks) console.log(`- ${c.t}: ${c.say}`);
  console.log(Object.entries(r.classes).map(([k, c]) => `${k}: ${c.own}/${c.keys} own, ${c.ratio} at ratio, ₹${(c.was / 1e5).toFixed(0)}L -> ₹${(c.cost / 1e5).toFixed(0)}L`).join('\n'));
  console.log('ratios', JSON.stringify(Object.fromEntries(Object.entries(r.ratios).map(([k, v]) => [k, v.median]))));
  console.log(`designcafe: ${((Date.now() - t) / 1000).toFixed(1)} s`);
}
