// Project Atom: a module's look, read from its fronts (PD, 3 Dec 2026: "bundle the modules that look similar together").
// The fronts are Module Analytics' construction of the module from Nucleus's own formulas: [name, type, w, h, x, z], x
// from the left, z up, in mm. A look is how the fronts sit: shutters, drawers, glass, flaps, a blind corner's hidden side
// and open space, cut the way a front is laid out (rows that span the unit first, then bays, then rows inside each bay).
// A left and a right version (mirror images) are one look; a skirting drawer is one whatever its height; an L corner,
// whose two arms meet at a right angle, is read by row. How a front opens (handle, G-profile, Gola), what is inside, how
// the box is built, the sizes and the brand do not split a look. Pure: no files, no network.

export const TOL = 20, GAP = 0.15, PLINTH = 200;
export const NOUN = {
  S: ['shutter', 'shutters'], C: ['shutter on a 9-crank hinge', 'shutters on a 9-crank hinge'], G: ['glass shutter', 'glass shutters'],
  D: ['drawer', 'drawers'], H: ['glass drawer', 'glass drawers'], P: ['aluminium profile drawer', 'aluminium profile drawers'], K: ['skirting drawer', 'skirting drawers'],
  F: ['flap', 'flaps'], B: ['blind corner panel', 'blind corner panels'], O: ['open space', 'open spaces'], '?': ['front', 'fronts'],
};
/** one Nucleus front type, as it looks; null for what is not a front (a filler, a back panel, a built-in counter top) */
export function pieceKind(t) {
  if (/^(GPR)?(SM)?FL$/.test(t)) return null;
  if (t === 'PL') return 'B';
  if (t === 'PBP' || /^INCT/.test(t)) return null;
  if (t === 'GLGS' || t === 'GLGPS') return 'G';
  if (t === 'INF-G') return null; // the glass inside an aluminium profile drawer, not placed on its own
  if (t === 'GLGDF') return 'H';
  if (/^AP/.test(t)) return 'P';
  if (t === 'FDS') return 'F';
  if (/Crank/.test(t)) return 'C';
  if (/DF$/.test(t)) return 'D';
  if (/PS/.test(t)) return 'S';
  return '?';
}
/** how the fronts open: a G-profile, a Gola channel, or a handle; None with no front */
export const gripOf = (ts) => (!ts.length ? 'None' : ts.some((t) => t.startsWith('GPR')) ? 'G-profile' : ts.some((t) => /^(G|APG|INF-G)/.test(t)) ? 'Gola' : 'Handle');
export const GRIPS = [['Handle', 'Handle'], ['G-profile', 'G-profile'], ['Gola', 'Gola'], ['None', 'No front']];

