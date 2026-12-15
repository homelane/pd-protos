// What the Next page reads, each source as it is and how far to trust it (basis):
//   real:      HomeLane's own data: quote lines (catalogues/quote-prices-2026-04.csv, Timeline's seed quotes), the
//              module library (Nucleus), the Townhall decks (catalogues/direction-townhalls-2026.json), the Core Finish Sheet
//   estimate:  SKU Creator's own working: costs at market rates and the margin check on each live unit
//   test:      the prototypes' test journeys: SpaceCraft's saved homes (Ben-T and sample homes), Homebook's sandbox
//   collected: what designers and customers looked for and did not find, reported by the apps (catalogue_ask)
// Nothing here writes anywhere. A source that is missing or down comes back empty, and says so.
import fs from 'node:fs';
import path from 'node:path';
import { PROJECT_ROOT } from '../../config.js';
import { rows } from '../../db.js';

export type Basis = 'real' | 'estimate' | 'test' | 'collected';
export interface SourceNote { id: string; label: string; basis: Basis; ok: boolean; detail: string }

const PROTOS = path.resolve(PROJECT_ROOT, '..');
const SC = path.resolve(process.env.SPACECRAFT_DIR ?? path.join(PROTOS, 'SpaceCraft Alterego/prototype-3'));
const LEDGER = process.env.ROSTER_LEDGER ?? 'http://127.0.0.1:5280';

const csvSplit = (line: string) => { const out: string[] = []; let cur = '', q = false;
  for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; }
  out.push(cur); return out; };

/** HomeLane quote lines, Apr 2026 price version: module code, its class, list price incl. GST (3 quotes, module lines only) */
export function quoteLines(): { lines: { quote: string; code: string; name: string; module_class: string; value: number; qty: number }[]; note: SourceNote } {
  const file = path.join(PROJECT_ROOT, 'catalogues/quote-prices-2026-04.csv');
  const note: SourceNote = { id: 'quote-lines', label: 'HomeLane quote lines (Apr 2026 price version)', basis: 'real', ok: false, detail: 'catalogues/quote-prices-2026-04.csv' };
  if (!fs.existsSync(file)) return { lines: [], note: { ...note, detail: `${note.detail} is missing` } };
  const text = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('"#') && !l.startsWith('#'));
  const head = csvSplit(text[0]), col = (k: string) => head.indexOf(k);
  const lines = text.slice(1).map(csvSplit).map((r) => ({
    quote: r[col('quote')], code: r[col('module_code')], name: r[col('module_name')], module_class: r[col('module_class')],
    qty: Number(r[col('qty')]) || 1, value: (Number(r[col('unit_price_inr')]) || 0) * (Number(r[col('qty')]) || 1),
  })).filter((l) => l.code && l.value > 0);
  return { lines, note: { ...note, ok: true, detail: `${note.detail}: ${new Set(lines.map((l) => l.quote)).size} quotes, ${lines.length} module lines` } };
}

export interface QuoteItem { room: string; section: string; group: string; sub: string; name: string; value: number; finish: string | null; colour: string | null }
/** HomeLane quotes as Timeline keeps them (quote.v1): every line with its group, value and shutter finish and colour.
 *  They carry customer names: only the lines are read, never who they are for. */
export function quoteItems(): { items: QuoteItem[]; quotes: number; note: SourceNote } {
  const dir = path.join(PROTOS, 'Timeline Alterego/server/data/seed/quotes');
  const note: SourceNote = { id: 'quotes', label: 'HomeLane quotes (Timeline seed, quote.v1)', basis: 'real', ok: false, detail: 'Timeline Alterego/server/data/seed/quotes' };
  if (!fs.existsSync(dir)) return { items: [], quotes: 0, note: { ...note, detail: `${note.detail} is missing` } };
  const items: QuoteItem[] = [];
  let quotes = 0;
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    try {
      const q = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as { rooms?: { type?: string; sections?: { kind?: string; groups?: { category?: string; subcategory?: string; items?: { name?: string; price?: number; shutter?: { finish?: string; colour?: string } }[] }[] }[] }[] };
      quotes++;
      for (const room of q.rooms ?? []) for (const sec of room.sections ?? []) for (const g of sec.groups ?? []) for (const it of g.items ?? []) {
        if (!it.price) continue;
        items.push({ room: room.type ?? '', section: sec.kind ?? '', group: g.category ?? '', sub: g.subcategory ?? '', name: it.name ?? '', value: it.price,
          finish: it.shutter?.finish ?? null, colour: it.shutter?.colour ?? null });
      }
    } catch { /* a file being written: skip it this time */ }
  }
  return { items, quotes, note: { ...note, ok: quotes > 0, detail: `${note.detail}: ${quotes} quotes, ${items.length} lines` } };
}

