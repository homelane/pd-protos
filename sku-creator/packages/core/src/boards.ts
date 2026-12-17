// Board options (PD, 19 Oct 2026: "a range of shutter boards for all the modules and a different price based on what
// material is chosen. We should have this built as a rule, and the pricing should be able to do that ... If a shutter
// can be both HDHMR or pre-lam, or whatever, and the principles allow for it, we should be open to accepting that.
// That should also be baked into the configuration engine"). Which boards a unit's carcass and fronts may be made of,
// by where it stands (its zone) and the finish on its fronts, and which it takes when none is chosen. SKU Creator
// costs each (costing.json board.<slot>=<board>), the rules check the chosen ones (std.board-choice), and SpaceCraft
// offers the same list on each unit, priced by those costs.

import { HL_SPEC } from './standards.js';
import type { MaterialSlot } from './types.js';

export type BoardZone = 'wet' | 'kitchen' | 'dry';

export const BOARD_ZONES: Record<BoardZone, { label: string; why: string; carcass: string[]; shutter: string[] }> = {
  wet: {
    label: 'Wet zone: sink, vanity, hob, dishwasher and utility units',
    why: 'They stand in water, steam or heat: the carcass is BWP plywood (IS 303 BWP or IS 710), a must-have (PD, 19 Oct 2026; the hob, dishwasher and utility units on 28 Oct, as plywood makers advise round the sink and hob); fronts are BWP plywood or HDHMR, the moisture-resistant grades (IS 14587 HMR).',
    carcass: ['bwp-plywood'], shutter: ['bwp-plywood', 'hdhmr'],
  },
  kitchen: {
    label: 'Kitchen',
    why: 'Heat, steam and spills at the counter: the carcass is plywood, BWR at the least; fronts on plywood or HDHMR. Particle board and plain MDF swell where water reaches them.',
    carcass: ['bwr-plywood', 'bwp-plywood'], shutter: ['bwr-plywood', 'bwp-plywood', 'hdhmr'],
  },
  dry: {
    label: 'Dry rooms: wardrobes, storage, TV, study, beds',
    why: 'Away from water any board on the specification will do: plywood, HDHMR or pre-laminated particle board for the carcass; plywood, HDHMR, MDF or pre-lam for fronts.',
    carcass: ['bwr-plywood', 'bwp-plywood', 'hdhmr', 'particle-board'], shutter: ['bwr-plywood', 'bwp-plywood', 'hdhmr', 'mdf', 'particle-board'],
  },
};

/** The boards each front finish can go on. null: a framed front (glass, mirror, a metal profile) has no board. */
export const FINISH_BOARDS: { finishes: string[]; boards: string[] | null; why: string }[] = [
  { finishes: ['laminate', 'high-gloss', 'thermo-laminate', 'metallic'], boards: ['bwr-plywood', 'bwp-plywood', 'hdhmr', 'mdf'],
    why: 'Laminate is pressed on any flat board with a balancing liner behind; pre-laminated board comes faced already.' },
  { finishes: ['acrylic'], boards: ['hdhmr', 'mdf', 'bwr-plywood', 'bwp-plywood'],
    why: 'Acrylic sheet is pressed on a flat, stable board: HDHMR or MDF are smoothest, plywood takes it with a liner.' },
  { finishes: ['pu', 'paint', 'ral'], boards: ['hdhmr', 'mdf'],
    why: 'A sprayed finish needs a dense, even surface and edges that can be routed: plywood grain and particle board show through.' },
  { finishes: ['membrane'], boards: ['mdf', 'hdhmr'],
    why: 'PVC membrane is vacuum-pressed over a routed profile, which only a homogeneous board (MDF, HDHMR) holds; never on a unit at heat (a hob, oven, microwave or dishwasher), where it lifts.' },
  { finishes: ['veneer'], boards: ['bwr-plywood', 'bwp-plywood', 'mdf'],
    why: 'Wood veneer is laid on plywood or MDF.' },
  { finishes: ['prelam'], boards: ['particle-board'],
    why: 'A pre-lam front is the pre-laminated board itself.' },
  { finishes: ['glass', 'mirror', 'saint-gobain-lg', 'metal', 'e3-fluted'], boards: null,
    why: 'Glass, mirror and profile fronts sit in a frame: no board.' },
];

