// Project Atom: same look, another maker (PD, 29 Nov 2026: "yes, build the split", its fourth step). HomeLane and
// DesignCafe run two libraries for finishes and handles: of the laminates each brand needs in Category A only 3 are the
// same item, of the handles none. Items with the same maker code are already one item (src/recommend.mjs); this file
// proposes the next layer, a laminate or handle one brand chose that looks the same as one the other brand chose, from
// another maker or under another code. It only proposes: a pair becomes one item when a person confirms it (the server
// keeps the person's word in settings.json; src/atom.mjs applyEquivalents merges it, D1).
//   Laminates: the same finish family and pattern (solid colour, woodgrain, stone...), the same surface (suede, gloss,
//   matt...) where both are known, and the colour of their photographs within a few steps (CIE Lab distance); or, with
//   no photograph colour, the same name in the same family.
//   Handles: the same kind (knob, profile, pull, D handle), the same size (pitch) and the same finish family; the colour
//   of their photographs, where both have one, makes a pair strong.
// Only items in stock (Category A or B for the brand that chose them) are paired: there is no point matching what goes.

/** sRGB hex to CIE Lab (D65) */
export function lab(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16); if (!Number.isFinite(n)) return null;
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const X = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, Y = r * 0.2126 + g * 0.7152 + b * 0.0722, Z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
export const dE = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) : null);
const WORDS = /\b(sf|hg|hgl|high|gloss|glossy|matt?e?|suede|super|textured?|finish|dc|hl|laminate|lam|uni|deco|plain|solid|sd|ms|ss|nt|mr|vl|and|the|of|\d+(\.\d+)?\s*mm)\b/g;
export const normName = (s) => String(s ?? '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(WORDS, ' ').replace(/[^a-z]+/g, ' ').trim();
const jac = (a, b) => { const x = new Set(normName(a).split(' ').filter(Boolean)), y = new Set(normName(b).split(' ').filter(Boolean)); if (!x.size || !y.size) return 0; let k = 0; for (const t of x) if (y.has(t)) k++; return k / (x.size + y.size - k); };
const FIN = [['rose gold', /rose/], ['black', /black|ebony|\bblk\b/], ['gold', /gold|brass|champagne/], ['copper', /copper/], ['bronze', /bronze|antique|aged/], ['chrome', /chrome|\bcp\b|polished nickel/], ['steel', /\bss\b|stainless|steel|satin|nickel|brushed/], ['aluminium', /alumin|silver|anodi/], ['white', /white/], ['grey', /grey|gray|graphite|gun ?metal|titanium/]];
export const finishFamily = (s) => FIN.find(([, re]) => re.test(String(s ?? '').toLowerCase()))?.[0] ?? null;
export function handleKind(name, phys) {
  const n = String(name ?? '').toLowerCase();
  if (/knob/.test(n)) return 'knob';
  if (/gola|g[- ]?profile|profile|edge|\blip\b|grip/.test(n) || phys?.profile) return 'profile';
  if (/\bd[- ]?handle\b|\bd[- ]?type\b/.test(n)) return 'D handle';
  return 'pull';
}

/** candidate pairs for laminates and handles, best match first, from the recommendation's rows and the input loops */
export function equivalents(items, inputs) {
  const qOf = (r, b) => r.depth?.[b]?.q ?? 0, side = (r) => (qOf(r, 'HL') > 0 && !qOf(r, 'DC') ? 'HL' : qOf(r, 'DC') > 0 && !qOf(r, 'HL') ? 'DC' : null);
  const inStock = (r, b) => ['A', 'B'].includes(r.tier?.by?.[b]?.c);
  const out = { shades: [], handles: [] };
  // laminates and other finishes
  {
    const c = inputs.categories.shades, it = new Map((c?.items ?? []).map((i) => [i.key, i]));
    const fact = (r) => { const i = it.get(r.key); if (!i) return null; const ph = (i.physical ?? []).map((p) => c.phys?.[p]).filter(Boolean); const hex = i.picture?.hex ?? i.colour?.hex ?? ph.map((p) => p.picture?.hex ?? p.colour?.hex).find(Boolean) ?? null; const look = ph.map((p) => p.look).find(Boolean) ?? {};
      return { r, group: i.group, sub: i.sub ?? null, pattern: look.pattern ?? null, surface: look.surface ?? null, hex, lab: hex ? lab(hex) : null, make: ph[0]?.make || null, code: ph[0]?.code ?? null, phys: new Set(i.physical ?? []) }; };
    const rows = (items.shades ?? []).filter((r) => r.call !== 'Merge' && side(r) && inStock(r, side(r))).map(fact).filter(Boolean);
    const HLs = rows.filter((x) => side(x.r) === 'HL'), DCs = rows.filter((x) => side(x.r) === 'DC');
    const judge = (h, d) => {
      if (h.group !== d.group || [...h.phys].some((p) => d.phys.has(p))) return null;
      if (h.pattern && d.pattern && h.pattern !== d.pattern) return null;
      if (h.surface && d.surface && h.surface !== d.surface) return null;
      const e = dE(h.lab, d.lab), nm = jac(h.r.name, d.r.name), same = normName(h.r.name) && normName(h.r.name) === normName(d.r.name);
      // the same look needs the same pattern and surface on both: a solid colour can then be judged by its colour, a
      // woodgrain, stone or fabric only by its name as well (two woodgrains of one average colour are different grains)
      const known = !!(h.pattern && d.pattern), surf = !!(h.surface && d.surface), solid = h.pattern === 'solid colour';
      let level = null;
      if (known && surf && ((solid && e != null && e <= 3) || (same && (e == null || e <= 8)))) level = 'strong';
      else if (e != null ? e <= 8 && (known || nm >= 0.5) && (solid || nm >= 0.3) : (same || (nm >= 0.5 && known))) level = 'likely';
      if (!level) return null;
      const why = [e != null ? `photo colours ${e.toFixed(1)} apart (3 or less looks the same, 8 or less close)` : 'no photo colour on one side', h.pattern && d.pattern ? `both ${h.pattern}` : null, h.surface && d.surface ? `both ${h.surface}` : null, same ? 'the same name' : nm >= 0.5 ? 'a similar name' : null].filter(Boolean);
      return { level, score: (e ?? 6) - nm * 2 - (same ? 2 : 0), dE: e == null ? null : +e.toFixed(1), why };
    };
    out.shades = pairUp(HLs, DCs, judge, 'shades');
  }
  // handles
  {
    const c = inputs.categories.handles, it = new Map((c?.items ?? []).map((i) => [i.key, i]));
    const fact = (r) => { const i = it.get(r.key); if (!i) return null; const ph = (i.physical ?? []).map((p) => c.phys?.[p]).filter(Boolean)[0] ?? {}; const hex = i.picture?.hex ?? i.colour?.hex ?? ph.picture?.hex ?? null;
      return { r, kind: handleKind(i.name, ph), pitch: Number(ph.pitch) || null, finish: finishFamily(`${ph.finish ?? ''} ${i.name}`), hex, lab: hex ? lab(hex) : null, make: ph.make || null, code: ph.code ?? null, phys: new Set(i.physical ?? []) }; };
    const rows = (items.handles ?? []).filter((r) => r.call !== 'Merge' && side(r) && inStock(r, side(r))).map(fact).filter(Boolean);
    const HLs = rows.filter((x) => side(x.r) === 'HL'), DCs = rows.filter((x) => side(x.r) === 'DC');
    const judge = (h, d) => {
      if ([...h.phys].some((p) => d.phys.has(p)) || h.kind !== d.kind || !h.finish || h.finish !== d.finish) return null;
      const knob = h.kind === 'knob', sizeOk = knob ? (!h.pitch || !d.pitch || Math.abs(h.pitch - d.pitch) <= 8) : (h.pitch && d.pitch && h.pitch === d.pitch);
      if (!sizeOk) return null;
      // the same kind, size and finish is close; it looks the same only when the photographs agree too
      const e = dE(h.lab, d.lab), level = e != null && e <= 6 && jac(h.r.name, d.r.name) >= 0.3 ? 'strong' : e != null && e > 15 ? null : 'likely';
      if (!level) return null;
      return { level, score: (e ?? 10) - jac(h.r.name, d.r.name) * 3, dE: e == null ? null : +e.toFixed(1), why: [`both ${h.kind}s`, knob ? null : `${h.pitch} mm`, `${h.finish} finish`, e != null ? `photo colours ${e.toFixed(1)} apart` : null, h.make && d.make && h.make !== d.make ? `${h.make} and ${d.make}` : null].filter(Boolean) };
    };
    out.handles = pairUp(HLs, DCs, judge, 'handles');
  }
  return out;
}

/** each item's best match on the other side, both ways, one pair each, strongest first */
function pairUp(HLs, DCs, judge, area) {
  const pairs = new Map();
  const take = (h, d, j) => { const k = `${h.r.key}|${d.r.key}`; if (!pairs.has(k)) pairs.set(k, { area, a: h.r.key, b: d.r.key, ...j, an: h.r.name, bn: d.r.name, am: h.make, bm: d.make, ac: h.code, bc: d.code, aq: Math.round(h.r.depth?.HL?.q ?? 0), bq: Math.round(d.r.depth?.DC?.q ?? 0), ah: h.r.homes?.HL ?? 0, bh: d.r.homes?.DC ?? 0, acat: h.r.tier?.by?.HL?.c ?? null, bcat: d.r.tier?.by?.DC?.c ?? null, apic: h.r.picture ?? null, bpic: d.r.picture ?? null, ahex: h.hex, bhex: d.hex, u: h.r.depth?.HL?.uk ?? null }); };
  for (const [from, to, flip] of [[DCs, HLs, true], [HLs, DCs, false]]) for (const x of from) {
    let bestJ = null, bestY = null;
    for (const y of to) { const [h, d] = flip ? [y, x] : [x, y], j = judge(h, d); if (j && (!bestJ || j.score < bestJ.score || (j.score === bestJ.score && (y.r.homes?.[flip ? 'HL' : 'DC'] ?? 0) > (bestY.r.homes?.[flip ? 'HL' : 'DC'] ?? 0)))) { bestJ = j; bestY = y; } }
    if (bestJ) { const [h, d] = flip ? [bestY, x] : [x, bestY]; take(h, d, bestJ); }
  }
  return [...pairs.values()].sort((p, q) => (p.level === q.level ? 0 : p.level === 'strong' ? -1 : 1) || p.score - q.score);
}
