# 23. Homes on two floors, and the staircase

PD, 2 Nov 2026: "We also need to be able to add a staircase as a prop so that we can do two-level floor plans seamlessly, along with cutouts on the above floor." He chose for v3 to hold the floors (not v4 for visitors alone), and three shapes: straight, L with a landing, U (dog-leg).

## What a designer does

1. **Ground floor.** Design it as any home.
2. **Staircase.** Place one: Add, Props, Staircase (straight, L-shaped or U-shaped). It stands on the floor, never on a piece, sized to this home's floor height. Drag it to its wall, rotate it as any piece, and flip which way it climbs with **Stairs: climb right ⇄** in the floor bar.
3. **Floor above.** **+ Floor above** in the floor bar (top left of the canvas) opens an empty first floor with the ground floor's rooms as a dashed outline to draw over. Draw its rooms (Room) or trace its plan (Plan). The opening over the stairs is already there: hatched, labelled *Open to below (stairs)*, a guard rail on its open edges.
4. **Switching floors.** Click a floor in the bar. One floor is on the canvas at a time, so every tool, rule and design step works as on a home of one floor.
5. **Removing a floor.** The top floor can go: ⋯, then *Delete First floor?*.

## How it works (`js/floors.js`)

**Floors.** A floor's nodes are parked (taken off the layer, kept as they are) while another floor is on the canvas. Each floor keeps its own plan status, space notes, add-backs and undrawn items. Undo starts again on each switch (`sc:floor`).

**Save** (`js/homes.js`):

- `snapshot()` captures each floor in turn.
- The ground floor stays in `plan` and `design`, where a home of one floor keeps them, so every reader of a saved home still works.
- The floors above go in `floors: [{ level, name, plan, design, notes }]`, with `floorActive`.
- The summary counts every floor (`floors`, rooms, sq ft, units).

**Opening.** `SCFloors.load` rebuilds each floor above the ground floor. The kept prices and room layouts are then seeded from every floor's design together. A new plan laid, a clean start or another home goes back to one floor.

**Price.** The whole home's: `quoteTotals` puts every floor's units and pieces on the layer for the one synchronous reading, so a home on two floors has one blended discount and one design fee, as a home of one floor does. The side panel's counts are the floor on the canvas, and a line under them says so.

**The staircase.**

- *What it is.* A SKU Creator prop (`stair.prop@1`, codes PROP-STAIR-STRAIGHT, -L, -U). The catalogue sends its layout at every floor-to-floor height from 2700 to 3600 mm in 50 mm steps (`hl.stair.variants`): each tread and landing, the balustrade panels, the cutout the floor above takes, and that cutout's edges (against the wall, open, or where you step off).
- *Which layout.* v3 uses the one nearest its floor-to-floor height: wall 9 ft plus a 0.5 ft slab, 2900 mm. That is 16 risers of 181.3 mm, two flights of 8; a dog-leg is 2650 x 1900 mm.
- *As a placed piece.* It is a prop (no price, out of the quote, the BOM and Send), drawn as plans draw a stair (treads, landing, a walking line with UP). It keeps others out: `furnitureKeepouts()`, the design check, `rules.js` and `rules_complete.js` count it as standing on the floor.
- *Its numbers* (SKU Creator `STAIR_SPEC`, NBC 2016 Part 4 as secondary sources give them, assumed until checked against the code text):
  - riser at most 190 mm;
  - tread at least 250 mm;
  - width at least 900 mm;
  - headroom 2200 mm, the stricter of 2100 and 2200;
  - at most 12 risers a flight, so a straight stair has a landing halfway at a home's floor height.

**The cutout.**

- *On the canvas.* On the floor above, the opening is drawn from the staircase on the floor below (its position, rotation and climb). The slab is kept only where there is headroom over the steps: over the first three treads at 2900 mm.
- *As a keep-out.* The opening is one: nothing is placed there.
- *Plan checks.* The floor's way in is its stairs: an upper floor needs no main door, and every room must be reached from the stairs. The kitchen and living room warnings are the ground floor's only.

**3D.**

- *The stack.* Viewing an upper floor, the floors below are built in turn and stand under it, one floor height (9.5 ft) each, lined up on the plan.
- *The staircase.* Drawn from its steps at the home's floor height, not its model, with glass balustrades.
- *The opening.* The floor above's slab is split around it, and a glass guard rail stands on its open edges.

**v4 for visitors** (2 Nov 2026) uses this staircase for its villas: `prototype-4/external/server/stairs.mjs` places it in the stair hall, the design engine keeps everything else off it, and v3 draws each floor above over it, slab cut and railed (`prototype-4/external/README.md`).

## Not yet (the next steps)

- **Lock, BOM, cut list and Send.** They still go floor by floor, so a home on more than one floor can't be locked yet: the lock says so.
- **Walk through.** It goes one floor at a time. You can't climb the stairs in the walk, and the walk's ceiling over the stairs below isn't cut yet.
- **Design reveal and the budget fit.** They work on the floor on the canvas against the whole budget; a budget split between floors (as v4 for visitors does) is to come.
- **Drawings, the options' alternatives, AICore and design sync.** They read the ground floor.

Tested in a throwaway copy, 2 Nov 2026, on the 1 BHK 640 test plan:

- **The home:** a U staircase in the living room, a first floor of three rooms (stair hall, bedroom, family lounge) with a king bed.
- **Price:** the whole home's price rose by the bed.
- **Checks:** "Stairs up to this floor, and a way into every room".
- **3D:** the stair-hall slab is cut into six pieces around the opening; the staircase stands 9.5 ft below; five guard rails on the five open edges.
- **Save and open:** the home came back on the floor it was left on, with its price.
- **Floor bar:** flipping the climb moved the opening; the lock refused; deleting the floor went back to one floor and the price.
