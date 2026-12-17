// Change sets (PD, 6 Nov 2026: "build the rest of 2, then 3"). One change over many items, or a shade or finish retired
// with its replacement, as one proposal: planned (a preview writes nothing), proposed (each item's next version is a
// proposal of the set, one change in Activity), checked (every item's own check against Latest), approved once (four
// eyes, as an item is) and published once: one snapshot of Latest, one event on the feed, one change, undone as one.
//   A vendor's shade card is a third kind (6 Nov 2026, "build 4"): its new shades added as one, checked, approved by
// someone who approves masters, and taken out again as one while no live item uses them.
//   Masters from an import are a fourth (Nucleus, 6 Nov 2026): new finishes, boards, hardware makes and models and
// shades, each kind checked as it is added, approved and published once, and taken out again as one.
//   New items from an import are a fifth (Nucleus, 6 Nov 2026: one catalogue for modular, "no point in having
// non-homogeneity"): each a new SKU and its first version, checked as any item, approved and published once, and
// withdrawn again as one.
//   Items withdrawn as one are a sixth (PD, 6 Nov 2026: V2's own designs that are neither in the Nucleus dump nor on
// the HomeLane Store are withdrawn): a preset built from one goes with it; checked, approved and published once, and
// put back as one.
//   Items closed to new designs as one are a seventh (PD, 7 Nov 2026: "close them", the items New can't price): each a
// new version marked closed, with the rule that says why, its design unchanged, so it is checked only as unchanged since
// the set was made; approved and published once, and opened again as one (or by a set that opens them).
//   An item whose check fails goes in only when it fails today too and the change makes it no worse: nothing the check
// finds that its live version's does not (PD, 6 Nov 2026). A bulk set leaves out at approval any other, and says which.
// A retire set goes whole or not at all: its shade or finish closes in the same publish, and only when no live item
// uses it any more.
import crypto from 'node:crypto';
import { configure } from '@v2/engine';
import { getGenerator, type VersionFull } from '@v2/geometry';
import { catalogue } from './check.ts';
import { againstLive, checkItem, goesLive, type ItemCheckResult } from './itemCheck.ts';
import { applyEdit, changed, moveMany, nextVersion, proposals, type ItemEdit } from './items.ts';
import { accessoriesOf, accessoryWords, resolveEdit, type ResolvedEdit } from './accessories.ts';
import { master, masters, usesOfMaster, vocabWith, writeMaster, type MasterData, type MasterKind } from './masters.ts';
import { matchCard, type CardRow, type MatchedRow } from './shadecard.ts';
import { notAgent } from './agents.ts';
import { canonical, sha256, vocabOf, type Store, type StoredItem, type Who } from './store.ts';

export type SetKind = 'bulk' | 'retire' | 'shades' | 'masters' | 'items' | 'withdraw' | 'close';
/** the kinds of set that add masters rather than change items */
export const addsMasters = (k: SetKind) => k === 'shades' || k === 'masters';
/** the items picked and the one edit made on each (a setting or slot an item lacks is passed over) */
export interface BulkSpec { skus: string[]; edit: ItemEdit; /** an edit of its own for some items (an import's sizes, each item's own), and the set's title then */ edits?: Record<string, ItemEdit>; title?: string;
  /** the items picked by what they are rather than listed (PD, 8 Nov 2026, accessories in bulk): every live item that has an
   *  accessory, in a category (its code or the code's start), or both; added to skus */
  where?: { has?: string | string[]; category?: string } }
/** a shade or finish closed (or discontinued) with the live one every item using it takes instead; retiring a finish
 *  whose shade is some slot's default needs the shade of the replacement that takes its place */
export interface RetireSpec { kind: 'shade' | 'finish'; code: string; replacement: string; default_shade?: string | null; state?: 'closed' | 'discontinued' }
/** a vendor's shade card: its rows as read (each with its finish), and where they came from */
export interface ShadesSpec { source: string; rows: CardRow[] }
/** a master to add, and why (its evidence) */
export interface NewMaster { kind: MasterKind; code: string; data: MasterData; why?: string }
/** masters from an import: the new ones as the importer's rules decided them, and where they came from */
/** masters an import adds, and (PD, 7 Nov 2026: shades in neither the dump nor the store retired) masters it closes to
 *  new designs: each one no live item uses, closed together, opened again together */
export interface MastersSpec { source: string; add?: NewMaster[]; close?: { kind: MasterKind; code: string; why?: string }[] }
/** A new item from an import: its code, name, category and first version (its ids are given when it is proposed). */
export interface NewItem { code: string; name: string; category_code: string; version: VersionFull; why?: string }
export interface ItemsSpec { source: string; title?: string; add: NewItem[] }
/** Live items withdrawn as one, and why */
export interface WithdrawSpec { skus: string[]; why: string; title?: string }
/** Live items closed to new designs as one (or opened again), each with why and the rule that decided it */
export interface CloseSpec { skus: string[]; why: string; whys?: Record<string, string>; rule?: string | null; rules?: Record<string, string>; open?: boolean; title?: string }
/** a set whose items' designs don't change: checked only as unchanged since it was made */
const asIs = (k: SetKind) => k === 'withdraw' || k === 'close';
export interface PlannedItem { sku_id: string; code: string; name: string; category: string; changes: string[]; price_before: number | null; price_after: number | null }
export interface SetPlan {
  kind: SetKind; title: string; items: PlannedItem[]; skipped: { code: string; why: string }[];
  /** items with a proposal of their own open: it was made from the live version, and still says what it said */
  open: { code: string; proposal: number }[];
  prices: { moved: number; up: number; down: number };
  master?: { kind: 'shade' | 'finish'; code: string; name: string; state: string; to: string; replacement: string; replacement_name: string; needs_default: number; suggest_default: string | null };
  /** a shade card: every row as matched (new, known, passed over) */
  card?: MatchedRow[];
}
export interface SetCheck {
  against: string; at: string; ms: number; items: number; pass: number;
  /** of those that fail, how many fail today too and are made no worse: they go in */
  no_worse: number;
  fail: { code: string; sku_id: string; stops: string[]; /** its live version fails its check too */ before: boolean; no_worse: boolean; /** what only the new version has */ new: string[] }[];
}
export interface ChangeSet {
  id: number; kind: SetKind; title: string; spec: (BulkSpec | RetireSpec | { source: string }) & { from: Record<string, string | null>; plan: PlannedItem[]; skipped: SetPlan['skipped']; master?: SetPlan['master']; add?: { kind?: MasterKind; code: string; data: MasterData }[]; close?: { kind: MasterKind; code: string; why?: string }[] };
  state: 'draft' | 'checked' | 'approved' | 'published' | 'refused' | 'undone';
  made_by: string; made_at: string; reason: string | null; check_result: SetCheck | null; checked_at: string | null;
  approved_by: string | null; approved_at: string | null; published_at: string | null; refused_why: string | null;
}

export async function changeSet(store: Store, id: number): Promise<ChangeSet> {
  const r = (await store.db.query<ChangeSet>(`select * from change_set where id = $1`, [id])).rows[0];
  if (!r) throw new Error(`no change set ${id}`);
  return r;
}
export async function changeSets(store: Store, state?: ChangeSet['state'] | 'open'): Promise<(ChangeSet & { items: number })[]> {
  const where = state === 'open' ? `where s.state in ('draft', 'checked', 'approved')` : state ? 'where s.state = $1' : '';
  return (await store.db.query<ChangeSet & { items: number }>(
    `select s.*, (select count(*)::int from proposal p where p.set_id = s.id) as items from change_set s ${where} order by s.id desc limit 200`, state && state !== 'open' ? [state] : [])).rows;
}
export async function setMembers(store: Store, id: number) {
  return (await store.db.query<{ id: number; sku_id: string; version_id: string; code: string; state: string; check_result: ItemCheckResult | null; refused_why: string | null }>(
    `select id, sku_id, version_id, code, state, check_result, refused_why from proposal where set_id = $1 order by code`, [id])).rows;
}

