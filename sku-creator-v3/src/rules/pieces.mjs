// SKU Creator V3, loop L2: the loose pieces a first design needs beyond the sofas, one model each to start (PD, 15 Dec 2026:
// "There is a dining table missing as well, so we need to quickly get at least one type of very nicely light-coloured queen
// bed in V3, as well as a glass dining table in V3"). One rulebook: every number here, with where it comes from. The builder
// (web/pieces3d.js) draws only from these; scripts/spacecraft-pieces.mjs makes each a GLB and releases it into SpaceCraft.
//
// Sources: 'standard' is the Indian standard size (a queen mattress is 60 x 78 inches, 1,524 x 1,981 mm, the HomeLane
// Store's queen beds take a 1,524 x 2,032 mm mattress); 'store' is the HomeLane Store's queen beds and dining sets as SKU
// Creator V2 exported them (SpaceCraft data/v2/hl_catalogue.js: queen beds 1,580 to 1,920 wide and 2,035 to 2,290 long;
// dining sets 1,200 x 1,560 for four and 1,800 x 1,660 for six, chairs included); 'ergonomic' is the usual dining figures
// (a table 750 high, a seat 450 to 470, 600 mm of table edge a person); 'assumed' is ours until the category team says.
// None of these is sold yet: each is styling (drawn, never in the quote) until V3 prices loose furniture.

export const L2_RULES_VERSION = 'L2.2026-12-15.1';

// the colours: light, warm, never white (PD's no-white rule, 15 Oct 2026; no black by default, 11 Dec 2026)
export const COLOURS = {
  ivoryLinen: { hex: '#d8cab0', rough: 0.92, src: 'assumed: an ivory linen, the light bed PD asked for' },
  oatBoucle: { hex: '#d2c4ab', rough: 0.95, src: 'assumed' },
  sandLinen: { hex: '#bfa98a', rough: 0.9, src: 'assumed' },
  mattress: { hex: '#e2d9c8', rough: 0.9, src: 'assumed' },
  duvet: { hex: '#ddd1bb', rough: 0.95, src: 'assumed' },
  throw: { hex: '#b39a78', rough: 0.95, src: 'assumed' },
  lightOak: { hex: '#c9a57a', rough: 0.6, src: 'assumed: a light oak, matte lacquer' },
  glass: { hex: '#a9c9be', opacity: 0.5, rough: 0.04, src: 'clear toughened glass, its green edge' },
};

// the queen bed: an upholstered frame on a light oak plinth, a channelled headboard, made up with bedding
export const BED = {
  key: 'ivy', code: 'V3-BED-Q-IVY', name: 'Ivy queen bed, ivory linen and light oak', role: 'bed',
  mattress: { w: 1524, l: 2032, h: 200, src: 'standard: queen, as the store\'s queen beds take' },
  rail: { side: 60, foot: 50, src: 'assumed: the upholstered frame round the mattress' },
  base: { h: 260, src: 'assumed' }, plinth: { h: 90, inset: 60, src: 'assumed: a recessed oak plinth, the bed seen to float' },
  head: { h: 1150, t: 90, channels: 7, src: 'store: queen headboards 900 to 1,200 high; channels assumed' },
  colours: { frame: 'ivoryLinen', head: 'ivoryLinen', plinth: 'lightOak', mattress: 'mattress', duvet: 'duvet', pillows: 'ivoryLinen', cushions: 'sandLinen', throw: 'throw' },
};
// its outside size, worked from the above: 1,644 wide, 2,172 long (with the headboard), 1,150 high
export function bedSize(b = BED) {
  return { W: b.mattress.w + 2 * b.rail.side, D: b.mattress.l + b.rail.foot + b.head.t, H: b.head.h };
}

// the glass dining sets: a toughened glass top on a light oak trestle base, upholstered chairs on oak legs
export const DINING = {
  key: 'clara', name: 'Clara glass dining', glassT: 12, tableH: 750, apron: { h: 70, t: 22 },
  legs: { t: 60, inset: 180, src: 'assumed: two oak trestles' },
  chair: { w: 460, d: 500, h: 820, seatH: 460, under: 160, src: 'ergonomic; under: how far a chair sits under the top' },
  colours: { base: 'lightOak', seat: 'oatBoucle', chairLegs: 'lightOak', top: 'glass' },
  sizes: {
    dining2: { seats: 2, W: 800, D: 800, perSide: 1, src: 'ergonomic: one a side' },
    dining4: { seats: 4, W: 1200, D: 800, perSide: 2, src: 'store: four seats, 1,200 wide' },
    dining6: { seats: 6, W: 1800, D: 900, perSide: 3, src: 'store: six seats, 1,800 wide' },
  },
};
export function diningSize(role, d = DINING) {
  const s = d.sizes[role]; return { W: s.W, D: s.D + 2 * (d.chair.d - d.chair.under), H: d.chair.h };
}

// the rules each model is checked against before it is released
export function check(kind, role) {
  const out = [];
  if (kind === 'bed') {
    const s = bedSize();
    out.push({ ok: s.W >= 1580 && s.W <= 1920, must: true, text: 'width within the store\'s queen beds', got: `${s.W} mm` });
    out.push({ ok: s.D >= 2035 && s.D <= 2290, must: true, text: 'length within the store\'s queen beds', got: `${s.D} mm` });
    const top = BED.plinth.h + BED.base.h + BED.mattress.h;
    out.push({ ok: top >= 500 && top <= 600, must: true, text: 'sleeping height 500 to 600', got: `${top} mm` });
  } else {
    const s = DINING.sizes[role], c = DINING.chair;
    out.push({ ok: s.W / s.perSide >= 600, must: true, text: '600 mm of edge a person', got: `${Math.round(s.W / s.perSide)} mm` });
    out.push({ ok: DINING.tableH - c.seatH >= 270 && DINING.tableH - c.seatH <= 310, must: true, text: 'table 270 to 310 over the seat', got: `${DINING.tableH - c.seatH} mm` });
    out.push({ ok: DINING.tableH - DINING.glassT - DINING.apron.h - c.seatH >= 180, must: true, text: 'knee room under the apron', got: `${DINING.tableH - DINING.glassT - DINING.apron.h - c.seatH} mm` });
  }
  return out;
}
