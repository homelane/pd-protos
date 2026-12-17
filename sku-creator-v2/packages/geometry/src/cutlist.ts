// Cut list and bill of materials from the Geometry IR. Every part with a `cut`
// spec becomes a panel, profile, glass piece or hardware line. Panels are
// grouped when identical and nested onto standard boards with a simple shelf
// packer to estimate sheets. Pure: runs in the browser and on the server.

import { HL_SPEC } from './standards.js';
import { partExtent, type CutSpec, type GeometryIR, type Part } from './ir.js';
import type { HardwareLine } from './types.js';

/** the standard board sheet (standards.ts HL_SPEC.sheet: 2440 x 1220 mm, the world's most common panel size) */
export const SHEET = { length: HL_SPEC.sheet.length, width: HL_SPEC.sheet.width, trim: 10, kerf: 4 } as const;

export interface CutPanel {
  group: CutSpec['group'];
  name: string;
  qty: number;
  length: number;     // mm, the longer face dimension
  width: number;      // mm
  thickness: number;  // mm
  material: string;   // substrate, or 'Substrate not stated'
  finish: string;     // shade + finish, or 'Finish not set'
  band_long: number;  // banded edges along the length
  band_short: number; // banded edges along the width
  grain: 'length' | 'width' | 'none';
  /** edge-band length for all pieces of this line, mm */
  band_mm: number;
  /** edge band matches the visible face */
  band_finish: string;
}

export interface SheetPlacement { x: number; y: number; w: number; h: number; label: string; rotated: boolean }
export interface BoardSummary {
  material: string; thickness: number; finish: string;
  pieces: number; area_sqm: number;
  /** board area as a fraction of one sheet (what this unit uses in a larger job) */
  sheet_share: number;
  /** whole sheets if this unit were cut on its own, and how full they'd be */
  sheets: number; utilisation: number;
  layouts: SheetPlacement[][];
  oversize: string[];
}

export interface CutList {
  panels: CutPanel[];
  boards: BoardSummary[];
  worktops: CutPanel[];
  glass: { name: string; qty: number; length: number; width: number; thickness: number }[];
  profiles: { name: string; pieces: number; metres: number; cuts: number[] }[];
  hardware: { name: string; qty: number; unit: string; source: 'geometry' | 'rule' }[];
  edge_band: { finish: string; thickness: number; metres: number }[];
  totals: { panels: number; board_area_sqm: number; sheet_share: number; edge_band_m: number };
  notes: string[];
}

export interface CutListContext {
  /** substrate name for a slot (from the slot's substrate code) */
  materialFor: (slot?: string) => string | null;
  /** finish name for a slot (default shade, or the preview pick) */
  finishFor: (slot?: string) => string | null;
  hardware?: (HardwareLine & { brand?: string })[];
  metrics?: Record<string, number>;
}

/** "Frosty White (Prelam)" + "Walnut (Prelam)" -> "Frosty White / Walnut (Prelam)" */
function twoTone(a: string | null, b?: string | null): string {
  if (b === undefined) return a ?? 'Finish not set';
  const A = a ?? 'not set', B = b ?? 'not set';
  if (A === B) return A;
  const ma = /^(.*) \((.*)\)$/.exec(A), mb = /^(.*) \((.*)\)$/.exec(B);
  return ma && mb && ma[2] === mb[2] ? `${ma[1]} / ${mb[1]} (${ma[2]})` : `${A} / ${B}`;
}

const BOARD_GROUPS = new Set<CutSpec['group']>(['carcass', 'back', 'shelf', 'front', 'plinth', 'drawer']);
const ORDER: CutSpec['group'][] = ['carcass', 'back', 'shelf', 'drawer', 'front', 'plinth'];
const r1 = (x: number) => Math.round(x);

function dims(p: Part) {
  const e = partExtent(p);
  return [e.max[0] - e.min[0], e.max[1] - e.min[1], e.max[2] - e.min[2]] as const;
}

