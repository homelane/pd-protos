// SKU Creator V3, loop K13: the rulebook for a kitchen run's own parts, the ones cut to the site: fillers, end panels,
// skirting and the counter top (Atom's parts: KBF and KWF fillers, BEP, WEP and TU-EP end panels, Skirting-inline, CT).
// The run solver (src/run.mjs) places them. Each number with its source.
export const K13_RULES_VERSION = 'K13.2026-12-11.1'; // the run's parts (PD, 10 Dec 2026: "... till all the loops are completed")

export const RUN = {
  // PD (6 Dec 2026): a filler is at most 50 mm (homes bought 100 mm base and wall fillers; V3 takes the rest into the
  // shutter units, which take any width in 1 mm steps); a filler at a wall at least 20 mm, so a door clears the wall and
  // the filler can be scribed to it (assumed)
  filler: { max: 50, maxSrc: 'pd', minAtWall: 20, minSrc: 'assumed' },
  // an end panel at each open end: 18 mm, the box's depth and 20 more to cover the fronts (Nucleus BEP 580 for a 560 box,
  // WEP 350 for a 330 wall box, TU-EP 580), the box's height
  endPanel: { t: 18, over: 20, src: 'nucleus' },
  // metal-side drawer units at standard widths, shutter units taking the odd widths (PD, 9 Dec 2026)
  drawerWidths: [450, 500, 600, 700, 800, 900], drawerSrc: 'pd',
  // the skirting along every unit on legs, a return along each open end; PVC lengths of 2,400 (assumed)
  skirting: { h: 100, piece: 2400, src: 'assumed' },
  // the counter top over the base units (a tall unit breaks it): 600 deep (the 560 box, an 18 mm front and 22 over), in
  // pieces at most 3,000 long (a slab, assumed), each joint at least 100 mm clear of a cut-out; a sink's cut-out 50 mm in from
  // its unit's sides, a hob's 560 by 490 (a typical 600 mm hob's, assumed) centred on its unit
  counter: { depth: 600, piece: 3000, minPiece: 300, jointClear: 100, sinkIn: 50, hob: { w: 560, d: 490 }, src: 'assumed' },
};
export const K13_ASSUMED = [
  'a filler at a wall at least 20 mm', 'skirting in 2,400 mm lengths', 'a counter slab at most 3,000 mm long, 600 deep, no piece under 300',
  "a joint at least 100 mm clear of a cut-out; a sink's cut-out 50 mm in from its unit's sides; a hob's 560 by 490",
];