const SLOT_WORDS = (s: { label?: string | null; slot_key: string }) => s.label || s.slot_key.replace(/_/g, ' ');
/** What changed on an item, in words: each setting's range or default, each slot's finishes and default shade. */
function describe(a: VersionFull, b: VersionFull, shade: (c: string | null | undefined) => string): string[] {
  const out: string[] = [];
  // a fixed item's design: what it is drawn by and as, and the size it is drawn at
  if ((a.generator_key ?? null) !== (b.generator_key ?? null) || canonical(a.parameters.map((p) => [p.key, p.default_value])) !== canonical(b.parameters.map((p) => [p.key, p.default_value])) && !b.parameters.some((p) => p.min_value != null)) {
    const g = getGenerator(b.generator_key ?? '');
    const said = b.parameters.filter((p) => p.type === 'enum').map((p) => p.options?.find((op) => op.value === p.default_value)?.label ?? String(p.default_value)).join(', ');
    if (g) out.push(`drawn in 3D: ${g.label}${said ? `, ${said}` : ''}${a.generator_key && a.generator_key !== b.generator_key ? ` (was ${getGenerator(a.generator_key)?.label ?? a.generator_key})` : ''}`);
    else if (a.generator_key) out.push('its 3D drawing taken off');
  }
  for (const k of ['width_mm', 'depth_mm', 'height_mm'] as const) if ((a[k] ?? null) !== (b[k] ?? null)) out.push(`${k.replace('_mm', '')} ${a[k] ?? 'none'} to ${b[k] ?? 'none'} mm`);
  if ((a.generator_key ?? null) !== (b.generator_key ?? null)) return out;
  const defs = (v: VersionFull) => (v.parameters.length ? v.parameters : getGenerator(v.generator_key ?? '')?.params ?? []);
  for (const p of defs(b)) {
    const q = defs(a).find((x) => x.key === p.key);
    if (!q) continue;
    for (const [f, w] of [['min_value', 'least'], ['max_value', 'most'], ['step', 'step'], ['default_value', 'default']] as const)
      if (String(q[f] ?? '') !== String(p[f] ?? '')) out.push(`${p.label}: ${w} ${q[f] ?? 'none'} to ${p[f] ?? 'none'}`);
  }
  const rowsOf = (v: VersionFull) => ((v.geometry as { module?: { panels?: unknown[] } } | null)?.module?.panels ?? null);
  const ra = rowsOf(a), rb = rowsOf(b);
  if (canonical(ra) !== canonical(rb)) out.push(rb ? `carcass from Nucleus's construction rows (${rb.length} panels)${ra ? `, was ${ra.length}` : ''}` : "carcass from its construction type, not Nucleus's rows");
  const modOf = (v: VersionFull) => (v.geometry as { module?: { kit?: unknown[]; product?: number } } | null)?.module;
  const defOf = (v: VersionFull) => { const m = modOf(v) as Record<string, unknown> | undefined; if (!m) return null; const { panels: _p, kit: _k, drawers: _d, product: _r, build_rows: _b, internals: _i, internal_options: _o, ...rest } = m; return rest; };
  const da0 = defOf(a), db0 = defOf(b);
  if (db0 && canonical(da0) !== canonical(db0)) out.push(`Nucleus's definition${(db0 as { exported?: string }).exported ? ` from the ${(db0 as { exported?: string }).exported} dump` : ''}`);
  const ka = modOf(a)?.kit ?? null, kb = modOf(b)?.kit ?? null, pa = modOf(a)?.product ?? null, pb = modOf(b)?.product ?? null;
  if (canonical(ka) !== canonical(kb)) out.push(kb ? `Nucleus's hardware kit (${kb.length} parts)${ka ? `, was ${ka.length}` : ''}` : "no Nucleus hardware kit");
  if (pa !== pb) out.push(pb != null ? `priced under Nucleus product ${pb}${pa != null ? `, was ${pa}` : ''}` : 'no Nucleus product');
  const da = (modOf(a) as { drawers?: number[] } | undefined)?.drawers ?? null, db = (modOf(b) as { drawers?: number[] } | undefined)?.drawers ?? null;
  if (canonical(da) !== canonical(db)) out.push(db ? `${db.length} Nucleus drawer systems to price its drawers by` : 'no Nucleus drawer systems');
  // its accessories by name: what came off and what went on (a part, a drawer system, a hardware line)
  const accA = new Map(accessoriesOf({ version: a } as StoredItem).map((x) => [x.key, x])), accB = new Map(accessoriesOf({ version: b } as StoredItem).map((x) => [x.key, x]));
  const gone = [...accA.values()].filter((x) => !accB.has(x.key)), come = [...accB.values()].filter((x) => !accA.has(x.key));
  if (gone.length) out.push(`off: ${gone.map((x) => x.name).join(', ')}`);
  if (come.length) out.push(`on: ${come.map((x) => x.name).join(', ')}`);
  const ia = (modOf(a) as { internals?: { section: string; name: string }[] } | undefined)?.internals ?? null, ib = (modOf(b) as { internals?: { section: string; name: string }[] } | undefined)?.internals ?? null;
  if (canonical(ia) !== canonical(ib)) out.push(ib ? `internals from Nucleus: ${ib.map((x) => `${x.section} ${x.name}`).join(', ')}` : 'no Nucleus internals');
  const ba = (modOf(a) as { build_rows?: boolean } | undefined)?.build_rows !== false, bb = (modOf(b) as { build_rows?: boolean } | undefined)?.build_rows !== false;
  if (ba !== bb && rb) out.push(bb ? "built from Nucleus's rows" : "V2's own construction kept (the rows price it)");
  for (const s of b.slots ?? []) {
    const r = (a.slots ?? []).find((x) => x.slot_key === s.slot_key);
    if (!r) continue;
    const key = (o: { finish_code: string; shade_code?: string | null }) => (o.shade_code ? `${shade(o.shade_code)} (${o.finish_code})` : o.finish_code);
    const was = new Set(r.options.map(key)), now = new Set(s.options.map(key));
    const add = [...now].filter((x) => !was.has(x)), rem = [...was].filter((x) => !now.has(x));
    if (add.length) out.push(`${SLOT_WORDS(s)}: offers ${add.join(', ')}`);
    if (rem.length) out.push(`${SLOT_WORDS(s)}: no longer ${rem.join(', ')}`);
    if ((r.default_shade_code ?? null) !== (s.default_shade_code ?? null)) out.push(`${SLOT_WORDS(s)} default: ${shade(r.default_shade_code)} to ${shade(s.default_shade_code)}`);
  }
  return out;
}

/** A bulk edit in a few words, for its title. */
function editWords(e: ItemEdit, shade: (c: string | null | undefined) => string): string[] {
  const out: string[] = [];
  for (const [k, ch] of Object.entries(e.slots ?? {})) {
    const s = k.replace(/_/g, ' ');
    if (ch.add?.length) out.push(`${s} offers ${ch.add.map((x) => (x.shade_code ? shade(x.shade_code) : x.finish_code)).join(', ')}`);
    if (ch.remove?.length) out.push(`${s} stops ${ch.remove.join(', ')}`);
    if (ch.default_shade_code !== undefined) out.push(`${s} defaults to ${shade(ch.default_shade_code)}`);
  }
  for (const [k, ch] of Object.entries(e.params ?? {})) {
    const w = [['min_value', 'least'], ['max_value', 'most'], ['step', 'step'], ['default_value', 'default']].filter(([f]) => (ch as Record<string, unknown>)[f] !== undefined).map(([f, x]) => `${x} ${(ch as Record<string, unknown>)[f] ?? 'none'}`);
    if (w.length) out.push(`${k.replace(/_mm$/, '').replace(/_/g, ' ')} ${w.join(', ')}`);
  }
  return out;
}

/** What a set would do, writing nothing: each item's next version, in words and at its own setting's price on Latest. */
/** A shade card's plan: its new shades as the set's items, the rest passed over with why. */
async function planShades(store: Store, spec: ShadesSpec): Promise<SetPlan> {
  if (!spec.rows?.length) throw new Error('the card has no rows');
  const card = await matchCard(store, spec.rows, spec.source || 'a shade card');
  const add = card.filter((r) => r.state === 'new');
  return {
    kind: 'shades', title: `Add ${add.length} shade${add.length === 1 ? '' : 's'} from ${spec.source || 'a shade card'}`,
    items: add.map((r) => ({ sku_id: r.code!, code: r.code!, name: r.name, category: r.finish!, changes: [[r.vendor, r.shade_no, r.hl_code, r.type].filter(Boolean).join(', ') || 'from the card'], price_before: null, price_after: null })),
    skipped: card.filter((r) => r.state !== 'new').map((r) => ({ code: r.name, why: r.why })), open: [], prices: { moved: 0, up: 0, down: 0 }, card,
  };
}

/** An import's masters: the new ones as given, any V2 holds already passed over. A master's key in the set is its kind
 *  and code, since a finish and a shade may share a code. */
