// A project's modular lines as the panels the factory cuts: each module drawn by V2's geometry at its line's size, its
// cut list (board, finish, edge band, grain) and its drilling (every hole, by face and edge), one Part per piece.
// Modular only (PD, 12 Nov 2026): a line whose code isn't a V2 module is left out, and said.
import { catalogue } from './catalogue.ts';
import { buildGeometry, cutList, cutListContext, drilling, type DrilledPanel, type DrillOp } from './v2.ts';

export interface Line { uid: string; code: string; label: string; room: string; w: number; h: number; d: number; qty: number; picks: Record<string, string> }
export interface Project {
  id: string; city: string; status: string;
  /** when the project became ready to produce (R2P), the move-in date the customer was given, and the dispatch date due */
  r2p: string | null; moveIn: string | null; dispatchDue: string | null;
  /** the factory Homebook holds for it, if any */
  factory: string | null;
  designVersion: number | null; bomVersion: number;
  lines: Line[];
  /** production started (Homebook's production_start task done) */
  started: boolean;
  /** the handover date the customer was last told (Homebook's promise), and the handover Homebook now expects */
  promised?: string | null; handoverExpected?: string | null;
  /** escalations still open in Homebook */
  escalations?: { level: string; about: string }[];
}

export interface Part {
  id: string; project: string; line: string; module: string; room: string; name: string; group: string;
  length: number; width: number; thickness: number;
  material: string; finish: string; board: string;
  /** which way the shade's grain runs on the panel: it keeps that way along the sheet's length */
  grain: 'length' | 'width' | 'none';
  band: { long: number; short: number; finish: string | null };
  /** its holes, in the panel's own frame (X along its length, Y along its width, seen on face A) */
  ops: DrillOp[];
  drilled: DrilledPanel | null;
  /** a value the app assumed because V2 states none, said */
  assumed?: string;
}

/** A piece the panel line doesn't cut from a sheet: PVC skirting (a run item, bought by the run and cut on site: PD,
 *  12 Nov 2026) or anything else V2 names no board for. */
export interface NotCut { project: string; module: string; name: string; size: string; why: string }

export const boardKey = (material: string, thickness: number, finish: string) => `${material}|${thickness}|${finish}`;
export const short = (projectId: string) => `P${projectId.replace(/\D/g, '').slice(-2)}`;

export interface Skipped { line: string; code: string; why: string }

/** Every piece of every modular line of a project. */
export function partsOf(p: Project): { parts: Part[]; skipped: Skipped[]; modules: number; notCut: NotCut[] } {
  const cat = catalogue(), parts: Part[] = [], skipped: Skipped[] = [], notCut: NotCut[] = [];
  const matName = new Map(cat.vocab.materials.map((x) => [x.code, x.name]));
  let n = 0, modules = 0;
  for (const ln of p.lines) {
    const m = cat.modules[ln.code];
    if (!m) { skipped.push({ line: ln.label, code: ln.code, why: 'not a V2 modular item' }); continue; }
    const keys = new Set(m.version.parameters.map((x) => x.key));
    const params: Record<string, number> = {};
    if (keys.has('width_mm') && ln.w) params.width_mm = ln.w;
    if (keys.has('height_mm') && ln.h) params.height_mm = ln.h;
    if (keys.has('depth_mm') && ln.d) params.depth_mm = ln.d;
    const ir = buildGeometry(m.version, params);
    if (!ir) { skipped.push({ line: ln.label, code: ln.code, why: 'V2 has no model of it' }); continue; }
    const cl = cutList(ir, cutListContext(cat.vocab, m.version.slots, ln.picks, m.version.hardware));
    const d = drilling(ir);
    for (let q = 0; q < Math.max(1, ln.qty); q++) {
      modules++;
      const used = new Set<DrilledPanel>();
      // the module's own board, for a slot V2 states no substrate for
      const sub = m.version.slots.find((x) => x.slot_key === 'carcass' && x.substrate_code) ?? m.version.slots.find((x) => x.substrate_code);
      const fallback = sub?.substrate_code ? matName.get(sub.substrate_code) ?? null : null;
      for (const cp of cl.panels) {
        const unnamed = !cp.material || /not stated/i.test(cp.material), unfinished = !cp.finish || /not set/i.test(cp.finish);
        if (unnamed && (unfinished || /pvc|skirting/i.test(cp.name))) {
          for (let k = 0; k < cp.qty; k++) notCut.push({ project: p.id, module: ln.code, name: cp.name, size: `${cp.length} x ${cp.width} x ${cp.thickness}`, why: /pvc|skirting/i.test(cp.name) ? 'PVC skirting: a run item, bought by the run and cut on site' : 'V2 names no board or finish for it' });
          continue;
        }
        const material = unnamed && fallback ? fallback : cp.material;
        const assumed = unnamed && fallback ? `V2 states no board for this part; taken as the module's ${sub!.slot_key} board, ${fallback}` : undefined;
        for (let k = 0; k < cp.qty; k++) {
          // the drilled panel that is this piece: same name, group and size (drilling and the cut list come from one model)
          const dp = d.panels.find((x) => !used.has(x) && x.name === cp.name && x.group === cp.group && x.length === cp.length && x.width === cp.width && x.thickness === cp.thickness) ?? null;
          if (dp) used.add(dp);
          parts.push({
            id: `${short(p.id)}-${String(++n).padStart(3, '0')}`, project: p.id, line: ln.uid, module: ln.code, room: ln.room,
            name: dp?.ref ?? cp.name, group: cp.group, length: cp.length, width: cp.width, thickness: cp.thickness,
            material, finish: cp.finish, board: boardKey(material, cp.thickness, cp.finish), grain: cp.grain,
            band: { long: cp.band_long, short: cp.band_short, finish: cp.band_finish ?? null },
            ops: dp?.ops ?? [], drilled: dp, ...(assumed ? { assumed } : {}),
          });
        }
      }
    }
  }
  return { parts, skipped, modules, notCut };
}
