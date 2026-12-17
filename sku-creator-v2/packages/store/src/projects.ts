// A project's profit, and the gross margin across projects with what cancellations do to it (PD, 7 Nov 2026: "Every
// time the system is served via SpaceCraft, it should be able to calculate the project-level profit and, at an
// aggregate level, also take in what happens when projects are cancelled. What is the gross margin for the same?").
// A design's lines are priced as they were quoted (their list price and discount, else V2's price and the offer's
// discount) and costed as V2 costs each item on Latest: a module by its inputs from Nucleus's bill, a HomeLane Store
// item by its price less its HDS line's margin (assumed, decision 24), a service SpaceCraft prices itself by its HDS
// line too, the design fee at no cost. Every cost says its basis. Revenue is before GST. Across projects, a cancelled
// one keeps what it paid less what is refunded and has spent its stage's share of the cost; an open one is expected to
// reach each stage as the model's shares say (decision 25): assumptions, shown as such, until HomeLane's terms and real
// cancellations replace them.
import { configure, HDS_SOURCE, hdsByName, hdsLine, hdsNamed, priceQuantities, type Configured } from '@v2/engine';
import { checkRuns, counterTopOf, fillerPlaceOf, offSizeOf, runKindOf, runPlaceOf, type ModuleSpec, type ParamValue, type RunCheck, type RunLine, type RunUnit, type VersionFull } from '@v2/geometry';
import { catalogue } from './check.ts';
import type { Store, StoredItem, Who } from './store.ts';

export const BUCKETS = ['modular', 'services', 'furniture', 'furnishings', 'appliances', 'design_fee'] as const;
export type Bucket = (typeof BUCKETS)[number];
/** Where a project is in its journey: quoted (not yet a sale), then the stages a cancellation can come at, then done. */
export const STAGES = ['quoted', 'booked', 'measured', 'designed', 'production', 'dispatched', 'installed'] as const;
export type Stage = (typeof STAGES)[number];

export interface ProjectLine {
  sku_id?: string | null; version_id?: string | null; code?: string | null; name?: string | null; room?: string | null;
  /** its size as placed, in mm: taken as the item's width, depth and height settings */
  size?: { w?: number; d?: number; h?: number } | null;
  params?: Record<string, ParamValue>; picks?: Record<string, string>;
  /** how many of it (one by default) */
  qty?: number;
  bucket?: Bucket;
  /** its list price as quoted, with GST; none: V2's price at this setting */
  list?: number | null;
  /** its discount as quoted (0.25 is 25%); none: its class's least, at the offer's share under the order minimum */
  discount?: number | null;
  /** a line V2 holds no item for (paint, a false ceiling SpaceCraft prices itself): its HDS line, for its assumed cost */
  hds?: string | null;
  /** a line V2 can't cost (a release unit V2 doesn't price): its cost before GST as the sender knows it (SpaceCraft's
   *  quote holds SKU Creator v1's for each unit, for the margin floor) */
  known_cost?: number | null;
}
export interface ProjectIn {
  id: string; name?: string | null; source: string; city?: string | null; brand?: string | null; list?: string | null;
  lines: ProjectLine[];
  /** the design fee as quoted: its list and discount */
  design_fee?: { list: number; discount?: number | null } | null;
}
export type Basis = 'nucleus' | 'inputs' | 'store-assumed' | 'hds-assumed' | 'v1' | 'design-fee' | 'run-rule' | 'none';
export interface LineOut {
  name: string; room: string | null; bucket: Bucket; sku_id: string | null; code: string | null; qty: number;
  list: number | null; discount: number; revenue: number; cost: number | null; margin: number | null; basis: Basis; why: string;
  /** the size it was sent at, in mm (8 Nov 2026), and the version it was costed by: the design's own, else the SKU's live */
  size?: { w?: number; h?: number; d?: number } | null; costed_version?: string | null;
  /** a size the item isn't made at (correction 2, 8 Nov 2026: no non-standard design): each axis it misses */
  off_size?: string[];
}
export interface Sum { revenue: number; cost: number; margin: number; gm_pct: number | null }
export interface Totals extends Sum {
  /** revenue of lines with no cost, outside the margin */
  uncosted_revenue: number; lines: number; costed: number;
  /** the share of the cost that is assumed (a store item's or a service's HDS line) */
  assumed_cost_pct: number | null;
  /** lines at a size their item isn't made at (8 Nov 2026) */
  off_size?: number;
  /** the run rule (12 Nov 2026): each room's skirting, counter top and fillers against what the lines carry, and how
   *  many of them nothing carries */
  runs?: RunCheck[]; runs_short?: number;
  by_bucket: Partial<Record<Bucket, Sum>>; by_room: Record<string, Sum>;
}