async function planMasters(store: Store, spec: MastersSpec): Promise<SetPlan & { add: NewMaster[]; close: NonNullable<MastersSpec['close']> }> {
  if (!spec.add?.length && !spec.close?.length) throw new Error('no masters to add or close');
  const all = await masters(store);
  const held = new Set(all.map((m) => `${m.kind}:${m.code}`)), seen = new Set<string>();
  const skipped: SetPlan['skipped'] = [];
  const cur = new Map(all.map((m) => [`${m.kind}:${m.code}`, m]));
  const close = (spec.close ?? []).filter((c) => {
    const k = `${c.kind}:${c.code}`, m = cur.get(k);
    if (!m || m.state !== 'live' || seen.has(`close ${k}`)) { skipped.push({ code: k, why: !m ? 'not in V2' : m.state !== 'live' ? `${m.state} already` : 'in the set twice: the first is kept' }); return false; }
    seen.add(`close ${k}`);
    return true;
  });
  const add = (spec.add ?? []).filter((a) => {
    const k = `${a.kind}:${a.code}`;
    if (held.has(k) || seen.has(k)) { skipped.push({ code: k, why: held.has(k) ? 'in V2 already' : 'in the set twice: the first is kept' }); return false; }
    seen.add(k);
    return true;
  });
  const n = new Map<string, number>(), nc = new Map<string, number>();
  for (const a of add) n.set(a.kind, (n.get(a.kind) ?? 0) + 1);
  for (const c of close) nc.set(c.kind, (nc.get(c.kind) ?? 0) + 1);
  const count = (m: Map<string, number>) => [...m].map(([k, v]) => `${v} ${k}${v === 1 ? '' : k === 'hardware' ? '' : 's'}`).join(', ');
  return {
    kind: 'masters', title: [add.length ? `Add ${add.length} masters from ${spec.source || 'an import'} (${[...n].map(([k, v]) => `${v} ${k}`).join(', ')})` : '', close.length ? `${add.length ? 'close' : 'Close'} ${count(nc)} to new designs (${spec.source || 'an import'})` : ''].filter(Boolean).join('; '),
    items: [
      ...add.map((a) => ({ sku_id: `${a.kind}:${a.code}`, code: `${a.kind}:${a.code}`, name: a.data.name, category: a.kind === 'shade' ? String(a.data.finish_code) : a.kind, changes: [a.why ?? spec.source], price_before: null, price_after: null })),
      ...close.map((c) => { const m = cur.get(`${c.kind}:${c.code}`)!; return { sku_id: `${c.kind}:${c.code}`, code: `${c.kind}:${c.code}`, name: m.data.name, category: c.kind === 'shade' ? String(m.data.finish_code) : c.kind, changes: [`closed to new designs: ${c.why ?? spec.source}`], price_before: null, price_after: null }; }),
    ],
    skipped, open: [], prices: { moved: 0, up: 0, down: 0 }, add, close,
  };
}

