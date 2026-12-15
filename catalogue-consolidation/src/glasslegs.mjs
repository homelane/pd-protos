// Catalogue Consolidation: loop 1.7, glass and legs (PD, 28 Nov 2026: "go ahead with glass and legs"). One page, the same
// three levels: a group (a kind of glass: lacquered, mirror, fluted, clear and tinted, fabric; and legs), an item (one
// physical glass: its kind, colour and thickness, whichever wardrobe system lists it; or one leg: its height and make),
// and the Nucleus rows merged into it. The team's list has no glass or leg group. Utilisation by the agreed rule: a glass
// is 28 + its ID on a quote line, a leg 27 + its ID. Glass pictures come from HomeLane's own folders, matched by colour.
import { tagsOf, familiesOf, sample } from './inputs.mjs';
import { normCode } from './shades.mjs';
import { GLASS_RULES, RULES_VERSION, oursForGlassLeg } from './recommend.mjs';
import { describeGlass, describeLeg, describeImage } from './describe.mjs';

const yes = (v) => v === 1 || v === '1' || v === true;
const day10 = (s) => String(s ?? '').slice(0, 10);
const fmt = (n) => Number(n).toLocaleString('en-IN');
const num = (v) => (v == null || v === '' || isNaN(Number(v)) ? null : Number(v));
const nn = (s) => String(s ?? '').toLowerCase().replace(/^(pr|sfo|lac glass-?|lac|sg)\s+/i, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** a glass's kind, from its type */
export function glassKind(type, name) {
  const t = `${type ?? ''} ${name ?? ''}`.toLowerCase();
  return /mirror/.test(t) ? 'Mirror' : /fluted/.test(t) ? 'Fluted glass' : /fabric/.test(t) ? 'Fabric glass' : /lacquer/.test(t) ? 'Lacquered glass' : /tint/.test(t) ? 'Clear and tinted glass' : 'Clear and tinted glass';
}
export const GROUPS = ['Lacquered glass', 'Mirror', 'Fluted glass', 'Clear and tinted glass', 'Fabric glass', 'Legs'];

export function buildGlassLegs({ all, prices, use, pictures, seed }) {
  const SRC = {
    row: 'Nucleus dump: glasses (a glass: name, type, colour, thickness, for shutter, shelf or mirror) and legs (a leg: height, make, maker code)',
    brand: 'Nucleus dump: glasses.Brands and legs.Brands, every tag kept',
    use: 'Snowflake quote lines (scripts/use.sql): the agreed rule; a glass is 28 + its ID on a quote line, a leg 27 + its ID',
    price: 'Nucleus Pricing (the pricing dump): glassprices and legprices, the base price',
    picture: "HomeLane's own catalogue folders (Saint Gobain lacquered glass, Armadio glass and mirror), matched by colour",
  };
  const homes = { HL: use?.HL?.homes ?? null, DC: use?.DC?.homes ?? null };
  const halves = (b) => ({ h2: use?.[b]?.homesH2 ?? null, h1: use?.[b]?.homesH1 ?? null });
  const one = (b, id) => { const x = use?.[b]?.byType?.Hardware?.[id]; if (!x || !homes[b]) return null; const hv = halves(b); return { homes: x.homes, share: x.homes / homes[b], h2: x.h2, trend: hv.h1 && hv.h2 && x.h1 ? (x.h2 / hv.h2) / (x.h1 / hv.h1) : null }; };
  const sum = (b, ids) => { const xs = ids.map((id) => one(b, id)).filter(Boolean); if (!xs.length) return null; const h = xs.reduce((n, x) => n + x.homes, 0), h2 = xs.reduce((n, x) => n + x.h2, 0), hv = halves(b); return { homes: h, share: h / homes[b], h2, trend: hv.h1 && hv.h2 && h - h2 > 0 ? (h2 / hv.h2) / ((h - h2) / hv.h1) : null }; };
  const L = prices.latest, vname = prices.versions[L].name;
  const pmap = (key) => new Map((prices.inputs.find((g) => g.key === key)?.items ?? []).map((i) => [Number(i.id), i]));
  const gPrice = pmap('glass'), lPrice = pmap('legs');
  const picByName = new Map(); for (const [id, p] of Object.entries(pictures?.pictures ?? {})) if (/glass|mirror|saint gobain|armadio/i.test(p.from ?? '') && p.name) { const k = nn(p.name); if (k && !picByName.has(k)) picByName.set(k, { id, ...p }); }

  const glass = all('select * from glasses order by GId').map((r) => {
    const id = Number(r.GId), tags = tagsOf(r.Brands), kind = glassKind(r.Type, r.Name), colour = String(r.Color ?? r.Name ?? '').trim(), t = num(r.Thickness), np = gPrice.get(id);
    return { id, key: `glass:${id}`, name: String(r.Name ?? '').trim(), type: String(r.Type ?? '').trim(), colour, thickness: t, make: String(r.Make ?? '').trim(), code: String(r.RefCode ?? '').trim(), group: kind,
      forShutter: yes(r.IsShutter), forShelf: yes(r.IsShelf), mirror: yes(r.IsMirror), tags, families: familiesOf(tags), live: yes(r.IsEnabled), why: yes(r.IsEnabled) ? '' : 'switched off in Nucleus', changed: day10(r.ModifiedDate), created: day10(r.CreatedDate),
      physical: `G|${kind}|${nn(colour)}|${t ?? ''}`, use: { HL: one('HL', `28${id}`), DC: one('DC', `28${id}`) }, price: np && np.prices?.[L] != null ? { v: np.prices[L], version: vname } : null, idOnQuote: `28${id}` };
  });
  const legs = all('select * from legs order by LegID').map((r) => {
    const id = Number(r.LegID), tags = tagsOf(r.Brands), h = num(r.Height), np = lPrice.get(id);
    return { id, key: `legs:${id}`, name: String(r.Name ?? '').trim(), height: h, skirting: yes(r.HasSkirting), make: String(r.Make ?? '').trim(), code: String(r.MfgCode ?? '').trim(), group: 'Legs',
      tags, families: familiesOf(tags), live: yes(r.IsEnabled), why: yes(r.IsEnabled) ? '' : 'switched off in Nucleus', changed: day10(r.ModifiedDate), created: day10(r.CreatedDate),
      physical: `L|${normCode(r.Make) || 'NOMAKE'}|${normCode(r.MfgCode).length >= 3 ? normCode(r.MfgCode) : normCode(r.Name)}`, use: { HL: one('HL', `27${id}`), DC: one('DC', `27${id}`) }, price: np && np.prices?.[L] != null ? { v: np.prices[L], version: vname } : null, idOnQuote: `27${id}` };
  });
  const rows = [...glass, ...legs], live = rows.filter((r) => r.live);
  const byPhys = new Map(); for (const r of live) byPhys.set(r.physical, [...(byPhys.get(r.physical) ?? []), r]);
  const phys = {}, items = [];
  for (const [k, rs] of byPhys) {
    const keep = [...rs].sort((a, b) => Number(b.families.includes('HomeLane')) - Number(a.families.includes('HomeLane')) || a.id - b.id)[0];
    for (const r of rs) r.dupOf = r === keep ? null : keep.key;
    const isLeg = rs[0].group === 'Legs';
    const pic = !isLeg ? picByName.get(nn(rs[0].colour)) ?? picByName.get(nn(rs[0].name)) : null;
    const p = { key: k, code: rs[0].code, make: rs[0].make, name: isLeg ? rs[0].name : `${rs[0].colour}${rs[0].thickness ? `, ${rs[0].thickness} mm` : ''}`, family: rs[0].group, group: rs[0].group, keys: rs.map((r) => r.key),
      listed: rs.map((r) => (isLeg ? `ID ${r.id}` : r.type)), families: [...new Set(rs.flatMap((r) => r.families))], created: rs.map((r) => r.created).filter(Boolean).sort()[0] ?? '',
      height: rs[0].height ?? null, thickness: rs[0].thickness ?? null, kind: rs[0].group, uses: !isLeg ? [...new Set(rs.flatMap((r) => [r.forShutter ? 'shutters' : null, r.forShelf ? 'shelves' : null, r.mirror ? 'mirrors' : null]).filter(Boolean))] : [],
      use: { HL: sum('HL', rs.map((r) => r.idOnQuote)), DC: sum('DC', rs.map((r) => r.idOnQuote)) },
      price: (() => { const v = rs.map((r) => r.price?.v).filter((x) => x != null && x > 0.01); return v.length ? { min: Math.min(...v), max: Math.max(...v) } : null; })(),
      picture: pic ? { file: pic.file, hex: pic.hex, source: "HomeLane's own catalogue folder", closeness: 'this glass, by its colour name', from: pic.from } : null, colour: null };
    p.text = isLeg ? describeLeg(p) : describeGlass(p); p.imageText = describeImage(p.picture, null, { pattern: null, surface: !isLeg ? p.kind.toLowerCase() : null });
    phys[k] = p;
    const it = { key: `phys:${k}`, group: p.group, sub: isLeg ? `${p.height ?? '?'} mm` : [...new Set(rs.map((r) => r.type))].join(', '), st: null, name: p.name, team: null, physical: [k], linked: true, families: p.families, rows: rs.length, use: p.use, created: p.created, picture: p.picture, colour: null, text: p.text, imageText: p.imageText, note: '', height: p.height };
    items.push(it);
  }
  // legs: the most-used leg of each height, among those homes chose, stands for the others of that height (rule L1)
  const legItems = items.filter((i) => i.group === 'Legs'), useOf = (i) => (i.use.HL?.homes ?? 0) + (i.use.DC?.homes ?? 0);
  const bestByHeight = new Map(); for (const i of legItems) { const b = bestByHeight.get(i.height); if (!b || useOf(i) > useOf(b)) bestByHeight.set(i.height, i); }
  for (const i of items) i.ours = oursForGlassLeg({ item: i, best: i.group === 'Legs' ? bestByHeight.get(i.height) : null });
  const groups = GROUPS.map((g) => {
    const its = items.filter((i) => i.group === g), rs = live.filter((r) => r.group === g);
    const oc = {}; for (const i of its) oc[i.ours.action] = (oc[i.ours.action] ?? 0) + 1;
    return { key: g, label: g, rows: rs.length, physical: new Set(rs.map((r) => r.physical)).size, items: its.length, teamItems: 0, notInTeam: its.length, team: { HL: 0, DC: 0, keptHL: 0, keptDC: 0 }, ours: oc, used: { HL: its.filter((i) => i.use.HL?.homes).length, DC: its.filter((i) => i.use.DC?.homes).length } };
  }).filter((g) => g.items);
  const nG = all('select count(*) n from glasses')[0].n, nL = all('select count(*) n from legs')[0].n, noBrand = live.filter((r) => !r.tags.length);
  const checks = [
    { id: 'count', t: 'Every glass and leg in the dump is listed', ok: rows.length === nG + nL, say: `${fmt(live.filter((r) => r.group !== 'Legs').length)} live glasses and ${fmt(live.filter((r) => r.group === 'Legs').length)} live legs on the page; the other ${fmt(rows.length - live.length)} are switched off and sit on the Disabled tab only` },
    { id: 'brand', t: 'Every live glass and leg has a brand tag', ok: noBrand.length === 0, say: noBrand.length ? `${fmt(noBrand.length)} carry no brand` : 'every live glass and leg carries at least one brand', keys: noBrand.map((r) => r.key) },
    { id: 'physical', t: 'The same glass under several wardrobe systems', ok: null, say: `${fmt(live.filter((r) => r.group !== 'Legs').length)} live glass rows are ${fmt(items.filter((i) => i.group !== 'Legs').length)} glasses by kind, colour and thickness: ${fmt(live.filter((r) => r.dupOf && r.group !== 'Legs').length)} repeat another under a second wardrobe system (most systems list their own thickness, so they stay apart)`, keys: live.filter((r) => r.dupOf).map((r) => r.key) },
    { id: 'use', t: 'Utilisation', ok: null, say: `${fmt(items.filter((i) => i.use.HL?.homes || i.use.DC?.homes).length)} of ${fmt(items.length)} were on a home's quote in the 12 months` },
    { id: 'pictures', t: 'Pictures', ok: null, say: `${fmt(items.filter((i) => i.picture).length)} glasses have a picture from HomeLane's own folders, matched by colour name` },
    { id: 'team', t: "Not in the team's list", ok: null, say: "the team's list has no glass or leg group; its aluminium profiles group (42 items) carries names only, no Nucleus IDs, and is left for a later pass" },
  ];
  return { label: 'Glass and legs', loop: '1.7', nouns: { item: 'item', items: 'glasses and legs', phys: 'glass or leg', physs: 'glasses and legs', listed: 'types', group: 'kind' },
    rows, items, phys, groups, homesTotal: homes, useRule: use?.rule ?? null, checks, sample: sample(items, 10, seed).map((i) => i.key), sources: SRC, version: vname, frame: { ours: { version: RULES_VERSION, rules: GLASS_RULES } } };
}
