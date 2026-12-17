# SpaceCraft design engine

Part of [SpaceCraft Alterego](../README.md) and [Protos](../../README.md). PD-only.

**One design engine for every app** (PD, 15 Oct 2026, consolidation step 2). It is not a rewrite: it is SpaceCraft's own code, the files the designer's canvas runs, made to run anywhere.

- **In the browser,** v3 and v4 load `quote.js` before `js/editor.js`. The canvas reads its units, loose pieces, rooms and budget into it. The quote, decor services and recommended services are worked out there, in one place.
- **In Node,** `index.mjs` runs the whole canvas headless (`canvas.cjs`): every script `prototype-3/editor.html` loads except 3D, chat and renders, the editor included, on the canvas's own Konva over stand-in page elements. A saved home opens through `homes.js` `openHome`, a brief is laid out by `buildDesign`, a quote is `quoteTotals`, a fit is `budget_fit.js`, a BOM is `cutlist.js`. AICore, v5's server and the website's scripts use this.

## Files

| File | What it is |
|---|---|
| `quote.js` | The quote maths, moved line for line out of `prototype-3/js/editor.js`: `totals` (list, design fee, blended discount solved to the budget and held at the margin floor, GST, payable), `services` and `recServices` (each room's decor priced at its catalogue paint and wallpaper rates, else the rate card), `rateFor`, `roomsForScope`. Plain inputs, no canvas. Works in the browser (`window.SCEngine`) and Node (`require`) |
| `brief.js` | The brief in the format the apps hand each other (`aicore.brief.v1`, `AICore/contracts`): `toRecord(customer)` and `fromRecord(record)`. A brief record designs exactly as SpaceCraft's own customer (tested on the sample briefs). Browser (`window.SCBrief`, as `js/engine_brief.js`) and Node |
| `canvas.cjs` | Loads the canvas page's scripts from `prototype-3`, in its own order, into a Node vm. The page's elements are stand-ins that keep what is written to them (the budget field); fetch reads the plan and home libraries on disk and writes go nowhere; timers wait in a queue, so nothing autosaves; 3D models load as boxes of their measured size (`model-sizes.json`, measured in the browser) |
| `index.mjs` | `await createEngine()`: `open(homeRecord)`, `openDesign(designRecord, { brief, budget })`, `designFromBrief({ brief, plan, grade })`, `quote()`, `units()`, `priceUnit({ code or module_id, w_mm, h_mm, d_mm, grade, finish })`, `fitBudget(₹)`, `bom()`, `snapshot()`, `catalogue()`. All async calls; one engine opens any number of homes in turn |
| `tv-wall.mjs`, `tv-wall-worker.mjs` | A TV wall from the builder (`prototype-3/tvwall.html`) fitted to a home's living room TV wall by the builder's rulebook and translated into the catalogue's parts (the space composer's kinds, the nearest shades offered), on this engine, kept warm per catalogue. Served by `tvwall_api.py` at `/api/tvwall/walls` and `POST /api/tvwall/translate` (13 Dec 2026); the canvas lays the result (`js/tv_wall_home.js`) |
| `model-sizes.json` | Each furniture model's footprint as the canvas measures it from its 3D file (95 models), so loose pieces sit where they do on screen |
| `reference.mjs`, `reference-designs.json` | The reference designs (20 Oct 2026): each sample brief designed on `lakeside-3bhk`, its units by code and grade, quote and sheets, compared with the saved reference; exits 1 when one changed, `--save` keeps them once reviewed. SKU Creator's `npm run check:rules -- --designs` runs them on the catalogue a release would send, before it goes out |
| `cases.mjs`, `design-cases.json` | The design cases (26 Oct 2026): what PD saw go wrong on a design (`prototype-3/docs/22_design_cases.md`), each a plan, the customers to design it for and what must hold (the dining set in the Dining part, behind the sofa; one false ceiling over a room drawn in parts); designed as a fresh home lays it, exits 1 when one no longer holds. The release gate's `cases` check |
| `test/boards.test.mjs` | A unit's boards: by grade or as chosen, from the ones SKU Creator's rule allows, priced by its cost on each |
| `test/engine.test.mjs` | The whole canvas loads; a unit's price by size, grade and finish; the quote maths on a worked case; every saved home opens and quotes, one after another; a fit and a cut plan; a brief designed on a template plan, no white |

`prototype-3/js/engine_quote.js` and `engine_brief.js` are links to `quote.js` and `brief.js` (the canvas serves them); v4's `app/js` links to those.

## Proven the same

- **The canvas, before and after it moved onto `quote.js`:** all 13 saved homes and 5 fresh designs gave the same totals, every field, to the rupee.
- **Headless against the canvas:** each home opened in the canvas (styles followed, sizes settled), then the same state opened in the engine. 13 of 13 identical: payable, list, services, unit count.
- **Designed headless against the canvas:** five briefs (mehta, kapoor, reddy, rao, rahul) laid out on the same template plan by the browser and by the engine: the same units, the same payable (16 Oct 2026). Saved homes opened both ways: identical.
- **Through AICore:** a design read into AICore and handed back as a Design record prices exactly as its SpaceCraft file. AICore's tests check this on every run.

## Who uses it

| App | How |
|---|---|
| SpaceCraft v3 and v4 (canvas) | `quoteTotals`, `computeServices`, `computeRecServices` and `roomsForScope` in `js/editor.js` call `SCEngine`; `js/hl_reveal.js` prices a room's paint and wallpaper with `SCEngine.rateFor` |
| SpaceCraft v5 (customer kitchen widget) | `prototype-5/server/engine.mjs` prices each unit with `priceUnit`: its size, Premium, and the chosen style's shade for its place, as the canvas paints it. Falls back to its own width-only price if the engine can't load |
| AICore | The `engine` source prices every SpaceCraft design version on today's catalogue release from its Design record and its customer's current brief record, with its BOM size, into `engine_price` and `engine_unit_price`; the `homes` source reads each home's saved brief record |
| The website | `web/scripts/spacecraft-estimates.mjs` designs each sample brief on each template plan with `designFromBrief` and writes `rates.json` and `designs.json` |

## Rules

- **Change pricing, quotes, budget fit or the BOM in one place.** The canvas scripts are the engine: change them in `prototype-3`, and the engine, v4, v5 and AICore follow. Never copy pricing logic into another app.
- **A canvas change must still load headless.** `npm run doctor` ("Design engine") and `node --test test/engine.test.mjs` fail if it doesn't. Keep DOM and drawing work inside functions, not at a script's top level. A new script that only draws or talks (3D, chat) goes in `canvas.cjs`'s `SKIP` list.
- **Opening a saved home in the canvas can change it** (the styles its brief names repaint it). The engine prices what it is given.
- **A change that moves a design shows in the reference designs.** Run `node "SpaceCraft Alterego/engine/reference.mjs"` after a change to the canvas, the catalogue or the rules; save it with `--save` once the change is right.

## Next

- Speed: opening a large home takes about 3 s headless (Konva builds every shape). Fine for scripts and AICore; a live service would keep one engine warm per request queue.
