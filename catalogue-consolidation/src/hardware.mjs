// Catalogue Consolidation: loops 1.5 (hardware) and 1.6 (accessories) (PD, 28 Nov 2026: "go ahead with hardware and
// accessories"). The category team's two groups, kept as they are: their hardware sub-groups (channels, hinges, sliding
// systems, skirting, fittings ...) and their accessory sub-groups (baskets, pull-outs, drawer systems, inserts ...). Both
// lists point at Nucleus's hardware table (a part, by its hardware ID), so both loops are built from it:
//   a group: the team's sub-group (a Nucleus part's category, mapped to it where the team does not list the part)
//   an item: the team's row (HomeLane's part and DesignCafe's, reviewed as a pair where both are there), or a live part
//            their list does not have
//   the Nucleus rows merged into it: the same part (make and maker code) listed more than once
// Utilisation by the agreed rule: a part is 25 + its ID on a quote line; an accessory the customer chooses is 24 + the
// accessory's ID, so an accessory part's homes come through the accessories that carry it (Nucleus acchardwares).
// Hardware kits per module (Nucleus's "Hardware SFG") follow the modules (step 2); consumables and services (cleaning,
// adhesives, packaging, transport, conversion) are not catalogue choices. Both are listed, not decided here.
import { tagsOf, familiesOf, sample } from './inputs.mjs';
import { normCode } from './shades.mjs';
import { HW_RULES, ACC_RULES, RULES_VERSION, oursForPart } from './recommend.mjs';
import { describePart, describeImage } from './describe.mjs';

const yes = (v) => v === 1 || v === '1' || v === true;
const day10 = (s) => String(s ?? '').slice(0, 10);
const fmt = (n) => Number(n).toLocaleString('en-IN');

export const HW_SUBS = ['Sliding Systems', 'Channels', 'Hinges', 'Skirting & Clips', 'Fitting: Bracket', 'Fitting: Screw', 'Fitting: Joinery', 'Fitting: Mirror / Glass', 'Fitting: Add-on', 'Fitting: Home Office', 'Fitting: Shelf', 'Fitting: Wardrobe', 'Fitting: Straightener', 'Lock', 'Light', 'Legs & Leg Connectors', 'Cube', 'Brush Strip', 'Handleless systems', 'Adhesive & Sealant', 'Cleaning Material', 'Consumables and services', 'Hardware kits per module', 'Other hardware'];
export const ACC_SUBS = ['Baskets', 'Pull Outs', 'Drawer Systems', 'Insert', 'Midway', 'Corner Units & Accessories', 'Lift Up / Down', 'Rolling Shutter', 'Wall Rack', 'Waste Bin', 'Holder', 'Mat', 'Air Vent', 'Other accessories'];
/** the team's sub-group a Nucleus part falls in, from its category (then its name), and whether it is hardware or an accessory */
export function subOf(category, name) {
  const t = `${category ?? ''} | ${name ?? ''}`.toLowerCase(), c = String(category ?? '').toLowerCase();
  const A = (s) => ['accessories', s], W = (s) => ['hardware', s];
  if (/hardware sfg/.test(c)) return W('Hardware kits per module');
  if (/dummy|packaging|transport|conversion|proccesing|processing/.test(c)) return W('Consumables and services');
  if (/cleaning/.test(c)) return W('Cleaning Material');
  if (/adhesive|sealant/.test(c)) return W('Adhesive & Sealant');
  if (/basket/.test(t)) return A('Baskets');
  if (/pull out|pull-out|\bbpo\b/.test(t)) return A('Pull Outs');
  if (/drawer system|tandem|innotech|avantech|arcitech|antaro|slimbox|atira|hepo/.test(t)) return A('Drawer Systems');
  if (/insert|cutlery|organi[sz]er|\btray\b/.test(t)) return A('Insert');
  if (/midway/.test(t)) return A('Midway');
  if (/corner|magic|carousel|le mans|lemans/.test(t)) return A('Corner Units & Accessories');
  if (/lift/.test(t)) return A('Lift Up / Down');
  if (/rolling shutter|shutter grill/.test(t)) return A('Rolling Shutter');
  if (/wall rack/.test(t)) return A('Wall Rack');
  if (/waste bin|dust ?bin/.test(t)) return A('Waste Bin');
  if (/holder/.test(c)) return A('Holder');
  if (/\bmat\b/.test(c)) return A('Mat');
  if (/air vent/.test(t)) return A('Air Vent');
  if (/channel/.test(c)) return W('Channels');
  if (/hinge/.test(c)) return W('Hinges');
  if (/sliding|slyde|slide ?line|wing ?line|top ?line/.test(t)) return W('Sliding Systems');
  if (/skirting/.test(c)) return W('Skirting & Clips');
  if (/handleless|gola|profile/.test(c)) return W('Handleless systems');
  if (/lock/.test(c)) return W('Lock');
  if (/light|cable/.test(c)) return W('Light');
  if (/leg/.test(c)) return W('Legs & Leg Connectors');
  if (/cube/.test(c)) return W('Cube');
  if (/brush/.test(c)) return W('Brush Strip');
  const f = c.match(/fitting\s*-\s*(.+)/); if (f) { const s = `Fitting: ${f[1].trim().replace(/\b\w/g, (x) => x.toUpperCase()).replace('Add-On', 'Add-on')}`; return W(HW_SUBS.includes(s) ? s : 'Other hardware'); }
  return W('Other hardware');
}
const NON_CHOICE = new Set(['Hardware kits per module', 'Consumables and services', 'Cleaning Material', 'Adhesive & Sealant']);

