/* ===================== SpaceCraft — the rules a designer works to =====================
   One registry of the expertise SpaceCraft already codes (docs/07 space rules, docs/10 construction, docs/15 styles,
   SPACE_RULES, KITCHEN_RULES, MATERIAL_RULES, the CIDs), written so the agent can reason with it and explain it.
   - Made for v4's agent; v3 loads it too since 21 Oct 2026 (v4's js/rules.js is a link to this file): its review is
     v3's design check (js/design_check.js), run after every design and change, with a fix for what has one, and the
     check a plan's learned layout passes before it is learned or used (js/planlib.js).
   - Two kinds (PD, 14 Oct 2026): MUST-HAVE rules are never broken; GOOD-TO-HAVE rules may be broken only when the
     designer agrees, and the exception is kept with the home. Which rule is which is PD's call: every tier here is
     PROPOSED until he confirms it (`tierConfirmed:false`); the ones he has confirmed are in CONFIRMED.
   - Numbers are read live from the engine's own constants, so a rule never says something the engine doesn't do.
   - `enforced`: 'engine' = the design engine applies it as it designs or blocks a step; 'agent' = nothing in code
     applies it, the agent has to check it (step 3 adds a review that does).
   - `notes`: which of the engine's Space plan notes are this rule at work, so a decision on this home can be
     explained by the rule behind it. `units`: which units the rule is about.
   - The Vastu lens (PD, 14 Oct 2026: optional, built in): general Vastu practice, NOT confirmed by HomeLane's design
     team; good-to-have only, used only when the lens is on, checked against the plan once north is known.
   Loaded after the engine (it reads its constants) and before js/agent_tools.js. */
