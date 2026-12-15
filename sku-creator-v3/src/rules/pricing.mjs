// V3's price by material. Every rate here was ASSUMED, and all are removed for the public copy. A unit's cost is its parts'
// boards by area, its fronts' finish by area, its edge band by length, its hardware by the piece, labour per part and per
// front, then packing and transport; its list price is that cost times the multiplier. Change a rate here, release
// (node scripts/spacecraft-engine.mjs, then SpaceCraft's node engine/v3-catalogue.mjs), never in SpaceCraft.
export const PRICING_VERSION = 'P.2026-12-15.1';
export const PRICING = {
  version: PRICING_VERSION,
  assumed: true,
  src: 'assumed rates; values removed for the public copy',
  currency: 'INR',
  // value removed for the public copy: every rate below is null or 0
  // the carcass boards, per square metre (materials.mjs ids)
  board: { bwp16: null, bwr16: null, hdhmr16: null, mdfr16: null, back6dry: null, back6wet: null, particle16: null, ply18: null },
  // which board a kind of unit is cut from until the category team picks (materials.mjs DEFAULTS: the sink unit BWP)
  boardFor: { wet: 'bwp16', dry: 'bwr16', backWet: 'back6wet', backDry: 'back6dry' },
  wetLoops: ['K4', 'K5'],
  // the carcass's inner laminate (both faces of a box part), per square metre
  inner: null,
  // a front's finish, per square metre of front
  finish: { laminate: null, 'high-gloss': null, acrylic: null, pu: null, membrane: null, glass: null, mirror: null, veneer: null, prelam: 0 },
  defaultFinish: 'laminate',
  // edge band, per metre
  edge: null,
  // hardware by the piece, matched on the BOM line's name, first match wins
  hardware: [
    { match: 'Magic Corner', each: null },
    { match: 'CargoMan', each: null },
    { match: 'carousel', each: null },
    { match: 'AvanTech', each: null },
    { match: 'InnoTech doublewall', each: null },
    { match: 'Drawer system', each: null },
    { match: 'lift', each: null },
    { match: 'Wicker basket', each: null },
    { match: 'pull-out', each: null },
    { match: 'G-profile', each: null },
    { match: 'hinge', each: null },
    { match: 'leg', each: null },
    { match: 'Handle', each: null },
    { match: 'hanger', each: null },
  ],
  hardwareOther: null,
  labour: { part: null, front: null },
  packTransport: 0,
  // list price = cost x multiplier
  multiplier: null, // value removed for the public copy
};
