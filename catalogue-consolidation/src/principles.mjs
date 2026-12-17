// Catalogue Consolidation: construction principles for kitchen units (PD, 28 Nov 2026: "as we do every set of modules,
// we should also start putting together construction principles for the tool that we'll build as configuration").
// A register the configuration tool will follow: each principle a plain rule, its evidence and its exceptions, a draft
// until PD confirms it. Three sources:
//   - Module Analytics' reading of every Nucleus module (.data/principles.json there): the board, sides, bottom, top,
//     back and its fit, plinth, inside, overlay, edge, gaps and opening of every module of a kind, each value with the
//     modules and the homes quoted (its own window; borrowed, not recomputed)
//   - this loop's modules (src/modules.mjs): boxes, inner sets, fronts, drawers, widths and the sizes homes chose
//   - PD's decisions on unbundling (28 Nov 2026): carcass apart from fronts, one module per box, one inner set per
//     configuration but replaceable, the drawer box a module of its own with its facia, sizes outside the rules refused
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : 'n/a');
const fmt = (n) => Math.round(n).toLocaleString('en-IN');

/** the values of one measured topic for a kind, most homes first: [value, homes, modules, examples] */
function topic(T, t, kind) {
  const v = T?.[t]?.[kind]; if (!v) return [];
  return Object.entries(v).map(([val, x]) => [val, (x.hHomeLane ?? 0) + (x.hDesignCafe ?? 0), (x.HomeLane ?? 0) + (x.DesignCafe ?? 0), [...(x.eg?.HomeLane ?? []), ...(x.eg?.DesignCafe ?? [])].slice(0, 4)]).sort((a, b) => b[1] - a[1]);
}
/** "18 mm in N% of homes (N modules); else 25 mm (N modules: <codes> ...)" */
function says(T, t, kind, n = 3) {
  const v = topic(T, t, kind); if (!v.length) return 'not measured';
  const tot = v.reduce((a, x) => a + x[1], 0);
  return v.slice(0, n).map(([val, h, m, eg], i) => `${i ? '' : `${kind}: `}${val}, ${pct(h, tot)} of homes (${fmt(m)} modules${i && eg.length ? `: ${eg.join(', ')}` : ''})`).join('; ');
}

