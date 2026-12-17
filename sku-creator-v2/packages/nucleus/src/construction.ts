// Stage N4: Nucleus's constructions as data (PD, 6 Nov 2026). Nucleus keeps each construction as rows: a panel's name,
// type, board thickness, and its width, height, depth and place as formulas in W, H, D (the module's size), T (the
// board), F and S (the base and its gap). Evaluated at a size, they are the module's panels, the same list Nucleus's
// cut list starts from. This reads and evaluates them, and compares them panel by panel with what V2's generator
// builds, so construction parity is a number, module by module, at the sizes a module is made at.
import type { DatabaseSync } from 'node:sqlite';
import { evalFormula } from '@v2/geometry';

export interface PanelRow {
  name: string; type: string; thickness: number;
  w: string; h: string; d: string; x: string; y: string; z: string;
  /** a leg, a drawing symbol, a panel in the shutter's finish, one whose face may show */
  leg: boolean; symbol: boolean; shutter_finish: boolean; exposed: boolean; internal: boolean; glass: boolean;
  section: string | null; core: number | null;
}
export interface Panel { name: string; type: string; thickness: number; w: number; h: number; d: number; x: number; y: number; z: number; row: PanelRow }

type Row = Record<string, any>;
const b = (x: unknown) => Number(x) === 1;

/** Each construction's panel rows, by construction id. */
export function constructionRows(stage: DatabaseSync): Map<number, PanelRow[]> {
  const out = new Map<number, PanelRow[]>();
  for (const r of stage.prepare('select * from cabinetconstructiontypeassemblies order by CCTID, CTAID').all() as Row[]) {
    const s = (x: unknown) => (x === null || x === undefined ? '' : String(x).trim());
    const row: PanelRow = {
      name: s(r.Component), type: s(r.PanelType), thickness: Number(r.Thickness) || 0, w: s(r.Width), h: s(r.Height), d: s(r.Depth), x: s(r.XOffset), y: s(r.YOffset), z: s(r.ZOffset),
      leg: b(r.IsLeg), symbol: b(r.IsSymbol), shutter_finish: b(r.UseShutterFinish), exposed: b(r.AllowExposed), internal: b(r.IsInternal), glass: b(r.IsGlass),
      section: s(r.Section) && s(r.Section) !== '-' ? s(r.Section) : null, core: r.CMID === null || r.CMID === '' || r.CMID === undefined ? null : Number(r.CMID),
    };
    const k = Number(r.CCTID);
    out.set(k, [...(out.get(k) ?? []), row]);
  }
  return out;
}

/** A construction's panels at a size. T is the carcass board (18 unless said); a row's own thickness is its board's. */
export function evaluate(rows: PanelRow[], size: { W: number; H: number; D: number; T?: number; F?: number; S?: number }): { panels: Panel[]; skipped: { name: string; why: string }[] } {
  const vars = { W: size.W, H: size.H, D: size.D, T: size.T ?? 18, F: size.F ?? 100, S: size.S ?? 0 };
  const panels: Panel[] = [], skipped: { name: string; why: string }[] = [];
  for (const r of rows) {
    // a leg is hardware; a "symbol" is a shaped panel (a Gola side, an L corner's top), a panel all the same
    if (r.leg) continue;
    const v = [r.w, r.h, r.d, r.x, r.y, r.z].map((f) => (f === '' ? 0 : evalFormula(f, vars)));
    if (v.some((n) => !Number.isFinite(n))) { skipped.push({ name: r.name, why: `a formula it cannot read (${[r.w, r.h, r.d, r.x, r.y, r.z].join(', ')})` }); continue; }
    if (v[0] <= 0 || v[1] <= 0 || v[2] <= 0) { skipped.push({ name: r.name, why: 'no size at this size' }); continue; }
    panels.push({ name: r.name, type: r.type, thickness: r.thickness, w: v[0], h: v[1], d: v[2], x: v[3], y: v[4], z: v[5], row: r });
  }
  return { panels, skipped };
}

/** A panel as its cut: its two faces' sides, longest first, and its board's thickness (a back panel's own 9 mm, not T). */
export function cutOf(p: { w: number; h: number; d: number; thickness?: number }): [number, number, number] {
  const s = [p.w, p.h, p.d].sort((a, b) => a - b);
  return [Math.round(s[2]), Math.round(s[1]), p.thickness ? Math.round(p.thickness) : Math.round(s[0])];
}

export interface Parity { exact: boolean; matched: number; nucleus_only: string[]; v2_only: string[] }
/** Nucleus's panels against V2's, by their cuts within a millimetre: what both have, what only one has. */
export function compare(nucleus: Panel[], v2: { name: string; size: number[] }[], tol = 1): Parity {
  const left = v2.map((p) => ({ name: p.name, cut: cutOf({ w: p.size[0], h: p.size[1], d: p.size[2] }) }));
  const used = new Set<number>(), nucleus_only: string[] = [];
  let matched = 0;
  for (const p of nucleus) {
    const c = cutOf(p);
    // the faces must agree; a thickness may differ only where V2's is its own board (8 mm back against 9)
    const i = left.findIndex((q, k) => !used.has(k) && Math.abs(q.cut[0] - c[0]) <= tol && Math.abs(q.cut[1] - c[1]) <= tol && Math.abs(q.cut[2] - c[2]) <= tol);
    if (i >= 0) { used.add(i); matched++; } else nucleus_only.push(`${p.name} ${c.join(' x ')}`);
  }
  const v2_only = left.filter((_, k) => !used.has(k)).map((q) => `${q.name} ${q.cut.join(' x ')}`);
  return { exact: !nucleus_only.length && !v2_only.length, matched, nucleus_only, v2_only };
}
