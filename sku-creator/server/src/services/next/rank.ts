// The Next page's suggestions: what the catalogue should make, fix or look at next, each with the evidence for it,
// how far that evidence can be trusted, the ₹ it puts on it where it puts any, the Townhall themes it serves, and the
// next step. Worked out afresh from the sources (sources.ts) on every request; nothing is stored but the calls people
// make on them (catalogue_call) and the theme weights PD sets (catalogue_theme_weight).
//
// Ranking, in plain terms: a suggestion backed by real HomeLane data with at least ₹2L on it, or by a theme PD weighted
// up, is Now; one with less, or backed by our own estimates, or by direction alone, is Next; one backed only by test
// journeys or a few collected asks is Watch, until real data agrees. Within a tier the ₹ at stake decides, counted
// 1.5x (times the theme's weight) when the suggestion serves a Townhall theme.
import { rows } from '../../db.js';
import {
  asks, defects, direction, homes, libraryModules, liveSkus, priceChecks, quoteItems, quoteLines, shades,
  type Basis, type LibraryModule, type SourceNote, type Theme,
} from './sources.js';

export interface Evidence { text: string; source: string; basis: Basis }
export interface Item { label: string; detail?: string; value?: number; module_id?: number; sku_id?: string; shade?: string }
export interface Opportunity {
  id: string;
  kind: 'build' | 'carpentry' | 'price' | 'direction' | 'finish' | 'demand' | 'quality';
  title: string; summary: string; area: string;
  stake_inr: number | null; rank_value: number;
  tier: 'now' | 'next' | 'watch'; basis: Basis;
  themes: { id: string; title: string; weight: number }[];
  evidence: Evidence[]; items: Item[];
  actions: { label: string; href: string }[];
  call: { call: string; note: string | null; by_name: string; at: string } | null;
}

const L = (inr: number) => (inr >= 1e5 ? `₹${(inr / 1e5).toFixed(inr >= 1e6 ? 1 : 2).replace(/\.?0+$/, '')}L` : `₹${Math.round(inr).toLocaleString('en-IN')}`);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'x';
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const wordRe = (w: string) => new RegExp(`(^|[^a-z])${w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z])`, 'i');

function areaOf(cls: string): string {
  const c = cls.toLowerCase();
  if (/vanity/.test(c)) return 'Bathroom';
  if (/loft/.test(c)) return 'Lofts';
  if (/wardrobe|armadio|storio|floor to ceiling|ftc|sliding/.test(c)) return 'Wardrobes';
  if (/bed/.test(c)) return 'Bedroom';
  if (/kitchen|gola|gprofile/.test(c)) return 'Kitchen';
  if (/skirting/.test(c)) return 'Finishing';
  return 'Storage and living';
}

/** the themes a piece of text serves: any of its words, or its finishes */
function themesOf(themes: Theme[], text: string, finishes: string[] = []): Theme[] {
  return themes.filter((t) => (t.words ?? []).some((w) => wordRe(w).test(text)) || (t.finishes ?? []).some((f) => finishes.includes(f)));
}

