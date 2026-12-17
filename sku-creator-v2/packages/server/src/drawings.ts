// Drawings (PD, 7 Nov 2026: "every drawing a designer or a factory needs comes with every configuration"): one live item
// at the Configurator's setting, drawn for the people who design with it and the factory that makes it. The views (plan,
// front and side elevations, a section) and the 3D come from V2's model of it; every drilled hole is the model's
// drilling, the same one the DXF and each panel's drill sheet are made from. A module priced by Nucleus's bill is cut
// as that bill cuts it: its cut list and bill of materials are Nucleus's own panels at this size (its rows, its drawer
// system's boxes, its internals), with Nucleus's SAP codes where the dump keeps one, and the drawing is checked against
// them panel by panel, so a difference is said rather than hidden. Nothing here is priced: no cost, rate or markup.
import { configure, type Configured, type Context, type NucleusCut, type PriceVersion, type Settings } from '@v2/engine';
import {
  cutListCsv, DIMENSIONED, drillingDxf, elevationSvg, nestOnSheets, panelSheetSvg, planSvg, sectionSvg, sectionX, SHEET, sideElevationSvg,
  machinePrograms, withHoles, type DrillPurpose, type GeometryIR, type Machine, type Part, type VersionFull,
} from '@v2/geometry';
import type { Master, StoredItem } from '@v2/store';
import { nucleusErpCodes, sapLines } from './factory.ts';
import { zip } from './zip.ts';

export interface DrawingsIn {
  item: StoredItem;
  /** the price version it is configured on (its Nucleus layer names Nucleus's parts), and the catalogue's context */
  version: PriceVersion; ctx: Context;
  shades: Master[]; finishes: Master[];
  setting: Settings;
  /** the role sees factory outputs (see.factory): the drill sheets, the cut list, the bill of materials, the files */
  factory: boolean;
}

const r2 = (x: number) => Math.round(x * 100) / 100;
const lc = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
/** "Prelam BWR Ply 18 mm, Nucleus base (V2 board bwr-plywood)" -> "Prelam BWR Ply 18 mm" */
const named = (label: string | undefined) => (label ?? '').replace(/(,|:) Nucleus base.*$/i, '').trim();
const titleCase = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

export interface CutRow {
  group: NucleusCut['group'] | string; name: string; qty: number; length: number; width: number; thickness: number | null;
  board: string; finish: string; inside: string | null; band: string; band_m: number;
}
export interface BoardRow { board: string; thickness: number | null; colour: string; pieces: number; area_sqm: number; sheets: number; utilisation: number; oversize: string[] }
export interface BomLine {
  kind: 'board' | 'laminate' | 'edge band' | 'hardware' | 'handle' | 'leg' | 'other';
  description: string; qty: number; unit: string;
  /** the panels or fronts it goes on */
  on: string[];
  /** Nucleus's own id for it ("hardware 10706"), and its SAP material code where the dump keeps one */
  nucleus: string | null; sap: string | null; basis: string;
}

/** Nucleus's ids behind a rate row, from its source ("... hardware 10706", "core material 10002 (Prelam BWR Ply), 18 mm"). */
function nucleusRef(source: string | undefined) {
  const s = source ?? '';
  const part = /\b(hardware|handle|leg) (\d+)\b/.exec(s);
  if (part) return { kind: part[1] as 'hardware' | 'handle' | 'leg', id: Number(part[2]), text: `${part[1]} ${part[2]}` };
  const core = /core material (\d+) \(([^)]+)\), ([\d.]+) mm/.exec(s);
  if (core) return { kind: 'board' as const, id: Number(core[1]), name: core[2], thk: Number(core[3]), text: `core material ${core[1]}` };
  const fin = /finish series (\d+) \(([^)]+)\)/.exec(s);
  if (fin) return { kind: 'laminate' as const, id: Number(fin[1]), name: fin[2], text: `finish series ${fin[1]}` };
  return null;
}

