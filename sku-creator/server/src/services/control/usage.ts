// How much each SKU and each input is used, by project stage, over the last six months. Two sources, chosen on the page:
// - 'sim': the simulated order book (catalogues/simulated-book-*.json; made up, says so everywhere), plus the data below;
// - 'data': only what is real or test: HomeLane's quotes (catalogues/quote-prices-2026-04.csv: module code and width)
//   and SpaceCraft's saved homes (samples and Ben-T test journeys, read as designs not yet booked).
// An input's use comes through the SKUs: a project uses a hinge because a unit in it is built with hinges; it uses a
// finish and a shade where its units offer the finish it chose, and a handle where its units carry one.

import fs from 'node:fs';
import path from 'node:path';
import { rows } from '../../db.js';
import { lastRelease } from '../catalogue.js';
import { usesId } from '../releaseDiff.js';
import { HANDLE_REF, parts, refOfFinish, type Parts, type SkuInfo } from './parts.js';

const PROJECT_ROOT = path.resolve(import.meta.dirname, '../../../..');
const PROTOS = path.resolve(PROJECT_ROOT, '..');
const SC = path.resolve(process.env.SPACECRAFT_DIR ?? path.join(PROTOS, 'SpaceCraft Alterego/prototype-3'));

export type Source = 'sim' | 'data';
export type Stage = 'designing' | 'booked' | 'production' | 'installation' | 'handed' | 'cancelled' | 'quoted';
/** between booking and installation: a switch-off can't take these away */
export const IN_FLIGHT: Stage[] = ['booked', 'production', 'installation'];
export const STAGE_LABEL: Record<Stage, string> = {
  designing: 'Designing, not booked', booked: 'Booked', production: 'In production', installation: 'Being installed',
  handed: 'Handed over', cancelled: 'Cancelled', quoted: 'Quoted',
};
export interface Project {
  id: string; basis: 'simulated' | 'test' | 'real'; stage: Stage; date: string; install_by: string | null;
  finish: string | null; shade: string | null; handle: string | null; lines: [string, number][]; label?: string;
}
export interface SourceNote { id: string; label: string; basis: 'simulated' | 'test' | 'real'; ok: boolean; detail: string }
export interface Agg {
  projects: number; units: number; by_stage: Partial<Record<Stage, number>>;
  /** projects in each of the six months to the as-of date, oldest first */
  months: number[]; last: string | null; in_flight: number; designs: number;
  /** in-flight project ids, latest install date first */
  flight_ids: string[]; last_install_by: string | null;
}
export interface Usage { source: Source; as_of: string; window_days: number; notes: SourceNote[]; projects: Project[]; by_ref: Map<string, Agg>; simulated: boolean }

const WINDOW = 182;
const csvSplit = (line: string) => { const out: string[] = []; let cur = '', q = false;
  for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; }
  out.push(cur); return out; };

function simBook(): { projects: Project[]; as_of: string | null; note: SourceNote } {
  const dir = path.join(PROJECT_ROOT, 'catalogues');
  const file = fs.readdirSync(dir).filter((n) => /^simulated-book-.*\.json$/.test(n)).sort().pop();
  const note: SourceNote = { id: 'sim', label: 'Simulated order book (made up)', basis: 'simulated', ok: false, detail: 'npm run simulate:book -w server makes one' };
  if (!file) return { projects: [], as_of: null, note };
  const b = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as { as_of: string; projects: { id: string; stage: Stage; booked: string | null; started: string; install_by: string | null;
    finish: string; shade: string | null; handle: string; lines: [string, number][] }[] };
  const projects = b.projects.map((p) => ({ id: p.id, basis: 'simulated' as const, stage: p.stage, date: p.booked ?? p.started, install_by: p.install_by,
    finish: p.finish, shade: p.shade, handle: p.handle, lines: p.lines }));
  return { projects, as_of: b.as_of, note: { ...note, ok: true, detail: `catalogues/${file}: ${projects.length} made-up projects, as of ${b.as_of}` } };
}

