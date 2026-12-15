// Catalogue Consolidation: loop 1.2, laminates, prelam and the other shades (PD, 28 Nov 2026: "go ahead with laminates
// and prelam"; the same way as boards: the category team's groups kept as they are, everything merged underneath, the
// utilisation marked, and Keep or Discard for the end state). Three levels:
//   a group (the team's: decorative, carcass and liners, acrylic, membrane, PU, floor to ceiling; and prelam colours)
//   a décor (the team's item, both brands' sides) or, where the team's list has none, a laminate by its maker code
//   the Nucleus rows: the same shade under each finish type (Laminate, Laminate-DC, Laminate 12-DC ...)
// Read-only: the staged Nucleus dump, Nucleus Pricing, .data/decisions.json (the team's items, already matched to Nucleus
// by maker code), .data/use-shades.json (scripts/use-shades.sql) and .data/sap.json.
import { tagsOf, familiesOf, sample } from './inputs.mjs';
import { SHADE_RULES, SHADE_RULES_VERSION, oursForShade } from './recommend.mjs';
import { describeLaminate, describeDecor, describeImage, lookOf } from './describe.mjs';

export const GROUPS = [
  ['dec', 'Laminates: decorative'], ['car', 'Laminates: carcass and liners'], ['acr', 'Acrylic'], ['mem', 'Membrane'], ['pu', 'PU'],
  ['ftc', 'Floor to ceiling'], ['pre', 'Prelam colours'], ['oth', 'Other finishes'],
];
/** a finish type's family and the team group it falls in */
export function familyOf(ftName) {
  const u = String(ftName ?? '').toUpperCase();
  if (/PRELAM|\bPLPB\b|\bPL\b/.test(u)) return ['Prelam', 'pre'];
  if (/ACRYLIC/.test(u)) return ['Acrylic', 'acr'];
  if (/MEMBRANE/.test(u)) return ['Membrane', 'mem'];
  if (/FTC|FLOOR TO CEILING/.test(u)) return ['Floor to ceiling', 'ftc'];
  if (/\bPU\b|^PU|PU[- ]|\bOS-|OSL/.test(u)) return ['PU', 'pu'];
  if (/LAMINATE/.test(u)) return /CABINET|LINER|CARCASS/.test(u) ? ['Laminate', 'car'] : ['Laminate', 'dec'];
  return ['Other', 'oth'];
}
export const normCode = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const yes = (v) => v === 1 || v === '1' || v === true;
const day10 = (s) => String(s ?? '').slice(0, 10);

