// The Module Platform and Analytics (PD, 7 Nov 2026, docs/app-structure.md: "storefront (call it Module Platform) and
// analytics"). Both read the same listing the Items screen does: every live item priced on Latest at its own setting.
//   The Module Platform is for anyone at HomeLane, not customers: every live module and store item with what it is, its
//   sizes, finishes and price (Nucleus's or the store's), by room, category and product; what the core design team has
//   checked in lately. No cost or margin, and nothing closed to new designs.
//   Analytics says only what V2 holds, nothing simulated: the dump's modules in V2 and held (each with its rule), prices
//   against HomeLane's costs (for a role that sees costs), the faults V2's standards find, check-ins, agents' runs and
//   spend, the store's prices between reads, and what changed between two dumps.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spent } from '@v2/agents';
import { nucleusDrawn, type Policy } from '@v2/engine';
import { buildGeometry, elevationSvg, getGenerator, type Part, type VersionFull } from '@v2/geometry';
import { caps, masters, needsCheckin, type Proposal, type Store, type StoredItem } from '@v2/store';
import { irToGlb } from './glb.ts';

export interface ListedRow {
  sku_id: string; version_id: string; code: string; name: string; category: string; version_no: number; kind: string | null;
  slots: { key: string; label: string; finishes: string[] }[]; params: { key: string; label: string }[];
  price: number | null; cost: number | null; margin_pct: number | null; basis: string | null; class: string | null; missing: number; proposal: string | null;
  closed: { why: string; rule: string | null } | null;
  /** its family (PD, 8 Nov 2026: "by families, by groups"): a module is its own (m:<sku>), a store item its store family's
   *  (s:<id>), anything else its own (i:<sku>); the same ids as the catalogue's */
  family?: string; family_name?: string;
}
export interface Listing { snap: string; version: string; at: string; rows: ListedRow[]; items: StoredItem[]; policy: Policy }

