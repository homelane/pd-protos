// The standards on record (PD, 19 Oct 2026: "Let's get some standards on the record, which you then make sure we're
// correcting our system and the SKUs based on ... registered must-haves and good-to-haves"). Each standard says what
// HomeLane takes from it; HL_SPEC turns that into the specification the catalogue is built to; rules/standards.ts
// checks every SKU against it (a must-have blocks approval, a good-to-have warns). A standard marked reference is
// used to compare, not adopted. Numbers come from the standard or a published summary of it, each with its source
// (verified: read on the page; false: from a secondary or paywalled source, to confirm).

export type StandardBody = 'BIS' | 'CEN' | 'ISO' | 'ANSI/KCMA' | 'ASTM' | 'NKBA' | 'Industry' | 'Maker' | 'HomeLane';

export interface Standard {
  id: string;
  /** as it is cited: IS 303:2024 */
  code: string;
  body: StandardBody;
  title: string;
  /** what it covers */
  scope: string;
  /** what HomeLane takes from it, with its numbers */
  takes: string[];
  /** adopted: HomeLane builds and checks to it; reference: used to compare, not adopted */
  status: 'adopted' | 'reference';
  source: { url: string; verified: boolean; note?: string };
}

export const STANDARDS_ADOPTED = '2026-10-19';

