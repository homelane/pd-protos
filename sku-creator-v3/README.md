# SKU Creator V3

A catalogue built from the ground up (PD, 9 Dec 2026: "build V3 as a new folder"). Instead of taking in the modules that
exist, it stores a few standard boxes, the fronts and fittings that go on them, the hardware makers' profiles and the
rules, and works out each module at runtime: its parts, its drilling after the fittings are placed, its cut list, BOM,
price, 3D and machine files. Agents build each unit from the rulebook; the code checks every one.

It is PD's prototype on his Mac, not a HomeLane system. It reads SKU Creator V2 only as a reference, read-only, as V2
reads V1, and never changes it.

## Why

About 2,000 module codes a brand sit on far fewer boxes: 122 box types for HomeLane, 75 for DesignCafe, and 22 boxes
carry most of HomeLane's cabinet pieces. The kitchen base unit, built as one box with rules, needs 1 side panel where
today's units need 44. Numbers and sources: SKU Creator V2's `docs/construction-system.md`.

## PD's decisions

- **Sizes.** Width in 1 mm steps. Carcass heights on the 32 mm grid (the height less one 16 mm board a whole number of
  32 mm steps): 752, 784, 816 and 848 mm in the 750 to 850 range (PD, 9 Dec 2026: "carcass heights").
- **Standard where it is expensive, variable where it is cheap.** Metal-side drawer units at standard sizes; shutter
  units take the odd widths that fill a run.
- **Most units at a standard width; one or two take up the run** (PD, 9 Dec 2026: "keep most units to a standard size
  and only vary one or two of the units to retrofit the entire kitchen. Every unit does not go through a width change
  from the standard"). Width in 1 mm steps only on those one or two units. Pull-outs (oil and bottle pull-outs and the
  like) and the drawer units under the hob come in a standard set of widths only. SpaceCraft's run planning follows the
  same rule.
- **One maker per order type**: one across a kitchen, one across a wardrobe order.
- **One unit at a time, in loops**: each box built, checked by code and in 3D, then the next. Kitchen first, then
  wardrobes, then the living room and TV units, then the rest (`docs/units.md`).