export function buildHardwareAcc({ all, prices, use, artifact, seed, pictures }) {
  const SRC = {
    row: 'Nucleus dump: hardwares (a part: name, make, maker code, category, motion, unit), acchardwares (the accessories that carry each part)',
    brand: 'Nucleus dump: hardwares.Brands, every tag kept',
    team: "The category team's Catalogue Consolidation V1.1: their hardware and accessory rows, each side linked to Nucleus by its hardware ID",
    use: 'Snowflake quote lines (scripts/use.sql): the agreed rule; a part is 25 + its ID, an accessory 24 + its ID (its parts take the homes of the accessories that carry them)',
    price: 'Nucleus Pricing (the pricing dump): hardwareprices, the base price, rupees a unit',
  };
  const homes = { HL: use?.HL?.homes ?? null, DC: use?.DC?.homes ?? null };
  const halves = (b) => ({ h2: use?.[b]?.homesH2 ?? null, h1: use?.[b]?.homesH1 ?? null });
  const one = (b, id) => use?.[b]?.byType?.Hardware?.[id] ?? null;
  const trend = (b, x) => { const hv = halves(b); return hv.h1 && hv.h2 && x.homes - x.h2 > 0 ? (x.h2 / hv.h2) / ((x.homes - x.h2) / hv.h1) : null; };
  const pg = prices.inputs.find((g) => g.key === 'hardware'), L = prices.latest, vname = prices.versions[L].name;
  const priceOf = new Map(pg.items.map((i) => [Number(i.id), i]));
  const accName = new Map(all('select AID, Name, IsEnabled from accessories').map((r) => [Number(r.AID), { name: String(r.Name ?? '').trim(), live: yes(r.IsEnabled) }]));
  const viaAcc = new Map(); for (const r of all('select AID, HID from acchardwares')) { const h = Number(r.HID); viaAcc.set(h, [...new Set([...(viaAcc.get(h) ?? []), Number(r.AID)])]); }
  // where each part sits inside the modules: construction types, shutter types, wardrobe internal sets, sub-designs
  const refs = new Map(), addRef = (h, k) => { const r = refs.get(h) ?? { constructions: 0, shutters: 0, internals: 0, designs: 0, multi: 0 }; r[k]++; refs.set(h, r); };
  for (const [t, k] of [['cabinetconstructiontypehardwares', 'constructions'], ['cabinetconstructiontypehardwareassemblies', 'constructions'], ['shuttersubtypehardware', 'shutters'], ['wardrobeinternalsethardware', 'internals'], ['wardrobeinternalsethardwareassemblies', 'internals'], ['subdesignhardware', 'designs'], ['wardrobemultihardware', 'multi']])
    for (const r of all(`select HID, count(*) n from ${t} group by HID`)) for (let i = 0; i < Math.min(Number(r.n), 1); i++) addRef(Number(r.HID), k);
  const inModules = (id) => { const r = refs.get(id); return r ? Object.entries(r).filter(([, v]) => v).map(([k]) => k) : []; };
  const team = (artifact?.items ?? []).filter((i) => i.g === 'hw' || i.g === 'acc');
  const teamOf = new Map(); for (const t of team) for (const [b, id] of [['HL', t.hid], ['DC', t.did]]) if (/^\d+$/.test(String(id))) teamOf.set(Number(id), { t, b });
  const useOf = (b, id) => {
    const d = one(b, `25${id}`);
    if (d && homes[b]) return { homes: d.homes, share: d.homes / homes[b], h2: d.h2, trend: trend(b, d), via: null };
    const xs = (viaAcc.get(id) ?? []).map((a) => [a, one(b, `24${a}`) ?? one(b, `28${a}`)]).filter(([, x]) => x).sort((p, q) => q[1].homes - p[1].homes);
    if (!xs.length || !homes[b]) return null;
    const [a, x] = xs[0];
    return { homes: x.homes, share: x.homes / homes[b], h2: x.h2, trend: trend(b, x), via: `${accName.get(a)?.name ?? `accessory ${a}`}${xs.length > 1 ? ` and ${xs.length - 1} more` : ''}`, lower: xs.length > 1 };
  };
  const rows = all('select * from hardwares order by HID').map((r) => {
    const id = Number(r.HID), tags = tagsOf(r.Brands), tm = teamOf.get(id);
    const [kind, sub0] = subOf(r.Category, r.Name), sub = tm?.t?.sub ?? sub0, kindT = tm ? (tm.t.g === 'acc' ? 'accessories' : 'hardware') : kind;
    const code = String(r.MfgCode ?? '').trim(), np = priceOf.get(id);
    return { id, key: `${kindT}:${id}`, name: String(r.Name ?? '').trim(), make: String(r.Make ?? '').trim(), code, category: String(r.Category ?? '').trim(), kind: kindT, group: sub,
      motion: String(r.Motion ?? '').trim(), unit: String(r.UOM ?? '').trim(), hinge: yes(r.IsHinge), channel: yes(r.IsChannel), depth: r.ChannelDepth ?? null, profile: yes(r.IsProfile) || yes(r.IsAluProfile), skirting: yes(r.IsSkirting), htype: String(r.HwType ?? '').trim(),
      tags, families: familiesOf(tags), live: yes(r.IsEnabled), why: yes(r.IsEnabled) ? '' : 'switched off in Nucleus', changed: day10(r.ModifiedDate), created: day10(r.CreatedDate),
      physical: `${normCode(r.Make)}|${normCode(code).length >= 3 ? normCode(code) : `NO-CODE-${id}`}`, accessories: (viaAcc.get(id) ?? []).filter((a) => accName.get(a)?.live).length, inModules: inModules(id),
      use: { HL: useOf('HL', id), DC: useOf('DC', id) }, price: np && np.prices?.[L] != null ? { v: np.prices[L], version: vname } : null, team: tm ?? null };
  });

  function category(kind, subs, label, loop, rules) {
    const mine = rows.filter((r) => r.kind === kind), live = mine.filter((r) => r.live);
    const byPhys = new Map(); for (const r of live) byPhys.set(r.physical, [...(byPhys.get(r.physical) ?? []), r]);
    const phys = {}, items = [], physOfId = new Map();
    for (const [k, rs] of byPhys) {
      const keep = [...rs].sort((a, b) => Number(!!b.team) - Number(!!a.team) || Number(b.families.includes('HomeLane')) - Number(a.families.includes('HomeLane')) || a.id - b.id)[0];
      for (const r of rs) { r.dupOf = r === keep ? null : keep.key; physOfId.set(r.id, k); }
      const sumB = (b) => { const xs = rs.map((r) => r.use[b]).filter(Boolean); if (!xs.length) return null; const h = Math.max(...xs.map((x) => x.homes)); const best = xs.find((x) => x.homes === h); return { ...best }; };
      const bp = pictures?.byPhysical?.[k], pic = bp ? pictures.pictures[bp.picture] : null;
      const p = { key: k, code: rs[0].code, make: rs[0].make, name: rs[0].name, family: rs[0].category, keys: rs.map((r) => r.key), listed: rs.map((r) => `ID ${r.id}`), families: [...new Set(rs.flatMap((r) => r.families))],
        created: rs.map((r) => r.created).filter(Boolean).sort()[0] ?? '', category: rs[0].category, motion: rs[0].motion, unit: rs[0].unit, accessories: Math.max(...rs.map((r) => r.accessories)), group: rs[0].group, inModules: [...new Set(rs.flatMap((r) => r.inModules))],
        use: { HL: sumB('HL'), DC: sumB('DC') }, price: (() => { const v = rs.map((r) => r.price?.v).filter((x) => x != null && x > 0.01); return v.length ? { min: Math.min(...v), max: Math.max(...v) } : null; })(),
        picture: pic ? { file: pic.file, hex: bp.hex ?? pic.hex, source: bp.source, closeness: bp.closeness, from: pic.from } : null, colour: null };
      p.text = describePart(p, kind); p.imageText = describeImage(p.picture, null, {});
      phys[k] = p;
    }
    // the team's rows: one item each, its HomeLane and DesignCafe sides linked by hardware ID
    const claimed = new Set();
    for (const t of team.filter((x) => (x.g === 'acc') === (kind === 'accessories'))) {
      const side = (b, id, name, code, make, abc, q, jit, act) => { if (!name && !id) return null; const pk = /^\d+$/.test(String(id)) ? physOfId.get(Number(id)) ?? null : null; if (pk) claimed.add(pk); return { name, code: id || code, make, abc, q, jit, verdict: act?.[0] === 'Discontinue' ? 'Discontinue' : act?.[0] === 'Consolidate' ? 'Merge' : act ? 'Keep' : null, physical: pk, linked: !!pk }; };
      const sides = Object.fromEntries([['HL', side('HL', t.hid, t.hn, t.hc, t.hm, t.ha, t.hq, t.hj, t.act?.rec?.H)], ['DC', side('DC', t.did, t.dn, t.dc, t.dm, t.da, t.dq, null, t.act?.rec?.C)]].filter(([, v]) => v));
      const pks = [...new Set(Object.values(sides).map((s) => s.physical).filter(Boolean))], ph = pks.map((k) => phys[k]);
      const useB = (b) => (sides[b]?.physical ? phys[sides[b].physical]?.use?.[b] ?? null : null);
      const it = { key: `team:${t.g}:${t.id}`, group: t.sub, sub: `${t.sub}${t.st ? ` (${t.st})` : ''}`, st: t.st, name: t.hn || t.dn, team: sides, physical: pks, linked: pks.length > 0, families: [...new Set(ph.flatMap((p) => p.families))], rows: ph.reduce((n, p) => n + p.keys.length, 0),
        use: { HL: useB('HL'), DC: useB('DC') }, created: ph.map((p) => p.created).filter(Boolean).sort()[0] ?? '', picture: ph.find((p) => p.picture)?.picture ?? null, colour: null, note: t.note ?? '', inModules: [...new Set(ph.flatMap((p) => p.inModules))] };
      it.text = ph.length ? `${it.name}: in the category team's ${t.sub} list (${t.st ?? ''}). ${ph.map((p) => p.text).join(' ')}` : `${it.name}: in the category team's ${t.sub} list, but its Nucleus part is not live.`;
      it.imageText = describeImage(it.picture, null, {});
      it.ours = it.linked ? oursForPart({ item: it, nonChoice: NON_CHOICE.has(t.sub), rules: kind }) : { action: 'Not in Nucleus', rule: '', why: 'the team lists it, but its Nucleus part is not live' };
      items.push(it);
    }
    for (const p of Object.values(phys)) {
      if (claimed.has(p.key)) continue;
      const it = { key: `phys:${p.key}`, group: p.group, sub: `Not in the team's list: ${p.category || 'no category'}`, st: null, name: p.name, team: null, physical: [p.key], linked: true, families: p.families, rows: p.keys.length, use: p.use, created: p.created, picture: p.picture, colour: null, text: p.text, imageText: p.imageText, note: '', inModules: p.inModules };
      it.ours = oursForPart({ item: it, nonChoice: NON_CHOICE.has(p.group), rules: kind });
      items.push(it);
    }
    const order = (g) => { const i = subs.indexOf(g); return i < 0 ? 999 : i; };
    const defs = [...new Set(items.map((i) => i.group))].sort((a, b) => order(a) - order(b) || a.localeCompare(b)).map((g) => [g, g]);
    const groups = defs.map(([g, lab]) => {
      const its = items.filter((i) => i.group === g), rs = live.filter((r) => r.group === g), tI = its.filter((i) => i.team);
      const kept = (b) => tI.filter((i) => i.team[b] && i.team[b].verdict && i.team[b].verdict !== 'Discontinue').length;
      const oc = {}; for (const i of its) oc[i.ours.action] = (oc[i.ours.action] ?? 0) + 1;
      return { key: g, label: lab, rows: rs.length, physical: new Set(rs.map((r) => r.physical)).size, items: its.length, teamItems: tI.length, notInTeam: its.length - tI.length,
        team: { HL: tI.filter((i) => i.team.HL).length, DC: tI.filter((i) => i.team.DC).length, keptHL: kept('HL'), keptDC: kept('DC') }, ours: oc, used: { HL: its.filter((i) => i.use.HL?.homes).length, DC: its.filter((i) => i.use.DC?.homes).length } };
    }).filter((g) => g.items);
    const noBrand = live.filter((r) => !r.tags.length), teamN = items.filter((i) => i.team).length, teamL = items.filter((i) => i.team && i.linked).length;
    const via = items.filter((i) => ['HL', 'DC'].some((b) => i.use[b]?.via)).length;
    const checks = [
      { id: 'count', t: `Every ${kind === 'accessories' ? 'accessory part' : 'hardware part'} in the dump is listed`, ok: true, say: `${fmt(live.length)} live parts on the page; the other ${fmt(mine.length - live.length)} are switched off and sit on the Disabled tab only (the two loops share Nucleus's ${fmt(rows.length)}-row hardware table, split by the team's groups)` },
      { id: 'brand', t: 'Every live part has a brand tag', ok: noBrand.length === 0, say: noBrand.length ? `${fmt(noBrand.length)} live parts carry no brand in Nucleus` : 'every live part carries at least one brand', keys: noBrand.map((r) => r.key) },
      { id: 'team', t: "The team's rows are linked to Nucleus", ok: null, say: `${fmt(teamL)} of ${fmt(teamN)} of the team's rows link to a live Nucleus part by its hardware ID; ${fmt(items.length - teamN)} live parts are not in their list` },
      { id: 'physical', t: 'The same part listed more than once', ok: null, say: `${fmt(live.length)} live rows are ${fmt(byPhys.size)} parts by make and maker code: ${fmt(live.filter((r) => r.dupOf).length)} repeat another`, keys: live.filter((r) => r.dupOf).map((r) => r.key) },
      { id: 'use', t: 'Utilisation', ok: null, say: `${fmt(items.filter((i) => i.use.HL?.homes || i.use.DC?.homes).length)} of ${fmt(items.length)} were on a home's quote in the 12 months; ${fmt(via)} through the accessories that carry them (at least that many homes)` },
      { id: 'modules', t: 'Parts that reach homes inside the modules', ok: null, say: `${fmt(items.filter((i) => !(i.use.HL?.homes || i.use.DC?.homes) && i.inModules?.length).length)} items are on no quote line of their own but sit in a module's construction, shutter type, wardrobe internal set or design: they reach homes through the modules, so they are kept until step 2 counts those homes` },
      { id: 'nonchoice', t: 'Not catalogue choices', ok: null, say: `${fmt(items.filter((i) => i.ours.action === 'Not decided here').length)} items are hardware kits per module (they follow the modules, step 2) or consumables and services: listed, not decided here` },
      { id: 'price', t: 'A Nucleus base price, or marked', ok: true, say: `${fmt(live.filter((r) => r.price && r.price.v > 0.01).length)} of ${fmt(live.length)} live parts have a base price in ${vname} (0.01 placeholders not counted)` },
      { id: 'pictures', t: 'Pictures', ok: null, say: (() => { const ph = Object.values(phys), used = ph.filter((p) => (p.use?.HL?.homes ?? 0) + (p.use?.DC?.homes ?? 0) > 0), src = {}; for (const p of ph) if (p.picture) { const k = p.picture.source.split(' (')[0]; src[k] = (src[k] ?? 0) + 1; } return Object.keys(src).length ? `${Object.entries(src).map(([k, v]) => `${fmt(v)} from ${k}`).join(', ')}; of the ${fmt(used.length)} parts homes chose, ${fmt(used.filter((p) => p.picture).length)} have one` : 'none yet'; })() },
    ];
    return { label, loop, nouns: { item: kind === 'accessories' ? 'accessory' : 'part', items: kind === 'accessories' ? 'accessories' : 'parts', phys: 'part', physs: 'parts', listed: 'Nucleus IDs', group: 'sub-group' },
      rows: mine, items, phys, groups, homesTotal: homes, useRule: use?.rule ?? null, checks, sample: sample(items.filter((i) => i.rows), 10, seed).map((i) => i.key), sources: SRC, version: vname, frame: { ours: { version: RULES_VERSION, rules } } };
  }
  return { hardware: category('hardware', HW_SUBS, 'Hardware', '1.5', HW_RULES), accessories: category('accessories', ACC_SUBS, 'Accessories', '1.6', ACC_RULES) };
}
