// SKU Creator V3, loop WF: the wardrobe's front type (its finish) as its own layer over the loft (W1), the hinged
// wardrobe (W2) and the sliding wardrobe (W3). PD, 11 Dec 2026: "we should do different kinds of finishes of the
// wardrobes ... an aluminium shutter base with a glass front (frosted, tinted, or plain glass). It can be sliding, hinged,
// laminate, acrylic, or membrane ... we need to make sure that for our wardrobe runs, we're able to cover all these types."
//
// Each front type carries what it changes on the unit: the door's thickness and edge, its weight (which decides the hinge
// count and type, and a sliding track's load), the largest size it is made in, the handles it takes and whether its cup
// is drilled. Every number has its source:
//   'nucleus'  Nucleus's own tables (finishtypes, finishtypeseries, shuttertypes, glasses; SKU Creator V2's staged dump
//              preprod-2026-11-06, read-only: names, flags, thicknesses and size limits, never a rate or cost)
//   'homes'    what homes bought on wardrobes, lofts and storage last year (Catalogue Consolidation's
//              .data/modules-wardrobes.json materials; Atom Simple's facades: the finish families chosen on each front set)
//   'maker'    a maker's published figure (SKU Creator V2's docs/construction-research/wardrobe-hardware.md)
//   'physics'  a material's density times its thickness
//   'assumed'  ours, said, until a maker's sheet or PD says otherwise
import { GLASS_SHADES } from './glass-shades.mjs';
export const WF_RULES_VERSION = 'WF.2026-12-11.3';
// PD, 11 Dec 2026, on the first build: "Keep mirror; build alu drawers as mixed front. We should keep PU lacquered glass
// as well, but we should take out veneer because we are not doing on site." Mirror stays, PU and lacquered glass join,
// an aluminium frame's drawer fronts are board (DRAWERS_FOR_FRAME), and veneer is out (NOT_BUILT).

// what homes chose on the loft and wardrobe boxes' fronts last year, pieces by finish family (Atom Simple's facades,
// summed over the loft box and the two wardrobe boxes): the order the front types are listed in
export const CHOSEN = {
  src: 'homes', basis: 'rank by pieces on the loft and wardrobe boxes, last year (the counts are not in this public copy)',
  pieces: { Laminate: 11, Prelam: 10, 'Glass: Mirror': 9, Acrylic: 8, Membrane: 7, PU: 6, 'Glass: Tinted': 5, 'Glass: Fluted': 4, 'Glass: Clear': 3, 'Glass: Lacquered': 2, 'Glass: Frosted': 1 },
};

// the board under a board front: 750 kg/m3, the density Hettich's hinge chart is drawn for (maker: 19 mm chipboard at
// 750 kg/m3); HPL laminate 1.4 g/cm3, acrylic 1.19, glass 2.5 (physics)
const BOARD = 0.75, HPL = 1.4, ACR = 1.19, GLASS = 2.5;
const kg = (mm, density) => Math.round(mm * density * 100) / 100; // kg per m2 of a sheet mm thick

