// V2's shades against HomeLane's own catalogue (PD, 7 Nov 2026). Decision 19: a shade in neither Nucleus's dump nor
// the HomeLane Store is retired, closed to new designs; an item using one takes the shade a rule picks. Decision 20: a new
// family's default finishes are Nucleus's own shades, those Nucleus offers that module in the first city. Every shade's
// fate is decided by one of these rules, never by hand.
import type { DatabaseSync } from 'node:sqlite';

export const SHADE_RULES = [
  { code: 'nx.shade.keep', title: 'A V2 shade HomeLane\'s catalogue has', decides: "kept: the crosswalk matches it to a Nucleus shade; or a prelam shade named as a colour Nucleus makes a prelaminated core in (Frosty White); or, of a finish Nucleus makes with no shades of its own (Mirror), the V2 shade most live items use (Plain Mirror); or a HomeLane Store item's own shade" },
  { code: 'nx.shade.retire', title: 'A V2 shade in neither the dump nor the store', decides: 'closed to new designs, not discontinued (decision 19): one no live item uses is closed with the others in one set; one an item uses is retired with its replacement, a set of its own' },
  { code: 'nx.shade.replace', title: "A retired shade's replacement", decides: "of the same finish's kept shades, the dump's (the store's only where the dump has none of that finish): those sharing a word of its name (Walnut: Rich Walnut), else all; of those the nearest in colour (by swatch), then the one more live items use; none of its finish kept: it stays live, listed for the team" },
  { code: 'nx.family.default-shade', title: "A new family's default shades", decides: "its front's: the template's default where Nucleus offers the module that shade in Bengaluru; else, of the shades Nucleus offers it in that finish (else in any finish its front offers), not a white unless the template's was, the nearest in colour where both swatches have one, then the one Nucleus offers the most modules; its carcass's: the template's where Nucleus makes the board in that colour, else the board's own colour, the V2 shade of it most items use (decision 20)" },
];

export interface ShadeIn { code: string; data: { name: string; finish_code?: string; hex?: string | null }; source?: string | null; state: string; uses?: number }
export interface ShadeFate { code: string; name: string; finish: string; keep: boolean; rule: string; why: string; uses: number; replacement?: string | null }

const lc = (s: unknown) => String(s ?? '').trim().toLowerCase();
const STORE = /homelanestore\.com/i;

/** The V2 shades Nucleus's crosswalk matches, by V2 code. */
export function dumpShades(crosswalk: DatabaseSync): Set<string> {
  return new Set((crosswalk.prepare(`select v2 from xwalk where kind = 'shade' and v2 is not null and state in ('known', 'new')`).all() as { v2: string }[]).map((r) => r.v2));
}

/** The finishes Nucleus makes with no shades of their own (Mirror), as lower-case names. */
export function shadelessFinishes(stage: DatabaseSync): Set<string> {
  const rows = stage.prepare(`select f.Name as name, (select count(*) from finishtypeseries s join finishtypeseriesshades h on h.FTSID = s.FTSID where s.FTID = f.FTID) as n
    from finishtypes f where f.IsEnabled = 1`).all() as { name: string; n: number }[];
  return new Set(rows.filter((r) => !Number(r.n)).map((r) => lc(r.name)));
}

/** Each module's shades as V2 holds them: the shades of every series Nucleus offers it, enabled in the city. */
/** How many modules Nucleus offers each shade to: the tie-break where colour can't decide. */
export function shadeBreadth(offered: Map<number, Set<string>>): Map<string, number> {
  const n = new Map<string, number>();
  for (const cs of offered.values()) for (const c of cs) n.set(c, (n.get(c) ?? 0) + 1);
  return n;
}

export function moduleShades(stage: DatabaseSync, crosswalk: DatabaseSync, city = 10001): Map<number, Set<string>> {
  const v2 = new Map((crosswalk.prepare(`select nucleus, v2 from xwalk where kind = 'shade' and v2 is not null and state in ('known', 'new')`).all() as { nucleus: string; v2: string }[]).map((r) => [Number(r.nucleus), r.v2]));
  const inCity = new Set((stage.prepare('select FTSSID from cityshades where CityID = ? and IsEnabled = 1').all(city) as { FTSSID: number }[]).map((r) => Number(r.FTSSID)));
  const bySeries = new Map<number, string[]>();
  for (const r of stage.prepare('select FTSSID, FTSID from finishtypeseriesshades where IsEnabled = 1').all() as { FTSSID: number; FTSID: number }[]) {
    const c = v2.get(Number(r.FTSSID));
    if (c && inCity.has(Number(r.FTSSID))) bySeries.set(Number(r.FTSID), [...(bySeries.get(Number(r.FTSID)) ?? []), c]);
  }
  const out = new Map<number, Set<string>>();
  for (const r of stage.prepare('select CSubTID, FTSID from cabinetfinishseriestypes').all() as { CSubTID: number; FTSID: number }[]) {
    const cs = bySeries.get(Number(r.FTSID));
    if (!cs) continue;
    const st = out.get(Number(r.CSubTID)) ?? new Set<string>();
    for (const c of cs) st.add(c);
    out.set(Number(r.CSubTID), st);
  }
  return out;
}