export const STANDARDS: Standard[] = [
  // ---- boards
  { id: 'is-303', code: 'IS 303:2024', body: 'BIS', title: 'Plywood for general purposes', status: 'adopted',
    scope: 'Plywood grades, types, construction, properties and marking.',
    takes: ['Carcass plywood is BWR grade at the least (grades: MR, BWR, BWP).', 'Formaldehyde class E1.', 'Thicknesses 3, 4, 5, 6, 9, 12, 15, 19, 22 and 25 mm.'],
    source: { url: 'https://www.bis.gov.in/wp-content/uploads/2024/07/PM-IS-303-_July-24.pdf', verified: true } },
  { id: 'is-710', code: 'IS 710:2024', body: 'BIS', title: 'Marine plywood', status: 'adopted',
    scope: 'Plywood for marine and wet use, tested by a 72-hour boil.',
    takes: ['Sink and vanity units: BWP (IS 303) or marine (IS 710) plywood is recommended (Greenply: "non-negotiable" round the sink and hob).'],
    source: { url: 'https://www.greenply.com/blogs/bwp-vs-bwr-plywood-which-grade-should-you-choose-for-your-home', verified: true, note: 'Practice from a manufacturer; IS 710 itself paywalled' } },
  { id: 'is-12823', code: 'IS 12823:2025', body: 'BIS', title: 'Prelaminated particle board', status: 'adopted',
    scope: 'Grades REG-A, REG-B, MR and HMR; surface types; tolerances; formaldehyde.',
    takes: ['Formaldehyde E1: 8 mg/100 g or less by the perforator test (E2: over 8 up to 30).', 'Thickness tolerance 0.3 mm; length and width 5 mm a metre.', 'Lists 2440 x 1220 and 2440 x 1830 among its sizes.'],
    source: { url: 'https://fippi.org/wp-content/uploads/2026/08/12823_2025_compressed.pdf', verified: true } },
  { id: 'is-14587', code: 'IS 14587:2025', body: 'BIS', title: 'Prelaminated MDF', status: 'adopted',
    scope: 'Prelaminated medium density fibreboard on IS 12406 MDF; grades and E1/E2 as IS 12823.',
    takes: ['MDF and HDHMR boards to E1.'],
    source: { url: 'https://fippi.org/wp-content/uploads/2026/08/14587_2025_compressed-1.pdf', verified: true } },
  { id: 'en-13986', code: 'EN 13986 / REACH Annex XVII entry 77', body: 'CEN', title: 'Wood-based panels: formaldehyde', status: 'reference',
    scope: 'European emission class E1 and the 2026 furniture limit.',
    takes: ['E1 is 0.124 mg/m3 (0.1 ppm) by the EN 717-1 chamber; from 6 Aug 2026 the EU limit for furniture is 0.062 mg/m3.'],
    source: { url: 'https://measurlabs.com/blog/formaldehyde-testing-and-regulations-in-the-eu/', verified: true } },
  { id: 'board-2440', code: '2440 x 1220 mm (8 x 4 ft)', body: 'Industry', title: 'The standard board sheet', status: 'adopted',
    scope: 'The panel size most used worldwide for plywood, MDF and particle board.',
    takes: ['HomeLane cuts and nests on 2440 x 1220 mm sheets (was 2440 x 1830, 8 x 6 ft, until 19 Oct 2026).', 'Europe also uses 2800 x 2070 for particle board and MDF; IS 12823 lists 2440 x 1830 too.'],
    source: { url: 'https://en.wikipedia.org/wiki/Plywood', verified: true, note: '"most commonly used ... 4 by 8 feet (1,220 mm x 2,440 mm)"' } },

  // ---- glass
  { id: 'is-2553', code: 'IS 2553 (Part 1):2018', body: 'BIS', title: 'Safety glass', status: 'adopted',
    scope: 'Toughened and laminated safety glass; ISI mark mandatory since 16 Sep 2020 (Safety Glass QCO 2020).',
    takes: ['Glass in a door or a shelf is toughened safety glass with the ISI mark, 5 mm at the least.'],
    source: { url: 'https://alephindia.in/isi-product/safety-glass-is-2553-part-1-2018.php', verified: true } },

  // ---- strength, safety, stability
  { id: 'en-14749', code: 'EN 14749:2016+A1:2022', body: 'CEN', title: 'Domestic and kitchen storage units and worktops: safety', status: 'adopted',
    scope: 'Shelves, doors, drawers, flaps, worktops, wall-hung units with their fixings, stability, units fixed to the building, vertical glass.',
    takes: ['A wall-hung unit is tested with its attachment devices: every wall unit hangs on hanging brackets.',
      'Loads in use (Table 1): 0.2 kg a dm3 inside a drawer (its bottom times its clear height), 4.0 kg a dm on a clothes rail, 0.65 kg a dm2 on every storage surface; a unit marked with a maximum load is tested at 1.2 times it.', 'Floor units that must be fixed to the building come with their fixing: a tall unit or wardrobe is fixed to the wall against tipping.',
      'Vertical glass (clause 5.6) is toughened to EN 12150-1, or meets EN 12600 or EN 14072, where it is 0.1 m2 or more, its smaller side 200 mm or more, or any part under 900 mm from the floor.'],
    source: { url: 'https://normy.normoff.gov.sk/norma/135304/nahlad', verified: true, note: 'Scope and contents read; clause text paywalled; glass criteria from SATRA (satra.com/spotlight/article.php?id=366)' } },
  { id: 'iso-7170', code: 'ISO 7170:2021', body: 'ISO', title: 'Storage units: strength, durability and stability test methods', status: 'reference',
    scope: 'Test methods aligned with EN 16122, with domestic and kitchen load tables.',
    takes: ['TV unit stability: 60 Nm overturning moment, template centre of gravity 150 mm from the front.'],
    source: { url: 'https://catas.com/uploads/media/catas-iso-7170-eng.pdf', verified: true } },
  { id: 'is-17634', code: 'IS 17634:2022', body: 'BIS', title: 'Storage units', status: 'reference',
    scope: 'Wardrobes, cabinets and cupboards, under the Furniture (Quality Control) Order 2025.',
    takes: ['To confirm with a legal read: whether the QCO covers installed (custom) cabinets and wardrobes. Its test values are paywalled.'],
    source: { url: 'https://alephindia.in/blog/bis-certification-for-furniture', verified: true } },
  { id: 'kcma-a161', code: 'ANSI/KCMA A161.1-2022', body: 'ANSI/KCMA', title: 'Kitchen cabinet performance and construction', status: 'adopted',
    scope: 'US cabinet tests: shelves, wall-cabinet hanging, doors and drawers, and what a cabinet must enclose.',
    takes: ['A shelf under 15 lb a sq ft (0.73 kg/dm2) for 7 days sags 1.6 mm per 305 mm of span at most, never more than 6.4 mm (for reference; HomeLane checks the stricter EN 16121 limit).',
      'Wall cabinets are fully enclosed: backs, bottoms, sides and tops (clause 2.1); exposed sides are finished (8.1.1).', 'Doors and drawers last 25,000 cycles.'],
    source: { url: 'https://kcma.org/sites/default/files/2024-08/KCMA%20A161.1%202022%20High%20Res.pdf', verified: true } },
  { id: 'en-16121', code: 'EN 16121 / UNI 11663 / ISO 7170', body: 'CEN', title: 'Shelf deflection: limit and loads', status: 'adopted',
    scope: 'The shelf deflection limit European storage standards use, and the loads ISO 7170 tests at, by use.',
    takes: ['A shelf sags no more than 0.5% of its span (L/200): EN 16121 and UNI 11663 (CATAS: "most technical specifications").',
      'At the load for its use: 1.5 kg/dm2 kitchen and bathroom, 1.0 kg/dm2 a wardrobe or other domestic storage, 2.0 kg/dm2 books and heavy storage (ISO 7170, UNI 11663, EN 16121).',
      'Long-term loading can add up to half again (creep): a good-to-have keeps the sag inside the limit with it. A wider shelf takes a partition or support (CPA: a centre support lets each span grow about 1.34 times).'],
    source: { url: 'https://catas.com/uploads/media/catas-tabellanormemobilieng.pdf?v3.1', verified: true, note: 'Loads and limits from the CATAS comparison table; spans by the CPA shelving bulletin method (compositepanel.org)' } },
  { id: 'aws-10', code: 'AWS 2nd Ed., Section 10', body: 'Industry', title: 'Architectural Woodwork Standards: casework', status: 'reference',
    scope: 'US architectural casework: shelf load and deflection, exposed and concealed surfaces, corners.',
    takes: ['Adjustable shelves: 40 lb a sq ft general, 50 for books, deflecting no more than L/144.', 'Tops above 2,032 mm and ends that butt together are concealed surfaces; interiors seen with doors open are semi-exposed and finished.'],
    source: { url: 'https://awiqcp.org/wp-content/uploads/2020/12/awi-qcp-architectural-woodworking-standards-2nd-edition-section-10.pdf', verified: true } },
  { id: 'astm-f2057', code: 'ASTM F2057-23 / 16 CFR 1261', body: 'ASTM', title: 'Clothing storage units: stability', status: 'reference',
    scope: 'Free-standing clothing storage 27 in (686 mm) or taller; built-in units are excluded.',
    takes: ['A tip restraint comes with the unit (HomeLane fixes every tall unit and wardrobe to the wall instead).'],
    source: { url: 'https://www.govinfo.gov/content/pkg/FR-2023-05-04/html/2023-08997.htm', verified: true } },

  // ---- fittings and drilling
  { id: 'system-32', code: '32 mm system', body: 'Industry', title: 'System 32 drilling', status: 'adopted',
    scope: 'Line boring for hardware; no standards body defines it.',
    takes: ['5 mm holes at 32 mm centres, 12 to 14 mm deep, the first row 37 mm from the front edge.', '35 mm hinge cup; mounting plates on the 37 mm line.'],
    source: { url: 'https://en.wikipedia.org/wiki/32_mm_cabinetmaking_system', verified: true, note: 'Hinge cup and plate: publications.blum.com/2022/catalogue/en/663' } },
  { id: 'hinge-count', code: 'Hettich and Blum hinge guidance', body: 'Maker', title: 'Hinges a door needs', status: 'adopted',
    scope: 'Concealed hinges by door height, weight and width.',
    takes: ['Up to 900 mm high: 2 hinges; up to 1600: 3; up to 2000: 4; up to 2400: 5 (doors up to 600 wide; Hettich).', 'A door wider than 600 mm takes one more (Blum).',
      'The crank follows the overlay: full overlay (Hettich Sensys base 12.5 mm; Blum overlay), half overlay where two doors share a side (base 3 mm, 9.5 more crank; Blum dual), inset (base -4 mm; Blum inset). 110 degrees as standard; a zero-protrusion wide angle (Blum 155, Hettich Sensys 8657i 165) in front of drawers or pull-outs inside; the blind-corner hinge (Blum 79B9550) on a blind-corner door.',
      'By weight too: 2 hinges up to 7.7 kg, 3 up to 13.7, 4 up to 17.1, 5 up to 22 (Hettich Sensys chart, doors up to 600 wide, a guide); past 650 mm wide a trial fitting (Blum).'],
    source: { url: 'https://ea.blum.com/en/number-of-hinges/', verified: true, note: 'Hettich table from its India catalogue (catalog.hettich.com), not read in full' } },
  { id: 'en-15939', code: 'EN 15939:2011', body: 'CEN', title: 'Furniture hardware: wall-cabinet hangers, strength and load capacity', status: 'adopted',
    scope: 'How a hanger\'s load is rated, on three test frames: A (a cabinet taller than deep), B (as tall as deep), C (lower than deep).',
    takes: ['A hanger is rated per piece on the frame that matches the unit: a unit lower than it is deep (a loft, an over-fridge unit) holds less (Hettich SAH 500: 110 kg on A, 50 on C).',
      'The bill of materials names no hanger: a pair is taken at 90 kg (Hettich SAH 215, 45 kg each on frame A) until the one HomeLane buys is named. Ebco CHC1 is rated 300 kg a pair, Hafele\'s concealed hanger 130.'],
    source: { url: 'https://catas.com/uploads/media/catas-en-15939-eng.pdf', verified: true, note: 'Ratings from shop.hettich.com, files.hafele.co.uk 23T7-220 and 23T7-229, dashboard.ebco.in' } },
  { id: 'din-68890', code: 'DIN 68890 (Hettich wardrobe tube)', body: 'Maker', title: 'Wardrobe rails: free span', status: 'adopted',
    scope: 'How far a 30 x 15 mm oval steel wardrobe tube spans.',
    takes: ['A centre support from 800 mm; 1130 mm free span at the most (Hettich).', 'Emuca rates its aluminium 30 x 15 rail 40 kg a metre spread (ISO 7170).'],
    source: { url: 'https://shop-diy.hettich.com/de_EN/Hettich/Cabinet-interior-fittings-&-Accessories/Cabinet-tubes-&-Cabinet-tube-bearing/Wardrobe-tube,-oval,-%C3%98-15-30-x-1500-mm,-steel-nickel-plated/p/9155006', verified: false, note: 'Read from a search result; the page is script-drawn' } },
  { id: 'lift-up-sizing', code: 'Hafele and Hepo lift-up selection', body: 'Maker', title: 'Lift-ups by cabinet height and flap weight', status: 'adopted',
    scope: 'How a flap fitting is chosen.',
    takes: ['Hafele Free Fold by cabinet height and flap weight with its handle: 520 to 590 mm 2.4 to 15.2 kg; 650 to 730 2.0 to 17.2; 710 to 790 3.6 to 14.4; 840 to 910 4.7 to 12.2, across its models; in doubt, the stronger.',
      'Hepo gas springs 3.2 to 35 kg flap weight with its handle (from search results; Hepo\'s site could not be read).'],
    source: { url: 'https://files.hafele.co.uk/CatalogFiles/www/23T9-214.pdf', verified: true, note: 'Hepo: hepoindia.com catalogues, not read directly' } },
  { id: 'board-density', code: 'Board densities', body: 'Industry', title: 'What a board weighs', status: 'adopted',
    scope: 'For a door\'s, a drawer\'s and a unit\'s weight.',
    takes: ['MDF and HDHMR 900 kg/m3, particle board 700 (Hettich\'s flap tables; IS 12406 MDF 600 to 900, IS 12823 particle board 500 to 900).',
      'Plywood BWR 700 and BWP 800 kg/m3: makers\' figures only, no standard states one. Glass 2,500 kg/m3 (EN 572-1); a 1 mm laminate face 1.45 kg/m2.',
      'Typical figures, not HomeLane\'s boards weighed: one sheet of each grade weighed would settle them.'],
    source: { url: 'https://fippi.org/wp-content/uploads/2026/08/12406_2025_compressed.pdf', verified: true, note: 'IS 12823:1990 clause 10.2; Hettich flap catalogue 2016; AGC Planibel datasheet; Stylam HPL datasheet' } },
  { id: 'push-to-open', code: 'Blum TIP-ON, Hettich Push to open Silent, Hafele push-to-open', body: 'Maker', title: 'Push to open: what the units carry', status: 'adopted',
    scope: 'Doors, drawers and flaps opened by a push instead of a handle.',
    takes: ['A door up to 600 mm wide, 25 kg and 2700 mm high, one push unit a leaf where the handle would be, on unsprung hinges; the short stroke to about 1300 mm, the long stroke above (Blum TIP-ON 956.1004, 956A1004; Hafele 315.11.411).',
      'A drawer by its whole load, drawer and contents: Hettich Push to open Silent at 10, 20, 30 or 50 kg; a synchronisation bar from 600 mm carcass width.', 'A flap on its lift system\'s own push version: Blum AVENTOS HK top TIP-ON, cabinets 205 to 600 mm high and up to 1800 mm wide.'],
    source: { url: 'https://www.ldlonline.co.uk/media/wysiwyg/others/media/tip-on-for-doors.pdf', verified: true, note: 'Blum TIP-ON brochure and catalogue 2024-25; Hettich Push to open Silent (InnoTech Atira); Hafele UK 2023' } },
  { id: 'edge-glue', code: 'PUR edge banding in wet and hot zones (Henkel, Jowat, Egger, REHAU)', body: 'Maker', title: 'Edge-band adhesive', status: 'adopted',
    scope: 'The glue that holds edge band on boards near water, steam and heat.',
    takes: ['Every edge of a sink, dishwasher, hob or oven and microwave housing unit, carcass and fronts, is banded with PUR hot melt (Henkel Technomelt PUR: over 150 C, excellent water resistance) or an adhesive-free laser or hot-air edge; EVA (about 80 to 90 C) stays in dry zones. The PUR grade chosen holds at least 120 C (our floor, from the grades read).'],
    source: { url: 'https://conro.com/downloads/Manuals/TECHNOMELT-PUR-270_7_TDS.pdf', verified: true, note: 'Jowat EVA and PUR sheets; Egger worktop edges in PUR; REHAU laser edges for kitchens' } },
  { id: 'foil-heat', code: 'Thermofoil (membrane) fronts at heat (polytec; Hafele heat deflectors)', body: 'Maker', title: 'Membrane fronts and heat', status: 'adopted',
    scope: 'PVC membrane (thermofoil) fronts beside ovens, dishwashers, microwaves and hobs.',
    takes: ['No membrane front on a hob, oven, microwave or dishwasher unit; beside one, a metal heat-deflector strip or a laminate return panel; none directly over the kettle or toaster spot. About 70 C is a foil front\'s working limit.'],
    source: { url: 'https://www.polytec.com.au/brochures/polytec-thermolaminated-doors-and-panels.pdf', verified: true, note: 'Hafele heat deflectors 563.80.950 and 951 (catalogue 101-226)' } },
  { id: 'iso-9227', code: 'ISO 9227 neutral salt spray; EN 1670 grades', body: 'ISO', title: 'Corrosion of fittings', status: 'adopted',
    scope: 'How long hinges and runners resist corrosion, and what coastal cities need.',
    takes: ['Hinges and runners with a published neutral salt-spray result of 48 h at the least (Hettich Sensys, Blum BCOR).', 'In Mumbai, Chennai, Kochi, Goa, Vizag, Kolkata and Mangalore: stainless hinges of 96 h at the least (EN 1670 grade 3; Hettich Veosys 120 h) in sink, dishwasher and utility units; Blum only in BCOR; runners only with a maker\'s corrosion result, else stainless.'],
    source: { url: 'https://hettich.com/fileadmin/Presse/PR_Hettich_Veosys_Outdoorscharnier_P97_EN.pdf', verified: true, note: 'Hettich Sensys 8639i test report; Blum BCOR pages' } },
  { id: 'plinth-legs', code: 'Adjustable plinth legs (Hafele AXILO, Hettich Korrekt)', body: 'Maker', title: 'Legs under base and tall units', status: 'adopted',
    scope: 'The legs behind the plinth.',
    takes: ['Adjustable legs at least -10 and +20 mm round their nominal height, rated 125 kg a leg at the least (Hafele AXILO 90 to 120 mm at 100, 250 kg; Hettich Korrekt 89 to 125 mm, 450 kg), four to a carcass.'],
    source: { url: 'https://files.hafele.co.uk/CatalogFiles/www/23T11-45.pdf', verified: true, note: 'Hettich Korrekt order 618; EN 1116 plinth at least 80 mm' } },
  { id: 'drawer-box', code: 'Drawer boxes on metal systems (Blum TANDEMBOX, LEGRABOX; Hettich InnoTech Atira)', body: 'Maker', title: 'Drawer box construction', status: 'adopted',
    scope: 'The board parts of a drawer.',
    takes: ['A metal-sided drawer (InnoTech, TANDEMBOX, LEGRABOX) takes a 16 mm bottom and back, cut to the maker\'s formulas; its sides are the system\'s.', 'A wooden drawer box: 16 mm sides and back on runners made for 13 to 16 mm sides (Hettich Quadro IW21, Blum MOVENTO or TANDEM).'],
    source: { url: 'https://publications.blum.com/2024/catalogue/en/315/', verified: true, note: 'Hettich InnoTech Atira catalogue 2024' } },
  { id: 'en-15570', code: 'EN 15570 / EN 15338', body: 'CEN', title: 'Furniture hinges and drawer runners: strength and durability', status: 'adopted',
    scope: 'Durability levels for hinges (20,000, 40,000 or 80,000 cycles) and extension elements.',
    takes: ['HomeLane buys hinges and runners rated to the highest level (80,000 cycles), with the door mass and size the rating holds for.'],
    source: { url: 'https://catas.com/uploads/media/catas-hinges-for-furniture-eng.pdf', verified: true } },

  // ---- sizes and clearances
  { id: 'en-1116', code: 'EN 1116:2018', body: 'CEN', title: 'Kitchen furniture: coordinating sizes', status: 'adopted',
    scope: 'Worktop heights and depths, wall-unit depth, the gap under wall units, plinths.',
    takes: ['Worktop 850, 900 or 950 mm high (0 to +50 mm); at least 600 mm deep.', 'Wall units 310 to 400 mm deep, at least 450 mm above the worktop.', 'Plinth at least 80 mm (100 for bases that move up and down).'],
    source: { url: 'https://catas.com/uploads/media/unien1116-eng.pdf', verified: true } },
  { id: 'hl-kitchen', code: 'HomeLane standard kitchen size', body: 'HomeLane', title: "HomeLane's own published kitchen sizes", status: 'adopted',
    scope: 'What HomeLane tells customers on homelane.com.',
    takes: ['Counter about 34 in (864 mm), 32 to 35 in (813 to 889 mm), as homelane.com tells customers; the catalogue builds to EN 1116\'s 850 mm since 28 Oct 2026 (PD).', 'Base units 24 in deep, wall units 12 in deep, aisles 36 to 48 in.'],
    source: { url: 'https://www.homelane.com/design-ideas/modular-kitchen-design/standard-kitchen-size/', verified: true } },
  { id: 'nkba', code: 'NKBA Kitchen Planning Guidelines', body: 'NKBA', title: 'Kitchen planning clearances', status: 'reference',
    scope: 'Clearances for the design canvas.',
    takes: ['Work aisle 42 in (1067 mm) for one cook, 48 in (1219 mm) for more.', 'Dishwasher within 36 in of the clean-up sink; 24 in from the hob to a protected surface above.'],
    source: { url: 'https://kb.nkba.org/uploads/2022/05/Kitchen-Planning-Guidelines.pdf', verified: true } },
];

