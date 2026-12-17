// SKU Creator V3: the finish's family and surface, a layer over the front type (PD, 13 Dec 2026: make the finish
// prominent; "it can differentiate between [prelam], thermal laminate, high-gloss laminate, and more").
//
// A board front is picked in four steps, each offering only what the one before allows:
//   front type  how it is made (src/rules/finishes.mjs: prelam, HPL laminate, acrylic, PU, membrane; mirror and the
//               aluminium frame take no family or surface)
//   family      the finish it is sold as: SpaceCraft's finish library's own families (prelam, laminate, high-gloss,
//               thermo-laminate, metallic, acrylic, pu, membrane), each belonging to one front type
//   surface     its sheen and feel: matt, suede, textured, soft touch, high gloss, metallic
//   shade       the colour code, from the library (SpaceCraft keeps it)
// Sources as in finishes.mjs: 'nucleus' (finishtypes and finishtypeseries, SKU Creator V2's staged dump preprod-2026-11-06,
// names and thicknesses only), 'library' (SpaceCraft's finish_library: each shutter shade's finish and surface),
// 'assumed' (ours, said).
export const SURFACE_RULES_VERSION = 'SF.2026-12-13.1';

// a surface's sheen: how it is drawn (gloss 0 to 1, metalness), and the band's sheen it asks for
export const SURFACES = {
  matt: { label: 'Matt', look: { gloss: 0.08, metal: 0 }, sheen: 'matt' },
  suede: { label: 'Suede', look: { gloss: 0.15, metal: 0 }, sheen: 'matt' },
  textured: { label: 'Textured', look: { gloss: 0.1, metal: 0, texture: true }, sheen: 'matt' },
  'soft-touch': { label: 'Soft touch (anti-fingerprint)', look: { gloss: 0.05, metal: 0 }, sheen: 'matt' },
  'high-gloss': { label: 'High gloss', look: { gloss: 0.92, metal: 0 }, sheen: 'gloss', care: 'shows fingerprints and fine scratches; supplied under a protective film (assumed)' },
  metallic: { label: 'Metallic', look: { gloss: 0.6, metal: 0.35 }, sheen: 'gloss' }, // more metalness reads black with no reflections (SpaceCraft, 21 Oct)
};

// each family: the front type it is made as, the surfaces it comes in (Nucleus's series for it, read into these) and its
// default surface
export const FAMILIES = {
  prelam: {
    label: 'Prelam', front: 'prelam', src: 'nucleus',
    // Prelam AQS-MDF, EW, HGP-HDF, PB: Solid Matt, Wooden Grain Matt, Solid Suede, Wood Grains Suede, Wood Grains Textured,
    // Metallic Textured, Stone Textured
    surfaces: ['matt', 'suede', 'textured'], default: 'matt',
    about: 'decor paper pressed onto both faces of the board at the mill; banded to match',
  },
  laminate: {
    label: 'Laminate', front: 'laminate', src: 'nucleus',
    // Laminate: Solid/Wood Grains Suede, Solid/Wood Grains/Print/Stone Textured, Soft Touch, Feather Touch, Anti Finger
    // Print, Linen, Marble Matt (1.25), Print Textured Z+ (1.25)
    surfaces: ['suede', 'textured', 'soft-touch', 'matt'], default: 'suede',
    about: 'a 1 mm HPL sheet pressed on the board, a balancing sheet behind',
  },
  'high-gloss': {
    label: 'High-gloss laminate', front: 'laminate', src: 'nucleus',
    // Laminate: Solid Hi Gloss, Wood Grains Hi Gloss, Hi Gloss Lite, Marble HD
    surfaces: ['high-gloss'], default: 'high-gloss',
    about: 'a 1 mm high-gloss HPL sheet; its band a gloss band in its shade',
  },
  'thermo-laminate': {
    label: 'Thermo laminate', front: 'laminate', src: 'nucleus',
    // Laminate: Solid Textured-Thermo, Solid Hi Gloss-Thermo, Solid Suede-Thermo, Wood Grains Suede-Thermo (1 mm). Nucleus
    // keeps it as its own series of the same laminate; what the grade changes in the build is not stated: built as laminate
    surfaces: ['suede', 'textured', 'high-gloss'], default: 'suede',
    about: "Nucleus's -Thermo laminate series, 1 mm; built as laminate until the maker's sheet says what the grade changes",
  },
  metallic: {
    label: 'Metallic laminate', front: 'laminate', src: 'nucleus',
    // Laminate: Metallic Gloosy; the library's brushed stainless
    surfaces: ['metallic'], default: 'metallic',
    about: 'a metallic or brushed-steel HPL sheet',
  },
  acrylic: {
    label: 'Acrylic', front: 'acrylic', src: 'nucleus',
    // Acrylic BSL/OSL: Solids Ultra Gloss, Solid Hi Gloss, Acrylux, Glassenza Luster Glass; Solids Butter Matte, Acrymatte,
    // Glassenza Silk Matte; Solids Metallic, Acrylux Metallic, Solids Star Dust
    surfaces: ['high-gloss', 'matt', 'metallic'], default: 'high-gloss',
    about: 'a 1.5 mm acrylic face on the board; a band matched to its gloss',
  },
  pu: {
    label: 'PU', front: 'pu', src: 'nucleus',
    // PU-18: Plain Matt (and its routed designs), Plain HGL
    surfaces: ['matt', 'high-gloss'], default: 'matt',
    about: 'MDF sprayed in PU and painted round its edges: no band',
  },
  membrane: {
    label: 'Membrane', front: 'membrane', src: 'nucleus',
    // Membrane, -22, -25, -D, -HDHMR: Plain Suede, Plain Texture, Plain Hi Gloss, and the routed Matt designs
    surfaces: ['suede', 'textured', 'high-gloss', 'matt'], default: 'suede',
    about: 'PVC foil pressed over routed MDF and wrapped round its edges: no band',
  },
};