const rgb = (hex: string | null | undefined) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? '').trim()); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** how far apart two swatch colours look (the weighted RGB distance, "redmean") */
export function colourDistance(a: string | null | undefined, b: string | null | undefined): number {
  const x = rgb(a), y = rgb(b);
  if (!x || !y) return Infinity;
  const r = (x[0] + y[0]) / 2, d = [x[0] - y[0], x[1] - y[1], x[2] - y[2]];
  return Math.sqrt((2 + r / 256) * d[0] ** 2 + 4 * d[1] ** 2 + (2 + (255 - r) / 256) * d[2] ** 2);
}

const words = (s: unknown) => new Set(lc(s).split(/[^a-z]+/).filter((w) => w.length > 2));
/** The candidate nearest a shade: one sharing a word of its name where any does (Walnut: Rich Walnut), then nearest in
 *  colour (a swatch with no colour last), then the higher rank (how many modules Nucleus offers it), then the one more
 *  items use, then by code. */
export function nearestShade(of: { name?: string; hex?: string | null }, candidates: { code: string; data: { name?: string; hex?: string | null }; uses?: number }[], o: { byName?: boolean; rank?: (code: string) => number } = {}): string | null {
  const mine = words(of.name), named = o.byName === false ? [] : candidates.filter((c) => [...words(c.data.name)].some((w) => mine.has(w)));
  const d = (x: { data: { hex?: string | null } }) => { const v = colourDistance(of.hex, x.data.hex); return Number.isFinite(v) ? v : 1e9; };
  return [...(named.length ? named : candidates)].sort((a, b) => d(a) - d(b) || (o.rank?.(b.code) ?? 0) - (o.rank?.(a.code) ?? 0) || (b.uses ?? 0) - (a.uses ?? 0) || a.code.localeCompare(b.code))[0]?.code ?? null;
}
/** a white or near-white (a front's default is not one unless the template's was: PD's no-white rule, 15 Oct 2026) */
export const isWhite = (m: { data: { name?: string; hex?: string | null } }) => /\bwhite\b|\bivory\b|\bsnow\b/i.test(m.data.name ?? '') || (() => { const c = rgb(m.data.hex); return !!c && Math.min(...c) >= 225; })();

