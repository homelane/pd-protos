// Catalogue Consolidation: loops 1.3 (edge bands) and 1.4 (handles), the same three levels as laminates (PD, 28 Nov 2026:
// "go ahead with edge bands and handles"): a group, an item, and the Nucleus rows merged into it.
//   Edge bands: the team's list has no edge band group, so a group is a thickness and width (0.8 x 22 mm ...); an item is
//     one edge band (make, maker code, thickness, width), with the shades it is matched to (Nucleus shadeedgebandmap)
//   Handles: the team's groups (their makes: Tunes, Hafele, CNR, Ebco, Tyrox ...); an item is the team's handle, linked by
//     its Nucleus handle ID, or a Nucleus handle their list does not have
// Utilisation by the agreed rule (scripts/use.sql): an edge band is 21 + its ID on quote lines, a handle its own ID.
import { tagsOf, familiesOf, sample } from './inputs.mjs';
import { normCode } from './shades.mjs';
import { EDGE_RULES, HANDLE_RULES, RULES_VERSION, oursForEdgeband, oursForHandle } from './recommend.mjs';
import { describeEdgeband, describeHandle, describeImage, lookOf } from './describe.mjs';

const yes = (v) => v === 1 || v === '1' || v === true;
const day10 = (s) => String(s ?? '').slice(0, 10);
const fmt = (n) => Number(n).toLocaleString('en-IN');
const num = (v) => (v == null || v === '' || isNaN(Number(v)) ? null : Number(v));

function useHelpers(use, type) {
  const homes = { HL: use?.HL?.homes ?? null, DC: use?.DC?.homes ?? null };
  const halves = (b) => ({ h2: use?.[b]?.homesH2 ?? null, h1: use?.[b]?.homesH1 ?? null });
  const one = (b, id) => { const x = use?.[b]?.byType?.[type]?.[id]; if (!x || !homes[b]) return null; const hv = halves(b); return { homes: x.homes, share: x.homes / homes[b], h2: x.h2, trend: hv.h1 && hv.h2 && x.h1 ? (x.h2 / hv.h2) / (x.h1 / hv.h1) : null }; };
  // a group of rows per brand: their homes added (rows of one item are each brand's copy, so the sum is close; labelled)
  const sum = (b, ids) => { const xs = ids.map((id) => one(b, id)).filter(Boolean); if (!xs.length) return null; const h = xs.reduce((n, x) => n + x.homes, 0), h2 = xs.reduce((n, x) => n + x.h2, 0), hv = halves(b); return { homes: h, share: h / homes[b], h2, trend: hv.h1 && hv.h2 && h - h2 > 0 ? (h2 / hv.h2) / ((h - h2) / hv.h1) : null }; };
  return { homes, one, sum };
}
function groupsOf(items, live, defs) {
  return defs.map(([g, label]) => {
    const its = items.filter((i) => i.group === g), rs = live.filter((r) => r.group === g), teamIts = its.filter((i) => i.team);
    const kept = (b) => teamIts.filter((i) => i.team[b] && i.team[b].verdict !== 'Discontinue').length;
    const oc = {}; for (const i of its) oc[i.ours.action] = (oc[i.ours.action] ?? 0) + 1;
    return { key: g, label, rows: rs.length, physical: new Set(rs.map((r) => r.physical)).size, items: its.length, teamItems: teamIts.length, notInTeam: its.length - teamIts.length,
      team: { HL: teamIts.filter((i) => i.team.HL).length, DC: teamIts.filter((i) => i.team.DC).length, keptHL: kept('HL'), keptDC: kept('DC') }, ours: oc,
      used: { HL: its.filter((i) => i.use.HL?.homes).length, DC: its.filter((i) => i.use.DC?.homes).length } };
  }).filter((g) => g.items);
}

