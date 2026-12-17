// Base Unit Lab: the rulebook. Every number the standard kitchen base unit is built and drilled with, and where it comes
// from (PD, 4 Dec 2026: "build a standalone 3D view application for just one module: the kitchen base unit ... I need to
// evaluate if just having that one single base unit structure, with a set of rules, allows us to have the complete
// configuration that we need for our business"). Change a number here, never in unit.mjs or analysis.mjs: the 3D, the
// drill sheets and the analysis all follow it. Pure data, served to the page as it is.
//
// Sources, on every number:
//   sold     the size the box is sold at, from last year's R2P quotes (.data/catalogue.json says each height's share)
//   pd       PD's call (4 Dec 2026: 16 mm sides, a 6 mm back) and Atom's 1 Dec board review (16 mm primary, 6 mm secondary)
//   nucleus  as Nucleus builds today's units (Module Analytics' construction: front heights, reveals, the Gola channel)
//   v2       SKU Creator V2's drilling rules (packages/geometry drilling.ts, standards.ts): typical System 32 and
//            cam-and-dowel conventions, not a CID or a hardware maker's template
//   assumed  a typical figure for the hardware named, until the factory and the hardware maker give theirs
export const SOURCES = {
  sold: 'the size the business sells: the pieces on last year\'s R2P quotes (most of the standard box at 700 mm high and 560 deep)',
  pd: 'PD, 4 Dec 2026, and Atom\'s 1 Dec 2026 board review',
  nucleus: 'as Nucleus builds today\'s units (Module Analytics\' construction)',
  v2: 'SKU Creator V2\'s drilling rules: typical System 32 positions, not a CID',
  assumed: 'assumed: a typical figure until the factory and the hardware maker give theirs',
};

export const RULES = {
  // the box: the standard kitchen base unit (Atom's carcass type C1: two sides, two flat top rails, a bottom, a back)
  // the box at the size it is sold at: 700 mm high and 560 deep (Module Analytics draws a base unit at 720; nobody buys it)
  box: { H: 700, D: 560, W: 600, widthMin: 300, widthMax: 1200, widthStep: 50, legs: 100, legInset: 50, src: 'sold' },
  board: { carcass: 16, back: 6, front: 18, src: 'pd' },
  // the board's make-up as drawn: a decor skin on each face of a core, the box's front edges banded
  finish: { skin: 0.3, edgeBand: 0.8, frontEdgeBand: 2, src: 'assumed' },
  // the back slides into a groove in both sides and the bottom, and is screwed to the rear rail
  back: { groove: { width: 6.5, depth: 8, fromRear: 10 }, play: 0.5, src: 'assumed' },
  rails: { depth: 100, src: 'nucleus' },
  // cam-and-bolt (Minifix type) with a dowel beside each, where a horizontal panel meets a side
  joint: { fromEnd: 37, dowelStep: 32, extraOver: 600, cam: { dia: 15, depth: 13, fromEdge: 34 }, bolt: { dia: 5, depth: 11 }, boltEdge: { dia: 8, depth: 34 }, dowelFace: { dia: 8, depth: 12 }, dowelEdge: { dia: 8, depth: 22 }, src: 'v2' },
  // System 32: 5 mm holes on a 32 mm pitch, the first row 37 mm in from the front edge
  // line boring starts and stops 4 mm beyond the box's joints, so a 5 mm hole's edge stays 3 mm or more clear of a dowel's
  system32: { pitch: 32, rows: [37, 261, 485], rearRow: 37, dia: 5, depth: 12, clear: 4, src: 'v2' },
  hinge: { cupDia: 35, cupDepth: 13, cupFromEdge: 22.5, fromEnds: 100, minFromEnd: 50, plate: { holes: 2, spacing: 32, fromFront: 37, dia: 5, depth: 12 }, count: [[900, 2], [1600, 3], [2000, 4]], wideOver: 600, src: 'v2' },
  // fronts: a 1 mm reveal at the top and bottom and at each side, 2 mm between fronts
  fronts: { reveal: 1, gap: 2, src: 'nucleus' },
  // drawer runners: the cabinet member's screw holes at 37, 261 and 485 mm from the front (a 500 mm runner); the row's
  // height depends on the drawer system
  runner: {
    holes: [37, 261, 485], length: 500, dia: 5, depth: 12,
    systems: {
      doublewall: { label: 'Double-wall metal sides (as InnoTech)', short: 'Double-wall', row: 'front', above: 50, member: 35, src: 'v2' },
      undermount: { label: 'Undermount, concealed under a wooden box', short: 'Undermount', row: 'front', above: 22, member: 20, src: 'assumed' },
      telescopic: { label: 'Telescopic, side mounted, ball bearing', short: 'Telescopic', row: 'box', above: 0, member: 45, src: 'assumed' },
    },
    src: 'v2',
  },
  // a drawer box: its bottom 15 mm above its front's bottom edge, its side as tall as the front allows, in the system's steps
  drawerBox: { above: 15, sides: [70, 86, 118, 150, 182, 214], topClear: 25, src: 'assumed' },
  // Gola: an L channel at the top and a C channel in each wide gap between fronts, fixed to the box; Nucleus draws the
  // channel the full width of the unit, across the sides' front edges, so the sides are notched where it passes
  gola: { top: { h: 35, depth: 36 }, mid: { minGap: 20, depth: 36 }, notch: true, src: 'nucleus' },
  // a G-profile is an aluminium grip on the top edge of each front: it moves with the front and never touches the box
  gprofile: { h: 36, src: 'nucleus' },
  handle: { centres: 160, fromTop: 40, fromEdge: 40, dia: 5, src: 'assumed' },
  // inside a shutter unit: nothing (as Nucleus's B1S), one fixed shelf halfway up, or rows of shelf-pin holes
  shelf: { fixedAt: 0.5, pinsFrom: 100, pinsTo: 100, pinRows: [37, 37], src: 'assumed' },
};

/** how many hinges a door of this height and width takes */
export function hingesFor(h, w, rules = RULES) {
  const row = rules.hinge.count.find(([upTo]) => h <= upTo + 0.5);
  return (row ? row[1] : rules.hinge.count.at(-1)[1] + Math.ceil((h - rules.hinge.count.at(-1)[0]) / 400)) + (w > rules.hinge.wideOver + 0.5 ? 1 : 0);
}

/** each number's source, for the page's assumption list: [path, value, source] */
export function sourced(rules = RULES) {
  const out = [];
  const walk = (o, p, src) => { const s = o.src ?? src; for (const [k, v] of Object.entries(o)) { if (k === 'src' || k === 'label' || k === 'short') continue; if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, `${p}${p ? '.' : ''}${k}`, s); else out.push([`${p}${p ? '.' : ''}${k}`, v, s]); } };
  walk(rules, '', 'assumed');
  return out;
}