export function buildShades({ all, prices, sap, decisions, use, seed, pictures }) {
  const SRC = {
    row: 'Nucleus dump: finishtypeseriesshades (a shade), finishtypeseries (its series, with the brands), finishtypes (its finish type)',
    brand: 'Nucleus dump: finishtypeseries.Brands, every tag kept',
    team: "The category team's Catalogue Consolidation V1.1: their items (a décor, each brand's side), matched to Nucleus by maker code in the consolidation build",
    use: 'Snowflake quote lines (scripts/use-shades.sql): R2P quotes, each home that reached R2P in the 12 months on its R2P quote; the shade from the line\'s series and "name_maker code"',
    price: 'Nucleus Pricing (the pricing dump): variantprices, the base price of a shade in its series, rupees a sq ft',
    cities: 'Nucleus dump: cityshades (cities the shade is switched on in)',
  };
  const ft = new Map(all('select FTID, Name, DisplayName, IsEnabled from finishtypes').map((r) => [Number(r.FTID), r]));
  const series = new Map(all('select FTSID, Name, FTID, Thickness, Brands, IsEnabled, FinishCategory, DesignType, LeadTime from finishtypeseries').map((r) => [Number(r.FTSID), r]));
  const cityN = new Map(all("select FTSSID, count(*) n from cityshades where IsEnabled in (1, '1') group by FTSSID").map((r) => [Number(r.FTSSID), Number(r.n)]));
  const pg = prices.inputs.find((g) => g.key === 'finishes'), L = prices.latest, vname = prices.versions[L].name;
  const priceOf = new Map(pg.items.map((i) => [i.id, i]));
  const H = { HL: use?.HL, DC: use?.DC };
  const homesAll = { HL: H.HL?.all?.homes ?? null, DC: H.DC?.all?.homes ?? null };
  const u = (b, lvl, k) => { const x = H[b]?.[lvl]?.[k]; return x ? { homes: x.homes, front: x.front, share: x.homes / homesAll[b], h2: x.h2 } : null; };
  const halves = (b) => ({ h2: use?.[b]?.all?.h2 ?? null, h1: (use?.[b]?.all?.homes ?? 0) - (use?.[b]?.all?.h2 ?? 0) });
  const trendOf = (b, x) => { const hv = halves(b); return x && hv.h1 && hv.h2 && x.homes - x.h2 > 0 ? (x.h2 / hv.h2) / ((x.homes - x.h2) / hv.h1) : null; };
  const withTrend = (b, x) => (x ? { ...x, trend: trendOf(b, x) } : null);

  // ---------- every Nucleus shade row
  const rows = all('select * from finishtypeseriesshades order by FTSSID').map((r) => {
    const id = Number(r.FTSSID), s = series.get(Number(r.FTSID)), t = s ? ft.get(Number(s.FTID)) : null;
    const [family, group] = familyOf(t?.Name);
    const tags = tagsOf(s?.Brands), families = familiesOf(tags);
    const live = yes(r.IsEnabled) && !!s && yes(s.IsEnabled) && !!t && yes(t.IsEnabled);
    const why = live ? '' : !yes(r.IsEnabled) ? 'switched off in Nucleus' : !s || !yes(s.IsEnabled) ? 'its series is switched off in Nucleus' : 'its finish type is switched off in Nucleus';
    const name = String(r.Name ?? '').trim(), code = String(r.MfgCode ?? '').trim();
    const key = `${Number(r.FTSID)}|${name}_${code}`;
    const np = priceOf.get(`${Number(r.FTSID)}:${id}`);
    return {
      id, key: `shades:${id}`, name, code, make: String(r.Make ?? '').trim(), family, group, physical: `${family}|${normCode(code) || `NO-CODE-${id}`}`,
      series: { id: Number(r.FTSID), name: String(s?.Name ?? '').trim(), thickness: s?.Thickness ?? null, category: s?.FinishCategory ?? null, design: s?.DesignType ?? null, lead: s?.LeadTime ?? null },
      finishType: { id: t ? Number(t.FTID) : null, name: String(t?.DisplayName || t?.Name || '').trim(), raw: String(t?.Name ?? '').trim() },
      tags, families, live, why, changed: day10(r.ModifiedDate), created: day10(r.CreatedDate), cities: cityN.get(id) ?? 0, grain: yes(r.HasGrain),
      use: Object.fromEntries(['HL', 'DC'].map((b) => [b, withTrend(b, u(b, 'ss', key) ?? (['acr', 'mem', 'pu', 'ftc'].includes(group) ? u(b, 'x', `${String(t?.Name ?? '').trim()}|${String(s?.Name ?? '').trim()}|${code}`) : null))])),
      price: np && np.prices?.[L] != null ? { v: np.prices[L], version: vname, unit: String(np.group ?? '').split('·')[1]?.trim() ?? '' } : null,
    };
  });
  const live = rows.filter((r) => r.live);

  // ---------- physical laminates: one maker code in one family, across every finish type that lists it
  const byPhys = new Map();
  for (const r of live) byPhys.set(r.physical, [...(byPhys.get(r.physical) ?? []), r]);
  // a maker code spelled two ways on quotes ("44753SF", "44753 SF"): the most-used spelling stands for it (a lower bound)
  // the code is whatever follows a shade's name: every ending of "<name>_<code>" after an underscore is a candidate
  // (names can hold underscores themselves: "FGU_377_Butter Cream_FGU_377")
  const cNorm = Object.fromEntries(['HL', 'DC'].map((b) => { const m = new Map(); const put = (k, v) => { const n = normCode(k); if (n && (!m.has(n) || m.get(n).homes < v.homes)) m.set(n, v); };
    for (const [k, v] of Object.entries(H[b]?.c ?? {})) put(k, v);
    for (const [k, v] of Object.entries(H[b]?.n ?? {})) { let i = k.indexOf('_'); while (i >= 0) { put(k.slice(i + 1), v); i = k.indexOf('_', i + 1); } }
    return [b, m]; }));
  const uc = (b, code) => { const x = cNorm[b].get(normCode(code)); return x ? { homes: x.homes, front: x.front, share: x.homes / homesAll[b], h2: x.h2 } : null; };
  const physUse = (b, rs) => { const codes = [...new Set(rs.map((r) => r.code))]; const xs = [...codes.map((c) => uc(b, c)), ...rs.filter((r) => ['acr', 'mem', 'pu', 'ftc'].includes(r.group)).map((r) => u(b, 'xc', `${r.finishType.raw}|${r.code}`))].filter(Boolean); if (!xs.length) return null; const best = xs.sort((a, c) => c.homes - a.homes)[0]; return withTrend(b, best); };
  const phys = new Map([...byPhys.entries()].map(([k, rs]) => {
    const keep = [...rs].sort((a, b) => Number(b.families.includes('HomeLane')) - Number(a.families.includes('HomeLane')) || ((b.use.HL?.homes ?? 0) + (b.use.DC?.homes ?? 0)) - ((a.use.HL?.homes ?? 0) + (a.use.DC?.homes ?? 0)) || a.id - b.id)[0];
    for (const r of rs) r.dupOf = r === keep ? null : keep.key;
    return [k, { key: k, code: rs[0].code, make: [...new Set(rs.map((r) => r.make).filter((x) => x && x !== '-'))].join(', '), family: rs[0].family, group: rs[0].group, name: [...new Set(rs.map((r) => r.name))].slice(0, 3).join(' / '),
      keys: rs.map((r) => r.key), finishTypes: [...new Set(rs.map((r) => r.finishType.name))], families: [...new Set(rs.flatMap((r) => r.families))], created: rs.map((r) => r.created).filter(Boolean).sort()[0] ?? '',
      use: { HL: physUse('HL', rs), DC: physUse('DC', rs) }, price: (() => { const p = rs.map((r) => r.price?.v).filter((x) => x != null && x >= 1); return p.length ? { min: Math.min(...p), max: Math.max(...p) } : null; })() }];
  }));
  const byId = new Map(rows.map((r) => [r.id, r]));

  // ---------- the team's items (décors), each linked to the laminates of its brands' sides
  const teamItems = (decisions?.items ?? []).filter((i) => ['dec', 'car', 'acr', 'mem', 'pu', 'ftc'].includes(i.g));
  const claimed = new Set();
  const items = teamItems.map((ti) => {
    const sides = {};
    for (const [b, s] of Object.entries(ti.sides)) {
      const shade = s.cat?.table === 'shade' ? byId.get(Number(s.cat.id)) : null;
      // the matched shade is live, else the one live laminate in its family whose code is the team's code, or starts with it
      let pk = shade?.live ? shade.physical : null;
      if (!pk && s.code) { const fam = shade?.family ?? familyOf(ti.g === 'acr' ? 'Acrylic' : ti.g === 'mem' ? 'Membrane' : ti.g === 'pu' ? 'PU' : ti.g === 'ftc' ? 'FTC' : 'Laminate')[0], n = normCode(s.code);
        const exact = phys.get(`${fam}|${n}`); const starts = [...phys.keys()].filter((k) => k.startsWith(`${fam}|${n}`));
        pk = exact ? exact.key : starts.length === 1 ? starts[0] : null; }
      if (pk) claimed.add(pk);
      sides[b === 'H' ? 'HL' : 'DC'] = { name: s.name, code: s.code, make: s.make, sub: s.sub, q: s.q, abc: s.abc, jit: s.jit, action: s.dec?.rec?.tests?.[0]?.say?.split(':')[0] ?? null, verdict: s.dec?.rec?.verdict ?? null, physical: pk, linked: !!pk };
    }
    const pks = [...new Set(Object.values(sides).map((s) => s.physical).filter(Boolean))];
    const ph = pks.map((k) => phys.get(k)).filter(Boolean);
    const useB = (b) => { const s = sides[b]; const p = s?.physical ? phys.get(s.physical) : null; return p?.use?.[b] ?? null; };
    return { key: `team:${ti.g}:${ti.id}`, group: ti.g, sub: ti.sub, st: ti.st, name: sides.HL?.name ?? sides.DC?.name ?? '', team: sides, physical: ph.map((p) => p.key), linked: ph.length > 0,
      families: [...new Set(ph.flatMap((p) => p.families))], rows: ph.reduce((n, p) => n + p.keys.length, 0), use: { HL: useB('HL'), DC: useB('DC') }, created: ph.map((p) => p.created).filter(Boolean).sort()[0] ?? '', note: ti.note ?? '' };
  });
  // laminates in Nucleus the team's list does not have, by their group
  for (const p of phys.values()) {
    if (claimed.has(p.key)) continue;
    items.push({ key: `phys:${p.key}`, group: p.group, sub: `Not in the team's list: ${p.family}`, st: null, name: p.name, team: null, physical: [p.key], linked: true, families: p.families, rows: p.keys.length, use: p.use, created: p.created, note: '' });
  }
  for (const it of items) it.ours = oursForShade({ item: it, phys: it.physical.map((k) => phys.get(k)), seed });

  // ---------- pictures, colours and the written descriptions (passes 2 and 3)
  const owner = new Map(); for (const it of items) for (const k of it.physical) if (!owner.has(k) || it.team) owner.set(k, it);
  const rowsOf = new Map(); for (const r of live) rowsOf.set(r.physical, [...(rowsOf.get(r.physical) ?? []), r]);
  for (const p of phys.values()) {
    const bp = pictures?.byPhysical?.[p.key], pic = bp ? pictures.pictures[bp.picture] : null;
    p.picture = pic ? { file: pic.file, hex: bp.hex ?? pic.hex, source: bp.source, closeness: bp.closeness, from: pic.from, archived: !!pic.archived } : null;
    p.colour = !p.picture && pictures?.colours?.[p.key] ? pictures.colours[p.key] : null;
    const rs = rowsOf.get(p.key) ?? [], it = owner.get(p.key);
    p.look = lookOf(rs[0]?.series?.name, p.name, it?.sub);
    p.text = describeLaminate(p, rs, it?.team ? it : null);
    p.imageText = describeImage(p.picture, p.colour, p.look);
  }
  for (const it of items) {
    const ph = it.physical.map((k) => phys.get(k)).filter(Boolean);
    it.picture = ph.find((p) => p.picture)?.picture ?? null; it.colour = it.picture ? null : ph.find((p) => p.colour)?.colour ?? null;
    it.text = describeDecor(it, ph); it.imageText = describeImage(it.picture, it.colour, lookOf(it.sub, it.name, ...ph.map((p) => p.name)));
  }

  // ---------- the groups, with today, the team's path and ours
  const groups = GROUPS.map(([g, label]) => {
    const its = items.filter((i) => i.group === g), rs = live.filter((r) => r.group === g);
    const teamIts = its.filter((i) => i.team), kept = (b) => teamIts.filter((i) => i.team[b] && i.team[b].verdict && !['Discontinue'].includes(i.team[b].verdict)).length;
    const oc = {}; for (const i of its) oc[i.ours.action] = (oc[i.ours.action] ?? 0) + 1;
    return { key: g, label, rows: rs.length, physical: new Set(rs.map((r) => r.physical)).size, items: its.length, teamItems: teamIts.length, notInTeam: its.length - teamIts.length,
      team: { HL: teamIts.filter((i) => i.team.HL).length, DC: teamIts.filter((i) => i.team.DC).length, keptHL: kept('HL'), keptDC: kept('DC') }, ours: oc,
      used: { HL: its.filter((i) => i.use.HL?.homes).length, DC: its.filter((i) => i.use.DC?.homes).length } };
  }).filter((g) => g.rows || g.items);

  // ---------- checks
  const nRows = all('select count(*) n from finishtypeseriesshades')[0].n;
  const noBrand = live.filter((r) => !r.tags.length);
  const usedKeys = { HL: Object.entries(H.HL?.ss ?? {}), DC: Object.entries(H.DC?.ss ?? {}) };
  const rowKeys = new Set(rows.map((r) => `${r.series.id}|${r.name}_${r.code}`));
  const mapped = (b) => { const t = usedKeys[b].reduce((s, [, v]) => s + v.homes, 0), m = usedKeys[b].filter(([k]) => rowKeys.has(k)).reduce((s, [, v]) => s + v.homes, 0); return t ? m / t : 0; };
  const fmt = (n) => Number(n).toLocaleString('en-IN');
  const linkedTeam = items.filter((i) => i.team && i.linked).length, teamN = items.filter((i) => i.team).length;
  const checks = [
    { id: 'count', t: 'Every shade row in the dump is listed', ok: rows.length === nRows, say: `${fmt(live.length)} live shade rows on the page; the other ${fmt(rows.length - live.length)} of the dump's ${fmt(nRows)} are switched off (or their series or finish type is) and sit on the Disabled tab only` },
    { id: 'brand', t: 'Every live shade has a brand tag', ok: noBrand.length === 0, say: noBrand.length ? `${fmt(noBrand.length)} live shades sit in a series with no brand` : 'every live shade carries at least one brand (from its series)', keys: noBrand.map((r) => r.key) },
    { id: 'physical', t: 'The same laminate under many finish types', ok: null, say: `${fmt(live.length)} live rows are ${fmt(byPhys.size)} laminates by maker code: ${fmt(live.filter((r) => r.dupOf).length)} rows repeat a laminate under another finish type (thickness- or brand-specific types such as Laminate 12-DC or Laminate 4-DC)`, keys: live.filter((r) => r.dupOf).map((r) => r.key) },
    { id: 'team', t: "The team's items are linked to Nucleus", ok: null, say: `${fmt(linkedTeam)} of ${fmt(teamN)} of the team's items (décors) link to a live Nucleus laminate; ${fmt(items.length - teamN)} laminates in Nucleus are not in the team's list` },
    { id: 'use', t: 'Utilisation lands on Nucleus shades', ok: mapped('HL') > 0.95 && mapped('DC') > 0.95, say: `${(100 * mapped('HL')).toFixed(1)}% of HomeLane and ${(100 * mapped('DC')).toFixed(1)}% of DesignCafe shade use (home-weighted) maps to a Nucleus shade row` },
    { id: 'fronts', t: 'Acrylic, membrane, PU and floor-to-ceiling fronts', ok: null, say: (() => { const r = ['HL', 'DC'].map((b) => { const xs = Object.entries(H[b]?.x ?? {}); const keys = new Set(live.map((x) => `${x.finishType.raw}|${x.series.name}|${x.code}`)); const t = xs.reduce((n, [, v]) => n + v.homes, 0), m = xs.filter(([k]) => keys.has(k)).reduce((n, [, v]) => n + v.homes, 0); return t ? `${(100 * m / t).toFixed(1)}% of ${b === 'HL' ? 'HomeLane' : 'DesignCafe'}` : null; }).filter(Boolean); return `their quote lines carry the shade code in the panel name; ${r.join(' and ')} front use (home-weighted) maps to a Nucleus shade. The rest is mostly aluminium profiles (they belong with hardware), Puja jaali and DesignCafe premium acrylic codes Nucleus spells differently`; })() },
    { id: 'pictures', t: 'Pictures and colours', ok: null, say: (() => {
      const ph = [...phys.values()], used = ph.filter((p) => (p.use.HL?.homes ?? 0) + (p.use.DC?.homes ?? 0) > 0), hw = (f) => used.filter(f).reduce((n, p) => n + (p.use.HL?.homes ?? 0) + (p.use.DC?.homes ?? 0), 0);
      const src = {}; for (const p of ph) { const k = p.picture ? (p.picture.source.startsWith('HomeLane') ? "HomeLane's own folders" : p.picture.source.split(' (')[0]) : p.colour ? (/RAL/.test(p.colour.source) ? 'the RAL standard colour' : "SKU Creator's digitisation (a colour)") : null; if (k) src[k] = (src[k] ?? 0) + 1; }
      return `${Object.entries(src).map(([k, v]) => `${fmt(v)} from ${k}`).join(', ')}. Of the ${fmt(used.length)} laminates homes chose, ${fmt(used.filter((p) => p.picture || p.colour).length)} have a picture or colour, ${(100 * hw((p) => p.picture || p.colour) / Math.max(hw(() => true), 1)).toFixed(0)}% of home choices weighted by use. Most of the rest carry no maker in Nucleus, so no maker's site or catalogue can be searched for them; the next source is the category team's shade cards`; })() },
    { id: 'text', t: 'A written description on every décor and laminate', ok: items.every((i) => i.text) && [...phys.values()].every((p) => p.text), say: 'built from each item\'s own fields, the same way for every item; each picture or colour also has an image description' },
    { id: 'price', t: 'A Nucleus base price, or marked', ok: true, say: `${fmt(live.filter((r) => r.price).length)} of ${fmt(live.length)} live shade rows have a base price in ${vname}; the rest are marked "not in source" (DesignCafe's finishes are not in the pricing dump)` },
  ];
  return { label: 'Laminates and prelam', unit: 'rupees a sq ft', loop: '1.2', nouns: { item: 'décor', items: 'décors and laminates', phys: 'laminate', physs: 'laminates', listed: 'finish types', group: 'group' }, rows, items, phys: Object.fromEntries(phys), groups, homesTotal: homesAll, useRule: use?.rule ?? null, checks,
    sample: sample(items.filter((i) => i.rows), 10, seed).map((i) => i.key), sources: SRC, version: vname, frame: { ours: { version: SHADE_RULES_VERSION, rules: SHADE_RULES } } };
}