/** An item's drawings at a setting. */
export async function drawingsOf(i: DrawingsIn) {
  const it = i.item, v = it.version as VersionFull;
  const c: Configured = await configure(it, i.setting, { ...i.ctx, geometry: true });
  const ir = (c.ir ?? null) as GeometryIR | null;
  const shade = new Map(i.shades.map((m) => [m.code, m]));
  const finishName = new Map(i.finishes.map((m) => [m.code, String((m.data as { name?: string }).name ?? m.code)]));
  // a slot's shade: the setting's pick, the front's pick for any front-like slot, else the slot's own default
  const pickOf = (slot?: string | null) => (slot ? i.setting.picks?.[slot] ?? (/shutter|front|door/.test(slot) ? i.setting.picks?.shutter : undefined) ?? v.slots.find((s) => s.slot_key === slot)?.default_shade_code ?? null : null);
  const colorFor = (p: Part) => {
    if (!p.slot) return p.color ?? '#c8ccd1';
    const code = pickOf(p.slot);
    return (code && (shade.get(code)?.data as { hex?: string } | undefined)?.hex) || '#d8d2c8';
  };
  const shadeName = (code: string | null) => {
    if (!code) return null;
    const m = shade.get(code);
    const d = m?.data as { name?: string; finish_code?: string } | undefined;
    return d ? `${d.name ?? code}${d.finish_code ? ` (${finishName.get(d.finish_code) ?? d.finish_code})` : ''}` : code;
  };

  // the views, all from the one model at this setting
  const sx = ir ? sectionX(ir) : null;
  const views = ir ? {
    plan: planSvg(ir, { colorFor }),
    front: elevationSvg(ir, { colorFor, drilling: c.drilling ?? null, sectionAt: sx }),
    side: sideElevationSvg(ir, { colorFor }),
    section: sectionSvg(ir, { colorFor }),
  } : null;
  const size = ir ? { w: Math.round(ir.bounds.w), h: Math.round(ir.bounds.h), d: Math.round(ir.bounds.d) } : null;

  // the drilling: every hole, panel by panel; its drill sheets for a role that sees factory outputs
  const d = c.drilling ?? null;
  const numbered = d ? d.issues.map((issue, k) => ({ n: k + 1, issue })) : [];
  const holes = d ? d.panels.reduce((n, p) => n + p.ops.length, 0) : 0;
  const drilling = !d ? null : {
    holes, hinges: d.hinges, panels: d.panels.length, summary: d.summary, notes: d.notes,
    issues: numbered.map((x) => ({ n: x.n, level: x.issue.level, panel: x.issue.panel, message: x.issue.message })),
    hinge_marks: d.hinge_marks,
    sheets: !i.factory ? null : d.panels.map((p) => ({
      ref: p.ref, group: p.group, k: ir ? ir.parts.findIndex((x) => x.id === p.part) : -1, length: p.length, width: p.width, thickness: p.thickness, face_a: p.face_a, face_b: p.face_b, holes: p.ops.length,
      by: Object.fromEntries([...p.ops.reduce((m, o) => m.set(o.purpose, (m.get(o.purpose) ?? 0) + 1), new Map<DrillPurpose, number>())]),
      dimensioned: p.ops.filter((o) => DIMENSIONED.includes(o.purpose)).map((o) => ({ purpose: o.purpose, side: o.side, side_label: o.side_label, x: o.x, y: o.y, dia: o.dia, depth: o.depth })),
      svg: panelSheetSvg(p, { issues: numbered.filter((x) => x.issue.panel === p.ref) }),
    })),
  };

  // the cut list and the bill of materials: Nucleus's own where the module is priced by its bill, else the model's
  const cuts = c.basis === 'nucleus' && c.boq.price != null ? c.nucleus?.cuts ?? null : null;
  const rate = new Map(i.version.rates.map((r) => [r.key, r]));
  const nx = i.version.policy.nucleus;
  const colourOf = new Map<string, string[]>();
  for (const [k, b] of Object.entries(nx?.boards ?? {})) colourOf.set(b.key, [...(colourOf.get(b.key) ?? []), k.split('|')[1]]);
  const codes = nucleusErpCodes();
  const codeOf = (kind: string, id: number) => codes.find((x) => x.kind === kind && x.nucleus === id) ?? null;
  const boardName = (key: string | null) => {
    if (!key) return 'Board not stated';
    const cols = colourOf.get(key) ?? [];
    return `${named(rate.get(key)?.label) || key}${cols.length === 1 ? `, ${titleCase(cols[0])}` : ''}`;
  };
  const frontShade = shadeName(pickOf('shutter'));
  const notes: string[] = [];

  let cutList: { source: 'nucleus' | 'model'; panels: CutRow[]; boards: BoardRow[]; edge_band: { band: string; metres: number }[]; totals: { panels: number; area_sqm: number; sheets: number; edge_band_m: number }; notes: string[] } | null = null;
  let bom: { source: 'nucleus' | 'model'; lines: BomLine[]; coded: number; of: number } | null = null;
  let agree: { of: number; same: number; differs: { part: string; bill: string; drawn: string }[]; not_drawn: string[]; drawn_only: string[] } | null = null;

  if (cuts) {
    const panels: CutRow[] = cuts.map((x) => ({
      group: x.group, name: x.part, qty: 1, length: x.length, width: x.width, thickness: x.thickness,
      board: boardName(x.core),
      finish: x.group === 'front' ? `${frontShade ?? 'its shade'}: ${named(rate.get(x.face ?? '')?.label) || x.face}` : (colourOf.get(x.core ?? '') ?? []).length === 1 ? titleCase(colourOf.get(x.core!)![0]) : 'its board\'s colour',
      inside: x.back ? named(rate.get(x.back)?.label) || x.back : null,
      band: x.band ? `${named(rate.get(x.band)?.label) || x.band}, all four edges` : 'none', band_m: r2(x.band_m),
    }));
    const byBoard = new Map<string, NucleusCut[]>();
    for (const x of cuts) byBoard.set(x.core ?? '', [...(byBoard.get(x.core ?? '') ?? []), x]);
    const boards: BoardRow[] = [...byBoard].map(([key, xs]) => {
      const n = nestOnSheets(xs.map((x) => ({ l: x.length, w: x.width, label: x.part, grain: false })));
      const area = xs.reduce((a, x) => a + (x.length * x.width) / 1e6, 0);
      const sheets = n.layouts.length;
      return { board: named(rate.get(key)?.label) || key || 'not stated', thickness: xs[0].thickness, colour: (colourOf.get(key) ?? []).map(titleCase).join(' / ') || 'not stated', pieces: xs.length, area_sqm: r2(area), sheets, utilisation: sheets ? Math.round((area / (sheets * (SHEET.length * SHEET.width) / 1e6)) * 100) : 0, oversize: n.oversize };
    }).sort((a, b) => b.area_sqm - a.area_sqm);
    const bands = new Map<string, number>();
    for (const x of cuts) if (x.band) bands.set(x.band, (bands.get(x.band) ?? 0) + x.band_m);
    cutList = {
      source: 'nucleus', panels, boards,
      edge_band: [...bands].map(([k, m]) => ({ band: named(rate.get(k)?.label) || k, metres: r2(m) })),
      totals: { panels: panels.length, area_sqm: r2(boards.reduce((a, b) => a + b.area_sqm, 0)), sheets: boards.reduce((a, b) => a + b.sheets, 0), edge_band_m: r2([...bands.values()].reduce((a, b) => a + b, 0)) },
      notes: [
        `Nucleus's own panels at this size: each from its construction row's formula, its drawer system's and its internals' rows, as its bill prices them (${c.nucleus?.product_name ?? 'its product'}).`,
        `Sheets: a shelf-packing estimate on ${SHEET.length} x ${SHEET.width} mm boards, ${SHEET.kerf} mm kerf and ${SHEET.trim} mm trim, each board on its own, not a nest. Nucleus's rows state no grain, so any piece may turn.`,
        'Edge band: round all four edges of every banded panel, as Nucleus measures it; a thin back panel is not banded.',
      ],
    };

    // the bill of materials: the bill's lines, each material once, with Nucleus's id and SAP code where the dump has one
    const lines = new Map<string, BomLine>();
    const add = (k: string, l: BomLine, q: number, on: string) => {
      const x = lines.get(k);
      if (x) { x.qty = r2(x.qty + q); if (!x.on.includes(on)) x.on.push(on); } else lines.set(k, { ...l, qty: r2(q), on: [on] });
    };
    for (const l of c.boq.lines) {
      if (l.group === 'Edge band') continue;     // from the cuts below: each band in its own colour
      const row = rate.get(l.key), ref = nucleusRef(row?.source);
      // a panel's line is on that panel; a part on a front says which; the rest is the module's own kit
      const on = l.group === 'Hardware' ? (l.item.includes(':') ? l.item.split(':')[0] : l.item === 'Legs' ? 'its plinth' : 'its kit') : l.part ?? l.item;
      if (/^nx\.board\./.test(l.key)) {
        const cols = colourOf.get(l.key) ?? [];
        const sap = ref?.kind === 'board' && cols.length === 1 ? codes.find((x) => x.kind === 'board' && lc(x.name) === lc(`${ref.name} ${ref.thk} mm ${cols[0]}`)) ?? null : null;
        add(l.key, { kind: 'board', description: boardName(l.key), qty: 0, unit: l.unit, on: [], nucleus: ref?.text ?? null, sap: sap?.code ?? null, basis: sap ? `Nucleus ERP: ${sap.name}` : `no board of that name in Nucleus's ERP list` }, l.qty, on);
      } else if (/^nx\.finish\./.test(l.key)) {
        add(l.key, { kind: 'laminate', description: named(row?.label) || l.key, qty: 0, unit: l.unit, on: [], nucleus: ref?.text ?? null, sap: null, basis: "Nucleus's ERP list keeps no laminate codes" }, l.qty, on);
      } else {
        const kind = /^nx\.handle\./.test(l.key) ? 'handle' : /^nx\.leg\./.test(l.key) ? 'leg' : /^nx\.hardware\./.test(l.key) ? 'hardware' : 'other';
        const sap = ref && ref.kind !== 'board' && ref.kind !== 'laminate' ? codeOf(ref.kind, ref.id) : null;
        add(l.key, { kind, description: named(row?.label) || l.item, qty: 0, unit: l.unit, on: [], nucleus: ref?.text ?? null, sap: sap?.code ?? null, basis: sap ? `Nucleus ERP: ${sap.name}${sap.part_no ? ` (${sap.make ?? ''} ${sap.part_no})`.replace('( ', '(') : ''}` : ref ? `no SAP code for ${ref.text} in Nucleus's ERP list` : 'no Nucleus id on its rate' }, l.qty, on);
      }
    }
    for (const x of cuts) {
      if (!x.band) continue;
      const sap = x.band_id != null ? codeOf('edge band', x.band_id) : null;
      add(`${x.band}|${x.band_id ?? 'front'}`, {
        kind: 'edge band', description: sap ? `${named(rate.get(x.band)?.label) || x.band}, ${sap.name}` : named(rate.get(x.band)?.label) || x.band, qty: 0, unit: 'm', on: [], nucleus: x.band_id != null ? `edge band ${x.band_id}` : null,
        sap: sap?.code ?? null, basis: sap ? `Nucleus ERP: ${sap.name}${sap.make ? `, ${sap.make}` : ''}` : x.band_id == null ? "a front's band: Nucleus names its size, not its colour's part" : `no SAP code for edge band ${x.band_id} in Nucleus's ERP list`,
      }, x.band_m, x.part);
    }
    const order: BomLine['kind'][] = ['board', 'laminate', 'edge band', 'hardware', 'handle', 'leg', 'other'];
    const ls = [...lines.values()].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || b.qty - a.qty);
    bom = { source: 'nucleus', lines: ls, coded: ls.filter((x) => x.sap).length, of: ls.length };
    if (!codes.length) notes.push("Nucleus's SAP codes are not on this Mac (npm run nucleus:sap writes them): the bill of materials has none.");

    // the drawing against the bill: each of Nucleus's panels drawn at its size, or said
    const drawn = c.cutList?.panels ?? [];
    const dims = (a: number, b: number) => [Math.round(a), Math.round(b)].sort((p, q) => q - p);
    const differs: { part: string; bill: string; drawn: string }[] = [], notDrawn: string[] = [];
    let same = 0;
    for (const x of cuts) {
      const g = drawn.find((p) => lc(p.name) === lc(x.part));
      if (!g) { notDrawn.push(x.part); continue; }
      // its size and, where Nucleus states one, its board's thickness
      const [a, b] = dims(x.length, x.width), [p, q] = dims(g.length, g.width);
      const t = x.thickness != null && Math.abs(x.thickness - g.thickness) > 0.5;
      if (Math.abs(a - p) <= 1 && Math.abs(b - q) <= 1 && !t) same++;
      else differs.push({ part: x.part, bill: `${a} x ${b} x ${x.thickness ?? '?'}`, drawn: `${p} x ${q} x ${g.thickness}` });
    }
    const billed = new Set(cuts.map((x) => lc(x.part)));
    agree = { of: cuts.length, same, differs, not_drawn: notDrawn, drawn_only: [...new Set(drawn.filter((p) => !billed.has(lc(p.name))).map((p) => p.name))] };
  } else if (c.cutList) {
    const cl = c.cutList;
    cutList = {
      source: 'model',
      panels: cl.panels.map((p) => ({ group: p.group, name: p.name, qty: p.qty, length: p.length, width: p.width, thickness: p.thickness, board: p.material, finish: p.finish, inside: null, band: p.band_long + p.band_short ? `${p.band_finish}: ${p.band_long} long, ${p.band_short} short` : 'none', band_m: r2(p.band_mm / 1000) })),
      boards: cl.boards.map((b) => ({ board: b.material, thickness: b.thickness, colour: b.finish, pieces: b.pieces, area_sqm: b.area_sqm, sheets: b.sheets, utilisation: b.utilisation, oversize: b.oversize })),
      edge_band: cl.edge_band.map((e) => ({ band: `${e.finish}, ${e.thickness} mm`, metres: e.metres })),
      totals: { panels: cl.totals.panels, area_sqm: cl.totals.board_area_sqm, sheets: cl.boards.reduce((a, b) => a + b.sheets, 0), edge_band_m: cl.totals.edge_band_m },
      notes: cl.notes,
    };
    const sap = sapLines(c, v);
    bom = { source: 'model', lines: sap.map((s) => ({ kind: /^boards\./.test(s.from) ? 'board' : /^edge_band/.test(s.from) ? 'edge band' : /^hardware\./.test(s.from) ? 'hardware' : 'other', description: s.description, qty: s.qty, unit: s.uom, on: [], nucleus: null, sap: s.material, basis: s.basis })), coded: sap.filter((s) => s.material).length, of: sap.length };
    if (c.basis === 'nucleus') notes.push(`Nucleus's bill can't be made at this setting (${c.missing ?? 'no price'}), so the cut list is V2's model's, not Nucleus's.`);
  }
  if (cuts && c.nucleus?.drawers?.length) notes.push(`Drawer system${c.nucleus.drawers.length > 1 ? 's' : ''}: ${[...new Set(c.nucleus.drawers.map((x) => x.name))].join(', ')}. The model draws its drawers its own way; the cut list and bill of materials are the drawer system's own panels and parts.`);
  if (d) notes.push('Holes: typical System 32 and cam-and-dowel positions on V2\'s model, not a CID or a hardware template. Check before machining.');

  const title = `${it.code}${size ? ` ${size.w} x ${size.d} x ${size.h} mm` : ''}`;
  return {
    item: { sku_id: it.sku_id, version_id: it.version_id, code: it.code, name: it.name, category: it.category_code, generator: v.generator_key ?? null, closed: v.closed ?? null },
    title, size, basis: c.basis, product: c.nucleus?.product_name ?? null, front: frontShade, carcass: shadeName(pickOf('carcass')),
    views, model: !!ir, drilling, factory: i.factory,
    cut_list: i.factory ? cutList : cutList ? { source: cutList.source, totals: cutList.totals } : null,
    bom: i.factory ? bom : bom ? { source: bom.source, coded: bom.coded, of: bom.of } : null,
    agree, notes,
    // for the files and the pack (taken out of the JSON by the caller)
    files: { ir, drilling: d, cutList, bom, c, colorFor },
  };
}