- **Scope: modules 10 or more homes chose last year** (PD, 10 Dec 2026: "we're keeping them out of the scope, the
  ones that had less than 10 homes"): almost all of each brand's
  pieces. The rest are not mapped to any construct (`docs/module-map.md`).
- **Every loop maps back to the modules** it covers, counted by modules, homes and pieces.
- **Agents build, code decides.**

## Folders

| Path | What |
|---|---|
| `docs/units.md` | The units in loop order, from what homes bought, and how a loop runs |
| `docs/loops/` | Each loop's record: its checks, side panels, coverage and regression |
| `src/rules/kitchen-base.mjs` | The kitchen base unit's rulebook: every number and its source |
| `src/makers.mjs` | The hardware makers' profiles (Hettich InnoTech and AvanTech YOU, Häfele, Tyrox, Actro 5D, Tyrox telescopic), from their published numbers, each with its tier, soft close, look and what HomeLane sells |
| `src/claude.mjs`, `src/agents.mjs`, `web/claude.js`, `scripts/agent.mjs` | Claude in V3 (PD, 11 Dec 2026), on SKU Creator V2's key with V3's own ledger (`.data/claude-spend.jsonl`) and a $250 cap: Ask V3 beside the 3D, Review this view, agents that build a loop in a working copy (`npm run agent -- build W4`, then `diff` and `apply` by a person) or read a maker's sheets into a proposal (`npm run agent -- sheets Spitze`). None approves, changes the live rules or makes a loop live |
| `scripts/cad-mesh.mjs`, `data/hardware/`, `web/hardware.html` | A maker's CAD (an ACIS solid in a DXF) turned into a mesh V3 draws: Hettich's Sensys 8645i hinge and its cross mounting plate, on the Hardware page and in every hinged door |
| `src/studio.mjs`, `src/cad/acis.mjs`, `src/cad/occt.mjs`, `web/studio.html`, `web/studio.js` | The CAD studio (PD, 11 Dec 2026), `/studio.html`: a person uploads a maker's part (zip, DXF with ACIS solids, STEP, IGES, BREP, or a drawing or photo), code meshes it, Claude reads it into a spec (numbers with sources, its axes to V3's, mounts, motion), code checks the spec against the mesh, Claude reviews pictures, and a person approves it by name into `data/hardware/` (`index.json` lists approved parts). Jobs in `.data/studio/<id>/`. OpenCascade (occt-import-js, MIT) is V3's one installed package. |
| `docs/hardware.md` | How the makers' catalogues, videos and Nucleus went into the hinges and drawer systems: what is published, what is drawn by eye |
| `src/unit.mjs` | Builds one unit: its panels, its holes on the 32 mm grid after the fittings are placed |
| `src/checks.mjs` | Every rule as a check |
| `src/loops/k1.mjs`, `src/loop.mjs` | A loop: what it builds and covers; running it, regressing it, making it live |
| `data/k1-layouts.json` | K1's front layouts with Nucleus's formulas (`node scripts/k1-layouts.mjs`, from the Base Unit Lab, read-only) |
| `src/rules/drawer-fitout.mjs`, `src/fitout.mjs` | What goes in a drawer: Hettich's and Tyrox's pieces with their sources, and the code that fits them |
| `data/k2-layouts.json` | K2's front layouts from Nucleus's formulas (`scripts/k2-layouts.mjs`, run on V2's tsx against its staged dump, read-only); a set-width corner door is E |
| `src/rules/finishes.mjs`, `src/finish.mjs`, `src/checks-finish.mjs`, `src/loops/wf.mjs` | Loop WF: the wardrobe front types, each number with its source, laid over a built W1, W2 or W3 unit, and their checks |
| `src/rules/fronts-offer.mjs`, `src/fronts.mjs`, `src/fronts-api.mjs`, `src/loops/fx.mjs`, `scripts/fronts-offer.mjs` | Loop FX: the front types on every kitchen and storage unit. Which unit classes take which types (a kitchen base unit nothing with glass, PD 11 Dec 2026), each type laid over the unit as its own loop built it, refused with why where it can't be made; `GET /api/fronts?loop=&layout=&opening=&W=&H=` answers for one unit and `data/fronts-offer.json` is every unit at once, for SpaceCraft's front picker. On the page, each kitchen and storage unit has a Front type row: only what the unit takes, a refused type greyed with why |
| `scripts/catalogue-map.mjs` | Every HomeLane and DesignCafe module in Nucleus mapped to what V3 does with it (`docs/catalogue-map.md`, `.data/catalogue-map.csv`): built by which loop, built with a stated difference, chosen and not built yet with the loop's reason, a part of the run, or deprecated in V3's design (fewer than 10 homes last year) |
| `data/module-links.json`, `web/modules.html`, `web/modules.js` | The HomeLane and DesignCafe modules tab (PD, 11 Dec 2026), `/modules.html`: every module in the Nucleus dump, both brands, with the V3 module closest to it as a link that opens it in 3D (and any stated difference), or deprecated (9 or fewer homes last year), not built yet with why, a part of the run, or ended in Nucleus. Written by `node scripts/catalogue-map.mjs`; counts only |
| `src/layer-model.mjs`, `src/switches.mjs`, `web/switches.html`, `web/switches.js`, `data/switches.json` | Availability (PD, 11 Dec 2026), `/switches.html`: every layer option with its configurations and last year's homes; a person switches options off or on in bulk, by name, in sets undone as one (`/api/switches`). Only the switches are stored, never the configurations. `data/switches.json` appears with the first switch (everything on until then) and is copied to SpaceCraft's `engine/v3/data` on each change; SpaceCraft's composer refuses a switched-off option with who and when. Claude and the agents never switch. |
| `scripts/spacecraft-modules.mjs` | Releases every built loop's modules into SpaceCraft's backend (PD, 11 Dec 2026: the loops only make the modules; SpaceCraft keeps and serves them): `SpaceCraft Alterego/modules/`, one module per configuration without its width on the standard maker, its parts, fronts and hardware at every width as straight runs (SpaceCraft's own drawn() format), the sliding wardrobe as one unit (`flatSliding` in `src/sliding.mjs`), each wardrobe box with each purpose's internals; marked live or not yet; no price. SpaceCraft's server serves it (`modules_api.py`) |
| `data/front-chosen.json` | The finishes homes chose on each wardrobe and loft module's front set (`node scripts/front-chosen.mjs`, from Atom Simple's utilisation, read-only) |
| `scripts/props.mjs`, `data/props/`, `web/props.html`, `web/props.js` | The props as models (PD, 12 Dec 2026: "These photoreal props, we should add them in the SKU Creator V3, and we try to tag them against real units that have a similar shape and size, for now at least"), `/props.html`: SpaceCraft's photoreal props (`prototype-3/js/props3d.js`: chimneys straight, inclined glass, pyramid and curved glass, ovens, microwaves, OTGs, fridges, the tambour unit) saved as GLBs at each size a real unit needs (`data/props/models/`), each tagged to every unit in V2's catalogue of the same kind, shape, finish and size (`data/props/tags.json`, with the rule and the units no model fits yet). A chimney's shape comes from its name or the store's words where they say it, else from its store photo read by Claude (V3's key and ledger, use `props-shapes`; unsure reads marked). A tag is a rule's match, not a person's check. `node scripts/props.mjs units`, `photos`, `shapes`, `tag`, `models` in that order; the photos and Claude's reads stay in `.data/props/` |
| `data/live.json` | What is live |
| `web/`, `src/server.mjs` | The page, 127.0.0.1:5293 (its 3D view and drill sheets copied from the Base Unit Lab) |
| `docs/module-map.md` | Every Nucleus module (5,078) mapped to the V3 construct it is built from, or why not |
| `scripts/module-map.py` | Makes that map from Atom's module files, read-only (`python3 -I scripts/module-map.py`); one row a module in `.data/module-map.csv` |

## Reads

- SKU Creator V2 (`docs/construction-system.md`, `docs/construction-research/`), read-only.
- Atom (Catalogue Consolidation), Atom 1.1 (Atom Simple), Module Analytics and the Base Unit Lab, read-only, for what
  homes chose and how today's units are built.
- For the props (`scripts/props.mjs`), read-only: SpaceCraft's `prototype-3/js/props3d.js` and `js/lib/three.min.js` (the
  models) and `data/v2/hl_catalogue.js` (V2's appliances and tambour units); SKU Creator V2's staged store pages
  (`.data/hlstore/catalogue/pages`, the store's words and photo links) and its three.js (the GLB exporter); the release
  gate's headless Chrome (`tools/release/chrome.mjs`). The photos come from HomeLane's public store.

## Run

```
npm start                  # http://127.0.0.1:5293: each live loop's unit in 3D, its tests, the modules it covers
npm run loop -- K1         # build every configuration, check it, check coverage, regress against what is live
npm run loop -- K1 --live  # the same, and make it live when every must, the regression and every module's call hold
npm test
npm run map                # every Nucleus module mapped to a construct (scripts/module-map.py)
```

## How a loop runs (PD, 10 Dec 2026)

1. **Call out** the unit, what is built and what it is built against (the modules mapped to its box).
2. **Build** it: the rulebook (`src/rules/`), the makers (`src/makers.mjs`), the builder (`src/unit.mjs`).
3. **Test** it: every configuration by code (`src/checks.mjs`), in 3D on the page, coverage of its modules, and
   regression against every live loop: no configuration or module repeated, every live loop still passing.
4. **Make it live** (`data/live.json`) and move to the next loop. The record is `docs/loops/<id>.md`.

## Live

| Loop | Unit | Catalogue entries | Modules covered | Since |
|---|---|---:|---:|---|
| K1 | Kitchen base unit, standard box: 1 mm widths, 3 makers and 2 more drawer systems, 0 to 3 shelves, a centre partition, drawer fit-outs (cutlery tray, steel inlets, stainless steel baskets); 17,200 configurations | 18 (9 layouts x handle or G-profile) | 70 | 10 Dec 2026 |
| K2 | Kitchen base unit, full top: bottle pull-out, blind corner (bare, Magic Corner, CargoMan; the fitting keeps its door and the blind panel grows), open, open over a drawer; 10,060 configurations | 16 | 51 | 10 Dec 2026 |

Built, not live (for PD's review): **K5**, the base units with no bottom panel, in Nucleus's families: no bottom and no back (two 100 mm upright rails at the rear, one under the top and one low), the gas cylinder unit (a back, on a skirting), the sink unit with two flat rails for a bottom on legs or with none, and the 300 mm frame and shutter that stands against a civil platform (on a skirting or with its fronts to the floor). A side with no bottom runs on down to 10 mm off the floor in place of the legs, so the counter lands with the run's; Nucleus's fronts are read at the full height and set down by the plinth. A bottom drawer front to the floor hangs below its box, which sits on the side's lowest grid line. Changed from Nucleus: a Gola unit on a skirting has its fronts 10 mm higher, in line with K3's, and the 3-drawer Gola stack takes K3's C channel. Assumed: the sides carried to the floor, and a 150 mm skirting unit built for the run's 100 mm plinth. 7,700 configurations, all holding every must; covers 136 modules, 105 of them with a difference; 8 (breakfast tables, the oven and hob unit, the grain trolley) wait for their own loops. `npm run loop -- K5 --live` makes it live.

Built, not live (for PD's review): the wall units, **K7** to **K11**, on one wall box (`src/rules/kitchen-wall.mjs`, `src/wallcfg.mjs`, `src/checks-wall.mjs`): hung on two hangers with no legs, 330 deep, at 592, 720 and 912 (the 32 mm grid's 600, 700 and 900), Nucleus's fronts read by `scripts/wall-layouts.mjs` into `data/wall-layouts.json`. K7 the wall unit (shutters, glass in an aluminium frame, open on rails, the microwave unit), K8 its Gola (no channel, the bottom 23 mm short), K9 open underneath for a chimney or purifier, K10 the wall L and blind corners (`src/wallcorner.mjs`, the L on K6's builder), K11 the lift-ups, each lift picked by its power factor (ranges assumed until the maker's drawings).

Built, not live (for PD's review): **K12**, the tall unit (`src/rules/kitchen-tall.mjs`, `src/tallcfg.mjs`, `src/checks-tall.mjs`, fronts from `scripts/tall-layouts.mjs` into `data/tall-layouts.json`): the pantry (a fixed shelf near the middle, clear of the hinges) and the oven and the oven and microwave housings (a fixed shelf under and over each appliance on the grid, no back behind the appliances, the fronts moved to meet the shelves and said), 1,936 and 2,032 on the run's legs, the mid-tall 1,296.

Built, not live (for PD's review): **K13**, the kitchen run's parts (`src/rules/kitchen-run.mjs`, the solver `src/run.mjs`, `src/checks-run.mjs`, the test runs `src/runs.mjs`): fillers only at a wall and at most 50 mm, end panels at open ends, the shutter units taking the odd millimetres, skirting and the counter top with its joints clear of the cut-outs; each unit in a run built and checked by its own loop at the width the run gives it. Its page is `127.0.0.1:5293/run.html`.

Built, not live (for PD's review): **W1**, the loft (`src/rules/loft.mjs`, `src/loftcfg.mjs`, `src/checks-loft.mjs`, fronts from `scripts/loft-layouts.mjs` into `data/loft-layouts.json`): the loft box with no back, on a wardrobe or hung over the kitchen, Handle, G-profile or push to open, with a frame loft's top filler as an option.

Built, not live (for PD's review): **W2**, the hinged wardrobe (`src/rules/wardrobe.mjs`, `src/wardcfg.mjs`, `src/checks-wardrobe.mjs`, fronts from `scripts/wardrobe-layouts.mjs` into `data/wardrobe-layouts.json`): the bare box on its 100 mm plinth, with its shutters and external drawers. **WI**, the wardrobe internals (`src/internals.mjs`, `src/rules/internals.mjs`, `src/checks-internals.mjs`, `src/loops/wi.mjs`): their own layer, laid into a finished W2 or W3 box and drilled where each piece lands (PD, 11 Dec 2026: internals separately, through a new logic). A composer replaces the fixed plans: a zone grammar per bay (top half, bottom half, split), purposes as briefs (`PURPOSES` in `src/rules/internals.mjs`: everyday, his and hers, child, linen, accessories, locker, long hanging, double hanging, and three stacks with no drawers or fittings: stack, stack-hang, stack-long) turned into a zone stack per bay by `compose()`, and fittings as zones (a pull-down lift, trouser and tie pull-outs, a safe, a locked drawer) on makers' numbers where published, the rest marked assumed. The lift is the customer's choice (`LIFTS`): Hettich's Duo Lift 15 by default, drawn from Hettich's CAD (`data/hardware/hettich-duo-lift-18.json`), or Häfele's; where Duo Lift's 750 minimum won't go, the composer takes Häfele's and says why. On the page, pick a purpose, see what it holds and why it fell back, and override any bay.

Built, not live (for PD's review): **W4**, the storage unit (`src/rules/storage.mjs`, `src/storecfg.mjs`, `src/checks-storage.mjs`, `src/loops/w4.mjs`, fronts from `scripts/storage-layouts.mjs` into `data/storage-layouts.json`): Atom's base storage boxes (TV units, chests of drawers, sideboards) on W2's 100 mm plinth, which is Nucleus's own 100 mm base read from its back panels, with K1's flat top rails, or K2's full top for the open units. One or two shutters (plain or aluminium-frame glass), 1 to 5 drawers, a drawer over shutters, open, open over drawers; Handle, push to open or G-profile; fixed and adjustable shelves only. Heights on the 32 mm grid (Nucleus's 500 overall is 400 + 100 exactly), depths 330 to 560 as sold, and a drawer unit only with a maker whose runner fits its depth (Tyrox and the wooden-box systems at 560 only). Nucleus's push-to-open 2-drawer unit overlaps its fronts; V3 reads it as the Handle unit's (said in the data's `changed`). Assumed numbers are in `W4_ASSUMED`. `npm run loop -- W4 --live` makes it live.

Live (PD, 13 Dec 2026: "point number 3, I'm okay"): **W5**, the TV unit as one shell with dividers (`src/rules/tvunit.mjs`, `src/tvunit.mjs`, `src/checks-tvunit.mjs`, `src/loops/w5.mjs`, PD 13 Dec 2026): two end sides, one bottom, one full top and one back, a single divider between bays, on W2's plinth or hung on K7's hangers, W4's heights and depths; bays 200 mm and up (fronts at most 600), in PD's order of preference ("our preference will be drawers ... Else ... horizontal doors with the hinges at the bottom or at the top, not the side ... or they're open"): drawers (250 mm and up, PD), a flap-down (hinged at the bottom on two flap hinges, held by a flap stay), a lift-up (hinged at the top on K11's stay lift), open, and a side-hinged shutter last (`KINDS`, `PREFERRED`), each bay's contents built by `buildUnit` on W4's layouts and laid in; half overlay at a divider, one even gap. Assumed numbers are in `W5_ASSUMED`. A stay or lift mechanism meeting a hole through a divider moves to the nearest clear system hole; a lift-up bay warns that nothing may stand on the unit over it. 3,992 sample configurations hold every must.

Built, not live (for PD's review): **FX**, the front types on every kitchen and storage unit (`src/rules/fronts-offer.mjs`, `src/fronts.mjs`, `src/loops/fx.mjs`): WF's front types laid over K1 to K12 and W4, a kitchen base unit offered nothing with glass (PD), every other unit every type; membrane on a wall unit's G-profile (Nucleus's), an aluminium glass L corner built as two doors, leaf B on its own end panel, closed after leaf A and opened before it, and a bi-fold lift-up in the aluminium frame folding on the frame's own fold accessory (PD's calls, 11 Dec 2026), membrane at most 600 mm wide as Nucleus makes it (PD: keep it), a lift-up's fitting re-picked by power factor at the front's own weight. 36,121 configurations, all holding every must; its refusals are what SpaceCraft greys out. `data/fronts-offer.json` (154 units by loop, layout and opening) and `GET /api/fronts` are the contract for SpaceCraft's front picker.

The catalogue map (`node scripts/catalogue-map.mjs`, `docs/catalogue-map.md`): V3 builds a share of each brand's modules; 331 chosen modules are not built yet, each with the loop's reason; 1,604 HomeLane and 1,012 DesignCafe modules are deprecated in V3's design (fewer than 10 homes last year). Switching any off in Nucleus is the Category team's call.

Built, not live (for PD's review): **W3**, the sliding wardrobe (`src/rules/sliding.mjs`, `src/sliding.mjs`, `src/checks-sliding.mjs`, `src/loops/w3.mjs`): two or three bare W2 boxes bolted together, the tracks across them and Nucleus's inset or overlay doors; WI lays its internals behind the doors' lanes.

Built, not live (for PD's review): **WF**, the wardrobe front types (`src/rules/finishes.mjs`, `src/finish.mjs`, `src/checks-finish.mjs`, `src/loops/wf.mjs`, what homes chose from `scripts/front-chosen.mjs` into `data/front-chosen.json`): pre-laminated board, HPL laminate, acrylic, membrane, PU, mirror on board and an aluminium frame with clear, frosted, grey or bronze tinted, fluted or lacquered glass (its drawer fronts board: a mixed front), laid over W1's lofts, W2's hinged wardrobes and W3's sliding doors. Each type sets its door's thickness, edge, weight, largest size, handles and cup; the hinge count takes the larger of the size rule and the weight, an aluminium frame hangs on Hettich's Sensys for aluminium frames with a profile handle, a sliding door gets the track that carries it. 9,705 configurations, all holding every must; covers 83 modules, 68 of them with a difference. PD, 11 Dec 2026: keep mirror, PU and lacquered glass; alu drawers as a mixed front; veneer out (not finished on site). Assumed numbers are listed in `WF_ASSUMED` and marked on the page.

Built, not live (for PD's review): **K4**, the sink and hob units on the base box with upright top rails (Nucleus's "vertical rippers", 100 mm on edge). The sink unit has no back; an upright rail at the rear on the bottom holds it square. It takes one shutter (500 to 600 mm), two shutters (600 to 1,200) or a blind corner (1,050 to 1,200), with no shelves, in Handle, G-profile or Gola. The hob unit keeps its back, its 3 drawers passing under a 50 mm front rail (Handle or Gola, with K1's drawer fit-outs). The rails join each side on the grid with a cam, bolt and dowel. Assumed: that joint, and a 450 mm sink bowl. A drawer runner now takes the tallest box that keeps its move within 32 mm before a taller one further away; K1 to K3 are unchanged. 2,834 configurations, all holding every must; covers 41 modules, 12 of them with a difference. `npm run loop -- K4 --live` makes it live.

Built, not live (for PD's review): **K3**, the kitchen base unit with a Gola channel, on K1's box (shutters, drawers, drawer over shutter, with K1's shelves, partition and drawer fit-outs) and K2's full-top box (the bottle pull-out, the blind corner bare or with the Magic Corner or CargoMan): an L channel along the top and a C channel in each gap of 20 mm or more between stacked fronts, each notched 36 mm into both sides, the front rail or full top set 36 mm back, every hole kept 2 mm clear of a notch. Hettich's profiles (L 9283516, C 921279700, 6 finishes) are the only Gola profiles Nucleus has, so Gola is Hettich in any kitchen; the channel's 35 by 36 mm section is Nucleus's, assumed until Hettich's drawing. The 3-drawer stack gets a C channel under its top drawer too (PD, 10 Dec 2026), so its top two fronts are (H/4)-32 rather than Nucleus's (H/4)-20. 13,336 configurations, all holding every must; covers 33 modules, 17 of them with a difference. `npm run loop -- K3 --live` makes it live.

Built, not live (for PD's review): **K6**, the kitchen base L corner unit (Nucleus BLC2S), 800 to 1,200 mm a side in 1 mm steps, its folding door (leaf B on fold hinges, leaf A on its end panel), Handle or G-profile, bare with 0 to 3 L-shaped shelves on the shutter-unit rule or with Hettich's Cargo three-quarter carousel (9219462, its 700 mm trays assumed from Hettich's Arena Style, each tray on its own bearing); 1,200 configurations, all holding every must; covers 9 modules with a difference. `npm run loop -- K6 --live` makes it live.
