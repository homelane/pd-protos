// Tilt by Sleepyhead (HomeLane Store HLS-FUR-0101-000105), modelled to the store's photos the way HomeLane's own sofas
// are (generators/hlsofa).
import { lathe, type Part } from '../../../ir.js';
import { block, legSurface, profiled, rounded, split, type Look } from '../../hlsofa/kit.js';
import type { DesignInput, SofaDesign } from '../types.js';

/** heights, mm: legs, the deck the seat cushions sit on, the arm top, the backrest frame's top below the cushions' top
 *  (all measured off the photos; the seat's 470 is the store page's) */
const LEG_H = 100, DECK = 295, ARM_TOP = 635, FRAME_DROP = 45;
/** the arm's width; the backrest's lean back from upright (degrees) and its frame's thickness */
const ARM_W = 170, LEAN = 12, FRAME_T = 112;
/** channels across each back cushion, as counted on the photos (13 on the 2 seater's, 16 on the 3 seater's) */
const CHANNELS: Record<string, number> = { '2s': 13, '3s': 16 };

/** a round tapered wooden leg, its foot's edge rounded */
function woodLeg(x: number, z: number, h: number, top: number, foot: number, look: Look): Part {
  return lathe([[0, 0], [foot / 2 - 4, 0], [foot / 2, 5], [top / 2, h], [0, h]], [x, 0, z], legSurface(look));
}

/**
 * Tilt (Sleepyhead), sold as a 3 + 2 set "with adjustable backrest". Drawn to the store's photos (no drawings): the
 * 2 seater's four front photos (3-2-seater-...-008-1 to -4), the 3 seater's front photo (-008-5) and the set photos
 * (-008-0 to -011-0). A soft chenille sofa: square track arms (about 170 wide) the full depth, about 635 high, their front face flat, the
 * top crowned a little and rolled over toward the outside; a plain upholstered base the full width under the seat, with
 * no seams; two loose box seat cushions on both pieces, thick and crowned, flush with the arm fronts; behind them a
 * backrest that leans back about 12 degrees (the part that tilts), a frame between the arms whose end shows behind the
 * cushions, carrying two back cushions channel-tufted in vertical flutes (13 across each on the 2 seater, 16 on the 3
 * seater) whose tops scallop where the flutes meet; four short round tapered legs in teak-stained wood, set in under the
 * arms.
 */