// the handles a front can take, as the unit's opening asks for them
//   drilled   a bar handle screwed through the door (the unit's Handle)
//   profile   a pull in the door's own edge: the aluminium frame's handle profile (Nucleus "Aluminium Profile With
//             Handle"), or an edge profile screwed on where a handle can't be drilled (the unit's Handle)
//   gprofile  a G-profile on the carcass, the door handleless (the unit's G-profile)
//   push      a push latch, the door handleless (the unit's Push)
export const FINISHES = {
  prelam: {
    label: 'Pre-laminated board', family: 'Prelam', kind: 'board',
    // 18 mm pre-laminated MDF (Nucleus: Prelam AQS-MDF-Clr-BSL 18, on homes' wardrobe fronts), a 1 x 22 band all
    // round (Nucleus: WantEB on the prelam types; 1 x 22 the band on most homes' fronts, homes)
    t: 18, tSrc: 'nucleus', edge: { band: true, mm: 1, src: 'nucleus' },
    kgm2: kg(18, BOARD), kgSrc: 'physics',
    max: { w: 1200, h: 2400 }, min: { w: 100, h: 100 }, maxSrc: 'assumed', // one 2,440 x 1,220 board less its trim (W3's door rule)
    handles: ['drilled', 'gprofile', 'push'], handleSrc: 'nucleus', cup: true, sliding: true,
    look: { face: 0xece7de, band: 0xe3ddd2, gloss: 0.1 },
  },
  laminate: {
    label: 'HPL laminate on board', family: 'Laminate', kind: 'board',
    // 16 mm MDF with 1 mm HPL each face (Nucleus: AQS-MDF-R 16 OSL on homes' fronts; Laminate series 0.8 to 1.25),
    // 18 in all; a 2 x 22 band (Nucleus: WantEB; 2 x 22 on homes)
    t: 18, tSrc: 'nucleus', edge: { band: true, mm: 2, src: 'nucleus' },
    kgm2: kg(16, BOARD) + kg(2, HPL), kgSrc: 'physics',
    max: { w: 1200, h: 2400 }, min: { w: 0, h: 0 }, maxSrc: 'nucleus', // Nucleus's Laminate series: 1,200 x 2,400, no least size (DesignCafe's 30 x 200)
    handles: ['drilled', 'gprofile', 'push'], handleSrc: 'nucleus', cup: true, sliding: true,
    look: { face: 0x6b4a33, band: 0x5e412d, gloss: 0.9 }, // glossy brown, every unit's default front (PD, 11 Dec 2026)
  },
  acrylic: {
    label: 'Acrylic on board', family: 'Acrylic', kind: 'board',
    // a 1.5 mm acrylic face on 16.5 mm MDF, 18 in all (assumed: Nucleus keeps no thickness for its Acrylic types); a band
    // matched to the gloss (Nucleus: WantEB on every Acrylic type; DesignCafe's 1.3 x 23 SHGL band)
    t: 18, tSrc: 'assumed', edge: { band: true, mm: 1.3, src: 'nucleus' },
    kgm2: kg(16.5, BOARD) + kg(1.5, ACR), kgSrc: 'physics',
    max: { w: 1200, h: 2400 }, min: { w: 100, h: 100 }, maxSrc: 'assumed', // Nucleus sets no limit on Acrylic: the board's
    handles: ['drilled', 'gprofile', 'push'], handleSrc: 'nucleus', cup: true, sliding: true,
    look: { face: 0xa83a3c, band: 0x9a3436, gloss: 0.9 },
  },
  membrane: {
    label: 'Membrane (PVC foil on MDF)', family: 'Membrane', kind: 'board',
    // PVC foil pressed over a routed 18 mm MDF front, wrapped round its edges: no band (Nucleus: IsMembrane, WantEB 0)
    t: 18, tSrc: 'assumed', edge: { band: false, mm: 0, src: 'nucleus' },
    kgm2: kg(18, BOARD) + 0.5, kgSrc: 'assumed', // the foil about 0.5 kg/m2 (assumed)
    // Nucleus's Membrane and Membrane-22 series: at most 600 wide and 2,250 high
    max: { w: 600, h: 2250 }, min: { w: 100, h: 100 }, maxSrc: 'nucleus',
    // no G-profile: Nucleus's G-profile shutters on the loft and base boxes don't take Membrane (its wall ones do)
    handles: ['drilled', 'push'], handleSrc: 'nucleus', cup: true, sliding: true,
    look: { face: 0xd8cdb8, band: 0xd8cdb8, gloss: 0.35, routed: true },
  },
  pu: {
    label: 'PU (painted MDF)', family: 'PU', kind: 'board',
    // 18 mm MDF sprayed in PU, matt or high gloss, painted round its edges: no band (Nucleus: PU-18, "PU OSL-18", Plain
    // Matt and Plain HGL, WantEB 0 on HomeLane's PU types)
    t: 18, tSrc: 'nucleus', edge: { band: false, mm: 0, src: 'nucleus' },
    kgm2: kg(18, BOARD) + 0.3, kgSrc: 'assumed', // the PU coat about 0.3 kg/m2 both faces (assumed)
    // HomeLane's PU-18 sets no size: the board's (assumed). DesignCafe's Signature PU on wardrobes is made 448 to 600 wide
    max: { w: 1200, h: 2400 }, min: { w: 100, h: 100 }, maxSrc: 'assumed',
    handles: ['drilled', 'gprofile', 'push'], handleSrc: 'nucleus', cup: true, sliding: true,
    look: { face: 0x3e5a52, band: 0x3e5a52, gloss: 0.3 },
  },
  mirror: {
    label: 'Mirror on board', family: 'Glass: Mirror', kind: 'board', kept: 'PD, 11 Dec 2026: keep mirror',
    // not in PD's first list, kept by him; the most-chosen wardrobe front after laminate and prelam: a 4 mm mirror stuck on an
    // 18 mm board with mirror tape and held at its edges by studs (Nucleus BOM: Mirror, 3M 25 mm mirror tape, mirror
    // holding stud, homes); 22 in all, the board banded
    t: 22, tSrc: 'nucleus', edge: { band: true, mm: 1, src: 'nucleus' },
    kgm2: kg(18, BOARD) + kg(4, GLASS), kgSrc: 'physics',
    max: { w: 1200, h: 2400 }, min: { w: 100, h: 100 }, maxSrc: 'assumed',
    // nothing drilled through the mirror: an edge profile for a handle, a G-profile or push (assumed)
    handles: ['profile', 'gprofile', 'push'], handleSrc: 'assumed', cup: true, sliding: true,
    look: { face: 0xdfe8ec, band: 0xe3ddd2, gloss: 1, mirror: true },
  },
  alu: {
    label: 'Aluminium frame with glass', family: 'Aluminium frame', kind: 'frame',
    // a 20 mm aluminium profile frame (Nucleus: ALU_Raw_20 on homes' fronts; its Aluminium Profile finish types 19 to
    // 21 mm), the glass in its groove; no band, the frame is the edge (Nucleus: WantEB 0 on the Aluminium types)
    t: 20, tSrc: 'nucleus', edge: { band: false, mm: 0, src: 'nucleus' },
    frame: { face: 45, kgPerM: 0.65, faceSrc: 'nucleus', kgSrc: 'assumed' }, // K7's 45 mm face; 0.65 kg a metre (assumed)
    // Nucleus's Aluminium Profile series: 200 x 200 to 1,200 x 2,400
    max: { w: 1200, h: 2400 }, min: { w: 200, h: 200 }, maxSrc: 'nucleus',
    // the frame's own handle profile, a G-profile (the profile without a handle) or push (Nucleus: Aluminium Profile With
    // and Without Handle; Alu Profile Push To Open Shutter); nothing drilled through glass
    handles: ['profile', 'gprofile', 'push'], handleSrc: 'nucleus', cup: false, sliding: true,
    look: { frame: 0xc9cdd2 },
  },
};

