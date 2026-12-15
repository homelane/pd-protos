// The app's own store: the configuration (machine types, factories with their working pattern, route and machines),
// board stock (MSL and just in time), the planning rules, each project's priority and programme set by a person, and the
// batches made. One JSON file, written whole (atomically); the batches' files sit beside it under batches/<id>/. One
// process at a time.
import fs from 'node:fs';
import path from 'node:path';
import { DATA } from './paths.ts';

export type Make = 'homag' | 'biesse' | 'kdt' | 'other';
export type Format = 'mpr' | 'cix';
/** a beam saw's pattern file: PTX (Pattern Exchange), read through the saw's link software */
export type SawFormat = 'ptx';
/** The stages a modular panel goes through, in order. */
export const STAGES = ['cutting', 'edge banding', 'drilling', 'assembly', 'packing'] as const;
export type Stage = typeof STAGES[number];
/** What a stage's day is counted in: sheets cut, panels banded or drilled, modules assembled or packed. */
export const STAGE_UNIT: Record<Stage, 'sheets' | 'panels' | 'modules'> = { cutting: 'sheets', 'edge banding': 'panels', drilling: 'panels', assembly: 'modules', packing: 'modules' };

/** A kind of machine (a configuration row): the stage it serves and what it does there. */
export interface MachineType {
  id: string; name: string; stage: Stage;
  /** what it does, in a line (shown on the route) */
  does: string;
  /** cutting only: nests a whole sheet and drills its top face (a program per sheet), or cuts strips on a saw (a pattern) */
  cut?: 'nest' | 'saw';
  /** it reads a program file (MPR or CIX); else it works from the label's barcode or by hand */
  programs: boolean;
  /** a typical rate an hour, in the stage's unit: the default for a new machine of this type */
  per_hour: number;
}
export interface Machine {
  id: string; name: string;
  /** its machine type's id */
  type: string;
  make: Make;
  /** the program format it reads (KDT reads both MPR and CIX; a beam saw PTX); none for a machine that works by barcode or by hand */
  format: Format | SawFormat | null;
  /** its rate an hour, in its stage's unit (sheets, panels or modules) */
  per_hour: number;
  /** the share of its hours it really runs (loading, changeovers, breakdowns) */
  efficiency_pct: number;
  /** shifts it runs a day, when not the factory's */
  shifts?: number | null;
  active: boolean;
  /** days it is down (a breakdown, maintenance): no capacity from one day to the other, both in */
  down?: { from: string; to: string; note: string }[];
  /** a beam saw: its blade, trims, narrowest strip and cutting height, as its optimiser is set */
  saw?: SawSettings;
}
/** How a beam saw cuts, as Cut Rite (MA Interiors) and OptiPlanning (Avayukta) are set for it. */
export interface SawSettings {
  /** the blade's kerf, mm */
  kerf_mm: number;
  /** what comes off each edge of a sheet before the first part, mm (kerf included) */
  trim_mm: number;
  /** the narrowest strip it rips, mm: a narrower part is recut from a strip this wide */
  min_strip_mm: number;
  /** the cutting height: sheets cut at once are as many as fit in it, mm */
  book_mm: number;
  /** how deep a pattern cuts: 3 rips, crosscuts and recuts; 4 also cuts a recut row into parts (PTX RULE1, 1 to 9) */
  phases?: number;
  note: string;
}
/** A board's sheet size where it is not 2440 x 1220: matched on its material (a part of the name) and thickness. */
export interface SheetSize { material: string; thickness: number | null; length: number; width: number; note: string }
/** A stage of a factory's route: what happens, and the days it adds from cutting to dispatch. */
export interface Step { stage: Stage; lead_days: number; note: string }
/** A city a factory can supply beyond its own, with the extra days on the road (beyond the usual days at site). */
export interface Reach { city: string; extra_days: number }
export interface Factory {
  id: string; name: string; city: string;
  /** its region (South, West...): a factory in another region takes a project only as the buffer rules allow */
  region: string;
  /** the cities it is home to: no extra days on the road */
  serves: string[];
  /** cities further off it can supply as a backup, each with its extra days on the road */
  reach: Reach[];
  active: boolean; note: string;
  working: { days_per_week: number; shifts: number; hours_per_shift: number };
  route: Step[];
  machines: Machine[];
}
export interface Arrival { sheets: number; on: string; ref: string }
export interface StockRow {
  /** material|thickness|finish, as V2's cut list names a board */
  board: string;
  sap: string | null;
  /** MSL: held in stock to a minimum level and topped up; JIT: bought for the projects that need it */
  kind: 'msl' | 'jit';
  on_hand: number;
  /** the minimum stock level: below it, a top-up is raised */
  msl: number;
  /** what a top-up fills to */
  max: number;
  lead_days: number;
  arrivals: Arrival[];
}
export interface Rules {
  /** days from dispatch to handover: delivery, installation, QC and handover at site */
  site_days: number;
  /** cutting to dispatch for a factory with no route */
  make_days: number;
  /** a committed move-in date is never closer than this to handover (PD) */
  move_in_buffer_days: number;
  /** the programmes (Timeline's SOP, All-Set-Go to handover): mostly modular work, work with other trades, long work */
  programme: { short: number; standard: number; long: number; long_from_other_lines: number };
  /** what a late home costs a day (PD's figure; value removed for the public copy, set it in Settings) */
  late_cost_per_day: number;
  /** points per day late, per day of urgency inside the window, per day waiting since R2P, per open escalation level,
   *  and for a project a person escalated here */
  weights: { late: number; urgency: number; waiting: number; escalation: number; escalated: number };
  /** start within this many days of the latest start: "start now"; within at_risk_days: "at risk" */
  start_now_days: number; at_risk_days: number;
  /** how many days ahead counts as urgent */
  window_days: number;
  /** lead time for a board with no stock row */
  default_lead_days: number;
  /** the share of each stage's day kept free for remakes and rework (opened to urgent projects by the buffer rules) */
  reserve_pct: number;
  /** the buffer rules: when a project waits for its own factory and when another takes it */
  buffer: Buffer;
  /** who nests a batch's sheets: the platform's nester, or the nesting agent (Claude) under the same rules and checks,
   *  each board's answer used only if it keeps every rule, else that board is the platform's */
  nest_by?: 'rules' | 'agent';
}
export type CrossRegion = 'never' | 'late only' | 'always';
export interface Buffer {
  /** how many days ahead the plan is run, to give each project its slot and its handover */
  horizon_days: number;
  /** a project waits up to this many days for a slot at its own factory before another is looked at */
  wait_days: number;
  /** another factory takes it only if it hands over at least this many days sooner than waiting */
  min_gain_days: number;
  /** never send it further than this many extra days on the road */
  max_extra_days: number;
  /** a factory in another region: never, only for a project that would be late at home, or always */
  cross_region: CrossRegion;
  /** the reserve opens to a project that is late, escalated here or escalated in Homebook */
  reserve_for_urgent: boolean;
}
export interface Override { priority: 'normal' | 'escalated' | 'hold'; note: string; by: string; at: string; programme?: number | null }
export interface Purchase { board: string; sheets: number; for: string[]; raised: string; arrives: string; kind: 'jit' | 'msl top-up' }
export interface BatchIndex { id: string; date: string; made: string; factories: string[]; projects: string[]; sheets: number; sheets_alone: number; pushed: string | null;
  /** what each cutting machine and each factory's stage took in it: a later batch the same day has only what is left */
  loads?: Record<string, number> }

