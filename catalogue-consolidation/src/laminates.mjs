// Project Atom: the decorative finishes, laminates first (PD, 1 Dec 2026: "laminates will be decided based on, let's say,
// brand ethos. When I say laminates, I'm talking about laminates, PU membrane, duco, and the decorative laminates, not the
// inner and carcase laminates. That's a different kind of math"; 2 Dec 2026: "download them and start laminates", with
// "where we can procure all the laminate shades and colours from"). The working catalogue's pre-work for decorative
// laminates and for the fronts (acrylic, membrane, PU and duco, floor to ceiling), each brand on its own homes:
//   utilisation   each brand's items in order of their use, use counted on both the projects that chose an item and
//                 the sq ft they used (half each: PD, 2 Dec 2026: "the factor is always dependent on both number of
//                 projects using a material and number of units / sq ft used"): A until the A line of the brand's use, B
//                 to its B line, C beyond. The lines are variables (PD, 2 Dec 2026: "make the line a variable"): 70% and
//                 90% for HomeLane (a curated default list), 70% and 95% for DesignCafe (choice depth) to start, changed
//                 on the page, the pre-work worked out again on the changed lines (tierPrep), saved in settings.json.
//                 Fronts are lined up inside their finish family, since a home picks acrylic, membrane, PU or floor to
//                 ceiling first.
//   ethos         DesignCafe's Signature shades that homes chose stay at least B (the Brand Key: exclusive Signature looks).
//   one spec      an item in one brand's A that the other brand's homes also chose is at least B in that brand too.
//   procurement   each item's vendor: the category team's finishes workbook (Sub-category Map, All Decorative), else the
//                 maker Nucleus lists; VIR's names as one and Leader by Stylam as Stylam, as the team's workbook does.
// The lines are a starting point the category team changes on the page; the rule's numbers are here, in one place.
// Read-only: .data/sim-base.json (passed in), .data/inputs.json and .data/workbooks/finishes.json.

export const LAM_RULE = {
  version: '2026-12-02',
  lines: { HL: { A: 0.7, B: 0.9 }, DC: { A: 0.7, B: 0.95 } },
  // an item's use: this much its share of the brand's projects, the rest its share of the brand's sq ft
  projects: 0.5,
  why: {
    sig: 'DesignCafe B: a Signature shade its homes chose (exclusive Signature looks).',
    shared: "B: in the other brand's A, and this brand's homes chose it too (one spec).",
  },
  explain: [
    "An item's use is half its share of the brand's projects (the homes that chose it) and half its share of the brand's sq ft: both count, always.",
    "Each brand's items in order of that use; A until the brand's A line, B until its B line, C beyond. The lines are set on this page; 70% and 90% for HomeLane (a curated default list), 70% and 95% for DesignCafe (choice depth) to start.",
    "DesignCafe's Signature shades that its homes chose stay at least B (the Brand Key: exclusive Signature looks).",
    "An item in one brand's A that the other brand's homes also chose is at least B there too (one spec where both already buy it).",
    'Fronts are lined up inside their finish family (acrylic, membrane, PU, floor to ceiling), since a home picks the family first.',
    "An old or differing Nucleus code folds into the code the team's offering keeps (the team's Nucleus HL clean-up).",
  ],
};
const BN = { HL: 'HomeLane', DC: 'DesignCafe' };
const pct = (x) => `${Math.round(x * 1000) / 10}%`;
/** the reason for a tier at the lines in force */
export const whyTier = (b, t, L) => `${BN[b]} ${t}: within the ${pct(L[b][t])} line of its use (projects and sq ft, half each).`;
/** lines as given, checked: each brand's A from 30% to 99%, its B from its A to 99.9% */
export function checkLines(x) {
  const out = {};
  for (const b of ['HL', 'DC']) {
    const A = Number(x?.[b]?.A), B = Number(x?.[b]?.B);
    if (!Number.isFinite(A) || A < 0.3 || A > 0.99) throw new Error(`${BN[b]} A line: 30% to 99%`);
    if (!Number.isFinite(B) || B < A || B > 0.999) throw new Error(`${BN[b]} B line: from its A line to 99.9%`);
    out[b] = { A: Math.round(A * 1000) / 1000, B: Math.round(B * 1000) / 1000 };
  }
  return out;
}
const BRANDS = ['HL', 'DC'];
const nc = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
/** a vendor's name as the category team's workbook groups them */
export const vendorName = (v) => { const s = String(v ?? '').trim(); if (!s || s === '-' || /^null$/i.test(s)) return null; if (/^VIR\b/i.test(s)) return 'VIR / Rushil'; if (/^Leader by Stylam/i.test(s)) return 'Stylam'; if (/^Design ?tree/i.test(s)) return 'Design Tree'; return s; };
export const isDecorative = (e) => e.list === 'laminates' && /^(Decorative laminate|dec)( ·|$)/.test(e.sub ?? '');
/** a front's finish family, or null for a front line no shade was matched to */
export const frontFamily = (e) => { const s = (e.sub ?? '').split(' · ')[0]; return /^PU$/i.test(s) ? 'PU' : /^Acrylic$/i.test(s) ? 'Acrylic' : /^(Membrane|mem)$/i.test(s) ? 'Membrane' : /^Floor to ceiling$/i.test(s) ? 'Floor to ceiling' : null; };

