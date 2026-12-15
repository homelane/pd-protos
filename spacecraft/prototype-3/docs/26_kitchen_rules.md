# 26. Kitchen rules

PD, 6 Dec 2026: the rules every kitchen SpaceCraft lays follows, and the experience around them. A designer selects the
kitchen, sees more layouts, selects a unit and changes it in one or two clicks; the AI lays the first version.

The numbers are SKU Creator V2's (`packages/geometry/src/rules/spacecraft.ts`, `KITCHEN_RULES`, register entry
`sc.kitchen.v3`), sent in the catalogue as `HL_CATALOGUE.rules.kitchen`. Change a number there, not here or in the canvas.

Status says what the canvas does today: **built** (the code does it), **partly** or **planned**.

## Sizes

| Rule | Status |
|---|---|
| Every unit at a standard size, the size it is built at | partly: since 11 Dec 2026 the dearer units (drawers, pull-outs, baskets, the hob's drawer unit) stay at standard widths when a run is laid and its fillers closed (`js/hl_reveal.js` SC_SIZE_RULE and stretch, `js/kitchen_kit.js` fillers); PD: "standard sizes for the more expensive units ... the pullouts, the tandem drawers, and some of those more expensive accessories". A drawer unit's standard widths are V3's usual ones (450, 500, 600, 700, 800, 900), pull-outs 150, 200, 300, baskets 450, 600 |
| Except a shutter unit: any width in its own range, in 10 mm steps (kitchen only; elsewhere V2's 5 mm steps hold) | partly: shutter units take what a run leaves, on their SKU's own steps (5 mm), not yet 10 |
| No unit outside its own minimum and maximum size | planned |
| A filler at most 50 mm (`kitchenFillerMaxMm`); a wider gap is taken by stretching a shutter unit | built (`js/kitchen_kit.js`, `js/rules_complete.js`) |

## What stands where

| Rule | Status |
|---|---|
| Work triangle: sink, hob and fridge, each side 1.2 to 2.7 m, the three at most 7.9 m, no tall unit or doorway across it | planned (today only the sink and hob are kept apart, `kitchen.sink-hob`) |
| Sink at a window if there is one; hob on a solid wall | built (`js/hl_reveal.js`) |
| The tall pieces together (PD, 11 Dec 2026: "very, very important"): the fridge beside the tall units (oven tower, pantry, slim pull-out), one bank at one run end, so the counter, wall units and lofts run unbroken past it. Ranked after the sink at the window and the hob on solid wall, before the base run and the corners. Where no run end takes them side by side, they stand apart and the design says why. The same walls with the fridge kept apart are always the kitchen's second layout | built (`js/hl_reveal.js` `together`, `joinFridge`; `js/room_layouts.js` choice `tall:'apart'`) |
| Tall units only in a kitchen with the budget and the walls for them (PD, 12 Dec 2026: "have tall units in kitchens which are individually over, let's say, 6 lakh in budget, but also sizing the kitchen is more than perimeter"): the kitchen's own share of the budget over ₹6L (from the room budget model) and its walls at least 40 ft around; otherwise no tall unit, said in the design's notes; a brief asking for a pantry keeps one. Numbers in SKU Creator (`KITCHEN_RULES.tallFrom`, the 40 ft Claude's first pick, to tune) | built (`js/hl_reveal.js` `tallFits`) |
| A compact kitchen (PD, 12 Dec 2026, his 9 x 9 ft kitchen: "This is a small kitchen and doesn't need a tall unit ... Small homes don't have so much space to leave"): under 100 sq ft of floor; the fridge alone at the run end nearest the way in, on the wall that is or turns into the sink's; 2.5 ft clear at doors and openings and 2.25 ft between run ends facing across a corner (3 ft each elsewhere); the corner unit beside the fridge counts as a small L counter, not a dead corner; run ends with a door or passage in the corner between them keep no gap of their own (the doorway's landing keeps the way); a free wall takes a single unit (450 mm, two elsewhere); the hob keeps 300 mm from a doorway's end of its run (NKBA: 9 in one side, 15 in the other; 450 elsewhere). PD, 12 Dec 2026, with his own sketch of the 9 x 9: "the kitchen needs to have coverage of this kind more uniformly"; it now runs on all four walls. Numbers in SKU Creator (`KITCHEN_RULES.compact`, Claude's first picks, to tune) | built (`js/hl_reveal.js` `compactK`) |
| Placing by hand (PD, 12 Dec 2026: "our entire set of units should just be the base unit, the fundamental piece ... for the corner, L corner, it's just about placing that piece and then figuring it out afterwards"; manual and AI equally easy): the furniture tab opens on the selected room's folder and lists the kitchen kit's boxes (base, sink, hob, pull-out, L corner, blind corners; wall and tall boxes in theirs), each placed with the front homes chose most on it, in the kitchen's opening, its front then picked on the unit; every made unit one click away. A box goes on a wall turned to face the room, in the free stretch nearest where it is dropped, never on another unit; a corner box into a free corner (a blind corner at the end on its blind side); widening a unit pushes the units beside it along the wall when there is room past them | built (`js/finder.js` boxes, `js/editor.js` `seatModule`, `js/unit_tools.js` `chainOf`) |
| Every three walls of four tried when the kitchen can't hold the sink, hob and fridge on all four (the 9 x 9 kitchen: only the wall with least run was dropped before) | built |
| Under the hob: a 3-drawer unit (tandem) or a built-in oven unit | partly (the hob drawer unit only) |
| On one side of the hob: an oil and masala pull-out, 150 or 200 mm | built (200 mm) |
| A gas cylinder unit beside the hob or in the corner: no back panel, the skirting removable | planned |
| Sink unit on shutters, no bottom or back, open for the bin, RO and pipes | planned (V2 has the no-bottom, no-back sink units; the planner doesn't pick them) |
| Each corner one corner unit: standard, L or long, as the catalogue makes them | partly (L, then blind corners; no long corner in V2) |
| The rest drawer units and base units | built |

## One box, changeable fronts

A kitchen base unit is one box module with a front module on it. The fronts: one drawer, two drawers, three drawers,
a drawer and a shutter, one shutter, two shutters. Units the catalogue doesn't make are not added as modules of their
own. Each box and front is priced by Nucleus's own front formulas (V2's bill). The BOM works out the final parts and the
drilling pattern from what was chosen. Status: partly. The facade swaps on the same box (`js/kitchen_kit.js`, the kit's Replace), but each facade is still a whole catalogue unit; box and front modules priced by Nucleus's formulas are planned.

## Carcass first, facade on it

PD, 13 Dec 2026: "If I have laid out a certain carcase structure, all the changes I do must be within that structure. The
facade change on the same carcase needs to happen. To change carcase is a separate flow."

- **A facade change keeps the carcass.** Drawers to shutters, two shutters to one, a plain door to glass: the new unit is
  the same kind (base for base, wall for wall, tall for tall, wardrobe for wardrobe) at exactly the carcass's width. A
  facade not made at that width is not offered. The design chat's `swap_module` refuses anything else (`js/chat.js`), and
  the canvas's Replace list and the kitchen's facade panel list another width as "Another carcass" and refuse it
  (`js/unit_tools.js` alternates).
- **Changing a carcass's size is its own flow, one carcass at a time.** Nothing is pushed along. To turn a 400 and a 600
  side by side into 500 and 500: shrink the 600 to 500 first (the space it frees on the 400's side), then widen the 400
  into it. Each step is checked after the one before; a widening with no free space beside it is refused with "shrink the
  unit beside it first". The design chat's `resize_unit` (`js/chat.js`) and the width field on the canvas
  (`js/unit_tools.js` setWidth, which used to push the units beside it along) both work this way. A shrink between two
  units frees its space beside the one that can be made that much wider (a pull-out made only at 150 or 300 can't).
- **The fillers are worked out again after every change of size** (PD, 13 Dec 2026: "if I'm changing the width of any of
  the items, the filler should readjust after it has done my work. Every time I change any dimension, width, the pull,
  anything, the filler analysis should run again and make sure it's consumed exactly as required"). After a width typed
  on the canvas, a resize from the design chat or a pull of a unit's handle, the kitchen row it stands in is laid end to
  end again (`js/kitchen_kit.js` HL_KITCHEN_BEFORE and HL_KITCHEN_REFILL): a gap that stood there before (a deliberate one)
  stays, a gap the change left closes, and the hob, sink or chimney goes with the unit it sits on. At each end of the row
  that meets a wall, a corner unit or a tall unit, the filler goes back to its own width (50 mm). Space a narrowing freed
  goes to the far end, where the unit beside the filler (never the one just sized, unless it is the only one) is made
  wider to take it, so the filler stays 50 mm; at an end that had no filler, that unit grows into the space and no filler
  is added. A widening may take the filler's space too, nearest end first (a filler may come down under 50 mm or go). An
  end at a door, its swing or nothing stays open: the row just closes up towards its walls. The counter and skirting
  follow the row's ends; the lofts are made to the boxes under them again. Tested on PD's test home (13 Dec 2026): a 450
  drawer unit made 400 left its 50 mm to the far wall's filler, the 475 unit beside it made 525, the filler back at 50;
  a wall unit made 600 from 650, the unit at the corner end grew 528 to 575 with no filler added.
  **A filler stays 50 mm; 100 mm at the very most** (PD, 13 Dec 2026: "Stop at 50 mm. If you need to and you have an
  exceptional case, then call it out to the human in the loop, and then increase above 50, but nothing goes above 100 at
  most"). A widening may take a filler's space only down to 50 mm, and is refused past that, saying the fillers are at
  their 50 mm. A filler over 50 mm, where the units beside it can't be made wider, stays as an exception said in the
  change's note for the person to check; one that would pass 100 mm is not made: the unit just sized takes the rest back
  on its own steps (a 500 unit asked to 400 is made 455 and the filler 95, said as such). `KITCHEN_RULES.fillerHardMaxMm`
  (100) is the ceiling.
- **No bare counter beside a corner unit** (13 Dec 2026, the release gate: Lakeside, 375 mm between a 1150 blind corner
  unit and the fridge, too narrow for the narrowest base unit and too wide for a filler). A corner unit made to measure
  (a blind corner unit, 950 to 1200 mm) takes such a gap where its range allows; otherwise it is made narrower so the
  kit's narrowest unit fits beside it, the end filler kept (`js/hl_reveal.js` madeToRun). The design check measures
  each counter on its own: a wall with two counters (the fridge or a door between them) is not one counter over a gap.
- **Why:** a swap that laid a wider unit around the old one's centre overlapped its neighbours (PD's kitchen, 13 Dec 2026:
  a pull-out inside a shutter unit, two shutter units 325 mm into each other, the doors clashing when opened).

## By budget

| | Lean | Mid | Premium |
|---|---|---|---|
| Budget | under ₹10L (assumed) | ₹10L to ₹15L | ₹15L and more (the Gola kit's line) |
| Base units | shutters | mixed | mostly drawers |
| Drawer channels | telescopic | telescopic, soft-close | soft-close |
| Wall units | shutters | shutters | a pair in aluminium-framed glass: plain, tinted or fluted |
| Tall units | none | none | in a large kitchen, an appliance tower or a storage tall unit |

Status: planned (today a budget changes boards and laminates, and the handle or Gola kit, not drawers or glass).

The kitchen's own budget is no longer a fixed share of every home: since 6 Dec 2026 it is the share homes like this one gave their
kitchen (scope, BHK, city, size, budget, and the plan's run), within 5 points of it: `docs/27_room_budgets.html`,
`engine/room_budget.js`. The tier lines above are to be read against that kitchen budget at the plan's size (PD to confirm).

## One choice for the whole kitchen

The handle type (handle, G profile, Gola), the channel type and the hinge type are the same across a kitchen. Changing
one on a unit asks: "Use this for the whole kitchen?" Status: partly (the planner picks one kit per kitchen; the canvas
doesn't ask on a change).

## The experience

1. The AI lays the first kitchen by these rules. **Partly.**
2. Select the kitchen: it becomes the main view, its run laid out, its options beside it. **Planned.**
3. More layouts: one wall, L, U, parallel, G, each with its price difference and colours (`js/room_layouts.js`). **Built.**
4. Select a unit: front buttons change it in one click. **Planned** (Replace lists alternates today, `js/unit_tools.js`).
5. The whole-kitchen question for handles, channels and hinges. **Planned.**