type Next = { live: StoredItem | null; version: VersionFull; code: string; name: string; category: string; why?: string; withdraw?: boolean; close?: boolean };
async function plan(store: Store, kind: SetKind, spec: BulkSpec | RetireSpec | ItemsSpec | WithdrawSpec | CloseSpec, by: string): Promise<SetPlan & { next: Map<string, Next> }> {
  if (kind === 'shades') return { ...(await planShades(store, spec as unknown as ShadesSpec)), next: new Map() };
  if (kind === 'masters') { const { add: _a, close: _c, ...p } = await planMasters(store, spec as unknown as MastersSpec); return { ...p, next: new Map() }; }
  const latest = await store.latestId();
  if (!latest) throw new Error('no Latest');
  const v = await store.version(latest);
  const items = await store.items(), vocab = await store.vocab();
  const pubs = new Map((await store.live()).map((l) => [l.sku_id, l.version_id]));
  const shadeOf = new Map(vocab.shades.map((s) => [s.code, s]));
  const shade = (c: string | null | undefined) => (c ? shadeOf.get(c)?.name ?? c : 'none');
  const openBy = new Map((await proposals(store, { open: true, lean: true })).map((p) => [p.sku_id, p.id]));
  const next = new Map<string, Next>();
  const skipped: SetPlan['skipped'] = [];
  let title = '', m: SetPlan['master'];

  if (kind === 'withdraw') {
    // live items withdrawn, and any live preset built from one with them
    const s = spec as WithdrawSpec;
    if (!s.skus?.length || !s.why?.trim()) throw new Error('pick the items to withdraw and say why');
    const out = new Set<string>();
    for (const sku of new Set(s.skus)) { const vid = pubs.get(sku); if (!vid) { skipped.push({ code: sku, why: 'not live' }); continue; } out.add(sku); }
    for (let grew = true; grew;) {
      grew = false;
      for (const [sku, vid] of pubs) {
        if (out.has(sku)) continue;
        const it = items.get(`${sku}|${vid}`);
        const parts = ((it?.version.geometry as { preset?: { components?: { sku_id: string }[] } } | null)?.preset?.components ?? []).map((c) => c.sku_id);
        if (parts.some((p) => out.has(p))) { out.add(sku); grew = true; }
      }
    }
    for (const sku of out) {
      const live = items.get(`${sku}|${pubs.get(sku)}`)!;
      const part = !s.skus.includes(sku);
      next.set(sku, { live, version: live.version, code: live.code, name: live.name, category: live.category_code, withdraw: true, why: part ? 'a preset built from an item withdrawn with it' : s.why });
    }
    title = s.title?.trim() || `Withdraw ${out.size} items: ${s.why}`;
  } else if (kind === 'close') {
    // live items closed to new designs, or opened again: a new version each, its design as it is
    const s = spec as CloseSpec;
    if (!s.skus?.length || !s.why?.trim()) throw new Error(`pick the items to ${s.open ? 'open' : 'close'} and say why`);
    for (const sku of new Set(s.skus)) {
      const vid = pubs.get(sku);
      if (!vid) { skipped.push({ code: sku, why: 'not live' }); continue; }
      const live = items.get(`${sku}|${vid}`)!;
      if (!!live.version.closed !== !!s.open) { skipped.push({ code: live.code, why: s.open ? 'not closed' : 'closed already' }); continue; }
      const nv = nextVersion(live, items, store.now(), by);
      const why = s.whys?.[sku] ?? s.why;
      if (s.open) delete nv.closed; else nv.closed = { why, rule: s.rules?.[sku] ?? s.rule ?? null, at: store.now(), by };
      next.set(sku, { live, version: nv, code: live.code, name: live.name, category: live.category_code, close: true, why });
    }
    title = s.title?.trim() || `${s.open ? 'Open' : 'Close'} ${next.size} items ${s.open ? 'to new designs again' : 'to new designs'}: ${s.why}`;
  } else if (kind === 'items') {
    // new items: each a new SKU and its first version; a code already live, or given twice, is passed over
    const s = spec as ItemsSpec;
    if (!s.add?.length) throw new Error('give the new items');
    const liveCodes = new Set((await store.live()).map((l) => l.code)), seen = new Set<string>();
    for (const a of s.add) {
      if (!/^[A-Z0-9][A-Z0-9-]{1,39}$/.test(a.code ?? '')) { skipped.push({ code: a.code, why: 'a code is capitals, digits and dashes (2 to 40)' }); continue; }
      if (liveCodes.has(a.code)) { skipped.push({ code: a.code, why: 'already live: change that one' }); continue; }
      if (seen.has(a.code)) { skipped.push({ code: a.code, why: 'in the set twice: the first is kept' }); continue; }
      if (!a.name?.trim() || !a.category_code || !a.version) { skipped.push({ code: a.code, why: 'a new item needs its name, category and version' }); continue; }
      seen.add(a.code);
      const sku = `sku-${crypto.randomUUID()}`;
      const v = { ...structuredClone(a.version), sku_id: sku, id: `ver-${crypto.randomUUID()}`, version_no: 1, state: 'draft', created_at: store.now(), updated_at: store.now(),
        created_by: by, edited_by: [], published_at: null, submitted_at: null } as VersionFull;
      next.set(sku, { live: null, version: v, code: a.code, name: a.name, category: a.category_code, why: a.why });
    }
    title = s.title?.trim() || `Add ${next.size} items from ${s.source}`;
  } else if (kind === 'bulk') {
    const s = spec as BulkSpec;
    if (s.where && (s.where.has || s.where.category)) {
      // every live item that has the accessory and is in the category, as the set's items
      const { live } = await store.liveItems();
      const cat = s.where.category, has = s.where.has == null ? null : new Set([s.where.has].flat());
      const hit = live.filter((it) => !/^HLS-/.test(it.code) && (!cat || it.category_code === cat || it.category_code.startsWith(`${cat}.`)) && (!has || accessoriesOf(it).some((a) => has.has(a.key))));
      s.skus = [...new Set([...(s.skus ?? []), ...hit.map((it) => it.sku_id)])];
    }
    if (!s.skus?.length) throw new Error(s.where ? 'no live item matches' : 'pick the items to change');
    const one = s.edit ?? {};
    // an accessories edit's keys read once, before any item: an unknown one stops the whole set
    const accOf = new Map<ItemEdit, ResolvedEdit>();
    for (const e of [one, ...Object.values(s.edits ?? {})]) if (e.accessories) accOf.set(e, await resolveEdit(store, e.accessories));
    const words = s.edits ? [s.title?.trim() || 'a change of its own on each item'] : [...editWords(one, shade), ...(accOf.has(one) ? accessoryWords(accOf.get(one)!) : [])];
    if (!words.length) throw new Error('say what changes');
    // a name nobody knows stops the whole set, not item by item
    for (const ch of [one, ...Object.values(s.edits ?? {})].flatMap((e) => Object.values(e.slots ?? {}))) {
      for (const x of ch.add ?? []) if (!vocab.finishes.some((f) => f.code === x.finish_code)) throw new Error(`no finish ${x.finish_code}`);
      if (ch.default_shade_code && !shadeOf.has(ch.default_shade_code)) throw new Error(`no shade ${ch.default_shade_code}`);
    }
    for (const sku of new Set(s.skus)) {
      const vid = pubs.get(sku);
      if (!vid) { skipped.push({ code: items.get([...items.keys()].find((k) => k.startsWith(`${sku}|`)) ?? '')?.code ?? sku, why: 'not live' }); continue; }
      const live = items.get(`${sku}|${vid}`)!;
      const nv = nextVersion(live, items, store.now(), by);
      const e = s.edits?.[sku] ?? one;
      try { applyEdit(nv, e, vocab, live.code, { lenient: true, acc: accOf.get(e) }); } catch (x) { skipped.push({ code: live.code, why: (x as Error).message }); continue; }
      if (!changed(live.version as VersionFull, nv)) { skipped.push({ code: live.code, why: 'already so, or it has no such slot, setting or accessory' }); continue; }
      next.set(sku, { live, version: nv, code: live.code, name: live.name, category: live.category_code });
    }
    title = `${words.join('; ')}`;
  } else {
    const s = spec as RetireSpec;
    if (s.kind !== 'shade' && s.kind !== 'finish') throw new Error('a shade or a finish is retired');
    const to = s.state ?? 'closed';
    if (to !== 'closed' && to !== 'discontinued') throw new Error('a retired master is closed or discontinued');
    const cur = await master(store, s.kind, s.code);
    if (!cur) throw new Error(`no ${s.kind} ${s.code}`);
    if (cur.state === to || cur.state === 'discontinued') throw new Error(`${s.kind} ${s.code} is ${cur.state} already`);
    if (s.replacement === s.code) throw new Error('its replacement is another one');
    const rep = await master(store, s.kind, s.replacement);
    if (!rep || rep.state !== 'live') throw new Error(`the replacement must be a live ${s.kind}: ${s.replacement} is ${rep ? rep.state : 'not one'}`);
    const finishOfShade = (c: string | null | undefined) => (c ? shadeOf.get(c)?.finish_code ?? null : null);
    let needs = 0;
    const counts = new Map<string, number>();
    if (s.default_shade) {
      const d = await master(store, 'shade', s.default_shade);
      if (!d || d.state !== 'live' || d.data.finish_code !== s.replacement) throw new Error(`the default shade in its place must be a live ${s.replacement} shade: ${s.default_shade} is not`);
    }
    for (const [sku, vid] of pubs) {
      const live = items.get(`${sku}|${vid}`);
      if (!live) continue;
      const nv = nextVersion(live, items, store.now(), by);
      let hit = false;
      for (const sl of nv.slots ?? []) {
        if (s.kind === 'shade') {
          if (sl.default_shade_code === s.code) { sl.default_shade_code = s.replacement; hit = true; }
          if (sl.options.some((o) => o.shade_code === s.code)) {
            const fin = rep.data.finish_code!, seen = new Set<string>();
            sl.options = sl.options.map((o) => (o.shade_code === s.code ? { ...o, finish_code: fin, shade_code: s.replacement } : o))
              .filter((o) => { const k = `${o.finish_code}|${o.shade_code ?? ''}`; if (seen.has(k)) return false; seen.add(k); return true; });
            hit = true;
          }
        } else {
          if (sl.options.some((o) => o.finish_code === s.code)) {
            sl.options = sl.options.filter((o) => o.finish_code !== s.code);
            if (!sl.options.some((o) => o.finish_code === s.replacement)) sl.options.push({ finish_code: s.replacement, shade_code: null });
            hit = true;
          }
          if (finishOfShade(sl.default_shade_code) === s.code) {
            hit = true;
            if (s.default_shade) sl.default_shade_code = s.default_shade; else needs++;
          }
        }
      }
      if (hit) next.set(sku, { live, version: nv, code: live.code, name: live.name, category: live.category_code });
    }
    // the replacement's shade most items already default to, to offer as the one in place of a retired finish's default
    let suggest: string | null = null;
    if (s.kind === 'finish') {
      for (const [sku, vid] of pubs) for (const sl of items.get(`${sku}|${vid}`)?.version.slots ?? []) if (finishOfShade(sl.default_shade_code) === s.replacement) counts.set(sl.default_shade_code!, (counts.get(sl.default_shade_code!) ?? 0) + 1);
      suggest = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? vocab.shades.find((x) => x.finish_code === s.replacement)?.code ?? null;
    }
    const nameOf = (x: { code: string; data: { name: string } }) => (s.kind === 'shade' ? `${x.data.name} (${x.code})` : x.data.name);
    m = { kind: s.kind, code: s.code, name: cur.data.name, state: cur.state, to, replacement: s.replacement, replacement_name: rep.data.name, needs_default: needs, suggest_default: suggest };
    title = `${to === 'closed' ? 'Close' : 'Discontinue'} ${s.kind} ${nameOf(cur)}, replaced by ${nameOf(rep)}`;
  }

  // each item at its own setting, on Latest, before and after
  const cat = await catalogue(store);
  const price = async (it: StoredItem) => { try { return (await configure(it, {}, cat.ctx(v))).boq.price; } catch { return null; } };
  const planned: PlannedItem[] = [];
  let moved = 0, up = 0, down = 0;
  for (const [sku, x] of next) {
    if (x.withdraw) { planned.push({ sku_id: sku, code: x.code, name: x.name, category: x.category, changes: [`withdrawn: ${x.why}`], price_before: await price(x.live!), price_after: null }); continue; }
    const before = x.live ? await price(x.live) : null;
    const after = await price(x.live ? { ...x.live, version: x.version } : { sku_id: sku, version_id: x.version.id, code: x.code, name: x.name, category_code: x.category, version: x.version, hash: '' });
    if (x.live && before !== after) { moved++; if ((after ?? 0) > (before ?? 0)) up++; else down++; }
    planned.push({ sku_id: sku, code: x.code, name: x.name, category: x.category, changes: x.close ? [`${x.version.closed ? 'closed to new designs' : 'open to new designs again'}: ${x.why}`] : x.live ? describe(x.live.version, x.version, shade) : [`new${x.why ? `: ${x.why}` : ''}`], price_before: before, price_after: after });
  }
  planned.sort((a, b) => a.code.localeCompare(b.code));
  return {
    kind, title: `${title} (${planned.length} item${planned.length === 1 ? '' : 's'})`, items: planned, skipped,
    open: planned.filter((p) => openBy.has(p.sku_id)).map((p) => ({ code: p.code, proposal: openBy.get(p.sku_id)! })),
    prices: { moved, up, down }, ...(m ? { master: m } : {}), next,
  };
}

/** What a set would do: nothing is written. */
export async function previewSet(store: Store, kind: SetKind, spec: BulkSpec | RetireSpec | ShadesSpec | MastersSpec | ItemsSpec | WithdrawSpec | CloseSpec, who: Who): Promise<SetPlan> {
  const { next: _n, ...p } = await plan(store, kind, spec as BulkSpec, who.by);
  return p;
}

