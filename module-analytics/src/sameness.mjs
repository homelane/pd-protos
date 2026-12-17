// HomeLane against DesignCafe, unit by unit (PD, 26 Nov 2026: "all the units you've called the same between HomeLane and
// DesignCafe ... side by side, and you give your rationale ... a partially similar kind of list ... units that look
// completely individual ... no comparable unit on the other side"). No Claude: every call is made on Nucleus's own
// construction, built at the kind's typical size (npm run construct), and its reasons are written from what matched.
//
//   The same unit: one carcass (the same family, src/families.mjs), the same inside (shelves, partitions, drawer boxes),
//   the same fronts (each the same kind of front, within TOL mm in size and place), opened the same way, and widths,
//   heights and depths that overlap.
//   Partly similar: no same unit on the other side, but one with the same carcass (and different fronts, inside, opening or
//   sizes), or the same fronts and inside on a carcass built differently.
//   Standalone: nothing on the other side with either, or the nearest differs in more than 2 of carcass, inside,
//   fronts, opening and sizes.
import { lessDc } from './snapshot.mjs';
import { TOL } from './families.mjs';

const BRANDS = ['HomeLane', 'DesignCafe'];
const overlap = (a, b) => a[0] <= b[1] && b[0] <= a[1];
const range = (a) => (a[0] === a[1] ? `${a[0]}` : `${a[0]} to ${a[1]}`);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : w.endsWith('s') ? 'es' : 's'}`;

/** what kind of front a Nucleus front type is (its codes carry the handle system too: G, GPR, PO, SM ...) */
export function role(type) {
  const t = String(type).toUpperCase();
  if (/DF$/.test(t)) return 'drawer';
  // FL is a filler in Nucleus (Filler, Top Filler, Filler 1 ...), not a flap; lift-ups and flap-downs are their own
  if (/FL$/.test(t)) return 'filler';
  if (/^(GPR|PO)?D?L(PS|AS|GS)|^DLAS/.test(t)) return 'lift-up shutter';
  if (/FDS$/.test(t)) return 'flap-down shutter';
  if (/J/.test(t)) return 'jaali shutter';
  if (/GS|LG|INF-G/.test(t)) return 'glass shutter';
  if (/AS/.test(t)) return 'aluminium frame shutter';
  if (/^(EP|PL|PBP|SPSEP|CNC|WF|INCT)/.test(t)) return 'panel';
  return 'shutter';
}
/** how a module's fronts open */
export function opening(b) {
  const ts = (b?.stdFronts ?? []).map((f) => String(f[1]).toUpperCase());
  if (!ts.length) return 'no fronts';
  if (ts.some((t) => t.startsWith('GPR'))) return 'G-profile handle';
  if (b.flags?.gola || ts.some((t) => /^G(PS|DF|GS|AS|PPS|LPS|OMPS)/.test(t))) return 'Gola profile';
  if (ts.some((t) => /^PO|^PA/.test(t))) return 'push to open';
  return 'handles';
}
const kindOfPanel = (p) => { const s = `${p[0]} ${p[1]}`; return /side/i.test(s) ? 'side' : /top|ripper/i.test(s) ? 'top or rail' : /bottom/i.test(s) ? 'bottom' : /back/i.test(s) ? 'back' : 'other panel'; };
const insideKind = (p) => { const s = `${p[0]} ${p[1]}`; return /drawer/i.test(s) ? 'drawer box panel' : /vertical|partition/i.test(s) ? 'partition' : /shelf|shoe/i.test(s) ? 'shelf' : 'inside panel'; };
const tally = (xs) => { const m = new Map(); for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => plural(n, k)).join(', '); };
// the drawer box panels: a drawer box is 4 or 5 panels, so say drawer boxes, not panels
const insideWords = (ps) => {
  const d = ps.filter((p) => insideKind(p) === 'drawer box panel').length, rest = ps.filter((p) => insideKind(p) !== 'drawer box panel');
  return [d ? `drawer boxes (${d} panels)` : '', tally(rest.map(insideKind))].filter(Boolean).join(', ') || 'nothing inside';
};
const frontWords = (fs) => tally(fs.map((f) => role(f[1]))) || 'no fronts';

// a panel as centre and size; a front as centre and size on the front face
const pbox = (p) => { const [, , , w, h, d, x, y, z] = p; return [x + w / 2, y - d / 2, z + h / 2, w, h, d]; };
const fbox = (f) => { const [, , w, h, x, z] = f; return [x + w / 2, z + h / 2, w, h]; };
/** match two lists one for one (same tag, every number within tol); the largest gap among the matches, or -1 */
function matchDev(A, B, geo, tag, tol = TOL) {
  if (A.length !== B.length) return -1;
  const b = B.map((q) => ({ g: geo(q), t: tag(q) })), used = new Set();
  let worst = 0;
  for (const p of A) {
    const g = geo(p), t = tag(p);
    let best = -1, bd = Infinity;
    b.forEach((q, k) => { if (used.has(k) || q.t !== t) return; const d = Math.max(...q.g.map((v, j) => Math.abs(v - g[j]))); if (d <= tol && d < bd) { bd = d; best = k; } });
    if (best < 0) return -1;
    used.add(best); worst = Math.max(worst, bd);
  }
  return Math.round(worst);
}
const insideDev = (a, b) => matchDev(a.inside, b.inside, pbox, insideKind);
const frontDev = (a, b) => matchDev(a.fronts, b.fronts, fbox, (f) => role(f[1]));
const boxDev = (a, b) => matchDev(a.box, b.box, pbox, kindOfPanel, 1e9);
const sizesOverlap = (a, b) => overlap(a.m.size.w, b.m.size.w) && overlap(a.m.size.h, b.m.size.h) && overlap(a.m.size.d, b.m.size.d);

/**
 * @param mods every module; built construction.json's modules; fam familiesOf(...) over every module
 * @param status 'live' (default) or 'all'
 */
export function sameness(mods, built, fam, status = 'live') {
  const units = [], none = [];
  for (const m of mods) {
    if (!BRANDS.includes(m.group) || (status !== 'all' && m.status !== status)) continue;
    const b = built[m.id];
    if (!b?.panels.length) { none.push(m); continue; }
    units.push({ m, b, fam: fam.of.get(m.id), box: b.std.filter((p) => !p[9]), inside: b.std.filter((p) => p[9]), fronts: b.stdFronts ?? [], open: opening(b) });
  }
  // a unit cluster: one carcass, the same inside, the same fronts, opened the same way, sizes overlapping its first module
  const same = (a, b) => a.open === b.open && sizesOverlap(a, b) && insideDev(a, b) >= 0 && frontDev(a, b) >= 0;
  const clusters = [];
  const byFam = new Map();
  for (const u of units) (byFam.get(u.fam) ?? byFam.set(u.fam, []).get(u.fam)).push(u);
  for (const [f, us] of byFam) {
    const cs = [];
    for (const u of us.sort((a, b) => a.m.name.localeCompare(b.m.name))) {
      const c = cs.find((c) => same(c.lead, u));
      if (c) c.units.push(u); else cs.push({ fam: f, lead: u, units: [u] });
    }
    clusters.push(...cs);
  }
  for (const c of clusters) for (const g of BRANDS) c[g] = c.units.filter((u) => u.m.group === g);

  const brief = (u) => ({ id: u.m.id, name: u.m.name, group: u.m.group, status: u.m.status, kind: u.m.kind, remarks: u.m.remarks, w: u.m.size.w, h: u.m.size.h, d: u.m.size.d });
  // the pair shown side by side: modules named alike once the DC mark is off, if there are any
  const pairOf = (hl, dc) => {
    for (const a of hl) { const b = dc.find((x) => lessDc(x.m.name) === lessDc(a.m.name)); if (b) return [a, b]; }
    return [hl[0], dc[0]];
  };
  const sizeWords = (a, b) => ['width', 'height', 'depth'].map((w, i) => { const k = 'whd'[i]; return `${w} ${range(a.m.size[k])} and ${range(b.m.size[k])}`; }).join('; ');
  function why(a, b) {
    const bd = boxDev(a, b), fd = frontDev(a, b), id = insideDev(a, b);
    const named = lessDc(a.m.name) === lessDc(b.m.name);
    return [
      `One carcass: both are in the family "${a.fam.label}"${a.fam === b.fam && bd >= 0 ? `; the box matches panel for panel (${tally(a.box.map(kindOfPanel))})${bd ? `, the largest gap ${bd} mm` : ', to the millimetre'}` : ''}.`,
      `The same inside: ${a.inside.length ? `${insideWords(a.inside)}${id ? `, within ${id} mm` : ''}` : 'nothing inside either'}.`,
      `The same fronts: ${frontWords(a.fronts)}${a.fronts.length ? (fd ? `, each within ${fd} mm in size and place` : ', each the same size in the same place') : ''}.`,
      `Opened the same way: ${a.open}.`,
      `Sizes overlap: ${sizeWords(a, b)} mm.`,
      named ? `Named alike once DesignCafe's DC mark is off (${a.m.name}, ${b.m.name}).` : `Named differently (${a.m.name}, ${b.m.name}): matched on how they are built, not the name.`,
    ];
  }
  // what is the same and what differs between two units that are not the same unit
  function compare(a, b) {
    const alike = [], differ = [];
    if (a.fam === b.fam) alike.push(`One carcass: both in the family "${a.fam.label}".`);
    else differ.push(`The carcass: "${a.fam.label}" (${a.box.length} panels: ${tally(a.box.map(kindOfPanel))}) against "${b.fam.label}" (${b.box.length} panels: ${tally(b.box.map(kindOfPanel))}).`);
    (insideDev(a, b) >= 0 ? alike : differ).push(insideDev(a, b) >= 0 ? `The same inside: ${a.inside.length ? insideWords(a.inside) : 'nothing inside'}.` : `Inside: ${insideWords(a.inside)} against ${insideWords(b.inside)}.`);
    const fd = frontDev(a, b), fw = frontWords(a.fronts), fw2 = frontWords(b.fronts);
    if (fd >= 0) alike.push(`The same fronts: ${fw}.`);
    else differ.push(fw === fw2 ? `Fronts: both ${fw}, laid out differently (more than ${TOL} mm apart in size or place).` : `Fronts: ${fw} against ${fw2}.`);
    (a.open === b.open ? alike : differ).push(a.open === b.open ? `Opened the same way: ${a.open}.` : `Opening: ${a.open} against ${b.open}.`);
    (sizesOverlap(a, b) ? alike : differ).push(`${sizesOverlap(a, b) ? 'Sizes overlap' : 'Sizes'}: ${sizeWords(a, b)} mm.`);
    return { alike, differ };
  }

  const out = { same: [], partial: [], standalone: [], none: none.map((m) => ({ id: m.id, name: m.name, group: m.group, status: m.status, kind: m.kind, remarks: m.remarks, w: m.size.w })) };
  const one = clusters.filter((c) => !(c.HomeLane.length && c.DesignCafe.length));
  for (const c of clusters) {
    if (!(c.HomeLane.length && c.DesignCafe.length)) continue;
    const [a, b] = pairOf(c.HomeLane, c.DesignCafe);
    out.same.push({ id: out.same.length + 1, kind: c.lead.m.kind, family: c.fam.label, HomeLane: c.HomeLane.map(brief), DesignCafe: c.DesignCafe.map(brief), pair: [a.m.id, b.m.id], why: why(a, b) });
  }
  // partly similar: the nearest cluster of the other brand, the same carcass first, then the same fronts and inside
  for (const c of one) {
    const g = c.HomeLane.length ? 'HomeLane' : 'DesignCafe', o = g === 'HomeLane' ? 'DesignCafe' : 'HomeLane', u = c.lead;
    const others = clusters.filter((x) => x[o].length && x.lead.m.kind === u.m.kind);
    const score = (x) => { const v = x[o][0], r = compare(u, v); return { x, r, n: r.differ.length }; };
    let best = others.filter((x) => x.fam === c.fam).map(score).sort((p, q) => p.n - q.n)[0];
    if (!best) best = others.filter((x) => frontDev(u, x.lead) >= 0 && insideDev(u, x.lead) >= 0 && sizesOverlap(u, x.lead)).map(score).sort((p, q) => p.n - q.n)[0];
    // more than 2 of carcass, inside, fronts, opening and sizes different is not partly similar
    if (best && best.n > 2) best = null;
    if (!best) { out.standalone.push(...c.units.map((v) => ({ ...brief(v), family: c.fam.label, fronts: frontWords(v.fronts), open: v.open }))); continue; }
    const v = best.x[o][0];
    out.partial.push({ id: out.partial.length + 1, kind: u.m.kind, side: g, family: c.fam.label, how: best.x.fam === c.fam ? 'the same carcass' : 'the same fronts and inside', modules: c.units.map(brief), nearest: best.x[o].map(brief), pair: g === 'HomeLane' ? [u.m.id, v.m.id] : [v.m.id, u.m.id], alike: best.r.alike, differ: best.r.differ });
  }
  const count = (list, pick) => { const t = { HomeLane: 0, DesignCafe: 0 }; for (const x of list) for (const [g, n] of pick(x)) t[g] += n; return t; };
  out.counts = {
    same: { units: out.same.length, ...count(out.same, (x) => [['HomeLane', x.HomeLane.length], ['DesignCafe', x.DesignCafe.length]]) },
    partial: { units: out.partial.length, ...count(out.partial, (x) => [[x.side, x.modules.length]]) },
    standalone: count(out.standalone, (x) => [[x.group, 1]]),
    none: count(out.none, (x) => [[x.group, 1]]),
  };
  return out;
}
