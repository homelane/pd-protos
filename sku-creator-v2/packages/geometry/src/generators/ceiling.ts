// Hosted: a false ceiling generated from the room it sits in. Room size and
// slab height are host parameters: the room builder supplies them; the
// creator previews them with sample values.

import { boxFrom, cylinder, extrude, mmToFt, sqmmToSqft, type Part } from '../ir.js';
import { b, choice, flag, n, num, s, type GeneratorDef } from './types.js';

const BOARD = 12.5;            // gypsum board
const LIGHT_DIA = 90;

function lightsAlong(x0: number, z0: number, x1: number, z1: number, spacing: number): [number, number][] {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const count = Math.max(1, Math.floor(len / spacing));
  const step = len / count;
  const out: [number, number][] = [];
  for (let i = 0; i < count; i++) {
    const t = (step / 2 + i * step) / len;
    out.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]);
  }
  return out;
}

// How the HomeLane Store quotes a ceiling's vertical faces (SER-11-6014/6018 and 6015/6019, read 17 Oct 2026): a panel
// up to 1 ft high is its running length; 300-450 mm high 1.5x it, 450-600 mm 2x; with a cove, 1.25x and 1.5x.
const vq = (h: number) => (h <= 300 ? 1 : h <= 450 ? 1.5 : 2);
const cq = (h: number) => (h <= 300 ? 1 : h <= 450 ? 1.25 : 1.5);
const GLOW = '#FFC766';

function grid(x0: number, z0: number, w: number, d: number, spacing: number): [number, number][] {
  const nx = Math.max(1, Math.round(w / spacing)), nz = Math.max(1, Math.round(d / spacing));
  const out: [number, number][] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) out.push([x0 + (i + 0.5) * (w / nx), z0 + (j + 0.5) * (d / nz)]);
  return out;
}