(function(){
  // v3 keeps its furniture tables as page globals (const SKUS, SKU_META in js/editor.js), not on window
  const SKUS_=()=>(typeof SKUS!=='undefined' ? SKUS : {}), META_=()=>(typeof SKU_META!=='undefined' ? SKU_META : {});
  const MMPX_=()=>FT/304.8;                              // pixels in a millimetre
  const SR=()=>window.SPACE_RULES||{}, KR=()=>window.KITCHEN_RULES||{}, MR=()=>window.MATERIAL_RULES||[];
  const ftin=ft=>{ const i=Math.round(ft*12); return `${Math.floor(i/12)}'${i%12 ? i%12+'"' : ''}`.replace(/'$/,' ft'); };
  const mm=ft=>Math.round(ft*304.8)+' mm';
  const D='docs/07_space_rules.md';

  // [id, area, tier, title, says(), why, source, enforced, notes regex, units regex]
  const R=[
    // ---- the floor plan
    ['plan.named', 'plan', 'must', 'Every room named and typed', ()=>'Every room has a name and a type before the plan is final.', 'the design places units by what each room is', D+' section 0', 'engine', null, null],
    ['plan.main-door', 'plan', 'must', 'A main door', ()=>'The plan has a main door on an outside wall of the foyer or living.', 'walkways and the shoe rack start from it', D+' section 0', 'engine', null, null],
    ['plan.way-in', 'plan', 'must', 'A way into every room', ()=>'Every room can be reached from the main door through doors or openings.', 'a room with no way in cannot be used or designed', D+' section 0', 'engine', null, null],
    ['plan.no-overlap', 'plan', 'must', 'Rooms do not overlap', ()=>'No two rooms overlap; slivers under 3 ft are usually ducts.', 'units would be placed twice or inside walls', D+' section 0', 'engine', null, null],
    ['plan.as-drawn', 'plan', 'good', 'Rooms match the printed plan', ()=>'Each room is close to the size the plan prints, and every printed room is drawn. Differences are warnings: the plan as drawn is what the design follows.', 'a room much bigger than printed may have swallowed a balcony, utility or passage', D+' section 0; PD', 'engine', null, null],
    // ---- doors, windows, walking
    ['open.windows', 'openings', 'must', 'Nothing tall across a window', ()=>'No wall unit, loft or tall unit runs across a window. Base units and counters may sit under one.', 'it blocks the light and the window cannot open', D+' section 0', 'engine', /across a window/i, /wall|loft|tall|tower|pantry/i],
    ['open.doorways', 'openings', 'must', 'Nothing in a doorway', ()=>'Nothing stands in a doorway, a balcony door or an opening between rooms.', 'people have to get through', D+' section 0', 'engine', /doorway or an opening/i, null],
    ['open.swings', 'openings', 'must', 'Door swings stay clear', ()=>`Nothing stands in a door's swing (a quarter circle from its hinge); a sliding door or an opening keeps ${(SR().clear||{}).minWalkway||2.5} ft clear in front (the walkway's minimum, PD 21 Oct 2026).`, 'the door has to open fully', D+' section 1a', 'engine', /swing/i, /bed|bedside/i],
    ['walk.min', 'walking', 'must', `Walkways at least ${SR().clear ? SR().clear.minWalkway : 2.5} ft`, ()=>`From the main door to every room door, the balcony and the hob, a path at least ${SR().clear.minWalkway} ft wide. Below that, optional pieces come out first (plant, lounge chair, side table, coffee table, island).`, 'two people must be able to pass, and a path under 2.5 ft is a squeeze every day', D+' section 8', 'engine', /tight walkways|no clear walkway|took out the/i, null],
    ['walk.door', 'walking', 'must', 'The main door kept clear', ()=>`Nothing stands in front of the main door (its width and half a foot either side, 4 ft in) or on the floor in front of the opening from the foyer into the living (1 m either side, 1.2 m in), and the way in keeps ${SR().clear ? SR().clear.walkway : 3} ft. The shoe rack beside the main door, clear of its swing, is the foyer's own (PD, 22 Oct 2026).`, 'everyone comes and goes there, with bags and guests', D+' section 8', 'engine', /main door|way in/i, null],
    ['walk.aim', 'walking', 'good', `Walkways of ${SR().clear ? SR().clear.walkway : 3} ft`, ()=>`The aim for every path through the open part of the home is ${SR().clear.walkway} ft.`, 'comfortable passing with something in hand', D+' section 8', 'engine', /walkways of|walkways:/i, null],
    // ---- living and dining
    ['living.compact', 'living', 'good', 'Compact homes stay open', ()=>`A home under ${SR().compactHomeSqft} sq ft inside keeps its TV unit (wall-hung where the floor is tight) but gets no crockery or display unit, a dining set of at most ${SR().dining.compactMaxSeats} seats, and nothing beside the dining table.`, 'in a small home floor space matters more than storage furniture', D+' section 1', 'engine', /compact home/i, /crockery|display|tv/i],
    ['living.layout', 'living', 'good', 'Zones unless the room is deep', ()=>`A living room gets the standard straight layout only when it is at least ${SR().standardMinSideFt} ft deep both ways; otherwise it is planned as a sitting zone and a dining zone (the dining end nearer the kitchen).`, 'in an 11 ft deep room the standard layout put the sofa 1.5 ft from the TV', D+' sections 2 and 3', 'engine', /sitting area \d/i, null],
    ['living.sofa', 'living', 'good', 'The sofa against a wall, facing the TV', ()=>`A 3-seater needs ${(SR().sofaMinWallFt||{}).w_sofa3||8} ft of clear wall and a 2-seater ${(SR().sofaMinWallFt||{}).hlf_sofa_2s||5.5} ft, with ${SR().clear.walkway} ft in front. Preferred in order: facing the TV, the bigger sofa, facing into the room, against a wall, a solid wall behind.`, 'a sofa that faces the TV across a clear floor is how families use the room', D+' section 4', 'engine', /sitting area|sofa/i, /sofa/i],
    ['living.tv', 'living', 'good', 'TV distance', ()=>`A TV unit only when the sofa is ${SR().tv.unitMinFt} to ${SR().tv.maxFt} ft from it; a wall-mounted TV from ${SR().tv.minFt} ft. A 43-inch TV when the sofa is closer than ${SR().tv.bigFromFt} ft, else 55 (65 for premium briefs). The TV goes on solid wall, within the sofa's width.`, 'viewing comfort: too close strains the eyes, too far loses the picture', D+' section 5', 'engine', /\btv\b/i, /tv/i],
    ['living.coffee', 'living', 'good', 'Coffee table spacing', ()=>`The coffee table sits ${SR().clear.sofaToTable} ft from the sofa and still leaves ${SR().clear.inFrontOfTv} ft before the TV; else a smaller table, else a side table.`, 'knees and feet need room, and people walk between the table and the TV', D+' section 6', 'engine', /coffee|side table/i, /coffee|side table/i],
    ['dining.clear', 'dining', 'must', `${SR().clear ? SR().clear.aroundDining : 2} ft round the dining table`, ()=>`The dining set is the largest that leaves ${SR().clear.aroundDining} ft all round to pull the chairs out and pass.`, 'chairs have to come out and someone has to get past', D+' section 7', 'engine', /^dining:|less than 2 ft to pull/i, /dining/i],
    ['dining.crockery', 'dining', 'good', 'Crockery never costs a seat', ()=>`A crockery unit goes on a solid dining wall only if the dining set still fits at the same size, and keeps ${(SR().storage||{}).crockeryFromDiningFt ? SR().storage.crockeryFromDiningFt[0] : 2.5} ft from it.`, 'seats matter more than storage', D+' section 7', 'engine', /crockery/i, /crockery/i],
    ['puja.toilet', 'puja', 'must', 'Puja never on a toilet wall', ()=>'The puja unit never stands on a wall shared with a toilet.', 'Indian homes treat this as non-negotiable', D+' section 7', 'engine', /puja|pooja/i, /puja|pooja/i],
    ['puja.place', 'puja', 'good', 'Puja placement', ()=>`The puja unit goes on a free wall of the living, foyer or passage (the living first), at least ${(SR().storage||{}).pujaFromDiningFt||3} ft from the dining set, with ${SR().clear.inFrontOfStorage} ft to stand in front. If no wall qualifies it is left out and noted, never squeezed in.`, 'room to stand and pray, away from where the family eats', D+' section 7', 'engine', /puja|pooja/i, /puja|pooja/i],
    ['storage.wall', 'living', 'must', 'Storage on solid wall', ()=>'Every storage unit needs a solid stretch of wall: no window, door, opening or door swing behind or in front of it.', 'a unit cannot be fixed across an opening', D+' section 7', 'engine', null, /crockery|display|puja|shoe|storage/i],
    // ---- kitchen
    ['kitchen.sink-hob', 'kitchen', 'must', 'A sink and a hob in every kitchen', ()=>'Every kitchen gets a sink and a hob. Where no window takes the sink, they go together on a run.', 'a kitchen without either is not a kitchen', D+' section 1a', 'engine', /no room for the sink|no run has room for the hob/i, /sink|hob/i],
    ['kitchen.aisle', 'kitchen', 'must', `${KR().aisleFt||3} ft between facing runs`, ()=>`Two runs that face each other keep ${KR().aisleFt} ft between their fronts; where they can't, the wall with less run gives way.`, 'one person working with drawers open, another passing', D+' section 9', 'engine', /less than \d ft to walk between/i, null],
    ['kitchen.hob-clear', 'kitchen', 'must', 'Hob clear of doors and tall units', ()=>`The hob unit stays ${KR().hobFromEndMm} mm from a door or a tall unit and ${KR().hobFromWallMm} mm from a side wall.`, 'pan handles and burns near a door or a tall unit\'s shutter', D+' section 9', 'engine', null, /hob/i],
    ['kitchen.landing', 'kitchen', 'good', `${KR().entryFt||3} ft landing at kitchen doors`, ()=>`A ${KR().entryFt} ft landing stays clear in front of every door or opening into the kitchen. A small kitchen open to the living runs its units up to the open side.`, 'you walk in with your hands full', D+' sections 1a and 9', 'engine', null, null],
    ['kitchen.hob-wall', 'kitchen', 'good', 'Hob on solid wall', ()=>'The hob goes against solid wall so the chimney can be fixed above it, not under a window.', 'the chimney needs a wall, and a draught at the window blows the flame', D+' section 9', 'engine', /hob is under a window/i, /hob|chimney/i],
    ['kitchen.sink-window', 'kitchen', 'good', 'Sink under a window', ()=>'The sink sits under a window, centred on it or shifted within it where the units beside it fit better.', 'light and air where you wash up', D+' section 9', 'engine', null, /sink/i],
    ['kitchen.run', 'kitchen', 'good', 'Continuous runs, built from the corner', ()=>`Every wall with room takes a base run (at least ${KR().runMinMm} mm, two units, unless it turns a corner). Corner units go in first; base units run end to end with no gap; what is left goes to a run end.`, 'people want a continuous counter, and gaps between units collect dirt', D+' section 9', 'engine', /base units run end to end|base units|kitchen: (l|u|g|straight|parallel)/i, /base|corner|drawer/i],
    ['kitchen.filler', 'kitchen', 'must', 'Fillers to the CID', ()=>`A gap at a run end under ${KR().fillerMinMm} mm is fitting tolerance; a filler panel is at least ${KR().fillerLeastMm} mm (${KR().fillerLeastTallMm} mm beside tall units with an SS basket or Tandem drawers) and at most ${KR().fillerMaxMm} mm.`, 'Floor Standing Handle and Gola Kitchen CID: "Fillers minimum 50mm wide"', 'CID; '+D+' section 9', 'engine', /^kitchen:.*filler/i, /filler/i],
    ['kitchen.fridge', 'kitchen', 'good', 'The fridge suits the budget and kitchen', ()=>`The fridge goes at a run end that meets a side wall or a door, never in front of a window, in a bay ${KR().fridgeBayExtraMm} mm wider than it. Its size follows the budget and the kitchen (4-door from ₹15 lakh and 100 sq ft; single door under ${KR().fridgeSmallSqft} sq ft).`, 'a fridge in the middle of a run breaks the counter', D+' section 9', 'engine', /fridge/i, /fridge/i],
    ['kitchen.counter', 'kitchen', 'must', 'One counter height', ()=>'A kitchen keeps one counter height across its base units.', 'a stepped counter cannot take one stone top', 'PD, 11 Oct 2026', 'engine', /one counter height|counter steps/i, /base|sink|hob/i],
    ['lofts.to-units', 'construction', 'must', 'Lofts made to the units below', ()=>'Each loft is made to the unit under it (its width, shutters, depth and top), so loft joints and shutters line up with the units below; closures stand at the shutter line.', 'Loft CID V3: frame-and-shutter lofts in line with the shutters below', 'Loft CID V3; '+D+' section 9', 'engine', /^(kitchen: each loft|lofts:)/i, /loft/i],
    // ---- bedrooms
    ['bed.wardrobe-front', 'bedroom', 'must', 'Room to open the wardrobe', ()=>`Hinged shutters need ${mm((SR().small||{}).hingedFrontFt||2.5)} clear in front, sliding ones ${mm((SR().small||{}).slidingFrontFt||2)}. Where the bed leaves less, the bed slides along its wall up to ${(SR().small||{}).bedShiftFt||3} ft, then the shutters become sliding, then a bedside comes out.`, 'a 500 mm shutter has to swing with room to stand aside', D+' section 1a', 'engine', /sliding wardrobe|bed sits|bedside|wardrobe's front/i, /wardrobe|bed/i],
    ['bed.around', 'bedroom', 'must', 'A way to the bed', ()=>`A bed keeps ${(SR().small||{}).bedAroundFt ?? 2} ft of clear floor along at least one long side or across its foot, reached from the bedroom door; its head, its other side and the floor by the bedsides may stand at a wall or a piece, and a bed may be pushed against a wall (PD, 13 Dec 2026: "You only want walking space either at the bottom of the bed, or on one of the sides, or on one side plus the bottom").`, 'small Indian bedrooms: a bed against a wall is common, and the head and the bedside stools need no way past them', 'PD, 22 Oct 2026; one way is enough, PD 13 Dec 2026', 'engine', /floor round the bed|floor along both sides|ft of floor round/i, /bed|wardrobe|study|chair|plant/i],
    ['bed.small', 'bedroom', 'good', 'A small bedroom keeps one bedside', ()=>`A bedroom under ${(SR().small||{}).bedroomSqft||120} sq ft or ${(SR().small||{}).bedroomSideFt||10.5} ft wide keeps one bedside, away from the door.`, 'the other side is the way to the bed', D+' section 1a', 'engine', /one bedside/i, /bedside/i],
    ['wardrobe.to-wall', 'construction', 'must', 'Wardrobes made to the wall', ()=>'Where a wardrobe run meets a wall, the Hinged Wardrobe CID\'s filler closes the gap: 50 mm, at most 150 mm; the wardrobes take the rest, made to measure with the fewest equal doors.', 'Hinged Wardrobe CID', 'Hinged Wardrobe CID; PD, 12 Oct 2026', 'engine', /wardrobes made to the wall|filler where the wardrobes/i, /wardrobe/i],
    ['wardrobe.cap', 'bedroom', 'good', 'Wardrobe length', ()=>'A wardrobe run is at most 8 ft in a bedroom and 7 ft in a dress room, unless that would leave under 600 mm of wall beside it.', 'a strip that narrow is wasted', D+' section 9', 'engine', /left open beside the wardrobes/i, /wardrobe/i],
    ['foyer.shoes', 'foyer', 'good', 'Shoe rack by the main door', ()=>'The foyer gets a shoe rack beside the main door, clear of its swing, with room to stand in front.', 'shoes come off at the door', D+' section 1a', 'engine', /shoe rack/i, /shoe/i],
    // ---- materials and construction
    ...MR().map(m=>['material.'+m.id, 'materials', 'must', m.what+': '+m.least+' at the least', ()=>`${m.what} are ${m.least} at the least, never ${m.never}.`, m.why, 'docs/07 section 9a (MATERIAL_RULES)', 'engine', null, m.id==='bathroom' ? /vanity/i : /base|drawer|corner|sink|hob|pull/i]),
    ['cid.carcass', 'construction', 'must', 'Built to HomeLane\'s CIDs', ()=>'Carcasses are 18 mm board with 8 mm grooved backs; base carcasses 560 mm deep and wall carcasses 330 mm, as the module library makes them; 100 mm legs and skirting; 20 mm shelf setback; frame-and-shutter lofts.', 'how HomeLane units are made and installed', 'docs/10 (the CIDs)', 'engine', null, null],
    ['cid.handles', 'construction', 'must', 'Wardrobe handles at 1042 mm', ()=>'Wardrobe and tall-door handles sit 1042 mm from the floor.', 'Hinged Wardrobe CID', 'Hinged Wardrobe CID', 'engine', null, /wardrobe|tall/i],
    ['cid.sheets', 'construction', 'must', 'Cut from 8 x 4 ft sheets', ()=>'Panels are nested on 8 x 4 ft (2440 x 1220 mm) sheets, the world\'s standard panel size, end to end.', 'HomeLane\'s factory cuts these sheets', 'PD', 'engine', null, null],
    // ---- every piece where it belongs (v4, 14 Oct 2026: a queen bed was laid in a 6.6 x 4 ft strip the trace had called a bedroom)
    ['fit.inside', 'fit', 'must', 'Every piece inside its room', ()=>'Every unit and piece of furniture stands wholly inside a room, not across a wall or outside the plan.', 'something across a wall cannot be built or delivered', 'v4 review', 'agent', null, null],
    ['fit.no-clash', 'fit', 'must', 'Nothing stands in something else', ()=>'No two pieces on the floor overlap, and no piece stands in a unit.', 'two things cannot be in one place', 'v4 review', 'agent', null, null],
    ['bed.in-bedroom', 'bedroom', 'must', 'Beds only in bedrooms', ()=>'A bed goes only in a room typed as a bedroom.', 'a bed in a living room, passage or store is a mistake in the plan or the design', 'v4 review', 'agent', null, /bed/i],
    ['plan.bedroom-size', 'plan', 'must', 'A bedroom fits a bed', ()=>{ const b=SKUS_().w_bed; return b ? `A room typed as a bedroom is at least ${(b.w+2).toFixed(1)} x ${(b.d+2).toFixed(1)} ft, so the smallest bed in the catalogue (${b.w.toFixed(1)} x ${b.d.toFixed(1)} ft) fits with 2 ft beside it and at its foot. Smaller, it is not a bedroom: retype it.` : 'A room typed as a bedroom fits the smallest bed with 2 ft beside it and at its foot.'; }, 'a strip the trace misnamed gets a bed it cannot hold', 'v4 review; the engine keeps it since 15 Oct', 'engine', /too small for one/i, null],
    ['bed.one-per-room', 'bedroom', 'good', 'One bed to a bedroom', ()=>'Each bedroom has one bed, unless the brief asks for twins.', 'two beds in one room usually means a room was misread', 'v4 review', 'agent', null, /bed/i],
    ['brief.covered', 'brief', 'good', 'What the brief asks for is in the design', ()=>'Every must-have and every piece the brief asks for is in the design (a puja unit, a study table, tall storage, sliding wardrobes, a handleless kitchen, a wall-hung TV unit, an island), or the designer agreed to leave it out.', 'the brief is the customer\'s own list', 'v4 review', 'agent', null, null],
    // ---- what PD found by hand in a test home (21 Oct 2026), checked on every design since
    ['bed.sliding-small', 'bedroom', 'must', 'Sliding wardrobes in a small bedroom', ()=>`A bedroom under ${(SR().small||{}).bedroomSqft||120} sq ft or ${(SR().small||{}).bedroomSideFt||10.5} ft wide has sliding wardrobes, which need ${mm((SR().small||{}).slidingFrontFt||2)} in front, not hinged ones.`, 'PD, 21 Oct 2026: "The sliding wardrobes require less space"', 'PD, 21 Oct 2026', 'engine', null, /wardrobe/i],
    ['bed.study-size', 'bedroom', 'must', 'A study table only in a bedroom big enough', ()=>`No study table in a bedroom under ${(SR().small||{}).bedroomSqft||120} sq ft or ${(SR().small||{}).bedroomSideFt||10.5} ft wide.`, 'PD, 21 Oct 2026: "A study table should only be in rooms above a certain size. Otherwise, no"', 'PD, 21 Oct 2026', 'engine', null, /study/i],
    ['bed.first', 'bedroom', 'must', 'The bed first, the rest round it', ()=>'A bedroom\'s bed is placed first: its wall, its size and the floor round it; the wardrobe goes on the foot wall only where the room is deep enough for the bed, the wardrobe and the floor it opens into, else on a side wall the bed stands clear of.', 'PD, 21 Oct 2026: "the bed must be placed first, and the detailing should be done around it"', 'PD, 21 Oct 2026', 'engine', null, /bed|wardrobe/i],
    ['washroom.vanity', 'washroom', 'good', 'The vanity by the washroom door', ()=>'A washroom whose door opens near one end of its wall has the basin and vanity in front of the door, on the wall it faces; one whose door is in the middle has the vanity to one side, at the end of the wall the door faces. The mirror over it.', 'PD, 21 Oct 2026', 'PD, 21 Oct 2026', 'engine', /the vanity (in front of the door|to one side)/i, /vanity/i],
    ['living.tv-unit', 'living', 'must', 'A TV unit and a TV panel in every living room', ()=>'Every home\'s living room has a TV unit (on the floor where the view allows, else wall-hung under the TV) and a TV panel behind the TV, on the room\'s longest free wall where it can.', 'PD, 21 Oct 2026: "Must keep a TV unit and a wall panel behind the TV in all cases"', 'PD, 21 Oct 2026', 'engine', null, /^tv/i],
    ['tv.panel-wall', 'living', 'must', 'The TV panel behind the TV', ()=>'A TV back panel stands on the TV\'s wall with the TV within its width, its foot behind the TV unit.', 'a TV panel on another wall is a panel with nothing on it (PD, 21 Oct 2026)', 'PD, 21 Oct 2026', 'engine', null, /tvWallPanel|tvPanel|tvBackPanel/i],
    ['tv.on-unit', 'living', 'good', 'The TV on its unit', ()=>'Where a room has a TV unit, the TV stands or hangs over it, on the same wall.', 'the unit is there to carry the TV and its wiring', D+' section 5', 'engine', null, /^tv/i],
    // ---- the living room's limits (PD, 8 Nov 2026, on journey 02: "The living room layout is just all over the place. We
    //      need to limit and fix how we place it"; design case 16)
    ['living.one-glass', 'living', 'must', 'One tall glass unit in a living space', ()=>'A living space has one tall glass-fronted unit at most: a crockery unit or a display unit, not both.', 'PD, 8 Nov 2026: "two of these glass wardrobes unnecessarily kept, which just block space"', 'PD, 8 Nov 2026', 'engine', null, /crockery|display/i],
    ['living.coffee-table', 'living', 'good', 'A coffee table with the sofa', ()=>'A sofa has its coffee table in front of it (a side table beside it in a small sitting area), where the floor in front of the TV and the walkways leave room for one.', 'PD, 8 Nov 2026: "The centre table seems like there should be one, but it is missing"; a good-to-have, as a 1 BHK\'s 131 sq ft sitting area has room for none', 'PD, 8 Nov 2026', 'engine', null, null],
    ['living.one-feature-wall', 'living', 'must', 'One feature on the TV wall', ()=>'A wall with its TV panel takes no other panelling beside it.', 'PD, 8 Nov 2026: "There are some side wall panels on both ends"', 'PD, 8 Nov 2026', 'engine', null, /Panel|panelling/i],
    ['living.tv-front', 'living', 'must', 'The floor in front of the TV kept clear', ()=>`Nothing loose stands on the floor within ${(SR().clear||{}).inFrontOfTv||2.5} ft of the TV unit's front (of the TV's, with no unit); the TV is on its unit, never hung on its own at a unit's height.`, 'PD, 8 Nov 2026: "some TV unit with a seat in front of it"', 'PD, 8 Nov 2026', 'engine', null, /^tv/i],
    ['fit.kitchen-filler', 'construction', 'must', 'Kitchen fillers only in a kitchen', ()=>'A kitchen\'s base, Gola or wall filler stands only in a kitchen.', 'PD, 8 Nov 2026: a 44 mm kitchen base filler stood between two living units', 'PD, 8 Nov 2026', 'engine', null, /filler/i],
    ['wardrobe.loft', 'bedroom', 'good', 'A loft on every wardrobe', ()=>'Every wardrobe run has lofts over its whole width, with their side panels and top filler.', 'the space over a wardrobe is storage the family will want (PD, 21 Oct 2026)', 'PD, 21 Oct 2026', 'engine', /lofts over the whole wardrobe run|a loft made to each wardrobe/i, /wardrobe|loft/i],
    ['wardrobe.closed-sides', 'construction', 'must', 'No open side but at a wall', ()=>'A wardrobe or loft run is left open at its side only where a wall closes it; anywhere else its end is a filler with its side closed, the loft\'s side panel over it.', 'PD, 13 Dec 2026: "Is a loft supposed to have some opening on the side? Only if there\'s a wall, right? If there\'s no wall on the side, then it can\'t be open. It has to be rule-based"', 'PD, 13 Dec 2026', 'engine', /open side/i, null],
    ['fit.floating', 'construction', 'must', 'Nothing floats', ()=>'A loft outside the kitchen stands on a wardrobe or a tall unit, and a loft\'s panel stands beside its loft.', 'a loft with nothing under it cannot be fixed to anything', 'PD, 15 Oct 2026', 'engine', /with nothing under|loft panels? with no loft/i, /loft/i],
    ['model.3d', 'fit', 'must', 'Every piece drawn in 3D', ()=>'Every piece of furniture in the design has a 3D model that loads, so the 3D view shows everything the quote charges for.', 'a sofa missing in 3D went unseen until PD walked the home (21 Oct 2026)', 'PD, 21 Oct 2026', 'agent', null, null],
    ['catalogue.current', 'catalogue', 'must', 'Every piece in the catalogue', ()=>'Every unit and piece is in this catalogue release and not discontinued; what a saved design kept that the catalogue no longer has is swapped before it is quoted.', 'a quote must price and build only what can be made', 'PD, 17 Oct 2026', 'engine', null, null],
    ['money.margin', 'money', 'must', 'Woodwork margin held', ()=>'The discount never takes the woodwork below the margin floor. Margin and cost are never shown or said.', 'gross margin 50 to 60%, ideally 55%, unit by unit', 'PD, 13 Oct 2026', 'engine', null, null],
    ['money.budget', 'money', 'good', 'Within the budget', ()=>'What the customer pays (incl GST) is within their budget, or over it by at most min(₹50,000, 5%) (PD, 15 Oct 2026). The first cut is fitted to it; Fit to budget fits any design the same way: grades down, then loose furniture to suggestions, decor services and optional units, least essential first.', 'the budget is the customer\'s', 'docs/07 and the quote', 'agent', null, null],
    // ---- the baseline every home keeps (PD, 14 Nov 2026: docs/25_baseline_rules.md)
    ['look.floor', 'look', 'must', 'One standard floor', ()=>'Every dry room has the same light marble-look vitrified tile; toilets, utility and balconies small matt anti-skid tiles. No theme or design changes the floor; it mirrors the room only a little.', 'PD, 14 Nov 2026: "We should just pick one standard light marble or tile flooring, and that\'s what should be used throughout all the homes we do"', 'PD, 14 Nov 2026', 'engine', null, null],
    ['look.feature-wall', 'look', 'must', 'Each bedroom\'s feature wall behind its bed', ()=>'Each bedroom has one feature wall, the wall its bed\'s head is against, in a colour of its own (a colour may repeat only in a home of more than four bedrooms): the catalogue\'s wallpaper nearest that colour, a different one in every bedroom, a villa\'s floors too: in the quote in a home of 1,500 sq ft or more (its paint if the budget takes the paper), a suggestion to add in a smaller one; a part of a room with no bed has none.', 'PD, 14 Nov 2026: "the same wallpaper everywhere ... blue paint behind the wallpaper, which again doesn\'t make any sense"; 15 Nov 2026: "Colours can repeat if there are more than four bedrooms ... The wallpaper can be different"', 'PD, 14 and 15 Nov 2026', 'engine', /colour story\'s paint/i, null],
    ['bed.distinct', 'bedroom', 'must', 'A different bed in each bedroom', ()=>'Each bedroom of a home has a bed of its own line: the theme\'s lines first, then any other that fits, before a line repeats; never a carved classic bed in a home that isn\'t classic.', 'PD, 14 Nov 2026: "We\'re still sticking to the same bed ... everywhere"', 'PD, 14 Nov 2026', 'engine', null, /bed/i],
    ['living.centre-front', 'living', 'must', 'The centre table in front of the sofa', ()=>`A centre table stands in front of the sofa, within its width, wherever the floor allows: ${(SR().clear||{}).sofaToTable||1.5} ft from the sofa, the table, then ${(SR().clear||{}).inFrontOfTv||2.5} ft kept in front of the TV unit (a smaller table where the usual one does not fit). Where there is not that space, a side table at the sofa\'s end instead; never a centre table at its side.`, 'PD, 14 Nov 2026: "The centre table is also sitting on the side of the sofa instead of in front of it"; 15 Nov 2026: "see if there\'s space. That\'s what should determine the rule"', 'PD, 14 and 15 Nov 2026', 'engine', /centre table|side table/i, /coffee|centre|side/i],
    ['kitchen.lofts-even', 'kitchen', 'must', 'Lofts on every wall unit or none', ()=>'A kitchen has a loft on every wall unit or on none; the budget takes a kitchen\'s lofts together.', 'PD, 14 Nov 2026: "It should be uniform across kitchens: they either have lofts or have no lofts"', 'PD, 14 Nov 2026', 'engine', /kitchen lofts/i, /loft/i],
    ['kitchen.loft-box', 'kitchen', 'must', 'Lofts are the wall unit\'s box, gripped from below', ()=>'Each kitchen loft is the same box as the wall unit under it (its width, its doors hinged as below), from the wall row\'s top to the ceiling, its open ends closed by its own side: no frame loft, no 118 mm loft side panel, no loft top filler. A loft is opened from below, so its grip is at the bottom edge: a handle at the door\'s bottom on the opening side in a handle kitchen; a Gola or handle-free kitchen\'s loft takes the groove along the bottom or opens on a push latch. Never a handle in the middle or at the top, a long bar or a glass loft.', 'PD, 6 Dec 2026: "Same cabinetry with the doors in a similar manner, right to the top, with minimum filler"; 7 Dec 2026: lofts have handles at the bottom or push to open, "make it a rule"', 'PD, 6 and 7 Dec 2026', 'engine', null, /loft/i],
    ['kitchen.glass-pair', 'kitchen', 'must', 'Two glass wall units', ()=>'Two of a kitchen\'s wall units are in aluminium-framed glass, as a pair, in every home: either side of the chimney, else at the two ends of a wall, else the corners at both ends of the hob\'s wall.', 'PD, 14 Nov 2026: "Just to break the monotony, we should definitely have a couple of wall cabinets above, as with aluminium and glass shutters"; 15 Nov 2026: "the glass pane can go up to a must for any home"', 'PD, 14 and 15 Nov 2026', 'engine', /in glass with aluminium frames/i, /AGS/],
    ['kitchen.essentials', 'kitchen', 'must', 'What every kitchen has', ()=>'Every kitchen has, from its first design: a hob with a chimney over it; a sink; a fridge; one oil pull-out; a gas cylinder unit beside the hob, else in the shutter unit nearest it, never under the sink; tandem drawers under the hob, or a built-in oven there where the customer wants one; two wall units in aluminium-framed glass and the rest in laminate; and a granite counter, never black, that a person can change to quartz at the same price.', 'PD, 12 Dec 2026: "One thing that every kitchen should have by default is: an oil pullout, a hob, a chimney, a refrigerator, a sink, a cylinder unit, tandem drawers under the hob or an integrated oven under the hob, whichever the customer wants, wall cabinets: some wall cabinets in aluminium plus glass shutters, the rest in laminate, the baseline countertop as granite, which can be replaced with quartz"', 'PD, 12 Dec 2026', 'engine', /cylinder unit|oven under the hob|in glass with aluminium frames/i, /G1S|G2S|B1SPO|AGS/],
    ['join.open-ends', 'construction', 'must', 'A side panel at every open end', ()=>'Where a run ends at open floor, a doorway or the open edge between two parts of one room, its end has a side panel, drawn, cut and priced alike; a kitchen run\'s plinth turns back to the wall there.', 'PD, 14 Nov 2026: "the loft has the side panel, but the main wardrobe doesn\'t", "the kitchen base units\' sides don\'t have fillers at the bottom"', 'PD, 14 Nov 2026', 'engine', null, null],
    ['join.flush', 'construction', 'must', 'Nothing stands proud of the fronts', ()=>'Fillers and panels stand in the plane of the fronts beside them, a blind corner\'s filler too.', 'PD, 14 Nov 2026: "the middle fillers ... are actually protruding out instead of aligning with the base units"', 'PD, 14 Nov 2026', 'engine', null, /filler/i],
    // ---- does the home look like one home (PD, 11 Dec 2026: docs/32_anybody.html; checked in js/looks_right.js). Every one a
    //      good-to-have until PD reviews the set ("Let's start with all rules as good-to-haves")
    ['look.no-black', 'look', 'good', 'No black unless asked for', ()=>'No front, wardrobe, kitchen or storage, is black unless the family asked for black.', 'black makes a space smaller (PD, 11 Dec 2026)', 'PD, 11 Dec 2026', 'agent', null, null],
    ['look.no-white', 'look', 'good', 'No white unless asked for', ()=>'No front is white unless the family asked for white.', 'no brief or SpaceCraft design carries white (PD, 15 Oct 2026); a visitor may choose it', 'PD, 15 Oct 2026', 'agent', null, null],
    ['look.one-wood', 'look', 'good', 'One wood to a room', ()=>'A room\'s built-in fronts use one wood at most, paired with plain colours; two woods side by side fight.', 'a wardrobe in oak under lofts in wenge reads as two pieces bought apart', 'PD, 11 Dec 2026 (proposed)', 'agent', null, null],
    ['money.room-share', 'money', 'good', 'Each room near its share', ()=>'The kitchen, the bedrooms and the living room each come to about the share of the budget homes like this one gave it: at least half of it, at most its cap (engine/room_budget.js).', 'a living room at 6% of the budget where homes like it give 15% looks bare next to the rest', 'PD, 6 and 11 Dec 2026', 'agent', null, null],
  ];

  /* ---------------- the Vastu lens: general practice, checked on the plan ---------------- */
  const V='General Vastu practice; not yet confirmed by HomeLane\'s design team';
  const VASTU=[
    ['vastu.entrance', 'Main door in the north, north-east or east', 'the entrance brings light and energy in from the north and east'],
    ['vastu.kitchen', 'Kitchen in the south-east (north-west next best)', 'the south-east is the corner of fire'],
    ['vastu.cook-east', 'The cook faces east at the hob', 'facing the morning sun while cooking'],
    ['vastu.sink-hob', 'Sink and hob not side by side or facing', 'water and fire kept apart'],
    ['vastu.puja', 'Puja in the north-east, facing east or north', 'the north-east is the most sacred corner'],
    ['vastu.master', 'Master bedroom in the south-west', 'the head of the family in the steadiest corner'],
    ['vastu.bed-head', 'Bed head to the south or east', 'sleeping with the head to the north is avoided'],
    ['vastu.toilet', 'No toilet in the north-east', 'the north-east is kept clean and sacred'],
    ['vastu.heavy', 'Wardrobes on south or west walls', 'heavy storage in the south and west'],
    ['vastu.centre', 'The centre of the home kept open', 'the Brahmasthan stays free of walls, toilets and stoves'],
  ];

  const tierName={ must:'must-have', good:'good-to-have' };
  // the tiers PD has confirmed, each with when (every other tier is proposed until he does)
  const CONFIRMED={ 'kitchen.glass-pair':'PD, 15 Nov 2026: "the glass pane can go up to a must for any home"',
    'kitchen.essentials':'PD, 12 Dec 2026: "the kitchen essentials that I described are a must"' };
  const rules=()=>R.map(([id, area, tier, title, says, why, source, enforced, notes, units])=>({ id, area, tier, tierName:tierName[tier], tierConfirmed:!!CONFIRMED[id], tierConfirmedBy:CONFIRMED[id]||null, title, says:says(), why, source, enforced, notes, units }))
    .concat(VASTU.map(([id, title, why])=>({ id, area:'vastu', lens:'vastu', tier:'good', tierName:'good-to-have', tierConfirmed:false, title, says:title+'.', why, source:V, enforced:'agent', notes:null, units:null })));
  const byId=id=>rules().find(r=>r.id===id) || null;
  const plain=r=>({ id:r.id, area:r.area, kind:r.tierName, kind_confirmed_by_PD:false, title:r.title, rule:r.says, why:r.why, source:r.source, applied_by:r.enforced==='engine' ? 'the design engine' : 'you (nothing in the engine applies it)', lens:r.lens });

  /* ---------------- geometry for the Vastu checks ---------------- */
  const SCREEN={ up:0, right:90, down:180, left:270 };                    // where north points on the plan, as a screen angle
  const NAMES=['north','north-east','east','south-east','south','south-west','west','north-west'];
  const compass=(screenDeg, north)=>NAMES[Math.round((((screenDeg-SCREEN[north])%360)+360)%360/45)%8];
  const SIDE_DEG={ T:0, R:90, B:180, L:270 };                              // the wall a unit stands against, as a screen angle
  function homeBox(){ const R=layer.find('.room').filter(r=>r.getAttr('rtype')!=='balcony'); if(!R.length) return null;
    const x0=Math.min(...R.map(r=>r.x())), y0=Math.min(...R.map(r=>r.y())), x1=Math.max(...R.map(r=>r.x()+r.width())), y1=Math.max(...R.map(r=>r.y()+r.height()));
    return { x0, y0, x1, y1, cx:(x0+x1)/2, cy:(y0+y1)/2, w:x1-x0, h:y1-y0 }; }
  // which ninth of the home a point is in, by compass (or 'centre')
  function zoneOf(x, y, B, north){
    const col = x < B.x0+B.w/3 ? -1 : x > B.x1-B.w/3 ? 1 : 0, row = y < B.y0+B.h/3 ? -1 : y > B.y1-B.h/3 ? 1 : 0;
    if(!col && !row) return 'centre';
    return compass((Math.atan2(col, -row)*180/Math.PI+360)%360, north);
  }
  const centreOf=n=>{ const r=n.getClientRect({ relativeTo:layer }); return [r.x+r.width/2, r.y+r.height/2]; };
  const roomCentre=r=>[r.x()+r.width()/2, r.y()+r.height()/2];
  const label=r=>r.getAttr('roomLabel')||'Room';
  const hlRole=g=>((MODULES[g.getAttr('modType')]||{}).hl||{}).role || '';
  const d2=g=>(MODULES[g.getAttr('modType')]||{}).d2 || '';
  // a door with no room on the other side: the way in from outside
  function outsideDoors(){
    const out=[];
    layer.find('.room').forEach(r=>(r.openings||[]).forEach(o=>{
      if(o.getAttr('openType')!=='door' || (o.getAttr('open') && !o.getAttr('passage')) || o.getAttr('slide')) return;   // a door, or an opening with no door
      const s=o.getAttr('side'), at=(s==='T'||s==='B' ? r.x() : r.y())+(o.getAttr('off')||0);
      if(neighborsAll(r).some(nb=>nb.side===s && at>=nb.a-2 && at<=nb.b+2)) return;
      const p = s==='T' ? [at, r.y()] : s==='B' ? [at, r.y()+r.height()] : s==='L' ? [r.x(), at] : [r.x()+r.width(), at];
      out.push({ room:r, at:p }); }));
    return out;
  }
  function vastuCheck(north){
    if(!SCREEN.hasOwnProperty(north)) return { error:'Which way is north on the plan: up, right, down or left?' };
    const B=homeBox(); if(!B) return { error:'No plan yet.' };
    const rooms=layer.find('.room'), mods=layer.find('.modular'), out=[];
    const add=(id, status, detail)=>out.push({ id, title:(VASTU.find(v=>v[0]===id)||[])[1], status, detail });
    const doors=outsideDoors();
    if(!doors.length) add('vastu.entrance', 'n/a', 'No main door on the plan yet.');
    else doors.forEach(d=>{ const z=zoneOf(d.at[0], d.at[1], B, north); add('vastu.entrance', ['north','north-east','east'].includes(z) ? 'ok' : 'not', `The main door (${label(d.room)}) is in the ${z} of the home.`); });
    const K=rooms.filter(r=>r.getAttr('rtype')==='kitchen');
    if(!K.length) add('vastu.kitchen', 'n/a', 'No kitchen on the plan.');
    K.forEach(k=>{ const z=zoneOf(...roomCentre(k), B, north); add('vastu.kitchen', z==='south-east' ? 'ok' : z==='north-west' ? 'second best' : 'not', `${label(k)} is in the ${z} of the home.`); });
    const hobs=mods.filter(g=>/hob/i.test(hlRole(g)) || d2(g)==='hob'), sinks=mods.filter(g=>/sink/i.test(hlRole(g)) || d2(g)==='sink');
    const hob=hobs.find(g=>/hob/i.test(hlRole(g))) || hobs[0], sink=sinks.find(g=>/sink/i.test(hlRole(g))) || sinks[0];
    if(!hob) add('vastu.cook-east', 'n/a', 'No hob placed yet.');
    else { const f=compass(SIDE_DEG[modSide(hob)], north); add('vastu.cook-east', f==='east' ? 'ok' : (f==='north'||f==='north-east') ? 'acceptable' : 'not', `At the hob the cook faces ${f}.`); }
    if(hob && sink){
      const same=roomOf(hob)===roomOf(sink), sh=modSide(hob), ss=modSide(sink), [hx,hy]=centreOf(hob), [sx,sy]=centreOf(sink);
      const gapMm=Math.round((Math.hypot(hx-sx, hy-sy) - (hob.getAttr('wft')+sink.getAttr('wft'))*FT/2)/FT*304.8);
      const facing=same && ((sh==='T'&&ss==='B')||(sh==='B'&&ss==='T')||(sh==='L'&&ss==='R')||(sh==='R'&&ss==='L'));
      add('vastu.sink-hob', facing ? 'not' : (same && sh===ss && gapMm<600) ? 'not' : 'ok', facing ? 'The sink faces the hob across the kitchen.' : same && sh===ss ? `The sink and hob are on one run, ${Math.max(0,gapMm)} mm apart.` : 'The sink and hob are on different walls, not facing.');
    } else add('vastu.sink-hob', 'n/a', 'The sink or hob is not placed yet.');
    const puja=mods.filter(g=>/puja|pooja/i.test(hlRole(g)+' '+((MODULES[g.getAttr('modType')]||{}).n||'')));
    if(!puja.length) add('vastu.puja', 'n/a', 'No puja unit in the design.');
    puja.forEach(p=>{ const z=zoneOf(...centreOf(p), B, north), f=compass(SIDE_DEG[modSide(p)], north);
      add('vastu.puja', z==='north-east' && ['east','north'].includes(f) ? 'ok' : ['north-east','north','east'].includes(z) ? 'acceptable' : 'not', `The puja unit is in the ${z} of the home (${label(roomOf(p)||{getAttr:()=>''})}); praying there you face ${f}.`); });
    const master=rooms.find(r=>r.getAttr('role')==='bed1') || rooms.filter(r=>r.getAttr('rtype')==='bed').sort((a,b)=>b.width()*b.height()-a.width()*a.height())[0];
    if(!master) add('vastu.master', 'n/a', 'No bedroom on the plan.');
    else { const z=zoneOf(...roomCentre(master), B, north); add('vastu.master', z==='south-west' ? 'ok' : ['south','west'].includes(z) ? 'acceptable' : 'not', `${label(master)} (the master) is in the ${z} of the home.`); }
    const beds=layer.find('.sku').filter(n=>/bed/i.test(n.getAttr('skuId')||'') && !/bedside/i.test(n.getAttr('skuId')+' '+(n.getAttr('skuName')||'')));
    if(!beds.length) add('vastu.bed-head', 'n/a', 'No beds placed yet.');
    beds.forEach(b=>{ const h=compass(((Math.round(b.rotation())%360)+360)%360, north), r=roomOf(b);
      add('vastu.bed-head', ['south','east','south-east'].includes(h) ? 'ok' : h==='north' ? 'not' : 'acceptable', `In ${r ? label(r) : 'a room'} the bed's head is to the ${h}.`); });
    const T=rooms.filter(r=>r.getAttr('rtype')==='toilet'), ne=T.filter(t=>zoneOf(...roomCentre(t), B, north)==='north-east');
    add('vastu.toilet', T.length ? (ne.length ? 'not' : 'ok') : 'n/a', T.length ? (ne.length ? `${ne.map(label).join(', ')} ${ne.length>1?'are':'is'} in the north-east.` : 'No toilet is in the north-east.') : 'No toilets on the plan.');
    const W=mods.filter(g=>/^wardrobe/i.test(hlRole(g)));
    if(!W.length) add('vastu.heavy', 'n/a', 'No wardrobes placed yet.');
    else { const off=W.filter(g=>!['south','west','south-west'].includes(compass(SIDE_DEG[modSide(g)], north)));
      add('vastu.heavy', off.length ? 'not' : 'ok', off.length ? `${[...new Set(off.map(g=>label(roomOf(g)||{getAttr:()=>''})))].join(', ')}: wardrobes on a ${[...new Set(off.map(g=>compass(SIDE_DEG[modSide(g)], north)))].join(' or ')} wall.` : 'Every wardrobe is on a south or west wall.'); }
    const mid=rooms.find(r=>B.cx>=r.x() && B.cx<=r.x()+r.width() && B.cy>=r.y() && B.cy<=r.y()+r.height());
    add('vastu.centre', !mid ? 'n/a' : ['toilet','kitchen'].includes(mid.getAttr('rtype')) ? 'not' : 'ok', mid ? `The centre of the home is in ${label(mid)}.` : 'The centre of the home is outside every room.');
    return { north, source:V, checks:out, summary:{ ok:out.filter(c=>c.status==='ok').length, not:out.filter(c=>c.status==='not').length } };
  }

  /* ---------------- the review: the must-haves checked in code, on the design as it stands ---------------- */
  // Measured, not judged: run after every design and change (js/agent_tools.js) and on "check rules". Each issue names
  // its rule, where it is, what is wrong and the fix the rule itself gives. Good-to-have issues the designer agreed to
  // break (SC_HOME.agent.exceptions) are marked agreed.
  // the review, with each piece's room and outline worked out once a review, here and in what it calls (it compares every
  // pair: worked out again each time, one review took 2 s, 1.9 s of it in roomOf: 21 Oct 2026). Nothing moves in a review.
  function review(){
    const ro=window.roomOf; if(typeof ro!=='function') return reviewNow();
    const m=new Map(); window.roomOf=n=>{ let r=m.get(n); if(r===undefined){ r=ro(n); m.set(n, r); } return r; };
    try{ return reviewNow(); } finally{ window.roomOf=ro; }
  }
  function reviewNow(){
    const boxOf=(()=>{ const m=new Map(); return n=>{ let b=m.get(n); if(b===undefined){ b=window.boxOf(n); m.set(n, b); } return b; }; })();
    const R=layer.find('.room'), out=[], lab=r=>(r && r.getAttr('roomLabel'))||'Room';
    if(!R.length) return { must:0, good:0, issues:[], note:'No plan on the canvas.' };
    if(window.SCChat && SCChat._ensureIds) SCChat._ensureIds();          // the ids the edit tools use (m…, f…), named in every issue
    // x: what the design check needs to show and fix it: { ids:[scid...] the pieces, act:'<fix>' a fix js/design_check.js has }
    const issue=(rule, where, what, fix, x)=>{ const r=byId(rule); out.push(Object.assign({ rule, kind:r ? r.tierName : 'must-have', title:r ? r.title : rule, where, what, fix }, x||{})); };
    const ft=v=>Math.round(v/FT*10)/10, T=0.5*FT;
    // a room's parts: the parts of its name; a living or dining room's, every part of its open space (PD, 22 Oct 2026)
    const parts=r=>window.SCSpace ? SCSpace.of(r) : R.filter(x=>lab(x)===lab(r));
    const inParts=(pt, ps)=>ps.some(p=>pt[0]>=p.x()-1 && pt[0]<=p.x()+p.width()+1 && pt[1]>=p.y()-1 && pt[1]<=p.y()+p.height()+1);
    const meta=id=>(META_()[id])||{}, isBed=n=>meta(n.getAttr('skuId')).c==='Beds' || /^(w_bed|hlf_bed)/.test(n.getAttr('skuId')||'');
    const floorSku=n=>(!n.getAttr('prop') || n.getAttr('stair')) && !((n.getAttr('mountFt')||0)>1.5);   // a staircase stands on the floor (js/floors.js)
    const mods=layer.find('.modular'), skus=layer.find('.sku').filter(floorSku), nameOf=n=>n.hasName('modular') ? ((MODULES[n.getAttr('modType')]||{}).n||'unit') : (n.getAttr('skuName')||'piece');
    // every piece wholly inside its room
    mods.concat(skus).forEach(n=>{ const r=roomOf(n), b=boxOf(n); if(!b) return;
      if(!r){ issue('fit.inside', 'outside the rooms', `The ${nameOf(n)} (${n.getAttr('scid')||''}) stands outside every room.`, 'Take it out or move it into a room.', { ids:[n.getAttr('scid')], act:'takeOut' }); return; }
      const tx=Math.min(T, b.w/2), ty=Math.min(T, b.h/2), c=[[b.x+tx,b.y+ty],[b.x+b.w-tx,b.y+ty],[b.x+tx,b.y+b.h-ty],[b.x+b.w-tx,b.y+b.h-ty]];   // a thin filler is checked along its middle
      if(!c.every(p=>inParts(p, parts(r)))) issue('fit.inside', lab(r), `The ${nameOf(n)} (${n.getAttr('scid')||''}, ${ft(b.w)} x ${ft(b.h)} ft) runs past the walls of ${lab(r)} (${ft(r.width())} x ${ft(r.height())} ft).`, 'Take it out, or use a smaller one that fits.', { ids:[n.getAttr('scid')] }); });
    // nothing standing in something else
    const ov=(a,b)=>Math.min(a.x+a.w, b.x+b.w)-Math.max(a.x, b.x)>T && Math.min(a.y+a.h, b.y+b.h)-Math.max(a.y, b.y)>T;
    // (wall cladding and panels are flat on the wall, a door opens past them: counted as standing, the design check cut a TV
    // wall's fluted cladding 2014 mm narrower to keep it out of a door's swing; PD, 15 Nov 2026, Eden Park B3)
    const floorUnits=mods.filter(g=>{ const d=MODULES[g.getAttr('modType')]||{}; return !(d.mountFt||d.baseFt) && !['chimney','hlcurtain'].includes(d.d2) && !/Panel$|^wallPanel|^flutedPanel|^wallTrim|^dado/.test((d.hl||{}).role||''); });   // curtains and blinds hang at their window or door (21 Oct 2026)
    skus.forEach((a,i)=>{ const A=boxOf(a); if(!A) return;
      skus.slice(i+1).forEach(b=>{ const B=boxOf(b); if(B && ov(A,B)) issue('fit.no-clash', lab(roomOf(a)), `The ${nameOf(a)} (${a.getAttr('scid')||''}) and the ${nameOf(b)} (${b.getAttr('scid')||''}) stand in each other.`, 'Move or take out one of them.', { ids:[a.getAttr('scid'), b.getAttr('scid')], act:'clash' }); });
      floorUnits.forEach(g=>{ const B=boxOf(g); if(B && ov(A,B)) issue('fit.no-clash', lab(roomOf(a)), `The ${nameOf(a)} (${a.getAttr('scid')||''}) stands in the ${nameOf(g)} (${g.getAttr('scid')||''}).`, 'Move the piece clear of the unit.', { ids:[a.getAttr('scid'), g.getAttr('scid')], act:'clash' }); }); });
    // units overlapping each other along one wall at the same height (the engine's own measure, as design chat's overlap note)
    const band=g=>{ const d=MODULES[g.getAttr('modType')]||{}, lo=d.mountFt||d.baseFt||0; return [lo, lo+(g.getAttr('hft')||d.heightFt||0)]; };   // (its own height: lit shelves made 300 mm tall, stacked on a feature wall)
    const along=(g, r, sd)=>(sd==='T'||sd==='B') ? g.x()-r.x() : g.y()-r.y(), half=g=>(g.getAttr('wft')||0)*FT/2;
    // cabinets only: lofts and their closing pieces (side panels, top fillers, loft bases) and fillers are made to overlap what they close, and appliances sit in units
    const cabinet=g=>{ const d=MODULES[g.getAttr('modType')]||{}, role=(d.hl||{}).role||''; return !!d.hl && !['hob','sink','chimney','hlcurtain'].includes(d.d2) && !/^loft|^wardrobeLoft|[Ff]iller|^loftSide|^loftBase|^loftTop|Panel$|^wallTrim|^dado/.test(role) && !/loft/i.test(d.n||''); };   // a flat panel (a TV panel, wall panelling) stands behind what is in front of it
    const cabs=mods.filter(cabinet);
    // a unit stands on the wall its back is turned to only when it is near it: a glass partition standing free behind a sofa
    // (24 Oct 2026) is not on the TV wall because it is turned the same way. Units standing free are measured as they stand
    const onWall=(g, r, sd)=>{ const b=boxOf(g); if(!b) return false; const e=0.75*FT;
      return sd==='T' ? b.y-r.y()<=e : sd==='B' ? r.y()+r.height()-(b.y+b.h)<=e : sd==='L' ? b.x-r.x()<=e : r.x()+r.width()-(b.x+b.w)<=e; };
    cabs.forEach((a,i)=>{ const r=roomOf(a); if(!r) return; const sa=modSide(a), [a0,a1]=band(a), ca=along(a, r, sa), aw=onWall(a, r, sa);
      cabs.slice(i+1).forEach(b=>{ if(roomOf(b)!==r) return; const [b0,b1]=band(b); if(!(a0<b1-0.05 && b0<a1-0.05)) return;
        if(!aw || !onWall(b, r, modSide(b))){ const A=boxOf(a), B=boxOf(b);
          if(A && B && ov(A, B)) issue('fit.no-clash', lab(r), `The ${nameOf(a)} (${a.getAttr('scid')||''}) and the ${nameOf(b)} (${b.getAttr('scid')||''}) stand in each other.`, 'Move or take out one of them.', { ids:[a.getAttr('scid'), b.getAttr('scid')], act:'clash' });
          return; }
        if(modSide(b)!==sa) return;
        const cb=along(b, r, sa), over=Math.min(ca+half(a), cb+half(b))-Math.max(ca-half(a), cb-half(b));
        if(over>25*MMPX_()) issue('fit.no-clash', lab(r), `The ${nameOf(a)} (${a.getAttr('scid')||''}) and the ${nameOf(b)} (${b.getAttr('scid')||''}) overlap by ${Math.round(over/FT*304.8)} mm along the same wall.`, 'Make one narrower, move it along the wall, or take one out.', { ids:[a.getAttr('scid'), b.getAttr('scid')], act:'clash' }); }); });
    // beds: only in bedrooms, one to a room; a bedroom must fit a bed
    const beds=skus.filter(isBed), bedOf={};
    beds.forEach(b=>{ const r=roomOf(b); if(!r) return; (bedOf[lab(r)]=bedOf[lab(r)]||[]).push(b);
      if(r.getAttr('rtype')!=='bed') issue('bed.in-bedroom', lab(r), `A bed (${b.getAttr('scid')||''}) is in ${lab(r)}, which is not a bedroom (${r.getAttr('rtype')}).`, 'Take the bed out, or retype the room if it really is a bedroom.', { ids:[b.getAttr('scid')] }); });
    Object.entries(bedOf).forEach(([room, list])=>{ if(list.length>1) issue('bed.one-per-room', room, `${room} has ${list.length} beds.`, 'Keep one, unless the brief asks for twins.', { ids:list.map(b=>b.getAttr('scid')) }); });
    const q=SKUS_().w_bed;
    if(q){ const need=[q.w+2, q.d+2].sort((a,b)=>a-b), seen=new Set();
      // (a room drawn in parts, its parts numbered by v4: "M. Bedroom (2)", is measured by its largest part, once)
      const base=r=>String(lab(r)||'').replace(/\s*\(\d+\)$/, '');
      R.filter(r=>r.getAttr('rtype')==='bed').forEach(r=>{ if(seen.has(base(r))) return; seen.add(base(r));
        const big=R.filter(x=>x.getAttr('rtype')==='bed' && base(x)===base(r)).concat(parts(r)).map(p=>[p.width()/FT, p.height()/FT].sort((a,b)=>a-b)).sort((a,b)=>b[0]*b[1]-a[0]*a[1])[0];
        if(big[0]<need[0] || big[1]<need[1]) issue('plan.bedroom-size', base(r), `${base(r)} is ${big[1].toFixed(1)} x ${big[0].toFixed(1)} ft: too small for a bed (it needs ${need[1].toFixed(1)} x ${need[0].toFixed(1)} ft). It is probably a strip the plan trace misnamed${(bedOf[lab(r)]||[]).length ? ', and a bed has been laid in it' : ''}.`, `Take ${(bedOf[lab(r)]||[]).length ? 'the bed' : 'nothing'} out now; to fix the plan, reopen it and retype the room (passage, store, or part of the room next to it). Reopening clears the design, so ask first.`); }); }
    // door swings and wardrobe fronts, measured on the design as it stands (the engine's notes were made when it designed,
    // and a later change may have fixed or caused them, so they are not used here)
    const inSwing=window.SpaceRules && (SpaceRules.inSwing || SpaceRules._inSwing), SM=SR().small||{};
    const floorPieces=skus.concat(floorUnits);
    if(inSwing) R.forEach(r=>(r.openings||[]).forEach(o=>{ floorPieces.filter(n=>roomOf(n)===r).forEach(n=>{ const b=boxOf(n); if(b && inSwing(b, r, o))
      issue('open.swings', lab(r), `The ${nameOf(n)} (${n.getAttr('scid')||''}) stands in the swing of a door of ${lab(r)}.`, 'Move it clear of the door, or take it out (a bedside first).', { ids:[n.getAttr('scid')], act:'swing' }); }); }));
    // the wardrobes on the floor (not a wardrobe's loft or filler, which open over or beside it: 21 Oct 2026)
    // one finding a piece and a wall of wardrobes, however many units stand there (22 Oct 2026: 02's Bedroom-3 listed the same
    // 2.3 ft three times, once a unit)
    const fronts=new Map();
    mods.filter(g=>{ const d=MODULES[g.getAttr('modType')]||{}, role=(d.hl||{}).role||''; return /^wardrobe/i.test(role) && !/Loft$|Filler$/.test(role) && (d.mountFt||0)<1; }).forEach(g=>{
      const b=boxOf(g), role=((MODULES[g.getAttr('modType')]||{}).hl||{}).role||''; if(!b) return;
      const F=((/sliding/i.test(role) ? SM.slidingFrontFt||2 : SM.hingedFrontFt||2.5)-(SM.fitTolFt||0.125))*FT, sd=modSide(g);
      const z=sd==='T' ? { x:b.x, y:b.y+b.h, w:b.w, h:F } : sd==='B' ? { x:b.x, y:b.y-F, w:b.w, h:F } : sd==='L' ? { x:b.x+b.w, y:b.y, w:F, h:b.h } : { x:b.x-F, y:b.y, w:F, h:b.h };
      skus.filter(n=>roomOf(n)===roomOf(g)).forEach(n=>{ const c=boxOf(n); if(!c) return;
        // in front of at least half a foot of it: a corner grazing the edge of its floor is not in the way (21 Oct 2026)
        const ox=Math.min(z.x+z.w, c.x+c.w)-Math.max(z.x, c.x), oy=Math.min(z.y+z.h, c.y+c.h)-Math.max(z.y, c.y), H=sd==='T'||sd==='B';
        if(!((H ? ox : oy)>0.5*FT && (H ? oy : ox)>2)) return;
        const slide=/sliding/i.test(role), key=n.getAttr('scid')+'|'+sd+'|'+slide, f=fronts.get(key) || { n, room:roomOf(g), slide, gs:[], gap:Infinity, need:F/FT+(SM.fitTolFt||0.125) };
        f.gs.push(g); f.gap=Math.min(f.gap, (F-(H ? oy : ox))/FT); fronts.set(key, f); }); });
    fronts.forEach(({ n, room, slide, gs, gap, need })=>issue('bed.wardrobe-front', lab(room), `The ${nameOf(n)} (${n.getAttr('scid')||''}) is in front of the ${slide ? 'sliding' : 'hinged'} wardrobe${gs.length>1 ? 's' : ''} (${gs.map(g=>g.getAttr('scid')||'').join(', ')}), ${gap.toFixed(1)} ft from ${gs.length>1 ? 'them' : 'it'}: ${slide ? 'sliding' : 'hinged'} shutters need ${need.toFixed(1)} ft to open.`, slide ? 'Move or take out the piece.' : 'Slide the bed along its wall, else make the wardrobe sliding, else take a bedside out.', { ids:[n.getAttr('scid'), ...gs.map(g=>g.getAttr('scid'))], act:'front' }));
    // the floor round each bed (PD, 22 Oct 2026): a wall, a unit or a piece on it (a wardrobe's own front is bed.wardrobe-front),
    // and the way to it from the bedroom door
    if(window.SpaceRules && SpaceRules.bedBlocks) R.filter(r=>r.getAttr('rtype')==='bed').forEach(r=>{
      skus.filter(n=>roomOf(n)===r && typeof isBedSku==='function' && isBedSku(n.getAttr('skuId'))).forEach(bed=>{ const A=SpaceRules.bedAround(), bl=(SpaceRules.bedShort || SpaceRules.bedBlocks)(r, bed), seen=new Set();
        const at=x=>x.way.at==='foot' ? 'at the foot of' : 'beside', ward=n=>n!=='wall' && n.hasName('modular') && /^wardrobe/i.test(((MODULES[n.getAttr('modType')]||{}).hl||{}).role||'');
        bl.filter(x=>!ward(x.by)).forEach(x=>{ const key=x.by==='wall' ? 'wall '+x.way.at : x.by; if(seen.has(key)) return; seen.add(key);
          if(x.by==='wall') issue('bed.around', lab(r), `The ${nameOf(bed)} (${bed.getAttr('scid')||''}) has under ${A} ft of floor ${x.way.at==='foot' ? 'at its foot' : 'along a side'}, to the wall, and no other side or foot clear.`, 'Slide the bed along its wall, make a wardrobe beside it sliding, or choose a smaller bed.', { ids:[bed.getAttr('scid')], act:'bedWays' });
          else issue('bed.around', lab(r), `The ${nameOf(x.by)} (${x.by.getAttr('scid')||''}) stands in the floor ${at(x)} the ${nameOf(bed)}, and no side or foot of it is clear: a bed keeps ${A} ft along one side or its foot.`, 'Move it clear, or take it out.', { ids:[x.by.getAttr('scid'), bed.getAttr('scid')], act:'bedWays' }); });
        if(!bl.length && SpaceRules.bedReached && !SpaceRules.bedReached(r, bed)) issue('bed.around', lab(r), `The way from the door to the ${nameOf(bed)} (${bed.getAttr('scid')||''}) is under ${A} ft somewhere.`, 'Move what stands between the door and the bed.', { ids:[bed.getAttr('scid')], act:'bedWays' });
      }); });
    // walkways, measured now
    const W=window.SpaceRules && SpaceRules.walkLevels ? SpaceRules.walkLevels() : null, C=(SR().clear||{});
    // a path under the minimum is named by the piece that narrows it, one finding for all the places it shuts off (21 Oct
    // 2026: six rooms "blocked" with no reason; one piece by the main door blocked them all), the fix moving or taking out
    // that piece (js/design_check.js); what no one piece narrows is one finding for the optional pieces
    const few=a=>a.length<=3 ? a.join(', ') : `${a.slice(0, 3).join(', ')} and ${a.length-3} more`;
    const low=(W||[]).filter(w=>w.level<2), named=new Set(), lvl={}; low.forEach(w=>lvl[w.to]=w.level);
    const them=ns=>ns.length===1 ? `The ${nameOf(ns[0])} (${ns[0].getAttr('scid')||''})` : ns.map((n, k)=>`${k ? (k===ns.length-1 ? ' and the ' : ', the ') : 'The '}${nameOf(n)} (${n.getAttr('scid')||''})`).join('')+' together';
    (low.length && window.SpaceRules && SpaceRules.blockers ? SpaceRules.blockers() : []).forEach(b=>{ const to=b.to.filter(t=>!named.has(t)); if(!to.length) return; to.forEach(t=>named.add(t)); const ns=b.nodes||[b.node];
      issue('walk.min', lab(roomOf(ns[0])), `${them(ns)} narrow${ns.length>1 ? '' : 's'} the way to ${few(to)} below ${C.minWalkway} ft.`, ns.length>1 ? 'Move them, or take out what is not needed.' : 'Move it, or take it out if it is not needed.', { ids:ns.map(n=>n.getAttr('scid')), act:'clearWay', to }); });
    const rest=low.filter(w=>!named.has(w.to));
    if(rest.length) issue('walk.min', 'the open part of the home', `The way to ${few(rest.map(w=>w.to))} is ${rest.every(w=>w.level===1) ? `tight, ${C.tight} to ${C.minWalkway} ft` : 'blocked'}, and no one piece does it.`, 'Take out optional pieces in the way first (plant, lounge chair, side table, coffee table), else move the pieces narrowing it.', { act:'walkways' });
    (W||[]).forEach(w=>{ if(w.level===2) issue('walk.aim', 'the open part of the home', `The path to ${w.to} is ${C.minWalkway} to ${C.walkway} ft.`, 'Fine to keep with the designer\'s agreement; widen it if a piece can move.'); });
    // the main door and the way in from the foyer, kept clear (PD, 22 Oct 2026): a piece on the floor there, bar the shoe
    // rack beside the door, and the way in narrower than the walkway's aim
    if(window.SpaceRules && SpaceRules.atDoor){
      const role=g=>((MODULES[g.getAttr('modType')]||{}).hl||{}).role||'', flat=g=>{ const d=MODULES[g.getAttr('modType')]||{}; return (d.mountFt||0)>1.5 || ((d.mountFt||0)>0 && /^tv/.test(role(g))) || ['hlcurtain','chimney','hob','sink','hlslab'].includes(d.d2) || /Panel$|^wallTrim|^dado|^shoeRack/.test(role(g)); };   // a wall-hung TV unit keeps the floor clear (21 Oct 2026)
      mods.filter(g=>!flat(g)).concat(skus).filter(n=>SpaceRules.atDoor(n)).forEach(n=>issue('walk.door', lab(roomOf(n)), `The ${nameOf(n)} (${n.getAttr('scid')||''}) stands in front of the main door, or in the way in from the foyer.`, 'Move it clear, or take it out if it is not needed.', { ids:[n.getAttr('scid')], act:'clearDoor' }));
      const way=(W||[]).find(w=>w.to==='the way in'); if(way && way.level<3) issue('walk.door', 'the open part of the home', `The way in from the main door is ${way.level>=2 ? `${C.minWalkway} to ${C.walkway} ft` : way.level===1 ? `tight, ${C.tight} to ${C.minWalkway} ft` : 'blocked'}: it is kept ${C.walkway} ft.`, 'Move what narrows it.');
    }
    // the TV wall (PD, 21 Oct 2026: a Salvis panel added from Add stood on another wall): a TV panel on the TV's wall
    // with the TV within its width, and the TV over its unit
    const SIDE={ 0:'T', 90:'R', 180:'B', 270:'L' }, WALL={ T:'top', B:'bottom', L:'left', R:'right' };
    const sideOf=n=>SIDE[((Math.round(n.rotation())%360)+360)%360], roleOf=g=>((MODULES[g.getAttr('modType')]||{}).hl||{}).role||'', idOf=n=>n.getAttr('scid')||'';
    const isTvPanel=g=>/^tv(Back|Wall)?Panel$/.test(roleOf(g)), isTvUnit=g=>!isTvPanel(g) && /^tv|livingBase|livingTop/.test(roleOf(g));
    const isTv=n=>!n.getAttr('prop') && (meta(n.getAttr('skuId')).c==='TV' || /^tv$|_tv_|^hlf_tv/.test(n.getAttr('skuId')||''));
    const spanOn=(n, r, sd)=>{ const c=along(n, r, sd), w=(n.hasName('modular') ? n.getAttr('wft')||(MODULES[n.getAttr('modType')]||{}).wFt : (SKUS_()[n.getAttr('skuId')]||{}).w)||0; return [c-w*FT/2, c+w*FT/2]; };
    const near=0.25*FT;
    // a TV unit and a TV panel in the home's living room (PD, 21 Oct 2026)
    const LVs=R.filter(r=>r.getAttr('rtype')==='living');
    if(LVs.length && mods.length){ const inLV=f=>mods.some(g=>LVs.includes(roomOf(g)) && f(g));
      if(!inLV(isTvUnit)) issue('living.tv-unit', lab(LVs[0]), 'The living room has no TV unit.', 'Add a TV unit on the longest free wall across from the sofa (wall-hung where the floor is tight).');
      // wall panelling on the TV's wall, behind the TV, is its panel (a brief's Linea panelling on Lakeside's TV wall)
      else if(!inLV(isTvPanel) && !mods.some(g=>{ if(!LVs.includes(roomOf(g)) || !/^(wallPanel|flutedPanel|wallTrim)$/.test(roleOf(g))) return false; const r=roomOf(g), sd=sideOf(g);
        return mods.some(u=>roomOf(u)===r && isTvUnit(u) && sideOf(u)===sd && (()=>{ const [a,b]=spanOn(g, r, sd), c=along(u, r, sd); return c>=a && c<=b; })()); })
        // a feature wall's backdrop against the TV unit, whichever room its thin panels read as (js/living_themes.js feature)
        && !mods.some(g=>roleOf(g)==='wallPanel' && /^fl:/.test(g.getAttr('finish')||'') && mods.some(u=>isTvUnit(u) && sideOf(u)===sideOf(g) && Math.hypot(u.x()-g.x(), u.y()-g.y())<4*FT))){ const u=mods.find(g=>LVs.includes(roomOf(g)) && isTvUnit(g));
        issue('living.tv-unit', lab(roomOf(u)), `The TV on the ${nameOf(u)} (${idOf(u)}) has no panel behind it.`, 'Lay a TV panel behind the TV.', { ids:[idOf(u)], act:'addTvPanel' }); } }
    R.forEach(r=>{
      const tv=layer.find('.sku').find(n=>roomOf(n)===r && isTv(n)), units=mods.filter(g=>roomOf(g)===r && isTvUnit(g)), host=tv || units[0]; if(!host) return;
      const hs=sideOf(host), ha=along(host, r, hs);
      mods.filter(g=>roomOf(g)===r && isTvPanel(g)).forEach(p=>{ const ps=sideOf(p), [a0,a1]=spanOn(p, r, ps);
        if(ps!==hs) issue('tv.panel-wall', lab(r), `The ${nameOf(p)} (${idOf(p)}) is on the ${WALL[ps]} wall of ${lab(r)}; the TV is on the ${WALL[hs]} wall.`, 'Move it behind the TV.', { ids:[idOf(p)], act:'tvPanel' });
        else if(ha<a0-near || ha>a1+near) issue('tv.panel-wall', lab(r), `The ${nameOf(p)} (${idOf(p)}) is on the TV's wall, ${ft(Math.min(Math.abs(ha-a0), Math.abs(ha-a1)))} ft to one side of the TV.`, 'Centre it on the TV.', { ids:[idOf(p)], act:'tvPanel' }); });
      if(tv && units.length){ const ts=sideOf(tv), ta=along(tv, r, ts), on=units.some(u=>{ if(sideOf(u)!==ts) return false; const [u0,u1]=spanOn(u, r, ts); return ta>=u0-near && ta<=u1+near; });
        if(!on) issue('tv.on-unit', lab(r), `The TV (${idOf(tv)}) is not over the ${nameOf(units[0])} (${idOf(units[0])}).`, 'Put the TV on its unit.', { ids:[idOf(tv), idOf(units[0])], act:'tvOnUnit' }); }
    });
    // the living room's limits (PD, 8 Nov 2026; design case 16): one tall glass unit a space, a coffee table with the sofa,
    // no panelling beside the TV panel, the TV on its unit and the floor in front of it clear; kitchen fillers in kitchens
    const GT=window.HL_GLASS_TALL || /^(crockery|crockeryTall1|display)$/, spaces=[];
    R.filter(r=>r.getAttr('rtype')==='living').forEach(r=>{ if(!spaces.some(s=>s.includes(r))) spaces.push(parts(r)); });
    spaces.forEach(ps=>{ const where=lab(ps[0]), inS=n=>ps.includes(roomOf(n));
      const glass=mods.filter(g=>inS(g) && GT.test(roleOf(g)));
      if(glass.length>1) issue('living.one-glass', where, `${where} has ${glass.length} tall glass units: ${glass.map(g=>`the ${nameOf(g)} (${idOf(g)})`).join(', ')}.`, 'Keep one, the crockery unit by the dining; take the other out.', { ids:glass.slice(1).map(idOf) });
      const sofa=skus.find(n=>inS(n) && /sofa|sectional/i.test(n.getAttr('skuId')||''));
      if(sofa && !skus.some(n=>inS(n) && /coffee|side_table/i.test(n.getAttr('skuId')||''))) issue('living.coffee-table', where, `The ${nameOf(sofa)} (${idOf(sofa)}) has no coffee table.`, 'Set a coffee table in front of the sofa, a smaller one where the floor is tight.', { ids:[idOf(sofa)] });
      ps.forEach(r=>['T','B','L','R'].forEach(sd=>{ const on=mods.filter(g=>roomOf(g)===r && sideOf(g)===sd), flat=on.filter(g=>/^(flutedPanel|wallPanel|wallTrim|dado)$/.test(roleOf(g)));
        if(on.some(isTvPanel) && flat.length) issue('living.one-feature-wall', where, `The ${WALL[sd]} wall of ${lab(r)} has its TV panel and ${flat.map(g=>`the ${nameOf(g)} (${idOf(g)})`).join(', ')} beside it.`, 'Take the panelling out: one feature on a wall.', { ids:flat.map(idOf) }); }));
      layer.find('.sku').filter(n=>inS(n) && isTv(n)).forEach(tv=>{ const r=roomOf(tv), ts=sideOf(tv), t=boxOf(tv); if(!t) return;
        const unit=mods.find(u=>roomOf(u)===r && isTvUnit(u) && sideOf(u)===ts && (([u0,u1])=>{ const a=along(tv, r, ts); return a>=u0-near && a<=u1+near; })(spanOn(u, r, ts)));
        if(!unit && (tv.getAttr('mountFt')||0)>0.3) issue('living.tv-front', where, `The TV (${idOf(tv)}) hangs at ${Math.round((tv.getAttr('mountFt')||0)*304.8)} mm with no unit under it.`, 'Put a TV unit under it, or hang it at eye level on its panel.', { ids:[idOf(tv)] });
        const c=unit ? boxOf(unit) : t, k=((SR().clear||{}).inFrontOfTv||2.5)*FT-0.08*FT;
        const z=ts==='T' ? { x:t.x, y:c.y, w:t.w, h:c.h+k } : ts==='B' ? { x:t.x, y:c.y-k, w:t.w, h:c.h+k } : ts==='L' ? { x:c.x, y:t.y, w:c.w+k, h:t.h } : { x:c.x-k, y:t.y, w:c.w+k, h:t.h };
        skus.filter(n=>n!==tv && inS(n) && !isTv(n) && !/^hlx_/.test(n.getAttr('skuId')||'')).forEach(n=>{ const b=boxOf(n);
          if(b && b.x<z.x+z.w && b.x+b.w>z.x && b.y<z.y+z.h && b.y+b.h>z.y) issue('living.tv-front', where, `The ${nameOf(n)} (${idOf(n)}) stands on the floor in front of the TV, within ${(SR().clear||{}).inFrontOfTv||2.5} ft of ${unit ? 'its unit' : 'it'}.`, 'Move it clear of the TV.', { ids:[idOf(n)] }); }); }); });
    mods.filter(g=>/^(kFiller|golaFiller|kWallFiller)$/.test(roleOf(g)) && roomOf(g) && roomOf(g).getAttr('rtype')!=='kitchen')
      .forEach(g=>issue('fit.kitchen-filler', lab(roomOf(g)), `A kitchen filler, the ${nameOf(g)} (${idOf(g)}), stands in ${lab(roomOf(g))}.`, 'Take it out: make the units beside it meet, or leave the gap.', { ids:[idOf(g)] }));
    // a loft over every wardrobe run (PD, 21 Oct 2026: "every wardrobe ... should add loft as default")
    // (a loft: its role starts or ends with loft, as js/hl_reveal.js HL_ORPHANS reads it, not its side panel, base or top filler)
    const isLoft=g=>/^loft|Loft$/.test(roleOf(g)) && !/^loft(Side|Base|Top)/.test(roleOf(g)) && !(MODULES[g.getAttr('modType')]||{}).closureOf;
    if(((window.HL_ROLE||{}).wardrobeLoft||[]).length) R.filter(r=>['bed','dress'].includes(r.getAttr('rtype'))).forEach(r=>{
      const ws=mods.filter(g=>{ const d=MODULES[g.getAttr('modType')]||{}, h=d.hl||{}; return roomOf(g)===r && (window.HL_IS_WARDROBE ? HL_IS_WARDROBE(d) : h.group==='Wardrobe') && !/Loft$|^wardrobeLoft|Panel$|Filler$|^dresser/.test(h.role||'') && (d.mountFt||0)<1; });   // not a dresser
      const bySide={}; ws.forEach(g=>{ const sd=sideOf(g); if(sd) (bySide[sd]=bySide[sd]||[]).push(g); });
      Object.entries(bySide).forEach(([sd, list])=>{
        const runs=list.map(g=>spanOn(g, r, sd)), lofts=mods.filter(g=>roomOf(g)===r && sideOf(g)===sd && (isLoft(g) || /^loftSide/.test(roleOf(g)) || (MODULES[g.getAttr('modType')]||{}).closureOf)).map(g=>spanOn(g, r, sd));   // a loft's side panels are part of its run
        const total=runs.reduce((t,[a,b])=>t+(b-a), 0), covered=runs.reduce((t,[a,b])=>t+lofts.reduce((u,[c,d])=>u+Math.max(0, Math.min(b,d)-Math.max(a,c)), 0), 0);
        if(covered<0.8*total) issue('wardrobe.loft', lab(r), `The wardrobe${list.length>1?'s':''} on the ${WALL[sd]} wall of ${lab(r)} ${covered>0.05*total ? `${list.length>1?'have':'has'} lofts over only part of ${list.length>1?'their':'its'} width` : `${list.length>1?'have':'has'} no loft`}.`, 'Lay lofts over the whole wardrobe run.', { ids:list.map(idOf), act:'lofts', room:lab(r) }); }); });
    // a small bedroom (js/space_rules.js SMALL.bedroom): sliding wardrobes, and no study table (PD, 21 Oct 2026)
    const smallBed=r=>!!(window.SpaceRules && SpaceRules.small && SpaceRules.small.bedroom(r));
    R.filter(r=>r.getAttr('rtype')==='bed' && smallBed(r)).forEach(r=>{
      const hinged=mods.filter(g=>{ const d=MODULES[g.getAttr('modType')]||{}, role=(d.hl||{}).role||''; return roomOf(g)===r && /^wardrobe/.test(role) && !/Sliding|Loft$|Filler$|^wardrobeOpen|^wardrobeDresser|^wardrobeStudy/.test(role) && (d.mountFt||0)<1; });
      // only where a sliding wardrobe fits the wall (js/space_rules.js slidingFor): on a wall too short for the narrowest
      // slider the hinged one stays
      const bySd={}; hinged.forEach(g=>{ const sd=sideOf(g); if(sd) (bySd[sd]=bySd[sd]||[]).push(g); });
      const can=Object.values(bySd).filter(ws=>SpaceRules._slidingFor && SpaceRules._slidingFor(r, ws)).flat();
      if(can.length) issue('bed.sliding-small', lab(r), `${lab(r)} is a small bedroom with hinged wardrobes: sliding ones need less floor.`, 'Make them sliding.', { ids:can.map(idOf), act:'toSliding', room:lab(r) });
      mods.filter(g=>roomOf(g)===r && roleOf(g)==='study').forEach(g=>issue('bed.study-size', lab(r), `${lab(r)} is too small for the ${nameOf(g)} (${idOf(g)}).`, 'Take the study table out (and its chair).', { ids:[idOf(g)], act:'removeStudy' })); });
    // lofts made to the wardrobes below: each wardrobe's ends have a loft joint over them, within 30 mm (lofts.to-units)
    R.filter(r=>['bed','dress'].includes(r.getAttr('rtype'))).forEach(r=>{ const bySide={};
      mods.filter(g=>{ const d=MODULES[g.getAttr('modType')]||{}, h=d.hl||{}; return roomOf(g)===r && (window.HL_IS_WARDROBE ? HL_IS_WARDROBE(d) : h.group==='Wardrobe') && !/Loft$|^wardrobeLoft|Panel$|Filler$|^dresser/.test(h.role||'') && (d.mountFt||0)<1; })
        .forEach(g=>{ const sd=sideOf(g); if(sd) (bySide[sd]=bySide[sd]||[]).push(g); });
      Object.entries(bySide).forEach(([sd, ws])=>{ const lofts=mods.filter(g=>roomOf(g)===r && sideOf(g)===sd && isLoft(g)); if(!lofts.length) return;
        // a wardrobe's end under a loft's side panel is closed by the panel (the loft stops at its inner face, Frame and
        // Shutter Loft CID V3)
        const edges=lofts.flatMap(g=>spanOn(g, r, sd)), tol=30*MMPX_(), panels=mods.filter(g=>roomOf(g)===r && sideOf(g)===sd && (/^loftSide/.test(roleOf(g)) || (MODULES[g.getAttr('modType')]||{}).closureOf)).map(g=>spanOn(g, r, sd));
        const off=ws.filter(g=>spanOn(g, r, sd).some(e=>!edges.some(x=>Math.abs(x-e)<=tol) && !panels.some(([a,b])=>e>=a-tol && e<=b+tol)));
        if(off.length) issue('lofts.to-units', lab(r), `The lofts on the ${WALL[sd]} wall of ${lab(r)} are not made to the wardrobes below: their joints don't line up.`, 'Lay a loft made to each wardrobe.', { ids:off.map(idOf), act:'lofts', room:lab(r) }); }); });
    // no open side but at a wall (js/wardrobe_extend.js openEnds): a wardrobe's or a loft's end with no wall, unit, filler or
    // side panel closing it
    if(window.SCWardrobeExtend && SCWardrobeExtend.openEnds) SCWardrobeExtend.openEnds().forEach(o=>{ const r=roomOf(o.end);
      issue('wardrobe.closed-sides', lab(r), `The ${o.level==='loft' ? 'loft' : 'wardrobe'} ${nameOf(o.end)} (${idOf(o.end)}) in ${lab(r)} has an open side: no wall, unit, filler or side panel closes it.`, o.level==='loft' ? 'Put the loft\'s side panel at its end.' : 'Close it with a filler and the loft\'s side panel over it.', { ids:[idOf(o.end)], act:'closeSides', room:lab(r) }); });
    // nothing floats: a loft with nothing under it, a loft panel with no loft (js/hl_reveal.js HL_ORPHANS)
    if(window.HL_ORPHANS) HL_ORPHANS().forEach(o=>{ const r=roomOf(o.g);
      issue('fit.floating', lab(r), `The ${nameOf(o.g)} (${idOf(o.g)}) is ${o.why}.`, 'Take it out.', { ids:[idOf(o.g)], act:'tidy', room:lab(r) }); });
    // every piece drawn in 3D (PD, 21 Oct 2026: the sofa was missing): no model, or its model failed to load (js/editor.js
    // needModels); one still loading is not counted. Not measured headless, where no model loads
    if(!window.SC_HEADLESS){ const fails=window.SC_MODEL_FAILS||{};
      layer.find('.sku').filter(n=>!n.getAttr('prop')).forEach(n=>{ const id=n.getAttr('skuId'), S=SKUS_()[id]; if(!S || S.proto) return;
        if(!S.lazy || fails[id]) issue('model.3d', lab(roomOf(n)), `The ${nameOf(n)} (${idOf(n)}) is not drawn in 3D: ${S.lazy ? 'its model did not load' : 'it has no model'}.`, 'Replace it with a piece that has a model, or report the model to SKU Creator.', { ids:[idOf(n)] }); }); }
    // every piece in this catalogue release: none discontinued (js/catalogue_sync.js), none the catalogue no longer has
    (window.SCCatalogue && SCCatalogue.blocking ? SCCatalogue.blocking() : []).forEach(b=>
      issue('catalogue.current', 'the design', `${b.count} ${b.name} (${b.code}) ${b.count>1?'are':'is'} discontinued: ${b.reason}.`, 'Replace with a current unit (Replace lists them).', { ids:b.nodes.map(idOf) }));
    const undrawn=window.SC_UNDRAWN ? SC_UNDRAWN.modules.length+SC_UNDRAWN.skus.length : 0;
    if(undrawn) issue('catalogue.current', 'the design', `${undrawn} piece${undrawn>1?'s':''} this home was saved with ${undrawn>1?'are':'is'} not in this catalogue release, so not drawn or priced.`, 'Swap them for current pieces before quoting.');
    // a sink and a hob in every kitchen that has units
    R.filter(r=>r.getAttr('rtype')==='kitchen').forEach(k=>{ const us=mods.filter(g=>roomOf(g)===k), role=g=>((MODULES[g.getAttr('modType')]||{}).hl||{}).role || (MODULES[g.getAttr('modType')]||{}).d2 || '';
      if(!us.length) return; const s=us.some(g=>/sink/i.test(role(g))), h=us.some(g=>/hob/i.test(role(g)));
      if(!s || !h) issue('kitchen.sink-hob', lab(k), `${lab(k)} has no ${!s && !h ? 'sink or hob' : !s ? 'sink' : 'hob'}.`, 'Add it, on a run with room for it.'); });
    // each kitchen loft the wall unit's box, gripped from below (kitchen.loft-box; laid so by js/kitchen_kit.js boxLofts)
    R.filter(r=>r.getAttr('rtype')==='kitchen').forEach(k=>{ const us=mods.filter(g=>roomOf(g)===k), d=g=>MODULES[g.getAttr('modType')]||{}, role=g=>(d(g).hl||{}).role||'';
      const box=g=>!!(window.HL_KITCHEN_LOFT_BOX && HL_KITCHEN_LOFT_BOX(g)), gola=us.some(g=>/^gola/.test(role(g)) && (d(g).hl||{}).group==='Base');
      const frames=us.filter(g=>d(g).toWidth && !d(g).closureOf && /^loft/.test(role(g)) && !/^loft(Side|Base|TopFiller)/.test(role(g)));
      const shut=us.filter(g=>/^loft(Side|TopFiller)/.test(role(g)));
      // a loft box's grip: a plain one-door or two-door wall box or the plain L corner box, the G-profile one in a Gola kitchen (its groove along the bottom)
      const grip=us.filter(g=>box(g) && !(gola ? /^golaWall(Small|Corner)?$/ : /^kWall(Small|Corner)?$/).test(role(g)));   // (the plain L corner box too: a loft over an L corner wall unit is its L, PD 11 Dec 2026)
      if(frames.length) issue('kitchen.loft-box', lab(k), `${lab(k)} has ${frames.length} frame loft${frames.length>1?'s':''} (shutters short of the top, a top filler and side panels), not the wall unit's box.`, 'Open the kitchen: its lofts are laid again as the wall units\' boxes.', { ids:frames.map(idOf) });
      if(shut.length) issue('kitchen.loft-box', lab(k), `${lab(k)} has ${shut.length} loft side panel${shut.length>1?'s':''} or top filler${shut.length>1?'s':''}; a box loft closes itself.`, 'Take them out; the loft boxes run to the ceiling with their own sides.', { ids:shut.map(idOf) });
      if(grip.length) issue('kitchen.loft-box', lab(k), `${grip.length} loft${grip.length>1?'s':''} in ${lab(k)} ${grip.length>1?'are':'is'} not gripped from below (${[...new Set(grip.map(g=>(d(g).hl||{}).code))].join(', ')}): ${gola ? 'a Gola kitchen\'s loft takes the groove along the bottom or a push latch' : 'a loft takes a plain door with its handle at the bottom'}.`, 'Replace it with the plain wall box of its doors.', { ids:grip.map(idOf) }); });
    // what the brief asks for, in the design (the words the engine reads, js/hl_reveal.js planFor)
    const cu=(typeof currentCustomer!=='undefined' && currentCustomer)||null, sg=(cu && cu.signals)||{};
    if(mods.length && cu){
      const words=[...(sg.mustHaves||[]), ...(sg.stylePrefs||[])].join(' ').toLowerCase(), roleN=g=>{ const d=MODULES[g.getAttr('modType')]||{}; return ((d.hl||{}).role||'')+' '+(d.n||''); };
      const hasUnit=re=>mods.some(g=>re.test(roleN(g))), hasSku=re=>layer.find('.sku').some(n=>re.test((n.getAttr('skuId')||'')+' '+(n.getAttr('skuName')||'')));
      // what the budget fit (js/budget_fit.js) left out of this home is not a gap to fill: it is shown as left out for the budget
      const fitted=window.SCBudgetFit && SCBudgetFit.last && SCBudgetFit.last.home===((window.SC_HOME||{}).id||null) ? SCBudgetFit.last : null;
      const cutForBudget=step=>!!(step && fitted && fitted.steps.some(x=>x.what===step));
      [[/pooja|puja/, ()=>hasUnit(/puja|pooja/i), 'a puja unit', 'puja unit'], [/study|desk|wfh|work from home/, ()=>hasUnit(/study|desk/i), 'a study table', 'study units'],
       [/storage/, ()=>hasUnit(/pantry|tall|pullout|pull-out/i), 'tall storage or a pantry in the kitchen', 'kitchen tall units'], [/island/, ()=>hasSku(/island/i), 'a kitchen island'],
       [/slider|sliding|statement wardrobe/, ()=>hasUnit(/sliding/i), 'sliding wardrobes'], [/handleless|no sharp corners/, ()=>hasUnit(/^gola/i), 'a handleless kitchen'],
       [/floating|wall[- ]?hung|wall[- ]?mounted|hanging/, ()=>hasUnit(/hanging|float/i), 'a wall-hung TV unit']]
        .forEach(([ask, ok, what, step])=>{ if(!ask.test(words) || ok()) return;
          if(cutForBudget(step)){ issue('brief.covered', 'the brief', `The brief asks for ${what}; it was left out to fit the budget.`, 'Leave it out unless the designer or customer asks for it back; then say what it adds to the price.'); const i=out[out.length-1]; i.agreed=true; i.budget=true; }
          else issue('brief.covered', 'the brief', `The brief asks for ${what}; the design has none.`, 'Add it where the rules allow, or agree with the designer to leave it out.'); });
      // a piece of the kind they want meets it (21 Oct 2026: each bedroom has its own bed line now, not w_bed)
      const kindOfId=id=>{ const m=meta(id), t=String((m.hl||{}).category||m.c||'')+' '+id; return /bedside|nightstand/i.test(t) ? t : /\bbeds?\b|_bed|bed_/i.test(t) ? 'bed' : /sofa|sectional/i.test(t) ? 'sofa' : /dining/i.test(t) ? 'dining' : id; };
      (sg.wants||[]).forEach(id=>{ if(!layer.find('.sku').some(n=>n.getAttr('skuId')===id || kindOfId(n.getAttr('skuId'))===kindOfId(id))) issue('brief.covered', 'the brief', `The brief asks for ${(SKUS_()[id]||{}).name||id}; it is not in the design.`, 'Add it, or agree to leave it out.'); });
    }
    // does it look like one home (js/looks_right.js; good-to-haves, PD 11 Dec 2026)
    if(window.SCLooksRight) try{ SCLooksRight.check(issue); }catch(e){}
    // within the budget
    // within the budget, or over it by at most min(₹50,000, 5%) (PD, 15 Oct 2026)
    try{ const qt=mods.length ? quoteTotals() : null, b=(typeof currentParams!=='undefined' && currentParams) ? currentParams.budgetPeak : 0, allow=b && window.SCBudgetFit ? SCBudgetFit.allowance(b) : 0;
      if(qt && b && qt.payable>b+allow) issue('money.budget', 'the quote', `The customer pays ₹${Math.round(qt.payable).toLocaleString('en-IN')}, ₹${Math.round(qt.payable-b).toLocaleString('en-IN')} over the ₹${Math.round(b).toLocaleString('en-IN')} budget (it may run over by ₹${Math.round(allow).toLocaleString('en-IN')} at most).`, 'Fit to budget (one call: grades, then loose furniture to suggestions, decor services and optional units); or agree with the designer to go over.'); }catch(e){}
    const ex=((window.SC_HOME||{}).agent||{}).exceptions || [];
    out.forEach(i=>{ if(i.kind==='good-to-have' && ex.some(x=>x.rule===i.rule)) i.agreed=true; });
    return { must:out.filter(i=>i.kind==='must-have').length, good:out.filter(i=>i.kind==='good-to-have' && !i.agreed).length, issues:out };
  }

  /* ---------------- explaining this home's decisions by their rules ---------------- */
  const notes=()=>((window.SpaceRules && SpaceRules.notes()) || window.SPACE_NOTES || []).map(n=>String(n && n.text || n).replace(/<[^>]+>/g, ''));
  const rulesForNote=t=>rules().filter(r=>r.notes && r.notes.test(t));
  const rulesForUnit=g=>{ const def=MODULES[g.getAttr('modType')]||{}, s=[(def.hl||{}).role, def.n, (def.hl||{}).group].join(' ');
    return rules().filter(r=>r.units && r.units.test(s) && !r.lens); };
  // the engine keeps the bedroom-size rule (v4, 15 Oct 2026): placeBed (js/editor.js) lays no bed in a room too small for the
  // smallest bed with 2 ft beside it and at its foot, and notes why. v3's code calls placeBed by name, so wrapping it here is enough.
  if(typeof window.placeBed==='function'){
    const _placeBed=window.placeBed;
    window.placeBed=function(room){
      const b=SKUS_().w_bed;
      if(room && b){ const need=[b.w+2, b.d+2].sort((x,y)=>x-y), has=[room.width()/FT, room.height()/FT].sort((x,y)=>x-y);
        if(has[0]<need[0] || has[1]<need[1]){
          if(window.SpaceRules && SpaceRules.note) SpaceRules.note(`${room.getAttr('roomLabel')||'A bedroom'}: no bed: at ${has[1].toFixed(1)} x ${has[0].toFixed(1)} ft it is too small for one (it needs ${need[1].toFixed(1)} x ${need[0].toFixed(1)} ft). Check the room's type on the plan.`);
          return null; } }
      return _placeBed.apply(this, arguments);
    };
  }
  window.SCRules={ all:rules, get:byId, plain, notes, rulesForNote, rulesForUnit, vastuCheck, review, vastuRules:()=>rules().filter(r=>r.lens==='vastu'), zoneOf, homeBox };
})();