const PAINTED = new Set(['pu', 'paint', 'ral', 'membrane']);

/** a unit that stands in water, steam or heat: a sink, a vanity or basin, a hob, a dishwasher or a utility (washing) unit */
export const WET_UNIT = /\bsink\b|vanity|wash ?basin|bathroom|\bhob\b|dish ?washer|\butility\b|washing/i;

/** a unit that houses or stands at heat: a hob, an oven, a microwave or OTG, a dishwasher. A PVC membrane (foil) front
 *  lifts in heat and steam, so it is never made on one (polytec, Hafele heat deflectors; PD, 28 Oct 2026) */
export const HEAT_UNIT = /\bhob\b|\boven\b|microwave|\botg\b|dish ?washer|built[- ]?in appliance/i;

/** Where a unit stands, from its class and name. */
export function boardZone(moduleClass: string, name = '', construction = ''): BoardZone {
  const t = `${moduleClass} ${name} ${construction}`.toLowerCase();
  if (WET_UNIT.test(t)) return 'wet';
  if (/kitchen|\bgola\b|g ?profile base|chimney/.test(t)) return 'kitchen';
  return 'dry';
}

/** The boards a finish goes on (null: framed, no board; undefined finish: any). */
export function boardsForFinish(finish: string | null | undefined): string[] | null {
  const any = Object.keys(HL_SPEC.boards).filter((b) => b !== 'hdf');
  if (!finish) return any;
  const row = FINISH_BOARDS.find((x) => x.finishes.includes(finish));
  return row ? row.boards : any;
}

export interface BoardOptions {
  zone: BoardZone;
  carcass: { options: string[]; default: string };
  /** the front boards for its finish; by_finish for every finish the shutter slot offers (null: framed) */
  shutter: { options: string[]; default: string | null; finish: string | null; by_finish: Record<string, string[] | null> };
}

/** What a unit's carcass and fronts may be made of, and what each takes when none is chosen: the carcass HomeLane's
 *  quoted spec (BWR plywood; BWP in a wet zone); fronts with a sprayed or pressed-film finish on HDHMR, pre-lam on its
 *  own board, any other on the carcass board where the finish and zone allow it, else HDHMR. */
export function boardOptions(o: { moduleClass: string; name?: string; construction?: string; finish?: string | null; finishes?: string[]; carcass?: string | null }): BoardOptions {
  const zone = boardZone(o.moduleClass, o.name, o.construction);
  const Z = BOARD_ZONES[zone];
  const carcassDefault = zone === 'wet' ? 'bwp-plywood' : 'bwr-plywood';
  const carcass = o.carcass && Z.carcass.includes(o.carcass) ? o.carcass : carcassDefault;
  const heat = HEAT_UNIT.test(`${o.moduleClass} ${o.name ?? ''} ${o.construction ?? ''}`);
  const fronts = (finish: string | null | undefined) => {
    const fb = boardsForFinish(finish);
    // a membrane front is never made on a unit at heat: no board takes it there
    if (heat && finish === 'membrane') return [];
    return fb === null ? null : Z.shutter.filter((b) => fb.includes(b));
  };
  const options = fronts(o.finish);
  const pick = (opts: string[] | null, finish: string | null | undefined): string | null => {
    if (!opts) return null;
    if (!opts.length) return null;
    if (finish && PAINTED.has(finish)) return opts.includes('hdhmr') ? 'hdhmr' : opts[0];
    if (finish === 'prelam') return opts[0];
    return opts.includes(carcass) ? carcass : opts.includes('hdhmr') ? 'hdhmr' : opts[0];
  };
  const by_finish: Record<string, string[] | null> = {};
  for (const f of new Set([...(o.finishes ?? []), ...(o.finish ? [o.finish] : [])])) by_finish[f] = fronts(f);
  return { zone, carcass: { options: Z.carcass, default: carcassDefault }, shutter: { options: options ?? [], default: pick(options, o.finish), finish: o.finish ?? null, by_finish } };
}