/** Face size and thickness of a board part, with bands and grain mapped onto length / width. */
function faceOf(p: Part) {
  const d = dims(p);
  const axes = ['x', 'y', 'z'] as const;
  const tAxis = d.indexOf(Math.min(...d));
  const [a, b] = [0, 1, 2].filter((i) => i !== tAxis);
  const [lAxis, wAxis] = d[a] >= d[b] ? [a, b] : [b, a];
  const band = p.cut?.band ?? {};
  const grain = p.cut?.grain;
  return {
    length: r1(d[lAxis]), width: r1(d[wAxis]), thickness: r1(d[tAxis]),
    band_long: band[axes[lAxis]] ?? 0, band_short: band[axes[wAxis]] ?? 0,
    grain: (grain === axes[lAxis] ? 'length' : grain === axes[wAxis] ? 'width' : 'none') as CutPanel['grain'],
  };
}

/**
 * First-fit-decreasing shelf packing on a trimmed sheet. Pieces with grain
 * keep their orientation (grain along the sheet length); others may rotate.
 */
function nest(pieces: { l: number; w: number; label: string; grain: boolean }[]) {
  const L = SHEET.length - 2 * SHEET.trim, W = SHEET.width - 2 * SHEET.trim, k = SHEET.kerf;
  type Shelf = { y: number; h: number; x: number };
  const sheets: { shelves: Shelf[]; used: number; placed: SheetPlacement[] }[] = [];
  const oversize: string[] = [];
  const sorted = [...pieces].sort((p, q) => Math.max(q.l, q.w) - Math.max(p.l, p.w) || q.l * q.w - p.l * p.w);
  for (const pc of sorted) {
    // orientations: (along sheet length, across sheet width)
    const opts: [number, number, boolean][] = [[pc.l, pc.w, false]];
    if (!pc.grain) opts.push([pc.w, pc.l, true]);
    const fits = opts.filter(([a, b]) => a <= L && b <= W);
    if (!fits.length) { oversize.push(`${pc.label} ${pc.l} x ${pc.w}`); continue; }
    let done = false;
    for (const sh of sheets) {
      for (const shelf of sh.shelves) {
        const o = fits.find(([a, b]) => b <= shelf.h && shelf.x + a <= L);
        if (o) { sh.placed.push({ x: shelf.x, y: shelf.y, w: o[0], h: o[1], label: pc.label, rotated: o[2] }); shelf.x += o[0] + k; done = true; break; }
      }
      if (done) break;
      const o = fits.sort((p, q) => p[1] - q[1])[0];
      if (sh.used + o[1] <= W) {
        sh.shelves.push({ y: sh.used, h: o[1], x: o[0] + k });
        sh.placed.push({ x: 0, y: sh.used, w: o[0], h: o[1], label: pc.label, rotated: o[2] });
        sh.used += o[1] + k;
        done = true;
        break;
      }
    }
    if (!done) {
      const o = fits.sort((p, q) => p[1] - q[1])[0];
      sheets.push({ shelves: [{ y: 0, h: o[1], x: o[0] + k }], used: o[1] + k, placed: [{ x: 0, y: 0, w: o[0], h: o[1], label: pc.label, rotated: o[2] }] });
    }
  }
  return { layouts: sheets.map((s) => s.placed), oversize };
}

/** The same shelf packer for pieces cut elsewhere (Nucleus's own panels): whole sheets, and what does not fit one. */
export const nestOnSheets = nest;

/** "2 per shutter", "1 pair per drawer", "4 per unit" -> quantity from the geometry's counts. */
function ruleQty(rule: string | null | undefined, m: Record<string, number>): { qty: number; unit: string } | null {
  const x = /(\d+)\s*(pairs?|sets?|nos?|pcs?)?\s*per\s*(shutter|drawer|flap|unit|door|shelf|shelve|rail)s?/i.exec(rule ?? '');
  if (!x) return null;
  const per = x[3].toLowerCase();
  const key: Record<string, string> = { door: 'shutters', shutter: 'shutters', drawer: 'drawers', flap: 'flaps', shelf: 'shelves', shelve: 'shelves', rail: 'rails' };
  const count = per === 'unit' ? 1 : m[key[per]] ?? 0;
  const unit = x[2] ? x[2].toLowerCase().replace(/s$/, '') : 'no.';
  return { qty: Number(x[1]) * count, unit: unit === 'pair' ? 'pairs' : unit === 'set' ? 'sets' : 'no.' };
}