const r2 = (x: number) => Math.round(x * 100) / 100;
const sum = (xs: { revenue: number; cost: number | null }[]): Sum => {
  const c = xs.filter((x) => x.cost != null), revenue = r2(c.reduce((a, x) => a + x.revenue, 0)), cost = r2(c.reduce((a, x) => a + x.cost!, 0));
  return { revenue, cost, margin: r2(revenue - cost), gm_pct: revenue > 0 ? +(((revenue - cost) / revenue) * 100).toFixed(1) : null };
};
/** The quote's bucket an item is in: its price class (a module, an appliance, a curtain, a service, a piece). */
const bucketOf = (cls: string | null | undefined): Bucket => (BUCKETS as readonly string[]).includes(cls ?? '') ? (cls as Bucket) : 'modular';

/** A project's lines priced as quoted and costed as V2 costs them, on Latest, kept as last worked out. */
export async function projectProfit(store: Store, p: ProjectIn, who: Who): Promise<{ id: string; lines: LineOut[]; totals: Totals; price_version: string; runs: RunCheck[] }> {
  if (!/^[\w.:-]{1,120}$/.test(p.id ?? '')) throw new Error('a project needs its id (the home\'s, as SpaceCraft or Homebook knows it)');
  if (!Array.isArray(p.lines)) throw new Error('give the lines');
  // a brand is its id (homelane, designcafe); a sender that gives the brand's whole record gives its id
  const b0 = p.brand as unknown, brand = typeof b0 === 'string' ? b0 : b0 && typeof b0 === 'object' && typeof (b0 as { id?: unknown }).id === 'string' ? (b0 as { id: string }).id : null;
  p = { ...p, brand: brand && /^[\w-]{1,40}$/.test(brand) ? brand : null };
  const latest = await store.latestId();
  if (!latest) throw new Error('no Latest');
  const v = await store.version(latest), cat = await catalogue(store), gst = 1 + v.policy.gst_pct / 100;
  const byCode = new Map(cat.live.map((x) => [x.code, x]));
  const live = new Map(cat.live.map((x) => [x.sku_id, x]));
  const itemOf = (l: ProjectLine): StoredItem | null =>
    (l.sku_id && l.version_id ? cat.items.get(`${l.sku_id}|${l.version_id}`) as StoredItem | undefined : undefined) ?? (l.sku_id ? live.get(l.sku_id) : undefined) ?? (l.code ? byCode.get(l.code) : undefined) ?? null;

  // each line priced and costed, before its discount
  type Pre = Omit<LineOut, 'discount' | 'revenue' | 'margin'> & { given: number | null };
  // a line V2 can't cost: the cost the sender knows (SKU Creator v1's, from SpaceCraft's quote), else its HDS line's
  // margin (its own, else its part of the quote's: a piece of furniture, a furnishing, an appliance, a service), else none
  const BY_BUCKET: Partial<Record<Bucket, string>> = { furniture: 'Furniture (all)', furnishings: 'Traded Goods (all)', appliances: 'Appliances', services: 'Services (all)' };
  const otherwise = (l: ProjectLine, name: string, qty: number, list: number | null, bucket: Bucket, sku_id: string | null, code: string | null, why: string): Pre => {
    const base = { name, room: l.room ?? null, bucket, sku_id, code, qty, list, given: l.discount ?? null };
    if (l.known_cost != null && l.known_cost > 0) return { ...base, cost: r2(l.known_cost * qty), basis: 'v1', why: `SKU Creator v1's cost, as SpaceCraft's quote holds it (${why})` };
    const named = l.hds ?? BY_BUCKET[bucket] ?? null;
    // a version holding HomeLane's HDS lines costs a list price by its line's cost to MRP (8 Nov 2026); one without, as before
    const ln = v.policy.hds && named ? hdsNamed(named, v.policy.hds) : null;
    if (ln && list != null) return { ...base, cost: r2((list / gst) * ln.cost_to_mrp), basis: 'hds-assumed', why: `assumed: its list price times the ${ln.name} line's cost to MRP, ${Math.round(ln.cost_to_mrp * 100)}% (${HDS_SOURCE})` };
    const line = named ? hdsByName(named) : null;
    if (line && list != null) return { ...base, cost: r2((list / gst) * (1 - line[2])), basis: 'hds-assumed', why: `assumed: its price less the ${line[1]} line's margin of ${Math.round(line[2] * 100)}% (${HDS_SOURCE})` };
    return { ...base, cost: null, basis: 'none', why: l.hds ? `no HDS line called ${l.hds}` : why };
  };
  const pre: Pre[] = [];
  // the run rule's view of the design (rules/runs.ts): its modules, and its lines that are run items themselves
  const apart = v.policy.rule_params?.['run.skirting_apart'] === 1;
  const units: RunUnit[] = [], runLines: RunLine[] = [];
  const unitOf = (l: ProjectLine, x: StoredItem, c: Configured | null, params: Record<string, ParamValue>, qty: number) => {
    if (!c) return;
    const ver = x.version as VersionFull, spec = (ver.geometry as { module?: ModuleSpec } | null)?.module ?? null;
    const cl = c.cutList ?? c.costed?.cutList, b = c.ir?.bounds ?? c.costed?.ir?.bounds;
    // PVC skirting (a Nucleus module's), bought by the metre; or a kick board in the carcass board (a V2 design's), always
    // in its own cost and price
    const metres = (re: RegExp) => (cl?.panels ?? []).filter((y) => re.test(y.name)).reduce((a, y) => a + (y.length * y.qty) / 1000, 0);
    const pvc = metres(/skirting/i), kick = metres(/plinth|kick board/i);
    const width = Number(params.width_mm ?? b?.w ?? 0), depth = Number(params.depth_mm ?? b?.d ?? 0);
    units.push({ room: l.room ?? 'The home', code: x.code, qty, skirting_m: Math.round((pvc + kick) * 1000) / 1000,
      skirting_priced: pvc > 0 ? !apart && c.basis !== 'nucleus' : true, skirting_costed: pvc > 0 ? !apart : true, counter_mm: spec && counterTopOf(spec) ? width : 0,
      width_mm: width, depth_mm: depth, place: runPlaceOf(spec ? { module_class: spec.module_class, flags: spec.flags } : { mount: ver.mount, category: x.category_code }) });
  };
  for (const l of p.lines) {
    const qty = Math.max(0, Number(l.qty ?? 1) || 0), it = itemOf(l), name = l.name ?? it?.name ?? l.code ?? 'a line';
    const kind = runKindOf(name, it?.code ?? l.code, l.bucket);
    if (kind) {
      const len = Number(l.size?.w ?? l.params?.width_mm ?? 0);
      runLines.push({ room: l.room ?? 'The home', kind, qty, code: it?.code ?? l.code ?? null, name, place: kind === 'filler' ? fillerPlaceOf(name, it?.code ?? l.code) : null, metres: len > 0 ? len / 1000 : null });
    }
    if (it) {
      // at its size as sent, on the axes the item has
      const at = async (x: StoredItem) => {
        const ver = x.version as VersionFull, params: Record<string, ParamValue> = { ...(l.params ?? {}) };
        const has = (k: string) => (ver.parameters ?? []).some((y) => y.key === k);
        if (l.size?.w && has('width_mm') && params.width_mm == null) params.width_mm = Math.round(l.size.w);
        if (l.size?.d && has('depth_mm') && params.depth_mm == null) params.depth_mm = Math.round(l.size.d);
        if (l.size?.h && has('height_mm') && params.height_mm == null) params.height_mm = Math.round(l.size.h);
        return { params, c: await configure(x, { params, picks: l.picks, city: p.city ?? undefined, brand: p.brand ?? undefined, list: p.list ?? undefined }, { ...cat.ctx(v), geometry: true }).catch(() => null) };
      };
      const priced = (c: Awaited<ReturnType<typeof at>>['c']) => !!c && c.boq.price != null && c.boq.cost > 0;
      // a saved design keeps the version it was made with (its price is kept); where that version has no cost in V2 (a
      // unit made before Nucleus came in has no Nucleus construction), it costs what the SKU is made as today: its live
      // version, at the same size (correction 3, 8 Nov 2026)
      let used = it, r = await at(it), fell = '';
      const now = live.get(it.sku_id);
      if (!priced(r.c) && now && now.version_id !== it.version_id) {
        const r2_ = await at(now);
        if (priced(r2_.c)) { fell = `; by the SKU's live version, since the design's own (${it.version_id.slice(0, 12)}) has no cost in V2${r.c?.missing ? `: ${r.c.missing}` : ''}`; used = now; r = r2_; }
      }
      // the axes it was sent at that its item isn't made at (offSizeOf): outside its range, or off its steps
      const c = r.c, off = offSizeOf((used.version as VersionFull).parameters ?? [], r.params);
      const kept = { size: l.size ? { w: l.size.w ? Math.round(l.size.w) : undefined, h: l.size.h ? Math.round(l.size.h) : undefined, d: l.size.d ? Math.round(l.size.d) : undefined } : null, costed_version: used.version_id, ...(off.length ? { off_size: off } : {}) };
      const list = l.list ?? c?.boq.price ?? null, costed = priced(c);
      if (!kind && (l.bucket ?? bucketOf(c?.class)) === 'modular') unitOf(l, used, c, r.params, qty);
      if (costed) {
        const basis: Basis = c!.basis === 'nucleus' ? 'nucleus' : c!.basis === 'store' ? 'store-assumed' : 'inputs';
        pre.push({ name, room: l.room ?? null, bucket: l.bucket ?? bucketOf(c?.class), sku_id: it.sku_id, code: it.code, qty, list: list == null ? null : list * qty, given: l.discount ?? null,
          cost: r2(c!.boq.cost * qty), basis, ...kept,
          why: (basis === 'nucleus' ? "its inputs, as Nucleus's bill costs them"
            : basis === 'store-assumed' ? (c!.store?.cost_line ? `assumed: the store's price times the ${c!.store.cost_line.name} line's cost to MRP, ${Math.round(c!.store.cost_line.cost_to_mrp * 100)}% (${HDS_SOURCE})` : `assumed: the store's price less its HDS line's margin (${hdsLine(it.category_code)?.[1] ?? 'its line'}, ${HDS_SOURCE})`)
            : 'its inputs, in Latest') + fell });
        continue;
      }
      pre.push({ ...otherwise(l, name, qty, list, l.bucket ?? bucketOf(c?.class), it.sku_id, it.code,
        c?.missing ?? (c?.boq.missing.length ? `no rate for ${c.boq.missing[0]}` : 'V2 has no cost for it at this setting')), ...kept });
      continue;
    }
    pre.push(otherwise(l, name, qty, l.list == null ? null : l.list * qty, l.bucket ?? 'services', l.sku_id ?? null, l.code ?? null, 'V2 holds no item for it'));
  }
  // what the units call for that no line carries: skirting taken out of the modules (run.skirting_apart) is a line of its
  // own, bought in whole lengths for the room, its cost counted and its price none (the quote did not charge it)
  const runs = checkRuns(units, runLines, v.policy.rule_params);
  for (const x of runs) {
    if (!(apart && x.kind === 'skirting' && x.short && x.buy_m)) continue;
    const boq = priceQuantities([{ key: 'hardware.skirting_m', qty: x.buy_m, unit: 'm', group: 'Hardware', item: 'Skirting', class: 'modular' }], v, { city: p.city ?? undefined });
    pre.push({ name: `Skirting for the room, ${x.lengths} length(s) cut on site (by the run rule)`, room: x.room === 'The home' ? null : x.room, bucket: 'modular', sku_id: null, code: null, qty: x.buy_m,
      list: null, given: null, cost: boq.missing.length ? null : r2(boq.cost), basis: 'run-rule',
      why: boq.missing.length ? `no rate for skirting by the metre (${boq.missing[0]})` : `the run rule: ${x.why}; costed at the version's skirting rate, and in no price` });
  }
  if (p.design_fee && p.design_fee.list > 0)
    pre.push({ name: 'Design fee', room: null, bucket: 'design_fee', sku_id: null, code: null, qty: 1, list: p.design_fee.list, given: p.design_fee.discount ?? null, cost: 0, basis: 'design-fee', why: 'the design fee: no cost counted against it (assumed)' });

  // the discount each line is on: as quoted, else its class's least, at the offer's share under the order minimum
  const band = (b: Bucket) => b === 'design_fee' ? Number((v.policy.order?.design_fee as { discount?: number } | undefined)?.discount ?? 0) : (v.policy.classes[b] as { discount?: { min: number } } | undefined)?.discount?.min ?? 0;
  const offer = v.policy.order?.offer;
  const atDefault = pre.reduce((a, x) => a + (x.list ?? 0) * (1 - band(x.bucket)), 0);
  const share = offer && atDefault < offer.min_order ? offer.below : 1;
  const lines: LineOut[] = pre.map(({ given, ...x }) => {
    const discount = given ?? band(x.bucket) * share, revenue = x.list == null ? 0 : r2((x.list * (1 - discount)) / gst);
    return { ...x, discount: +discount.toFixed(4), revenue, margin: x.cost == null ? null : r2(revenue - x.cost) };
  });
  const all = sum(lines), assumed = lines.filter((x) => x.cost != null && /assumed|v1/.test(x.basis)).reduce((a, x) => a + x.cost!, 0);
  const totals: Totals = {
    ...all, uncosted_revenue: r2(lines.filter((x) => x.cost == null).reduce((a, x) => a + x.revenue, 0)), lines: lines.length, costed: lines.filter((x) => x.cost != null).length,
    assumed_cost_pct: all.cost > 0 ? +((assumed / all.cost) * 100).toFixed(1) : null, off_size: lines.filter((x) => x.off_size?.length).length,
    runs, runs_short: runs.filter((x) => x.short).length,
    by_bucket: Object.fromEntries(BUCKETS.filter((b) => lines.some((x) => x.bucket === b)).map((b) => [b, sum(lines.filter((x) => x.bucket === b))])),
    by_room: Object.fromEntries([...new Set(lines.map((x) => x.room ?? 'The home'))].map((r) => [r, sum(lines.filter((x) => (x.room ?? 'The home') === r))])),
  };
  await store.db.query(`insert into project (id, name, source, city, brand, lines, totals, price_version, at, by) values ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10)
    on conflict (id) do update set name = coalesce(excluded.name, project.name), source = excluded.source, city = excluded.city, brand = excluded.brand, lines = excluded.lines, totals = excluded.totals, price_version = excluded.price_version, at = excluded.at, by = excluded.by`,
    [p.id, p.name ?? null, p.source, p.city ?? null, p.brand ?? null, JSON.stringify(lines), JSON.stringify(totals), latest, store.now(), who.by]);
  return { id: p.id, lines, totals, price_version: latest, runs };
}

