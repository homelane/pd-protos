# Drawn TV wall panels: the plan (11 Dec 2026)

PD: "TV units where there are beaded panels, like curved panels and curved beads ... We need to be able to create the ability to freehand create those kinds of things in spacecraft V3."

Status: PD decided on 11 Dec 2026 (below); built on 11 Dec 2026 as `js/panel_draw.js` (drawing, pricing, save, quote) and `js/panel3d.js` (3D). Not yet carried by Send, the BOM, the cut list or the 2D drawings (PD's scope).

## What v3 has today
- Fixed catalogue panels, placed as units: WP-BEADED-PANEL-COVE (beaded, cove lit, 900 to 3600 wide, 900 to 3000 high), E3-FLUTED-PANELLING (fluted, 125 mm steps), WP-VP-SQ (a plain panel to 1200 x 2100), WP-BEADED-DADO-DUCO (beaded dado in PU), and the preset PRE-TVWALL-BEADED-2600.
- The looks' TV wall (`js/style3d.js` tvWall): a built-in wall composed in 3D, with parts made to order priced from the nearest catalogue unit and said to be an estimate. A preview only: the quote keeps the design's.
- Nothing lets a designer draw a shape: an arch, a half round, a curved band of beads.

## 1. How the designer draws
- **On the wall's elevation.** Select a room, then **Draw panels** on the room's panel (or right-click a wall). The wall opens flat, at true scale: its length and ceiling height, doors and windows, and every unit, TV and light on it, drawn as outlines.
- **The tools:**
  - Rectangle (with a corner radius, 0 for square).
  - Line: a closed outline of straight sides, point by point.
  - Arc: any side of a line turned into an arc by dragging its middle.
  - Arch: a rectangle with a round top (half round or a flatter segment).
  - Half round: a semicircle on a base line (the classic one behind a TV).
  - Circle and ring.
- **Snapping:** to the TV's edges and centre line, the units' tops, ends and centres, the wall's ends, floor, skirting and ceiling, other panels' edges, and a 10 mm grid. A red guide shows what it snapped to.
- **Sizes typed:** every outline shows its width, height and radius; click one to type a number, as the plan's room sizes work.
- **Edit after:** drag points and arc handles, move, copy, mirror about the TV's centre line, delete, undo.

## 2. The fills
- **Plain:** a flat board in a shade.
- **Vertical beads:** half-round beads side by side (default 20 mm wide, 25 mm apart, so a 5 mm reveal), cut to the outline.
- **Flutes:** grooves into the board (default 30 mm wide at 38 mm, as E3's).
- **Curved beads:** beads that follow the outline, ring inside ring (the curved TV walls on Pinterest), at the same pitch.
- **Horizontal beads:** for a band or a dado.
- **The edge:** a cove light along any edges the designer picks (a warm strip in a recess, lit in 3D), and an optional frame in a metal or a shade.
- **Materials:** the board and beads each take a catalogue shade from the finish library (laminate, PU, veneer, as the units do), so beads can match or contrast. No white as a default (baseline rules).
- **Depth:** the panel stands off the wall by its build (a plain board 18 mm, a beaded panel 45 to 70 mm with its frame, as WP-BEADED-PANEL-COVE is 70 mm). Several panels may overlap: the later one stands in front.

## 3. How it is drawn
- **3D, for real:** each board is the outline extruded to its thickness; each bead a real half-round solid cut at the outline's edge; flutes real grooves; curved beads real tubes along the offset outlines; the cove a lit strip that throws light on the wall. In the live 3D view, so the walk and photos show it.
- **2D plan:** a thin band on the wall where panels stand, as a wall unit shows, with its name on hover.
- **The elevation:** fully, with the beads drawn.
- **Drawings sheets (`js/drawings.js`):** later, a step of its own.

## 4. How it is saved
- In the design, beside the units: `design.panels`, one entry a panel: its room and wall, its outline (straight and arc segments, in mm on the wall's face), its fill and pitch, its shades, its depth, its lit edges, and its price with the basis and the release it was priced on.
- A saved design keeps the price a panel was drawn at (kept prices rule); a panel changed is priced on today's release.
- Design options carry their own panels; a practice home saves them like any other home.

## 5. How it is priced: made to order, an estimate
No catalogue item is made at a drawn shape, so each panel is **made to order and estimated**. The quote says so on its line ("Made to order, estimated: 3.2 sq m of beads at the beaded panel's rate"), never as a catalogue price, and never with a code.

**Proposed basis: the panel's area times the rate of the catalogue item it is closest to, at that item's built size (V2's list prices, release on screen):**

| Fill | Rate from | Its price at built size | Rate |
|---|---|---|---|
| Vertical or horizontal beads, laminate | WP-BEADED-PANEL-COVE, its price per extra width at 2300 high | ₹… at 2600 x 2300 | about ₹… a sq m (₹… a sq ft) |
| Beads in PU or duco | WP-BEADED-DADO-DUCO | ₹… at 1200 x 1050 | about ₹… a sq m |
| Flutes | E3-FLUTED-PANELLING | ₹… at 1250 x 2440 | about ₹… a sq m |
| Plain board | WP-VP-SQ | ₹… at 900 x 2100 | about ₹… a sq m |
| Curved beads | the bead rate times 1.5 (PD, 11 Dec 2026: bent and hand fitted) | | about ₹… a sq m |
| Cove light | the beaded panel's LED profile line, at its price | 6.69 m in its build | about ₹… a metre |

- **Area:** the board a shape is cut from (its bounding rectangle), so an arch or a half round pays for its offcut. The alternative is the shape's own area plus 15% wastage.
- **Class:** woodwork, so it takes the woodwork discount band and counts in the budget's woodwork, as the catalogue panels do. The margin is the catalogue items' own, since the rates are their list prices.
- **Never:** a catalogue price on screen, a code on the customer's quote, or a change to the catalogue. A drawn shape that sells often can be proposed to SKU Creator V2 as a new item; that proposal and its approval are the category team's and PD's.

## 6. What it touches
- **New files:** `js/panel_draw.js` (the elevation, tools, store, price) and `js/panel3d.js` (the 3D geometry), each one script tag in `editor.html`.
- **Small hooks in shared files:**
  - `js/homes.js`: save and open `design.panels`;
  - `js/editor.js`: the panels' estimate lines in the quote's totals and its room list;
  - the room panel's **Draw panels** button.
- **Not changed:** `js/style3d.js` (another session's), SKU Creator V2, the deployed build (off under `window.SC_DEPLOY`), v4 for visitors' bake.
- **The headless engine** (`engine/canvas.cjs`) loads the price part, so AICore and the website price a home with drawn panels as the canvas does.
- **Later, each a step of its own:**
  - Send into Homebook and production with the panels as estimated lines;
  - the BOM and cut list;
  - the drawings sheets.

## PD's decisions (11 Dec 2026)
1. **Basis:** the panel's area times the nearest catalogue item's rate, as in the table.
2. **Area:** the board a shape is cut from (its bounding rectangle).
3. **Curved beads:** 1.5 times the bead rate.
4. **First build:** draw, fill, 3D, saving, and the estimate in the quote. Send, the BOM and cut list, and the drawings sheets come after, each a step of its own.