// the glass in an aluminium frame, by kind; a kind with shades takes one (Nucleus's glasses: Clear and Frosted "Glass" 4 or
// 5 mm, the tinted 4 mm, fluted 5 mm, lacquered (back-painted, opaque) 4 mm; the ones homes chose on wardrobe and loft
// fronts). 5 mm where Nucleus has both (K7's pane). The shade changes only the colour: not the thickness, weight or hinges.
// PD, 11 Dec 2026: "the fluted glass can also be either clear, bronze, or black ... the same colour combinations as tinted
// glass ... the lacquered glass also should have a bunch of variants ... colour selection that is enabled once lacquered
// glass is selected ... whether we use tinted or fluted, the same shades are offered."
export const TINTS = {
  // one tint list for tinted and fluted glass: every tint Nucleus has on either (src/rules/glass-shades.mjs, generated)
  clear: { label: 'Clear', look: { color: 0xcfe3e6, opacity: 0.25 } },
  grey: { label: 'Grey', look: { color: 0x3f454b, opacity: 0.55 } },
  bronze: { label: 'Bronze', look: { color: 0x7a5434, opacity: 0.55 } },
  brown: { label: 'Brown', look: { color: 0x5a3d2b, opacity: 0.6 } },
  black: { label: 'Black', look: { color: 0x1b1d1f, opacity: 0.72 } },
};
const tintsSeen = Object.keys(TINTS).filter((t) => GLASS_SHADES.tints.tinted[t] || GLASS_SHADES.tints.fluted[t]);
// a lacquered shade's colour on the page: from its name (assumed: Nucleus keeps names, not colours)
const HUES = [[/black|graphite black|night/i, 0x1d1e20], [/graphite|titanium|slate|window grey|cement grey|stone/i, 0x5b6066], [/grey|gray|argent|alumin/i, 0x9a9ea2],
  [/white|ivory|milk|canvas|silver|champagne/i, 0xece8df], [/beige|pearl|coco|earthen|terrabraun|rose beige/i, 0xc9b79c], [/brown|choco|chestnut|copper/i, 0x6b4630],
  [/red|ruby|opera|flame|brick|terracotta|geranium|autumn|red earth/i, 0x9b2f2a], [/pink|peach|lilac|lavender/i, 0xd9a3b5], [/violet|purple|indigo|heather/i, 0x5d4a86],
  [/orange|sfo/i, 0xd8742d], [/yellow|mustard|maize|golden|solar|honey/i, 0xd9b33b], [/green|mint|moss|olive|grass|pista/i, 0x6f8f62],
  [/turquoise|aqua|atoll|sky|blue/i, 0x4f7fa6]];