// ------------------------------------------------------------------ the HomeLane specification they set

export interface BoardSpec { name: string; standard: string; grade: string; emission: 'E1'; wet: boolean; /** bending stiffness for the shelf check, MPa (typical, assumed) */ e_mpa: number }

export const HL_SPEC = {
  /** PD on the numbers set here (19 Oct 2026): "the specification numbers you set look right to me". The shelf limit
   *  and loads, the board options and the plywood stiffness came after and are the standards' own. */
  confirmed: { by: 'PD', at: '2026-10-19' },
  boards: {
    // e_mpa: bending stiffness for the shelf check. Plywood 5,000: IS 303:2024 Amendment 1's top bending class (50); a
    // maker's IS 303 sheet states 4,000 along the face grain, so the class HomeLane buys is to confirm. MDF and HDHMR the
    // IS 14587:2025 minimum for MR and HMR grades (2,400); particle board CATAS's 3,000
    'bwr-plywood': { name: 'BWR plywood', standard: 'IS 303:2024', grade: 'BWR', emission: 'E1', wet: false, e_mpa: 5000 },
    'bwp-plywood': { name: 'BWP plywood', standard: 'IS 303:2024 BWP or IS 710:2024', grade: 'BWP', emission: 'E1', wet: true, e_mpa: 5000 },
    'particle-board': { name: 'Prelaminated particle board', standard: 'IS 12823:2025', grade: 'MR', emission: 'E1', wet: false, e_mpa: 3000 },
    mdf: { name: 'MDF', standard: 'IS 14587:2025 on IS 12406', grade: 'MR', emission: 'E1', wet: false, e_mpa: 2400 },
    hdhmr: { name: 'HDHMR', standard: 'IS 14587:2025 on IS 12406 (high-density, moisture resistant)', grade: 'HMR', emission: 'E1', wet: true, e_mpa: 2400 },
    hdf: { name: 'HDF', standard: 'IS 12406', grade: 'HDF', emission: 'E1', wet: false, e_mpa: 3000 },
  } as Record<string, BoardSpec>,
  glass: { kind: 'Toughened safety glass', standard: 'IS 2553 (Part 1):2018, ISI marked; EN 12150-1', min_mm: 5, toughened: true },
  mirror: { kind: 'Mirror with a safety backing film', standard: 'EN 14072 (glass in furniture)' },
  sheet: { length: 2440, width: 1220, label: '2440 x 1220 mm (8 x 4 ft)' },
  system32: { pitch: 32, setback: 37, hole_mm: 5, cup_mm: 35 },
  /** hinges a door needs, by height (mm); one more over 600 mm wide */
  hinges: [[900, 2], [1600, 3], [2000, 4], [2400, 5]] as [number, number][],
  hingeWide: 600,
  /** a shelf sags no more than L/200 at the load for its use (EN 16121, UNI 11663, ISO 7170 loads); creep can add half again */
  shelf: { limit: 1 / 200, load_kg_dm2: { kitchen: 1.5, wardrobe: 1.0, heavy: 2.0 }, creep: 1.5 },
  fittings: { hinge_cycles: 80000, runner_cycles: 80000, standard: 'EN 15570 / EN 15338, highest level' },
  // EN 1116: 850 mm (PD, 28 Oct 2026: "Let's do 850"), on a 20 mm counter, to 950
  worktop: { min: 850, max: 950, counter_mm: 20 },
  wallDepth: { min: 300, max: 400 },
  plinthMin: 80,
  tallFrom: 1500,
} as const;