export interface State {
  machineTypes: MachineType[];
  factories: Factory[];
  stock: StockRow[];
  rules: Rules;
  overrides: Record<string, Override>;
  purchases: Purchase[];
  batches: BatchIndex[];
  /** projects already sent to a batch: never planned twice */
  planned: Record<string, string>;
  /** boards stocked at a size other than 2440 x 1220 */
  sheetSizes: SheetSize[];
}

/** Both factories' saws as their optimisers are set (12 Nov 2026 files): a 4.4 mm blade, 10 mm trims, strips no narrower
 *  than 55 mm, books up to 45 mm high (Cut Rite's MAT2 and OptiPlanning's SimulParam for the SEKTOR 230). */
export const DEFAULT_SAW: SawSettings = { kerf_mm: 4.4, trim_mm: 10, min_strip_mm: 55, book_mm: 45, phases: 4, note: "From the factory's Cut Rite and OptiPlanning settings, 12 Nov 2026" };
export const STANDARD_SHEET = { length: 2440, width: 1220 } as const;
/** Boards MA Interiors' Cut Rite board list stocks at 2440 x 1800 (12 Nov 2026). */
export const DEFAULT_SHEET_SIZES: SheetSize[] = [
  { material: 'HAZEL CAMBRIC', thickness: 7.3, length: 2440, width: 1800, note: "MA Interiors' Cut Rite board list, 12 Nov 2026" },
  { material: 'PLPB', thickness: 12, length: 2440, width: 1800, note: "MA Interiors' Cut Rite board list, 12 Nov 2026" },
];
/** A board's sheet: the first size whose material is in the board's name (any case) and whose thickness is its own. */
export function sheetSizeOf(st: Pick<State, 'sheetSizes'>, board: string): { length: number; width: number } {
  const [material, thick] = board.split('|'), name = (material ?? board).toUpperCase(), t = Number(thick);
  const hit = (st.sheetSizes ?? []).find((x) => name.includes(x.material.toUpperCase()) && (x.thickness == null || !Number.isFinite(t) || Math.abs(x.thickness - t) < 0.05));
  return hit ? { length: hit.length, width: hit.width } : { ...STANDARD_SHEET };
}
/** A saw's settings: the machine's own, else the first active beam saw's in the store, else the defaults. */
export function sawOf(st: Pick<State, 'factories'>, m?: Machine | null): SawSettings {
  if (m?.saw) return m.saw;
  for (const f of st.factories) for (const x of f.machines) if (x.active && x.type === 'beam-saw' && x.saw) return x.saw;
  return DEFAULT_SAW;
}