export const falseCeiling: GeneratorDef = {
  key: 'ceiling.falseCeiling@1',
  label: 'False ceiling',
  kinds: ['hosted', 'site'],
  description: 'Gypsum false ceiling generated from the room: a peripheral band, a full ceiling, a central island (a raft hung from the slab, its cove washing the slab round it), a two-step peripheral (a second, higher band inside the first, its cove at the inner edge) or a round central cove (a full ceiling with a circle open to the slab, its cove round the circle), with downlights.',
  params: [
    num('room_w_mm', 'Room width', 3600, 2000, 8000, 100, 'mm', 'host'),
    num('room_d_mm', 'Room depth', 3000, 2000, 8000, 100, 'mm', 'host'),
    num('slab_h_mm', 'Slab height', 3000, 2600, 3600, 50, 'mm', 'host'),
    choice('layout', 'Layout', 'peripheral', [['peripheral', 'Peripheral band'], ['full', 'Full ceiling'], ['island', 'Central island'], ['stepped', 'Two-step peripheral'], ['round', 'Round central cove']]),
    num('band_mm', 'Band width / island margin', 600, 300, 1200, 50),
    num('drop_mm', 'Drop below slab', 300, 100, 600, 25),
    flag('cove', 'Cove light', true),
    flag('downlights', 'Downlights', true),
    num('light_spacing_mm', 'Downlight spacing', 1200, 600, 2400, 100),
    num('step_mm', 'Inner step width', 300, 150, 600, 25),
    num('step_drop_mm', 'Inner step, higher by', 150, 75, 300, 25),
    num('round_d_mm', 'Circle diameter (0: as wide as the band allows)', 0, 0, 6000, 50),
  ],
  hiddenParams: (p) => [...(p.layout === 'stepped' ? [] : ['step_mm', 'step_drop_mm']), ...(p.layout === 'round' ? [] : ['round_d_mm'])],
  slots: [{ slot_key: 'ceiling', label: 'Ceiling board & paint', substrate_code: 'gypsum' }],
  build({ params: p }) {
    const RW = n(p.room_w_mm, 3600), RD = n(p.room_d_mm, 3000), SH = n(p.slab_h_mm, 3000);
    const drop = n(p.drop_mm, 300), layout = s(p.layout, 'peripheral');
    // the band held to what the room takes: 200 mm of room each side of it, and a stepped ceiling's step (150 mm at
    // least) and its 300 mm opening inside it too (a 1200 mm band left no step: PD, 21 Oct 2026, the build check)
    const band = Math.min(n(p.band_mm, 600), Math.min(RW, RD) / 2 - (layout === 'stepped' ? 450 : 200));
    const L = SH - drop;        // underside level
    const x0 = -RW / 2;
    const parts: Part[] = [];

    // room context: floor, walls and the slab above (seen through a ceiling's openings), drawn faintly
    const WT = 115;
    parts.push(
      boxFrom(x0, -20, 0, RW, 20, RD, { context: true, color: '#d9d4cc' }),
      boxFrom(x0, SH, 0, RW, 20, RD, { context: true, color: '#f2efe9', noPlan: true }),
      boxFrom(x0 - WT, 0, -WT, RW + 2 * WT, SH, WT, { context: true, color: '#efeae3', noPlan: true }),
      boxFrom(x0 - WT, 0, 0, WT, SH, RD, { context: true, color: '#efeae3', noPlan: true }),
      boxFrom(-x0, 0, 0, WT, SH, RD, { context: true, color: '#efeae3', noPlan: true }),
    );

    let area = 0, coveMm = 0, gridArea = 0, paintArea = 0, fascia_q = 0, cove_q = 0;
    // an edge face of the ceiling, h high: a cove face if the cove is on it, else a plain one, quoted as the store
    // quotes them, and painted (PD, 26 Oct 2026: the peripheral band's edge had gone unpriced, its cove with it)
    const edge = (lenMm: number, h: number, withCove: boolean) => {
      if (withCove) { coveMm = lenMm; cove_q = mmToFt(lenMm) * cq(h); } else fascia_q += mmToFt(lenMm) * vq(h);
      return lenMm * h;
    };
    let lightPts: [number, number][] = [];
    // a translucent warm band where a cove's light falls (on the slab, or the higher step)
    const wash = (bx: number, y: number, bz: number, w: number, d: number) =>
      parts.push(boxFrom(bx, y, bz, w, 4, d, { color: GLOW, finish: 'emissive', opacity: 0.22, noElevation: true, noPlan: true }));

    if (layout === 'full') {
      parts.push(boxFrom(x0, L, 0, RW, BOARD, RD, { slot: 'ceiling' }));
      area = RW * RD;
      if (b(p.downlights, true)) lightPts = grid(x0, 0, RW, RD, n(p.light_spacing_mm, 1200));
    } else if (layout === 'island') {
      // a raft hung from the slab over the middle of the room, its edge a 125 mm fascia with the cove on top of it
      // (a raft hung 25 mm under the slab at least: at a shallower drop its fascia is that much less than 125 mm)
      const iw = RW - 2 * band, id = RD - 2 * band, F = Math.min(125, drop - 25);
      const ix = -iw / 2, iz = band;
      parts.push(boxFrom(ix, L, iz, iw, F, id, { slot: 'ceiling' }));
      // hangers up to the slab
      for (const [hx, hz] of [[ix + 100, iz + 100], [ix + iw - 100, iz + 100], [ix + 100, iz + id - 100], [ix + iw - 100, iz + id - 100]])
        parts.push(boxFrom(hx - 10, L + F, hz - 10, 20, drop - F, 20, { color: '#9aa0a8', finish: 'metal', noPlan: true }));
      area = iw * id;
      const face = edge(2 * (iw + id), F, b(p.cove, true));
      if (b(p.cove, true)) {
        // the strip along the raft's top edge, and its light on the slab round the raft
        const y = L + F;
        for (const [bx, bz, w, d] of [[ix, iz, iw, 25], [ix, iz + id - 25, iw, 25], [ix, iz, 25, id], [ix + iw - 25, iz, 25, id]] as const)
          parts.push(boxFrom(bx, y, bz, w, 20, d, { color: GLOW, finish: 'emissive', noElevation: true }));
        const wb = Math.min(300, band - 50);
        wash(ix - wb, SH - 6, iz - wb, iw + 2 * wb, wb); wash(ix - wb, SH - 6, iz + id, iw + 2 * wb, wb);
        wash(ix - wb, SH - 6, iz, wb, id); wash(ix + iw, SH - 6, iz, wb, id);
      }
      if (b(p.downlights, true)) lightPts = grid(ix, iz, iw, id, n(p.light_spacing_mm, 1200));
      paintArea = area + face;
    } else if (layout === 'stepped') {
      // two bands: the outer one at the ceiling's level, a narrower one inside it higher up; the cove at the inner edge
      const st = Math.min(n(p.step_mm, 300), Math.min(RW, RD) / 2 - band - 300), sd = Math.min(n(p.step_drop_mm, 150), drop - 75);
      const L2 = L + sd, w1 = RW - 2 * band, d1 = RD - 2 * band, w2 = w1 - 2 * st, d2 = d1 - 2 * st;
      parts.push(
        boxFrom(x0, L, 0, RW, drop, band, { slot: 'ceiling' }),
        boxFrom(x0, L, RD - band, RW, drop, band, { slot: 'ceiling' }),
        boxFrom(x0, L, band, band, drop, d1, { slot: 'ceiling' }),
        boxFrom(-x0 - band, L, band, band, drop, d1, { slot: 'ceiling' }),
        boxFrom(-w1 / 2, L2, band, w1, drop - sd, st, { slot: 'ceiling' }),
        boxFrom(-w1 / 2, L2, RD - band - st, w1, drop - sd, st, { slot: 'ceiling' }),
        boxFrom(-w1 / 2, L2, band + st, st, drop - sd, d2, { slot: 'ceiling' }),
        boxFrom(w1 / 2 - st, L2, band + st, st, drop - sd, d2, { slot: 'ceiling' }),
      );
      area = RW * RD - w2 * d2;
      const step = edge(2 * (w1 + d1), sd, false), inner = edge(2 * (w2 + d2), drop - sd, b(p.cove, true));
      if (b(p.cove, true)) {
        const y = SH - 60, ix = -w2 / 2, iz = band + st;
        for (const [bx, bz, w, d] of [[ix, iz, w2, 25], [ix, iz + d2 - 25, w2, 25], [ix, iz, 25, d2], [ix + w2 - 25, iz, 25, d2]] as const)
          parts.push(boxFrom(bx, y, bz, w, 25, d, { color: GLOW, finish: 'emissive', noElevation: true }));
        // its light on the slab, inside the step
        const wb = Math.min(300, Math.min(w2, d2) / 4);
        wash(ix, SH - 6, iz, w2, wb); wash(ix, SH - 6, iz + d2 - wb, w2, wb); wash(ix, SH - 6, iz + wb, wb, d2 - 2 * wb); wash(ix + w2 - wb, SH - 6, iz + wb, wb, d2 - 2 * wb);
      }
      if (b(p.downlights, true)) {
        const sp = n(p.light_spacing_mm, 1200), c = band / 2;
        lightPts = [
          ...lightsAlong(x0 + c, c, -x0 - c, c, sp), ...lightsAlong(x0 + c, RD - c, -x0 - c, RD - c, sp),
          ...lightsAlong(x0 + c, band + c, x0 + c, RD - band - c, sp), ...lightsAlong(-x0 - c, band + c, -x0 - c, RD - band - c, sp),
        ];
      }
      paintArea = area + step + inner;
    } else if (layout === 'round') {
      // a full ceiling with a circle open to the slab in the middle, its fascia round the circle and the cove on top
      const maxR = Math.min(RW, RD) / 2 - band, r = Math.max(400, Math.min(maxR, n(p.round_d_mm, 0) > 0 ? n(p.round_d_mm, 0) / 2 : maxR));
      const seg = 48, circle = (rr: number) => Array.from({ length: seg }, (_, i) => [rr * Math.cos((i / seg) * 2 * Math.PI), rr * Math.sin((i / seg) * 2 * Math.PI)] as [number, number]);
      const cz = RD / 2;
      parts.push(extrude({ outer: [[-RW / 2, -RD / 2], [RW / 2, -RD / 2], [RW / 2, RD / 2], [-RW / 2, RD / 2]], holes: [circle(r)] }, [RW, BOARD, RD], [0, L + BOARD / 2, cz], { axis: 'y', slot: 'ceiling' }));
      parts.push(extrude({ outer: circle(r + BOARD), holes: [circle(r)] }, [2 * r + 2 * BOARD, drop, 2 * r + 2 * BOARD], [0, L + drop / 2, cz], { axis: 'y', slot: 'ceiling' }));
      area = RW * RD - Math.PI * r * r;
      gridArea = RW * RD;   // the store measures a custom shape by its rectangle
      const face = edge(2 * Math.PI * r, drop, b(p.cove, true));
      if (b(p.cove, true)) {
        parts.push(extrude({ outer: circle(r + BOARD), holes: [circle(r - 25)] }, [2 * r + 2 * BOARD, 20, 2 * r + 2 * BOARD], [0, SH - 50, cz], { axis: 'y', color: GLOW, finish: 'emissive', noElevation: true }));
        parts.push(extrude({ outer: circle(r - 25), holes: [circle(Math.max(100, r - 325))] }, [2 * r, 4, 2 * r], [0, SH - 4, cz], { axis: 'y', color: GLOW, finish: 'emissive', opacity: 0.2, noElevation: true, noPlan: true }));
      }
      if (b(p.downlights, true)) {
        // a ring of lights round the circle, and one in each corner
        const rl = r + Math.min(band, 900) / 2, k = Math.max(4, Math.round((2 * Math.PI * rl) / n(p.light_spacing_mm, 1200)));
        lightPts = Array.from({ length: k }, (_, i) => [rl * Math.cos((i / k) * 2 * Math.PI + Math.PI / 4), cz + rl * Math.sin((i / k) * 2 * Math.PI + Math.PI / 4)] as [number, number])
          .filter(([lx, lz]) => Math.abs(lx) < RW / 2 - 200 && lz > 200 && lz < RD - 200);
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const lx = sx * (RW / 2 - 450), lz = cz + sz * (RD / 2 - 450);
          if (Math.hypot(lx, lz - cz) > r + 300) lightPts.push([lx, lz]);
        }
      }
      paintArea = area + face;
    } else {
      // peripheral: four bands dropping from the slab, open in the middle
      parts.push(
        boxFrom(x0, L, 0, RW, drop, band, { slot: 'ceiling' }),
        boxFrom(x0, L, RD - band, RW, drop, band, { slot: 'ceiling' }),
        boxFrom(x0, L, band, band, drop, RD - 2 * band, { slot: 'ceiling' }),
        boxFrom(-x0 - band, L, band, band, drop, RD - 2 * band, { slot: 'ceiling' }),
      );
      area = RW * RD - (RW - 2 * band) * (RD - 2 * band);
      // the band's inner edge, as deep as the drop, carries the cove
      const iw = RW - 2 * band, id = RD - 2 * band, ix = x0 + band;
      paintArea = area + edge(2 * (iw + id), drop, b(p.cove, true));
      if (b(p.cove, true)) {
        parts.push(
          boxFrom(ix, L + drop - 60, band, iw, 25, 25, { color: '#FFC766', finish: 'emissive', noElevation: true }),
          boxFrom(ix, L + drop - 60, RD - band - 25, iw, 25, 25, { color: '#FFC766', finish: 'emissive', noElevation: true }),
          boxFrom(ix, L + drop - 60, band, 25, 25, id, { color: '#FFC766', finish: 'emissive', noElevation: true }),
          boxFrom(ix + iw - 25, L + drop - 60, band, 25, 25, id, { color: '#FFC766', finish: 'emissive', noElevation: true }),
        );
      }
      if (b(p.downlights, true)) {
        const sp = n(p.light_spacing_mm, 1200), c = band / 2;
        lightPts = [
          ...lightsAlong(x0 + c, c, -x0 - c, c, sp),
          ...lightsAlong(x0 + c, RD - c, -x0 - c, RD - c, sp),
          ...lightsAlong(x0 + c, band + c, x0 + c, RD - band - c, sp),
          ...lightsAlong(-x0 - c, band + c, -x0 - c, RD - band - c, sp),
        ];
      }
    }
    for (const [lx, lz] of lightPts) parts.push(cylinder(LIGHT_DIA, 8, [lx, L - 4, lz], { color: '#FFF4D6', finish: 'emissive' }));

    return {
      parts,
      bounds: { w: RW, h: drop, d: RD },
      planStyle: 'rcp',
      metrics: {
        area_sqft: sqmmToSqft(area),
        cove_rft: mmToFt(coveMm),
        // what one priced by the running foot is measured by (FC-GFC, PD: priced "a running foot of cove"): its cove, or
        // with no cove the inner edge of its band (a full ceiling, its room's edge)
        length_rft: mmToFt(coveMm || (layout === 'full' ? 2 * (RW + RD) : 2 * (RW - 2 * band + RD - 2 * band))),
        lights: lightPts.length,
        // as the store quotes them: the faces up to 1 ft high (fascia_q) and with a cove (cove_q) in running feet, scaled
        // by their height; a custom shape's rectangle (grid_sqft); the LED strip in 5 m rolls; the area to paint
        fascia_q: Math.round(fascia_q * 10) / 10,
        cove_q: Math.round(cove_q * 10) / 10,
        cove_rolls: coveMm > 0 ? Math.ceil(coveMm / 5000) : 0,
        grid_sqft: Math.round(sqmmToSqft(gridArea || area) * 10) / 10,
        paint_sqft: Math.round(sqmmToSqft(paintArea || area) * 10) / 10,
        room_sqft: sqmmToSqft(RW * RD),
        clear_height_mm: L,
      },
      notes: [`Clear height under the ceiling: ${Math.round(L)} mm.`, 'Reflected ceiling plan: drawn as seen looking up.'],
    };
  },
};
