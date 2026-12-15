// SKU Creator V3: the rulebook for what goes in a kitchen drawer (PD, 10 Dec 2026: "along with the tandem drawers, we
// should have also brought in the stainless steel module pieces from Hettich and Tyrox ... and those separators to keep
// spoons ... so that we have all the detailing done at this level itself").
// Two kinds, as the makers sell them:
//   insert  sits inside the drawer box: Hettich's OrgaTray cutlery insert (with its dividers) and its CargoPlus steel
//           inlets for plates, thalis and cups and saucers (made for InnoTech Atira)
//   basket  a stainless steel wire basket that takes the drawer box's place on its own telescopic channels, behind the
//           same drawer front: Hettich's CargoTech M and Tyrox's Wire Basket and Cup & Saucer
// Each number says where it is from: 'maker' (Hettich's shop pages), 'retailer' (a dealer's page for the maker's article),
// or 'assumed'. Sources: shop.hettich.com articles 9194925, 9194934, 9194884, 9216609; hettich.com/en-in Cargo wire;
// hardwarepasal.com for CargoTech M 919432100 and 919431600; tyrox.in wire-basket and cup-saucer pages (10 Dec 2026).
// Tyrox makes no cutlery tray and no inlet, and publishes no basket sizes; Häfele's inserts are not yet researched.
export const FITOUT_RULES_VERSION = 'K1F.2026-12-10.1';

export const FITOUT = {
  // inside the drawer box
  cutlery: {
    kind: 'insert', maker: 'hettich', name: 'Hettich OrgaTray 440 cutlery insert', material: 'plastic, cut to size',
    articles: [{ w: [601, 700], d: [380, 440], article: '9194925' }, { w: [351, 400], d: [441, 520], article: '9194934' }],
    h: 55, // maker
    minSide: 70, // maker: for InnoTech Atira 70 and higher
    bands: [[175, 200], [201, 250], [251, 300], [301, 350], [351, 400], [401, 450], [451, 500], [501, 600], [601, 700], [701, 800], [801, 900], [901, 1000], [1091, 1150]], // maker: tray widths
    depths: [[420, [380, 440]], [450, [380, 440]], [470, [441, 520]], [500, [441, 520]], [520, [441, 520]]], // maker: runner length, tray depth
    bay: 90, knifeTray: 70, // assumed: one compartment to every 90 mm of width, a cross tray at the back 70 mm deep
    assumed: ['its compartments: one to every 90 mm of width and a 70 mm cross tray at the back (Hettich gives no count)', "the tray's width taken as the drawer box's inside width"],
  },
  plate: {
    kind: 'insert', maker: 'hettich', name: 'Hettich CargoPlus plate rack', material: 'chrome-plated steel wire', article: '9216609',
    sizes: { 450: [312, 459, 135], 600: [462, 459, 135], 900: [762, 459, 163] }, // maker: cabinet width, W x D x H
    holds: { 450: '10 plates of 250 mm', 600: '16 plates', 900: '16 plates' }, // maker
    minOpening: 360, // maker: a drawer opening of 360 mm or more is recommended (the plates stand up in it)
    assumed: [],
  },
  thali: {
    kind: 'insert', maker: 'hettich', name: 'Hettich CargoPlus thali inlet', material: 'chrome-plated steel', article: '921661000',
    sizes: { 450: [312, 459, 100], 600: [462, 459, 100] }, // retailer: W312 to 470; depth and height assumed as the plate rack's and 100
    holds: {}, minOpening: 0,
    assumed: ['the thali inlet\'s depth (459, as the plate rack) and height (100 mm)'],
  },
  cupsaucer: {
    kind: 'insert', maker: 'hettich', name: 'Hettich CargoPlus saucer inlet', material: 'chrome-plated steel', article: '921661600',
    sizes: { 600: [462, 459, 100] }, // retailer: W462 to 470, so a 600 cabinet; depth and height assumed
    holds: { 600: '17 saucers' }, minOpening: 0,
    assumed: ['the saucer inlet\'s depth (459) and height (100 mm)'],
  },
};

// stainless steel baskets on their own channels, by the kitchen's maker; each type by cabinet width: [W, D, H, article]
export const BASKETS = {
  hettich: {
    name: 'Hettich CargoTech M', material: 'stainless steel (SS304, chrome plated, per the dealer)',
    types: {
      thali: { label: 'thali basket', sizes: { 500: [436, 500, 200, '919431700'], 600: [536, 500, 200, '919432100'] } },
      cupsaucer: { label: 'cup and saucer basket', sizes: { 500: [436, 500, 100, '919431600'] } },
      plain: { label: 'plain basket', sizes: { 450: [386, 500, 200, '919038400'], 500: [436, 500, 150, '919038600'], 600: [536, 500, 150, '919040200'] } },
    },
    minDepth: 525, // maker: the cabinet depth it needs
    assumed: ["the channel's screw holes (37 and 293 mm from the front, the 32 mm system's)", "the channel's height above the basket's bottom (20 mm)"],
  },
  tyrox: {
    name: 'Tyrox', material: 'stainless steel, chrome finish',
    types: {
      plain: { label: 'wire basket', sizes: { 450: [386, 500, 150, null], 500: [436, 500, 150, null], 600: [536, 500, 150, null] } },
      cupsaucer: { label: 'cup and saucer basket', sizes: { 450: [386, 500, 100, null], 500: [436, 500, 100, null], 600: [536, 500, 100, null] } },
    },
    minDepth: 525,
    assumed: ['every size: Tyrox sells them for 450, 500 and 600 mm cabinets and publishes no dimensions (taken as Hettich\'s: the cabinet less 64 by 500 deep, 150 or 100 high)', "the channel's screw holes and height"],
  },
};

export const CHANNEL = { holes: [37, 293], above: 20, inset: 12.7, gap: 3, src: 'assumed' };
export const INSERT_CLEAR = 10; // assumed: an inlet needs this much of the box's inside width to go in
export const LOOSE = 60; // assumed: an inlet with more than this either side of it to spare is a loose fit (a should)

/** the basket maker for a kitchen: its own if it sells baskets, else Hettich's (flagged) */
export const basketMakerFor = (maker) => (maker.startsWith('tyrox') ? 'tyrox' : 'hettich');
/** the fit-outs a drawer may take, by key: inserts by their names, baskets as basket:<type> */
export const FITOUT_KEYS = [...Object.keys(FITOUT), ...new Set(Object.values(BASKETS).flatMap((b) => Object.keys(b.types).map((k) => `basket:${k}`)))];