export function cutList(ir: GeometryIR, ctx: CutListContext): CutList {
  const panels = new Map<string, CutPanel>();
  const worktops = new Map<string, CutPanel>();
  const glass = new Map<string, CutList['glass'][number]>();
  const profiles = new Map<string, CutList['profiles'][number]>();
  const hardware = new Map<string, CutList['hardware'][number]>();
  const notes: string[] = [];
  const missingSubstrate = new Set<string>();

  for (const p of ir.parts) {
    const c = p.cut;
    if (!c || p.context) continue;
    if (BOARD_GROUPS.has(c.group) || c.group === 'worktop') {
      const f = faceOf(p);
      // its slot's board; else the board its construction names; else, a carcass panel, the carcass's board (a console's
      // top and ends on their finish's slot are carcass board under it)
      const material = ctx.materialFor(p.slot) ?? c.material ?? (c.group === 'carcass' ? ctx.materialFor('carcass') : null) ?? 'Substrate not stated';
      if (material === 'Substrate not stated' && c.group !== 'worktop') missingSubstrate.add(c.group === 'front' ? 'fronts' : c.name.toLowerCase());
      const finish = twoTone(ctx.finishFor(p.slot), p.slot2 ? ctx.finishFor(p.slot2) : undefined);
      const band_finish = ctx.finishFor(p.slot) ?? 'Finish not set';
      // a part cut as pieces (a bead frame in strips): each its own line
      if (c.pieces?.length) {
        for (const pc of c.pieces) {
          const key = [c.group, c.name, pc.length, pc.width, pc.thickness ?? f.thickness, material, finish].join('|');
          const prev = panels.get(key);
          if (prev) prev.qty += pc.qty;
          else panels.set(key, { group: c.group, name: c.name, qty: pc.qty, length: r1(pc.length), width: r1(pc.width), thickness: r1(pc.thickness ?? f.thickness), band_long: 0, band_short: 0, grain: 'none', material, finish, band_finish, band_mm: 0 });
        }
        continue;
      }
      const line: CutPanel = { group: c.group, name: c.name, qty: 1, ...f, material, finish, band_finish, band_mm: f.band_long * f.length + f.band_short * f.width };
      const key = [c.group, c.name, f.length, f.width, f.thickness, material, finish, f.band_long, f.band_short, f.grain].join('|');
      const into = c.group === 'worktop' ? worktops : panels;
      const prev = into.get(key);
      if (prev) { prev.qty++; prev.band_mm += line.band_mm; } else into.set(key, line);
    } else if (c.group === 'glass') {
      const f = faceOf(p);
      const key = `${c.name}|${f.length}|${f.width}|${f.thickness}`;
      const prev = glass.get(key);
      if (prev) prev.qty++; else glass.set(key, { name: c.name, qty: 1, length: f.length, width: f.width, thickness: f.thickness });
    } else if (c.group === 'profile') {
      const len = r1(c.cutLength ?? Math.max(...dims(p)));
      const prev = profiles.get(c.name) ?? { name: c.name, pieces: 0, metres: 0, cuts: [] };
      prev.pieces++; prev.metres += len / 1000; prev.cuts.push(len);
      profiles.set(c.name, prev);
    } else if (c.group === 'hardware') {
      const prev = hardware.get(c.name) ?? { name: c.name, qty: 0, unit: 'no.', source: 'geometry' as const };
      prev.qty++;
      hardware.set(c.name, prev);
    }
  }

  // hardware stated on the SKU with a quantity rule
  for (const h of ctx.hardware ?? []) {
    const q = ruleQty(h.qty_rule, { ...(ctx.metrics ?? {}), ...ir.metrics });
    const name = `${h.brand ?? h.hardware_code} ${h.component}`.trim();
    // a stated rule replaces the same item counted from the geometry
    for (const k of [...hardware.keys()]) if (k.toLowerCase().startsWith(h.component.toLowerCase())) hardware.delete(k);
    if (q && q.qty > 0) hardware.set(name, { name, qty: q.qty, unit: q.unit, source: 'rule' });
    else if (!q) notes.push(`${name}: quantity rule "${h.qty_rule ?? ''}" is not one the cut list can count; add it by hand.`);
  }

  const panelList = [...panels.values()].sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group) || b.length * b.width - a.length * a.width);

  // boards: one entry per material + thickness + finish, nested onto sheets
  const byBoard = new Map<string, CutPanel[]>();
  for (const pl of panelList) {
    const k = `${pl.material}|${pl.thickness}|${pl.finish}`;
    byBoard.set(k, [...(byBoard.get(k) ?? []), pl]);
  }
  const boards: BoardSummary[] = [...byBoard.values()].map((lines) => {
    const pieces = lines.flatMap((l) => Array.from({ length: l.qty }, () => ({ l: l.length, w: l.width, label: l.name, grain: l.grain !== 'none' })));
    const areaSqm = lines.reduce((a, l) => a + (l.length * l.width * l.qty) / 1e6, 0);
    const { layouts, oversize } = nest(pieces);
    const sheetArea = (SHEET.length * SHEET.width) / 1e6;
    const placed = layouts.flat().reduce((a, pl) => a + (pl.w * pl.h) / 1e6, 0);
    return {
      material: lines[0].material, thickness: lines[0].thickness, finish: lines[0].finish,
      pieces: pieces.length, area_sqm: Math.round(areaSqm * 100) / 100,
      sheet_share: Math.round((areaSqm / sheetArea) * 100) / 100,
      sheets: layouts.length,
      utilisation: layouts.length ? Math.round((placed / (layouts.length * sheetArea)) * 100) : 0,
      layouts, oversize,
    };
  }).sort((a, b) => b.area_sqm - a.area_sqm);

  const bandMap = new Map<string, { finish: string; thickness: number; metres: number }>();
  for (const pl of panelList) {
    if (!pl.band_mm) continue;
    const k = `${pl.band_finish}|${pl.thickness}`;
    const prev = bandMap.get(k) ?? { finish: pl.band_finish, thickness: pl.thickness, metres: 0 };
    prev.metres += pl.band_mm / 1000;
    bandMap.set(k, prev);
  }
  const edge_band = [...bandMap.values()].map((e) => ({ ...e, metres: Math.round(e.metres * 10) / 10 }));

  if (missingSubstrate.size) notes.push(`Board material not stated for ${[...missingSubstrate].join(', ')}. Set a substrate on the finish slot.`);
  for (const b of boards) if (b.oversize.length) notes.push(`Larger than a ${SHEET.length} x ${SHEET.width} board: ${b.oversize.join('; ')}. Needs a longer board or a joint.`);
  notes.push(`Board thicknesses and clearances are the generator's typical conventions, not taken from a CID. Check against the CID before production.`);
  notes.push(`Sheets are a shelf-packing estimate on ${SHEET.length} x ${SHEET.width} mm boards with ${SHEET.kerf} mm kerf and ${SHEET.trim} mm trim, not an optimised nest. Edge band lengths exclude wastage.`);
  for (const n of ir.notes ?? []) if (/cut list/i.test(n)) notes.push(n);

  return {
    panels: panelList,
    boards,
    worktops: [...worktops.values()],
    glass: [...glass.values()],
    profiles: [...profiles.values()].map((p) => ({ ...p, metres: Math.round(p.metres * 100) / 100 })),
    hardware: [...hardware.values()],
    edge_band,
    totals: {
      panels: panelList.reduce((a, p) => a + p.qty, 0),
      board_area_sqm: Math.round(boards.reduce((a, b) => a + b.area_sqm, 0) * 100) / 100,
      sheet_share: Math.round(boards.reduce((a, b) => a + b.sheet_share, 0) * 100) / 100,
      edge_band_m: Math.round(edge_band.reduce((a, e) => a + e.metres, 0) * 10) / 10,
    },
    notes,
  };
}