export interface LiveSku { sku_id: string; code: string; name: string; kind: string; category_code: string; module_code: string | null; module_class: string | null; finishes: string[]; words: string }
/** the live catalogue: each SKU with the library module it was made from and the finishes its shutters offer */
export async function liveSkus(): Promise<LiveSku[]> {
  const list = await rows<{ sku_id: string; code: string; name: string; kind: string; category_code: string; module_code: string | null; module_class: string | null; finishes: string[] | null }>(
    `select sku_id, code, name, kind::text as kind, category_code, geometry->'module'->>'code' as module_code, geometry->'module'->>'module_class' as module_class,
            (select array_agg(distinct o->>'finish') from jsonb_array_elements(slots) sl, jsonb_array_elements(sl->'options') o where sl->>'slot_key' = 'shutter') as finishes
       from v_catalogue`);
  return list.map((s) => ({ ...s, finishes: s.finishes ?? [], words: `${s.code} ${s.name} ${s.category_code} ${s.module_class ?? ''}`.toLowerCase() }));
}

export interface PriceCheck { code: string; sku_id: string; name: string; price: number; hold_mrp: number; status: 'under' | 'in' | 'over'; at_max: number | null; seen_in_quotes: number }
/** each live unit's price against the margin policy, as SKU Creator's last export to SpaceCraft worked it out */
export function priceChecks(): { checks: PriceCheck[]; note: SourceNote } {
  const file = path.join(SC, 'data/hl_catalogue.js');
  const note: SourceNote = { id: 'margin', label: 'Margin check on each live unit (market-rate costs)', basis: 'estimate', ok: false, detail: 'SKU Creator export, SpaceCraft prototype-3/data/hl_catalogue.js' };
  try {
    const src = fs.readFileSync(file, 'utf8');
    const o = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1)) as { items?: { code: string; sku_id: string; name: string; price?: number; seen_in_quotes?: number; price_check?: { hold_mrp: number; status: PriceCheck['status']; at_max: number | null } }[]; generated?: string };
    const checks = (o.items ?? []).filter((x) => x.price_check && x.price).map((x) => ({ code: x.code, sku_id: x.sku_id, name: x.name, price: x.price!, hold_mrp: x.price_check!.hold_mrp,
      status: x.price_check!.status, at_max: x.price_check!.at_max, seen_in_quotes: x.seen_in_quotes ?? 0 }));
    return { checks, note: { ...note, ok: true, detail: `${note.detail}: ${checks.length} units` } };
  } catch { return { checks: [], note: { ...note, detail: `${note.detail} could not be read` } }; }
}

export interface LibraryModule { id: number; code: string; name: string; module_class: string; category_code: string | null }
export async function libraryModules(): Promise<LibraryModule[]> {
  return rows<LibraryModule>(`select id, code, name, module_class, category_code from nucleus_module where enabled order by code`);
}

export interface Theme { id: string; title: string; says: string; decks: { deck: string; slides: string }[]; finishes?: string[]; words?: string[]; shades?: string[]; weight: number; weight_by?: string | null }
/** where the catalogue team says it is going (the Townhall decks), with each theme's weight (1 unless PD set one) */
export async function direction(): Promise<{ themes: Theme[]; source: string; note: SourceNote }> {
  const file = path.join(PROJECT_ROOT, 'catalogues/direction-townhalls-2026.json');
  const note: SourceNote = { id: 'direction', label: 'Catalogue Townhall decks, Apr to Jul 2026', basis: 'real', ok: false, detail: 'catalogues/direction-townhalls-2026.json' };
  if (!fs.existsSync(file)) return { themes: [], source: '', note: { ...note, detail: `${note.detail} is missing` } };
  const doc = JSON.parse(fs.readFileSync(file, 'utf8')) as { source: string; themes: Omit<Theme, 'weight'>[] };
  const w = new Map((await rows<{ theme: string; weight: number; by_name: string }>(`select theme, weight, by_name from catalogue_theme_weight`)).map((r) => [r.theme, r]));
  return { source: doc.source, themes: doc.themes.map((t) => ({ ...t, weight: w.get(t.id)?.weight ?? 1, weight_by: w.get(t.id)?.by_name ?? null })),
    note: { ...note, ok: true, detail: `${note.detail}: ${doc.themes.length} themes` } };
}