// ---------- loop 1.3: edge bands
export function buildEdgebands({ all, prices, use, shades, seed }) {
  const SRC = {
    row: 'Nucleus dump: edgebandings (an edge band: name, colour, thickness, width, make, maker code, for carcass or shutter)',
    brand: 'Nucleus dump: edgebandings.Brands, every tag kept',
    shades: 'Nucleus dump: shadeedgebandmap (the shades each edge band is matched to)',
    use: 'Snowflake quote lines (scripts/use.sql): the agreed rule; an edge band is 21 + its Nucleus ID on a quote line',
    price: 'Nucleus Pricing (the pricing dump): edgebandprices, the base price, rupees a running metre',
  };
  const U = useHelpers(use, 'Edgeband');
  const pg = prices.inputs.find((g) => g.key === 'edgeband'), L = prices.latest, vname = prices.versions[L].name;
  const priceOf = new Map(pg.items.map((i) => [Number(i.id), i]));
  const matched = new Map(); for (const r of all('select EBID, FTSSID from shadeedgebandmap')) { const k = Number(r.EBID); matched.set(k, [...(matched.get(k) ?? []), Number(r.FTSSID)]); }
  const shadeRow = new Map(shades.rows.map((r) => [r.id, r]));
  const shadeOwner = new Map(); for (const it of shades.items) for (const k of it.physical) if (!shadeOwner.has(k) || it.team) shadeOwner.set(k, it);
  const rows = all('select * from edgebandings order by EBID').map((r) => {
    const id = Number(r.EBID), tags = tagsOf(r.Brands), t = num(r.Thickness), w = num(r.Width);
    const sh = (matched.get(id) ?? []).map((x) => shadeRow.get(x)).filter(Boolean);
    const np = priceOf.get(id);
    return { id, key: `edgebands:${id}`, name: String(r.EBName ?? '').trim(), colour: String(r.Colour ?? '').trim(), thickness: t, width: w, make: String(r.Make ?? '').trim(), code: String(r.MfgCode ?? '').trim(),
      forCore: yes(r.ForCore), forShutter: yes(r.ForShutter), tags, families: familiesOf(tags), live: yes(r.IsEnabled), why: yes(r.IsEnabled) ? '' : 'switched off in Nucleus', changed: day10(r.ModifiedDate), created: day10(r.CreatedDate),
      group: `t${t ?? 'x'}w${w ?? 'x'}`, physical: `${normCode(r.Make)}|${normCode(r.MfgCode) || `NO-CODE-${id}`}|${t}|${w}`,
      shades: [...new Set(sh.map((s) => s.physical))], use: { HL: U.one('HL', `21${id}`), DC: U.one('DC', `21${id}`) },
      price: np && np.prices?.[L] != null ? { v: np.prices[L], version: vname, unit: String(np.group ?? '') } : null };
  });
  const live = rows.filter((r) => r.live);
  const byPhys = new Map(); for (const r of live) byPhys.set(r.physical, [...(byPhys.get(r.physical) ?? []), r]);
  const phys = {}, items = [];
  for (const [k, rs] of byPhys) {
    const keep = [...rs].sort((a, b) => Number(b.families.includes('HomeLane')) - Number(a.families.includes('HomeLane')) || a.id - b.id)[0];
    for (const r of rs) r.dupOf = r === keep ? null : keep.key;
    const shadeKeys = [...new Set(rs.flatMap((r) => r.shades))];
    const decors = [...new Set(shadeKeys.map((s) => shadeOwner.get(s)).filter(Boolean))];
    const sp = shadeKeys.map((s) => shades.phys[s]).filter(Boolean).sort((a, b) => ((b.use.HL?.homes ?? 0) + (b.use.DC?.homes ?? 0)) - ((a.use.HL?.homes ?? 0) + (a.use.DC?.homes ?? 0)));
    const withPic = sp.find((p) => p.picture), withCol = sp.find((p) => p.colour);
    const p = { key: k, code: rs[0].code, make: rs[0].make, name: rs[0].colour || rs[0].name, family: 'Edge band', thickness: rs[0].thickness, width: rs[0].width, keys: rs.map((r) => r.key), listed: rs.map((r) => r.name),
      families: [...new Set(rs.flatMap((r) => r.families))], created: rs.map((r) => r.created).filter(Boolean).sort()[0] ?? '', forCore: rs.some((r) => r.forCore), forShutter: rs.some((r) => r.forShutter),
      use: { HL: U.sum('HL', rs.map((r) => `21${r.id}`)), DC: U.sum('DC', rs.map((r) => `21${r.id}`)) },
      price: (() => { const v = rs.map((r) => r.price?.v).filter((x) => x != null && x > 0); return v.length ? { min: Math.min(...v), max: Math.max(...v) } : null; })(),
      decors: decors.map((d) => d.key), decorNames: decors.slice(0, 6).map((d) => d.name),
      picture: withPic ? { ...withPic.picture, closeness: `the colour of the shade it is matched to, ${withPic.name} (${withPic.code})` } : null,
      colour: !withPic && withCol ? { ...withCol.colour, source: `${withCol.colour.source}, by the shade it is matched to (${withCol.name})` } : null };
    p.text = describeEdgeband(p); p.imageText = describeImage(p.picture, p.colour, { pattern: null, surface: null });
    phys[k] = p;
    const item = { key: `phys:${k}`, group: rs[0].group, sub: `${rs[0].thickness} x ${rs[0].width} mm${p.forShutter && !p.forCore ? ', shutters' : p.forCore && !p.forShutter ? ', carcass' : ''}`, st: null, name: `${p.name} (${p.code || 'no code'})`, team: null, physical: [k], linked: true, families: p.families, rows: rs.length, use: p.use, created: p.created, picture: p.picture, colour: p.colour, text: p.text, imageText: p.imageText,
      shadeOurs: decors.map((d) => d.ours?.action) };
    item.ours = oursForEdgeband({ item });
    items.push(item);
  }
  const defs = [...new Set(live.map((r) => r.group))].map((g) => { const r = live.find((x) => x.group === g); return [g, `${r.thickness ?? '?'} x ${r.width ?? '?'} mm`, live.filter((x) => x.group === g).length]; })
    .sort((a, b) => b[2] - a[2]).map(([g, l]) => [g, l]);
  const groups = groupsOf(items, live, defs);
  const nRows = all('select count(*) n from edgebandings')[0].n, noBrand = live.filter((r) => !r.tags.length);
  const checks = [
    { id: 'count', t: 'Every edge band in the dump is listed', ok: rows.length === nRows, say: `${fmt(live.length)} live edge bands on the page; the other ${fmt(rows.length - live.length)} are switched off and sit on the Disabled tab only` },
    { id: 'brand', t: 'Every live edge band has a brand tag', ok: noBrand.length === 0, say: noBrand.length ? `${fmt(noBrand.length)} live edge bands carry no brand` : 'every live edge band carries at least one brand', keys: noBrand.map((r) => r.key) },
    { id: 'physical', t: 'The same edge band listed more than once', ok: null, say: `${fmt(live.length)} live rows are ${fmt(byPhys.size)} edge bands (make, maker code, thickness, width): ${fmt(live.filter((r) => r.dupOf).length)} rows repeat another`, keys: live.filter((r) => r.dupOf).map((r) => r.key) },
    { id: 'shades', t: 'Edge bands matched to shades', ok: null, say: `${fmt(items.filter((i) => phys[i.physical[0]].decors.length).length)} of ${fmt(items.length)} edge bands are matched to at least one shade in Nucleus; each takes its picture from the shade it matches` },
    { id: 'use', t: 'Utilisation', ok: null, say: `${fmt(items.filter((i) => i.use.HL?.homes || i.use.DC?.homes).length)} of ${fmt(items.length)} edge bands were on a quote of a home in the 12 months (HomeLane ${fmt(U.homes.HL)}, DesignCafe ${fmt(U.homes.DC)} homes)` },
    { id: 'price', t: 'A Nucleus base price, or marked', ok: true, say: `${fmt(live.filter((r) => r.price).length)} of ${fmt(live.length)} live edge bands have a base price in ${vname}` },
  ];
  return { label: 'Edge bands', loop: '1.3', nouns: { item: 'edge band', items: 'edge bands', phys: 'edge band', physs: 'edge bands', listed: 'Nucleus rows', group: 'thickness and width' },
    rows, items, phys, groups, homesTotal: U.homes, useRule: use?.rule ?? null, checks, sample: sample(items, 10, seed).map((i) => i.key), sources: SRC, version: vname, frame: { ours: { version: RULES_VERSION, rules: EDGE_RULES } } };
}