export function kitchenPrinciples(T, modules) {
  const live = modules.filter((m) => m.live), car = live.filter((m) => m.carcass);
  const boxes = new Map(); for (const m of car) boxes.set(m.box, [...(boxes.get(m.box) ?? []), m]);
  const mates = (code) => { const m = car.find((x) => x.code === code); return m ? boxes.get(m.box).map((x) => x.code) : []; };
  const sameBox = (a, b) => { const x = car.find((m) => m.code === a), y = car.find((m) => m.code === b); return !!x && !!y && x.box === y.box; };
  const homesOf = (f) => live.filter(f).reduce((a, m) => a + (m.use?.pieces ?? 0), 0);
  const allPieces = homesOf(() => true);
  const descShare = (re) => pct(homesOf((m) => m.carcass && m.kind === 'Base' && re.test(m.boxDesc)), homesOf((m) => m.carcass && m.kind === 'Base'));
  const sizes = {}; for (const m of live) for (const [s, n] of m.use?.sizes ?? []) { const [, d, h] = s.split(/x/i); if (Number(d) < 100) continue; const k = `${m.kind === 'Suspended' ? 'Wall' : m.kind}`; (sizes[k] ??= {}); sizes[k][`${d} deep, ${h} high`] = (sizes[k][`${d} deep, ${h} high`] ?? 0) + n; }
  const topSize = (k) => Object.entries(sizes[k] ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([s, n]) => `${s} (${fmt(n)} pieces)`).join(', then ');
  const oneShutter = car.filter((m) => m.kind === 'Base' && !m.drawers && m.frontSet.length === 1 && /^(PS|GPRPS|GPS|POPS)$/.test(m.frontSet[0]));
  const special = (m) => /blind corner|sink/i.test(m.name);
  const plainOne = oneShutter.filter((m) => !special(m)), upTo600 = plainOne.filter((m) => m.size.w[1] <= 600).length;
  const wide = plainOne.filter((m) => m.size.w[1] > 600).map((m) => m.code);
  const hl = live.filter((m) => m.brand === 'HL'), dc = live.filter((m) => m.brand !== 'HL');
  const drawerHL = homesOf((m) => m.brand === 'HL' && m.drawers > 0), drawerDC = homesOf((m) => m.brand !== 'HL' && m.drawers > 0);
  const P = [];
  const add = (area, id, title, rule, evidence, exceptions = '', source = 'Module Analytics, every module of the kind') => P.push({ id, area, title, rule, evidence, exceptions, source, status: 'draft' });

  // ---- the box
  add('Box', 'K1', 'The carcass board', 'Every carcass panel is 18 mm board, in the carcass shade (Frosty White by default).', `${says(T, 'board', 'Base', 2)}. ${says(T, 'board', 'Wall', 1)}. ${says(T, 'board', 'Tall', 1)}.`, 'A few special units use 25 mm or thicker panels (suspended drawers, bar units); they are listed apart.');
  add('Box', 'K2', 'Sides and bottom', 'The two sides run the full height of the unit from its base; the bottom sits between the sides.', `${says(T, 'sides', 'Base', 2)}. ${says(T, 'bottom', 'Base', 2)}.`, 'Semi-modular units built on site have no bottom ("No Bottom No Back"); sinks keep a bottom.');
  add('Box', 'K3', 'The top of a base unit', 'A base unit that carries a counter top has two 100 mm rails at its top, not a full top. A unit that carries load at its top or turns a corner (bottle pull-out, L corner) has a full top.', `${says(T, 'top', 'Base', 3)}. On kitchen quotes: flat rails ${descShare(/flat top rails/)}, full top ${descShare(/full top/)}, upright rails ${descShare(/upright top rails/)} of base pieces.`, 'Upright rails are used on sink units and blind corners.', 'Module Analytics and this loop\'s quotes');
  add('Box', 'K4', 'The top of wall and tall units', 'Wall and tall units have a full top between the sides.', `${says(T, 'top', 'Wall', 1)}. ${says(T, 'top', 'Tall', 1)}.`, 'Aqua (drainer) wall units are open at the top and back.');
  add('Box', 'K5', 'The back', 'The back is 9 mm, grooved into the sides 10 mm in from the rear.', `${says(T, 'back', 'Base', 3)}. ${says(T, 'backFit', 'Base', 1)}. ${says(T, 'backSet', 'Base', 1)}. ${says(T, 'back', 'Wall', 2)}.`, 'No back on sink units (plumbing) and semi-modular units; some wall units use an 18 mm back between the sides.');
  add('Box', 'K6', 'What a unit stands on', 'Base and tall units stand on 100 mm legs (4 to a unit) with a skirting clipped on, or on a 100 mm skirting; wall units hang.', `${says(T, 'plinth', 'Base', 3)}. ${says(T, 'plinth', 'Tall', 2)}.`);
  add('Box', 'K7', 'One module per box', 'Modules with the same box (sides, bottom, back, top or rails, at the same size) are one module; their inner set, drawers and fronts are its configurations, today\'s most chosen codes the ones kept.', `${fmt(car.length)} live kitchen cabinets sit on ${fmt(boxes.size)} boxes; the most used base box carries ${mates('B1S').length} modules (B1S, GP-B1S, B2S, B2DR, B3DR ...).`, 'A box differs when its pieces differ: a sink box (no back, upright rails), a Gola box (its channel), a corner box, a semi-modular box.', 'This loop; PD, 28 Nov 2026');

  // ---- the fronts
  add('Front', 'K8', 'Overlay and gaps', 'Fronts are full overlay (they cover the sides), set 1 mm in from each edge and 1 mm below the top, with 2 mm between fronts.', `${says(T, 'overlay', 'Base', 2)}. ${says(T, 'edge', 'Base', 1)}. ${says(T, 'topGap', 'Wall', 1)}. ${says(T, 'gap', 'Base', 1)}.`, 'Base units with a G-profile or Gola leave a 37 mm or 24 mm gap at the top for the grip.');
  add('Front', 'K9', 'The front is a choice on the box', 'The front\'s material (laminate, glass, aluminium frame, acrylic, membrane, PU) and its handle (a handle or a G-profile) do not change the box, so they are choices on one module, never modules of their own. A Gola front changes the box (its channel) and stays a box of its own.', `Same box: W1S, W1GS (glass) and W1AGS (aluminium glass) ${sameBox('W1S', 'W1AGS') ? 'share one box' : 'do not share a box'}; B1S and GP-B1S ${sameBox('B1S', 'GP-B1S') ? 'share one box' : 'do not share a box'}. Gola-W1S ${sameBox('W1S', 'Gola-W1S') ? 'shares W1S\'s box' : 'has its own box'}.`, '', 'This loop; PD, 28 Nov 2026');
  add('Front', 'K10', 'Hinges and handles', 'A hinged front takes hinges by its height (2 up to about 900 mm, more above), 5 screws a hinge; every front takes one handle with 2 screws, unless it opens by a G-profile, Gola or push.', `${says(T, 'opening', 'Base', 3)}. Nucleus's bill for B1S: 2 soft-close hinges, 10 screws, 1 handle, 2 screws.`, 'Nucleus\'s own hinge rule is lost from its documents; the count is SKU Creator V2\'s.', 'Module Analytics; Nucleus\'s bill through SKU Creator V2');

  // ---- the inner set
  add('Inner set', 'K11', 'One inner set per configuration, replaceable', 'Each configuration has one inner set (its shelves, partitions and blind-corner panels), priced with it; the set can be swapped and the price follows.', `${says(T, 'inside', 'Base', 3)}. ${says(T, 'inside', 'Tall', 2)}. On quotes homes add to it: B1S carries no shelf in Nucleus, yet its quotes average ${(() => { const m = live.find((x) => x.code === 'B1S'); return m?.use?.layers?.inner ? `₹${fmt(m.use.layers.inner.sp / m.use.pieces)}` : 'n/a'; })()} a piece in inner panels.`, '', 'Module Analytics and this loop\'s quotes; PD, 28 Nov 2026');

  // ---- the drawer box
  add('Drawer', 'K12', 'The drawer box is a module of its own', 'A drawer is one module: its box (sides, back, bottom, or a bought drawer system) and its facia, with a set of finishes for the facia. Its sizes follow the box it sits in: its width the box\'s inside width (the unit\'s width less two 18 mm sides), its depth the box\'s depth, its height the facia\'s.', `Drawer units on kitchen quotes: ${fmt(drawerHL)} HomeLane and ${fmt(drawerDC)} DesignCafe pieces. HomeLane mostly buys drawer systems (Tyrox, Innotech, Slimbox, Hepo); DesignCafe builds most drawer boxes from board (drawer sides, back and bottom as panels).`, 'The two brands\' drawers are not like for like: compare them as cost and quality before one is chosen.', 'This loop; PD, 28 Nov 2026');

  // ---- sizes and steps
  add('Sizes', 'K13', 'Standard sizes', 'Base units are 560 mm deep and 700 mm high; wall units 330 mm deep and 600 mm high; tall units 560 mm deep; widths in steps inside each module\'s range.', `Most chosen on kitchen quotes: base ${topSize('Base')}; wall ${topSize('Wall')}; tall ${topSize('Tall')}.`, 'Other heights (650, 800 for base; 300, 720 for wall) are in use and stay allowed inside the ranges.', 'This loop\'s quotes');
  add('Sizes', 'K14', 'Shutters follow width', 'A base unit has one shutter up to 600 mm wide and two from 600 mm.', `${upTo600} of the ${plainOne.length} one-shutter base cabinets (blind corners and sinks apart) go no wider than 600 mm; two-shutter base cabinets start at 600 mm.${wide.length ? ` Wider: ${wide.slice(0, 6).join(', ')}.` : ''}`, `Blind corners carry one shutter on a 950 to 1,250 mm box; ${oneShutter.length - plainOne.length} one-shutter blind-corner and sink units in all.`, 'This loop');

  // ---- dependencies the tool checks
  add('Dependencies', 'K15', 'Fronts and inner set agree', 'Drawer facias and drawer boxes come in the same number and heights; a shutter over a drawer needs the drawer behind its own facia; a pull-out needs its opening width.', 'From each module\'s front set and inner set in this loop (drawers counted from their facias).', '', 'PD, 28 Nov 2026');
  add('Dependencies', 'K16', 'Appliances fix the box', 'A sink unit has no back and upright rails; a hob unit takes drawers; a tall appliance unit has fixed openings for its oven and microwave.', `${says(T, 'back', 'Base', 2)}. Sink units on one box: ${mates('SB2S-v1').slice(0, 5).join(', ')}.`);
  add('Dependencies', 'K17', 'Sizes and steps outside the rules are refused', 'A width, height, depth or step outside what a module allows is flagged and refused before it can be priced or sent to the factory.', `Each module keeps its ranges and steps (B1S: width 300 to 600 mm in 25 mm steps).`, 'The tool comes later; until then the rule is recorded.', 'PD, 28 Nov 2026');
  return { made: new Date().toISOString(), scope: 'kitchen units', principles: P, totals: { modules: live.length, cabinets: car.length, boxes: boxes.size, pieces: allPieces, hl: hl.length, dc: dc.length } };
}