/** vendors and ranges by code, per brand, from the team's finishes workbook */
export function vendorBook(wb) {
  const S = wb?.sheets ?? {}, byCode = { HL: new Map(), DC: new Map() };
  const [mh, ...mr] = S['Sub-category Map'] ?? [[]]; const ix = (h) => mh.indexOf(h);
  for (const r of mr) { const b = r[ix('Brand')] === 'HL' ? 'HL' : r[ix('Brand')] === 'DC' ? 'DC' : null; if (!b) continue; for (const c of String(r[ix('Code')] ?? '').split(/[,/]/)) if (nc(c)) byCode[b].set(nc(c), { vendor: vendorName(r[ix('Vendor')]), range: r[ix('Sub-category')] ?? null, abc: r[ix('ABC')] ?? null, cat: r[ix('Category')] ?? null }); }
  const [ah, ...ar] = S['All Decorative'] ?? [[]]; const ax = (h) => ah.indexOf(h);
  for (const r of ar) for (const [b, code, make] of [['HL', 'HL Mfg Code (as listed)', 'HL Make'], ['DC', 'DC Mfg Code (as listed)', 'DC Make']]) for (const c of String(r[ax(code)] ?? '').split(/,/)) { const k = nc(c); if (!k) continue; const cur = byCode[b].get(k) ?? {}; byCode[b].set(k, { ...cur, vendor: cur.vendor ?? vendorName(r[ax(make)]), premium: r[ax('Premium / Non-Premium')] ?? null }); }
  // the team's Nucleus clean-up: an old or differing Nucleus code points to the Core sheet's code, and its verdict
  const notes = new Map(), VEND = [...new Set([...byCode.HL.values(), ...byCode.DC.values()].map((x) => x.vendor).filter(Boolean))];
  const [ch, ...cr] = S['Nucleus HL Clean-up'] ?? [[]]; const cx = (h) => ch.indexOf(h);
  for (const r of cr) { const k = nc(r[cx('Nucleus Mfg Code')]); if (!k) continue; const m = String(r[cx('Core sheet match')] ?? '').match(/^(.*?)\s+(\d[\w ]*?)\s+\[/), to = m ? nc(m[2]) : null;
    notes.set(k, { bucket: r[cx('Clean-up bucket')], to, toName: m ? m[1].trim() : null });
    if (to && !byCode.HL.has(k) && byCode.HL.has(to)) byCode.HL.set(k, { ...byCode.HL.get(to), via: to }); }
  // bought but not in the offering: the team's list of stock codes consumed, the maker where its description names one
  const [nh, ...nr] = S['Consumed, not in offering'] ?? [[]]; const nx = (h) => nh.indexOf(h); const notOffered = { HL: new Set(), DC: new Set() };
  for (const r of nr) { const b = r[nx('Brand')] === 'DC' ? 'DC' : 'HL', desc = String(r[nx('Description')] ?? ''), parts = desc.split('_'), code = nc(parts.length > 2 ? parts[1] : (desc.match(/\b(\d{3,6}\s?[A-Z]{0,4})\b/i) ?? [])[1]);
    if (!code) continue; notOffered[b].add(code); const v = VEND.find((x) => new RegExp(`\\b${x.split(' / ')[0]}\\b`, 'i').test(desc));
    for (const bb of ['HL', 'DC']) if (v && !byCode[bb].has(code)) byCode[bb].set(code, { vendor: v, via: 'consumed, not in offering' }); }
  byCode.notes = notes; byCode.notOffered = notOffered;
  return byCode;
}

/** the pre-work for every decorative laminate and front in the sim base, and what it comes to */
export function finishRange({ base, inputs, wb, lines = LAM_RULE.lines }) {
  const E = base.elements, S = inputs?.categories?.shades ?? { items: [], rows: [], phys: {} };
  const items = new Map(S.items.map((i) => [i.key, i])), rows = new Map(S.rows.map((r) => [r.key, r])), book = vendorBook(wb);
  // the Nucleus laminates behind an element: a team item's, a laminate's own, or a shade row's
  const physOf = (e) => { const it = items.get(e.key); if (it) return it.physical.map((k) => S.phys[k]).filter(Boolean); const r = rows.get(e.key); return r && S.phys[r.physical] ? [S.phys[r.physical]] : []; };
  const codesOf = (e) => { const s = (e.sub ?? '').split(' · '); const c = s.length > 2 ? s.slice(2).join(' · ').split(/,\s*/) : []; for (const p of physOf(e)) c.push(p.code); const r = rows.get(e.key); if (r) c.push(r.code); const it = items.get(e.key); for (const b of BRANDS) if (it?.team?.[b]?.code) c.push(it.team[b].code); return [...new Set(c.map(nc).filter(Boolean))]; };
  const info = (e) => {
    const it = items.get(e.key), ph = physOf(e), codes = codesOf(e), o = {};
    for (const b of BRANDS) {
      const other = b === 'HL' ? 'DC' : 'HL', hit = codes.map((c) => book[b].get(c)).find((x) => x?.vendor) ?? codes.map((c) => book[other].get(c)).find((x) => x?.vendor);
      const row = rows.get(e.key), vendor = vendorName(e.make?.[b]) ?? vendorName(it?.team?.[b]?.make) ?? hit?.vendor ?? ph.map((p) => vendorName(p.make)).find(Boolean) ?? vendorName(row?.make) ?? null;
      const range = e.range?.[b] ?? it?.team?.[b]?.sub ?? codes.map((c) => book[b].get(c)?.range).find(Boolean) ?? null;
      o[b] = { vendor, range, abc: it?.team?.[b]?.abc ?? codes.map((c) => book[b].get(c)?.abc).find(Boolean) ?? null };
    }
    const pic = it?.picture ?? ph.find((p) => p.picture)?.picture ?? null;
    // the team's clean-up verdict on an old Nucleus code, and whether the team's offering carries it
    const cl = codes.map((c) => book.notes.get(c)).find(Boolean), off = BRANDS.filter((b) => e.homes[b] > 0 && !it?.team?.[b] && codes.some((c) => book.notOffered[b].has(c)));
    const note = [cl && cl.bucket !== 'Keep' ? `Team's Nucleus clean-up: ${cl.bucket}${cl.toName ? ` (the offering lists it as ${cl.toName})` : ''}` : null, off.length ? `Bought for ${off.map((b) => (b === 'HL' ? 'HomeLane' : 'DesignCafe')).join(' and ')} homes, not in the team's offering` : null].filter(Boolean).join('. ');
    return { ...o, codes, note, img: pic?.file ?? null, hex: pic?.hex ?? it?.colour?.hex ?? ph.find((p) => p.colour)?.colour?.hex ?? e.hex ?? null, picFrom: pic?.source ?? null };
  };
  const groups = [['laminates', 'Decorative laminates', (e) => (isDecorative(e) ? 'laminates' : null)], ['fronts', 'Fronts', (e) => (e.list === 'fronts' ? frontFamily(e) : null)]];
  const out = new Map(), summary = {}, prep = {};
  for (const [gid, label, fam] of groups) {
    const idx = E.map((e, i) => i).filter((i) => fam(E[i]));
    for (const i of idx) out.set(i, { family: fam(E[i]), info: info(E[i]), p: [null, null], w: ['', ''], share: [null, null], homes: [0, 0] });
    // the same laminate under an old or differing Nucleus code folds into the code the team's offering keeps (its clean-up)
    const byCode = new Map(); for (const i of idx) for (const c of out.get(i).info.codes) if (!byCode.has(c) || E[i].homes.HL + E[i].homes.DC > E[byCode.get(c)].homes.HL + E[byCode.get(c)].homes.DC) byCode.set(c, i);
    for (const i of idx) { const cl = out.get(i).info.codes.map((c) => book.notes.get(c)).find((x) => x?.to && /Code differs|Duplicate/.test(x.bucket)); const t = cl ? byCode.get(cl.to) : null;
      if (t != null && t !== i && !out.get(t).into) { out.get(i).into = t; out.get(i).w = [`Folded into ${E[t].name} (${cl.to}): the team's clean-up maps this Nucleus code to it.`, `Folded into ${E[t].name} (${cl.to}): the team's clean-up maps this Nucleus code to it.`]; } }
    const canon = (i) => out.get(i).into ?? i, heads = idx.filter((i) => out.get(i).into == null);
    // each brand's homes per item, a home counted once when it chose two codes of the same laminate
    const homeSets = Object.fromEntries(BRANDS.map((b) => [b, base.homeNeeds.filter(([x]) => x === b).map(([, ns]) => [...new Set(ns.map((k) => base.needs[k][0]).filter((i) => out.has(i) && fam(E[i])).map(canon))]).filter((h) => h.length)]));
    BRANDS.forEach((b, j) => { for (const h of homeSets[b]) for (const i of h) out.get(i).homes[j]++; });
    const units = (i, b) => E[i].units[b] + idx.filter((x) => out.get(x).into === i).reduce((n, x) => n + E[x].units[b], 0);
    // the group's prep: each item's projects, sq ft, family and flags, and each brand's homes as lists of items
    const pos = new Map(heads.map((i, n) => [i, n]));
    prep[gid] = { label, folded: idx.length - heads.length,
      items: heads.map((i) => { const o = out.get(i); return { e: i, ek: E[i].key, fam: o.family, h: o.homes, u: BRANDS.map((b) => Math.round(units(i, b) * 10) / 10), sig: /^Signature/i.test(o.info.DC.range ?? ''), v: [o.info.HL.vendor, o.info.DC.vendor], rg: [o.info.HL.range, o.info.DC.range] }; }),
      homes: Object.fromEntries(BRANDS.map((b) => [b, homeSets[b].map((h) => h.map((i) => pos.get(i)))])) };
  }
  // the tiers at the lines in force, back on the elements
  const T = Object.fromEntries(Object.entries(prep).map(([g, pr]) => [g, tierPrep(pr, lines)]));
  for (const [g, pr] of Object.entries(prep)) pr.items.forEach((it, n) => { const o = out.get(it.e), t = T[g].tiers[n]; o.p = t.p; o.w = t.w; o.share = t.sh; });
  for (const [g, t] of Object.entries(T)) summary[g] = t.summary;
  return { rule: LAM_RULE, byElement: out, summary, prep, lines };
}

/** a group's tiers at the given lines: each brand's items lined up on their use (projects and sq ft, half each, inside
 * each finish family), A to the A line, B to the B line; then the ethos and one spec; and what it comes to. Pure: the
 * build runs it at the default lines, the server at the lines a person tries or saves on the page. */
export function tierPrep(pr, lines = LAM_RULE.lines) {
  const W = LAM_RULE.projects, I = pr.items, tiers = I.map(() => ({ p: [null, null], w: ['', ''], sh: [null, null] }));
  BRANDS.forEach((b, j) => {
    const L = lines[b];
    for (const f of [...new Set(I.map((x) => x.fam))]) {
      const used = I.map((x, n) => n).filter((n) => I[n].fam === f && I[n].h[j] > 0);
      const H = used.reduce((s, n) => s + I[n].h[j], 0), U = used.reduce((s, n) => s + I[n].u[j], 0);
      const use = (n) => W * (H ? I[n].h[j] / H : 0) + (1 - W) * (U ? I[n].u[j] / U : 0);
      used.sort((a, c) => use(c) - use(a) || I[c].h[j] - I[a].h[j]);
      let cum = 0;
      for (const n of used) { const before = cum, t = tiers[n]; cum += use(n); t.sh[j] = Math.round(1000 * cum) / 10;
        if (before < L.A) { t.p[j] = 'A'; t.w[j] = whyTier(b, 'A', lines); } else if (before < L.B) { t.p[j] = 'B'; t.w[j] = whyTier(b, 'B', lines); } }
    }
  });
  I.forEach((x, n) => { const t = tiers[n];
    if (x.h[1] > 0 && x.sig && !t.p[1]) { t.p[1] = 'B'; t.w[1] = LAM_RULE.why.sig; }
    for (const [j, k] of [[0, 1], [1, 0]]) if (t.p[k] === 'A' && x.h[j] > 0 && !t.p[j]) { t.p[j] = 'B'; t.w[j] = LAM_RULE.why.shared; }
  });
  const round = (x) => Math.round(1000 * x) / 10;
  const summary = { label: pr.label, folded: pr.folded, lines, brands: Object.fromEntries(BRANDS.map((b, j) => {
    const used = I.map((x, n) => n).filter((n) => I[n].h[j] > 0), Hs = pr.homes[b], full = (ok) => (Hs.length ? round(Hs.filter((h) => h.every(ok)).length / Hs.length) : null);
    const inT = (t) => used.filter((n) => tiers[n].p[j] === t), A = inT('A'), B = inT('B');
    const H = used.reduce((s, n) => s + I[n].h[j], 0), U = used.reduce((s, n) => s + I[n].u[j], 0);
    const sh = (xs, f) => { const tot = f === 'h' ? H : U; return tot ? round(xs.reduce((s, n) => s + I[n][f][j], 0) / tot) : null; };
    const vend = {}; for (const [t, xs] of [['A', A], ['B', B]]) for (const n of xs) { const v = I[n].v[j] ?? 'Not stated'; (vend[v] ??= { A: 0, B: 0, picks: 0, sqft: 0 })[t]++; vend[v].picks += I[n].h[j]; vend[v].sqft += I[n].u[j]; }
    const ranges = {}; for (const n of used) { const r = I[n].rg[j] ?? 'Not stated', t = tiers[n].p[j] ?? 'C'; (ranges[r] ??= { A: 0, B: 0, C: 0, picks: 0 })[t]++; ranges[r].picks += I[n].h[j]; }
    return [b, { homes: Hs.length, used: used.length, A: A.length, B: B.length, C: used.length - A.length - B.length,
      picksA: sh(A, 'h'), picksAB: sh([...A, ...B], 'h'), sqftA: sh(A, 'u'), sqftAB: sh([...A, ...B], 'u'),
      fullA: full((n) => tiers[n].p[j] === 'A'), fullAB: full((n) => !!tiers[n].p[j]),
      vendors: Object.entries(vend).sort((a, c) => c[1].picks - a[1].picks).map(([v, x]) => ({ v, A: x.A, B: x.B, share: H ? round(x.picks / H) : null, sqft: U ? round(x.sqft / U) : null })),
      ranges: Object.entries(ranges).sort((a, c) => c[1].picks - a[1].picks).map(([r, x]) => ({ r, ...x })) }];
  })), both: tiers.filter((t) => t.p[0] && t.p[1]).length, distinct: tiers.filter((t) => t.p[0] || t.p[1]).length,
  sharedVendors: (() => { const s = (j) => new Set(I.filter((x, n) => tiers[n].p[j]).map((x) => x.v[j]).filter(Boolean)); const a = s(0), c = s(1); return [...a].filter((v) => c.has(v)); })() };
  return { tiers, summary };
}