export const DEFAULT_RULES: Rules = {
  site_days: 10, make_days: 4, move_in_buffer_days: 3,
  programme: { short: 45, standard: 55, long: 75, long_from_other_lines: 6 },
  late_cost_per_day: 0, // value removed for the public copy
  weights: { late: 10, urgency: 3, waiting: 1, escalation: 25, escalated: 60 },
  start_now_days: 2, at_risk_days: 7, window_days: 21, default_lead_days: 7, reserve_pct: 10,
  buffer: { horizon_days: 14, wait_days: 2, min_gain_days: 1, max_extra_days: 3, cross_region: 'late only', reserve_for_urgent: true },
};

/** Kinds of machine on a modular line. Rates are typical figures, assumed until the factories give theirs. */
export const DEFAULT_MACHINE_TYPES: MachineType[] = [
  { id: 'nesting-cnc', name: 'Nesting CNC', stage: 'cutting', cut: 'nest', programs: true, per_hour: 3, does: 'Cuts every part out of a whole sheet and drills its top face, from one program per sheet' },
  { id: 'beam-saw', name: 'Beam saw', stage: 'cutting', cut: 'saw', programs: true, per_hour: 8, does: 'Rips sheets into strips and crosscuts them into parts, in books, from a PTX pattern file read through the saw\'s link software; every hole goes to the drilling centre' },
  { id: 'edge-bander', name: 'Edge bander', stage: 'edge banding', programs: false, per_hour: 60, does: 'Bands each part\'s edges as its label says' },
  { id: 'drilling-centre', name: 'Drilling centre', stage: 'drilling', programs: true, per_hour: 40, does: 'Drills edges and the other face, from a program per part read off its barcode' },
  { id: 'assembly', name: 'Assembly and QC bench', stage: 'assembly', programs: false, per_hour: 4, does: 'Dry-fits each module, fits hardware, checks it' },
  { id: 'packing', name: 'Packing line', stage: 'packing', programs: false, per_hour: 8, does: 'Packs each module flat with its hardware for dispatch' },
];

const route = (lead: [number, number, number, number, number]): Step[] => STAGES.map((stage, i) => ({ stage, lead_days: lead[i], note: '' }));