/** The set, proposed: each item's next version is a proposal of it, waiting for the set's check. One change in Activity. */
export async function proposeSet(store: Store, kind: SetKind, spec: BulkSpec | RetireSpec | ShadesSpec | MastersSpec | ItemsSpec | WithdrawSpec | CloseSpec, who: Who & { reason?: string }) {
  if (kind === 'shades') return proposeShades(store, spec as ShadesSpec, who);
  if (kind === 'masters') return proposeMasters(store, spec as MastersSpec, who);
  const p = await plan(store, kind, spec as BulkSpec, who.by);
  if (!p.next.size) throw new Error(`nothing would change${p.skipped.length ? `: ${p.skipped.slice(0, 3).map((s) => `${s.code} ${s.why}`).join('; ')}` : ''}`);
  if (p.master?.needs_default) throw new Error(`${p.master.needs_default} slot${p.master.needs_default === 1 ? ' has' : 's have'} a ${p.master.code} shade as default: say which ${p.master.replacement} shade takes its place`);
  const from = Object.fromEntries([...p.next].map(([sku, x]) => [sku, x.live?.version_id ?? null]));
  return store.db.transaction(async (tx) => {
    const id = (await tx.query<{ id: number }>(`insert into change_set (kind, title, spec, state, made_by, made_at, reason) values ($1,$2,$3::jsonb,'draft',$4,$5,$6) returning id`,
      [kind, p.title, JSON.stringify({ ...spec, from, plan: p.items, skipped: p.skipped, ...(p.master ? { master: p.master } : {}) }), who.by, store.now(), who.reason ?? null])).rows[0].id;
    for (const [sku, x] of p.next) {
      if (x.withdraw) continue;
      await tx.query(`insert into item (sku_id, version_id, code, name, category_code, data, hash, source, at) values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9)`,
        [sku, x.version.id, x.code, x.name, x.category, JSON.stringify(x.version), sha256(x.version), who.by, store.now()]);
      await tx.query(`insert into proposal (kind, sku_id, version_id, code, state, made_by, made_at, reason, from_code, set_id) values ('item',$1,$2,$3,'draft',$4,$5,$6,$7,$8)`,
        [sku, x.version.id, x.code, who.by, store.now(), `change set #${id}`, x.live ? x.code : null, id]);
    }
    await store.log(tx, { who: who.by, action: 'set.propose', subject: `change set #${id}`, after: { set: id, kind, items: p.next.size, title: p.title, skipped: p.skipped.length }, reason: who.reason, evidence: who.evidence });
    return { set: id, items: p.next.size, skipped: p.skipped, title: p.title };
  });
}

/** Every item of the set checked on its own against Latest, as any item is; the set keeps the count and what fails. */
export async function checkSet(store: Store, id: number, who: Who) {
  const s = await changeSet(store, id);
  if (!['draft', 'checked'].includes(s.state)) throw new Error(`change set ${id} is ${s.state}`);
  if (addsMasters(s.kind)) return checkShades(store, s, who);
  if (asIs(s.kind)) {
    const pubs = new Map((await store.live()).map((l) => [l.sku_id, l.version_id]));
    const gone = Object.entries(s.spec.from).filter(([sku, vid]) => pubs.get(sku) !== vid);
    const res: SetCheck = { against: (await store.latestId())!, at: store.now(), ms: 0, items: Object.keys(s.spec.from).length, pass: Object.keys(s.spec.from).length - gone.length, no_worse: 0,
      fail: gone.map(([sku]) => ({ code: s.spec.plan.find((p) => p.sku_id === sku)?.code ?? sku, sku_id: sku, stops: ['changed or withdrawn since the set was made'], before: false, no_worse: false, new: [] })) };
    await store.db.transaction(async (tx) => {
      // a closed item's design is its live one's: checked as unchanged since
      if (s.kind === 'close') await tx.query(`update proposal set state = 'checked', checked_at = $2 where set_id = $1 and state in ('draft', 'checked')`, [id, store.now()]);
      await tx.query(`update change_set set state = 'checked', check_result = $2::jsonb, checked_at = $3 where id = $1`, [id, JSON.stringify(res), store.now()]);
      await store.log(tx, { who: who.by, action: 'set.check', version: res.against, subject: `change set #${id}`, after: { set: id, pass: res.pass, fail: res.fail.length, ms: 0 } });
    });
    return res;
  }
  const t0 = performance.now();
  const latest = (await store.latestId())!;
  const items = await store.items();
  const members = (await setMembers(store, id)).filter((m) => ['draft', 'checked'].includes(m.state));
  const res: SetCheck = { against: latest, at: store.now(), ms: 0, items: members.length, pass: 0, no_worse: 0, fail: [] };
  const results: [number, ItemCheckResult][] = [];
  for (const m of members) {
    const r = await againstLive(store, await checkItem(store, items.get(`${m.sku_id}|${m.version_id}`)!), items.get(`${m.sku_id}|${s.spec.from[m.sku_id]}`));
    results.push([m.id, r]);
    if (r.ok) { res.pass++; continue; }
    if (r.no_worse?.ok) res.no_worse++;
    res.fail.push({ code: m.code, sku_id: m.sku_id, stops: r.stops.slice(0, 4), before: !!r.no_worse?.live_stops.length, no_worse: !!r.no_worse?.ok, new: r.no_worse?.new ?? r.stops.slice(0, 4) });
  }
  res.ms = Math.round(performance.now() - t0);
  await store.db.transaction(async (tx) => {
    for (const [pid, r] of results) await tx.query(`update proposal set state = 'checked', check_result = $2::jsonb, checked_at = $3 where id = $1`, [pid, JSON.stringify(r), store.now()]);
    await tx.query(`update change_set set state = 'checked', check_result = $2::jsonb, checked_at = $3 where id = $1`, [id, JSON.stringify(res), store.now()]);
    await store.log(tx, { who: who.by, action: 'set.check', version: latest, subject: `change set #${id}`, after: { set: id, pass: res.pass, fail: res.fail.length, ms: res.ms } });
  });
  return res;
}

/** A person's yes to the whole set, on its check against the Latest of now. A bulk set leaves out what fails; a retire
 *  set needs every item to pass, since its master closes only when nothing live uses it. */
export async function approveSet(store: Store, id: number, who: Who) {
  notAgent(who, 'approve a change set');
  const s = await changeSet(store, id);
  if (s.state !== 'checked' || !s.check_result) throw new Error(`change set ${id} is ${s.state}: check it first`);
  if (s.check_result.against !== (await store.latestId())) throw new Error(`change set ${id} was checked against ${s.check_result.against}, and Latest has changed: check it again`);
  if (addsMasters(s.kind) || asIs(s.kind)) {
    if (asIs(s.kind) && s.check_result.fail.length) throw new Error(`${s.check_result.fail.length} item${s.check_result.fail.length === 1 ? ' has' : 's have'} changed since the set was made: refuse it and make it again`);
    if (!s.check_result.pass) throw new Error(`no ${s.kind === 'shades' ? 'shade' : s.kind === 'close' ? 'item' : 'master'} of change set ${id} can be ${s.kind === 'close' ? 'closed' : 'added'}`);
    await store.db.transaction(async (tx) => {
      if (s.kind === 'close') await tx.query(`update proposal set state = 'approved', approved_by = $2, approved_at = $3 where set_id = $1 and state = 'checked'`, [id, who.by, store.now()]);
      await tx.query(`update change_set set state = 'approved', approved_by = $2, approved_at = $3 where id = $1`, [id, who.by, store.now()]);
      await store.log(tx, { who: who.by, action: 'set.approve', subject: `change set #${id}`, after: { set: id, approved: s.check_result!.pass, left_out: s.check_result!.fail.map((f) => f.code) }, reason: who.reason });
    });
    return { approved: s.check_result.pass, left_out: s.check_result.fail.map((f) => f.code) };
  }
  const worse = s.check_result.fail.filter((f) => !f.no_worse);
  if (!s.check_result.pass && !s.check_result.no_worse) throw new Error(`no item of change set ${id} passes its check or is no worse than today`);
  if (s.kind === 'retire' && worse.length) throw new Error(`${worse.length} item${worse.length === 1 ? ' is' : 's are'} made worse (${worse.slice(0, 3).map((f) => f.code).join(', ')}): a retire goes whole, so fix them first or refuse it`);
  const members = (await setMembers(store, id)).filter((m) => m.state === 'checked');
  const pass = members.filter((m) => goesLive(m.check_result)), out = members.filter((m) => !goesLive(m.check_result));
  await store.db.transaction(async (tx) => {
    for (const m of pass) await tx.query(`update proposal set state = 'approved', approved_by = $2, approved_at = $3 where id = $1`, [m.id, who.by, store.now()]);
    for (const m of out) await tx.query(`update proposal set state = 'refused', refused_why = $2 where id = $1`, [m.id, `left out of change set #${id}: the change makes it worse`]);
    await tx.query(`update change_set set state = 'approved', approved_by = $2, approved_at = $3 where id = $1`, [id, who.by, store.now()]);
    await store.log(tx, { who: who.by, action: 'set.approve', subject: `change set #${id}`, after: { set: id, approved: pass.length, left_out: out.map((m) => m.code) }, reason: who.reason });
  });
  return { approved: pass.length, left_out: out.map((m) => m.code) };
}

/** Refused by an approver, or withdrawn by its maker: every item of it with it. */
export async function refuseSet(store: Store, id: number, who: Who & { why: string }) {
  const s = await changeSet(store, id);
  if (!['draft', 'checked', 'approved'].includes(s.state)) throw new Error(`change set ${id} is ${s.state}`);
  if (who.by.startsWith('agent:') && s.made_by !== who.by) throw new Error(`${who.by} may withdraw only its own change sets`);
  await store.db.transaction(async (tx) => {
    await tx.query(`update proposal set state = 'refused', refused_why = $2 where set_id = $1 and state in ('draft', 'checked', 'approved')`, [id, who.why]);
    await tx.query(`update change_set set state = 'refused', refused_why = $2 where id = $1`, [id, who.why]);
    await store.log(tx, { who: who.by, action: 'set.refuse', subject: `change set #${id}`, before: { state: s.state }, after: { set: id, state: 'refused' }, reason: who.why });
  });
}