export function hasCutList(ir: GeometryIR | null | undefined): boolean {
  return !!ir?.parts.some((p) => p.cut && BOARD_GROUPS.has(p.cut.group));
}

const csvCell = (v: unknown) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Flat CSV a workshop or optimiser can import: one row per panel line, then other materials. */
export function cutListCsv(cl: CutList, title = ''): string {
  const rows: unknown[][] = [];
  if (title) rows.push([title]);
  rows.push(['Group', 'Part', 'Qty', 'Length mm', 'Width mm', 'Thickness mm', 'Material', 'Finish', 'Edge band long', 'Edge band short', 'Grain']);
  for (const p of cl.panels) rows.push([p.group, p.name, p.qty, p.length, p.width, p.thickness, p.material, p.finish, p.band_long, p.band_short, p.grain]);
  for (const w of cl.worktops) rows.push(['worktop', w.name, w.qty, w.length, w.width, w.thickness, w.material, w.finish, w.band_long, w.band_short, w.grain]);
  for (const g of cl.glass) rows.push(['glass', g.name, g.qty, g.length, g.width, g.thickness, '', '', '', '', '']);
  rows.push([]);
  rows.push(['Profile', 'Pieces', 'Metres', 'Cut lengths mm']);
  for (const p of cl.profiles) rows.push([p.name, p.pieces, p.metres, p.cuts.join(' ')]);
  rows.push([]);
  rows.push(['Hardware', 'Qty', 'Unit']);
  for (const h of cl.hardware) rows.push([h.name, h.qty, h.unit]);
  rows.push([]);
  rows.push(['Board', 'Thickness mm', 'Finish', 'Pieces', 'Area m2', 'Share of a sheet', 'Sheets if cut alone']);
  for (const b of cl.boards) rows.push([b.material, b.thickness, b.finish, b.pieces, b.area_sqm, b.sheet_share, b.sheets]);
  rows.push([]);
  for (const n of cl.notes) rows.push([n]);
  return rows.map((r) => r.map(csvCell).join(',')).join('\n');
}

