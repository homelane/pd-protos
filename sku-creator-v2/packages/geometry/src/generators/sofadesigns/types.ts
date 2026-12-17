// What every sofa design modelled the way HomeLane's own sofas are (generators/hlsofa) gives the generator: its spec (who
// makes it, the store families it is sold as, its legs, seat height and the size of each piece it is sold in) and how to
// build one piece. Sets (3+2+1 and the like) are pieces laid out by the generator, not by a design.
import type { FabricKind, Part } from '../../ir.js';
import type { Look } from '../hlsofa/kit.js';

/** one piece, as a design builds it */
export type PieceConfig = '1s' | '2s' | '3s' | 'lounger_l' | 'lounger_r' | 'ottoman' | '2s_lounger_l' | '2s_lounger_r' | '3s_lounger_l' | '3s_lounger_r';
/** pieces sold together as one SKU, laid out round a coffee table's space */
export type SetConfig = 'set_211' | 'set_311' | 'set_32' | 'set_321' | '3s_lounger_l_ottoman' | '3s_lounger_r_ottoman';
export type SofaConfig = PieceConfig | SetConfig;

export const CONFIG_LABEL: Record<SofaConfig, string> = {
  '1s': '1 seater', '2s': '2 seater', '3s': '3 seater', lounger_l: 'Lounger, left', lounger_r: 'Lounger, right', ottoman: 'Ottoman',
  '2s_lounger_l': '2 seater with lounger, left', '2s_lounger_r': '2 seater with lounger, right', '3s_lounger_l': '3 seater with lounger, left', '3s_lounger_r': '3 seater with lounger, right',
  set_211: 'Set: 2 + 1 + 1', set_311: 'Set: 3 + 1 + 1', set_32: 'Set: 3 + 2', set_321: 'Set: 3 + 2 + 1',
  '3s_lounger_l_ottoman': '3 seater with lounger, left, and ottoman', '3s_lounger_r_ottoman': '3 seater with lounger, right, and ottoman',
};
/** a set's pieces: the first against the wall, the next on its left turned to face in, the next on its right; an ottoman in front */
export const SET_PIECES: Record<SetConfig, PieceConfig[]> = {
  set_211: ['2s', '1s', '1s'], set_311: ['3s', '1s', '1s'], set_32: ['3s', '2s'], set_321: ['3s', '2s', '1s'],
  '3s_lounger_l_ottoman': ['3s_lounger_l', 'ottoman'], '3s_lounger_r_ottoman': ['3s_lounger_r', 'ottoman'],
};
export const isSet = (c: SofaConfig): c is SetConfig => c in SET_PIECES;

export interface SofaSize { w: number; d: number; h: number }
export interface SofaSpec {
  id: string; name: string; maker: string;
  /** the store families (code prefixes, e.g. HLS-FUR-0101-000103) whose variants this design draws */
  families: string[];
  /** legs and any exposed frame, as the photos show them */
  legs: Pick<Look, 'leg' | 'legFinish'> & { wood?: boolean };
  seat_h: number;
  /** each piece it is sold as, W x D x H in mm (a lounger's W across, D from the wall) */
  sizes: Partial<Record<PieceConfig, SofaSize>>;
  /** where the sizes come from, and what was measured off a photo */
  source: string;
  /** the fabric it is drawn in until its fabrics are read off the photos */
  fallback: { hex: string; kind: FabricKind };
}
export interface DesignInput { spec: SofaSpec; config: PieceConfig; size: SofaSize; look: Look; accent: Look }
export interface SofaDesign { spec: SofaSpec; build: (o: DesignInput) => Part[] }

/** a fabric a design is sold in, as Haiku read it off the variant's photo (designs/scripts/sofa-fabrics.ts) */
export interface DesignFabric {
  id: string; name: string; hex: string; kind: FabricKind;
  /** contrast cushions or piping in another colour, when the photo shows them */
  accent?: { hex: string; kind: FabricKind } | null;
  /** the SKUs whose photos show it */
  skus: string[];
}

/** the configuration a variant is sold as, read from its seating and name; null when it says nothing we draw */
export function sofaConfigOf(seat: string, name: string, sizes: Partial<Record<string, unknown>>): SofaConfig | null {
  // the chaise on the right only when that is all it says ("LHS or RHS", interchangeable, is drawn on the left)
  const s = `${seat} ${name}`.toLowerCase(), side = !/\blhs\b|left/.test(s) && /\brhs\b|right/.test(s) ? 'r' : 'l';
  const lounger = (n: '2s' | '3s'): SofaConfig | null => (sizes[`${n}_lounger_${side}`] ? (`${n}_lounger_${side}` as SofaConfig) : null);
  if (/ottoman/.test(s) && /lounger|l shape/.test(s)) return `3s_lounger_${side}_ottoman` as SofaConfig;
  if (/ottoman/.test(s)) return 'ottoman';
  if (/2\s*\+\s*1\s*\+\s*1/.test(s)) return 'set_211';
  if (/3\s*\+\s*1\s*\+\s*1/.test(s)) return 'set_311';
  if (/3\s*\+\s*2\s*\+\s*1/.test(s)) return 'set_321';
  if (/3\s*\+\s*2\b/.test(s)) return 'set_32';
  if (/interchangeable|l shape|lounger|chaise/.test(s)) {
    // the seats beside the chaise: what the seating says, else the one lounger the design is drawn with
    const n = /\b3\b|3 seater|3\+/.test(s) ? '3s' : /\b2\b|2 seater/.test(s) ? '2s' : null;
    return (n && lounger(n)) ?? lounger('2s') ?? lounger('3s');
  }
  if (/\b1 seater\b/.test(s)) return '1s';
  if (/\b2 seater\b|2 person/.test(s)) return '2s';
  if (/\b3 seater\b/.test(s)) return '3s';
  return null;
}