/** The approved items go live together from Latest, with a retired master closed in the same transaction: one snapshot,
 *  one event, one change. */
export async function publishSet(store: Store, id: number, who: Who) {
  notAgent(who, 'publish a change set');
  const s = await changeSet(store, id);
  if (s.state !== 'approved') throw new Error(`change set ${id} is ${s.state}: only an approved set is published`);
  if (addsMasters(s.kind)) return publishShades(store, s, who);
  if (s.check_result!.against !== (await store.latestId())) throw new Error(`Latest has changed since change set ${id} was checked: check and approve it again`);
  if (s.kind === 'withdraw') {
    // every item of it out of Latest together: one snapshot, one event, one change, put back as one
    const pubs = new Map((await store.live()).map((l) => [l.sku_id, l.version_id]));
    const from = s.spec.from as Record<string, string>;
    const moved = Object.entries(from).filter(([sku, vid]) => pubs.get(sku) !== vid);
    if (moved.length) throw new Error(`${moved.length} items have changed since the set was made: refuse it and make it again`);
    const drops = Object.keys(from).map((sku) => ({ sku_id: sku, code: s.spec.plan.find((p) => p.sku_id === sku)?.code ?? sku }));
    let event = 0, change = 0;
    const done = await moveMany(store, {
      moves: [], drops, who,
      write: async (tx, x) => {
        await tx.query(`update change_set set state = 'published', published_at = $2 where id = $1`, [id, store.now()]);
        event = (await tx.query<{ id: number }>(`insert into outbox (at, kind, payload) values ($1, 'set.published', $2::jsonb) returning id`, [store.now(), JSON.stringify({
          set: id, kind: s.kind, title: s.title, price_version: x.latest, snapshot: x.snapshot, diff: x.diff, items: drops.map((d) => ({ code: d.code, sku_id: d.sku_id, version_id: null, replaces: x.prev.get(d.sku_id) })),
        })])).rows[0].id;
        change = await store.log(tx, { who: who.by, action: 'set.publish', version: x.latest, subject: `change set #${id}`, before: { versions: from },
          after: { set: id, versions: Object.fromEntries(drops.map((d) => [d.sku_id, null])), snapshot: x.snapshot, event, master: null }, reason: who.reason ?? s.reason ?? s.title });
      },
    });
    return { set: id, items: drops.length, event, change, snapshot: done.snapshot, cost_rows: done.cost_rows };
  }
  const items = await store.items();
  const members = (await setMembers(store, id)).filter((m) => m.state === 'approved');
  const pubs = new Map((await store.live()).map((l) => [l.sku_id, l.version_id]));
  const moved = members.filter((m) => (pubs.get(m.sku_id) ?? null) !== (s.spec.from[m.sku_id] ?? null));
  if (moved.length) throw new Error(`${moved.length} item${moved.length === 1 ? ' has' : 's have'} changed since the set was made (${moved.slice(0, 4).map((m) => m.code).join(', ')}): refuse it and make it again`);
  let retire: { kind: 'shade' | 'finish'; code: string; to: 'closed' | 'discontinued'; cur: NonNullable<Awaited<ReturnType<typeof master>>> } | null = null;
  if (s.kind === 'retire') {
    const r = s.spec as RetireSpec & ChangeSet['spec'];
    const cur = await master(store, r.kind, r.code);
    if (!cur || cur.state === (r.state ?? 'closed')) throw new Error(`${r.kind} ${r.code} has changed since the set was made`);
    // nothing outside the set uses it, once the set's items are live
    const mine = new Set(members.map((m) => m.code));
    const others = (await usesOfMaster(store, r.kind, r.code)).filter((c) => !mine.has(c));
    if (others.length) throw new Error(`${others.length} other live item${others.length === 1 ? ' uses' : 's use'} ${r.kind} ${r.code} since the set was made (${others.slice(0, 4).join(', ')}): refuse it and make it again`);
    retire = { kind: r.kind, code: r.code, to: r.state ?? 'closed', cur };
  }
  const vocab = retire?.to === 'discontinued' ? await vocabWith(store, retire.kind, retire.code, { data: retire.cur.data, state: 'discontinued' }) : undefined;
  const moves = members.map((m) => ({ sku_id: m.sku_id, code: m.code, to: items.get(`${m.sku_id}|${m.version_id}`)! }));
  let event = 0, change = 0;
  const done = await moveMany(store, {
    moves, vocab, who,
    write: async (tx, x) => {
      await tx.query(`update proposal set state = 'published', published_at = $2 where set_id = $1 and state = 'approved'`, [id, store.now()]);
      await tx.query(`update change_set set state = 'published', published_at = $2 where id = $1`, [id, store.now()]);
      const m = retire && await writeMaster(store, tx, { kind: retire.kind, code: retire.code, cur: retire.cur, data: retire.cur.data, state: retire.to },
        { by: who.by, reason: `retired by change set #${id}`, source: `change set #${id}: ${s.title}` });
      const masterNote = retire && m ? { kind: retire.kind, code: retire.code, row: m.row, before_row: retire.cur.id, change: m.change, state: retire.to } : null;
      event = (await tx.query<{ id: number }>(`insert into outbox (at, kind, payload) values ($1, 'set.published', $2::jsonb) returning id`, [store.now(), JSON.stringify({
        set: id, kind: s.kind, title: s.title, price_version: x.latest, snapshot: x.snapshot, diff: x.diff,
        items: moves.map((mv) => ({ code: mv.code, sku_id: mv.sku_id, version_id: mv.to.version_id, replaces: x.prev.get(mv.sku_id) })), ...(masterNote ? { master: masterNote } : {}),
      })])).rows[0].id;
      change = await store.log(tx, {
        who: who.by, action: 'set.publish', version: x.latest, subject: `change set #${id}`,
        before: { versions: Object.fromEntries(x.prev) }, after: { set: id, versions: Object.fromEntries(moves.map((mv) => [mv.sku_id, mv.to.version_id])), snapshot: x.snapshot, event, master: masterNote },
        reason: who.reason ?? s.reason ?? s.title,
      });
    },
  });
  return { set: id, items: moves.length, event, change, snapshot: done.snapshot, cost_rows: done.cost_rows };
}

/** The undo of a set's publish: every item's version before goes live again (each checked first, as any item brought
 *  back is), and a retired master is put back as it was, in one snapshot and one change. */