/** wardrobes, lofts and storage (loop 2.2): the evidence is this loop's own modules, weighted by the pieces homes chose
 *  (Module Analytics measures by kind, and a wardrobe and a kitchen base unit are both "Base" there) */
export function wardrobePrinciples(T, modules, materials = []) {
  const live = modules.filter((m) => m.live), P = (m) => m.use?.pieces ?? 0;
  const of = (g) => live.filter((m) => m.group === g), car = (g) => of(g).filter((m) => m.carcass);
  const sum = (ms) => ms.reduce((a, m) => a + P(m), 0);
  /** a value's share of pieces: "18 mm in 100% of pieces" */
  const dist = (ms, f) => { const d = {}; for (const m of ms) { const k = f(m); if (k == null) continue; d[k] = (d[k] ?? 0) + P(m); } const t = Object.values(d).reduce((a, x) => a + x, 0); return Object.entries(d).sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, n, pct(n, t)]); };
  const show = (d, n = 3) => d.slice(0, n).map(([k, , s]) => `${k} (${s} of pieces)`).join(', ');
  const boxesOf = (ms) => { const b = new Map(); for (const m of ms) if (m.box) b.set(m.box, [...(b.get(m.box) ?? []), m]); return b; };
  const code = (c) => live.find((m) => m.code === c);
  const mates = (c) => { const m = code(c); return m?.box ? live.filter((x) => x.box === m.box) : []; };
  const perPiece = (c, layer) => { const m = code(c); const l = m?.use?.layers?.[layer]; return l && m.use.pieces ? Math.round(l.sp / m.use.pieces) : 0; };
  const widths = (f) => { const d = {}; for (const m of live.filter(f)) for (const [s, n] of m.use?.sizes ?? []) { const w = Number(s.split(/x/i)[0]); d[w] = (d[w] ?? 0) + n; } const t = Object.values(d).reduce((a, x) => a + x, 0); const e = Object.entries(d).map(([w, n]) => [Number(w), n]).sort((a, b) => b[1] - a[1]); return { top: e.slice(0, 4).map(([w, n]) => `${w} (${pct(n, t)})`).join(', '), max: Math.max(...e.filter(([, n]) => n >= t * 0.01).map(([w]) => w)), min: Math.min(...e.filter(([, n]) => n >= t * 0.01).map(([w]) => w)) }; };
  const hingesOf = (c) => { const m = code(c); if (!m) return null; const f = m.bill.lines.filter((l) => l.layer === 'front' && /^hw\./.test(l.key) && l.qty <= 6 && l.rate > 100); return f.length ? `${f[0].qty} hinges on its ${m.bill.size.H} mm shutter` : null; };
  const W = car('Wardrobes'), L = car('Lofts'), S = car('Storage');
  const wb = boxesOf(W), lb = boxesOf(L), sb = boxesOf(S);
  const kitchenBox = live.filter((m) => m.alsoBox?.some((a) => a.set === 'kitchen'));
  const twinCodes = [...new Set(kitchenBox.map((m) => m.code).filter((c) => kitchenBox.find((m) => m.code === c)?.alsoBox?.[0]?.codes?.includes(c)))];
  const sides = (g) => show(dist(car(g), (m) => { const x = m.pieces.find((p) => p.layer === 'box' && /side/i.test(p.name)); return x?.t ? `${x.t} mm` : null; }), 2);
  const backs = (g) => show(dist(car(g), (m) => { const b = m.pieces.find((p) => p.layer === 'box' && /^back/i.test(p.name)); return b ? `${b.t} mm back` : 'no back'; }), 3);
  const descs = (g, n = 3) => show(dist(car(g), (m) => m.boxDesc), n);
  const own = (re, g) => live.filter((m) => m.group === g && !m.carcass && re.test(m.code)).sort((a, b) => P(b) - P(a));
  const lock = materials.filter((x) => x.type === 'Hardware' && /\block\b/i.test(x.name));
  const lockHomes = Math.max(0, ...lock.filter((x) => x.br === 'HL').map((x) => x.homes));
  const sliding = W.filter((m) => /sliding/i.test(`${m.type} ${m.construction}`)), slideBoxes = boxesOf(sliding);
  const singles = [...sb.values()].filter((b) => b.length === 1);
  const pr = [];
  const add = (area, id, title, rule, evidence, exceptions = '', source = 'This loop\'s modules and quotes') => pr.push({ id, area, title, rule, evidence, exceptions, source, status: 'draft' });

  // ---- wardrobes
  add('Wardrobe', 'W1', 'The wardrobe box', 'A wardrobe box is 18 mm board: two full-height sides, a full top and a full bottom between them, and a 9 mm back. It stands on the floor with no legs or plinth of its own.', `Sides: ${sides('Wardrobes')}. ${backs('Wardrobes')}. Boxes: ${descs('Wardrobes')}.`, 'Frame-and-shutter wardrobes (HWF&S) have no back: they close a recess against the wall. Side-shutter units (HWSS) carry an 18 mm back.');
  add('Wardrobe', 'W2', 'Standard sizes', 'A wardrobe is 2100 mm high and 560 mm deep; widths in steps inside each module\'s range.', `Sizes homes chose: ${show(dist(W.filter((m) => m.use), (m) => m.use.sizes[0]?.[0]), 5)}.`, '580 and 600 mm deep and 1800 or 2400 mm high are in use and stay allowed inside the ranges.');
  add('Wardrobe', 'W3', 'One module per box', 'Wardrobes with the same box are one module; shutters, drawers, shelves and rails are its configurations, today\'s most chosen codes the ones kept.', `${W.length} live wardrobe cabinets sit on ${wb.size} boxes. The hinged wardrobe box carries ${mates('HW-2S-S').length} modules (${mates('HW-2S-S').sort((a, b) => P(b) - P(a)).slice(0, 5).map((m) => m.code).join(', ')} ...), one shutter or two.`, 'Sliding wardrobes differ in the box (the track and its fixing), so they stay boxes of their own.', 'This loop; PD, 28 Nov 2026');
  { const one = widths((m) => m.group === 'Wardrobes' && m.carcass && m.frontSet.join('+') === 'HWPS'), two = widths((m) => m.group === 'Wardrobes' && m.carcass && m.frontSet.join('+') === '2 x HWPS');
    add('Wardrobe', 'W4', 'Shutters follow width', `A hinged wardrobe has one shutter up to about ${one.max} mm and two from about ${two.min} mm; past the widest two-shutter size it is two modules side by side.`, `One-shutter wardrobes as homes chose them: ${one.top} mm wide. Two-shutter: ${two.top} mm.`, 'The steps between one and two shutters overlap today; the tool should keep one rule.'); }
  add('Wardrobe', 'W5', 'Hinges and handles on a tall shutter', 'A full-height hinged shutter takes 4 soft-close hinges (5 screws each) and one handle; a loft shutter (650 to 900 mm high) takes 2.', `Nucleus's bill: HW-2S-S has ${hingesOf('HW-2S-S') ?? 'n/a'}; LF&S-2S has ${hingesOf('LF&S-2S') ?? 'n/a'}.`, 'Locks are not in Nucleus\'s module bill; homes add them on quotes.' + (lockHomes ? ` The most used lock is on ${fmt(lockHomes)} HomeLane homes' quotes.` : ''), 'Nucleus\'s bill through SKU Creator V2');
  add('Inner set', 'W6', 'The inner set is chosen on top of the box', 'A wardrobe module is its box and fronts; its shelves, hanging rails and partitions are the inner set, one per configuration and replaceable, priced with it.', `Nucleus's HW-2S-S carries no shelf. On quotes homes add ₹${fmt(perPiece('HW-2S-S', 'inner'))} a piece in shelves and rails, ₹${fmt(perPiece('HW-2S-S', 'drawer') + perPiece('HW-2S-S', 'drawer front'))} in drawers and ₹${fmt(perPiece('HW-2S-S', 'accessory'))} in accessories, against ₹${fmt(perPiece('HW-2S-S', 'box'))} for the box and ₹${fmt(perPiece('HW-2S-S', 'front'))} for the fronts.`, '', 'This loop\'s quotes; PD, 28 Nov 2026');
  add('Drawer', 'W7', 'Internal drawers are drawer modules', 'A wardrobe\'s internal drawer is the drawer module (K12): its box and facia, sized by the wardrobe\'s inside width and depth.', `Wardrobe pieces with drawers on Nucleus's module: ${show(dist(W, (m) => (m.drawers ? `${m.drawers} drawer${m.drawers > 1 ? 's' : ''}` : 'none')), 4)}. On quotes the internal drawers are added like the inner set.`, '', 'This loop; PD, 28 Nov 2026');
  add('Wardrobe', 'W8', 'Sliding wardrobes', 'A sliding wardrobe\'s doors and their system (track, rollers, brush strip) are its front; inset and overlay sliding are boxes of their own.', `${sliding.length} live sliding wardrobe cabinets on ${slideBoxes.size} boxes, ${fmt(sum(sliding))} pieces on quotes, against ${fmt(sum(W) - sum(sliding))} hinged.`, 'Sliding system names on quotes: SL 16, HI50, Slyde 50, TopLine, WingLine (folding).', 'This loop');
  { const sk = own(/skirting/i, 'Wardrobes'), fl = own(/filler|hwf/i, 'Wardrobes'), ep = own(/ep\b|end panel|bep/i, 'Wardrobes');
    add('Wardrobe', 'W9', 'Skirting, fillers and end panels are modules of their own', 'The wardrobe box has no plinth: a skirting runs under the run, fillers close it to the walls and ceiling, and end panels finish an exposed side. Each is its own module, sized to the site.', `On quotes: skirting ${fmt(sum(sk))} pieces (${sk.slice(0, 2).map((m) => m.code).join(', ')}), fillers ${fmt(sum(fl))} (${fl.slice(0, 2).map((m) => m.code).join(', ')}), end panels ${fmt(sum(ep))} (${ep.slice(0, 2).map((m) => m.code).join(', ')}).`, 'They are run items for the factory, like the kitchen\'s skirting.', 'This loop\'s quotes'); }

  // ---- lofts
  add('Loft', 'L1', 'A loft is a frame and its shutters', 'A loft over a wardrobe or a kitchen is a frame and its shutters: two sides, a top and a bottom, no back. Homes quote it at the frame\'s depth, 100 mm (80 mm at DesignCafe).', `${L.length} live loft cabinets sit on ${lb.size} boxes; the frame box carries ${mates('LF&S-2S').length} modules (${mates('LF&S-2S').sort((a, b) => P(b) - P(a)).slice(0, 5).map((m) => m.code).join(', ')} ...). Boxes: ${descs('Lofts', 2)}. Sizes homes chose: ${show(dist(L.filter((m) => m.use), (m) => m.use.sizes[0]?.[0]), 4)}.`, 'Box lofts (a loft box with a back and bottom, "Loft Box Shutter") are few and stay a box of their own.');
  add('Loft', 'L2', 'One loft in every room', 'The same loft frame serves the kitchen and the bedroom: one module, its finish and opening a choice.', `${fmt(L.filter((m) => m.alsoBox?.some((a) => a.set === 'kitchen')).length)} loft modules share their box with kitchen lofts (${(code('LF&S-2S')?.alsoBox?.[0]?.codes ?? []).slice(0, 2).join(', ')}). Lofts quoted in kitchens are counted here with them.`, '', 'This loop');
  add('Loft', 'L3', 'Opening is a choice on the loft', 'A handle, push-to-open or G-profile front on a loft is a choice on the frame, never a module of its own.', `LF&S, LF&SPO (push-to-open) and GP-LF&S (G-profile) ${code('LF&SPO-1S')?.box === code('LF&S-1S')?.box && code('GP-LF&S-1S')?.box === code('LF&S-1S')?.box ? 'share one box' : 'do not all share a box'}. Fronts homes chose: ${show(dist(L, (m) => m.frontSet.join('+') || 'open'), 4)}.`);
  { const f = own(/^(dw-|gp-|c)?l[ts]f/i, 'Lofts');
    add('Loft', 'L4', 'Loft fillers are modules of their own', 'A loft\'s top and side fillers close it to the ceiling and walls; each is its own module, sized to the site.', `${fmt(sum(f))} filler pieces on quotes (${f.slice(0, 4).map((m) => `${m.code} ${fmt(P(m))}`).join(', ')}), against ${fmt(sum(L))} loft frames.`, '', 'This loop\'s quotes'); }

  // ---- storage
  add('Storage', 'S1', 'Storage repeats the kitchen\'s boxes', 'A storage unit on a kitchen box is the kitchen module in another room: one module, its depth, fronts and finish a choice.', `${fmt(kitchenBox.filter((m) => m.group === 'Storage').length)} live storage modules sit on a kitchen box, ${fmt(sum(kitchenBox.filter((m) => m.group === 'Storage')))} of ${fmt(sum(S))} storage pieces. ${twinCodes.length ? `Some even carry the kitchen code (${twinCodes.slice(0, 5).join(', ')}): two Nucleus modules for one box.` : ''}`, 'A box differs when a panel differs: a 430 mm deep TV unit with its own top is not the kitchen base box.', 'This loop; the kitchen loop\'s boxes');
  add('Storage', 'S2', 'Storage depths', 'Storage units are 430 mm deep on the floor or hung (TV and drawer units) and 330 mm on the wall.', `Sizes homes chose: ${show(dist(S.filter((m) => m.use), (m) => m.use.sizes[0]?.[0]), 6)}.`, '', 'This loop\'s quotes');
  add('Storage', 'S3', 'What it stands on is a choice', 'A floor unit and a hung unit built from the same panels are one box; legs, a skirting or the wall are a choice on it.', `Storage is compared at one size whatever its kind; ${fmt(S.filter((m) => m.kind === 'Suspended' && (sb.get(m.box) ?? []).some((x) => x.kind !== 'Suspended')).length)} hung units share a box with floor or wall units. Boxes: ${descs('Storage', 4)}.`, '', 'This loop');
  add('Storage', 'S4', 'Storage is the most varied set', 'Every storage box with one module is checked by the category team: it is folded into a box it nearly matches, or kept as a design of its own.', `${fmt(S.length)} live storage cabinets on ${fmt(sb.size)} boxes; ${singles.length} boxes carry one module each (${fmt(sum(singles.flat()))} pieces on quotes).`, '', 'This loop');
  add('Storage', 'S5', 'Open storage', 'An open unit has no front: its box and inner set only, the front a choice of "none".', `Fronts homes chose on storage: ${show(dist(S, (m) => m.frontSet.join('+') || 'open'), 5)}.`);

  return { made: new Date().toISOString(), scope: 'wardrobes, lofts and storage', principles: pr, totals: { modules: live.length, wardrobes: W.length, lofts: L.length, storage: S.length, boxes: wb.size + lb.size + sb.size } };
}