function split(ps, a, l) {
  const s = [...ps].sort((p, q) => p[a] - q[a]), out = []; let cur = [], end = -Infinity;
  for (const p of s) { if (cur.length && p[a] >= end - TOL) { out.push(cur); cur = []; end = -Infinity; } cur.push(p); end = Math.max(end, p[a] + p[l]); }
  if (cur.length) out.push(cur);
  return out;
}
function cut(ps) {
  if (ps.length === 1) return { t: 'p', k: ps[0].k, h: ps[0].h };
  const rows = split(ps, 'z', 'h');
  if (rows.length > 1) {
    const c = rows.reverse().map(cut), h = rows.map((r) => Math.max(...r.map((p) => p.z + p.h)) - Math.min(...r.map((p) => p.z)));
    // a stack of drawers (leaving out open space and a skirting drawer) is equal or graduated
    const keep = c.map((x) => x.k !== 'K' && x.k !== 'O'), stack = c.filter((_, i) => keep[i]), hs = h.filter((_, i) => keep[i]);
    const drawers = stack.length > 1 && stack.every((x) => x.t === 'p' && 'DHP'.includes(x.k) && x.k === stack[0].k);
    return { t: 'r', c, gr: drawers ? Math.max(...hs) / Math.max(1, Math.min(...hs)) > 1.35 : null };
  }
  const cols = split(ps, 'x', 'w');
  if (cols.length > 1) return { t: 'c', c: cols.map(cut) };
  return { t: 'p', k: ps.map((p) => p.k).sort().join(''), h: Math.max(...ps.map((p) => p.h)) };
}
const sig = (n, mir) => (n.t === 'p' ? n.k : n.t === 'r' ? `[${n.c.map((x) => sig(x, mir)).join('/')}]${n.gr == null ? '' : n.gr ? 'g' : 'e'}` : `(${(mir ? [...n.c].reverse() : n.c).map((x) => sig(x, mir)).join('|')})`);
const words1 = (k, n) => `${n} ${(NOUN[k] ?? NOUN['?'])[n === 1 ? 0 : 1]}`;
function words(n) {
  if (n.t === 'p') return n.k === 'O' ? 'open' : n.k.length > 1 ? `${n.k.length} overlapping fronts` : words1(n.k, 1);
  if (n.t === 'c' && n.c.every((x) => x.t === 'p' && x.k !== 'O')) {
    const cnt = new Map(); for (const x of n.c) cnt.set(x.k, (cnt.get(x.k) ?? 0) + 1);
    return [...cnt].map(([k, c]) => words1(k, c)).join(' and ') + (cnt.size > 1 ? ', side by side' : '');
  }
  if (n.t === 'r') {
    let c = n.c; const kick = c.length > 1 && c.at(-1).k === 'K'; if (kick) c = c.slice(0, -1);
    const top = c.length > 1 && c[0].k === 'O', bot = c.length > 1 && c.at(-1).k === 'O', mid = c.slice(top ? 1 : 0, bot ? -1 : undefined);
    const stack = mid.length > 1 && n.gr != null;
    let s = stack ? `${words1(mid[0].k, mid.length)}, ${n.gr ? 'graduated' : 'equal'}` : mid.map(words).join(' over ');
    if (top) s = `open over ${s}`;
    if (bot) s = `${s}${stack ? ',' : ''} over open`;
    return kick ? `${s}, with a skirting drawer` : s;
  }
  return `${n.c.length} bays: ${n.c.map(words).join('; ')}`;
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const near = (p, x, z, w, h) => Math.abs(p.x - x) <= TOL && Math.abs(p.z - z) <= TOL && Math.abs(p.w - w) <= TOL && Math.abs(p.h - h) <= TOL;

/**
 * A module's look.
 * @param c its construction ({ size: { W, H }, fronts: [[name, type, w, h, x, z]] })
 * @param m the module ({ code, name }): its name says a blind corner, its code an L corner, both a skirting drawer
 * @returns { key, label, grip, types }
 */
export function lookOf(c, m = {}) {
  const W = c?.size?.W ?? 0, Hh = c?.size?.H ?? 0, fr = c?.fronts ?? [], ps = [];
  const skirting = /SKTDR|skirting drawer/i.test(`${m.code ?? ''} ${m.name ?? ''}`);
  for (const [, type, w, h, x, z] of fr) {
    let k = pieceKind(type); if (!k) continue;
    if (skirting && k === 'D' && h <= 160 && z <= 20) k = 'K'; // the drawer in the skirting
    if (k === 'D' && h > 400 && h > 1.5 * w) k = 'S'; // a tall, narrow pull-out front reads as a shutter
    if (!ps.some((p) => near(p, x, z, w, h))) ps.push({ k, x, z, w, h }); // a facia and its profile in one place: one front
  }
  const types = fr.map((f) => f[1]).filter((t) => pieceKind(t)), grip = gripOf(types);
  if (!ps.length) return { key: 'O', label: 'Open, no front', grip, types };
  if (types.some((t) => /LC$/.test(t)) || /(^|[-\s])BLC/i.test(m.code ?? '')) {
    const rows = split(ps.filter((p) => p.k !== 'B'), 'z', 'h'), k = rows[0]?.[0]?.k ?? '?';
    return { key: `L:${k}${rows.length}`, label: `L corner, ${rows.length > 1 ? words1(k, rows.length) : NOUN[k]?.[1] ?? 'fronts'}`, grip, types };
  }
  // what the fronts leave uncovered at an edge: a blind corner's hidden side, or open space (a wicker basket, a
  // dishwasher); a skirting under the box is not open space
  const blind = /blind/i.test(m.name ?? '');
  const x0 = Math.min(...ps.map((p) => p.x)), x1 = Math.max(...ps.map((p) => p.x + p.w)), z0 = Math.min(...ps.map((p) => p.z)), z1 = Math.max(...ps.map((p) => p.z + p.h));
  if (Hh && z0 > GAP * Hh && z0 > Math.max(PLINTH, (c.skirt ?? 0) + TOL)) ps.push({ k: 'O', x: x0, z: 0, w: x1 - x0, h: z0 - TOL * 2 });
  if (Hh && Hh - z1 > GAP * Hh) ps.push({ k: 'O', x: x0, z: z1 + TOL * 2, w: x1 - x0, h: Hh - z1 - TOL * 2 });
  if (W && x0 > GAP * W) ps.push({ k: blind ? 'B' : 'O', x: 0, z: 0, w: x0 - TOL * 2, h: Math.max(Hh, z1) });
  if (W && W - x1 > GAP * W) ps.push({ k: blind ? 'B' : 'O', x: x1 + TOL * 2, z: 0, w: W - x1 - TOL * 2, h: Math.max(Hh, z1) });
  const tree = cut(ps), a = sig(tree, false), b = sig(tree, true);
  // a blind corner, with its panel or without: the blind side and the rest
  if (tree.t === 'c' && tree.c.some((x) => x.k === 'B')) {
    const rest = tree.c.filter((x) => x.k !== 'B'), inner = rest.length === 1 ? rest[0] : { t: 'c', c: rest };
    const ia = sig(inner, false), ib = sig(inner, true);
    return { key: `B:${ia < ib ? ia : ib}`, label: `Blind corner, ${words(inner)}`, grip, types };
  }
  return { key: a < b ? a : b, label: cap(words(tree)), grip, types };
}