const hueOf = (name) => (HUES.find(([re]) => re.test(name)) ?? [null, 0x8a8f94])[1];
export const LACQUER = Object.fromEntries(Object.entries(GLASS_SHADES.lacquered).map(([name, brands]) => [name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), { label: name, brands, look: { color: hueOf(name), opacity: 0.97 } }]));
export const GLASSES = {
  clear: { label: 'Plain (clear)', mm: 5, src: 'nucleus', look: { color: 0xcfe3e6, opacity: 0.2, rough: 0.04 } },
  frosted: { label: 'Frosted', mm: 5, src: 'nucleus', look: { color: 0xf1f4f4, opacity: 0.78, rough: 0.95 } },
  // tinted: the tints but clear (a clear tinted glass is the plain glass)
  tinted: { label: 'Tinted', mm: 4, src: 'nucleus', shades: tintsSeen.filter((t) => t !== 'clear'), look: { rough: 0.05 } },
  fluted: { label: 'Fluted', mm: 5, src: 'nucleus', shades: tintsSeen, look: { rough: 0.5, fluted: true } },
  // back-painted glass, opaque, in the same aluminium profiles (Nucleus: Lacquered Glass, Profi and Armadio Lacquered
  // Glass on shutters, 4 mm on most, Armadio's 5; chosen on wardrobe and loft fronts), in every lacquered
  // colour Nucleus has enabled on a shutter
  lacquered: { label: 'Lacquered (back-painted)', mm: 4, src: 'nucleus', shades: Object.keys(LACQUER), look: { rough: 0.12 } },
};
// the glass ids before shades (tests, saved links): kept working
const GLASS_ALIAS = { 'tinted-grey': 'tinted:grey', 'tinted-bronze': 'tinted:bronze' };
/** a glass id, 'kind' or 'kind:shade', as { kind, shade } with the kind's first shade where it has shades and none was said */
export function glassOf(id) {
  const [kind, sh] = (GLASS_ALIAS[id] ?? id ?? 'clear').split(':'), G = GLASSES[kind]; if (!G) return null;
  if (!G.shades) return sh ? null : { kind, shade: null };
  const shade = sh ?? G.shades[0]; return G.shades.includes(shade) ? { kind, shade } : null;
}
/** how many shades a glass kind is offered in (1 for a kind with none) */
export const shadesOf = (kind) => GLASSES[kind]?.shades?.length ?? 1;

export const HINGE = {
  // a board front's hinge: the order maker's 35 mm cup hinge (src/rules/kitchen-base.mjs), for doors 15 to 22 mm (maker:
  // Hettich Sensys 8645i 15 to 22, Ebco Linear 14 to 22)
  cup: { name: "the order maker's 35 mm cup hinge", t: [15, 22], src: 'maker' },
  // an aluminium frame's hinge: Hettich's Sensys 8638i for 19 mm aluminium profiles (TA32, 95 degrees), fixed in the
  // profile, nothing drilled in a board (homes: on HomeLane homes' wardrobes; Nucleus's Has19mmAluHinges flag)
  alu: { name: 'Hettich Sensys 8638i, TA32, for 19 mm aluminium profiles, 95 degrees', t: [19, 21], src: 'homes', maker: 'Hettich' },
  // what one hinge carries: Tyrox's 7 kg a hinge (maker; Tyrox the hinge on most HomeLane wardrobes, homes). The
  // count is the larger of the size rule's and the weight's. Hettich's alu-frame hinge's own load is not published: 7 kg
  // taken for it too (assumed)
  kgPer: 7, kgSrc: 'maker', aluKgSrc: 'assumed',
};

// a sliding door's track: the lightest that carries the heaviest door and takes its thickness (maker figures)
export const TRACKS = [
  { id: 'slide50', name: 'Ebco Hi-Slide 50 (HomeLane) or Slido F-Line18 50 (DesignCafe)', kg: 50, t: [18, 25], src: 'maker', homes: 'Ebco Hi-Slide 50 on HomeLane homes, Slido F-Line18 50 on DesignCafe homes', tSrc: "Ebco's Topper 18-20 and 20-25 at 50 kg" },
  { id: 'slide80', name: 'Ebco Hi-Slide Topper 16-46', kg: 80, t: [16, 46], src: 'maker', homes: 'none last year' },
];