// ---------- loop 1.4: handles
export function buildHandles({ all, prices, use, artifact, seed, pictures }) {
  const SRC = {
    row: 'Nucleus dump: handles (a handle: make, maker code, size, finish, type, budget), handlecategoryhandles (its categories)',
    brand: 'Nucleus dump: handles.Brands, every tag kept',
    team: "The category team's Catalogue Consolidation V1.1: their handles, each linked to Nucleus by its handle ID",
    use: 'Snowflake quote lines (scripts/use.sql): the agreed rule; a handle by its Nucleus ID (HANDLE_ID)',
    price: 'Nucleus Pricing (the pricing dump): handleprices, the base price, rupees each',
  };
  const U = useHelpers(use, 'Handle');
  const pg = prices.inputs.find((g) => g.key === 'handles'), L = prices.latest, vname = prices.versions[L].name;
  const priceOf = new Map(pg.items.map((i) => [Number(i.id), i]));
  const catName = new Map(all('select HCID, HCName from handlecategories').map((r) => [Number(r.HCID), String(r.HCName ?? '').trim()]));
  const cats = new Map(); for (const r of all('select * from handlecategoryhandles')) { const h = Number(r.HandleID ?? r.HID), c = catName.get(Number(r.HCID)); if (h && c) cats.set(h, [...new Set([...(cats.get(h) ?? []), c])]); }
  const team = (artifact?.items ?? []).filter((i) => i.g === 'han');
  const teamById = new Map(); for (const t of team) if (/^\d+$/.test(String(t.dc))) teamById.set(Number(t.dc), t);
  const makeGroup = (m) => { const u = String(m ?? '').toUpperCase(); return /TUNES/.test(u) ? 'Tunes' : /HAFELE|HÄFELE/.test(u) ? 'Hafele' : /\bCNR\b/.test(u) ? 'CNR' : /EBCO/.test(u) ? 'Ebco' : /TYROX/.test(u) ? 'Tyrox' : /HETTICH/.test(u) ? 'Hettich' : u ? (u.length <= 4 ? u : u.charAt(0) + u.slice(1).toLowerCase()) : 'No make'; };
  const rows = all('select * from handles order by HandleID').map((r) => {
    const id = Number(r.HandleID), tags = tagsOf(r.Brands), t = teamById.get(id), np = priceOf.get(id);
    const live = !yes(r.IsDiscontinued);
    return { id, key: `handles:${id}`, name: String(r.Name ?? '').trim(), make: String(r.Make ?? '').trim(), code: String(r.MfgCode ?? '').trim(), pitch: num(r.Pitch), height: num(r.Height), finish: String(r.Finish ?? '').trim(),
      type: String(r.HandleType ?? '').trim(), profile: yes(r.IsProfile), internal: yes(r.IsInternal), budget: String(r.BudgetType ?? '').trim(), categories: cats.get(id) ?? [],
      tags, families: familiesOf(tags), live, why: live ? '' : 'marked discontinued in Nucleus', changed: day10(r.ModifiedDate), created: day10(r.CreatedDate),
      group: t ? (t.sub || makeGroup(r.Make)) : makeGroup(r.Make), physical: `${normCode(r.Make)}|${normCode(r.MfgCode) || `NO-CODE-${id}`}|${num(r.Pitch) ?? ''}|${normCode(r.Finish)}`,
      use: { HL: U.one('HL', String(id)), DC: U.one('DC', String(id)) }, price: np && np.prices?.[L] != null ? { v: np.prices[L], version: vname } : null, team: t ?? null };
  });
  const live = rows.filter((r) => r.live);
  const byPhys = new Map(); for (const r of live) byPhys.set(r.physical, [...(byPhys.get(r.physical) ?? []), r]);
  const phys = {}, items = [];
  for (const [k, rs] of byPhys) {
    const keep = [...rs].sort((a, b) => Number(!!b.team) - Number(!!a.team) || a.id - b.id)[0];
    for (const r of rs) r.dupOf = r === keep ? null : keep.key;
    const p = { key: k, code: rs[0].code, make: rs[0].make, name: rs[0].name, family: 'Handle', pitch: rs[0].pitch, finish: rs[0].finish, budget: rs[0].budget, categories: [...new Set(rs.flatMap((r) => r.categories))], profile: rs.some((r) => r.profile),
      keys: rs.map((r) => r.key), listed: rs.map((r) => `ID ${r.id}`), families: [...new Set(rs.flatMap((r) => r.families))], created: rs.map((r) => r.created).filter(Boolean).sort()[0] ?? '',
      use: { HL: U.sum('HL', rs.map((r) => String(r.id))), DC: U.sum('DC', rs.map((r) => String(r.id))) },
      price: (() => { const v = rs.map((r) => r.price?.v).filter((x) => x != null && x > 0); return v.length ? { min: Math.min(...v), max: Math.max(...v) } : null; })(), picture: null, colour: null };
    const bp = pictures?.byPhysical?.[k], pic = bp ? pictures.pictures[bp.picture] : null;
    p.picture = pic ? { file: pic.file, hex: bp.hex ?? pic.hex, source: bp.source, closeness: bp.closeness, from: pic.from } : null;
    p.text = describeHandle(p); p.imageText = describeImage(p.picture, null, { pattern: null, surface: p.finish ? `${p.finish.toLowerCase()} finish` : null });
    phys[k] = p;
    const t = rs.find((r) => r.team)?.team ?? null;
    const sides = t ? Object.fromEntries([['HL', t.hn || t.hc ? { name: t.hn, code: t.hc, make: t.hm, abc: t.ha, q: t.hq, jit: t.hj, verdict: t.act?.rec?.H?.[0] === 'Discontinue' ? 'Discontinue' : t.act?.rec?.H ? 'Keep' : null, physical: k } : null], ['DC', t.dn || t.dc ? { name: t.dn, code: t.dc, make: t.dm, abc: t.da, q: t.dq, verdict: t.act?.rec?.C?.[0] === 'Discontinue' ? 'Discontinue' : t.act?.rec?.C ? 'Keep' : null, physical: k } : null]].filter(([, v]) => v)) : null;
    const item = { key: t ? `team:han:${t.id}` : `phys:${k}`, group: rs[0].group, sub: t ? `${t.sub}${t.design ? `: ${t.design}` : ''}` : `Not in the team's list: ${p.categories[0] ?? makeGroup(p.make)}`, st: t?.st ?? null, design: t?.design ?? null,
      name: t ? (t.hn || t.dn) : p.name, team: sides, physical: [k], linked: true, families: p.families, rows: rs.length, use: p.use, created: p.created, picture: p.picture, colour: null, text: p.text, imageText: p.imageText, note: t?.note ?? '' };
    item.ours = oursForHandle({ item });
    items.push(item);
  }
  // the team's handles with no live Nucleus handle
  const liveIds = new Set(live.map((r) => r.id));
  for (const it of items) if (it.team) { const rs = byPhys.get(it.physical[0]) ?? []; it.teamAlso = rs.filter((r) => r.team && `team:han:${r.team.id}` !== it.key).map((r) => r.team.hn || r.team.dn); }
  for (const t of team) if (!liveIds.has(Number(t.dc))) {
    items.push({ key: `team:han:${t.id}`, group: t.sub || 'Other', sub: `${t.sub}${t.design ? `: ${t.design}` : ''}`, st: t.st, design: t.design, name: t.hn || t.dn, team: { DC: { name: t.dn, code: t.dc, verdict: null } }, physical: [], linked: false, families: [], rows: 0, use: {}, created: '', picture: null, colour: null,
      text: `${t.hn || t.dn}: in the category team's list (${t.sub}), Nucleus handle ID ${t.dc}, which is not live in Nucleus.`, imageText: 'No picture yet.', ours: { action: 'Not in Nucleus', rule: '', why: 'the team lists it, but its Nucleus handle is not live' } });
  }
  const order = ['Tunes', 'Hafele', 'CNR', 'Ebco', 'Tyrox'];
  const defs = [...new Set(items.map((i) => i.group))].sort((a, b) => (order.indexOf(a) < 0 ? 99 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 99 : order.indexOf(b)) || a.localeCompare(b)).map((g) => [g, g]);
  const groups = groupsOf(items, live, defs);
  const nRows = all('select count(*) n from handles')[0].n, noBrand = live.filter((r) => !r.tags.length);
  const teamLinked = team.filter((t) => liveIds.has(Number(t.dc))).length;
  const checks = [
    { id: 'count', t: 'Every handle in the dump is listed', ok: rows.length === nRows, say: `${fmt(live.length)} live handles on the page; the other ${fmt(rows.length - live.length)} are marked discontinued in Nucleus and sit on the Disabled tab only` },
    { id: 'brand', t: 'Every live handle has a brand tag', ok: noBrand.length === 0, say: noBrand.length ? `${fmt(noBrand.length)} live handles carry no brand` : 'every live handle carries at least one brand', keys: noBrand.map((r) => r.key) },
    { id: 'team', t: "The team's handles are linked to Nucleus", ok: null, say: `${fmt(teamLinked)} of ${fmt(team.length)} of the team's handles link to a live Nucleus handle by its ID; ${fmt(items.filter((i) => !i.team).length)} live Nucleus handles are not in the team's list` },
    { id: 'physical', t: 'The same handle listed more than once', ok: null, say: `${fmt(live.length)} live handles are ${fmt(byPhys.size)} by make, maker code, size and finish: ${fmt(live.filter((r) => r.dupOf).length)} repeat another`, keys: live.filter((r) => r.dupOf).map((r) => r.key) },
    { id: 'use', t: 'Utilisation', ok: null, say: `${fmt(items.filter((i) => i.use.HL?.homes || i.use.DC?.homes).length)} of ${fmt(items.length)} handles were on a quote of a home in the 12 months (HomeLane ${fmt(U.homes.HL)}, DesignCafe ${fmt(U.homes.DC)} homes)` },
    (() => {
      const w = (i) => (i.use.HL?.homes ?? 0) + (i.use.DC?.homes ?? 0), used = items.filter((i) => w(i)), pic = used.filter((i) => i.picture);
      const tot = used.reduce((a, i) => a + w(i), 0), share = tot ? Math.round((pic.reduce((a, i) => a + w(i), 0) / tot) * 100) : 0;
      const by = {}; for (const i of items.filter((x) => x.picture)) by[i.picture.source] = (by[i.picture.source] ?? 0) + 1;
      return { id: 'picture', t: 'Pictures from the makers\' websites', ok: null, say: `${fmt(items.filter((i) => i.picture).length)} handles have a picture (${Object.entries(by).map(([k, v]) => `${fmt(v)} from ${k}`).join(', ') || 'none yet'}); ${fmt(pic.length)} of the ${fmt(used.length)} handles homes chose, ${share}% of home choices. Tunes's site carries few of our codes; CNR's and Nimmi's none; Hafele's site does not allow automated access; Tyrox's (HomeLane's own brand) shows no handles; Spitze's codes are not on its site` };
    })(),
    { id: 'pictures', t: 'Pictures', ok: null, say: (() => { const ph = Object.values(phys), used = ph.filter((p) => (p.use.HL?.homes ?? 0) + (p.use.DC?.homes ?? 0) > 0), src = {}; for (const p of ph) if (p.picture) { const k = p.picture.source.split(' (')[0]; src[k] = (src[k] ?? 0) + 1; } return Object.keys(src).length ? `${Object.entries(src).map(([k, v]) => `${fmt(v)} from ${k}`).join(', ')}; of the ${fmt(used.length)} handles homes chose, ${fmt(used.filter((p) => p.picture).length)} have one` : "none yet: the handle makers' websites are being looked up"; })() },
    { id: 'price', t: 'A Nucleus base price, or marked', ok: true, say: `${fmt(live.filter((r) => r.price).length)} of ${fmt(live.length)} live handles have a base price in ${vname}` },
  ];
  return { label: 'Handles', loop: '1.4', nouns: { item: 'handle', items: 'handles', phys: 'handle', physs: 'handles', listed: 'Nucleus IDs', group: 'make' },
    rows, items, phys, groups, homesTotal: U.homes, useRule: use?.rule ?? null, checks, sample: sample(items.filter((i) => i.rows), 10, seed).map((i) => i.key), sources: SRC, version: vname, frame: { ours: { version: RULES_VERSION, rules: HANDLE_RULES } } };
}