/** HomeLane's quote lines, each module matched to the live SKU of the same module and width (the nearest width when none). */
function quotes(p: Parts): { projects: Project[]; note: SourceNote } {
  const file = path.join(PROJECT_ROOT, 'catalogues/quote-prices-2026-04.csv');
  const note: SourceNote = { id: 'quotes', label: "HomeLane quotes (Apr 2026 price version)", basis: 'real', ok: false, detail: 'catalogues/quote-prices-2026-04.csv' };
  if (!fs.existsSync(file)) return { projects: [], note: { ...note, detail: `${note.detail} is missing` } };
  const text = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('"#') && !l.startsWith('#'));
  const head = csvSplit(text[0]), col = (k: string) => head.indexOf(k);
  const byQuote = new Map<string, Map<string, number>>();
  let matched = 0, lines = 0;
  for (const r of text.slice(1).map(csvSplit)) {
    const code = r[col('module_code')], w = Number(r[col('width_mm')]), qty = Number(r[col('qty')]) || 1;
    if (!code) continue;
    lines++;
    const same = p.skus.filter((s) => s.module_code && s.module_code.toLowerCase() === code.toLowerCase());
    if (!same.length) continue;
    const sku = same.reduce((a, b) => (Math.abs((a.width_mm ?? 0) - w) <= Math.abs((b.width_mm ?? 0) - w) ? a : b));
    const m = byQuote.get(r[col('quote')]) ?? new Map<string, number>();
    m.set(sku.code, (m.get(sku.code) ?? 0) + qty);
    byQuote.set(r[col('quote')], m);
    matched++;
  }
  // the price version's month stands in for when they were quoted
  const projects = [...byQuote].map(([q, m]) => ({ id: `HL-${q}`, basis: 'real' as const, stage: 'quoted' as const, date: '2026-04-15', install_by: null,
    finish: null, shade: null, handle: null, lines: [...m] as [string, number][], label: `HomeLane quote ${q}` }));
  return { projects, note: { ...note, ok: true, detail: `${note.detail}: ${projects.length} quotes, ${matched} of ${lines} module lines matched to a live SKU` } };
}

/** SpaceCraft's saved homes (samples and test journeys), each unit matched to its SKU through the last release. */
async function homes(): Promise<{ projects: Project[]; note: SourceNote }> {
  const dir = path.resolve(SC, '../spacecraft-homes');
  const note: SourceNote = { id: 'homes', label: "SpaceCraft's saved homes (samples and test journeys)", basis: 'test', ok: false, detail: 'SpaceCraft Alterego/spacecraft-homes' };
  if (!fs.existsSync(dir)) return { projects: [], note: { ...note, detail: `${note.detail} is missing` } };
  const rel = await lastRelease();
  const ids = (rel?.entries ?? []).filter((e) => e.canvas_id).map((e) => ({ id: e.canvas_id!, code: e.code })).sort((a, b) => b.id.length - a.id.length);
  const out: Project[] = [];
  for (const file of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    try {
      const h = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as { id?: string; project?: { rosterId?: string | null }; design?: { modules?: { t?: string }[]; skus?: { id?: string }[] } };
      const ts = [...(h.design?.modules ?? []).map((m) => m.t), ...(h.design?.skus ?? []).map((x) => x.id)].filter(Boolean) as string[];
      const m = new Map<string, number>();
      for (const t of ts) { const hit = ids.find((x) => usesId(t, x.id)); if (hit) m.set(hit.code, (m.get(hit.code) ?? 0) + 1); }
      if (!m.size) continue;
      const at = fs.statSync(path.join(dir, file)).mtime.toISOString().slice(0, 10);
      out.push({ id: h.project?.rosterId ?? file.replace(/\.json$/, ''), basis: 'test', stage: 'designing', date: at, install_by: null, finish: null, shade: null, handle: null,
        lines: [...m], label: `SpaceCraft home ${file.replace(/\.json$/, '')}` });
    } catch { /* being written */ }
  }
  return { projects: out, note: { ...note, ok: true, detail: `${note.detail}: ${out.length} designs with catalogue units, read as not booked` } };
}