export const boardName = (code: string) => HL_SPEC.boards[code]?.name ?? code;

/** A version with its unstated boards filled in by rule (std.board-default), so it is drawn, cut and costed on the
 *  boards it would be made of. Only a library module has a zone to read; anything else comes back as it is. */
export function withBoardDefaults<V extends { slots: MaterialSlot[]; geometry?: unknown }>(v: V, finishOf: Record<string, string> = {}): V {
  const spec = (v.geometry as { module?: { module_class?: string; name?: string; construction?: string } } | null | undefined)?.module;
  if (!spec || !v.slots.some((s) => (s.slot_key === 'carcass' || s.slot_key === 'shutter') && !s.substrate_code)) return v;
  const sh = v.slots.find((s) => s.slot_key === 'shutter');
  const finish = (sh?.default_shade_code ? sh.options.find((o) => o.shade_code === sh.default_shade_code)?.finish_code ?? finishOf[sh.default_shade_code] : undefined) ?? sh?.options[0]?.finish_code ?? null;
  const o = boardOptions({ moduleClass: spec.module_class ?? '', name: spec.name, construction: spec.construction, finish, carcass: v.slots.find((s) => s.slot_key === 'carcass')?.substrate_code });
  return { ...v, slots: v.slots.map((s) => s.substrate_code ? s
    : s.slot_key === 'carcass' ? { ...s, substrate_code: o.carcass.default }
    : s.slot_key === 'shutter' && o.shutter.default ? { ...s, substrate_code: o.shutter.default } : s) };
}

/** Every slot that holds board parts with its board stated (PD, 21 Oct 2026: "Whatever has no board stated, let's please
 *  add the board so that it's all correct"): a library module by its zone (withBoardDefaults); anything else by the
 *  board rule too, its zone read from its category and name. A pre-lam face is pre-laminated particle board; a painted
 *  wall panel MDF; a carcass the zone's carcass board; a front the board its finish goes on, else the carcass board.
 *  A slot already stated is kept. */
export function statedBoards(slots: MaterialSlot[], o: { category: string; name?: string; generator_key?: string | null; finishOf?: Record<string, string> }): MaterialSlot[] {
  const zone = boardOptions({ moduleClass: o.category, name: o.name });
  const finishOfSlot = (s: MaterialSlot) => (s.default_shade_code ? s.options.find((x) => x.shade_code === s.default_shade_code)?.finish_code ?? o.finishOf?.[s.default_shade_code] : undefined) ?? s.options[0]?.finish_code ?? null;
  return slots.map((s) => {
    if (s.substrate_code) return s;
    const f = finishOfSlot(s);
    if (/carcass/.test(s.slot_key)) return { ...s, substrate_code: f === 'prelam' ? 'particle-board' : zone.carcass.default };
    if (f === 'prelam') return { ...s, substrate_code: 'particle-board' };
    const fb = boardsForFinish(f);
    // a painted or pressed wall panel on MDF (a beadboard dado, a curtain box's face in paint)
    if ((o.generator_key ?? '').startsWith('wall.') && fb?.includes('mdf')) return { ...s, substrate_code: 'mdf' };
    const opts = boardOptions({ moduleClass: o.category, name: o.name, finish: f });
    // a framed front (glass, mirror) has no board of its own: what it is fixed on is the carcass board
    return { ...s, substrate_code: opts.shutter.default ?? zone.carcass.default };
  });
}