// --- the cancellation model (decision 25)

export interface CancelStage { stage: Stage; ord: number; label: string; cancelled: number; paid: number; refunded: number; cost_spent: number; basis: string; source: string; at: string; by: string }
const ASSUMED = "Claude's assumption, 7 Nov 2026, on Homebook's payment milestones (the booking amount; to 10% before measurement; to 20% at design finalisation; the pre-production payment; the balance before dispatch): HomeLane's refund terms and real cancellations replace it";
const START: Omit<CancelStage, 'basis' | 'source' | 'at' | 'by'>[] = [
  { stage: 'booked', ord: 1, label: 'Booked: the booking amount paid', cancelled: 0.15, paid: 0.05, refunded: 0, cost_spent: 0.01 },
  { stage: 'measured', ord: 2, label: 'Measured: paid to 10%', cancelled: 0.08, paid: 0.1, refunded: 0.5, cost_spent: 0.02 },
  { stage: 'designed', ord: 3, label: 'Design finalised: paid to 20%', cancelled: 0.05, paid: 0.2, refunded: 0.5, cost_spent: 0.04 },
  { stage: 'production', ord: 4, label: 'In production: the pre-production payment made', cancelled: 0.01, paid: 0.5, refunded: 0, cost_spent: 0.6 },
  { stage: 'dispatched', ord: 5, label: 'Dispatched: the balance paid', cancelled: 0, paid: 1, refunded: 0, cost_spent: 0.95 },
];