export type Drawings = Awaited<ReturnType<typeof drawingsOf>>;

/** The model with every hole in it. */
export function holesModel(x: Drawings): GeometryIR | null {
  return x.files.ir && x.files.drilling ? withHoles(x.files.ir, x.files.drilling) : x.files.ir;
}

const csvCell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (rows: unknown[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n';

export function cutListFile(x: Drawings): string | null {
  const cl = x.files.cutList;
  if (!cl) return null;
  if (cl.source === 'model' && x.files.c.cutList) return cutListCsv(x.files.c.cutList, x.title);
  return csv([
    [x.title], ['Group', 'Part', 'Qty', 'Length mm', 'Width mm', 'Thickness mm', 'Board', 'Finish', 'Inside', 'Edge band', 'Edge band m'],
    ...cl.panels.map((p) => [p.group, p.name, p.qty, p.length, p.width, p.thickness ?? '', p.board, p.finish, p.inside ?? '', p.band, p.band_m]),
    [], ['Board', 'Thickness mm', 'Colour', 'Pieces', 'Area m2', 'Sheets if cut alone', 'Utilisation %'],
    ...cl.boards.map((b) => [b.board, b.thickness ?? '', b.colour, b.pieces, b.area_sqm, b.sheets, b.utilisation]),
    [], ['Edge band', 'Metres'], ...cl.edge_band.map((e) => [e.band, e.metres]),
    [], ...cl.notes.map((n) => [n]),
  ]);
}

export function bomFile(x: Drawings): string | null {
  const b = x.files.bom;
  if (!b) return null;
  return csv([
    [x.title], ['Kind', 'Material', 'Qty', 'Unit', 'SAP material', 'Nucleus id', 'On', 'Basis'],
    ...b.lines.map((l) => [l.kind, l.description, l.qty, l.unit, l.sap ?? '', l.nucleus ?? '', l.on.join('; '), l.basis]),
  ]);
}

export function panelsDxf(x: Drawings): string | null {
  return x.files.drilling ? drillingDxf(x.files.drilling, x.title) : null;
}

/** Every drilled panel as programs for one machine (Homag .mpr or Biesse .cix), in one zip with a README; null with no holes. */
export function machineZip(x: Drawings, machine: Machine): Buffer | null {
  const d = x.files.drilling;
  if (!d || !d.panels.some((p) => p.ops.length)) return null;
  const set = machinePrograms(d, machine, x.title);
  return zip([{ name: 'README.txt', text: set.readme }, ...set.programs.map((p) => ({ name: p.name, text: p.text }))]);
}

const esc = (t: unknown) => String(t ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

/** Every drawing on one page, to print or keep: the views, the hinges, each panel's drill sheet, the cut list and the
 *  bill of materials. */
export function drawingsPack(x: Drawings, o: { setting: string; generated: string }): string {
  const table = (head: string[], rows: unknown[][]) => `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
  const v = x.views, d = x.drilling, cl = x.files.cutList, b = x.files.bom;
  const fig = (t: string, svg: string) => `<figure><figcaption>${esc(t)}</figcaption>${svg}</figure>`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(x.title)} drawings</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Lato, Arial, sans-serif; color: #1f2a44; background: #fff; margin: 24px; }
  h1 { font-size: 20px; margin: 0 0 4px; } h2 { font-size: 16px; margin: 18px 0 8px; } h3 { font-size: 14px; margin: 10px 0 4px; }
  .small { font-size: 12px; color: #646363; margin: 4px 0; }
  .views { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
  figure { margin: 0; border: 1px solid #e4e1da; padding: 8px; } figcaption { font-size: 12px; color: #646363; } figure svg { width: 100%; height: 300px; }
  table { border-collapse: collapse; font-size: 11px; margin: 6px 0; width: 100%; } td, th { border: 1px solid #ddd; padding: 3px 6px; text-align: left; vertical-align: top; } th { background: #f4f4f4; }
  .sheet { break-inside: avoid; page-break-inside: avoid; margin-top: 14px; } .sheet svg { width: 100%; max-height: 60vh; }
  .issues li { font-size: 12px; } .issues .error { color: #E71C24; } .issues .warning { color: #B85C00; }
</style></head><body>
<h1>${esc(x.item.code)} ${esc(x.item.name)}</h1>
<p class="small">${esc(x.title)}. ${o.setting ? `Setting: ${esc(o.setting)}. ` : 'Its own setting. '}${x.front ? `Fronts: ${esc(x.front)}. ` : ''}${x.carcass ? `Carcass: ${esc(x.carcass)}. ` : ''}Made ${esc(o.generated)} by SKU Creator V2 from the same model and bill as its price; the DXF and CSV files are the same data.</p>
${v ? `<h2>Views</h2><div class="views">${fig('Front elevation, with hinges and the section line', v.front)}${fig('Side elevation, seen from the right', v.side)}${fig('Plan', v.plan)}${fig('Section A-A', v.section)}</div>` : '<p class="small">No model of its own: a bought piece.</p>'}
${d ? `<h2>Hinges</h2>${d.hinge_marks.length ? table(['Door', 'Hinge edge', 'Hinge', 'From door bottom (mm)', 'Plate on'], d.hinge_marks.map((m) => [m.door, m.edge, m.index, m.from_bottom, m.plate_on ?? 'no panel behind'])) : '<p class="small">No hinged doors.</p>'}
<h2>Review issues</h2>${d.issues.length ? `<ol class="issues">${d.issues.map((i) => `<li class="${i.level}">${esc(i.message)}</li>`).join('')}</ol>` : '<p class="small">No clashes found by the review rules.</p>'}` : ''}
${x.agree ? `<h2>The drawing against Nucleus's bill</h2><p class="small">${x.agree.same} of ${x.agree.of} of Nucleus's panels drawn at their size and thickness.${x.agree.differs.length ? ` Drawn otherwise, mm: ${esc(x.agree.differs.map((q) => `${q.part} (bill ${q.bill}, drawn ${q.drawn})`).join('; '))}.` : ''}${x.agree.not_drawn.length ? ` Not drawn as such: ${esc(x.agree.not_drawn.join('; '))}.` : ''}${x.agree.drawn_only.length ? ` Drawn, not on the bill: ${esc(x.agree.drawn_only.join('; '))}.` : ''}</p>` : ''}
${cl ? `<h2>Cut list (${cl.source === 'nucleus' ? "Nucleus's panels" : "V2's model"})</h2>${table(['Group', 'Part', 'Qty', 'L mm', 'W mm', 'T mm', 'Board', 'Finish', 'Inside', 'Edge band'], cl.panels.map((p) => [p.group, p.name, p.qty, p.length, p.width, p.thickness ?? '', p.board, p.finish, p.inside ?? '', p.band]))}
<h3>Boards</h3>${table(['Board', 'T mm', 'Colour', 'Pieces', 'Area m2', 'Sheets if cut alone', 'Utilisation %'], cl.boards.map((q) => [q.board, q.thickness ?? '', q.colour, q.pieces, q.area_sqm, q.sheets, q.utilisation]))}
${cl.notes.map((n) => `<p class="small">${esc(n)}</p>`).join('')}` : ''}
${b ? `<h2>Bill of materials</h2>${table(['Kind', 'Material', 'Qty', 'Unit', 'SAP material', 'Nucleus id', 'On'], b.lines.map((l) => [l.kind, l.description, l.qty, l.unit, l.sap ?? 'none in the dump', l.nucleus ?? '', l.on.slice(0, 6).join('; ') + (l.on.length > 6 ? ` and ${l.on.length - 6} more` : '')]))}<p class="small">${b.coded} of ${b.of} lines carry a SAP material code.</p>` : ''}
${x.notes.map((n) => `<p class="small">${esc(n)}</p>`).join('')}
${d?.sheets ? `<h2>Panels, drilled</h2><p class="small">Each panel seen from face A, origin at its lower left; X along its length, Y along its width, as in the DXF. Solid: drilled from face A; dashed: from face B; lines at an edge: horizontal bores.</p>${d.sheets.map((s) => `<section class="sheet"><h3>${esc(s.ref)} <span class="small">${s.length} x ${s.width} x ${s.thickness} mm, ${s.holes} holes</span></h3>${s.svg}</section>`).join('')}` : ''}
</body></html>`;
}