/** Names for codes, as the configurator's vocabulary has them. */
export interface CutListVocab {
  materials: { code: string; name: string }[];
  shades: { code: string; name: string; finish_code: string }[];
  finishes: { code: string; name: string }[];
  hardware?: { code: string; name: string }[];
}

/** The cut list context for a version's slots: substrate names, shade + finish names, hardware with brands. */
export function cutListContext(
  vocab: CutListVocab,
  slots: { slot_key: string; substrate_code?: string | null; default_shade_code?: string | null }[],
  picks: Record<string, string> = {},
  hardware: HardwareLine[] = [],
): CutListContext {
  const mat = new Map(vocab.materials.map((m) => [m.code, m.name]));
  const shade = new Map(vocab.shades.map((s) => [s.code, s]));
  const fin = new Map(vocab.finishes.map((f) => [f.code, f.name]));
  const brand = new Map((vocab.hardware ?? []).map((h) => [h.code, h.name]));
  return {
    materialFor: (slot) => { const s = slots.find((x) => x.slot_key === slot); return s?.substrate_code ? mat.get(s.substrate_code) ?? s.substrate_code : null; },
    finishFor: (slot) => {
      const s = slots.find((x) => x.slot_key === slot);
      const sh = shade.get(picks[slot ?? ''] ?? s?.default_shade_code ?? '');
      return sh ? `${sh.name} (${fin.get(sh.finish_code) ?? sh.finish_code})` : null;
    },
    hardware: hardware.map((h) => ({ ...h, brand: brand.get(h.hardware_code) })),
  };
}
