# 26. Kitchen rules

PD, 6 Dec 2026: the rules every kitchen SpaceCraft lays follows, and the experience around them. A designer selects the
kitchen, sees more layouts, selects a unit and changes it in one or two clicks; the AI lays the first version.

The numbers are SKU Creator V2's (`packages/geometry/src/rules/spacecraft.ts`, `KITCHEN_RULES`, register entry
`sc.kitchen.v3`), sent in the catalogue as `HL_CATALOGUE.rules.kitchen`. Change a number there, not here or in the canvas.

Status says what the canvas does today: **built** (the code does it), **partly** or **planned**.

## Sizes

| Rule | Status |
|---|---|
| Every unit at a standard size, the size it is built at | planned |
| Except a shutter unit: any width in its own range, in 10 mm steps (kitchen only; elsewhere V2's 5 mm steps hold) | planned |
| No unit outside its own minimum and maximum size | planned |
| A filler at most 50 mm (`kitchenFillerMaxMm`); a wider gap is taken by stretching a shutter unit | built (`js/kitchen_kit.js`, `js/rules_complete.js`) |

## What stands where

| Rule | Status |
|---|---|
| Work triangle: sink, hob and fridge, each side 1.2 to 2.7 m, the three at most 7.9 m, no tall unit or doorway across it | planned (today only the sink and hob are kept apart, `kitchen.sink-hob`) |
| Sink at a window if there is one; hob on a solid wall | built (`js/hl_reveal.js`) |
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
