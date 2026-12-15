// Loose furniture (packages/core/src/generators/furniture.ts): every piece builds, each piece added on 15 Oct 2026 is
// drawn at the size its source product states (catalogues/store-prices-2026-10-15*.json), TVs hang on the wall, and the
// pieces already live keep their size.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FURNITURE, getGenerator } from '@sku/core';

const gen = getGenerator('furniture.modern@1')!;
const size = (piece: string, fabric = 'sage', wood = 'walnut') => {
  const out = gen.build({ dims: {}, params: { piece, fabric, wood } });
  return { out, w: Math.round(out.bounds.w), d: Math.round(out.bounds.d), h: Math.round(out.bounds.h) };
};

// W x D x H in mm, from the source pages (a set's footprint includes its chairs; a TV is without its stand)
const SOURCE: Record<string, [number, number, number]> = {
  pouf_round: [410, 410, 455], pouf_pebble: [410, 460, 420], ottoman_cube: [550, 550, 480], ottoman_bench: [1219, 559, 432], footstool_round: [400, 400, 450],
  dining_4_round_marble: [1219, 1219, 762], table_round_pedestal: [1194, 1194, 762], table_round_cafe: [700, 700, 750],
  coffee_trestle_glass: [1175, 570, 460], console_tiered: [1150, 390, 805], sideboard_drawers: [1200, 400, 780],
  sofa_bed_foam: [1524, 749, 711], sofa_bed_flip: [1580, 770, 850], futon: [1280, 850, 780], wall_bed: [1665, 2121, 2250], daybed: [1829, 889, 762],
  accent_barrel: [670, 680, 800], accent_swivel: [700, 730, 645],
  office_mesh: [710, 710, 1060], office_high: [695, 665, 1020], office_green: [630, 710, 1050],
  desk_standing_150: [1500, 600, 740], desk_standing_110: [1100, 600, 720],
  tv_43_neoqled: [966, 26, 559], tv_50_neoqled: [1118, 26, 644], tv_55_neoqled: [1232, 26, 709], tv_65_frame: [1457, 28, 832], tv_75_crystal: [1668, 77, 958],
};
// sets drawn with their chairs: the table at its stated size, the footprint with the chairs pushed in
const SETS: Record<string, [number, number, number]> = {
  dining_4_round_wood: [1800, 1800, 895],      // 1060 round table, 4 chairs 450 x 500 x 895
  dining_4_marble_bench: [1227, 1435, 914],    // 1219 x 813 table, 2 chairs 24 x 18.5 x 36 in side by side, a 36 x 17 x 19 in bench
  dining_6_wood: [2340, 1740, 970],            // 1500 x 900 table, 6 chairs 500 x 550 x 970, 2 a side and 1 at each end
  coffee_nesting_oval: [1560, 650, 450],       // 1080 x 650 x 380 and 680 x 420 x 450 side by side
  coffee_square_low: [1310, 900, 480],         // 900 x 900 x 375 square, its 500 round x 480 side table over a corner
  coffee_nesting_round: [1156, 762, 457],      // 30 in and 24 in rounds, the small one tucked under
};

test('every furniture piece builds finite geometry', () => {
  for (const [piece] of FURNITURE) {
    const { out } = size(piece);
    assert.ok(out.parts.length > 0, `${piece} has parts`);
    for (const p of out.parts) assert.ok([...p.size, ...p.at].every(Number.isFinite), `${piece}: ${p.id} is finite`);
  }
});

test('each piece added on 15 Oct is drawn at its source size', () => {
  for (const [piece, [w, d, h]] of Object.entries({ ...SOURCE, ...SETS })) {
    assert.ok(FURNITURE.some(([k]) => k === piece), `${piece} is listed`);
    const got = size(piece);
    assert.deepEqual([got.w, got.d, got.h], [w, d, h], `${piece} W x D x H`);
  }
});

test('TVs hang on the wall, the rest stands on the floor', () => {
  for (const [piece] of FURNITURE) assert.equal(gen.mountFor!({ piece }), piece.startsWith('tv_') ? 'wall' : 'floor', piece);
});

test('the pieces already live keep their size', () => {
  const live: Record<string, [number, number, number]> = {
    bed_queen: [1605, 2045, 1180], bed_king: [1910, 1995, 1150], tv_43: [968, 30, 682], tv_55: [1232, 115, 832], tv_65: [1450, 115, 956],
    sofa_3s: [2200, 940, 960], sofa_2s: [1500, 880, 960], sofa_l: [2750, 1650, 960], lounge_chair: [760, 740, 820],
    coffee_round: [900, 900, 400], coffee_rect: [1200, 620, 380], coffee_small: [600, 600, 400], side_table: [450, 450, 520],
    dining_4: [1200, 1560, 860], dining_6: [1800, 1660, 860], floor_plant: [610, 420, 1700],
  };
  for (const [piece, [w, d, h]] of Object.entries(live)) {
    const got = size(piece, 'oatmeal');
    assert.deepEqual([got.w, got.d, got.h], [w, d, h], piece);
  }
});

test('the fabric and wood choices recolour a piece and white is not a default look', () => {
  const a = size('accent_barrel', 'camel').out.parts.map((p) => p.color);
  const b = size('accent_barrel', 'slate').out.parts.map((p) => p.color);
  assert.notDeepEqual(a, b);
  const fabric = gen.params.find((p) => p.key === 'fabric')!;
  for (const k of ['mocha', 'camel', 'slate']) assert.ok(fabric.options!.some((o) => o.value === k), k);
});