/** The model's stages, in order: made from the starting assumptions the first time. */
export async function cancelModel(store: Store): Promise<CancelStage[]> {
  const rows = async () => (await store.db.query<CancelStage>(`select * from cancel_stage order by ord`)).rows;
  let r = await rows();
  if (!r.length) {
    for (const s of START) await store.db.query(`insert into cancel_stage (stage, ord, label, cancelled, paid, refunded, cost_spent, basis, source, at, by) values ($1,$2,$3,$4,$5,$6,$7,'assumed',$8,$9,'Claude') on conflict do nothing`,
      [s.stage, s.ord, s.label, s.cancelled, s.paid, s.refunded, s.cost_spent, ASSUMED, store.now()]);
    r = await rows();
  }
  return r;
}

/** One stage of the model changed by a person: each share a fraction (0.15 is 15%), with where it comes from; logged,
 *  and undone from Activity. */
export async function setCancelStage(store: Store, stage: string, change0: Partial<Pick<CancelStage, 'cancelled' | 'paid' | 'refunded' | 'cost_spent'>> & { basis?: string }, who: Who & { source: string }) {
  // what is not given stays as it is
  const change = Object.fromEntries(Object.entries(change0).filter(([, x]) => x !== undefined)) as typeof change0;
  const cur = (await cancelModel(store)).find((x) => x.stage === stage);
  if (!cur) throw new Error(`no stage ${stage} in the model`);
  for (const [k, x] of Object.entries(change)) if (k !== 'basis' && !(typeof x === 'number' && x >= 0 && x <= 1)) throw new Error(`${k} is a share from 0 to 1 (0.15 is 15%)`);
  if (!who.source?.trim()) throw new Error('say where it comes from');
  const next = { ...cur, ...change, basis: change.basis ?? 'assumed', source: who.source, at: store.now(), by: who.by };
  await store.db.transaction(async (tx) => {
    await tx.query(`update cancel_stage set cancelled = $2, paid = $3, refunded = $4, cost_spent = $5, basis = $6, source = $7, at = $8, by = $9 where stage = $1`,
      [stage, next.cancelled, next.paid, next.refunded, next.cost_spent, next.basis, next.source, next.at, next.by]);
    const pick = (x: CancelStage) => ({ stage, cancelled: Number(x.cancelled), paid: Number(x.paid), refunded: Number(x.refunded), cost_spent: Number(x.cost_spent), basis: x.basis, source: x.source });
    await store.log(tx, { who: who.by, action: 'cancel.set', subject: `cancellation model: ${cur.label}`, before: pick(cur), after: pick(next), reason: who.reason, evidence: who.source, undoes: who.undoes });
  });
  return next;
}

