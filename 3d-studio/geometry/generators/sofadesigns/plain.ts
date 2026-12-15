// Until a design is modelled to its photos: a plain sofa at its size from the kit's soft blocks, so it never fails to draw.
import { block, split } from '../hlsofa/kit.js';
import type { Part } from '../../ir.js';
import type { DesignInput } from './types.js';

export function plainPiece({ config, size, look, spec }: DesignInput): Part[] {
  const { w: W, d: D, h: H } = size, y0 = 120, arm = config === 'ottoman' ? 0 : 160, back = config === 'ottoman' ? 0 : 180;
  if (config === 'ottoman') return [block(-W / 2, y0, 0, W, H - y0, D, look)];
  return [
    block(-W / 2, y0, 0, W, H - y0, back, look), ...[-1, 1].map((sd) => block(sd > 0 ? W / 2 - arm : -W / 2, y0, back, arm, 620 - y0, D - back, look)),
    ...split(-W / 2 + arm, W / 2 - arm, W > 1500 ? 3 : 1).map(([a, b]) => block(a, y0, back, b - a, spec.seat_h - y0, D - back, look)),
  ];
}