const ROOT = path.resolve(import.meta.dirname, '../../..');
const STAGES = process.env.V2_NUCLEUS_STAGES ?? path.join(ROOT, '.data/nucleus');
const HLSTORE = process.env.V2_HLSTORE ?? path.join(ROOT, '.data/hlstore/prices.json');
const DAY = 86_400_000;
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r1 = (x: number | null) => (x == null ? null : Math.round(x * 10) / 10);
const tally = <T,>(xs: T[], key: (x: T) => string) => [...xs.reduce((m, x) => m.set(key(x), (m.get(key(x)) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ key: k, n }));
const sourceOf = (r: { kind: string | null; code: string }) => (r.kind === 'nucleus.module@1' ? 'nucleus' : /^HLS-/.test(r.code) ? 'store' : 'v2');

/** A front by what a person calls it, from Nucleus's own name for it (its type codes are terse: FL is a filler); a
 *  filler or an open space is not counted. */
export function frontWord(f: { name: string; type: string }): string {
  const n = f.name.toLowerCase(), t = f.type.toUpperCase();
  if (/filler|no shutter/.test(n) || /^(FL|NS)$/.test(t)) return '';
  if (/blind/.test(n)) return 'blind panel';
  if (/drawer/.test(n) || /DF$/.test(t)) return 'drawer';
  if (/glass/.test(n) || /INF-G/.test(t)) return 'glass shutter';
  if (/flap|lift/.test(n)) return 'flap';
  if (/shutter|door/.test(n) || /PS$/.test(t)) return 'shutter';
  return 'front';
}

// --------------------------------------------------------------------------------------------- the Module Platform --

/** Each item's picture and model as the Module Platform shows them, drawn from the listing (Latest's items, its Nucleus
 *  layer, each slot's default shade) and kept until Latest's snapshot changes: a page of cards is drawn in milliseconds,
 *  not by reading every item again for each card. */
const drawn = new Map<string, { svg?: string; glb?: Buffer }>();
let drawnFor = '';
let look: { snap: string; hex: Map<string, string | null>; vocab: Awaited<ReturnType<Store['vocab']>> } | null = null;
async function drawItem(store: Store, l: Listing, sku: string, what: 'svg' | 'glb'): Promise<string | Buffer | null> {
  if (drawnFor !== l.snap) { drawn.clear(); drawnFor = l.snap; }
  const k = `${sku}|${what}`;
  const had = drawn.get(k);
  if (had?.[what]) return had[what]!;
  const it = l.items.find((x) => x.sku_id === sku);
  if (!it) return null;
  if (look?.snap !== l.snap) look = { snap: l.snap, hex: new Map((await masters(store, 'shade')).map((m) => [m.code, (m.data as { hex?: string | null }).hex ?? null])), vocab: await store.vocab() };
  const v = it.version as VersionFull, nx = l.policy.nucleus;
  const ir = buildGeometry(nx && v.generator_key === 'nucleus.module@1' ? nucleusDrawn(v, {}, look.vocab, nx) : v);
  if (!ir) return null;
  const colorFor = (p: Part) => {
    if (!p.slot) return p.color ?? '#c8ccd1';
    const code = v.slots.find((s) => s.slot_key === p.slot)?.default_shade_code;
    return (code && look!.hex.get(code)) || '#d8d2c8';
  };
  const out = what === 'svg' ? elevationSvg(ir, { colorFor, showDims: true }) : Buffer.from(await irToGlb(ir, colorFor, it.code, { originAtBottom: true }));
  drawn.set(k, { ...had, [what]: out });
  return out;
}
export const platformPicture = (store: Store, l: Listing, sku: string) => drawItem(store, l, sku, 'svg') as Promise<string | null>;

// an item's photo, as the HomeLane Store showed it (PD, 7 Nov 2026: many items show no picture; and the store is being
// retired): copied into V2's own media the first time it is shown, then served from there. Only from the store's own
// /media/ path the item holds, never a page's.
const PHOTOS = process.env.V2_PHOTOS ?? path.join(ROOT, '.data/media/photos');
const PHOTO_HOST = /^https:\/\/www\.homelanestore\.com\/media\/[\w./%-]+\.(jpe?g|png|webp)(\?[\w=&.%-]*)?$/i;
const PHOTO_TYPE: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
export const photoOf = (v: VersionFull) => ((v.geometry as { store?: { images?: string[] } } | null)?.store?.images ?? []).find((u) => PHOTO_HOST.test(u)) ?? null;
export async function platformPhoto(l: Listing, sku: string): Promise<{ type: string; body: Buffer } | null> {
  const it = l.items.find((x) => x.sku_id === sku), url = it && photoOf(it.version as VersionFull);
  return url ? copyPhoto(url) : null;
}
/** A store photo copied into V2's media (or found there): kept as a PNG or a JPEG at a card's size, 480 px on its long
 *  side by macOS's own sips (the store's originals are up to 2 MB), or as the original when sips can't. Shared by the
 *  server (a card shown) and hlstore:photos (every photo, ahead). */
export async function copyPhoto(url: string): Promise<{ type: string; body: Buffer; fetched: boolean } | null> {
  if (!PHOTO_HOST.test(url)) return null;
  // the image itself, without the store view's resizing query
  const src = url.replace(/\?.*$/, ''), ext = PHOTO_HOST.exec(url)![1].toLowerCase(), base = path.join(PHOTOS, crypto.createHash('sha1').update(src).digest('hex'));
  const held = [`${base}.png`, `${base}.jpg`, `${base}.orig.${ext}`].find((f) => fs.existsSync(f));
  if (held) return { type: held.endsWith('.png') ? 'image/png' : held.endsWith('.jpg') ? 'image/jpeg' : PHOTO_TYPE[ext] ?? 'image/jpeg', body: fs.readFileSync(held), fetched: false };
  const file = `${base}.${ext === 'png' ? 'png' : 'jpg'}`;
  const r = await fetch(src, { signal: AbortSignal.timeout(30_000) }).catch(() => null);
  if (!r?.ok || !/^image\//.test(r.headers.get('content-type') ?? '')) return null;
  fs.mkdirSync(PHOTOS, { recursive: true });
  const raw = `${file}.raw`;
  fs.writeFileSync(raw, Buffer.from(await r.arrayBuffer()));
  try { await promisify(execFile)('/usr/bin/sips', ['-Z', '480', '-s', 'format', ext === 'png' ? 'png' : 'jpeg', ...(ext === 'png' ? [] : ['-s', 'formatOptions', '75']), raw, '--out', file], { timeout: 20_000 }); fs.rmSync(raw); }
  catch { const orig = `${base}.orig.${ext}`; fs.renameSync(raw, orig); return { type: PHOTO_TYPE[ext] ?? 'image/jpeg', body: fs.readFileSync(orig), fetched: true }; }
  return { type: ext === 'png' ? 'image/png' : 'image/jpeg', body: fs.readFileSync(file), fetched: true };
}
/** What a card shows: the item's photo, its model drawn, or nothing yet. */
const pictureOf = (v: VersionFull): 'photo' | 'drawn' | 'none' => (photoOf(v) ? 'photo' : v.generator_key ? 'drawn' : 'none');
/** The live items open to new designs with no picture at all: no photo and no model, for the Category team to source. */
export function missingPictures(l: Listing) {
  const items = new Map(l.items.map((i) => [i.sku_id, i]));
  return l.rows.filter((r) => !r.closed && pictureOf(items.get(r.sku_id)!.version as VersionFull) === 'none').map((r) => {
    const st = ((items.get(r.sku_id)!.version as VersionFull).geometry as { store?: { brand?: string | null; url?: string | null; family_name?: string } } | null)?.store;
    return { code: r.code, name: r.name, category: r.category, brand: st?.brand ?? null, family: st?.family_name ?? null, store_page: st?.url ?? null };
  });
}
export const platformModel = (store: Store, l: Listing, sku: string) => drawItem(store, l, sku, 'glb') as Promise<Buffer | null>;

export async function platformOf(store: Store, l: Listing) {
  const items = new Map(l.items.map((i) => [i.sku_id, i]));
  const nx = l.policy.nucleus;
  const vocab = await store.vocab();
  const finishName = new Map(vocab.finishes.map((f) => [f.code, f.name]));
  // what the core design team checked in, once it went live
  const checkedIn = new Map((await store.db.query<{ sku_id: string; checked_in_at: string; checked_in_by: string }>(`select sku_id, checked_in_at, checked_in_by from proposal where state = 'published' and checked_in_at is not null order by checked_in_at`)).rows.map((r) => [r.sku_id, r]));
  const now = Date.parse(store.now());
  const rows = l.rows.filter((r) => !r.closed).map((r) => {
    const v = items.get(r.sku_id)!.version as VersionFull;
    const mod = (v.geometry as { module?: { product?: number | null; fronts?: { name: string; type: string }[] } } | null)?.module;
    const ps = (v.parameters.length ? v.parameters : getGenerator(v.generator_key ?? '')?.params ?? []).filter((p) => p.type === 'number');
    const size = (key: 'width_mm' | 'depth_mm' | 'height_mm'): [number, number] | null => {
      const p = ps.find((x) => x.key === key);
      if (p?.min_value != null && p.max_value != null && p.min_value < p.max_value) return [p.min_value, p.max_value];
      const x = p?.default_value ?? v[key];
      return x != null && Number.isFinite(Number(x)) ? [Number(x), Number(x)] : null;
    };
    const fronts = (mod?.fronts ?? []).map(frontWord).filter(Boolean);
    const said = [...fronts.reduce((m, w) => m.set(w, (m.get(w) ?? 0) + 1), new Map<string, number>())].map(([w, n]) => `${n} ${w}${n === 1 ? '' : 's'}`).join(', ');
    const ci = checkedIn.get(r.sku_id);
    return {
      sku_id: r.sku_id, code: r.code, name: r.name, category: r.category, room: r.category.split('.')[0], source: sourceOf(r),
      product: mod?.product != null ? nx?.products[mod.product]?.name ?? null : null,
      w: size('width_mm'), d: size('depth_mm'), h: size('height_mm'), fronts: said || null,
      finishes: [...new Set(r.slots.flatMap((s) => s.finishes))].map((f) => finishName.get(f) ?? f),
      price: r.price, basis: r.basis, pic: pictureOf(v),
      // a real model of it (a design, not a proxy box): it can be seen in 3D and placed in SpaceCraft as it is
      three: !!v.generator_key && !/^proxy\./.test(v.generator_key),
      checked_in: ci && now - Date.parse(ci.checked_in_at) <= 30 * DAY ? { at: ci.checked_in_at, by: ci.checked_in_by } : null,
    };
  });
  return {
    version: l.version, at: l.at, rows,
    rooms: tally(rows, (x) => x.room), products: tally(rows.filter((x) => x.product), (x) => x.product!), sources: tally(rows, (x) => x.source),
    closed: l.rows.length - rows.length,
  };
}

// ----------------------------------------------------------------------------------------------------- analytics --

/** One CSV line's cells: quoted or not, a quote inside a quoted cell doubled. */
function cells(line: string): string[] {
  const out: string[] = [];
  let cur = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') quoted = false; else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out;
}
const csvRows = (file: string) => {
  if (!fs.existsSync(file)) return null;
  const [head, ...lines] = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
  const h = cells(head);
  return lines.map((x) => Object.fromEntries(cells(x).map((c, i) => [h[i], c])));
};
/** The staged dumps on this Mac, oldest first (each a folder with its manifest). */
function stages(): string[] {
  if (!fs.existsSync(STAGES)) return [];
  return fs.readdirSync(STAGES).filter((d) => fs.existsSync(path.join(STAGES, d, 'manifest.json'))).sort();
}

let cached: { key: string; body: Awaited<ReturnType<typeof compute>> } | null = null;

export async function analyticsOf(store: Store, l: Listing, o: { costs: boolean; agents?: boolean; fresh?: boolean }) {
  const key = `${l.snap}|${(await store.db.query<{ n: number }>(`select count(*)::int as n from change`)).rows[0].n}`;
  if (!cached || cached.key !== key || o.fresh) cached = { key, body: await compute(store, l) };
  const b = cached.body;
  // what a role that doesn't see costs is never sent: a cost, a margin, an item's margin
  return { ...b, prices: o.costs ? b.prices : { ...b.prices, margins: null }, agents: o.agents === false ? null : b.agents };
}

async function compute(store: Store, l: Listing) {

  // the catalogue: what is live, from where, and what is closed to new designs, by rule
  const bySource = (src: string) => { const xs = l.rows.filter((r) => sourceOf(r) === src); return { live: xs.length, open: xs.filter((r) => !r.closed).length, closed: xs.filter((r) => r.closed).length, priced: xs.filter((r) => r.price != null).length }; };
  const rooms = [...new Set(l.rows.map((r) => r.category.split('.')[0]))].map((room) => {
    const xs = l.rows.filter((r) => r.category.startsWith(`${room}.`) || r.category === room);
    return { room, items: xs.length, nucleus: xs.filter((r) => sourceOf(r) === 'nucleus').length, store: xs.filter((r) => sourceOf(r) === 'store').length, closed: xs.filter((r) => r.closed).length };
  }).sort((a, b) => b.items - a.items);
  const closedBy = tally(l.rows.filter((r) => r.closed), (r) => r.closed!.rule ?? 'no rule named');
  // withdrawn as V2's own designs (decision 16): each published withdraw set's planned items
  const withdrawn = (await store.db.query<{ n: number }>(`select coalesce(sum(jsonb_array_length(coalesce(spec->'plan', '[]'::jsonb))), 0)::int as n from change_set where kind = 'withdraw' and state = 'published'`)).rows[0].n;

  // the dump: each module Nucleus has for HomeLane, in V2 or held, by its rule (the newest stage's families)
  const st = stages(), newest = st.at(-1) ?? null;
  const fam = newest ? csvRows(path.join(STAGES, newest, 'families.csv')) : null;
  const dump = fam ? {
    stage: newest, modules: fam.length,
    by_state: tally(fam, (x) => x.state), by_rule: tally(fam, (x) => `${x.state}: ${x.rule}`),
    held: fam.filter((x) => x.state === 'held').slice(0, 40).map((x) => ({ nucleus: x.nucleus, name: x.name, rule: x.rule, detail: x.detail })),
    held_count: fam.filter((x) => x.state === 'held').length,
  } : null;

  // prices: by where they come from, and against HomeLane's own costs (margins only, decision 21)
  const priced = l.rows.filter((r) => !r.closed && r.price != null);
  const priceRooms = rooms.map((x) => { const ps = priced.filter((r) => r.category.split('.')[0] === x.room); return { room: x.room, items: ps.length, median: median(ps.map((r) => r.price!)) }; }).filter((x) => x.items);
  const withCost = priced.filter((r) => r.margin_pct != null);
  const bands = [[-Infinity, 0, 'under cost'], [0, 30, 'under 30%'], [30, 40, '30 to 40%'], [40, 50, '40 to 50%'], [50, 60, '50 to 60%'], [60, Infinity, '60% and over']] as const;
  const FLOOR_PCT = 0; /* confidential: set in the price version, not in this public copy */
  const margins = {
    floor: FLOOR_PCT,
    by_basis: [...new Set(withCost.map((r) => r.basis ?? 'none'))].map((bs) => { const xs = withCost.filter((r) => r.basis === bs); return { basis: bs, items: xs.length, median: r1(median(xs.map((r) => r.margin_pct!))), under_floor: xs.filter((r) => r.margin_pct! < FLOOR_PCT).length }; }),
    bands: bands.map(([lo, hi, label]) => ({ band: label, items: withCost.filter((r) => r.margin_pct! >= lo && r.margin_pct! < hi).length })),
    by_room: rooms.map((x) => { const xs = withCost.filter((r) => r.category.split('.')[0] === x.room); return { room: x.room, items: xs.length, median: r1(median(xs.map((r) => r.margin_pct!))), under_floor: xs.filter((r) => r.margin_pct! < FLOOR_PCT).length }; }).filter((x) => x.items),
    lowest: [...withCost].sort((a, b) => a.margin_pct! - b.margin_pct!).slice(0, 12).map((r) => ({ sku_id: r.sku_id, code: r.code, name: r.name, basis: r.basis, price: r.price, cost: r.cost, margin_pct: r.margin_pct })),
  };
  const prices = { priced: priced.length, unpriced: l.rows.filter((r) => !r.closed && r.price == null).length, by_room: priceRooms, by_basis: tally(priced, (r) => r.basis ?? 'none'), margins };

  // faults V2's standards find in what is live: the Checker's newest sweep, by kind and by rule
  const sw = (await store.db.query<{ id: number; at: string; version_id: string; items: number; counts: Record<string, number>; findings: { kind: string; code: string; detail: string }[] }>(`select id, at, version_id, items, counts, findings from sweep order by id desc limit 1`)).rows[0];
  const faults = sw ? {
    sweep: sw.id, at: sw.at, version: sw.version_id, items: sw.items, counts: sw.counts,
    // each finding names its rules as "R:<code>: <message>" (rules.ts); an item counts once per rule
    by_rule: tally(sw.findings.filter((f) => f.kind === 'rule_broken').flatMap((f) => [...new Set([...f.detail.matchAll(/(?:^|; )R:([\w.-]+):/g)].map((m) => m[1]))]), (x) => x).slice(0, 20),
    sample: sw.findings.filter((f) => f.kind === 'rule_broken').slice(0, 10),
  } : null;

  // check-ins: every new module a person or an agent made, outside the ingest's change sets
  const props = (await store.db.query<Proposal & { checked_in_at: string | null; sent_back_by: string | null }>(`select * from proposal where kind = 'item' and set_id is null order by id`)).rows;
  const fresh: typeof props = [];
  for (const x of props) if (x.checked_in_at || x.sent_back_by || ((x.state === 'draft' || x.state === 'checked') && await needsCheckin(store, x))) fresh.push(x);
  const hours = fresh.filter((x) => x.checked_in_at).map((x) => (Date.parse(x.checked_in_at!) - Date.parse(x.made_at)) / 3_600_000);
  const checkins = {
    new_modules: fresh.length, waiting: fresh.filter((x) => !x.checked_in_at && !x.sent_back_by && x.state !== 'refused').length,
    checked_in: fresh.filter((x) => x.checked_in_at).length, sent_back: fresh.filter((x) => x.sent_back_by).length,
    live: fresh.filter((x) => x.state === 'published').length, median_hours: r1(median(hours)),
    by_maker: tally(fresh, (x) => (x.made_by.startsWith('agent:') ? x.made_by : 'a person')),
    sent_back_why: fresh.filter((x) => x.sent_back_by).slice(-6).reverse().map((x) => ({ code: x.code, by: x.sent_back_by, why: (x.refused_why ?? '').replace(/^sent back by the core design team: /, '') })),
  };

  // agents: this store's runs by agent, and what V2's key has spent on any store against its caps
  const runs = (await store.db.query<{ agent: string; runs: number; done: number; failed: number; stopped: number; cost: number; last: string }>(
    `select agent, count(*)::int as runs, count(*) filter (where state = 'done')::int as done, count(*) filter (where state = 'failed')::int as failed, count(*) filter (where state = 'stopped')::int as stopped, coalesce(sum(cost_usd), 0)::float as cost, max(started_at) as last from agent_run group by agent order by 2 desc`)).rows;
  const agents = { by_agent: runs.map((r) => ({ ...r, cost: Math.round(r.cost * 100) / 100 })), key: spent(), caps: await caps(store) };

  // the store's prices: each read, and what moved between reads (a newer row replacing an older one)
  const read = fs.existsSync(HLSTORE) ? (JSON.parse(fs.readFileSync(HLSTORE, 'utf8')) as { read: string; rows: unknown[] }) : null;
  const moves = (await store.db.query<{ key: string; value: number; was: number; at: string }>(`select c.key, c.value, p.value as was, c.made_at as at from cost_rate c join cost_rate p on p.id = c.replaces where c.key like 'store.%' and c.value <> p.value order by c.made_at desc`)).rows;
  const reads = (await store.db.query<{ day: string; n: number }>(`select substr(made_at, 1, 10) as day, count(*)::int as n from cost_rate where key like 'store.%' group by 1 order by 1`)).rows;
  const storeName = new Map(l.rows.map((r) => [`store.${r.code}`, r]));
  const storePrices = {
    last_read: read?.read ?? null, rows: read?.rows.length ?? 0, reads,
    moved: moves.length, up: moves.filter((m) => m.value > m.was).length, down: moves.filter((m) => m.value < m.was).length,
    biggest: [...moves].sort((a, b) => Math.abs(b.value - b.was) / b.was - Math.abs(a.value - a.was) / a.was).slice(0, 10).map((m) => ({ code: m.key.slice(6), name: storeName.get(m.key)?.name ?? null, was: m.was, now: m.value, at: m.at })),
  };

  // the dumps: what changed between the last two (the watch, N8), once there are two
  const watchFile = newest ? path.join(STAGES, newest, 'watch.json') : null;
  const watch = watchFile && fs.existsSync(watchFile) ? (JSON.parse(fs.readFileSync(watchFile, 'utf8')) as { from: string; to: string; changes: { kind: string; proposes: string }[] }) : null;
  const dumps = { stages: st, watch: watch ? { from: watch.from, to: watch.to, changes: watch.changes.length, by_kind: tally(watch.changes, (c) => c.kind), proposes: tally(watch.changes, (c) => c.proposes) } : null };

  return {
    version: l.version, at: store.now(), listed_at: l.at,
    catalogue: { live: l.rows.length, nucleus: bySource('nucleus'), store: bySource('store'), v2: bySource('v2'), rooms, closed_by: closedBy, withdrawn, dump },
    prices, faults, checkins, agents, store_prices: storePrices, dumps,
  };
}