export interface BoardShade { code: string; name: string; finish_code: string; status: string; on_sheet: boolean; has_swatch: boolean; hl_code: string | null; source: string | null }
export async function shades(): Promise<BoardShade[]> {
  return rows<BoardShade>(`select code, name, finish_code, status::text as status, sheet is not null as on_sheet, preview_hex is not null as has_swatch, hl_code, source from shade`);
}

export interface HomeSignal { file: string; test: boolean; cuts: { what: string; units: number; price: number }[]; units: string[]; wants: string[]; avoid: string[] }
/** SpaceCraft's saved homes: what designs use, what budget fitting took out, what briefs ask for. Every saved home here is a
 *  sample, template or Ben-T test home, so all of it is test data. */
export function homes(): { homes: HomeSignal[]; note: SourceNote } {
  const dir = path.resolve(SC, '../spacecraft-homes');
  const note: SourceNote = { id: 'homes', label: "SpaceCraft's saved homes (samples and test journeys)", basis: 'test', ok: false, detail: 'SpaceCraft Alterego/spacecraft-homes' };
  if (!fs.existsSync(dir)) return { homes: [], note: { ...note, detail: `${note.detail} is missing` } };
  const out: HomeSignal[] = [];
  const strs = (v: unknown): string[] => (Array.isArray(v) ? v.flatMap((x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' && 'text' in x ? [String((x as { text: unknown }).text)] : x && typeof x === 'object' && 'what' in x ? [String((x as { what: unknown }).what)] : [])) : []);
  for (const file of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    try {
      const h = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as Record<string, any>;
      const d = h.design ?? {}, b = h.brief ?? d.brief ?? {};
      out.push({
        file, test: true,
        cuts: (d.addBack ?? []).map((c: { what?: string; units?: unknown[]; price?: number }) => ({ what: c.what ?? 'units', units: c.units?.length ?? 0, price: c.price ?? 0 })),
        units: (d.modules ?? []).map((m: { t?: string }) => m.t).filter(Boolean),
        wants: [...strs(b.needs?.must_haves), ...strs(b.needs?.wants)], avoid: [...strs(b.look?.avoid), ...strs(b.look?.disliked)],
      });
    } catch { /* being written */ }
  }
  return { homes: out, note: { ...note, ok: true, detail: `${note.detail}: ${out.length} homes, all samples or test journeys` } };
}

export interface Defect { module: string; part: string; type: string; qty: number }
/** parts reported missing or defective, and snags, by module, from Homebook's sandbox ledger (test journeys) */
export async function defects(): Promise<{ defects: Defect[]; note: SourceNote }> {
  const note: SourceNote = { id: 'defects', label: "Homebook sandbox: missing and defective parts, snags (test journeys)", basis: 'test', ok: false, detail: `${LEDGER}/api/events/live` };
  try {
    const r = await fetch(`${LEDGER}/api/events/live?since=0`, { signal: AbortSignal.timeout(4000) });
    const data = await r.json() as { events?: { type: string; data?: Record<string, unknown> }[] } | { type: string; data?: Record<string, unknown> }[];
    const ev = Array.isArray(data) ? data : data.events ?? [];
    const out: Defect[] = [];
    for (const e of ev) {
      if (e.type === 'items.requested' && e.data?.moduleId) out.push({ module: String(e.data.moduleId), part: String(e.data.part ?? 'part'), type: String(e.data.type ?? 'missing'), qty: Number(e.data.qty) || 1 });
      if (e.type === 'snag.raised' && e.data?.module) out.push({ module: String(e.data.module), part: String(e.data.product ?? 'part'), type: `snag: ${String(e.data.type ?? '')}`.trim(), qty: 1 });
    }
    return { defects: out, note: { ...note, ok: true, detail: `${note.detail}: ${out.length} reports` } };
  } catch { return { defects: [], note: { ...note, detail: `${note.detail} is not answering (start the sandbox with npm run up)` } }; }
}

export interface Ask { app: string; kind: string; text: string; room: string | null; times: number; last: string }
export async function asks(): Promise<{ asks: Ask[]; note: SourceNote }> {
  const list = await rows<Ask>(`select app, kind, lower(text) as text, room, count(*)::int as times, max(at)::text as last
      from catalogue_ask where found = 0 or kind <> 'search' group by app, kind, lower(text), room order by times desc, last desc limit 200`);
  const n = list.reduce((a, x) => a + x.times, 0);
  return { asks: list, note: { id: 'asks', label: 'Asks the catalogue could not answer (reported by the apps)', basis: 'collected', ok: true,
    detail: n ? `${n} since collecting began` : 'none yet: SpaceCraft\'s Add panel reports a search that finds nothing' } };
}