/** the inputs one line of a project uses: what its SKU is built with, the project's finish, shade and handle where the SKU takes them */
function inputsOf(s: SkuInfo, p: Project): string[] {
  const out = new Set<string>();
  const takesFinish = p.finish != null && s.shutter_finishes.includes(p.finish);
  for (const u of s.uses) {
    if (u.how === 'built') {
      if (takesFinish && s.default_shutter && u.ref === refOfFinish(s.default_shutter)) { out.add(refOfFinish(p.finish!)); continue; }
      if (p.handle && HANDLE_REF[p.handle] && /^hardware:(handle|handle-long|knob)$/.test(u.ref)) { out.add(HANDLE_REF[p.handle]); continue; }
      out.add(u.ref);
    } else if (u.how === 'stated') out.add(u.ref);
    else if (u.how === 'default' && u.component === 'shutter') out.add(takesFinish && p.shade ? `shade:${p.shade}` : u.ref);
    else if (u.how === 'default') out.add(u.ref);
  }
  if (!s.costed && takesFinish && p.shade) out.add(`shade:${p.shade}`);
  return [...out];
}

const cache = new Map<string, { key: string; usage: Usage }>();

export async function usage(source: Source): Promise<Usage> {
  const p = await parts();
  const sim = source === 'sim' ? simBook() : null;
  const [q, h] = [quotes(p), await homes()];
  // a line under a SKU's old code (before it was re-coded to its family code) counts for the SKU it is now
  const aliasTo = new Map((await rows<{ old: string; now: string }>(`select a.code as old, s.code as now from sku_alias a join sku s on s.id = a.sku_id`)).map((r) => [r.old, r.now]));
  const key = `${p.fingerprint}|${sim?.note.detail ?? ''}|${h.note.detail}|${q.note.detail}|${aliasTo.size}`;
  const hit = cache.get(source);
  if (hit && hit.key === key) return hit.usage;
  const projects = [...(sim?.projects ?? []), ...q.projects, ...h.projects];
  const asOf = sim?.as_of ?? new Date().toISOString().slice(0, 10);
  const end = Date.parse(`${asOf}T00:00:00Z`), start = end - WINDOW * 864e5;
  const skuBy = new Map(p.skus.map((s) => [s.code, s]));
  const by_ref = new Map<string, Agg>();
  const agg = (ref: string) => {
    let a = by_ref.get(ref);
    if (!a) { a = { projects: 0, units: 0, by_stage: {}, months: [0, 0, 0, 0, 0, 0], last: null, in_flight: 0, designs: 0, flight_ids: [], last_install_by: null }; by_ref.set(ref, a); }
    return a;
  };
  for (const pr of projects) {
    const t = Date.parse(`${pr.date}T00:00:00Z`);
    // a real quote is counted whatever its date (there are three); everything else in the window only
    if (pr.basis !== 'real' && (t < start || t > end + 864e5)) continue;
    if (pr.stage === 'cancelled') continue;
    const refs = new Map<string, number>();
    for (const [code0, qty] of pr.lines) {
      const code = aliasTo.get(code0) ?? code0;
      refs.set(`sku:${code}`, (refs.get(`sku:${code}`) ?? 0) + qty);
      const s = skuBy.get(code);
      if (s) for (const r of inputsOf(s, pr)) refs.set(r, (refs.get(r) ?? 0) + qty);
    }
    const month = Math.min(5, Math.max(0, Math.floor(((t - start) / (end - start)) * 6)));
    for (const [ref, units] of refs) {
      const a = agg(ref);
      a.projects++; a.units += units;
      a.by_stage[pr.stage] = (a.by_stage[pr.stage] ?? 0) + 1;
      a.months[month]++;
      if (!a.last || pr.date > a.last) a.last = pr.date;
      if (IN_FLIGHT.includes(pr.stage)) {
        a.in_flight++; a.flight_ids.push(pr.id);
        if (pr.install_by && (!a.last_install_by || pr.install_by > a.last_install_by)) a.last_install_by = pr.install_by;
      }
      if (pr.stage === 'designing') a.designs++;
    }
  }
  const out: Usage = { source, as_of: asOf, window_days: WINDOW, notes: [...(sim ? [sim.note] : []), q.note, h.note], projects, by_ref, simulated: source === 'sim' };
  cache.set(source, { key, usage: out });
  return out;
}

export const EMPTY_AGG: Agg = { projects: 0, units: 0, by_stage: {}, months: [0, 0, 0, 0, 0, 0], last: null, in_flight: 0, designs: 0, flight_ids: [], last_install_by: null };
export const aggOf = (u: Usage, ref: string): Agg => u.by_ref.get(ref) ?? EMPTY_AGG;