/** Each live shade's fate (decision 19): kept with why, or retired, with its replacement where an item uses it. */
export function shadeFates(shades: ShadeIn[], o: { dump: Set<string>; carcassColours: Set<string>; shadeless: Set<string>; finishNames: Map<string, string> }): ShadeFate[] {
  const live = shades.filter((m) => m.state === 'live');
  // of a finish Nucleus makes with no shades of its own, the V2 shade most live items use stands for it
  const standsFor = new Map<string, string>();
  for (const m of [...live].sort((a, b) => (b.uses ?? 0) - (a.uses ?? 0) || a.code.localeCompare(b.code))) {
    const f = m.data.finish_code ?? '';
    if ((m.uses ?? 0) > 0 && o.shadeless.has(lc(o.finishNames.get(f))) && !standsFor.has(f)) standsFor.set(f, m.code);
  }
  const fates: ShadeFate[] = live.map((m) => {
    const f = m.data.finish_code ?? '', base = { code: m.code, name: m.data.name, finish: f, uses: m.uses ?? 0 };
    if (o.dump.has(m.code)) return { ...base, keep: true, rule: 'nx.shade.keep', why: "the dump's shade (the crosswalk matches it)" };
    if (f === 'prelam' && o.carcassColours.has(lc(m.data.name))) return { ...base, keep: true, rule: 'nx.shade.keep', why: 'a colour Nucleus makes a prelaminated core in' };
    if (standsFor.get(f) === m.code) return { ...base, keep: true, rule: 'nx.shade.keep', why: 'of a finish Nucleus makes with no shades of its own, the one items use' };
    if (STORE.test(m.source ?? '')) return { ...base, keep: true, rule: 'nx.shade.keep', why: "a HomeLane Store item's own" };
    return { ...base, keep: false, rule: 'nx.shade.retire', why: `in neither the dump nor the HomeLane Store (${/^Core Finish Sheet/i.test(m.source ?? '') ? "from HomeLane's Core Finish Sheet, not in the dump" : m.source ? `from ${String(m.source).replace(/^(https?:\/\/[^/]+).*/, '$1')}` : 'made in V2'})` };
  });
  // a retired shade an item uses takes the kept shade of its finish nearest it, the dump's first (nx.shade.replace)
  const dumpKept = new Map<string, ShadeIn[]>(), storeKept = new Map<string, ShadeIn[]>();
  const byCode = new Map(live.map((m) => [m.code, m]));
  for (const x of fates) if (x.keep) { const to = /HomeLane Store/.test(x.why) ? storeKept : dumpKept; to.set(x.finish, [...(to.get(x.finish) ?? []), byCode.get(x.code)!]); }
  for (const x of fates) if (!x.keep && x.uses) x.replacement = nearestShade(byCode.get(x.code)!.data, dumpKept.get(x.finish)?.length ? dumpKept.get(x.finish)! : storeKept.get(x.finish) ?? []);
  return fates;
}

/** A new family's default shade for a slot (decision 20, nx.family.default-shade): what Nucleus offers the module. */
export function familyDefault(slot: { key: string; current: string | null; finishes: string[]; board: string | null }, o: {
  module: number; offered: Map<number, Set<string>>; shades: Map<string, ShadeIn>; kept: Set<string>; carcass: Record<string, { colours: string[]; common: string }>;
  /** how many modules Nucleus offers each shade (shadeBreadth) */
  breadth?: Map<string, number>;
}): { code: string | null; detail: string } {
  const cur = slot.current ? o.shades.get(slot.current) : undefined;
  if (slot.key === 'carcass') {
    const board = o.carcass[slot.board ?? 'bwr-plywood'];
    if (!board) return { code: slot.current, detail: `Nucleus makes no carcass on ${slot.board}: as it was` };
    if (cur && board.colours.some((c) => lc(c) === lc(cur.data.name)) && o.kept.has(cur.code)) return { code: cur.code, detail: `Nucleus makes ${slot.board} in ${cur.data.name}` };
    const own = [...o.shades.values()].filter((m) => m.state === 'live' && m.data.finish_code === 'prelam' && o.kept.has(m.code) && lc(m.data.name) === lc(board.common))
      .sort((a, b) => (b.uses ?? 0) - (a.uses ?? 0) || a.code.localeCompare(b.code))[0];
    return own ? { code: own.code, detail: `${slot.board}'s own colour in Nucleus, ${board.common}` } : { code: slot.current, detail: `no V2 shade of ${board.common}: as it was` };
  }
  const offered = [...(o.offered.get(o.module) ?? [])].map((c) => o.shades.get(c)).filter((m): m is ShadeIn => !!m && m.state === 'live' && o.kept.has(m.code) && slot.finishes.includes(m.data.finish_code ?? ''));
  if (cur && offered.some((m) => m.code === cur.code)) return { code: cur.code, detail: `Nucleus offers it ${cur.data.name}` };
  // no white unless the template's was one
  const fit = cur && isWhite(cur) ? offered : offered.filter((m) => !isWhite(m));
  const pool = fit.length ? fit : offered;
  const same = pool.filter((m) => m.data.finish_code === cur?.data.finish_code), from = same.length ? same : pool;
  const pick = nearestShade(cur?.data ?? {}, from, { byName: false, rank: (c) => o.breadth?.get(c) ?? 0 });
  if (!pick) return { code: slot.current, detail: 'Nucleus offers it no shade V2 holds in its finishes: as it was' };
  const by = Number.isFinite(colourDistance(cur?.data.hex, o.shades.get(pick)!.data.hex)) ? `nearest in colour to ${cur!.data.name}` : 'the one Nucleus offers the most modules (no swatch colour to go by)';
  return { code: pick, detail: `${o.shades.get(pick)!.data.name}: of the shades Nucleus offers it${same.length ? ` in ${cur!.data.finish_code}` : ''}, ${by}` };
}