// how the library names a shade's surface, to ours (SpaceCraft's finish_library, shutter shades); first match wins
const LIB = [
  [/anti[- ]?finger|soft touch|feather|feature touch|linen/i, 'soft-touch'],
  [/hi(gh)? gloss|ultra gloss|luster/i, 'high-gloss'],
  [/metallic|brushed|star ?dust/i, 'metallic'],
  [/textur/i, 'textured'],
  [/suede/i, 'suede'],
  [/mat+e?\b/i, 'matt'],
];
/** our surface for a library shade (its family and surface name), or the family's default where the name says nothing
 *  the family makes */
export function surfaceOfShade(family, name) {
  const F = FAMILIES[family]; if (!F) return null;
  const s = String(name ?? '');
  for (const [re, id] of LIB) if (re.test(s) && F.surfaces.includes(id)) return id;
  return F.default;
}

/** the families a front type is sold in (mirror and the aluminium frame: none) */
export const familiesFor = (front) => Object.keys(FAMILIES).filter((k) => FAMILIES[k].front === front);
/** a front type's default family: PD's glossy laminate default (11 Dec 2026) for laminate, else its own */
export const DEFAULT_FAMILY = { prelam: 'prelam', laminate: 'high-gloss', acrylic: 'acrylic', pu: 'pu', membrane: 'membrane' };

/** why this family and surface can't go on this front type, or null */
export function surfaceWhy(front, family, surface) {
  if (!familiesFor(front).length) return family || surface ? `${front === 'alu' ? 'an aluminium frame' : 'a mirror'} takes no family or surface` : null;
  const F = FAMILIES[family];
  if (!F) return `no finish family ${family}`;
  if (F.front !== front) return `${F.label} is made as ${F.front}, not ${front}`;
  if (!F.surfaces.includes(surface)) return `${F.label} is not made ${SURFACES[surface]?.label.toLowerCase() ?? surface}: only ${F.surfaces.map((x) => SURFACES[x].label.toLowerCase()).join(', ')}`;
  return null;
}

export const SF_ASSUMED = [
  'thermo laminate built as laminate: Nucleus keeps it as a series, not what the grade changes in the build',
  'a high-gloss front supplied under a protective film',
  "each surface's gloss and metalness in 3D",
  "the library's surface names read into six surfaces (anti-fingerprint, linen and feather touch as soft touch)",
];