function build({ config, size, look, spec }: DesignInput): Part[] {
  const { w: W, d: D, h: H } = size, parts: Part[] = [], seatTop = spec.seat_h;
  const x0 = -W / 2, x1 = W / 2, ia = x0 + ARM_W, ib = x1 - ARM_W, k = Math.tan((LEAN * Math.PI) / 180);
  const FT = H - FRAME_DROP;
  // the backrest leans back: its rear face at height y, and its front face (where the cushions rest)
  const back = (y: number) => k * (FT - y), front = (y: number) => back(y) + FRAME_T;

  // the base under the seats the full depth, its front a plain upholstered panel set a touch behind the cushions
  parts.push(block(ia - 12, LEG_H, 0, ib - ia + 24, DECK - LEG_H, D - 12, look, { r: 16, crown: 3 }));

  // the backrest frame between the arms, leaning back, its top rounded over; its ends show behind the cushions
  const fy0 = DECK - 12;
  parts.push(profiled(rounded([[back(fy0), fy0], [front(fy0), fy0], [front(FT - 24), FT - 24], [front(FT) - 30, FT], [back(FT) + 24, FT], [back(FT - 24), FT - 24]],
    [6, 6, 30, 20, 20, 30]), 'x', [ia - 6, ib + 6], look, 30));

  // square track arms, full depth, the outer face plumb; the top padded: domed across and rolled over to the outside,
  // filling out along its length and tucking in toward the front and back, and the front face swelling like a pad
  for (const side of [-1, 1] as const) {
    const sx = (u: number) => side * (W / 2 - u);
    const arm: [number, number][] = [[sx(ARM_W), LEG_H], [sx(0), LEG_H], [sx(0), ARM_TOP - 26], [sx(ARM_W * 0.25), ARM_TOP - 6], [sx(ARM_W * 0.55), ARM_TOP], [sx(ARM_W * 0.82), ARM_TOP - 6], [sx(ARM_W), ARM_TOP - 18]];
    parts.push(profiled(rounded(arm, [8, 12, 50, 0, 0, 0, 30]), 'z', [0, D], look, 34, undefined, { crown: 12 }));
  }

  // two loose seat cushions, thick, filled and well crowned on top and front, from the back cushions to the front
  const T = (y: number) => 172 - 22 * Math.max(0, Math.min(1, (y - DECK) / (H - DECK)));
  const face = (y: number) => front(y) + T(y), seatZ = face(seatTop) - 4;
  for (const [a, b] of split(ia + 1, ib - 1, 2, 5)) parts.push(block(a, DECK, seatZ, b - a, seatTop - DECK, D - 6 - seatZ, look, { r: 38, crown: 26 }));

  // two back cushions on the backrest, each channel-tufted in vertical flutes: every flute its own soft roll, its side
  // profile leaning with the backrest and rounded over at the top, so the channels and the scalloped top are real
  const flutes = CHANNELS[config] ?? Math.max(8, Math.round((ib - ia) / 2 / 52));
  /** a flute's side profile, its top at `top`: the face leaning with the backrest, then rounded over the top in a
   *  smooth dome down to its back on the frame (sampled finely, its highest point exactly `top`) */
  const flute = (top: number) => {
    const prof: [number, number][] = [[front(DECK) - 6, DECK], [face(DECK), DECK]];
    for (let j = 1; j <= 6; j++) { const y = DECK + (j / 6) * (top - 62 - DECK); prof.push([face(y), y]); }
    const zf = face(top - 62), zb = front(top) - 6, base = (t: number) => top - 62 + 22 * t, bump = (t: number) => Math.sin(Math.PI * t) ** 0.55;
    const dome = Array.from({ length: 13 }, (_, i) => (i + 1) / 14).map((t) => [zf + (zb - zf) * t, base(t), bump(t)] as const);
    const hi = dome.reduce((m, d) => (d[1] + 60 * d[2] > m[1] + 60 * m[2] ? d : m)), A = (top - hi[1]) / hi[2];
    prof.push(...dome.map(([z, y, s]) => [z, y + A * s] as [number, number]), [zb, top - 40]);
    return rounded(prof, prof.map((_, i) => (i < 2 ? 8 : 0)));
  };
  const full = flute(H), edge = flute(H - 20), roll = 22;
  for (const [a, b] of split(ia + 4, ib - 4, 2, 4)) {
    // each cushion's side edges a soft roll a little lower at the top, so its top corners round over as boxed cushions do
    parts.push(profiled(edge, 'x', [a, a + roll], look, roll / 2 - 1), profiled(edge, 'x', [b - roll, b], look, roll / 2 - 1));
    const fw = (b - a - 2 * roll) / flutes;
    for (let i = 0; i < flutes; i++) parts.push(profiled(full, 'x', [a + roll + i * fw + 0.3, a + roll + (i + 1) * fw - 0.3], look, Math.min(12, fw / 2 - 2)));
  }

  // short round tapered legs in teak-stained wood, set in under the arms
  for (const sd of [-1, 1]) for (const z of [75, D - 70]) parts.push(woodLeg(sd * (W / 2 - 90), z, LEG_H + 4, 66, 46, look));
  return parts;
}

export const tilt: SofaDesign = {
  spec: {
    id: 'tilt', name: 'Tilt', maker: 'Sleepyhead', families: ['HLS-FUR-0101-000105'],
    legs: { leg: '#a65a30', legFinish: 'satin', wood: true }, seat_h: 470,
    sizes: { '2s': { w: 1600, d: 950, h: 970 }, '3s': { w: 2030, d: 950, h: 970 } },
    source: 'store page: 132.08 x 203 x 97 cm, seat 47 cm; read as the 3 seater 2030 wide and 970 high, as its photo shows; the 2 seater 1600 wide and both 950 deep measured off the photos (132.08 fits neither piece upright, likely the depth with the backrest tilted back)',
    fallback: { hex: '#163553', kind: 'chenille' },
  },
  build,
};
