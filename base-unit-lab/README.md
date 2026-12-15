# Base Unit Lab Alterego

The standard kitchen base unit alone, in high-definition 3D, and whether one box with a set of rules can make every
configuration the business sells on it (PD, 4 Dec 2026: "build a standalone 3D view application for just one module: the
kitchen base unit ... make it high-definition so we can see that the side laminate is 16 mm and the back is 6 mm ...
how many variations will we need of side panel drill patterns, cut patterns ... I need to evaluate if just having that one
single base unit structure, with a set of rules, allows us to have the complete configuration that we need for our
business").

127.0.0.1:5290, this Mac only. It reads Project Atom (Catalogue Consolidation) and Module Analytics read-only, and writes
only its own `.data/`.

## Run

```
npm run catalogue    # what the business uses of the box, from Atom and Module Analytics, into .data/catalogue.json
npm start            # http://127.0.0.1:5290
npm run analyse      # the answer in the terminal, and .data/analysis.json
npm run export       # the pack for the team: .data/export/base-unit-lab.pdf, .html and .xlsx (about 15 s)
npm test
```

`npm run catalogue` needs Atom's `npm run baseunits` and `npm run carcass`, and SKU Creator V2's staged Nucleus dump; it
runs on V2's tsx to read Nucleus's front formulas with V2's own reader.

## What it is

- **The box** (Atom's carcass type C1, the standard box: two sides, two flat top rails, a bottom, a back), at the size
  it is sold at: 700 mm high and 560 deep (most of its pieces at R2P), with the other sold heights to pick. 16 mm sides,
  bottom and rails, a 6 mm back in a 6.5 x 8 mm groove 10 mm from the back edge, on four 100 mm legs. Every board drawn
  as made: a decor skin on each face of its core, the front edges banded, the groove cut, any Gola notch cut.
- **The fronts**: every front layout homes chose on the box, for each way of opening it (handle, G-profile, Gola), from
  its most used unit's own Nucleus formulas in W and H (`.data/catalogue.json`, worked out by `src/formula.mjs`, a copy of
  V2's parser), with the homes that reached R2P last year with it and the heights its pieces were made at. Shutters with their hinges (cup, arm, mounting plate), drawers on a double-wall, undermount or telescopic
  system (the box and the runner's cabinet member), Gola channels, G-profiles, handles.
- **The holes**: cam-and-bolt (Minifix type) and dowels where the bottom and rails meet each side, hinge plates, runner
  rows, shelf pins, or 32 mm line boring; each in its purpose's colour, in 3D and on each side panel's drill sheet.
- **Views**: a ¾ view, the front, the inside of the left side (the right side and fronts taken away), a section at any
  height with each board's cut filled (16 mm and 6 mm, the groove), the top, a Gola notch close up; take it apart, open
  the fronts. The plan section of the back corner, dimensioned, beside it.
- **The analysis** (Can one box make them all?): every configuration homes chose (each layout, each opening, both hands
  for a door alone), its two side panels drilled six ways (as each unit needs it; hinge plates on both sides;
  line-bored on one 32 mm grid; no notches; the front rail in one place; one panel for both sides), and how many
  different side panels, drillings and cuts each needs. A side panel is read as it sits on the left: a board drilled
  on one face and banded on its front edge serves the right side only turned top to bottom. Which panel each
  configuration takes (a cell opens it in 3D), the panels as drill sheets, where each hinge and runner lands on the
  grid and whether every drawer box still clears, every drawer system and every inside, the rest of the box, and the
  box among every kitchen base unit.

## Files

| File | What it does |
|---|---|
| `src/rules.mjs` | The rulebook: every number and its source (PD, Nucleus, SKU Creator V2's drilling rules, or assumed) |
| `src/unit.mjs` | The unit for one configuration: panels, holes, cuts, fittings, each side panel as a part key. Pure; the page runs it |
| `src/analysis.mjs` | The configurations, the six ways of drilling, the grid fit, the rest of the box, width. Pure; the page runs it |
| `src/catalogue.mjs` | Reads Atom's carcass types and R2P sizes, and each layout's Nucleus front formulas (V2's reader), into `.data/catalogue.json` (homes, pieces, codes, sizes) |
| `src/formula.mjs` | Nucleus's size formulas worked out at a size (a copy of V2's parser) |
| `src/server.mjs` | 127.0.0.1:5290; serves the page, the three files above, the catalogue and three.js from SKU Creator V2 |
| `web/view3d.js` | The 3D (three.js): layered boards, holes, fittings, section caps, views |
| `web/sheets.js` | Drill sheets, the back corner's plan section, the layout icons |
| `web/app.js`, `web/analysis-view.js` | The two tabs |
| `scripts/export.mjs`, `scripts/export-xlsx.py` | The pack for the team: photos of every configuration from the lab's own page in a headless Chrome (its server started on a free 127.0.0.1 port), the report as HTML and PDF (Chrome prints it), the data as a workbook (python3 with openpyxl) |

## Reads from other folders (read-only)

- `Catalogue Consolidation Alterego/.data/base-units-carcass.json` and `base-units-homes.json` (Atom's carcass types and
  each R2P home's base units), at `npm run catalogue` (`LAB_ATOM`).
- Catalogue Consolidation's `.data/year.json` (the sizes on each R2P quote line), at `npm run catalogue`.
- SKU Creator V2's `packages/nucleus/src/families.ts` (its Nucleus reader, imported under V2's tsx) and its staged
  `.data/nucleus/preprod-2026-11-06/staging.sqlite` (read-only, the front formulas only), at `npm run catalogue`
  (`LAB_V2`, `LAB_STAGE`).
- `SKU Creator V2/node_modules/three` (three.js and its orbit controls), served to the page (`LAB_THREE`).

## Read with care

- Hole positions are SKU Creator V2's typical System 32 and cam-and-dowel positions, not a CID or a hardware maker's
  template. The undermount and telescopic runner heights, the drawer box sizes, the groove and the decor skin are
  assumed until the factory and the hardware makers give theirs; the rulebook marks each.
- Nucleus draws today's box at 18 mm with a 9 mm back; the lab builds it at 16 and 6 (PD's call), and can switch.
- Each height the box is made at is a side panel of its own. None of the sold heights puts the bottom and top joints a
  whole number of 32 mm apart (System 32's sizing): with a 16 mm board that takes 656, 688, 720 or 752 mm.
- Until 4 Dec 2026 evening the lab drew the box at 720 mm, Module Analytics' drawing size, which almost no unit is sold at
  (very few of the box's pieces); every count is now at the sold heights.
- The Gola channel's notch follows Nucleus drawing the channel the full width of the unit; a channel fitted between the
  sides needs no notch.
- A way to see whether the system holds, not a decision: the Category team and the factories make every switch.