export async function unpublishSet(store: Store, changeId: number, who: Who & { undoes: number }) {
  const c = await store.change(changeId);
  if ((c.after as { masters?: unknown }).masters) return unpublishShades(store, c, who);
  const after = c.after as { set: number; versions: Record<string, string>; master: { kind: 'shade' | 'finish'; code: string; row: number; before_row: number; change: number; state: string } | null };
  const before = c.before as { versions: Record<string, string | null> };
  const items = await store.items();
  const pubs = new Map((await store.live()).map((l) => [l.sku_id, l.version_id]));
  const moved = Object.entries(after.versions).filter(([sku, vid]) => (pubs.get(sku) ?? null) !== (vid ?? null));
  if (moved.length) throw new Error(`${moved.length} item${moved.length === 1 ? ' has' : 's have'} changed since (${moved.slice(0, 4).map(([sku]) => items.get(`${sku}|${after.versions[sku]}`)?.code ?? sku).join(', ')}): undo the later change first`);
  const moves = Object.entries(before.versions).filter(([, vid]) => vid).map(([sku, vid]) => ({ sku_id: sku, code: items.get(`${sku}|${vid}`)!.code, to: items.get(`${sku}|${vid}`)! }));
  // an item the set added is withdrawn again
  const drops = Object.entries(before.versions).filter(([, vid]) => !vid).map(([sku]) => ({ sku_id: sku, code: items.get(`${sku}|${after.versions[sku]}`)?.code ?? sku }));
  // as any version going live: it passes, or it is no worse than the version live now
  const failing: string[] = [];
  // an item a set withdrew, closed or opened goes back exactly as it was live; any other is checked first
  const kind = (await changeSet(store, after.set)).kind;
  for (const m of moves) if (kind !== 'close' && after.versions[m.sku_id] != null && !goesLive(await againstLive(store, await checkItem(store, m.to), items.get(`${m.sku_id}|${after.versions[m.sku_id]}`)))) failing.push(m.code);
  if (failing.length) throw new Error(`${failing.length} item${failing.length === 1 ? "'s" : "s'"} version before is worse than the one live now (${failing.slice(0, 4).join(', ')}): change ${failing.length === 1 ? 'it' : 'them'} instead`);
  let back: { kind: 'shade' | 'finish'; code: string; row: { id: number; data: Record<string, unknown>; state: string } } | null = null;
  if (after.master) {
    const cur = await master(store, after.master.kind, after.master.code);
    if (cur?.id !== after.master.row) throw new Error(`${after.master.kind} ${after.master.code} has changed since: undo the later change first`);
    const row = (await store.db.query<{ id: number; data: Record<string, unknown>; state: string }>(`select id, data, state from master_row where id = $1`, [after.master.before_row])).rows[0];
    back = { kind: after.master.kind, code: after.master.code, row };
  }
  const vocab = back ? await vocabWith(store, back.kind, back.code, { data: back.row.data as never, state: back.row.state as never }) : undefined;
  let event = 0;
  await moveMany(store, {
    moves, drops, vocab, who,
    write: async (tx, x) => {
      await tx.query(`update change_set set state = 'undone' where id = $1`, [after.set]);
      if (back) {
        await tx.query(`update master_current set row_id = $3 where kind = $1 and code = $2`, [back.kind, back.code, back.row.id]);
        await store.log(tx, { who: who.by, action: `master.${back.row.state === 'live' ? 'open' : back.row.state === 'closed' ? 'close' : 'discontinue'}`, subject: `${back.kind} ${back.code}`,
          before: { row: after.master!.row, state: after.master!.state }, after: { row: back.row.id, state: back.row.state }, reason: who.reason, undoes: after.master!.change });
      }
      event = (await tx.query<{ id: number }>(`insert into outbox (at, kind, payload) values ($1, 'set.undone', $2::jsonb) returning id`, [store.now(), JSON.stringify({
        set: after.set, price_version: x.latest, snapshot: x.snapshot, diff: x.diff, items: [...moves.map((m) => ({ code: m.code, sku_id: m.sku_id, version_id: m.to.version_id as string | null })), ...drops.map((d) => ({ code: d.code, sku_id: d.sku_id, version_id: null }))],
      })])).rows[0].id;
      await store.log(tx, { who: who.by, action: 'set.unpublish', version: x.latest, subject: c.subject, before: { versions: after.versions }, after: { set: after.set, versions: before.versions, snapshot: x.snapshot, event }, reason: who.reason, undoes: who.undoes });
    },
  });
  return `${c.subject}: ${moves.length} item${moves.length === 1 ? ' is' : 's are'} back on the version before${drops.length ? `, ${drops.length} new item${drops.length === 1 ? '' : 's'} withdrawn` : ''}${back ? `, and ${back.kind} ${back.code} is ${back.row.state} again` : ''}`;
}

/** The undo of a set's proposal (it is withdrawn) or of its approval (it is back to checked, with what it left out). */
export async function undoSetStep(store: Store, changeId: number, who: Who & { undoes: number }) {
  const c = await store.change(changeId);
  const id = (c.after as { set: number }).set;
  const s = await changeSet(store, id);
  if (c.action === 'set.propose') {
    if (!['draft', 'checked', 'approved'].includes(s.state)) throw new Error(`change set ${id} is ${s.state}${s.state === 'published' ? ': undo its publish instead' : ''}`);
    await refuseSet(store, id, { by: who.by, why: `withdrawn (undo of #${changeId})` });
    return `change set ${id} withdrawn`;
  }
  if (s.state !== 'approved') throw new Error(`change set ${id} is ${s.state}${s.state === 'published' ? ': undo its publish instead' : ''}`);
  await store.db.transaction(async (tx) => {
    await tx.query(`update proposal set state = 'checked', approved_by = null, approved_at = null, refused_why = null where set_id = $1 and (state = 'approved' or (state = 'refused' and refused_why like 'left out of change set%'))`, [id]);
    await tx.query(`update change_set set state = 'checked', approved_by = null, approved_at = null where id = $1`, [id]);
    await store.log(tx, { who: who.by, action: 'set.unapprove', subject: c.subject, before: { state: 'approved' }, after: { set: id, state: 'checked' }, reason: who.reason, undoes: who.undoes });
  });
  return `change set ${id} is back to checked`;
}

// --- a shade card: its new shades, as one set

const SHADE_CODE = /^[a-z0-9][a-z0-9._-]{0,79}$/;

async function proposeShades(store: Store, spec: ShadesSpec, who: Who & { reason?: string }) {
  const p = await planShades(store, spec);
  if (!p.items.length) throw new Error(`no new shade on the card${p.skipped.length ? `: ${p.skipped.length} known or passed over` : ''}`);
  const add = p.card!.filter((r) => r.state === 'new').map((r) => ({ code: r.code!, data: r.data! }));
  return store.db.transaction(async (tx) => {
    const id = (await tx.query<{ id: number }>(`insert into change_set (kind, title, spec, state, made_by, made_at, reason) values ('shades',$1,$2::jsonb,'draft',$3,$4,$5) returning id`,
      [p.title, JSON.stringify({ source: spec.source, from: {}, plan: p.items, skipped: p.skipped, add }), who.by, store.now(), who.reason ?? null])).rows[0].id;
    await store.log(tx, { who: who.by, action: 'set.propose', subject: `change set #${id}`, after: { set: id, kind: 'shades', items: add.length, title: p.title, skipped: p.skipped.length }, reason: who.reason, evidence: who.evidence ?? spec.source });
    return { set: id, items: add.length, skipped: p.skipped, title: p.title };
  });
}

async function proposeMasters(store: Store, spec: MastersSpec, who: Who & { reason?: string }) {
  const p = await planMasters(store, spec);
  if (!p.items.length) throw new Error(`no master to add or close${p.skipped.length ? `: ${p.skipped.length} passed over` : ''}`);
  const add = p.add.map((a) => ({ kind: a.kind, code: a.code, data: a.data })), close = p.close;
  return store.db.transaction(async (tx) => {
    const id = (await tx.query<{ id: number }>(`insert into change_set (kind, title, spec, state, made_by, made_at, reason) values ('masters',$1,$2::jsonb,'draft',$3,$4,$5) returning id`,
      [p.title, JSON.stringify({ source: spec.source, from: {}, plan: p.items, skipped: p.skipped, add, ...(close.length ? { close } : {}) }), who.by, store.now(), who.reason ?? null])).rows[0].id;
    await store.log(tx, { who: who.by, action: 'set.propose', subject: `change set #${id}`, after: { set: id, kind: 'masters', items: add.length + close.length, title: p.title, skipped: p.skipped.length }, reason: who.reason, evidence: who.evidence ?? spec.source });
    return { set: id, items: add.length + close.length, skipped: p.skipped, title: p.title };
  });
}

/** Each new master checked as it would be one by one: a code free and well formed, a name; a shade's finish live or
 *  added in the same set; a hardware model's make live or added with it. A shade card's set holds shades only. */
async function checkShades(store: Store, s: ChangeSet, who: Who) {
  const t0 = performance.now();
  const all = await masters(store);
  const held = new Set(all.map((m) => `${m.kind}:${m.code}`));
  const add = s.spec.add ?? [];
  const kindOf = (a: { kind?: MasterKind }) => a.kind ?? 'shade';
  const usable = (k: MasterKind) => new Set([...all.filter((m) => m.kind === k && m.state === 'live').map((m) => m.code), ...add.filter((a) => kindOf(a) === k).map((a) => a.code)]);
  const finishes = usable('finish'), makes = usable('hardware');
  const seen = new Set<string>();
  const close = s.spec.close ?? [];
  const res: SetCheck = { against: (await store.latestId())!, at: store.now(), ms: 0, items: add.length + close.length, pass: 0, no_worse: 0, fail: [] };
  // a master closed: still live, and no live item uses it (one that does is retired with its replacement instead)
  const state = new Map(all.map((m) => [`${m.kind}:${m.code}`, m.state]));
  for (const c of close) {
    const k = `${c.kind}:${c.code}`, used = state.get(k) === 'live' ? await usesOfMaster(store, c.kind, c.code) : [];
    const why = state.get(k) !== 'live' ? `${c.code} is ${state.get(k) ?? 'not in V2'} now` : used.length ? `${used.length} live item${used.length === 1 ? ' uses' : 's use'} it (${used.slice(0, 3).join(', ')}): retire it with its replacement instead` : null;
    if (why) res.fail.push({ code: `close ${k}`, sku_id: k, stops: [why], before: false, no_worse: false, new: [why] }); else res.pass++;
  }
  for (const a of add) {
    const k = kindOf(a), key = s.kind === 'masters' ? `${k}:${a.code}` : a.code;
    const why = !SHADE_CODE.test(a.code) ? `${a.code} is not a master code` : held.has(`${k}:${a.code}`) ? `${a.code} is in V2 already` : seen.has(key) ? `${a.code} is in the set twice`
      : !a.data.name?.trim() ? 'no name'
      : k === 'shade' && !finishes.has(String(a.data.finish_code)) ? `${a.data.finish_code} is not a live finish`
      : k === 'hardware' && a.data.make && !makes.has(String(a.data.make)) ? `${a.data.make} is not a hardware make` : null;
    seen.add(key);
    if (why) res.fail.push({ code: key, sku_id: key, stops: [why], before: false, no_worse: false, new: [why] }); else res.pass++;
  }
  res.ms = Math.round(performance.now() - t0);
  await store.db.transaction(async (tx) => {
    await tx.query(`update change_set set state = 'checked', check_result = $2::jsonb, checked_at = $3 where id = $1`, [s.id, JSON.stringify(res), store.now()]);
    await store.log(tx, { who: who.by, action: 'set.check', subject: `change set #${s.id}`, after: { set: s.id, pass: res.pass, fail: res.fail.length, ms: res.ms } });
  });
  return res;
}