// what an aluminium-frame loft's top filler is made of (assumed; Nucleus has an Alu Filler, AFL)
export const FILLER_FOR_FRAME = { finish: 'prelam', src: 'assumed' };
// an aluminium frame's drawer fronts: board, the doors over them in the frame (PD, 11 Dec 2026: "build alu drawers as
// mixed front"; W2's drawer fronts are 198 high, under Nucleus's 200 x 200 least aluminium front). Which board is assumed
export const DRAWERS_FOR_FRAME = { finish: 'prelam', src: 'PD', boardSrc: 'assumed' };
// what homes chose that V3 does not build as a front type, and why
export const NOT_BUILT = { Veneer: "PD, 11 Dec 2026: out, we don't finish veneer on site" };

export const WF_ASSUMED = [
  "acrylic's and membrane's 18 mm (Nucleus keeps no thickness for them)",
  'a membrane foil about 0.5 kg/m2; an aluminium profile 0.65 kg a metre',
  "the largest prelam, acrylic and mirror front one 2,440 x 1,220 board less its trim (Nucleus sets none)",
  "Hettich's aluminium-frame hinge taken at Tyrox's 7 kg a hinge (its load not published)",
  "a mirror front's handle an edge profile, nothing drilled through the mirror",
  "an aluminium-frame loft's top filler in prelam (Nucleus has an aluminium filler)",
  "a PU coat about 0.3 kg/m2, and PU made to one board's size (HomeLane's PU-18 sets none; DesignCafe's wardrobe PU 448 to 600 wide)",
  "an aluminium frame's board drawer fronts in prelam (PD set board, not which)",
  "a glass shade's colour on the page (Nucleus keeps each shade's name, not its colour)",
];

/** the front type asked for: a finish, and for an aluminium frame its glass */
export function finishOf(id, glass) {
  const F = FINISHES[id]; if (!F) return null;
  if (F.kind !== 'frame') return { id, ...F, glass: null };
  const g = glassOf(glass); if (!g) return null;
  const G = GLASSES[g.kind], S = g.shade ? (g.kind === 'lacquered' ? LACQUER[g.shade] : TINTS[g.shade]) : null;
  const look = { opacity: 0.5, ...G.look, ...(S?.look ?? {}) };
  return { id, ...F, glass: { ...G, id: g.shade ? `${g.kind}:${g.shade}` : g.kind, kind: g.kind, shade: g.shade, label: S ? `${S.label} ${G.label.toLowerCase()}` : G.label, look } };
}
/** a front's weight: a board's by its area, a frame's its glass and its profiles */
export function frontKg(F, w, h) {
  if (F.kind === 'frame') { const a = F.frame.face, gw = Math.max(0, w - 2 * a + 10), gh = Math.max(0, h - 2 * a + 10); return Math.round(((gw * gh) / 1e6 * kg(F.glass.mm, GLASS) + (2 * (w + h)) / 1000 * F.frame.kgPerM) * 10) / 10; }
  return Math.round((w * h) / 1e6 * F.kgm2 * 10) / 10;
}
/** the hinges a door needs for its weight (the size rule may want more) */
export const hingesForKg = (kgs) => Math.max(2, Math.ceil(kgs / HINGE.kgPer));
/** the lightest track that carries the heaviest door and takes its thickness, or null */
export const trackFor = (kgs, t) => TRACKS.find((x) => x.kg >= kgs && t >= x.t[0] && t <= x.t[1]) ?? null;
/** the handle a front of this type gets for the unit's opening, or null where it takes none of that kind */
export function handleFor(F, opening) {
  if (opening === 'Handle') return F.handles.includes('drilled') ? 'drilled' : F.handles.includes('profile') ? 'profile' : null;
  if (opening === 'G-profile') return F.handles.includes('gprofile') ? 'gprofile' : null;
  if (opening === 'Gola') return 'gola'; // loop FX: the Gola channel in the carcass, any front handleless over it (Nucleus's Gola wall units carry the aluminium glass shutter too, K8's A)
  if (opening === 'Push') return F.handles.includes('push') ? 'push' : null;
  if (opening === 'Inset' || opening === 'Overlay') return 'profile'; // a sliding door's pull in its leading edge
  return null;
}