export async function nextUp(): Promise<{ opportunities: Opportunity[]; sources: SourceNote[]; themes: Theme[]; direction_source: string; at: string }> {
  const [ql, qi, live, pc, lib, dir, sh, hm, df, ak, calls, pending] = await Promise.all([
    Promise.resolve(quoteLines()), Promise.resolve(quoteItems()), liveSkus(), Promise.resolve(priceChecks()), libraryModules(), direction(), shades(),
    Promise.resolve(homes()), defects(), asks(),
    rows<{ opportunity: string; call: string; note: string | null; by_name: string; at: string }>(`select opportunity, call, note, by_name, at::text as at from catalogue_call`),
    rows<{ n: number }>(`select count(distinct c)::int as n from kitchen_style k, unnest(array[k.base_shade, k.wall_shade, k.loft_shade, k.tall_shade, k.accent_shade, k.counter_shade, k.insert_shade, k.profile_shade]) c
                          join shade s on s.code = c where k.status <> 'retired' and s.source is not null`),
  ]);
  const themes = dir.themes;
  const liveCodes = new Set(live.map((s) => s.module_code?.toLowerCase()).filter(Boolean));
  const libByCode = new Map<string, LibraryModule>();
  for (const m of lib) if (!libByCode.has(m.code.toLowerCase())) libByCode.set(m.code.toLowerCase(), m);
  const out: Omit<Opportunity, 'rank_value' | 'tier' | 'call'>[] = [];
  const QL = ql.note.detail.split(': ')[0], QI = qi.note.detail.split(': ')[0];

  // ---- 1. kinds of module HomeLane quotes that the catalogue cannot make yet (real) -------------------------------
  // a quoted module counts as made when it, or its twin in the other range (the DesignCafe "-DC" module of the same
  // name), is a live SKU's module
  const libByName = new Map<string, LibraryModule[]>();
  for (const m of lib) (libByName.get(m.name.toLowerCase().trim()) ?? libByName.set(m.name.toLowerCase().trim(), []).get(m.name.toLowerCase().trim())!).push(m);
  const made = (code: string) => {
    const c = code.toLowerCase(), m = libByCode.get(c);
    const twins = [c, c.replace(/-s-dc$/, '-s'), c.replace(/-s-dc$/, ''), c.replace(/-dc$/, ''), ...(m ? (libByName.get(m.name.toLowerCase().trim()) ?? []).map((x) => x.code.toLowerCase()) : [])];
    return twins.some((t) => liveCodes.has(t));
  };
  const kindOf = (cls: string) => cls.replace(/-DC$/, '').replace(/\s+modules?$/i, '').trim();
  const byKind = new Map<string, typeof ql.lines>();
  for (const l of ql.lines) (byKind.get(kindOf(l.module_class)) ?? byKind.set(kindOf(l.module_class), []).get(kindOf(l.module_class))!).push(l);
  const small: { kind: string; value: number; missing: number }[] = [];
  for (const [kind, lines] of byKind) {
    const total = lines.reduce((a, l) => a + l.value, 0);
    const gap = lines.filter((l) => !made(l.code));
    const gapValue = gap.reduce((a, l) => a + l.value, 0);
    const codes = [...new Set(lines.map((l) => l.code))], missing = [...new Set(gap.map((l) => l.code))];
    if (!missing.length) continue;
    if (gapValue < 75000) { small.push({ kind, value: gapValue, missing: missing.length }); continue; }
    const perCode = missing.map((code) => ({ code, value: gap.filter((l) => l.code === code).reduce((a, l) => a + l.value, 0), name: gap.find((l) => l.code === code)!.name }))
      .sort((a, b) => b.value - a.value);
    const inLib = perCode.filter((p) => libByCode.has(p.code.toLowerCase()));
    const dc = lines.some((l) => /-DC$/.test(l.module_class));
    out.push({
      id: `build-class:${slug(kind)}`, kind: 'build', area: areaOf(kind),
      title: `Make the ${kind.toLowerCase()} modules HomeLane quotes`,
      summary: `${L(gapValue)} of the ${L(total)} quoted in ${kind.toLowerCase()} modules is in ${plural(missing.length, 'module')} with no SKU yet${inLib.length ? `; ${inLib.length === missing.length ? 'all' : inLib.length} of them are in the module library, ready to start from` : ''}.`,
      stake_inr: gapValue, basis: 'real', themes: themesOf(themes, `${kind} ${perCode.map((p) => p.name).join(' ')}`).map(themeRef),
      evidence: [{ text: `${plural(lines.length, 'line')} across ${plural(new Set(lines.map((l) => l.quote)).size, 'quote')}; ${codes.length - missing.length} of the ${plural(codes.length, 'module')} quoted are live SKUs${dc ? ' (a DesignCafe-range module counts when its HomeLane twin is live)' : ''}.`, source: QL, basis: 'real' }],
      items: perCode.slice(0, 8).map((p) => ({ label: p.name, detail: `${p.code}${libByCode.has(p.code.toLowerCase()) ? '' : ' (not in the module library)'}`, value: p.value, module_id: libByCode.get(p.code.toLowerCase())?.id })),
      actions: [{ label: 'See them in Module templates', href: `/templates?q=${encodeURIComponent(kind)}` }],
    });
  }
  if (small.length) {
    const v = small.reduce((a, x) => a + x.value, 0);
    out.push({
      id: 'build-class:smaller', kind: 'build', area: 'Across the catalogue', title: 'Smaller gaps in what HomeLane quotes',
      summary: `${plural(small.length, 'kind')} of module with under ₹75,000 each quoted and no SKU: ${L(v)} together.`,
      stake_inr: v, basis: 'real', themes: [], evidence: [{ text: 'The same count as above, for the smaller kinds.', source: QL, basis: 'real' }],
      items: small.sort((a, b) => b.value - a.value).map((x) => ({ label: x.kind, detail: plural(x.missing, 'module'), value: x.value })),
      actions: [{ label: 'Open Module templates', href: '/templates' }],
    });
  }

  // ---- 2. what quotes fill with custom carpentry: work the catalogue has no module for (real) ----------------------
  const carp = qi.items.filter((i) => i.group === 'Custom Carpentry');
  if (carp.length) {
    const byName = new Map<string, number>();
    for (const i of carp) byName.set(i.name, (byName.get(i.name) ?? 0) + i.value);
    const v = carp.reduce((a, i) => a + i.value, 0);
    const top = [...byName].sort((a, b) => b[1] - a[1]);
    out.push({
      id: 'carpentry', kind: 'carpentry', area: 'Across the home',
      title: 'Turn the custom carpentry quotes keep adding into catalogue items',
      summary: `${L(v)} in ${plural(qi.quotes, 'real quote')} is custom carpentry: ${top.slice(0, 3).map(([n]) => n.replace(/\s*\(.*?\)\s*/g, ' ').trim()).join(', ')}. Each is work a designer prices by hand.`,
      stake_inr: v, basis: 'real', themes: themesOf(themes, top.map(([n]) => n).join(' ')).map(themeRef),
      evidence: [{ text: `${plural(carp.length, 'line')} under Custom Carpentry.`, source: QI, basis: 'real' }],
      items: top.slice(0, 8).map(([label, value]) => ({ label, value })),
      actions: [{ label: 'Open the live catalogue', href: '/live' }],
    });
  }

  // ---- 3. kinds of unit quotes spend on, against what the live catalogue has (real) --------------------------------
  const ROOMS: { sub: RegExp; label: string; area: string; words: RegExp }[] = [
    { sub: /foyer/i, label: 'Foyer units', area: 'Storage and living', words: /foyer|shoe/ },
    { sub: /crockery/i, label: 'Crockery units', area: 'Storage and living', words: /crockery/ },
    { sub: /study/i, label: 'Study units', area: 'Bedroom', words: /study/ },
    { sub: /entertainment/i, label: 'Entertainment and TV units', area: 'Storage and living', words: /\btv\b|entertainment/ },
    { sub: /frame and shutter/i, label: 'Frame-and-shutter wardrobes', area: 'Wardrobes', words: /frame/ },
    { sub: /floor-to-ceiling/i, label: 'Floor-to-ceiling wardrobes', area: 'Wardrobes', words: /floor.to.ceiling|ftc|armadio/ },
    { sub: /sliding/i, label: 'Sliding wardrobes', area: 'Wardrobes', words: /sliding|inset/ },
  ];
  const fitted = qi.items.filter((i) => i.section === 'fitted');
  for (const r of ROOMS) {
    const its = fitted.filter((i) => r.sub.test(i.sub));
    const v = its.reduce((a, i) => a + i.value, 0);
    if (v < 100000) continue;
    const have = live.filter((s) => r.words.test(s.words));
    out.push({
      id: `build-room:${slug(r.label)}`, kind: 'build', area: r.area,
      title: `${r.label}: ${have.length ? 'widen the range' : 'add them to the catalogue'}`,
      summary: `${L(v)} quoted on ${r.label.toLowerCase()} in ${plural(qi.quotes, 'real quote')}; the live catalogue has ${plural(have.length, 'SKU')} for them.`,
      stake_inr: have.length >= 6 ? Math.round(v / 3) : v, basis: 'real', themes: themesOf(themes, `${r.label} ${its.map((i) => i.name).join(' ')}`).map(themeRef),
      evidence: [{ text: `${plural(its.length, 'line')} in ${r.label.toLowerCase()}${have.length ? `; live: ${have.slice(0, 4).map((s) => s.code).join(', ')}${have.length > 4 ? '…' : ''}` : ''}.${have.length >= 6 ? ' Counted at a third: the catalogue already covers them in part.' : ''}`, source: QI, basis: 'real' }],
      items: [...new Map(its.map((i) => [i.name, i])).values()].sort((a, b) => b.value - a.value).slice(0, 6).map((i) => ({ label: i.name, value: i.value })),
      actions: [{ label: 'Search the module library', href: `/templates?q=${encodeURIComponent(r.label.split(' ')[0])}` }],
    });
  }

  // ---- 4. live units priced under the margin floor (estimate) ------------------------------------------------------
  const under = pc.checks.filter((c) => c.status === 'under');
  if (under.length) {
    const gap = under.reduce((a, c) => a + Math.max(0, c.hold_mrp - c.price), 0);
    const top = [...under].sort((a, b) => b.seen_in_quotes - a.seen_in_quotes || (b.hold_mrp - b.price) - (a.hold_mrp - a.price));
    out.push({
      id: 'price-under', kind: 'price', area: 'Across the catalogue',
      title: `${plural(under.length, 'live unit')} sell below the margin floor at the deepest discount`,
      summary: `At the deepest discount they make less than the floor. Holding the floor would take ${L(gap)} more on list prices, one of each; the most-quoted come first. A price change is PD's call, through the approval.`,
      stake_inr: gap, basis: 'estimate', themes: [],
      evidence: [{ text: `${pc.checks.filter((c) => c.status === 'in').length} in the band, ${pc.checks.filter((c) => c.status === 'over').length} above it. Costs are market-rate estimates, not HomeLane's buy prices.`, source: pc.note.detail, basis: 'estimate' }],
      items: top.slice(0, 10).map((c) => ({ label: `${c.code}: ${c.name}`, detail: `₹${c.price.toLocaleString('en-IN')} now, ₹${c.hold_mrp.toLocaleString('en-IN')} holds the floor${c.seen_in_quotes ? `; in ${plural(c.seen_in_quotes, 'quote')}` : ''}`, value: c.hold_mrp - c.price, sku_id: c.sku_id })),
      actions: [{ label: 'Open the live catalogue', href: '/live' }],
    });
  }

  // ---- 5. the Townhall themes, against what is live and what the library holds (real) -----------------------------
  for (const t of themes) {
    const words = t.words ?? [];
    const liveHits = words.length ? live.filter((s) => words.some((w) => wordRe(w).test(s.words))) : [];
    const finishHits = (t.finishes ?? []).map((f) => ({ f, n: live.filter((s) => s.finishes.includes(f)).length, board: sh.filter((x) => x.finish_code === f && x.on_sheet && x.status === 'current') }));
    const libHits = words.length ? lib.filter((m) => !liveCodes.has(m.code.toLowerCase()) && words.some((w) => wordRe(w).test(`${m.name} ${m.module_class} ${m.code}`))) : [];
    const shadeHits = (t.shades ?? []).map((n) => ({ n, s: sh.filter((x) => x.on_sheet && x.name.toLowerCase().includes(n.toLowerCase())) }));
    const ev: Evidence[] = [{ text: t.says, source: t.decks.map((d) => `${d.deck}, slides ${d.slides}`).join('; '), basis: 'real' }];
    if (words.length) ev.push({ text: `Live: ${plural(liveHits.length, 'SKU')} match${liveHits.length === 1 ? 'es' : ''} (${words.slice(0, 6).join(', ')}). Module library: ${plural(libHits.length, 'enabled module')} not made into SKUs.`, source: 'SKU Creator: live catalogue and module library', basis: 'real' });
    for (const f of finishHits) ev.push({ text: `${plural(f.n, 'live unit')} offer ${f.f} shutters; the Core Finish Sheet has ${plural(f.board.length, `current ${f.f} shade`)}, ${f.board.filter((x) => x.has_swatch).length} with a swatch.`, source: 'SKU Creator: live catalogue and the Core finish board', basis: 'real' });
    if (shadeHits.length) {
      const on = shadeHits.filter((x) => x.s.length), sw = on.filter((x) => x.s.some((s) => s.has_swatch));
      ev.push({ text: `${on.length} of the ${shadeHits.length} named are on the Core Finish Sheet${sw.length ? `, ${sw.length} with a swatch` : ', none with a swatch yet'}${on.length < shadeHits.length ? `; not found by name: ${shadeHits.filter((x) => !x.s.length).map((x) => x.n).join(', ')}` : ''}.`, source: 'SKU Creator: the Core finish board', basis: 'real' });
    }
    const thin = (words.length && liveHits.length < 4) || finishHits.some((f) => f.n < 10) || (shadeHits.length > 0 && shadeHits.some((x) => !x.s.some((s) => s.has_swatch)));
    if (!thin) continue;
    out.push({
      id: `theme:${t.id}`, kind: 'direction', area: 'Direction',
      title: t.title,
      summary: words.length ? `The Townhalls push it; ${plural(liveHits.length, 'live SKU')} carry it so far${libHits.length ? `, and the module library has ${plural(libHits.length, 'module')} to start from` : ''}.`
        : shadeHits.length ? `The Townhalls launched them; the board shows which are coded and which still need a swatch.` : 'The Townhalls push it; few live units offer it yet.',
      stake_inr: null, basis: 'real', themes: [themeRef(t)], evidence: ev,
      items: [...libHits.slice(0, 6).map((m) => ({ label: m.name, detail: `${m.code} · ${m.module_class}`, module_id: m.id })),
        ...shadeHits.map((x) => ({ label: x.n, detail: x.s.length ? `${x.s[0].hl_code ?? x.s[0].code}${x.s.some((s) => s.has_swatch) ? '' : ', no swatch yet'}` : 'not on the sheet by this name', shade: x.s[0]?.code }))].slice(0, 12),
      actions: [words.length ? { label: 'Search the module library', href: `/templates?q=${encodeURIComponent(words[0])}` } : { label: 'Open the Core finish board', href: '/finishes' }],
    });
  }

  // ---- 6. the colours that sell, against the Core Finish Sheet (real) ----------------------------------------------
  const sold = new Map<string, { colour: string; finish: string; value: number }>();
  for (const i of qi.items) if (i.colour && i.finish && !/^\d+$|glass|mirror|clear/i.test(i.colour)) {
    const k = `${i.colour.toLowerCase()}|${i.finish}`;
    const x = sold.get(k) ?? { colour: i.colour, finish: i.finish, value: 0 };
    x.value += i.value; sold.set(k, x);
  }
  const topSold = [...sold.values()].sort((a, b) => b.value - a.value).slice(0, 20).map((x) => {
    const m = sh.filter((s) => s.on_sheet && s.name.toLowerCase() === x.colour.toLowerCase());
    return { ...x, on: m.filter((s) => s.status === 'current'), gone: m.filter((s) => s.status !== 'current') };
  });
  const noSwatch = topSold.filter((x) => x.on.length && !x.on.some((s) => s.has_swatch)), notOn = topSold.filter((x) => !x.on.length && !x.gone.length), gone = topSold.filter((x) => !x.on.length && x.gone.length);
  if (noSwatch.length) out.push({
    id: 'finish-swatches', kind: 'finish', area: 'Finishes', title: 'Get swatches for the colours that sell',
    summary: `${plural(noSwatch.length, 'colour')} among the 20 that sell most ${noSwatch.length === 1 ? 'is' : 'are'} on the Core Finish Sheet with no swatch, so SpaceCraft can't show ${noSwatch.length === 1 ? 'it' : 'them'} truly: ${noSwatch.slice(0, 4).map((x) => x.colour).join(', ')}.`,
    stake_inr: noSwatch.reduce((a, x) => a + x.value, 0), basis: 'real', themes: themesOf(themes, '', ['laminate']).filter((t) => t.id === 'new-laminates').map(themeRef),
    evidence: [{ text: `Shutter colours by quoted value across ${plural(qi.quotes, 'quote')}; matched to the sheet by name.`, source: QI, basis: 'real' }],
    items: noSwatch.map((x) => ({ label: x.colour, detail: `${x.finish} · ${x.on[0].hl_code ?? x.on[0].code}`, value: x.value, shade: x.on[0].code })),
    actions: [{ label: 'Open the Core finish board', href: '/finishes' }],
  });
  if (gone.length) out.push({
    id: 'finish-discontinued', kind: 'finish', area: 'Finishes', title: 'Colours that sell are discontinued on the sheet',
    summary: `${plural(gone.length, 'colour')} HomeLane quotes ${gone.length === 1 ? 'is' : 'are'} marked discontinued: ${gone.map((x) => x.colour).join(', ')}. Designs using ${gone.length === 1 ? 'it' : 'them'} need a successor.`,
    stake_inr: gone.reduce((a, x) => a + x.value, 0), basis: 'real', themes: [],
    evidence: [{ text: 'Matched to the Core Finish Sheet by name; the sheet\'s status column.', source: QI, basis: 'real' }],
    items: gone.map((x) => ({ label: x.colour, detail: `${x.finish} · ${x.gone[0].hl_code ?? x.gone[0].code}: ${x.gone[0].status}`, value: x.value, shade: x.gone[0].code })),
    actions: [{ label: 'Open the Core finish board', href: '/finishes' }],
  });
  if (notOn.length) out.push({
    id: 'finish-unmatched', kind: 'finish', area: 'Finishes', title: 'Colours that sell but are not on the sheet by that name',
    summary: `${plural(notOn.length, 'quoted colour')} ${notOn.length === 1 ? 'does' : 'do'} not match a Core Finish Sheet shade by name (${notOn.slice(0, 4).map((x) => x.colour).join(', ')}): a renamed shade, another range (Prelam Aqua Shield) or a missing row.`,
    stake_inr: notOn.reduce((a, x) => a + x.value, 0), basis: 'real', themes: [],
    evidence: [{ text: 'Quote colour names that no sheet shade carries.', source: QI, basis: 'real' }],
    items: notOn.map((x) => ({ label: x.colour, detail: x.finish, value: x.value })),
    actions: [{ label: 'Open the Core finish board', href: '/finishes' }],
  });
  if (pending[0]?.n) out.push({
    id: 'styles-codes', kind: 'finish', area: 'Finishes', title: 'Give the styles real shade codes',
    summary: `The kitchen, wardrobe and TV styles use ${plural(pending[0].n, 'colour')} read off homelane.com photos, with codes pending. The board suggests the sheet's nearest shade for each; which one it becomes is the Category team's call.`,
    stake_inr: null, basis: 'real', themes: [],
    evidence: [{ text: 'Styles in use (proposed or approved) whose shades are not on the sheet.', source: 'SKU Creator: Styles and the Core finish board', basis: 'real' }],
    items: [], actions: [{ label: 'See them on the board', href: '/finishes' }, { label: 'Open Styles', href: '/styles' }],
  });

  // ---- 7. what designers and customers looked for and did not find (collected) ------------------------------------
  if (ak.asks.length) out.push({
    id: 'asks', kind: 'demand', area: 'Demand', title: 'What designers searched for and did not find',
    summary: `${plural(ak.asks.reduce((a, x) => a + x.times, 0), 'search', 'searches')} found nothing in the catalogue; the most asked: ${ak.asks.slice(0, 4).map((a) => `"${a.text}"`).join(', ')}.`,
    stake_inr: null, basis: 'collected', themes: themesOf(themes, ak.asks.map((a) => a.text).join(' ')).map(themeRef),
    evidence: [{ text: ak.note.detail, source: ak.note.label, basis: 'collected' }],
    items: ak.asks.slice(0, 12).map((a) => ({ label: a.text, detail: `${plural(a.times, 'time')} in ${a.app}${a.room ? `, ${a.room}` : ''}` })),
    actions: [{ label: 'Search the module library', href: '/templates' }],
  });

  // ---- 8. what budget fitting takes out of designs (test) -----------------------------------------------------------
  const cuts = new Map<string, { homes: number; units: number; price: number }>();
  for (const h of hm.homes) for (const c of h.cuts) { const x = cuts.get(c.what) ?? { homes: 0, units: 0, price: 0 }; x.homes++; x.units += c.units; x.price += c.price; cuts.set(c.what, x); }
  if (cuts.size) out.push({
    id: 'budget-cuts', kind: 'demand', area: 'Value range', title: 'What budget fitting takes out: leaner versions to keep it in',
    summary: `SpaceCraft cut ${[...cuts.keys()].slice(0, 4).join(', ')} to bring designs to budget. A leaner version of each would keep it in the home.`,
    stake_inr: [...cuts.values()].reduce((a, x) => a + x.price, 0), basis: 'test', themes: [],
    evidence: [{ text: `${plural(hm.homes.filter((h) => h.cuts.length).length, 'saved home')} with cuts.`, source: hm.note.detail, basis: 'test' }],
    items: [...cuts].sort((a, b) => b[1].price - a[1].price).map(([what, x]) => ({ label: what, detail: `${plural(x.units, 'unit')} in ${plural(x.homes, 'home')}`, value: x.price })),
    actions: [],
  });

  // ---- 9. parts reported missing or defective (test) ----------------------------------------------------------------
  if (df.defects.length) {
    const byMod = new Map<string, { n: number; parts: Set<string> }>();
    for (const d of df.defects) { const x = byMod.get(d.module) ?? { n: 0, parts: new Set<string>() }; x.n += d.qty; x.parts.add(`${d.part} (${d.type})`); byMod.set(d.module, x); }
    out.push({
      id: 'defects', kind: 'quality', area: 'Quality', title: 'Modules with parts reported missing or damaged',
      summary: `${plural(df.defects.length, 'report')} on ${plural(byMod.size, 'module')}: worth a packing or design change where one module keeps coming back.`,
      stake_inr: null, basis: 'test', themes: [],
      evidence: [{ text: df.note.detail, source: df.note.label, basis: 'test' }],
      items: [...byMod].sort((a, b) => b[1].n - a[1].n).map(([m, x]) => ({ label: m, detail: [...x.parts].join(', '), sku_id: live.find((s) => s.code.toLowerCase() === m.toLowerCase())?.sku_id })),
      actions: [],
    });
  }

  // ---- rank ------------------------------------------------------------------------------------------------------
  const callOf = new Map(calls.map((c) => [c.opportunity, c]));
  const ranked: Opportunity[] = out.map((o) => {
    const w = o.themes.length ? Math.max(...o.themes.map((t) => t.weight)) : 0;
    const factor = (o.themes.length ? 1.5 * Math.max(w, 0.25) : 1) * KIND_WEIGHT[o.kind];
    const tier: Opportunity['tier'] = o.basis === 'test' || o.basis === 'collected' ? 'watch'
      : (o.basis === 'real' && (o.stake_inr ?? 0) >= 200000) || w >= 2 ? 'now' : 'next';
    const c = callOf.get(o.id);
    return { ...o, tier, rank_value: Math.round((o.stake_inr ?? 50000) * factor), call: c ? { call: c.call, note: c.note, by_name: c.by_name, at: c.at } : null };
  });
  const order = { now: 0, next: 1, watch: 2 };
  ranked.sort((a, b) => Number(a.call?.call === 'done') - Number(b.call?.call === 'done') || order[a.tier] - order[b.tier] || b.rank_value - a.rank_value);
  return {
    opportunities: ranked, themes, direction_source: dir.source, at: new Date().toISOString(),
    sources: [ql.note, qi.note, dir.note, { id: 'live', label: 'Live catalogue and module library', basis: 'real', ok: true, detail: `${live.length} live SKUs, ${lib.length} enabled library modules` }, pc.note, hm.note, df.note, ak.note],
  };
}

/** how much of a suggestion's ₹ counts in the ranking: a module the catalogue lacks loses that sale outright; a colour's ₹
 *  is the value of the designs in it, which a missing swatch only makes harder to show */
export const KIND_WEIGHT: Record<Opportunity['kind'], number> = { build: 1, carpentry: 0.8, price: 1, direction: 1, finish: 0.25, demand: 0.5, quality: 1 };

function themeRef(t: Theme) { return { id: t.id, title: t.title, weight: t.weight }; }