/** Where a project is, and whether it was cancelled there: a person's (or Homebook's) word, logged. */
export async function setProjectStage(store: Store, id: string, stage: Stage, cancelled: boolean, who: Who) {
  if (!(STAGES as readonly string[]).includes(stage)) throw new Error(`a stage is one of ${STAGES.join(', ')}`);
  if (cancelled && (stage === 'quoted' || stage === 'installed')) throw new Error(`a project is cancelled at a stage from booked to dispatched, not ${stage}`);
  await store.db.transaction(async (tx) => {
    const cur = (await tx.query<{ stage: string; cancelled: boolean }>(`select stage, cancelled from project where id = $1`, [id])).rows[0];
    if (!cur) throw new Error(`no project ${id}`);
    await tx.query(`update project set stage = $2, cancelled = $3 where id = $1`, [id, stage, cancelled]);
    await store.log(tx, { who: who.by, action: 'project.stage', subject: `project ${id}`, before: cur, after: { stage, cancelled }, reason: who.reason, undoes: who.undoes });
  });
}

export interface ProjectRow { id: string; name: string | null; source: string; city: string | null; brand: string | null; stage: Stage; cancelled: boolean; totals: Totals; price_version: string; at: string; by: string }
export async function projects(store: Store): Promise<ProjectRow[]> {
  return (await store.db.query<ProjectRow>(`select id, name, source, city, brand, stage, cancelled, totals, price_version, at, by from project order by at desc`)).rows;
}
export async function project(store: Store, id: string) {
  const r = (await store.db.query<ProjectRow & { lines: LineOut[] }>(`select * from project where id = $1`, [id])).rows[0];
  if (!r) throw new Error(`no project ${id}`);
  return r;
}