/** Hinges a door of this height and width needs (Hettich by height; Blum one more past 600 mm wide). */
export function hingesNeeded(h: number, w: number): number {
  const row = HL_SPEC.hinges.find(([upTo]) => h <= upTo + 0.5);
  const n = row ? row[1] : HL_SPEC.hinges[HL_SPEC.hinges.length - 1][1] + Math.ceil((h - 2400) / 400);
  return n + (w > HL_SPEC.hingeWide + 0.5 ? 1 : 0);
}

export type ShelfUse = 'kitchen' | 'wardrobe' | 'heavy';
/** What a unit's shelves carry, from its class: kitchen, bathroom and TV units 1.5 kg/dm2; storage partitions, crockery
 *  and study units (books, dishes) 2.0; wardrobes, lofts and the rest 1.0. */
export function shelfUse(moduleClass: string, name = ''): ShelfUse {
  const t = `${moduleClass} ${name}`.toLowerCase();
  if (/partition|crockery|book|study|library|pantry/.test(t)) return 'heavy';
  if (/kitchen|vanity|bath|entertainment|tv|salvis|fusion/.test(t)) return 'kitchen';
  return 'wardrobe';
}
const PA_PER_KG_DM2 = 980.665;   // 1 kg/dm2 = 100 kg/m2, times g