/** HomeLane's two modular factories in Bengaluru (PD, 8 Nov 2026). Machines, rates and shifts are assumed until the
 *  factories give their own. Both cut on beam saws from saw files (PD, 12 Nov 2026): a HOLZMA saw and KDT machines at
 *  MA Interiors, a Selco saw and Biesse machines at Avayukta; every hole on the drilling centre (MPR at MA, CIX at Avayukta). */
export const DEFAULT_FACTORIES: Factory[] = [
  {
    id: 'ma-interiors', name: 'MA Interiors', city: 'Bengaluru', region: 'South', serves: ['Bengaluru', 'Mysuru', 'Chennai'], reach: [], active: true,
    note: 'Machines, rates and shifts assumed until the factory gives its own.',
    working: { days_per_week: 6, shifts: 2, hours_per_shift: 8 },
    route: route([1, 1, 1, 1, 0]),
    machines: [
      { id: 'ma-saw-1', name: 'HOLZMA beam saw', type: 'beam-saw', make: 'homag', format: 'ptx', per_hour: 8, efficiency_pct: 80, active: true, saw: { ...DEFAULT_SAW, note: "Cut Rite at MA Interiors, 12 Nov 2026: blade 4.4, trims 10, books to 45 mm; narrowest strip as OptiPlanning's" } },
      { id: 'ma-band-1', name: 'KDT edge bander', type: 'edge-bander', make: 'kdt', format: null, per_hour: 45, efficiency_pct: 80, active: true },
      { id: 'ma-drill-1', name: 'KDT six-sided drilling centre', type: 'drilling-centre', make: 'kdt', format: 'mpr', per_hour: 35, efficiency_pct: 80, active: true },
      { id: 'ma-asm-1', name: 'Assembly and QC, 3 benches', type: 'assembly', make: 'other', format: null, per_hour: 6, efficiency_pct: 80, active: true },
      { id: 'ma-pack-1', name: 'Packing line', type: 'packing', make: 'other', format: null, per_hour: 8, efficiency_pct: 85, active: true },
    ],
  },
  {
    id: 'avayukta', name: 'Avayukta', city: 'Bengaluru', region: 'South', serves: ['Bengaluru', 'Hosur'], reach: [], active: true,
    note: 'Machines, rates and shifts assumed until the factory gives its own. A Selco saw reads Biesse XML (XML Link) or CPOUT (CP Link): whether it takes PTX is to be checked.',
    working: { days_per_week: 6, shifts: 1, hours_per_shift: 9 },
    route: route([1, 1, 1, 1, 1]),
    machines: [
      { id: 'av-saw-1', name: 'Biesse Selco beam saw', type: 'beam-saw', make: 'biesse', format: 'ptx', per_hour: 7, efficiency_pct: 80, active: true, saw: { ...DEFAULT_SAW, note: 'OptiPlanning at Avayukta for the SEKTOR 230, 12 Nov 2026: blade 4.4, trims 10, strips from 55, books to 45 mm' } },
      { id: 'av-band-1', name: 'Biesse edge bander', type: 'edge-bander', make: 'biesse', format: null, per_hour: 50, efficiency_pct: 80, active: true },
      { id: 'av-drill-1', name: 'Biesse drilling centre', type: 'drilling-centre', make: 'biesse', format: 'cix', per_hour: 30, efficiency_pct: 80, active: true },
      { id: 'av-asm-1', name: 'Assembly and QC, 2 benches', type: 'assembly', make: 'other', format: null, per_hour: 4, efficiency_pct: 80, active: true },
      { id: 'av-pack-1', name: 'Packing line', type: 'packing', make: 'other', format: null, per_hour: 6, efficiency_pct: 85, active: true },
    ],
  },
];