/** The approved shades added in one transaction: their rows and pointers, Latest's new snapshot (its vocabulary has
 *  them), one event and one change. */
async function publishShades(store: Store, s: ChangeSet, who: Who) {
  notAgent(who, 'publish a change set');
  const out = new Set(s.check_result!.fail.map((f) => f.code));
  const all = await masters(store);
  const held = new Set(all.map((m) => `${m.kind}:${m.code}`));
  const add = (s.spec.add ?? []).map((a) => ({ ...a, kind: a.kind ?? 'shade' as MasterKind })).filter((a) => !out.has(s.kind === 'masters' ? `${a.kind}:${a.code}` : a.code));
  const taken = add.filter((a) => held.has(`${a.kind}:${a.code}`));
  if (taken.length) throw new Error(`${taken.length} of its masters are in V2 since it was checked (${taken.slice(0, 4).map((a) => a.code).join(', ')}): check it again`);
  const cur = new Map(all.map((m) => [`${m.kind}:${m.code}`, m]));
  const close = (s.spec.close ?? []).filter((c) => !out.has(`close ${c.kind}:${c.code}`));
  const moved = close.filter((c) => cur.get(`${c.kind}:${c.code}`)?.state !== 'live');
  if (moved.length) throw new Error(`${moved.length} of the masters it closes have changed since it was checked (${moved.slice(0, 4).map((c) => c.code).join(', ')}): check it again`);
  for (const c of close) if ((await usesOfMaster(store, c.kind, c.code)).length) throw new Error(`a live item uses ${c.kind} ${c.code} since the set was checked: check it again`);
  const shut = new Set(close.map((c) => `${c.kind}:${c.code}`));
  const vocab = vocabOf([...all.map((m) => (shut.has(`${m.kind}:${m.code}`) ? { ...m, state: 'closed' } : m)), ...add.map((a) => ({ kind: a.kind, code: a.code, data: a.data, state: 'live' }))] as never);
  let event = 0, change = 0;
  const done = await moveMany(store, {
    moves: [], vocab, who,
    write: async (tx, x) => {
      const rows: { kind: MasterKind; code: string; row: number }[] = [];
      for (const a of add) {
        const r = (await tx.query<{ id: number }>(`insert into master_row (kind, code, data, state, source, made_by, made_at) values ($1,$2,$3::jsonb,'live',$4,$5,$6) returning id`,
          [a.kind, a.code, JSON.stringify(a.data), `change set #${s.id}: ${(s.spec as { source?: string }).source ?? 'a shade card'}`, who.by, store.now()])).rows[0].id;
        await tx.query(`insert into master_current (kind, code, row_id) values ($1,$2,$3)`, [a.kind, a.code, r]);
        rows.push({ kind: a.kind, code: a.code, row: r });
      }
      // each closed as a new row of it, its pointer moved; the row before kept for the undo
      const closed: { kind: MasterKind; code: string; row: number; before_row: number }[] = [];
      for (const c of close) {
        const m = cur.get(`${c.kind}:${c.code}`)!;
        const r = (await tx.query<{ id: number }>(`insert into master_row (kind, code, data, state, source, made_by, made_at, replaces) values ($1,$2,$3::jsonb,'closed',$4,$5,$6,$7) returning id`,
          [c.kind, c.code, JSON.stringify(m.data), `change set #${s.id}: ${c.why ?? (s.spec as { source?: string }).source ?? 'closed'}`, who.by, store.now(), m.id])).rows[0].id;
        await tx.query(`update master_current set row_id = $3 where kind = $1 and code = $2`, [c.kind, c.code, r]);
        closed.push({ kind: c.kind, code: c.code, row: r, before_row: m.id });
      }
      await tx.query(`update change_set set state = 'published', published_at = $2 where id = $1`, [s.id, store.now()]);
      event = (await tx.query<{ id: number }>(`insert into outbox (at, kind, payload) values ($1, 'set.published', $2::jsonb) returning id`, [store.now(), JSON.stringify({
        set: s.id, kind: s.kind, title: s.title, price_version: x.latest, snapshot: x.snapshot, diff: x.diff, items: [...add.map((a) => ({ kind: a.kind, code: a.code })), ...closed.map((c) => ({ kind: c.kind, code: c.code, state: 'closed' }))],
      })])).rows[0].id;
      change = await store.log(tx, { who: who.by, action: 'set.publish', version: x.latest, subject: `change set #${s.id}`, before: null, after: { set: s.id, masters: rows, ...(closed.length ? { closed } : {}), snapshot: x.snapshot, event }, reason: who.reason ?? s.reason ?? s.title });
    },
  });
  return { set: s.id, items: add.length + close.length, event, change, snapshot: done.snapshot, cost_rows: 0 };
}

/** The undo of a shade card's publish: its shades taken out again, while no live item uses any of them. */
async function unpublishShades(store: Store, c: Awaited<ReturnType<Store['change']>>, who: Who & { undoes: number }) {
  const after = c.after as { set: number; masters: { kind?: MasterKind; code: string; row: number }[]; closed?: { kind: MasterKind; code: string; row: number; before_row: number }[] };
  const closed = after.closed ?? [];
  const used: string[] = [], moved: string[] = [];
  for (const m of [...after.masters, ...closed]) {
    const cur = await master(store, m.kind ?? 'shade', m.code);
    if (cur?.id !== m.row) moved.push(m.code);
    else if (!closed.includes(m as never) && (await usesOfMaster(store, m.kind ?? 'shade', m.code)).length) used.push(m.code);
  }
  if (moved.length) throw new Error(`${moved.length} of its masters have changed since (${moved.slice(0, 4).join(', ')}): undo the later change first`);
  if (used.length) throw new Error(`${used.length} of its shades are used by live items now (${used.slice(0, 4).join(', ')}): they stay`);
  const gone = new Set(after.masters.map((m) => `${m.kind ?? 'shade'}:${m.code}`)), open = new Set(closed.map((m) => `${m.kind}:${m.code}`));
  const vocab = vocabOf((await masters(store)).filter((m) => !gone.has(`${m.kind}:${m.code}`)).map((m) => (open.has(`${m.kind}:${m.code}`) ? { ...m, state: 'live' as const } : m)));
  await moveMany(store, {
    moves: [], vocab, who,
    write: async (tx, x) => {
      for (const m of after.masters) await tx.query(`delete from master_current where kind = $1 and code = $2`, [m.kind ?? 'shade', m.code]);
      // a master the set closed goes back to the row it had
      for (const m of closed) await tx.query(`update master_current set row_id = $3 where kind = $1 and code = $2`, [m.kind, m.code, m.before_row]);
      await tx.query(`update change_set set state = 'undone' where id = $1`, [after.set]);
      const event = (await tx.query<{ id: number }>(`insert into outbox (at, kind, payload) values ($1, 'set.undone', $2::jsonb) returning id`, [store.now(), JSON.stringify({ set: after.set, kind: after.masters.some((m) => m.kind && m.kind !== 'shade') ? 'masters' : 'shades', price_version: x.latest, snapshot: x.snapshot, diff: x.diff, items: after.masters.map((m) => ({ kind: m.kind ?? 'shade', code: m.code })) })])).rows[0].id;
      await store.log(tx, { who: who.by, action: 'set.unpublish', version: x.latest, subject: c.subject, before: { masters: after.masters, closed }, after: { set: after.set, masters_removed: after.masters.length, masters_opened: closed.length, snapshot: x.snapshot, event }, reason: who.reason, undoes: who.undoes });
    },
  });
  return `${c.subject}: ${[after.masters.length ? `its ${after.masters.length} ${after.masters.some((m) => m.kind && m.kind !== 'shade') ? 'master' : 'shade'}${after.masters.length === 1 ? ' is' : 's are'} taken out again` : '', closed.length ? `${closed.length} master${closed.length === 1 ? ' is' : 's are'} live again` : ''].filter(Boolean).join(', and ')}`;
}