/** How far a shelf supported at its ends sags under the load for its use (mm), what the limit allows (L/200), and the
 *  sag with creep (half again). Simply supported, uniform load: sag = 5 q L^4 / (32 E t^3), the depth cancels. */
export function shelfSag(spanMm: number, thicknessMm: number, eMpa: number, use: ShelfUse = 'wardrobe'): { sag: number; allowed: number; creep: number } {
  const L = spanMm / 1000, t = thicknessMm / 1000, E = eMpa * 1e6, q = HL_SPEC.shelf.load_kg_dm2[use] * PA_PER_KG_DM2;
  const sag = ((5 * q * L ** 4) / (32 * E * t ** 3)) * 1000;
  const r = (x: number) => Math.round(x * 10) / 10;
  return { sag: r(sag), allowed: r(spanMm * HL_SPEC.shelf.limit), creep: r(sag * HL_SPEC.shelf.creep) };
}

/** The longest shelf a board can span at the limit for its use (mm): L^3 = 32 E t^3 limit / (5 q). */
export function maxShelfSpan(thicknessMm: number, eMpa: number, use: ShelfUse = 'wardrobe', creep = false): number {
  const t = thicknessMm / 1000, E = eMpa * 1e6, q = HL_SPEC.shelf.load_kg_dm2[use] * PA_PER_KG_DM2 * (creep ? HL_SPEC.shelf.creep : 1);
  return Math.floor(Math.cbrt((32 * E * t ** 3 * HL_SPEC.shelf.limit) / (5 * q)) * 1000);
}