/** A machine's day, in its stage's unit: its rate an hour, the factory's hours, its shifts, its efficiency. */
export function dayCapacity(f: Factory, m: Machine): number {
  return Math.floor(m.per_hour * f.working.hours_per_shift * (m.shifts ?? f.working.shifts) * (m.efficiency_pct / 100));
}
/** Cutting to dispatch at a factory: its route's lead days. */
export const makeDays = (f: Factory | null | undefined, r: Rules) => (f?.route.length ? f.route.reduce((n, s) => n + s.lead_days, 0) : r.make_days);
/** How far a factory is from a city: 0 when it is home to it, its extra days on the road when it can reach it, else null. */
export function reachOf(f: Factory, city: string): number | null {
  if (f.city === city || f.serves.includes(city)) return 0;
  return f.reach.find((r) => r.city === city)?.extra_days ?? null;
}
/** Whether a factory works on a day: six days a week is Monday to Saturday, five Monday to Friday. */
export function worksOn(f: Factory, date: string): boolean {
  const dow = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday 0 ... Sunday 6
  return dow < f.working.days_per_week;
}
/** Whether a machine is down on a day. */
export const downOn = (m: Machine, date: string) => (m.down ?? []).some((d) => d.from <= date && date <= d.to);
export const typeOf = (st: { machineTypes: MachineType[] }, m: Machine) => st.machineTypes.find((t) => t.id === m.type);

const FILE = () => path.join(DATA(), 'state.json');
export const batchDir = (id: string) => path.join(DATA(), 'batches', id);

export function empty(): State {
  return { machineTypes: structuredClone(DEFAULT_MACHINE_TYPES), factories: structuredClone(DEFAULT_FACTORIES), stock: [], rules: structuredClone(DEFAULT_RULES), overrides: {}, purchases: [], batches: [], planned: {}, sheetSizes: structuredClone(DEFAULT_SHEET_SIZES) };
}

type OldMachine = { id: string; name: string; make: Make; kind?: string; format: Format | null; capacity?: number; active: boolean };
/** A store from before the configuration (12 Nov 2026): machines by kind with a day's capacity become typed machines. */
function upgrade(s: State): State {
  const kinds: Record<string, string> = { nesting: 'nesting-cnc', 'beam saw': 'beam-saw', 'edge bander': 'edge-bander', drilling: 'drilling-centre' };
  s.machineTypes ??= structuredClone(DEFAULT_MACHINE_TYPES);
  s.sheetSizes ??= structuredClone(DEFAULT_SHEET_SIZES);
  s.rules = { ...structuredClone(DEFAULT_RULES), ...s.rules, programme: { ...DEFAULT_RULES.programme, ...(s.rules?.programme ?? {}) }, weights: { ...DEFAULT_RULES.weights, ...(s.rules?.weights ?? {}) }, buffer: { ...DEFAULT_RULES.buffer, ...(s.rules?.buffer ?? {}) } };
  for (const f of s.factories) {
    const def = DEFAULT_FACTORIES.find((d) => d.id === f.id);
    f.region ??= def?.region ?? 'South';
    f.reach ??= [];
    f.working ??= structuredClone(def?.working ?? { days_per_week: 6, shifts: 1, hours_per_shift: 8 });
    f.route ??= structuredClone(def?.route ?? route([1, 1, 1, 1, 0]));
    f.machines = f.machines.map((m) => {
      const o = m as unknown as OldMachine & Partial<Machine>;
      if (o.type) { if (m.type === 'beam-saw' && !m.saw) m.saw = structuredClone(def?.machines.find((d) => d.id === m.id)?.saw ?? DEFAULT_SAW); return m; }
      const hours = f.working.hours_per_shift * f.working.shifts;
      return { id: o.id, name: o.name, type: kinds[o.kind ?? ''] ?? 'nesting-cnc', make: o.make, format: o.format, per_hour: Math.round(((o.capacity ?? 0) / hours) * 100) / 100, efficiency_pct: 100, active: o.active };
    });
  }
  return s;
}

export function load(): State {
  if (!fs.existsSync(FILE())) return empty();
  return upgrade({ ...empty(), ...JSON.parse(fs.readFileSync(FILE(), 'utf8')) as State });
}

export function save(s: State) {
  fs.mkdirSync(DATA(), { recursive: true });
  const tmp = `${FILE()}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(s, null, 1));
  fs.renameSync(tmp, FILE());
}