/** beds, kids' furniture, jaali and everything else (loop 2.4): evidence from this loop's own modules, weighted by pieces */
export function otherPrinciples(T, modules) {
  const live = modules.filter((m) => m.live), P = (m) => m.use?.pieces ?? 0, sum = (ms) => ms.reduce((a, m) => a + P(m), 0);
  const of = (g) => live.filter((m) => m.group === g), beds = of('Beds'), kids = of('Kids'), jaali = of('Jaali'), other = of('Other');
  const boxes = (ms) => new Set(ms.filter((m) => m.box).map((m) => m.box)).size;
  const named = (ms, re) => ms.filter((m) => re.test(m.name));
  const size = (m) => (/king/i.test(m.name) ? 'king' : /queen/i.test(m.name) ? 'queen' : /single/i.test(m.name) ? 'single' : /double/i.test(m.name) ? 'double' : null);
  const bySize = Object.entries(beds.reduce((a, m) => { const k = size(m); if (k) a[k] = (a[k] ?? 0) + P(m); return a; }, {})).sort((a, b) => b[1] - a[1]);
  const jp = new Set(jaali.map((m) => (m.code.match(/Jaali_(.+?)_\d+x\d+/i) ?? [])[1]).filter(Boolean)), jw = new Set(jaali.map((m) => (m.code.match(/_(\d+)x\d+$/) ?? [])[1]).filter(Boolean)), jh = new Set(jaali.map((m) => (m.code.match(/x(\d+)$/) ?? [])[1]).filter(Boolean));
  const top = (ms, n = 4) => [...ms].sort((a, b) => P(b) - P(a)).slice(0, n).map((m) => `${m.code} ${fmt(P(m))}`).join(', ');
  const pr = [];
  const add = (area, id, title, rule, evidence, exceptions = '', source = 'This loop\'s modules and quotes') => pr.push({ id, area, title, rule, evidence, exceptions, source, status: 'draft' });
  add('Beds', 'B1', 'A bed is a product by size', 'A bed is one module in each mattress size (single, double, queen, king); its sizes are fixed by the mattress, not stepped like a cabinet, so each size keeps its own construction.', `${fmt(beds.length)} live beds sit on ${fmt(boxes(beds))} boxes: compared at one size, their formulas still differ by size. Pieces homes chose by size: ${bySize.map(([k, n]) => `${k} ${fmt(n)}`).join(', ')}.`, 'Space-saving beds (wall beds, bunk and pull-out beds) are their own designs.');
  add('Beds', 'B2', 'Storage and headboard are choices on the bed', 'Hydraulic lift-up storage, drawers and the headboard are choices on a bed of a size, priced by their own parts, never beds of their own.', `Hydraulic or lift-up beds are ${fmt(sum(named(beds, /hydraulic|lift ?up/i)))} of ${fmt(sum(beds))} bed pieces on quotes. With a headboard ${fmt(sum(named(beds, /with head ?board/i)))}, without ${fmt(sum(named(beds, /without head ?board/i)))} (HL-HBWHB and HL-HBHB: the same bed with and without it).`, '', 'This loop; PD, 28 Nov 2026 (a configuration\'s parts are choices)');
  add('Beds', 'B3', 'The bed\'s box', 'A storage bed is a box of 18 mm board: head and foot panels, two side panels and a storage bottom with a centre support; the mattress sits on the top or slats.', `Most chosen: ${top(beds)}.`, 'DesignCafe builds the bed as a cabinet (sides, foot and head panels, partitions and a bottom); HomeLane with a footboard, rails and a storage bottom.');
  add('Kids', 'C1', 'Kids\' furniture', 'HL Junior pieces are kept only where homes choose them; the rest are reviewed with the category team, since a child\'s room is usually built from the standard wardrobe, study and bed modules.', `${fmt(kids.length)} live HL Junior modules, ${fmt(sum(kids))} pieces on quotes in 12 months (${top(kids, 3)}).`);
  add('Jaali', 'J1', 'A jaali is a frame and a pattern', 'A jaali is one module: a frame (left, right, top and bottom) at a width and height, with its pattern as a choice, like a front on a box.', `${fmt(jaali.length)} live Shoji jaali modules sit on ${fmt(boxes(jaali))} frame box: ${jp.size} patterns (${[...jp].join(', ')}) at widths ${[...jw].sort((a, b) => a - b).join(', ')} mm and heights ${[...jh].sort((a, b) => a - b).join(', ')} mm. ${fmt(sum(jaali))} pieces on quotes in 12 months.`, 'Each pattern is cut to its size; the tool keeps the pattern sizes the cutter allows.');
  add('Panels', 'O1', 'Site-sized panels are run items', 'A panel cut to the site (a mirror on a colour panel, a wall panelling backing, an MCB box cover, a fabric headboard panel) is a run item sized on site, priced by area, not a cabinet.', `${top(other.filter((m) => !m.carcass), 5)}.`, '', 'This loop\'s quotes');
  add('Panels', 'O2', 'Accessories priced apart', 'A module with no panels of its own (Midway rails and their accessories, a table leg) is priced as an accessory, from its own price, not from Nucleus\'s module bill.', `${fmt(live.filter((m) => !(m.bill?.cost > 0)).length)} live modules here get no cost from Nucleus's bill.`);
  return { made: new Date().toISOString(), scope: 'beds, jaali and everything else', principles: pr, totals: { modules: live.length, beds: beds.length, kids: kids.length, jaali: jaali.length, other: other.length, boxes: boxes(live) } };
}