/** Across projects: the gross margin if every one is delivered; as things are (a cancelled one keeps what it paid less
 *  what is refunded and has spent its stage's cost); and as expected, an open one reaching each later stage as the
 *  model's shares say. Over costed revenue only. */
export function aggregate(rows: Pick<ProjectRow, 'stage' | 'cancelled' | 'totals'>[], model: CancelStage[]) {
  const st = [...model].sort((a, b) => a.ord - b.ord).map((x) => ({ ...x, cancelled: Number(x.cancelled), paid: Number(x.paid), refunded: Number(x.refunded), cost_spent: Number(x.cost_spent) }));
  const at = (s: string) => st.findIndex((x) => x.stage === s);
  const acc = { delivered: { revenue: 0, cost: 0 }, actual: { revenue: 0, cost: 0 }, expected: { revenue: 0, cost: 0 } };
  let cancelled = 0, open = 0;
  for (const r of rows) {
    const R = r.totals.revenue, C = r.totals.cost;
    acc.delivered.revenue += R; acc.delivered.cost += C;
    if (r.cancelled) {
      const s = st[at(r.stage)];
      const kept = s ? s.paid * (1 - s.refunded) * R : 0, spent = s ? s.cost_spent * C : 0;
      acc.actual.revenue += kept; acc.actual.cost += spent; acc.expected.revenue += kept; acc.expected.cost += spent; cancelled++;
      continue;
    }
    acc.actual.revenue += R; acc.actual.cost += C;
    if (r.stage === 'installed') { acc.expected.revenue += R; acc.expected.cost += C; continue; }
    // from where it is (a quote not yet booked starts at booking) through every later stage
    open++;
    let alive = 1, rev = 0, cost = 0;
    for (const s of st.slice(Math.max(0, r.stage === 'quoted' ? 0 : at(r.stage)))) {
      const p = alive * s.cancelled;
      rev += p * s.paid * (1 - s.refunded) * R; cost += p * s.cost_spent * C; alive *= 1 - s.cancelled;
    }
    acc.expected.revenue += rev + alive * R; acc.expected.cost += cost + alive * C;
  }
  const out = (x: { revenue: number; cost: number }): Sum => ({ revenue: r2(x.revenue), cost: r2(x.cost), margin: r2(x.revenue - x.cost), gm_pct: x.revenue > 0 ? +(((x.revenue - x.cost) / x.revenue) * 100).toFixed(1) : null });
  const d = out(acc.delivered), e = out(acc.expected);
  return { projects: rows.length, cancelled, open, delivered: d, actual: out(acc.actual), expected: e, margin_lost: r2(d.margin - e.margin),
    assumed: st.some((x) => x.basis === 'assumed') ? 'the cancellation model is assumed (decision 25)' : null };
}
