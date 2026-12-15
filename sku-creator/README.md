# SKU Creator

Part of [Protos](../README.md).

Product documents: [docs/product/](docs/product/) holds the one-pager (with the business case), the PRD with epics and stories, the data model, every test and agent eval, and the commits.

An internal tool for turning any catalogue item into a standard digital SKU: its size, parameters, finishes, how it fits with other SKUs, its price, its 2D and 3D versions, and the source behind every stated value. A room builder or configurator reads the published SKUs; it never needs to know whether an item is a kitchen unit, a false ceiling, an oven or a sofa.

## The idea in one screen

Every SKU is one definition, and the key choice is **how its geometry is made**:

| Kind | Geometry | Examples | 2D |
|---|---|---|---|
| Parametric | generated from parameters | kitchen units, wardrobes | plan + elevation |
| Hosted | generated from what it attaches to | false ceilings | reflected ceiling plan |
| Fixed | a fixed object at a stated size: brand GLB, AI mesh or proxy | appliances, sofas, tables | plan symbol |
| Surface | a material on a wall, floor or ceiling | paint, tiles | swatch |

Generators never come from the AI. Claude reads the references and proposes **values**; deterministic code in `packages/core` builds the geometry. That keeps output accurate enough to manufacture, repeatable and editable.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5195. The API runs on :4100. On first start the server builds the database: `db/schema.sql`, then the catalogue vocabulary (finishes, materials, categories, shades), then every migration, then the sample SKUs (`buildFresh` in `server/src/db/seed.ts`). The vocabulary comes before the migrations because some migrations add rows that refer to it; for example, 010's paint shades need the paint finish. Before 11 Oct 2026 the migrations ran first, and a fresh database failed on that.

- `npm run db:reset` rebuilds the database the same way (stop `npm run dev` first; PGlite allows one process per data folder). To try a fresh build without touching yours, point it at empty folders: `SKU_DATA_DIR=/tmp/x/pg SKU_STORAGE_DIR=/tmp/x/st`.
- `npm run build` then `npm start` serves the built UI and API from one process on :4100.
- To turn on Claude: copy `server/.env.example` to `server/.env`, set `ANTHROPIC_API_KEY`, and restart `npm run dev` (the watcher does not reload `.env`). Until then, "Find values in text" pattern-matches PDFs and pasted spec text.
- Schema changes after the base `db/schema.sql` ship as `db/migrations/*.sql`, applied automatically on start.
- `npm test -w server` runs the rules tests (chat-edit parsing, variants, citation checks, status). No API calls.
- `npm run check:model -w server` sends one tiny request to the configured model (or `-- claude-haiku-4-5` for another) to prove the key and request shape work. Costs under a tenth of a cent.

## Stack

HomeLane approved stack for an internal, login-gated, API-first tool.

- **Frontend:** React `^18.2.0` (Vite 5), three.js for 3D, SVG for 2D
- **Backend:** Node.js 24 + Fastify 5 (the scaffold template lists Fastify 4, which is end-of-life)
- **Database:** PostgreSQL 17 via PGlite (Postgres compiled to WASM, running in-process, no install). The same SQL runs on RDS.
- **AI:** Claude (`claude-opus-5-5`) through `@anthropic-ai/sdk`: PDFs as documents, photos as images, structured JSON output, server-side refusal fallback on

## Layout

```
db/schema.sql            THE definition schema: tables, rules, workflow functions, views
docs/sku-schema.md       what the schema means and why
docs/foyer-presets.md    the foyer boxes (fixed widths, heights in steps), the foyer presets (styles) and the fit that lays one on a wall of any width
packages/core/           shared by browser and server
  src/types.ts           API types for a SKU definition
  src/ir.ts              Geometry IR: the neutral part list every generator emits
  src/generators/        modular (base, wall, tall, wardrobe), ceiling, proxies, surface
  src/svg.ts             plan / ceiling plan / elevation drawings from the IR
  src/pricing.ts         price from the pricing rule x geometry metrics
server/
  src/db/seed.ts         vocabulary from the catalogue KB ontology + sample SKUs
  src/services/repo.ts   reads, saves, workflow (calls the SQL functions)
  src/services/extract/  heuristic.ts (no AI) and claude.ts (AI), run as agent_runs
  src/services/glb.ts    GLB inspect, scale check, IR -> GLB export
  src/services/coreFinish.ts, xlsx.ts   the Core Finish Sheet as shades (read with Node alone), their images and colours
  src/services/next/     the Next page: sources.ts (what it reads, and how far to trust it), rank.ts (the suggestions)
  src/routes/            REST API
  seed-assets/ontology-vocab.json   snapshot of graph.json vocabulary
web/src/
  pages/                 Workbench (In progress), Live (Live catalogue + developer feed), Modules (Module templates), Chat (Create), Editor,
                         Next (what to build next), Finishes (the Core finish board), KitchenStyles (Styles)
  components/            Sources + Extract, Definition form, Preview, Evidence chips
  three/Viewer3D.tsx     live 3D from the IR, or the uploaded GLB normalised
```

## Module library (Nucleus)

Every module the design platform defines, ready to build. On first start the server imports the Nucleus export (`SKU_NUCLEUS_DIR`, default `../../HLCatalog/Catalogue Awareness AI - Base Data/Nucleus Dump AI`): 4,664 modules in 7,129 front layouts (a module is listed once per layout, plain, aluminium frame, wooden frame and so on, and keeps them all; 6,550 layouts enabled, across HomeLane, Luxe, DesignCafe, Doowup and Dealer), 10,029 front rows, 25,339 accessory fit rules, 2,151 hardware items.

- **Module templates** page (`/templates`, was Modules; source material, not the live catalogue): search ("base 2 drawer", "gola wall lift up", a code like B2DR), filter by brand and class, preview in 3D, elevation and plan, set the size inside the module's own range and steps, **Create SKU**. No AI.
- **Chat**: Claude calls `find_modules`, picks the module whose fronts and construction match the description, and `create_from_module` with the sizes. Sizes outside a module's range are refused with the range.
- **One generator builds them all** (`nucleus.module@1`, `packages/core/src/generators/nucleus.ts`):
  - the carcass from the construction type and flags (sides; bottom or rippers; full top or rippers; back 8 mm, 18 mm or none; legs and skirting, float, wall, loft, frame-and-shutter, L corner);
  - fronts from Nucleus's own size formulas (`(W/2)-2`, `H-25`, `W-(2*T)-2`), read by a small arithmetic parser (`formula.ts`), never run as code;
  - handles per Handle_Position_details_2025; Gola channels; glass and wood infills; drawer boxes and default shelves (kept clear of hinges) for the cut list.
- Each SKU copies its module's definition into its version (`geometry.module`) with a reference to the export row, so it builds the same however the library changes later.
- `npm run check:modules -w server` builds every enabled module with its cut list and drilling and reports failures. Today: all 6,550 build; 54 have a front the export cannot place (missing positions); 101 (…%) carry a drilling issue for review.
- API: `GET /api/modules?q=&brand=&module_class=`, `GET /api/modules/:id` (fronts, accessories that fit, hardware), `POST /api/modules/:id/skus` `{width_mm, height_mm, depth_mm, name?, code?}`, `GET /api/modules/status`, `POST /api/modules/import`.
- Not in the export, so not in the SKU: prices (rate per running foot stays a checklist item), hinge counts per module (the drilling rules apply), and some formulas the export damaged ("[object Object]").

## Costing (market rates)

Every SKU with a cut list gets an indicative cost and MRP from what it actually uses: boards by material and thickness, decorative and liner faces, edge band, glass, Gola profiles, and the hardware its drilling and parts call for (hinges, runners, lift-ups, minifix, dowels, shelf pins, handles, legs, skirting), plus factory fabrication.

- **Rate card**: `packages/core/src/rates/market-2026-10.ts`, Indian market rates compiled 1 Oct 2026 from dealer price lists, marketplaces (IndiaMART, Kyzo, Hardwaredepot, Materialrunner ...) and company cost guides. Every rate has economy / typical / premium values and its source URLs (`GET /api/rates`). GST-inclusive retail prices are netted before costing. These are market estimates, not HomeLane procurement prices: replace lines with procurement rates when known.
- **Price** = (material + fabrication) x multiplier, + 18% GST. The multiplier (figures in the private copy) covers overheads, design, delivery, installation and margin, from public FY25 financials (material is …% of revenue at HomeLane and Livspace) and industry notes.
- **Market check**: each result is compared like for like where a benchmark exists (IKEA METOD and Livspace unit prices by type, width and fronts; the per-foot range of a kitchen run for base units; per sq ft of front for wardrobes), within +/…%.
- **Editor**: Cut list -> **Costing**: every line with its rate (click for sources), economy / typical / premium, and **Use as rate per rft** (or MRP). The price is cited to the rate card and stays "to confirm" until a person confirms it.
- **Module library**: the module detail shows the indicative MRP; a SKU created from a module starts with its typical-rate price, flagged to confirm.
- `npm run check:prices -w server` prices every HomeLane module in the library. Today: 2,909 priced, median about ₹… per running foot; …% of those with a like-for-like benchmark are within …% of it. Wall units come out …% under IKEA's (taller, deeper) 80 cm wall cabinets; 148 modules with aluminium-frame shutters have no profile rate yet.
- API: `GET /api/versions/:id/costing.json?tier=typical&width_mm=...`, `POST /api/versions/:id/apply-costing {tier}`.

## Create with Claude (chat)

The fastest way in. Open **Create with Claude**, drop photos, drawings or spec sheets, and say what the item is. Claude:

1. creates the draft (kind, category, generator, name) as soon as it can tell what the item is;
2. records what your files state (cited R1, R2 ... with a quote) and what you tell it (cited as you);
3. sets parameters from what's visible or stated (seat count, arm style, drawers, appliance type) and finishes;
4. asks for what's missing. When a photo is the only source it can estimate W, H and D from it, marked as estimates for the Category checker (below); never a price.

Given a store page, it models the product the way the HomeLane beds were modelled by hand: see "Create at the strength of the bed chat" below.

The draft updates beside the chat in 3D. Keep refining in the same chat ("depth is 950", "make the legs black"). When a turn finishes, every SKU it made or changed with nothing to fix goes for Category check by itself (see "Nothing to confirm by hand" below); asking for another change takes it back, changes it and sends it again. The editor's **Chat with Claude** button reopens the conversation.

**Several SKUs in one chat.** When one is done, describe the next item ("next: the 600 wide version") and Claude creates another SKU in the same chat, one after the other. For a file covering many items (a range sheet), it lists them and asks which to create. The draft panel shows a switcher once a chat has two or more SKUs; the one on screen is the one Claude edits next. Each file becomes a reference only on the SKUs it belongs to.

**Model and cost.** The model is set in `server/.env`:

| `SKU_AI_MODEL` | List price per M tokens (in / out) | Notes |
|---|---|---|
| `claude-sonnet-5-5` (default) | $2 / $10 | Reads drawings well; adaptive reasoning at `SKU_AI_EFFORT` (default `medium`) |
| `claude-haiku-4-5` | $1 / $5 | Cheapest; no step-by-step reasoning. In replays of a 22-page G-profile drawing set it read the file fine but was unreliable at acting: it sometimes did not create a SKU it said it would, made unasked width variants, cited a finish the file never names, and offered "typical" sizes. The server refuses the invented values; it cannot make the model decide well. Not recommended for drawing sets |
| `claude-opus-5-5` | $4 / $20 | Strongest; use for hard drawing sets only |

Every turn logs its tokens (uncached, cache write, cache read, output) and its cost at list price on `agent_run`; the chat shows the running total, and each message shows its own tokens and cost. `SKU_CHAT_BUDGET_USD` (default `2.00`) caps each chat: Claude stops between steps once the chat has spent that much, and the chat refuses new messages. A turn can overrun the limit by at most one model call. Start a new chat to continue; long chats cost more per turn because the history is resent (mostly from cache).

### Rules before AI

Most of a chat is standard work that does not need a model. The rules engine (`server/src/services/rules/`) does it for free, and Claude is called only for what needs judgement: reading a drawing, choosing a category, deciding what an item is.

| What | Done by rules | Saves |
|---|---|---|
| Plain edits: "width 900", "carcass height 720", "3 drawers", "bar handle", "handleless", "MRP ₹…", "₹… per rft", "shutters in Frosty White", "MOD-GPT: width 750" | Applied directly, marked **Rules · no AI**, $0. Works without an API key and after a chat hits its limit. A message the rules only partly understand goes to Claude whole, never half-applied | the whole turn |
| Width variants: "make 450 and 900 wide versions" | Copies the SKU per width with its parameters, finishes, references and cited values (`make_variants`, also a Claude tool) | one create per width |
| Long PDFs | Sent as their text layer (about 2k tokens for 22 pages) instead of page images (about 45k). Claude opens only the pages it needs with `view_pages`. PDFs of up to `SKU_PDF_INLINE_PAGES` pages (default 2) still go whole | most of the input tokens |
| Closing a turn | Claude sends its reply with its last edits (`finish`), so there is no extra call to write a summary. If any value was refused, the reply is held back so Claude can correct it | one call per turn |
| Saying where values came from | A status card under every turn, built from the saved draft: from files, from you, template defaults (not from a source), checked against the source, not checked, to fix, sent for Category check. The model's wording is not trusted for this | honesty, not tokens |
| Guarding evidence | A number, shade or option cited to a PDF must appear in that PDF's text, or it is refused. New width variants only for widths the person typed. Counts and yes/no features read off a drawing are not text-checked; they still need confirming in the editor | invented values |

Measured on the same 5-message G-profile chat (22-page PDF), list prices:

| | Before | After |
|---|---|---|
| Sonnet 5.5 | about $0.27 (your chat) | $0.08, plus 2 rules turns at $0 |
| Haiku 4.5 | $0.09 | $0.05 to $0.07 |

Under the hood: `server/src/services/creator/`. `agent.ts` routes each message (rules first, then Claude) and runs the tool loop, streamed to the page. `tools.ts` holds the tools (`create_sku` with inline values, `set_values`, `set_parameters`, `set_finish`, `make_variants`, `view_pages`, `set_generator`, `get_draft`, `finish`; edit tools take an optional `sku_code`), all going through the same save path and database checks as the editor. The rules live in `services/rules/` (`chatEdits.ts`, `status.ts`, `verify.ts`, `specText.ts`), PDF text and page subsets in `services/pdf.ts`. The chat history is stored append-only (`creator_message`; rules turns are a `note` Claude reads later), the chat's SKUs in `creator_session_sku`. `services/ai.ts` holds per-model request options, prices and the one streaming helper every Claude call uses; update the prices there if they change.

`SKU_AI=fake` swaps in a scripted stand-in that reads your words only (no files, no API calls), for testing the flow. Start a message with "next" or "another" to make it create a further SKU. It reports rough token counts, priced at the Opus rate, so the limit can be tested.

## Cut lists (modular)

Every modular generator tags its boards, profiles and handles, so the geometry that draws a unit also produces its cut list: panels grouped by board (material, thickness, finish) with L x W x T, edge banding and grain; drawer boxes and shelves (internal, not drawn); aluminium profiles and glass; hardware counted from quantity rules like "2 per shutter"; board area as a share of a 2440 x 1220 sheet, plus a shelf-packed layout per sheet.

- In the editor: the **Cut list** tab, which follows the preview sliders. Download CSV from there.
- For integrations: `GET /api/versions/:id/cutlist.csv?width_mm=900&drawer_count=4` (or `.json`). Omitted parameters use the SKU's defaults.
- Board thicknesses and clearances (18 mm carcass and fronts, 8 mm back, 12 mm drawer boxes, 13 mm runner gap) are generator conventions, not read from a CID. Every cut list says so. Where a finish slot has no substrate, it says "Substrate not stated".

## Drilling (modular and internals)

Construction rules in `packages/core/src/drilling.ts` find each operation from the geometry, so every tagged generator gets drilling without its own code:

| Operation | Rule (typical, check against your CIDs and hardware) |
|---|---|
| Carcass joints | where a panel's edge butts another's face: cam Ø15 x 13 on the inner face 34 mm from the edge, bolt Ø8 x 34 and dowel Ø8 x 22 into the edge, bolt Ø5 x 11 and dowel Ø8 x 12 in the face; 37 mm from each end, a third over 600 mm |
| Hinges | cup Ø35 x 13 at 22.5 mm from the hinge edge, 100 mm from the ends; 2 / 3 / 4 / 5 hinges for doors up to 900 / 1500 / 2000 / over; plate holes 2 x Ø5 x 12 at 32 mm, 37 mm from the front of the panel behind. On a line-bored side or partition each hinge snaps to the 32 mm grid so its plate screws into the line holes (not drilled twice). Doors hung on both faces of one partition keep their plate holes apart |
| Shelf pins | System 32: Ø5 x 12 at 32 mm pitch, rows 37 mm from front and back; full height on wardrobe sides and partitions (both faces, offset 16 mm), five positions around each adjustable shelf in kitchen units |
| Runners | Ø5 x 12 at 37 / 261 / 485 mm from the front, beside each drawer box |
| Handles | Ø5 through, at the handle's centres (length less 32 mm), from the back |

Files: `GET /api/versions/:id/drilling.dxf` (R12, mm, all panels face A up; layers `V_A_D35_Z13` = vertical from face A, `V_B_...` from face B, `H_X0_D8_Z34` = horizontal into edge X0), `.csv` (every hole with panel X/Y), `.json`. Same parameter overrides as the cut list. In the editor: **Cut list → Drilling**, with the DXF and CSV for the values on screen.

Not covered: back-panel grooves (routing), lift-up flap fittings, drawer-box assembly, corner and blind-corner hinges. Where a door has no panel behind its hinge edge, drilling says so rather than guessing.

### Reviewing the drilling

The machine needs data, not a picture: per-panel hole positions from a known origin, with face, diameter and depth (the DXF layers carry exactly that). People need drawings. Both come from the same computed drilling, so what a reviewer signs off is what goes to the machine.

- **Elevation with hinges.** Each door's swing lines meet at its hinge edge; every cup is drawn (dashed: it is on the back face) with its height from the bottom of the door. Editor: **Elevation**, with a Hinges toggle; also in the chat's draft panel. Export: `elevation.svg?holes=1`.
- **Panel sheets.** Each panel seen from face A, origin lower left, with hinge, handle and runner holes dimensioned from the origin (as in the DXF). Filter by hole type so 400 shelf pins don't hide 24 hinge cups. Click a panel to enlarge it and list its holes.
- **Review rules.** Holes that overlap on a face, holes from opposite faces that meet inside the board, a hinge that lands on a fixed board (error) or an adjustable shelf (warning), hinges too close together. Issues are numbered and ringed in red on the elevation and the panel sheet.
- **Review pack.** One printable page set: elevation with hinges, hinge schedule, issues, hole counts, then one sheet per panel (hinged panels first). **Cut list → Drilling → Review pack**, or `GET /api/versions/:id/drilling.html` with the same parameter overrides.

## Wardrobe internals

Internals are **hosted** SKUs in *Bedroom & Wardrobe / Wardrobe Internals*: they size themselves to the wardrobe bay they sit in (bay width, height and depth are room-style host parameters). Four standard SKUs ship: shelf bay (INT-WRD-SHF), 3-drawer bay with shelf (INT-WRD-DRW), hanging bay with lower shelf (INT-WRD-HNG) and long hanging (INT-WRD-LNG).

- **Pre-lam only, two-tone.** Every internal board has a visible face (`face_front`) and a reverse face (`face_back`), each limited to pre-laminate. The editor, Claude's tools and the save path all refuse other finishes. Standard shades: Frosty White and Walnut. The cut list shows both faces ("Frosty White / Walnut (Prelam)"); edge band follows the visible face.
- **Fit.** Wardrobes state their widest bay (`provides bay.wardrobe`); each internal states the smallest bay it needs (`requires bay.wardrobe`, derived from its parameters). The fit check lists which wardrobes each internal fits.
- `npx tsx server/src/scripts/add-internals.ts` adds the standard internals to a running creator (skips codes that exist). A fresh database gets them from the seed.
- **The scripts share one API client** (`server/src/scripts/lib/api.ts`, tested in `lib/api.test.ts`): `API` (from `SKU_API`, default `http://127.0.0.1:4100`), `ACTOR` (from `ACTOR`, default "PD via Claude") and `call(method, url, body?, actor?)`, which sends JSON as the actor (a body-less call sends `{}` unless it is a GET) and throws with the server's own words. Fifteen scripts each carried their own copy until 18 Oct 2026. `add-internals` stays apart on purpose: it acts as `seed`.

## Catalogue lines: Nucleus and Valence

Every SKU belongs to one of two lines, decided by its kind (`catalogueOf` in `packages/core/src/catalogue.ts`):

- **Nucleus** (made to measure): parametric, hosted and surface SKUs, generated from parameters and sized to the space (modules, wardrobes, internals, ceilings, paint).
- **Valence** (ready-made and site work): fixed SKUs bought as they are (furniture, TVs, appliances, lights, décor, props), and site SKUs built on site by our partners (false ceilings, wall panelling and cladding, mandirs and puja niches, partitions), sized to the room or wall and priced each, per sq ft or per running ft (kind `site`, categories under **Site work**, migrations `017`–`018`).

The library filters by line (`GET /api/skus?catalogue=nucleus|valence`), the catalogue feed tags every row with `catalogue` and filters the same way (`GET /api/catalogue?catalogue=`), and the editor, New SKU dialog and creator chat use the names.

## Catalogues for the design canvas (SpaceCraft)

`catalogues/starter.json` is the HomeLane starter catalogue: 36 SKUs picked from three sample quotes (209 cabinet units, 72 distinct modules) plus the standard 3 BHK kit, each built from the module library at the size most often quoted. Every entry names its role (kitchen base, hob unit, wall unit, loft, wardrobe, TV base, vanity ...) and how high it hangs.

The catalogue is 53 modules covering the plans SpaceCraft runs: a handle kitchen and a handleless (Gola) kitchen (base, drawer, hob, sink, corner, wall, glass, aqua, microwave, oven tower, pantry, lofts), wardrobes (hinged with lofts, sliding, 3-door, dresser), HL bedside, study, TV base + wall panel, crockery, glass display, puja unit, shoe rack and bathroom vanities.

`npm run publish:catalogue -w server [-- <manifest>]` makes them live: each gets the HomeLane quoted unit price where `catalogues/quote-prices-2026-04.csv` (module lines from three sample quotes, customer details removed) has the same module at the same width and height, else the market-rate estimate scaled by the median quote/estimate gap; the pricing evidence cites its source and who asked for it to go live (`ACTOR`, default "PD via Claude"); then it submits and publishes. A live price that no longer matches its source gets a new version. Today: 32 of 53 from quotes, 21 estimated at x….

Kitchen corners (`catalogues/kitchen-corners.json`, 11 units in the handle and Gola lines): base blind corners left and right (handle 1050, Gola 1150), a 2-drawer L corner base (1200), Gola wall L corner (plain and aluminium glass), handle wall blind corners left and right (800), and handle wall L corners in aluminium glass and open (650, 600). Two are priced from quotes (Gola blind corner right 1150, Gola wall L corner 650), the rest at the estimate factor. `npm run add:modules -w server -- <additions.json>` creates SKUs from module-library entries and adds them to `starter.json`; then capture thumbnails and run `ONLY=CODE,CODE npm run publish:catalogue -w server` to price and send just those (the factor still comes from the whole manifest, so live SKUs are not re-priced). Blind corners draw their second filler a board in front of the first where the library sets it `-D-T`.

Refrigerators (`catalogues/fridges-2026-10.json`, Valence): Samsung 189 L single door, Electrolux 341 L and Samsung 396 L double door (top freezer), Samsung 653 L side-by-side ("almirah"). Each is drawn by the appliance proxy at the size its source states (depth with the door handle) and priced at the HomeLane Store selling price; the store sells no single-door refrigerator, so that one cites Samsung India, and the side-by-side's size cites Samsung India because the store lists it 61 cm deep instead of 71.6. `npm run add:appliances -w server -- <file.json>` creates or updates such drafts (free-standing: floor mount, no niche requirement); capture thumbnails, then add `--send` to send them for Category check. Each carries a role (fridge1D, fridge2D, fridge2DLarge, fridgeSxS, fridge4D, fridge4DPremium); `export:spacecraft` packs the live ones as `appliances`, which SpaceCraft lists under Valence > Appliances and quotes at their store price.

Lofts follow the Loft CID (V3): a frame-and-shutter loft is a 100 mm-deep frame all round with shutters, sitting on the unit below with its shutters in line with that unit's shutters; the top 100 mm of its height (the library's shutter is H-100-2) is filler space to the ceiling, closed by a loft top filler. The library generator places the frame at the front of a bay as deep as the unit below (parameter `bay_mm`, "Depth of the unit below": 560 on a wardrobe, 330 on kitchen wall units) and draws that unit faintly for context; side panels, top filler and loft base are their own lines. `npm run lofts -w server` re-issued the starter lofts this way and added the kitchen lofts that sit on tall units (`LF-S-2S-750-T`, `LF-S-1S-525-T`, bay 560, priced from the same quote lines as their wall-unit twins). Kitchen lofts mount on the wall units (2000) and tall units (2020); wardrobe lofts on the 2100 wardrobes.

Push-to-open lofts for handleless kitchens (PD, 14 Oct 2026: a Gola kitchen's lofts had handles while its base and wall units had none). `npm run lofts -w server -- --push` adds the push-to-open twin of each kitchen loft from the library's LF&SPO modules (same frame and shutters, push-to-open fronts, so no handle is drawn or costed), at the twin's size and bay: `LF-SPO-2S-750` and `LF-SPO-1S-525` on wall units (roles `loftPush2`, `loftPush1`), `LF-SPO-2S-750-T` and `LF-SPO-1S-525-T` on tall units (`loftPushTall2`, `loftPushTall1`). The handleless wall cabinets were already in the catalogue (`GOLA-W2S-900`, `GOLA-W1S-600`, `GOLA-WLC2S-650`). SpaceCraft v3 and v5 lay a push-to-open loft over any Gola unit once these are live, the handle loft before then. The cost model has no rate for the push-to-open fitting yet, so the estimate leaves it out (the price below does not depend on it).

Fillers and a narrow base (`catalogues/kitchen-fillers.json`): Kitchen Base Filler, Gola Base Filler and Kitchen Wall Filler from the module library at 54 mm, the width HomeLane quoted them, at the height of the units they close beside (720 handle base, 700 Gola base, 600 wall; mounted at 100 and 1400), with roles `kFiller`, `golaFiller`, `kWallFiller`; and the handle line's 200 mm bottle pull-out (`kPullout`), which the kitchen plan uses once where it closes a stretch no 600 unit fits. The wall filler is priced from its quote line (KWF 54 x 330 x 600, Rs …); the base fillers at the estimate (the quote's base filler is 700 high, ours 720). A filler is a front panel only, so its model is as deep as the units it stands between (wall to face). SpaceCraft stretches a filler to the gap it closes (25 to 150 mm) and quotes it as one piece.

Loft closures (`catalogues/loft-closures.json`), as the Frame and Shutter Loft CID V3 closes a loft: Loft Side Panel left and right (`LSP-LEFT-665`, `LSP-RIGHT-665`: a 100 mm side frame with the visible panel on its outer face, in the shutter material, up to the ceiling; roles `loftSideL`/`loftSideR`) and the kitchen loft base with its visible panel (`LBP-K-EP-900`, up to 1800 wide, `loftBaseK`) and with a vertical at the door joint (`LBP-K-EP-WV-2000`, 1800 to 2300 wide, `loftBaseKV`). The library defines these with no fronts, so the generator draws them as the CID does (panels, not boxes). Every frame-and-shutter loft SKU says what closes it (rule `mc.loft-closures`), and a preset with a loft is told when an end is open or nothing is under it (`ps.loft-ends`). SpaceCraft lays them after the lofts: a side panel at every open end of a loft run (not at a wall, not met by another loft) and where a deeper loft steps past a shallower one, made to that loft's depth and height; a base under a loft with no unit below (over the chimney), made to the run's width. The filler space between the loft's shutters and the ceiling (the CID: "minimum 50mm filler space from ceiling to shutter level") takes the Loft Top Filler (`LTF-1000`, the library's LTF: an 18 mm strip in the shutter material, 300 to 2300 long and 30 to 300 high; role `loftTopFiller`, priced at the market-rate estimate x… as no quote has it); SpaceCraft lays one over each stretch of lofts between its side panels, made to its length and to the ceiling. The library gives a top filler's front by its cut size, grain first (w `H`, h `W`); the generator lays it along the module's width (`frontSize`). Partitions: the CID puts a vertical only in a loft base (an extended loft with no unit under it), aligned with a door joint; lofts on wardrobes and wall units stand on those units and each loft's frame already has its uprights at the joint, so no vertical goes there.

`catalogues/props.json` lists 16 styling props (generator `decor.prop@1`: kettle, fruit bowl, utensils, canisters, chopping board, herb pot, books, vases, table plant, tray with candles, wall art, table lamp, photo frame, soap set, towels). The kettle is live at its HomeLane Store price; the rest stay drafts because the store sells nothing comparable. Props stage rooms and stay out of quotes either way.

`catalogues/furniture.json` lists 18 pieces of modern loose furniture from the generator `furniture.modern@1` (upholstery and wood configurable): queen bed (channel-tufted headboard), king platform bed (slatted walnut), 43" TV, 55" and 65" TV with soundbar, 2- and 3-seater track-arm sofas, L-sectional with chaise, lounge chair, round marble, walnut and small walnut coffee tables, a marble side table, 2-, 4- and 6-seater dining sets, a floor plant and a kitchen island with 2 stools. Boxes can carry a corner `radius` (rounded in the viewer, the drawings and the GLB), which is what makes upholstery read as upholstery.

**Your own props and furniture (11 Oct 2026, asked for by PD through SpaceCraft).** Besides the two lists, the export sends SpaceCraft every approved ready-made SKU filed under Loose furniture: Décor as a styling prop, the rest as furniture by category (`furniture.sofas`, `furniture.beds`, `furniture.mandirs` …, with no canvas role). A prop goes to the room its **Room it styles in SpaceCraft** setting names (Size & model, Placement; kitchen, living room, bedroom, bathroom or on a wall); left unset, it is worked out from its name and whether it hangs on a wall. A SKU with an uploaded `.glb` goes out with that model as it is, its stated size and its facing as `rot_y` (degrees); SpaceCraft turns it so its front faces the room and fits it to the size. **Replace model** on a live piece starts a new version with the model you pick; once approved it replaces the piece in every home, which keep its canvas id. Props are in the release's entries now (kind `prop`), so a new one is marked New in SpaceCraft's finder; the first release that lists props takes them as its starting list rather than as new. A flared cylinder (a bowl, a lamp shade) now measures as wide as its wider end, so the fruit bowl goes out at 280 mm, the size it is drawn. `EXPORT_DRY_RUN=1 npm run export:spacecraft -w server -- ../catalogues/starter.json <out.js>` builds an export without recording a release or touching SpaceCraft's files.

Valence prices come from the HomeLane Store (homelanestore.com, Bangalore). `catalogues/store-prices-2026-10.json` names, for each ready-made SKU, the closest comparable store product (same kind of piece, nearest size and material) with its selling price, MRP and link; a piece made of two store products (plant + pot) is their sum. `npm run price:store -w server [-- <prices.json>]` adds each store page as a URL reference, sets the fixed price citing it (confirmed by `ACTOR`), takes the overall size from the SKU's own model, then submits and publishes. Today 17 are live: 16 furniture pieces and the kettle. The 55" and 65" TVs are priced as the TV alone (the store sells no soundbar). The 2-seater dining set and the kitchen island stay drafts: the store has nothing comparable. Everything read from the store that day (1,562 products and options across beds, sofas, chairs, tables, dining, TVs, small appliances, lighting, garden, mirrors and rugs, with price, MRP, size and link) is in `catalogues/homelane-store-prices-2026-10-07.csv`; the rows behind each live price are tagged in `used_for`.

Walls (all Nucleus): 7 PU wall panels and Salvis TV panelling plus 7 storage partitions from the module library (in `catalogues/starter.json`, room "Walls"), drawn by the library generator as a flat board with the design's pattern (Linea grooves, Floret grid and rosettes, Ovalis insets, Salvis frame) and as open-backed partitions with visible shelves and fluted glass on Alpha and Lunar. `catalogues/surfaces.json` holds the surfaces, built by `npm run build:surfaces -w server`: 9 wallpapers HomeLane has quoted (Excelhome, Artisan, Life n Colors; rates in `catalogues/quote-wallpapers-2026-04.csv`, roll price plus install over coverage), interior emulsion paint in 13 shades (Rs … a sq ft, SpaceCraft's quote-calibrated rate card) and E3 fluted panelling (generator `wall.fluted@1`, draft until priced). Wallpaper swatches draw their pattern (`surface.swatch@1` pattern + accent).

`npm run export:spacecraft -w server [-- <manifest> <out.js>]` packs only the live SKUs, at their published price, plus the props, the furniture (each with its store price and source when live) and the live paints and wallpapers. It packs a catalogue for the SpaceCraft prototype through the running API: each SKU's GLB (`model.glb?origin=bottom`, so a wall unit's origin is its underside), size, materials, elevation icon and price. Price is the HomeLane quoted price where a sample quote has the module at that size, else the market-rate estimate scaled by the median quote/estimate gap (x… on 29 modules: the rate card's multiplier underprices HomeLane's list). Default output: `../SpaceCraft Alterego/prototype-3/data/hl_catalogue.js`. It packs each SKU's live version even while a newer one waits for Category check, at the size of the model as it is built now, and marks units built to stand under a counter top (`counter_top`: kitchen, vanity or board; `basin`: sink or counter-mount), which SpaceCraft lays the top (and basin) over.

**One live catalogue, in releases (11 Oct 2026).** SKU Creator keeps the live catalogue; SpaceCraft gets it as numbered releases (`services/catalogue.ts`, `db/migrations/014`–`015`, table `catalogue_release`). Every `CATALOGUE_SYNC_MINUTES` (default 10; 0 turns it off) the server compares a fingerprint of the live catalogue with the last release and, when an approval, a new version or a discontinuation changed it, runs `export:spacecraft` (Sync now on the Live catalogue page runs it at once; one at a time). Each release records what went out, what was added, changed (version or price) and removed since the last one, and every SKU released once that isn't live now (retired: discontinued, or off the canvas) at the version it last went out at (`services/releaseDiff.ts`, tested). The export also: leaves discontinued SKUs out of the live items (their version stays published, so it checks the SKU's status); ships the retired units and presets in `HL_CATALOGUE.retired`, marked discontinued, so a home designed with one still shows it; writes `data/hl_catalogue_release.json` (the manifest SpaceCraft polls) and `data/catalogue_impact.json` (every saved home that uses a retired SKU, with its designer, Roster ID and whether a quote is locked); and sets `data/hl_catalogue.js?v=r<release>` in SpaceCraft's `editor.html`. Since release 30 (17 Oct 2026) loose furniture's models and pictures are files beside the catalogue: `data/models/<id>.glb` and `data/thumbs/<id>.png` (SKU Creator's thumbnail), each addressed with a hash of its content. They were 49 of the file's 56 MB, and every page parsed every one of them on opening. The catalogue is now 6.2 MB, and SpaceCraft loads a piece's model when it is placed. The cabinet units keep theirs inline (4.5 MB; v5 serves them from this file); styles' finish images go to `data/finishes/`. A file no piece uses any more is removed. A model's bytes depend only on its geometry (since 18 Oct 2026: a part is named in the GLB by its place in the model, not by its id, which comes from a counter that runs on across the process), so the same SKU exports as the same file and the same address every time; before that every export re-addressed all 357 models, and two exports could not be compared (`services/rules/glb-determinism.test.ts`). Designers are told (`services/catalogueImpact.ts`, after every release and on every scheduled check, so a fix clears without waiting for a release): the report SpaceCraft shows (its start screen's **Needs attention** by designer, a banner in the home, Lock quote held, Replace offered) and, for a Roster home, an ask on the home in Roster for its designer (`action.raised`, role `designer_1`, action `CAT-<code>-r<release>`, due in two days), closed with `action.closed` once the design no longer uses the SKU. Which asks are open is kept per ledger (`catalogue_roster_action`, migration 016); `ROSTER_LEDGER` (default the sandbox, `off` to stop) says where. Tested end to end on 11 Oct 2026: SR2FD1TD-900 discontinued (release 4: 5 homes, asks raised on Ben-T-3020000002 and 03 on a throwaway ledger), then reinstated (release 5: asks closed).
API: `GET/POST /api/catalogue/sync` (Sync now takes a localhost `ledger` for a test), `GET /api/catalogue/releases`, `POST /api/catalogue/releases` (the export), `POST /api/catalogue/impact` (the homes and asks, now).

## Concepts from outside photos

A **concept** (`sku.origin = 'concept'`, 11 Oct 2026, asked for by PD) is an item made from an outside photo so designs can show things the catalogue doesn't make yet: a mandir, a false ceiling design, a jaali screen, a console. It is a Valence SKU, `fixed` when bought ready-made or `site` when built on site, and wears a **Concept** badge. It is not a HomeLane catalogue product.

- **Its look comes from the photo.** The generator `concept.composed@1` (`packages/core/src/generators/composed.ts`) builds it from parts laid out at a design size: boxes, rods, balls and boards cut to an outline. Outlines can be arches (round, segmental, pointed, scalloped), rounded or round, with an opening or a jaali (circles, diamond, quatrefoil, lattice, slots, sun) cut through (`packages/core/src/profiles.ts`; a jaali is capped at 140 holes to keep the GLB light). It is built to the stated W x H x D, and the parts scale to it, boards keeping their thickness. Cut boards are a new part shape, `extrude`, in the 3D view, the plan and elevation drawings and the GLB SpaceCraft loads (`services/glb.ts`).
- **Its size and price come only from a link or from you.** A link pasted in the chat is read into it as a file (`services/creator/linkPage.ts`, `links.ts`): the page's text, the product data shops put in it (JSON-LD) and its main photo, public web pages only. A value cited to a link is checked against the page text, like a PDF's; sizes in cm, inches or feet count. A page built entirely by scripts has too little text to read, so paste its sizes and price instead. A concept can't be approved until W, H and D are stated and its parts are laid out (migration `018`).
- **In the chat**, Claude creates it (`create_sku` with `origin: concept`), then lays out the parts with `set_shape`. A change ("arch taller, bells either side") resends every part. A false ceiling whose layout fits can use `ceiling.falseCeiling@1` as site work instead.
- **Things that move** (18 Oct 2026, after Create could not draw the Amara recliner). A part can belong to one pose, `pose: 'closed'` or `'open'` (a folded footrest panel, an extended footrest), and can `tilt` in degrees about the left-right axis (an angled headrest, a raised footrest). The stated W x H x D is the **closed** size, which is what SpaceCraft gets; the open pose may reach past it, up to twice the design box. A concept with any pose gets a SKU-level **Pose** option (closed or open) that `set_shape` adds, and `look_at_model` can look at either. `set_shape` reports the open reach and says when the closed model misses the stated size by more than 3%. Parts are still boxes and cylinders, so arms, stitching and a control pod stay simplified. A chat turn's reply is its last text; what the model wrote between calls is shown as working (`services/creator/fold.ts`). Tests: `services/rules/poses.test.ts`.
- **Not yet in SpaceCraft.** The export still takes furniture and props from its curated lists, so a concept reaches the canvas only once it is listed there. Placing site work in SpaceCraft (a false ceiling drawn per room and priced from its SKU, made-on-site lines in the BOM and quote) is the next step.

## Kitchen styles

A kitchen style (11 Oct 2026, asked for by PD) says which shade goes where in a kitchen, so a design can be two-tone the way HomeLane's own kitchens are:
- the base, wall, loft and tall units (lofts follow the wall units and tall units the base units unless the style says);
- open shelves and accents, and the counter;
- its backsplash, open shelves and glass fronts (and, for reference only, the handles its photo shows: a style sets colours, while handles or Gola stay with the units, chosen from the customer's preferences, so applying a style never swaps units);
- the moods a brief matches it by (`packages/core/src/kitchenStyles.ts`, table `kitchen_style`, migration `019`).

Each style cites the HomeLane design it is taken from. **Kitchen styles** in the top bar shows each one as a front view painted in its shades, with its places, source and any problem. A Category checker approves them (in Checker mode, one at a time or **Approve all proposed**) under the same maker-checker rule as versions, and can retire or reinstate them. Editing an approved style sends it back for approval. Approved styles go to SpaceCraft with the catalogue (`HL_CATALOGUE.kitchen_styles`: each place's shade, colour, finish, whether it is glossy and whether its code is pending, the counter's stone (granite, quartz or marble), made by `canvasStyle` in `@sku/core`; release entries of kind `style`; an approval or change triggers the next release).

The first 20 come from the 20 designs on page 2 of homelane.com's modular kitchen gallery (`catalogues/kitchen-styles-homelane-com-2026-10.json`, added with `npm run add:styles -w server -- <file>`). Their 32 new colours (17 matte laminate, 12 High-gloss laminate, 3 stones) were read off each design's photo. They are shades marked **from homelane.com designs (code pending)** (`shade.source`, `source_url`). Their display colours are approximate, and their codes come with the Core Finish Sheet. Where a photo differs from its design's text (Imperial Blue's wall units are blonde wood, not white), the style follows the photo and says so. Ten styles are glossy, and kitchen units' shutters offer only laminate, acrylic and PU so far; each such style says so until the units offer High-gloss laminate.

**Marble, ballpark (11 Oct 2026).** Marble counters and walls had no price anywhere, so the market rate card has stone slabs now (`MARKET_RATES.stone`: black granite, Indian white marble, black Nero Marquina-type marble, each with its sources: Design Cafe, Studio Matrx (June 2026), The Interior Company, IndiaMART listings). `marbleBallpark` (`kitchenStyles.ts`) turns them into a ballpark:
- a marble counter is SpaceCraft's counter line (about ₹… a running foot from HomeLane quotes, for black granite) scaled by the marble's slab price against black granite's;
- marble on a wall (a backsplash or feature wall) is the slab at 1.6 to 2.1 times installed (Studio Matrx).

White marble comes to about ₹… a running foot as a counter (₹… to ₹…) and ₹…/sq ft on a wall. Black marble comes to about ₹… a running foot and ₹…/sq ft. Both are in line with the ₹… to ₹…/sq ft that market guides give for installed marble counters. These are market ballparks, not HomeLane rate-card prices, and they say so. A marble counter in a kitchen style carries its ballpark to SpaceCraft (`counter.ballpark`), and the Kitchen styles page shows it.

### Wardrobe styles

Styles are for a room now (`kitchen_style.room`, migration `020`; the page is **Styles** in the top bar, with Kitchens and Wardrobes). A wardrobe style sets:
- its shutters;
- a second colour and where it goes (`pattern`):
  - `outer`: the outer doors;
  - `band`: a band across the middle;
  - `split`: top in the shutter colour, bottom in the second;
  - `blocks`: blocks of both;
  - `frame`: a frame around the shutters;
- insert panels (mirror, lacquered or smoked glass);
- the loft, which follows the shutters unless the style says;
- open shelves and drawers;
- the profile (black or brushed metal).

Like handles, its doors (sliding, hinged, walk-in) only record what the photo shows. The page draws each as a wardrobe front view.

The first 19 come from 19 of the 20 designs on homelane.com's wardrobe gallery (`catalogues/wardrobe-styles-homelane-com-2026-10.json`). Contemporary Oasis is left out because its photo barely shows the wardrobe. They add 25 new colours, marked from homelane.com designs (code pending): 16 laminate, 4 High-gloss laminate and 5 glass. When they were added, wardrobe shutters offered only laminate, acrylic and PU, so 13 styles needed High-gloss laminate, mirror or glass. The re-issue below added those finishes. Approved wardrobe styles go to SpaceCraft as `HL_CATALOGUE.wardrobe_styles` (`shutter`, `second`, `insert`, `loft`, `accent`, `profile` and `pattern`; glass and mirror places say so). SpaceCraft paints a bedroom's wardrobes and lofts by them, door by door for the pattern (its docs/15 section 6).

### TV unit styles

A third room, `tv` (migration `021`). A TV unit style sets:
- the console and drawers;
- the back panel behind the TV (laminate or stone);
- tall and wall cabinets (as the console unless the style says);
- open shelves, boxes and the top;
- glass display fronts and their profile.

The first 17 come from the TV and entertainment units on page 2 of homelane.com's living room gallery (`catalogues/tv-styles-homelane-com-2026-10.json`). Scandinavian and Chic shows no TV unit, and the two study tables aren't TV units. Most of their colours were already added by the kitchen and wardrobe styles; five are new, code pending. Live TV-unit modules are filed under Storage & Other Modules itself, which is what "offered" is checked against. Approved TV unit styles go to SpaceCraft as `HL_CATALOGUE.tv_styles` (`base`, `wall`, `tall`, `accent`, `insert`, `profile`), and SpaceCraft paints a living room's TV wall by them (its docs/15 section 7).

### High-gloss laminate and glass on shutters (11 Oct 2026, asked for by PD)

Shutters now offer High-gloss laminate and Glass besides laminate, acrylic and PU. Wardrobes also offer Mirror. This lets the styles' glossy, glass and mirror colours be chosen on real units.
- New SKUs get them from the start (`DEFAULT_SLOT_FINISHES` in `services/repo.ts`).
- Live kitchen units, lofts and wardrobes were re-issued with them by `npm run add:shutter-finishes -w server -- --send`: a new version each, sent for Category check. List first without `--send`; `--only <code>` does one. `--living` adds the living-room modules (Storage & Other Modules itself: the TV unit parts); run on 11 Oct 2026 for the 21 live ones.
- Prices are not changed: a shutter in a dearer finish still carries the unit's approved price, and pricing by finish is still to come.
- Costing prices a lacquered glass face (a Glass shade named lacquered, or Saint Gobain LG) at the lacquered glass rate, not as clear float glass (`finishFamily` in `costing.ts`).

### What a made-to-measure SKU is not asked for (11 Oct 2026)

- **Its size is never asked for.** It comes from its generator at the default parameters. The editor shows it ("From its parameters"), and a new parametric draft is saved once when it is made (`settleNewDraft`), so its size is there from the start.
- **Its price is filled in when nobody has stated one.** A made-to-measure SKU outside the module library (the older template generators: hinged wardrobe, base, wall and tall units) gets a price on save the way library modules do when no quote has them. The price is the market-rate estimate of what it is built from, times the median gap to HomeLane's quotes (`generatorPrice` in `services/rulebook.ts`). It cites the market rate card, which also gives it a reference. It is an estimate, so it waits for one click to confirm (or a stated price), and a price someone stated or confirmed is never replaced.

### Made to measure in SpaceCraft (11 Oct 2026, asked for by PD)

A unit whose SKU allows a range of widths, heights or depths goes out to SpaceCraft with what it needs to be made to the space, drawn and priced (`export-spacecraft.ts`, `packages/core/src/sizes.ts`):
- **`sizes.w`, `.h`, `.d`** hold `min`, `max`, `step` and `built`, in the model's own size. They come from the version's `width_mm`, `height_mm` and `depth_mm` parameters, which for a Nucleus module are the module library's (`All_Cabinets.csv`). In release 13, 89 of the 106 units on the canvas can change width, 91 height and 68 depth. Examples:
  - the 2-shutter hinged wardrobe: 700 to 1200 wide in 5s, 1800 to 2250 high;
  - the sliding wardrobe: 1500 to 2200 in 50s;
  - a corner base unit: 650 or 950.
- **`sizes.at`, `.at_h`, `.at_d`** hold `[size, cost]` pairs: the unit's cost from its cut list at market rates (`/api/versions/:id/costing.json?width_mm=` and so on). It is costed at every allowed size when there are 12 or fewer, else about every 50 mm on its steps, with both ends and the built size. The value is null when the unit has no cut list.
- **`sizes.shape.x`, `.y`, `.z`** hold each drawn part's extent on that axis at the fewest sampled sizes whose straight lines stay within 0.5 mm of every sample (`simplifyShape`). Height is measured from the unit's underside, as its GLB is. Parts are matched by order and kind (`partSignature`), and a size where the generator lays different parts is left out. SpaceCraft draws the model at any size from these: a door grows, a handle or side panel keeps its size. All units together add about 65 KB.
- **`finishes`** holds `{ base, cost }`: the unit's cost in each shutter finish its shutter slot offers. It is costed with a shade of that finish in the slot (`costing.json?slot.shutter=<shade>`; glass with a lacquered glass shade), and `base` is the finish its price is for. For a 2-shutter wardrobe: laminate 49,420, high gloss 50,710, mirror 51,830, lacquered glass 63,160, acrylic 63,230, PU 85,950.
- **SpaceCraft's price** for a unit made to another size or in another finish is its published price times the cost ratio on each axis and for the finish. This follows what the unit is made of, so it is not pro rata: a 2-shutter wardrobe costs …% more at 1200 than at 1000, not …%, and a 3-drawer base unit jumps between 500 and 550 where its drawer hardware changes. It is an estimate from market rates. SpaceCraft's designer panel says so, and its quotation shows only the price.
- A release compares versions and prices, so these fields changed nothing in releases 12 and 13.

### Cost and margin (13 Oct 2026, asked for by PD)

PD's policy is a gross margin of …%, ideally …%, in all cases. It lives in the market rate card as `pricing.policy`, together with the modular discount SpaceCraft gives (…%).
- **A unit's full cost** is what it costs to make (its cut list at market rates, as before) plus delivery and fitting (`delivery`: packing, transport by packed volume, installation and site consumables). Delivery and fitting use Roster's rates, marked assumed until finance sets them. A **piece** has no back, bottom, shelf or drawer, nothing that opens, and under 1 sq m of board: a filler, or a side, top or base panel. It costs less to deliver and fit than a **cabinet** (`unitKind`).
- **Costing tab:** shows to make, delivery and fitting, and the full cost. Under them, *Margin on its price* shows the SKU's own price at …%, a third and …% off. It also gives the list price that holds the band (`holdPrice`): …% at …% off, about …% at a third off, …% at …% off.
- **Export:** each unit carries `cost` (make, deliver, full, kind, by line), `finishes.make` and `price_check`, and the catalogue carries `pricing_policy`. SpaceCraft uses them to stop the discount at the floor. The same unit costs go to Homebook in its one catalogue, `OMS Alterego/oms-console/src/data/hl-catalogue.js` (since 17 Oct 2026, in place of `sku-costs.js`): every live SKU from `GET /api/catalogue/homebook.json` (`services/homebook.ts`: room, group, state, finishes, parts from its own costing), each unit with its cost, written by `scripts/homebook-catalogue.ts`.
- **Release 18 (13 Oct 2026)** was the first with costs. 92 of 104 unit prices are under …% at …% off, 6 are inside the band and 6 above it. The median unit earns …% at …% off, …% at a third off and …% at …% off, and the median price that holds the band is 1.22 times today's. Lofts, the 600 single wall unit, kitchen base fillers and the push-open base lose money at …% off, mostly from a cabinet's flat ₹… of packing, fitting and consumables.
- No price was changed. A new list price is PD's call, through a new version and Category check.

### TV walls and living storage (13 Oct 2026, asked for by PD)

Seventeen TV-wall and living units were added from the module library (`catalogues/living-tv-range.json`). Before this, the catalogue built a TV wall from two 900 mm base units, one floating drawer and a few panels. The new units follow the current Entertainment Unit V4, STORIO M composite entertainment, Ventana, Open Tall Suspended and Mondrian documents:
- **Hanging, full-width consoles** (`tvHanging`, wall-hung at 400 mm):
  - FES-3DRTOSPO-1500, 3 drawers under open storage;
  - FES-6DROSPO-2100, 6 drawers with open storage;
  - FOES-B3DRPO-1800, open over 3 drawers;
  - FES-4DROSPO-1800, a slim one with 4 drawers.
- **Floor consoles** (`tvConsole`):
  - FEB-2S4SDRTOSPO-S-2100, 2 doors and 4 side drawers under open storage;
  - FEB-2DR2SOSPO-S-1800, 2 drawers and 2 doors;
  - FEB-5DROSPO-S-1500, 5 drawers;
  - VB1SS-S-1500, the Ventana with one sliding door.
- **Wall units over the TV** (`tvWallUnit`, from 1650 mm): FEW-3P2S-1800 and FEW-4P2S-2100, with partitions behind sliding doors.
- **Side units:**
  - TO1FS3RSB-S-400, open with a back panel, quoted at ₹…;
  - TOL2DRPO-S-450, an open ladder with 2 drawers;
  - CES-T-2WS-S-600, tall with 2 doors.
- **TV panels** (`tvWallPanel`, centred on the CID's 1000 mm TV centre): Salvis SWPTV32-900, SWPTV42-46-1200 and SWPTV46-50-56-1500. Any other back panel up to 2100 x 1200 is the live WP-HP-SQ-1200, made to measure.
- **Full-height feature unit:** Mondrian MFH-S-V1-1500.

They are waiting for Category check, priced the usual way (estimate x…; the open side unit at its quote). Most earn …% at a third off and …% at …% off. Below that:
- the open side unit, at HomeLane's ₹… earns …% at a third off;
- SWPTV42-46-1200, just over 1 sq m, carries a cabinet's delivery and fitting and earns …%;
- the two wall units earn about …%.

**Composite TV units** (`tvComposite`, wall-hung at 400 mm; added on PD's word, 13 Oct 2026). The library generator now draws them as the Composite TV unit CID does (`compositeTv` in `packages/core/src/generators/nucleus.ts`), not as one 430 mm deep box behind the TV:
- the hanging drawer console, 218 mm high and 450 deep with the counter;
- above it, the Salvis back panel (6–9 mm, drawn 9, with its raised border);
- design 1 (FES-2DRWSWP-1200 and FES-3DRWSWP-1800, ₹… and ₹…): a 300 mm top row 200 deep, open between two shelves, with a lift-up unit on gas struts;
- design 2 (FES-1DRWOSWP-1500, made 1200 to 1500, ₹…): a 200 mm deep Salvis open unit with two shelves beside the panel, and an 18 mm shelf across the top.

They wait for Category check and earn …% at a third off.

**Left out:** the wall-panel frame quoted with the front paneling (WPF-HP-SQ).

### More kinds of wardrobe (13 Oct 2026, asked for by PD)

Eleven wardrobes were added from the module library (`catalogues/wardrobe-range.json`, `add:modules`, then `publish:catalogue` with `ONLY=`). They follow HomeLane's own wardrobe designs (13 of the 19 in its gallery slide) and the current CIDs:
- **Sliding:**
  - INSW-3DR-2400, a 3-door inset slider, 2250–3000;
  - OLSW-3DR-2400, a 3-door overlay slider;
  - OLSW-2DR-LSE-1800 and OLSW-2DR-RSE-1800, 2-door overlay sliders extended on the left or the right.
- **Hinged:**
  - FHW-3S-RIGHT-1800, the right-hand twin of the 3-door Fusion;
  - HW2ED-2S-900, two doors over 2 drawers;
  - HW3ED-1S-600, one door over 3 drawers;
  - HW2SED-2S-1200, two doors over split drawers;
  - HW-T-4WS-900, four doors, two over two.
- **Open:**
  - HW1FS4RS-NS-600, an open unit with 5 shelves;
  - HW-OT3ED1FS3RS-S-600, an open tall unit over 3 drawers, quoted at ₹….
- **Waiting for Category check.** Priced the usual way: the quoted price where a quote has the module at that size, otherwise the market estimate x…. At …% off they earn …%, just under the floor, like most of the catalogue. Once approved, the next release carries them to SpaceCraft.
- **Push-open twins.** A push-to-open unit with no quote line of its own takes its handle twin's quoted price times what HomeLane's quotes charge for push to open: quote Q2 has the same loft both ways at 900 x 800 (`LF&SPO-2S` ₹… `LF&S-2S` ₹…), so x…. The push-to-open lofts went to Category check at ₹… (2-shutter, from ₹…) and ₹… (1-shutter, from ₹…), each recorded with both quote lines. Like a mirrored price, it stays out of the estimate factor.
- **Mirror twins.** `publish:catalogue` now gives a left- or right-hand unit with no quote line its twin's quoted price, recorded as such. FHW-3S-RIGHT takes FHW-3S-Left's ₹…. A mirrored price stays out of the estimate factor. On a full run, the live GOLA-BBC1S-LEFT-1150 would follow its quoted right-hand twin, from ₹… to ₹….
- **Open units show their shelves.** The library generator now draws the shelves an open unit's name states ("1 Fixed Shelf 4 Removable Shelf"), or four in a tall open unit. Over a bank of drawers with open space above, it draws the removable ones there. OW-1RS-300 and VOW-1RS-200, which say "1 Removable Shelf", gain that shelf in the next release; the open microwave unit stays clear.
- **Left out:**
  - the L-corner hinged wardrobe (HWLC-2S): the generator lays its second door behind the unit;
  - the open chamfered end units (HWCOCU): drawn without the chamfer;
  - the Armadio walk-in shells (FTC-S*): bare frames whose internals the Versa Armadio PID configures separately;
  - the 4-door sliding-folding 4DSF-1600, live but priced per running foot, which the SpaceCraft export doesn't carry.

### HomeLane sofas as they look (16 Oct 2026, asked for by PD)

PD: "I want the look and feel to be exactly as the sofa in the photos ... so that every sofa we build, in visualisation, looks exactly as meant to be." HomeLane holds no 3D files of its sofas, so each design is modelled from the store's own drawings and renders; PD chose this over image-to-3D (no outside service, every fabric exact, light models).

- **One mesh builder** (`packages/core/src/mesh.ts`, `partMesh`): every part shape is tessellated once, the same for the 3D view (`web/src/three/Viewer3D.tsx`), the card pictures and the GLB SpaceCraft loads (`server/src/services/glb.ts`); before, the web and the export built meshes separately. UVs are in metres along the surface.
- **New shapes** (`packages/core/src/ir.ts`): `cushion` (soft corners, faces that crown up to the stated size, button tufting pressed in: `tufts`), `lathe` (an outline turned round the vertical, for legs, feet, bolsters, poufs), `tube` (round a smooth centre line: piping, bent metal), `bevel` on `extrude` (a shape cut to a side or front outline with its edges rounded over: sculpted arms, raked backs), and `rot` on any part. `partExtent` boxes a turned part round its turned corners.
- **Fabrics** (`packages/core/src/fabric.ts`): a part with finish `fabric` names its kind (`linen`, `velvet`, `boucle`, `leather`, `chenille`); each has a tiling normal map drawn in code at its true scale and its own roughness, sheen and coat. The 3D view shows them; the GLB carries the normal map (a PNG, `server/src/services/png.ts`) and scaled UVs.
- **The sofa generator** `furniture.hlSofa@1` (`packages/core/src/generators/hlSofa.ts`, designs in `generators/hlsofa/`): the 12 HomeLane Sofas (Mavaro, Aurelia, Novara, Elara, Sereno, Valora, Siena; Regal, Zenith, Verdant, Royal Chester, Oasis), every configuration the store sells them in (`data.ts`, sizes from the store's dimension drawings for the newer range and the page data for the older one), built from an upholsterer's kit (`kit.ts`). Fabrics: the newer range's 18 JB, Magic and Napoli colours, the older range's Gold, Diamond and Ruby velvets and PU, each at the store's swatch colour. The model reports its fabric's grade, so the older range's SKUs are priced composite: the Gold price plus the Diamond or Ruby premium.
- **Checking a model against its photos without a browser**: `npx tsx src/scripts/render-ir.ts <generator> '<params>' out.png front,side,3q` (server folder) renders the same meshes from a product photo's angles.
- **SKUs**: `npm run add:hl-sofas -w server -- ../catalogues/hl-sofas-2026-10-16.json` creates one draft per design and configuration (47; Sereno's sofa cum bed is not modelled yet), citing the store page and drawing, sized from the model, offering only its range's fabrics on sale.

### HomeLane beds as they look (16 Oct 2026, asked for by PD)

PD: "build all these beds into the configurator" (homelanestore.com > HomeLane Beds). Modelled the way the sofas were, from the store's own photos, so each bed looks as it is sold.
- **The generator** `furniture.hlBed@1` (`packages/core/src/generators/hlBed.ts`, designs in `generators/hlbed/`): 17 designs in four families.
  - Savannah velvet, hydraulic storage: Vertical Channel, Bruno, Gemma, Stella (wingbacks: square blocks, square button tufting, diamond tufting), Halo, Maximus, Yang, and Apex (no storage, on legs).
  - JB, Magic and Napoli fabrics: Alora, Aurora, Liora.
  - Solid sheesham: Ardenwood, Oaklyn, Lynora.
  - Laminate: Engwood 1, 2 and 3.
- **Sizes** (`hlbed/data.ts`, each with its source):
  - Each page states one size; its vendor code says which (QSB queen, KSB king). The other size's width is derived (305 mm, the 60 against 72 in mattress) and marked so.
  - The Savannah range's page size is the base, not the whole bed: Bruno's page gives the same 1865 x 2065 as its storage box, and Halo's storage inside (2070 long) can't fit a 2100 bed that includes its headboard. Those beds are the base as stated plus the headboard behind it (and wings beside it), as drawn; their overall size is recorded as an estimate.
  - The Engwood frames (the page states only the 1830 x 1980 mattress) are estimated from the photos. The Category checker confirms each estimate.
- **Fabrics and finishes:** the 18 Sarom Savannah colours (sampled from the store's swatch images), the JB, Magic and Napoli fabrics each design is sold in, sheesham as photographed, and the three Engwood laminates. **Wood grain** is new: a part can carry a `wood` surface on any finish, a grain map drawn in code at its true scale, in the 3D view and the GLB (`fabric.ts`).
- **Shown dressed:** a mattress (the store's 60 x 78 or 72 x 78 in), duvet, pillows reclined on the headboard and a throw, never white (`hlbed/kit.ts dressing`). The store sells every bed without a mattress; the notes say so.
- **SKUs:** `npm run add:hl-beds -w server -- ../catalogues/hl-beds-2026-10-16.json` creates or updates one draft per design, size and headboard height (41), citing the store page, at the store's selling price (the same in every colour). Tests: `server/src/services/rules/beds.test.ts` (every design modelled and to size at every size and height, bedding inside the bed, never white, under 70k triangles, the catalogue file matches the designs).
- **Lighter meshes:** a cushion's surface is subdivided only as far as its swell shows (`mesh.ts`), so a plain box costs its rounded edges only. A bed's GLB is about 620 KB (it was 815); the sofas get lighter too, and look the same.

### Create at the strength of the bed chat (17 Oct 2026, asked for by PD)

PD: "Let's first create as strong as this chat." The Create chat now does on any store page what the Claude Code session did for the HomeLane beds.
- **It reads a store page fully** (`services/creator/linkPage.ts`):
  - the product data: Magento's configuration (the HomeLane Store), Shopify's product data, or schema.org Product data;
  - from it, every option (size, colour) with each colour's swatch hex or swatch picture, every variant's selling price and MRP, and a photo of each colour;
  - up to six photos, the main colour's angles first, duplicates skipped;
  - a listing page gives its products' links.

  The store's image CDN answers "Payment pending", so photos are read from the store's own `/media/` path.
- **New tools** (`services/creator/tools.ts`): `read_page` (any page, photo or PDF, by Claude itself), `set_recipe`, `look_at_model`, `sample_colour` and `make_size_variants`.
- **Any bed as data** (`furniture.bedRecipe@1`, `packages/core/src/generators/bedRecipe.ts`). It is built with the same kit as the 17 hand-modelled beds, to the SKU's stated size, and shown dressed. A recipe gives:
  - the headboard's outline: straight, rounded, arch, wingback, framed, wrap, or a shaped top drawn through heights (a wave, a cloud);
  - its face, in one of 16 patterns: channels, scalloped channels, shell, blocks, square or diamond tufting, sunburst, a row of buttons, slats, carved diamonds, herringbone, shelves, cane;
  - its band, wings, frame and trim;
  - the base: a storage box, drawers, rails on legs or a platform, with its storage and a crisp or soft bolster edge;
  - a footboard, and the legs: block, bun, metal, tapered or turned wood;
  - the material, and every fabric it is sold in with its colour.
- **It looks at its own model** (`services/render.ts`, a small software renderer: depth buffer, soft light, edge lines, a floor shadow):
  - The store photo is set beside the model in one picture, its margins trimmed, and each view is framed to the model.
  - Claude names every difference and corrects the recipe.
  - The server won't end a turn while the model has changed since its last look. A model made in a turn is looked at twice (one correction round).
  - Each look shows in the chat under its action.
- **Colours:** the page's swatch hex wins. Otherwise `sample_colour` averages a region of a swatch or photo (macOS `sips`, linear light).
- **Sizes:** after the first size, `make_size_variants` copies the SKU into each other size the page sells. Each size and price is cited and checked against the page, and a size with nothing accepted is not made. When the page states only one size's dimensions, the other stays unset and Claude asks for it.
- **Trial (17 Oct), the Durian Ripple bed** (a cloud headboard, a bolster base, bun feet; not one of the 17). From the link alone it made:
  - the King, at 2100 x 2260 x 1080 and ₹… both cited to the page;
  - the Queen, with its price, asking for its size.

  It took two looks and a correction, then fixed feedback in PD's words in one more turn. The three turns cost $0.61 on Sonnet 5.5. The trial chats and SKUs were deleted.
- **Tests:** `server/src/services/creator/recipe.test.ts`. It checks that every outline, face, base and leg builds to size under 70k triangles and is never white by default, that the server's picture is drawn, and that the store's product data is read.
- **Not yet:** a sofa recipe (other bought-in furniture is laid out with `set_shape` and looked at the same way), and fabric weaves.

### Paint, and wood instead of grey (17 Oct 2026, asked for by PD)

PD: "10 to 12 paint options that we can apply in SpaceCraft"; and "the grey texture makes it look very dull ... move it to brown ... the standard laminate shade, something that feels like it's actually a wooden product".
- **Twelve paints, one SKU per colour** (`catalogues/paints-2026-10.json`, `npm run build:surfaces -w server -- ../catalogues/paints-2026-10.json`):
  - colours: Sand Beige, Greige, Warm Taupe, Sage Green, Olive, Deep Teal, Powder Blue, Midnight Blue, Terracotta, Dusty Rose, Mustard Ochre, Charcoal;
  - premium emulsion, matt, at the rate card's Rs … a sq ft;
  - no whites;
  - three new shades by migration `032`.

  Every paint colour is representative until a paint maker's shade card is matched, and `shade.source` says so. The first paint SKU, PNT-INT-PREMIUM-MATT with 13 colours, stays live for the homes that have one of its colours.
- **SpaceCraft reads every paint SKU:**
  - the Surfaces palette and the room panel show the one-colour paints;
  - a room is priced at the rate of the SKU carrying its shade (`engine/quote.js` `rateFor`), and the coverage check counts that SKU.
- **Wood instead of grey** (`npm run set:default-shade -w server`, `server/src/scripts/set-default-shade.ts`):
  - every live unit whose fronts defaulted to Chalk Board or Ash Grey gets a new version defaulting to the Core Finish Sheet's Straight Pine (LW-SU-S-7254SD), with PD's words as the evidence;
  - only the default moves; every shade a unit offered stays offered;
  - units with a version already open are left alone.
- **Wood looks like wood in 3D:** a front in a wood shade that has HomeLane's own finish image shows that image (`web/src/three/Viewer3D.tsx`, `isWoodShade` in `packages/core/src/fabric.ts`). The GLB stays a flat colour, since an image per unit would add megabytes to SpaceCraft's catalogue.
- **Everything waits for Category check.** Only the Category team approves; `PD via Claude` is not on it.
- **Presets after a part's new version:** approving a part's new version leaves every preset pinned to the old one failing its check ("refresh it"). `ACTOR=<who sent it> npm run refresh:presets -w server -- [--front <shade>] <codes>` swaps each part for its live version in the same place, re-prices the preset and sends it for Category check. `--front` also moves the preset's own fronts, which its 3D is coloured by, off grey.

  On 17 Oct it refreshed the four live presets and the five showcase walls onto the Straight Pine parts, at unchanged prices.

### An AC, fans, lights and their wiring; curtain designs (17 Oct 2026, asked for by PD)

PD: "add one air conditioner in the catalog ... 1-2 ceiling fans ... some fancy lights along with wiring. Pick from the HomeLane store"; and "change the curtain colours and patterns from the option".
- **`fixture.electric@1`** (`packages/core/src/generators/fixtures.ts`) draws each at its stated size:
  - a split AC's indoor unit;
  - a ceiling fan: its size is its sweep, with three to eight pitched blades, hung from the ceiling;
  - a wall light with one or two heads (glass globe, frosted bell, cone, fabric or metal shade);
  - a wiring point: the box cover where new wiring ends (site SKUs).
- **Five fixtures from the HomeLane Store** (`catalogues/fixtures-2026-10.json`, `npm run add:appliances -w server -- ../catalogues/fixtures-2026-10.json`, categories by migration `033`):
  - a Samsung 1.5 ton split AC;
  - two Kuhl ceiling fans, 1400 mm (5 teak blades) and 1200 mm (3 brown blades);
  - two Wipro BeuHome wall lights, two glass globes and one frosted bell.

  The AC's store page has no indoor-unit size (its size fields hold weights), so its size is Smartprix's. No fan page states a drop, so 400 mm is assumed and left unconfirmed for the checker.
- **Their wiring, per point** (`catalogues/electrical-2026-10.json`, `HOLD=1 npm run build:surfaces -w server -- ../catalogues/electrical-2026-10.json`):
  - the store's AC point (SER-10-6052, Rs …). Its page says up to 5 m from the DB in the title and up to 10 m in the description;
  - the 1.5 sq mm wiring for a fan or light (SER-10-6051, Rs … "per no.", taken as one per fixture until the checker confirms what a no. covers).

  Both exclude the switch and socket plates. The store's "Accent Wall Light" service is the BB light itself, with wiring excluded, so it is not used as wiring.
- **Curtain designs** (`npm run add:fabrics -w server -- ../catalogues/curtain-fabrics-2026-10.json [--send]`, `server/src/scripts/add-fabrics.ts`):
  - the TYD eyelet curtain offers 15 designs (9 solids at Rs … a panel, 6 patterns at Rs …) and the sheer offers 3;
  - each design has its colour (a pattern: ground and print), pattern kind, store page and a swatch cut from the store's photo (`catalogues/fabrics/`, saved as a photo reference);
  - designs on a white, cream or near-white ground are left out.
- **To SpaceCraft** (`export-spacecraft.ts`):
  - `fixtures[]` with role (acSplit, ceilingFan, wallLight), mount and mount height (usual practice, labelled), model and picture as files;
  - `wiring[]` with a rate per point and the roles it goes with;
  - `furnishings[].fabrics` with each swatch in `data/finishes` and `price_k`, which scales the curtain's price.

  The export was checked by a dry run on a copy of the store. SpaceCraft's placement and the fabric chooser are Spacecraft Max v3's.
- **Everything waits for Category check** (7 new SKUs, 2 curtain versions).

### Beaded TV wall, from a photo (17 Oct 2026, asked for by PD)

PD sent a photo of a TV wall: "can you add beaded wall paneling in the catalog and actually add this in the 02 client home". It shows a rounded plum-brown backdrop with a dark bead and a warm cove light, and a floating console with rounded walnut ends.
- **`wall.beadedPanel@1`** (`packages/core/src/generators/tvwall.ts`):
  - a raised panel with rounded corners;
  - the bead (its frame) standing proud of the face;
  - a cove light inside the bead, along the top and sides, all round or none. Its run is measured (`cove_m`, `led_rolls`) for the price.
- **`living.roundedConsole@1`**:
  - a drawer carcass between two rounded ends, bent ply in a wood membrane;
  - drawer fronts tapered over a wood fascia, with a gold trim;
  - push to open, on concealed brackets;
  - a cut list, so it is costed like HomeLane's modules.
- **WP-BEADED-PANEL-COVE** is priced from the HomeLane Store:
  - the laminate panelling on MDF with frame (CUS-0001-000038, Rs … a sq ft; its rate leaves out the cove);
  - Orient's flexible profile (Rs … a metre);
  - its LED strip with driver (Rs … per 5 m roll).

  Strip installation is excluded by the store. The face is Purple Dye and the bead Matte Black (12 deep laminates offered).
- **TVC-ROUND-2700** is priced at its cut list's market-rate estimate times the quote gap (Rs … for the checker to confirm). Its ends are Urban Walnut membrane and its fronts Mazo Beige: the photo's white fronts can't be used (no white).
- **PRE-TVWALL-BEADED-2600:**
  - the panel 140 mm up (its top at 2440, under a false ceiling), the console on its face, the 65-inch Frame TV on the panel;
  - a frosted bell wall light either side;
  - Rs … the sum of its parts.

  The export gives the panel the role tvBackPanel and the console tvHanging. Putting it in the 02 home (`tmp-open-kitchen`, Option B) is SpaceCraft's side.
- `catalogues/tv-wall-beaded-2026-10.json` (`HOLD=1 npm run build:surfaces -w server -- ../catalogues/tv-wall-beaded-2026-10.json`).

### Create showcase (18 Oct 2026, asked for by PD)

PD: "a Create option on the SKU Creator that showcases its capabilities in terms of modular construction, as well as in terms of building units like beds and sofa and more".
- **The empty Create page shows thirteen asks as tiles**, in three groups (`web/src/pages/Chat.tsx`, `SHOWCASE`). A click puts the ask in the message box to read, change and send; nothing runs until it is sent.
  - **Use what is live** (18 Oct): a kitchen base in three widths, a 900 wide TV console, a taller wall unit. Each is already live and made to measure, so Create makes nothing and points to the live unit (see below).
  - **Modular units and combinations:** a hinged wardrobe with a loft (a closed loft box, made if none is live); a study corner; a TV wall with its TV, asked for closed; an oven fit check.
  - **Beds, sofas and more:** a bed from a store page, in every size it offers; a sofa from a store page; a sofa from your words; a ceiling fan from a store page; a central false ceiling; a concept from a photo (attach one first).
- **Each ask was run through Create on a copy of the catalogue**, with the sync to SpaceCraft and the ledger switched off so nothing reached them, and made what its line says (about $0.91 for ten chats). The oven fit check ends on a real finding: the Glen oven needs 575 mm of depth and that tall unit's opening is 552 mm. Create said so and offered other ways, instead of forcing it.
- A chat with no messages now opens at its top, so the heading and the first group show; it used to open scrolled to the bottom.

### Shelf spans, board options, one code per family, closure and releases (19 Oct 2026, asked for by PD)

PD: "a range of shutter boards for all the modules and a different price based on what material is chosen ... built as a rule ... baked into the configuration engine"; "BWP for sink and vanity can become a must-have"; "the carcase should adhere to the load balancing ... add a support partition rule to the generator"; lofts and L corners "as they are built across the world"; "drop the width from the code so that one code covers the entire range of the family ... whatever is duplicate needs to go back"; releases "cyclical ... as and when we are ready to go live", on an approval path set on the platform.
- **Shelves within their span** (`standards.ts` `shelfSag`, `maxShelfSpan`, `shelfUse`): a shelf sags no more than L/200 under the load for its use, 1.5 kg/dm2 in a kitchen or bathroom, 1.0 in a wardrobe or storage, 2.0 for books and crockery (EN 16121, UNI 11663, ISO 7170). `std.shelf-span` is a must-have; `std.shelf-creep` warns where years of load (half again) would take it past. 18 mm plywood (E 5,000, to confirm the IS 303 class bought) spans 859 mm in a kitchen, 983 in a wardrobe, 780 for books; MDF and HDHMR less.
- **Support partitions** (`generators/nucleus.ts` `shelfSupports`, `shelfBays`): a unit whose shelves would pass that span stands partitions at the joints between its doors, else in equal bays, planned for its carcass board (`buildGeometry` passes the slot's board as `carcass_board`). A partition with shelves on both faces drills its second face 16 mm along; hinge plates on both faces step two pitches clear.
- **Board options** (`packages/core/src/boards.ts`): each zone's carcass and front boards (wet: BWP carcass, BWP or HDHMR fronts; kitchen: BWR or BWP carcass, plywood or HDHMR fronts; dry rooms: any board on the specification), the boards each front finish goes on (PU and membrane on HDHMR or MDF, pre-lam on its own board, glass and mirror in a frame), and the default by rule. `std.board-choice` (must) checks the chosen boards; `std.board-default` derives them where none is stated, and costing uses the same defaults (`withBoardDefaults`). `std.wet-zone` holds sink and vanity carcasses to BWP only.
- **A price on every board** (`GET /api/versions/:id/boards.json`, `services/costing.ts` `boardCosts`): a library module costed on each board its zone allows, carcass and fronts in turn. The SpaceCraft export sends it as each unit's `boards`, with the rule itself (`boards`: names, zones, finishes); SpaceCraft prices the unit by the board chosen (`js/hl_grades.js`). A weaker board can cost more, as it needs support partitions.
- **One code per family** (`packages/core/src/families.ts`, `services/families.ts`, migrations 036 and 037): a library-module SKU is coded by its module (`B3DR`, `B2S-OT` with its own top, `LF-S-1S-T` for a loft frame on tall units, `OW-UNIT` for a two-letter module), never a width; its ranges and steps are its sizes, and a size asked for lands on the steps (`resolveParams`). `recode_sku` keeps every old code as an alias (`sku_alias`, `sku_by_code`) and moves its switches; lookups by code (presets, switches, the item panel, usage, Homebook's catalogue `ALIASES`, SpaceCraft and v5) answer old codes; canvas ids stay from the first code. A release compares SKUs by id. `npm run families -w server` plans; `-- apply` re-codes; `-- propose` proposes closing live duplicates; `-- swap <FAMILY> <CODE>` moves a family's code to another of its SKUs (`swap_family`, migration 038), the one that had it going back to its code from before. A second SKU from a module that has one is refused, and Create's `make_variants` makes none for modules.
- **Closure as built** (`closure.ts`): an L corner is two arms with an end side on each and none at the inner corner; a frame-and-shutter loft is closed in place (walls or loft side panels, a top filler to the ceiling, the unit under it or a loft base), else a Loft Box. Built-in oven niches, no-shutter and Mondrian units are open by design.
- **Releases and approvals**: releases are made by hand from the sync bar by someone on the approval path (`release.publish`); publishing a SKU and making a switch are steps on it too (`approval_step`, the Team dialog). Open for now, PD the only approver.
- **One register with SpaceCraft** (`packages/core/src/rules/spacecraft.ts`, 20 Oct 2026): SpaceCraft's space planning, kitchen planning and material rules live here at the values it plans with, are listed under Standards, SpaceCraft planning, and go out in the catalogue as `rules.space`, `.kitchen`, `.material`; SpaceCraft plans with what it is sent. They are in the rule set's fingerprint, so a change runs the reference designs first.
- **Hardware by make and model** (`packages/core/src/hardware.ts`, `rules/hardware.ts`, migration 041): each unit's drawer systems, lift-ups, hinges and runners come from what the module library fits it (`nucleus_accessory_fit`) and its hardware list (`nucleus_hardware`): Hettich InnoTech by CID V4, regular or pot-and-pan by the fascia; the Hepo gas lift, or a Hafele Free Fold sized to the cabinet; Hettich Onsys soft-close hinges. A version records them with make, model and part number (`sku_hardware.model`, `.part_no`); `hw.choices` offers the other makes the library fits; Control reaches every SKU of a make. Standards, Hardware lists the makes and defaults.
- **Price lists by date and city** (`packages/core/src/pricelist.ts`, `services/prices.ts`, migration 042, the Prices page): a list for a city (or every city) from a date adds surcharges (all SKUs or a category, a percentage or rupees) and a SKU's own price; the city's own list before an all-India one, the latest in force. A price owner approves it (`price.publish`, `price_owner`), not the Category check; a line under its unit's margin floor is refused. `GET /api/prices/quote?sku=&city=&on=` gives a SKU's price and how it was reached.
- **Release change records and rollback** (migration 043): every release says why it goes out (the Release button asks; a script sets `SYNC_REASON`, else the export refuses). Releases on the sync bar lists them with who, when, why and what changed; **Roll back to it** sends that release's SKUs at the versions it sent as a new release (`ROLLBACK_TO`, `rollback_of`): a SKU it didn't have stays off, one discontinued since stays retired, and a version that fails a must-have today stays at today's version.
- **Sign-in** (`services/auth.ts`, migration 044): off until someone sets a passphrase (Team dialog, Sign-in); then a signed-in person is who acts on every request whatever the header says, so the Category team, the price owners and maker-checker hold for who actually acted; someone not signed in can only read. Sessions last 12 hours (an HttpOnly cookie). Local scripts act with the service token the server writes to `server/.data/service-token` (owner-only; `scripts/lib/api.ts` sends it). Price owners are kept in the Team dialog too.
- **The HomeLane Store as a source** (`services/store.ts`, `storeMap.ts`, migration 045, the Store page; PD, 20 Oct 2026): **Read the store** mirrors the store's Spacecraft collection from its public catalogue into `store_product` (13 sections: beds, sofas, chairs, tables, dining, storage, kids, mandirs, appliances, lighting, decor, balcony): each product and size option with brand, selling price, MRP, stated size and what the store shows its customers (never vendor or buying prices). **Make SKUs** makes a ready-made SKU (`HLS-<store SKU>`) of each row with a stated size, a price and stock, in our category for its type (new: side tables, storage, study, kids, balcony; sinks, taps, purifiers, geysers, TVs, small appliances), drawn at the store's size (a bed recipe; the sofa, table or appliance proxy; else a block, on the floor, wall, ceiling or counter), priced at the selling price, its page cited for size and price, its brand recorded, and sends it for Category check. A row another SKU covers (it cites the page, or the same name, category and size) is skipped and says which; a size the store gives unlabelled is read in order (a bed by its sides) and left unconfirmed for the checker. 20 Oct 2026: 4,198 rows read, 1,720 SKUs made and sent; 2,353 state no size the store shows, 79 out of stock, 42 already made.
- **One catalogue, Nucleus** (PD, 20 Oct 2026): no Valence line; `catalogueOf` is always `nucleus`, `readyMade(kind)` says what is bought in, and the export sends `ready_made`.
- **Discontinuing goes through the checks**: `POST /api/skus/:id/discontinue` is a switch made at once (`switchNow`): refused while a project in flight uses the SKU, made only by someone on the approval path, recorded with the switches.
- **The rules are versioned** (`packages/core/src/rules/ruleset.ts`): `RULE_LOG` dates every rule change (add a line with each one); `currentRuleSet()` is the latest change date and a fingerprint of every rule's definition and code, the specification, the board rule and the checks they call (the server's is the one that counts: scripts read it from `GET /api/standards`). A version records `submitted_rules` and `published_rules`; a release records `rules`.
- **Catalogue must-haves** (20 Oct 2026): `policy.family-code` (a library SKU carries its family's code), `lib.steps` (the standard size inside the range, the steps reaching its top; the library's standard size may sit off its steps), `policy.one-product` (a bought-in SKU that repeats a live one, same name, category and size, is refused at the system check and listed in the register: `services/families.ts` `productTwins`, `CATALOGUE_RULES` in core).
- **Before a rule change goes out**: `npm run check:rules -w server` compares the live register and the module library with `catalogues/rules-baseline.json`; `-- --designs` adds SpaceCraft's reference designs on the catalogue a release would send (dry-run export, throwaway copy of SpaceCraft); `-- --save` keeps the reviewed outcome. The export refuses a release while the rule set differs from the baseline.
- **The module library drills clean** (`npm run check:modules -w server`: 6,550 modules, no issues, 20 Oct 2026). `drilling.ts` `meets()` keeps a shelf pin off a spot a connector or a hole from the other face holds (and drills a shared spot once); hinge plates clear pins on both faces; a hinge on a fixed board moves a pitch at a time; a joint with no room for a cam is dowelled; `hingeLayout` brings a short door's hinges nearer its ends. The export is repaired as it is read (`nucleus/read.ts` `fillVariantPositions`: a material variant takes its plain layout's sizes and places); the generator draws a front once when the export puts it where another is, and treats F as the plinth (`standsOnPlinth`).
- **The register checks what is offered**: SKUs closed to new designs are counted, not checked (`survey.closed`), so a unit kept only for projects in flight does not hold a must-have open.
- **`npm run check:standards -w server`** prints the register (must-haves first, with their failing SKUs) and exits 1 while a must-have fails; `--all` lists every finding, `--report` always exits 0.
- **Preset parts at their size**: a part takes `size` (width, height, depth, inside its ranges, on its steps) and is built and priced there, its price scaled by its cost at that size; `GET /api/presets/part/:ref?width_mm=...`, create_preset and set_preset_parts accept it. Wardrobes and storage plan their shelf spans for long-term creep, kitchen, bathroom and TV units to the limit (PD, 19 Oct 2026); the generator's `shelf_creep` true or false overrides it.
- Done on the catalogue: 159 SKUs re-coded; 10 live duplicates proposed for closing (switches 1 to 10) and 6 drafts listed for sending back; the 13 shelf failures pass. Tests: `services/rules/families.test.ts`, `standards.test.ts`, `release.test.ts`; SpaceCraft `engine/test/boards.test.mjs`.

### Standards on record, the rule register and the units of cost (19 Oct 2026, asked for by PD)

PD: "Let's get some standards on the record, which you then make sure we're correcting our system and the SKUs based on ... registered must-haves and good-to-haves"; costs may stay public market rates "as long as the placeholders are right and we are picking the correct units of cost"; a permissible margin range per unit; the most standard board size in the world.
- **Standards on record** (`packages/core/src/standards.ts`): 18 standards, 13 adopted. Each says what HomeLane takes from it, with its source. Boards: IS 303:2024 (BWR at the least), IS 12823:2025, IS 14587:2025, all formaldehyde class E1. Glass: IS 2553-1 toughened safety glass, as EN 14749 asks of door glass. Safety and fixing: EN 14749. Shelves: KCMA A161.1 sag limit. Drilling: System 32. Hinges: Hettich and Blum. Sizes: EN 1116 and HomeLane's own published kitchen sizes. ISO 7170, IS 17634, ASTM F2057, EN 13986 and NKBA are kept for reference. `HL_SPEC` is the specification they set.
- **The rule register** (`packages/core/src/rules/standards.ts`, tiers in `rules/engine.ts`): a must-have is an error that blocks submit and approval; a good-to-have is a warning. 13 new rules: must-haves `std.board`, `std.hinges`, `std.system32`, `std.glass`, `std.fixing`; good-to-haves `std.front-board`, `std.wet-zone`, `std.shelf-span`, `std.worktop-height`, `std.wall-depth`, `std.plinth`, `policy.closed`, `policy.price-window`. Every existing check names its tier too (`kb.*`, `mc.*`, `ps.*`): 22 must-haves and 15 good-to-haves in all.
- **The live catalogue against it** (`GET /api/standards`, the **Standards** page): every live library module and preset is run through the rules, rechecked when the catalogue or the rate card changes. First run: the rules found sliding wardrobes drilled and costed for 4 or 5 hinges a door (a sliding shutter now has no hinge, `classifyFront`, and costs a sliding fitting set), two drilling clashes (connector placement now checks its dowel and both faces, `drilling.ts`), and no hanging brackets or anti-tip fixings in any unit's cost (added, `fixingsOf`). Four blind-corner units fail the CID's 450 mm door: four replacements from the 450W-S modules went for Category check. Left as good-to-haves: no front board stated (164), shelves that sag past the limit in wide wardrobes (13), BWR in sink and vanity units (7), open units (19), prices outside their margin window (146 of 159).
- **Units of cost** (`packages/core/src/rates/contract.ts`): every rate carries the unit costing multiplies it by, from a sq ft of board cut to a sliding wardrobe set; a card with a wrong unit, a missing required rate or a bad range is refused. The check fixed lift-ups labelled by the set (they are a pair), wood-frame rails costed as wardrobe hanging rails, and mirror and lacquered glass traced to the clear-glass rate. Clear glass is now toughened 5 mm.
- **Ingesting real rates** (`npm run rates -w server -- ...`, `services/rates.ts`): `template` writes the card in use as a CSV, one row a rate with its unit; `ingest file.csv --id <id> --title "<title>" --effective <date> --activate` checks it against the contract and writes `catalogues/rates/<id>.json`; `use <id | market>` picks the card. The server, the export and the web costing all read the active card; a card that fails the contract is never used.
- **The margin window** (`priceWindow`, `priceCheck`): the policy's band (a …% floor at …% off, a …% ceiling at …% off) meets at one price, so it is no range. The permissible range is measured where it binds, at the deepest discount: …%, ideally …%, at …% off. Each unit shows its window on the Costing tab, and a price outside it is a good-to-have finding.
- **The board sheet** is 2440 x 1220 mm (8 x 4 ft), the world's most common panel size (`HL_SPEC.sheet`, `cutlist.ts`); SpaceCraft's cut plan and BOM and Homebook's file maker moved from 8 x 6 ft the same day.
- Release 45 carries the corrected costs: 116 of 171 unit costs changed, 114 up (sliding wardrobes about ₹… to ₹… for their fitting set, others a few hundred for brackets, fixings and toughened glass). No approved price changed.
- Tests: `services/rules/standards.test.ts`.

### Use what is live, and make it closed (18 Oct 2026, asked for by PD)

PD: for a unit already live in the catalogue, an ask for it at another size should be pointed to it, "You should use this unit instead of actually creating it". And a TV wall and a wardrobe loft from the showcase prompts looked open from the side.
- **A live unit made to measure covers its range.** Each live SKU from the module library has a width, height and depth range with a step (`packages/core/src/cover.ts`, on `sizes.ts`). `services/creator/reuse.ts` looks the live units of a module up by its id (`sku_version.geometry.module.id`) with their ranges.
- **Create checks before it makes a unit.** `find_modules` lists each module's `live_units` with what they are made to measure, and `find_live_skus` adds `made_to_measure`. `create_from_module` makes nothing when a live unit of the same module (with or without its own top, as asked) covers the sizes asked: it returns the unit, and the chat shows it as an **Already live** card that opens it (`ChatAction.reuse`). `make_variants` skips widths a live unit covers. A new unit is made only for a size outside every live range (the result lists the nearest ones), or when the person says they want a separate SKU anyway (`allow_duplicate`, honoured only if their messages say so).
- Tried on a copy of the catalogue: a 900 wide 3-drawer TV console (B3DR-600-OT, 400 to 900 wide), a 2-shutter wall cabinet 900 x 650 (W2S-900, 450 to 1200 high) and a handleless base in 600, 800 and 900 (GOLA-B2S1DR-800). Each took about 7 seconds and $0.15, and made nothing. Before this, a real run had made B3DR-900 as a new unit although B3DR-600-OT covers it.
- **Closed by default.** `packages/core/src/closure.ts` says whether a unit is closed: a side panel each end, a top (or the rippers a kitchen counter sits on) and at least …% of the opening under doors, drawer fronts or glass. A table, desk or dresser is open underneath by design and is not checked. Across the 164 live module units it finds the open ones: the Loft Frame and Shutter lofts (a frame at the front of the bay, no sides or top), the open suspended Fusion cabinet FOES-B3DRPO-1800 (drawers inside an open box), open bases and wall units, and the open-storage Fusion units.
- The module search, the live search and the preset tools report each unit's closed state, and the prompt says to choose a closed unit even when it differs in drawer count or style, say what differs, and offer an open one only as the alternative. On the copy, the wardrobe with a loft came out with two closed Loft Boxes (LBL-2S-900, made from the library) instead of the frame loft, and the TV wall with the closed 4-drawer FES-4DROSPO-1800 instead of the open 3-drawer FES-3DRWSWP-1800, saying so.
- Tests: `services/rules/reuse.test.ts`.

### Three more false ceilings (17 Oct 2026, asked for by PD)

PD: "two to three other styles of false ceiling, like a central false ceiling with lights and all. In the catalogue".
- **`ceiling.falseCeiling@1`** gained two layouts and a fuller island:
  - **Central island:** a raft hung from the slab, its 125 mm fascia carrying the cove that washes the slab round it.
  - **Two-step peripheral:** a second, higher band inside the first, the cove at its inner edge.
  - **Round central cove:** a full ceiling with a circle open to the slab, the cove round the circle.

  Every layout now measures what the store quotes: faces up to 1 ft (`fascia_q`) and with a cove (`cove_q`), scaled by height as the store says; a custom shape by its rectangle (`grid_sqft`); the LED strip in 5 m rolls; the area to paint. The slab above is drawn as context, so an opening shows it. The peripheral band is measured as before, so FC-PER-COVE's price holds.
- **The SKUs** (`catalogues/false-ceilings-2026-10.json`): FC-CENTRAL-ISLAND-COVE, FC-TWO-STEP-COVE and FC-ROUND-COVE.
  - **Rectangular designs:** priced at the HomeLane Store's painted Gyproc rates (flat Rs … a sq ft, a face Rs … a running ft, a cove face Rs …).
  - **The round cove:** a custom shape, so it uses the store's unpainted rates (Rs … a sq ft of its rectangle, Rs … a running ft of curve) plus SpaceCraft's rate card painting (Rs … a sq ft). The store's painting line states no unit.
  - **Lights:** a Philips 5 m cove strip with driver (Rs …) and Philips 10 W downlights (Rs … each).
  - **Not included:** light installation, looping, wiring and chandelier framework, which the store quotes separately.

  In a …x… m room: Rs … Rs … and Rs …. All wait for Category check.
- **To SpaceCraft:** each ceilings entry carries `step_mm`, `step_drop_mm` and `round_d_mm`. Drawing the new layouts is SpaceCraft's side.
- **FC-PER-COVE** is still on illustrative sample rates. Re-pricing it from the store is PD's call.

### Stocking the catalogue (15 Oct 2026, asked for by PD)

PD: "Just want the catalogue to be sufficiently stocked": glass and wood partitions, ottomans, dining, centre and console tables, TVs, other beds, chairs and desks, curtains, pelmets, wallpapers and panelling, integrated kitchen appliances, and hobs and chimneys "from hot plate to KAFF". About 90 SKUs were added as drafts and sent for Category check together. Every price and size cites its source (store or brand page, quote line, or a maker's listing); anything assumed is labelled on the SKU and below.

- **Furniture and TVs** (`catalogues/furniture.json`, 34 new pieces of `furniture.modern@1`, each drawn at its source's stated size; priced by `price:store` from `catalogues/store-prices-2026-10-15.json` and, for pieces the store does not sell, `store-prices-2026-10-15-brand.json`): 5 ottomans and poufs (Nilkamal, Duroflex, Claymint bench); round wood and round marble dining, a marble set with bench and a 6-seater wood set; a round pedestal table and a 700 round cafe table (IKEA India); 6 centre and console tables (Durian trestle, Cindy nesting, Reyna low square, HomeLane Aureus onyx nesting, Mackenzie console, Reagan sideboard); 2 sofa cum beds (Sleepyhead, Nilkamal), a futon (IKEA), a queen wall bed (Invisible Bed, pre-order) and a daybed (Wooden Street); barrel and swivel accent chairs; 3 office chairs; 2 standing desks (Green Soul); and Samsung 43" and 50" and 55" Neo QLED, 65" The Frame and 75" Crystal TVs. Looks are never white: white or cream sources are drawn in beige, sage or walnut and say so. Assumed: the Black Linden pedestal form, the Allendale chair count, the Ridgeway end chairs, the 75" TV's width (from the 75" U8000H), Reyna's base width and Aureus's drum sizes.
- **Kitchen appliances** (`catalogues/kitchen-appliances-2026-10.json`, 18, `add:appliances` now takes any appliance type, category, params, mount and cut-out; fridges unchanged): Glen 35, 45 and 60 L OTGs (HomeLane Store); Glen built-in and Faber convection microwaves; Glen 59 L and KAFF 72 L built-in ovens; a Glen electric hot plate; Glen 2-burner and KAFF 4-burner glass cooktops; KAFF 3-burner and Glen 5-burner built-in hobs; Glen single and 4-zone induction; Glen 60 cm pyramid, 90 cm curved-glass, 90 cm island and 90 cm filterless chimneys. `proxy.appliance@1` draws the new types (`otg`, `hot_plate`, `induction`, `hob_style`, `chimney_style`) and every older SKU exactly as before. Assumed: the two built-in hobs' height (130 mm, KAFF's stated height for its 90 cm hobs). OTGs sit under built-in ovens (there is no countertop-oven category).
- **Partitions** (`catalogues/walls-range-2026-10.json` through `add:modules`, and `catalogues/partitions-store-2026-10.json` through `build:surfaces`): wood and fluted glass Lunar B (1200, 1500); wood-only Bloc A, Unix-2 and Gizmo; Shoji jaali Clover and Diamond (the library generator now draws the Shoji frame and its CNC lattice); three HomeLane Store room dividers (designs 17.3, 9.2 and a CNC metal panel, at the store's regular price); and three wood-and-glass partitions (fluted panes in a wooden frame, a wooden dado with clear glass, black aluminium on a wooden base). The HomeLane Store sells no wood-and-glass divider, so those three are priced from a maker's listing (IndiaMART) or the store's glass shower-partition rate per sq ft, at an assumed 1200 x 2400: placeholders until someone quotes one.
- **Wall panels and panelling**: Floret-V, Oblique left and right, WP-VP-SQ (the library), the mirror panels MSOWP (quoted) and MSOCPW50VF (quoted); lacquered glass panelling (HomeLane Store, per sq ft); beaded dado in duco and HDHMR trims (HomeLane Store rates per running ft and sq ft; new generator `wall.profiled@1` for beaded, ribbed, fluted and trims); and E3 fluted panelling priced at the HomeLane Store's box (Rs … a sq ft; the PID's larger box would make it Rs … so the box HomeLane buys needs confirming).
- **Pelmets, curtains and blinds** (new generators `furnishing.curtain@1` and `furnishing.pelmet@1` in `packages/core/src/generators/furnishings.ts`): the library's pelmet panel PLP-DC; a laminate curtain box (HomeLane Store rate); eyelet and sheer curtains (HomeLane Store panels), pleated and blackout curtains (IKEA India), roman and roller blinds (makers' listings, per sq ft). Curtains are priced per panel; a rod takes width x fullness / panel width panels. Filed under Décor (there is no furnishings category).
- **Wallpapers**: three Life n Colors and three Asian Paints designs, each the brand's roll price plus the quote file's install rate over its coverage; their shades came in by migration `027_wallpapers_2026_10.sql`.
- **The steps**: the pricing scripts take `HOLD=1` (price the draft, keep it a draft), thumbnails are captured in the editor, then `npm run submit:drafts -w server -- <codes or catalogue.json>` sends them for Category check (it holds back any draft with no thumbnail or no price). `build:surfaces` takes a manifest path and prices per sq ft, per running ft, per panel or each.
- **Not in SpaceCraft yet**: the export sends live furniture, appliances (now from `kitchen-appliances-*.json` too, by role) and library modules, but from `surfaces.json` only paint and wallpaper, and no site SKUs; so the store partitions, panelling, glass, curtains, blinds and the curtain box stay in SKU Creator until the export and SpaceCraft learn to place them. SpaceCraft has no slots for the new appliance roles yet (it lists them under Appliances). MSOWP's mirror is drawn on its carcass for now (the generator ignores a "No Shutter Mirror" front).

### Wardrobe fillers (11 Oct 2026)

The Hinged Wardrobe CID makes a filler mandatory where a wardrobe meets a wall ("minimum 50mm"). `catalogues/wardrobe-fillers.json` adds them from the module library: Hinged Wardrobe Filler HWF-50 and Inset Sliding Wardrobe Filler INSWF-50, at 50 x 560 x 2100. They were added with `add:modules` and priced from HomeLane's quotes by `publish:catalogue` (Q2 HWF ₹…; Q1 INSWF ₹…). They are waiting for Category check. Once live, SpaceCraft's reveal lays them (roles `wardrobeFiller` and `slidingFiller`), made to the gap and as high as the wardrobe.

### Sizes estimated from a photo (12 Oct 2026, PD's decision)

When a photo is the only source, Claude estimates a product's width, height and depth from it. It measures against something of known size in the photo: a door about 2100 high, a counter, a tile, a person, a standard TV. Such units go live by a more manual process.
- **Recorded as estimates.** Each size is recorded with `set_values … estimated: true` as evidence method `estimated` (migration 024), with what it was measured against. Only W, H and D can be estimated, and only from a photo or drawing. A link, a PDF or the person's words always win. Prices are never estimated.
- **Sent like any other unit.** While it is made, an estimate is a note (`W_ESTIMATED`), so the chat can send it for Category check. The chat's status card lists the estimates, and its reply says which sizes are estimates.
- **Approval waits for the checker.** At Category check, each estimate stops the approval (`E_ESTIMATED`, migration 025) until the checker confirms it. The review banner lists them with what they were measured against and a **Confirm sizes** button (`POST /api/versions/:id/confirm-estimates`, `confirm_estimates`, migration 026). The confirmation is recorded under the checker's name. A wrong size is corrected by sending the version back, or by giving the right size in the chat, which takes it back and replaces the estimate with the stated size.
- **No bulk approval.** Bulk approve refuses these units, so each is looked at on its own.

### Chats that stopped working after an update (fixed 12 Oct 2026)

Claude's thinking in a turn is signed against that turn's system prompt and tools. The system prompt lists the catalogue's categories, shades and interface types, so it changes when they do, and when the instructions change. A chat continued after such a change failed every turn with "400 ... Invalid `signature` in `thinking` block. The block is bound to a different conversation". It usually showed when a photo was added to an older chat. Each turn now records a print of its prompt (`agent_run.output.prompt_print`). The history sent to Claude leaves out the thinking of earlier turns made under another print (`apiMessages`), and keeps their text, tool calls and results. Chats that failed this way work again: send the message again.

### Deleting a chat (12 Oct 2026, asked for by PD)

A chat that doesn't work out can be deleted: **Delete chat** in its header, or **Delete** on a chat in the list (on hover). The app first says what goes and what stays (`GET /api/creator/sessions/:id/delete-plan`), then deletes (`DELETE /api/creator/sessions/:id`; refused while Claude is working in it).
- **What goes:** the conversation, its files and its links. The cost of its turns stays in the AI usage records.
- **SKUs made in it that go too:** ones never live (a draft, or waiting for Category check).
- **SKUs that stay:** a live one; one another chat also works on; one a preset uses as a part; one the SpaceCraft catalogue manifest (`catalogues/starter.json`) lists. The dialog says which stay and why.

### Nothing to confirm by hand (11 Oct 2026, asked for by PD)

A SKU picked up from a design or a page goes for approval without confirming, one by one, what SKU Creator already filled in. (A puja unit made from a HomeLane Store page had asked for nine confirmations: width, depth, height, price, colour, material, model number, warranty and mount.)
- **Checked as it is read.** A value the chat cites to a page read into the chat, or to a PDF's text, must be stated there or it is refused. That was already so. Now a value that passes is confirmed by that check: `confirmed_by: 'source check'` (`SOURCE_CHECK` in `@sku/core`), never by a person's name.
- **What can't be checked becomes a note, not a block.** Values read from a photo or a drawing, pattern matches, and market-rate estimates no longer stop a version being sent or approved. Migration 022 turns the old `E_UNCONFIRMED` error into the warning `W_UNCHECKED`: "Not checked against a source: width 762 (read by AI from a photo or drawing)". A person can still confirm one in the editor.
- **Sent when the chat finishes.** When a chat turn finishes (Claude's or the rules'), each SKU it made or changed that is a draft with nothing to fix is sent for Category check. The note says what was checked and what wasn't, for example "Sent by the chat when it finished: 9 values checked against their sources". The chat's status card says "Sent for Category check".
- **Taken back to change it.** Asking the chat to change a SKU waiting for Category check takes it back (migration 023, `recall_sku_version`, the `recalled` review event), changes it and sends it again. In the editor, the maker's **Take back to edit** does the same. Only who sent it can take it back.
- **The Category check stays a person's.** The checker's banner says how many values were found stated in their sources and lists the ones not checked, so approving is one look. Approval is never recorded on anyone's behalf.

## The Core finish board (17 Oct 2026, asked for by PD)

PD: "a core finish board ... at least some of that we can bring here so that we can use that to construct other elements also in the future." **Finishes** in the top bar is HomeLane's Core Finish Sheet (`HLCatalog > Spacecraft-Pro > 4. All Finishes-Colors - Carcass & Shutters > Core finish sheet _ Across.xlsx`) as shades:
- **What comes in.** Every shutter, carcass, board and glass shade on the sheet's Laminate, Carcass, Acrylic, Membrane, Pu Finish, O-series, Prelam, FTC glass, Other Modules glass and Saint Gobain tabs: 656 shades, 507 current. Each keeps its HomeLane code, ERP code, the vendor's shade number, family and surface, what it is used on, its edge-band code and match, the designs it applies to, its ranges and the sheet's tab and row (`shade.hl_code`, `sheet` and the other columns of migration `028`). PU and O-series list each colour at 18 and 25 mm; that is one shade per colour and surface, with both codes. Not read: the copy of the Laminate tab, the pivot tables, Doowup and Profi (other ranges), Hettich (archived), profile colours (hardware) and Pooja and Jaali duco (archived).
- **Finishes.** A sheet shade sits in the finish its price follows: laminate, High-gloss laminate (a gloss type), thermo laminate, acrylic, membrane, PU, prelam, glass (lacquered glass named "... lacquered glass", so it costs as lacquered) or mirror. So a unit offering a finish offers its sheet shades, and no price changes (a dry-run export to SpaceCraft is unchanged).
- **Discontinued** shades come in as discontinued: kept for what used them, never offered. A re-read removes a sheet shade no longer on it if nothing uses it, and discontinues it if something does.
- **Swatches, honestly.** HomeLane's own finish image (`2. Digital Images of All Finishes`, except the discontinued and archived folders) where there is one: 169 current shades. It is stored as the shade's texture (`texture_asset_id`, a 1024 px JPEG) and its average colour (in linear light) is the shade's colour. Else the colour its RAL code stands for (RAL Classic as listed on Wikipedia, RAL Design worked out from its hue, lightness and chroma): 3 more. The other 335 have no colour and the board says they need a swatch; nothing is guessed from a name. Images are matched by HL code or shade number in the file name, or by name within the finish's own folders. Where the file names another shade than the sheet does for that code, neither is used and the read lists it (two Heritage decussate laminates).
- **Not on the sheet** shows the 86 woodwork colours read off homelane.com designs (code pending), each with the sheet's nearest shades of the same finish by colour (CIE Lab). A suggestion only: which code a style's colour becomes is the Category team's call, on Styles.

`npm run add:core-finishes -w server` reads the sheet and the images and writes the record to `catalogues/core-finish-sheet-<date>.json`; `-- --send` imports them (`POST /api/shades/import`, then each image to `POST /api/shades/:code/texture`; macOS `sips` makes the textures). The import never touches a shade that is not from the sheet. The guided creator's showcase colours skip shades with no swatch.

**Which sheet shade a colour is (17 Oct 2026).** A colour not on the sheet (a style's colour read off a homelane.com photo, or an older sample shade such as the Chalk Board 116 live units start in) can be given its sheet shade: on the board, open it and, in Checker mode, press **It is this one** on one of the suggestions. Suggestions come as a sheet shade of the same name first, then the nearest in the same finish by colour. It's recorded with who said it and when (`shade.sheet_code`, migration `030`, `POST /api/shades/:code/sheet-code`, Category team only, the same finish family only), and **Not this shade** takes it back. From then on:
- styles using the colour go to SpaceCraft as that sheet shade: its name, HomeLane code and colour, and its finish image where HomeLane has one (`services/kitchenStyles.ts` resolves it; `canvasStyle` carries `hl_code`, `tex` and `tex_mm`);
- the export writes the image beside the catalogue as `data/finishes/<shade>.jpg` and SpaceCraft paints the units with it, at 600 mm a repeat on the unit's faces;
- a whole-sheet image (1 : 2) is taken as 1220 mm wide, any other as 600 mm (the images carry no scale: an assumption, said so in `texMm`);
- the link counts as a catalogue change, so the next release carries it (`liveFingerprint`).

Unit defaults (a unit's own front colour) don't carry the image yet: only the styles.

## What to build next (17 Oct 2026, asked for by PD)

PD: "an intelligence layer inside the creator ... what kind of modules we should be looking at based on where the business is going, where the value is, what a customer is looking for ... a driver of intelligence for what should come next." **Next** in the top bar works out, every time it opens, what the catalogue should make, fix or look at next.

**What it reads** (`server/src/services/next/sources.ts`), each marked by how far to trust it:
- **HomeLane data:** the quote lines of 3 HomeLane quotes (`catalogues/quote-prices-2026-04.csv`, 519 module lines); 4 HomeLane quotes as Timeline keeps them (lines with their group, value and shutter finish and colour, never who they are for); the live catalogue and the module library; the Townhall decks' themes (`catalogues/direction-townhalls-2026.json`: what the 16 Apr, 22 Jun and 22 Jul 2026 decks push, cited by slide); the Core finish board.
- **Our estimate:** each live unit's margin check from the last export (market-rate costs).
- **Test journeys:** SpaceCraft's saved homes (what budget fitting cut, briefs) and the Homebook sandbox's missing-part and snag reports. They show the shape of the signal, not real customers.
- **Collected asks:** what designers searched for in SpaceCraft's Add panel and found nothing (`catalogue_ask`, migration `029`). `prototype-3/js/finder.js` posts the words and the room kind 1.5 s after typing stops, to `POST /api/next/asks` (localhost origins only; a phone number or e-mail in one is dropped).

**What it suggests** (`rank.ts`): the kinds of module HomeLane quotes that have no SKU (a DesignCafe-range "-DC" module counts as made when its HomeLane twin is live), with the modules to start from; the custom carpentry quotes keep adding (duco on MDF, laminate on ply, partitions); kinds of unit quotes spend on against how many live SKUs serve them (foyer, crockery, study, entertainment, frame-and-shutter, floor-to-ceiling and sliding wardrobes); the units selling under the margin floor at the deepest discount, with the price that holds it (a price change stays PD's, through the approval); each Townhall theme the live catalogue carries thinly; the colours that sell and lack a swatch, are discontinued or aren't on the sheet by name; the styles' code-pending colours; and, under Watch, the collected asks, budget cuts and defect reports.

**How it ranks.** Now: HomeLane data with ₹… or more on it, or a theme weighted 2x or more. Next: less, our estimates, or direction alone. Watch: only test journeys or collected asks. Within a tier the ₹ at stake decides: a colour's ₹ counts at a quarter (the value of designs in it, not a sale lost), demand at a half, and a suggestion serving a Townhall theme 1.5 times the theme's weight. How much each theme counts (Hold, …x to 3x) is PD's call on the page (`catalogue_theme_weight`); each starts at 1. Anyone can mark a suggestion Doing it, Not now or Done with a note (`catalogue_call`, kept by the suggestion's ID as its numbers move); nothing is marked unless someone does. Each suggestion opens to its evidence, the modules to start from (they open in Module templates, sized and ready to make a draft) and its next step. **Write a brief** asks Claude for a short memo on the suggestions as they stand, written from them only and saying how far to trust each point (about $0.02 a brief).

## Catalogue control (17 Oct 2026, asked for by PD)

PD: the Category team should see "everything that is embedded in the system", what is "live but barely being utilised in the last 6 months", the parts inside the modules (handles, hinges, carcass), and be able to switch anything off "manually, as well as using an agent in a chat"; a finish can't be discontinued in isolation; nothing goes while a project between booking and installation uses it, but it can be "switched off for new projects". Then (same day): "whatever you've just built is an add-on ... not feeling seamless": see SKUs and their details by groups, an easy way round the platform, continue and discontinue on the modules page, 3D close-ups of handles and hinges near the chat.

**One catalogue, not a page beside it** (`web/src/catalogue/`). The top bar is In progress, Create, Catalogue, Parts, Styles, Insights, and Templates (the module library, a source). Every page shares:
- **the item panel**: any SKU or part, from anywhere (a tile, a table row, the chat, a flag, the SKU editor), with its use by project stage, the switch with its impact checked, what it is made of or goes into, its hardware in 3D, its group and swaps, and its history;
- **Ask the catalogue**: Claude in a panel over any page (the button in the top bar, which also shows whether Claude is on). It opens when asked, never squeezes the page, and keeps the conversation as you move between pages;
- **the usage source** (simulated book or HomeLane and test data only), chosen once.

The pages:
- **Catalogue** (`/live`, `pages/Products.tsx`), cleaned up on 17 Oct 2026 (PD: "all over the place"). Its parts:
  - a short head, with SpaceCraft's release and the usage source as two small pills;
  - one toolbar: search, what to show, Grid or List, Model check and Feed;
  - categories down the left (each with how many need a look);
  - each category as one even grid of tiles, in type and width order: the SKU drawn as built, its six months of use, its state, its switch.

  There are no boxes per group: a SKU's group and swaps are in its panel.
- **Parts** (`/parts`, `pages/Parts.tsx`): hardware, boards, surface finishes, glass and mirror, profiles and frames, edge band, hardware brands, and the shades: the Core finish board as its own tab, where a shade opens to its use and switch.
- **Insights** (`/insights`, `pages/Insights.tsx`), lighter since 17 Oct 2026 (PD: "very text-heavy"):
  - the numbers at a glance, each opening its tab;
  - what the system raises, each as a count, a short label and a few of its SKUs, the working behind "Why";
  - coverage of a home as a colour map;
  - what to build next, one line and its rupees each, with the theme weights behind a toggle;
  - the switches.
- **Templates**: a module's detail lists the SKUs made from it, with their use and state, Discontinue, Close to new and Continue it.
- **The SKU editor**: its discontinue button is the same guarded switch (Close or discontinue..., Put it back...), and the head says when it is closed to new designs.

**3D close-ups** (`web/src/three/CloseUp.tsx`, `three/hardware.ts`). The unit is built from its own geometry, as the preview and SpaceCraft build it. Then:
- **Hinges:** each door hangs on concealed soft-close hinges where its drilling puts them (cup 22.5 mm in from the hinge edge, two to five a door, the plate on the side or partition behind), and swings open on them.
- **Drawers:** each runs out on a three-part telescopic runner.
- **Handles, knobs and profiles:** the plain boxes the geometry draws become a bar handle on its posts, a knob, and the Gola channels in section.
- **Glass:** glass fronts are glass.

Each close-up opens, closes, and frames the part. It shows in the item panel ("In 3D"), for a part on the unit that uses it most, and in the chat: Claude's `show_closeup` tool puts it under its answer ("Show me how the hinge works on a wall unit"). About $0.02 a question.

**What goes in and what comes out** (`server/src/services/control/parts.ts`). The inputs are the market rate card's boards, surface finishes, liner, edge band, hardware and profiles, the finish families SKUs offer, the shades, the hardware brands, and the aluminium glass-shutter frame. For each live SKU its own costing says what it is *built with*, line by line and by quantity (the same lines its estimate is made of). Its finish slots and handle options say what it *offers*; its slots' defaults and the brands stated for its hardware say the rest. 177 of 351 live SKUs have a parts list; furniture, appliances and surfaces are priced whole.

**Usage** (`usage.ts`). Two sources, chosen on the page:
- **Simulated book** (default): `catalogues/simulated-book-2026-10-17.json`, 900 made-up projects over six months to 17 Oct 2026, from `npm run simulate:book -w server`. It is made up and every screen says so. Its assumptions are listed in the file and in `server/src/scripts/simulate-book.ts`: rooms by home size, common widths more often, a fixed popularity per SKU, a near-duplicate rarely, a finish mix, stages from Timeline's 45, 55 or 75-day programme.
- **HomeLane and test data only:** the 3 HomeLane quotes (module code and width matched to the live SKU) and SpaceCraft's saved homes (read as designs not yet booked). Too little to judge usage by, and the page says so.
An input's use comes through the SKUs: a project uses a hinge because a unit in it is built with hinges, and a finish, a shade or a handle where its units take the one it chose. Stages: designing (not booked), booked, in production, being installed (these three are *in flight*), handed over.

**Connected** (`model.ts`). Switching an input off takes with it every SKU built with it when nothing else in the catalogue does its job (the hinge: 95 modules). A SKU that offers it among others moves its default, or offers one option fewer. Each check names the styles that use it, the groups left with no swap and the needs of a home left with nothing. The check is run before anyone switches and again when it is made.

**Two switches.** *Closed to new designs*: allowed any time; SpaceCraft stops offering it (the Add panel, the swaps, fresh designs), and the projects and designs that have it keep it. *Discontinued*: refused while a project between booking and installation uses it, naming how many and the last installation date; then it is offered as closing to new designs instead. Anyone proposes (Claude too, recorded as proposed by Claude); someone on the Category team makes it (Checker mode), or declines it (`catalogue_switch`, migration `031`). A SKU discontinued here is discontinued as before; a shade's status follows; other inputs keep their state on this page.

**Groups and coverage** (`groups.ts`). A group is the SKUs that can replace one another. A kitchen unit swaps only for one of the same width, the same place in the run and the same handle line; a wardrobe for the same type and width; a bed for the same mattress size; a sofa for the same seats. Coverage is a list of what a home needs, room by room: the team's list to grow, not a HomeLane standard. Each need shows how many live SKUs give it (gap: none; thin: one).

**Raised for the team.** Each time the page opens the system works out what needs a look, each flag marked by what backs it:
- live SKUs not used, or barely used, in six months;
- the same module live twice at the same size;
- kitchen units with no same-width swap;
- needs of a home with no SKU;
- rate-card inputs no SKU uses;
- the aluminium frame the costing doesn't price;
- how few SKUs state their hardware brands;
- sheet shades nobody used;
- closed items ready to discontinue, or still in projects.

**Ask the catalogue.** Claude on the page, with the same working as tools: find, look at an item, the impact of a switch, what is flagged, rankings, coverage, and propose a switch. It cites every item it names so the page opens it, and says "in the simulated book" with every usage number. It never switches anything: a proposal waits for the Category team. About $0.04 a question on Sonnet 5.5.

**SpaceCraft.** The export marks a SKU closed to new designs (`closed`, `closed_because`); a style whose shade (or the sheet shade it is) or finish family is switched off (`closed` on the style); and a unit's finish families switched off (`closed_finishes`, so its glass or mirror fronts aren't offered). The Core Finish Sheet's discontinued shades count. Switches are part of the sync's fingerprint, so a release follows. SpaceCraft v3 and v4 keep a closed style out of the brief's picks, the Add panel and the chat (`js/kitchen_styles.js` `offered`), and (`js/hl_catalogue.js`, `finder.js`, `unit_tools.js`, `hl_reveal.js`, `planlib.js`, `chat.js`):
- keep a closed unit out of the Add panel ("Closed to new designs"), the swaps, the chat's list and fresh designs, including the room layouts plans learned from earlier designs;
- keep it in a role only when the role has nothing else, the case the impact check warns of before anyone closes it;
- leave a saved design that has it as it is, and quote it as before.

## Look only, for colleagues (26 Oct 2026, asked for by PD)

The catalogue to look at, at `/catalogue` on SpaceCraft's live address, behind its Google sign-in and access list
(SpaceCraft's `deploy/README.md`, "The catalogue at /catalogue"). The same server, started with `SKU_LOOK_ONLY=1` on a
snapshot of the database (`server/src/lookOnly.ts`): it answers a fixed list of reads, each shaped to what a colleague
may see (no cost, rate, margin, markup, price rule, made-up usage, approver, draft or discontinued SKU; the storefront's
cards without their costs, checks or text card, and any sentence that speaks of a buying price), and refuses every write.
The page is built with `VITE_LOOK_ONLY=1` at `/catalogue/` (`web/src/lib/look.ts`): Catalogue, Storefront, Styles and
Parts with Search; Hide discontinued always on.

- `npm run lookonly:stage -w server -- [folder]` (default `~/.protos/sku-creator/live`): copies the server, core,
  catalogues, storefront and the look-only page there, laid out as Protos is; takes the snapshot from this running
  server (`POST /api/lookonly/snapshot`, service token: dumped by the process that holds the database, never opened from
  a second) and only the pictures look only may send; runs the copy on a spare port and crawls it; swaps it in only if
  clean. Never copies `server/.env`, `.data` or `storage`.
- `npm run lookonly:check -w server -- <url>`: the crawl on its own, against a running look-only server.
- Run a staged copy by hand: in `<folder>/SKU Creator Alterego/server`, `PORT=5299 HOST=127.0.0.1 SKU_LOOK_ONLY=1
  SKU_LOOK_BASE=/catalogue SKU_LOOK_SNAPSHOT=<folder>/data/catalogue.tar.gz SKU_STORAGE_DIR=<folder>/data/storage
  node --import tsx src/index.ts`.
- What still travels: the page's code still holds the making and checking screens (Create, approvals, price lists), out
  of reach (no route to them, and the server answers none of their requests); no rate card or cost figure is in it.

## Workflow (editor)

1. **New SKU:** pick the kind, category and generator.
2. **Sources:** drop CID/PID drawings, spec sheets or photos; add product URLs or catalogue KB docs.
3. **Extract:** Claude (or the pattern matcher) proposes values with a quote and locator for each. Apply them into the draft.
4. **Check:** a value applied from a source shows "not checked" until a person confirms it against the source. A value typed by hand is recorded as entered by that person. Neither stops it being sent: the Category checker sees what was not checked. (Values the chat reads from a page or a PDF's text are checked as they are read.)
5. **Preview:** 3D, plan and elevation update live; try parameter values and finishes; see the price.
6. **Send for Category check.** See maker-checker below. Live versions are frozen; changes go into a new version, and the live one stays live until the change is approved.

**Tabs (10 Oct 2026).** All fields shows one thing at a time: **Sources · Basics · Size & model · Options · Finishes · Hardware & fits · Price · Specs** on the left (tabs with nothing to show are left out), the preview on the right. A tab with something to fix carries the count; an item in the system checklist opens its tab. The last tab is remembered per browser. At 1440 x 900 every tab but a long Sources list fits without scrolling. The guided and preset views are unchanged.

## Construction rulebook

The rules work out what HomeLane's construction documents already settle, so a maker decides only what is left. `packages/core/src/rules/` holds the engine (`factsFor`, `evaluateRules`, `applyDerived`) and the rulebook (`RULEBOOK`). Four kinds of rule: **derive** (works a value out), **allow** (limits a choice), **check** (blocks or warns) and **fit** (how a SKU sits with the rest of the catalogue). Each rule carries the sentence a maker reads and its source, with a basis:

- **Construction doc** (CID/PID): enforced; an error stops the system check.
- **Module library**: the module's own definition (ranges, formulas).
- **Convention**: HomeLane practice inferred from quotes and SpaceCraft (depth 560, BWR carcass, line height, price). It advises (warnings only) until Category approves it.

Phase 1 covers kitchen base units (handle, Gola and G-profile lines), 20 rules from the Floor Standing Handle & Gola Kitchen CID V4, the Blind Corner 2026 CID/PID, the module library and the quotes. The server (`server/src/services/rulebook.ts`) supplies what rules need beyond the SKU (the line's height in the live catalogue, the quoted price or market estimate x…), writes derived values into every draft on save (twice, so a height change re-prices), adds rule findings to the checklist as `R:<rule id>`, and refuses to send or approve a version with a rule error. A value a person stated stays; an override needs a reason and shows to the Category checker.

On the SKU page, kitchen base units open in the **Guided** view: 1 What is it (template, line, sources), 2 What's different (default width, hinge side, finish families offered, showcase colour), Set by the rules (each value with its reason, basis and source, and Override), Checks, and 3 Send for check. **All fields** shows the full editor.

### Model checks

The rules above check what a SKU states; the model checks (`packages/core/src/rules/model.ts`, part of `RULEBOOK`, every library module) check what it builds. They read the generated 3D model geometrically, so a generator fault is caught before a customer sees it:

| rule | from | checks |
|---|---|---|
| `mc.handle` | Handle Position details 2025, Hinged Wardrobe CID V3, Foyer CID V3 | each handle where the hand meets its front: 60 from the top below hand height (base), 60 from the bottom above it (wall, loft), centred 1042 mm from the floor on a tall door (wardrobes, dressers, tall units); drawers and flap-downs centred, 60 from the top; lift-ups 60 from the bottom; a framed front on its rail |
| `mc.drawer-box` | Kitchen CID V4, wardrobe drawer construction, HL Junior CID | a drawer box behind every drawer face (L-corner drawers too) |
| `mc.top` | Kitchen CID V4, vanity CIDs, Entertainment Unit CID V4 | every unit closes its own top: a top panel, or on rippers its own counter top; only a kitchen base unit stands open under the kitchen counter |
| `mc.own-top` (fit) | Entertainment Unit CID V4, Suspended Vanity CID | a TV unit carries its own 18 mm counter top in the shutter finish, a vanity its own 20 mm granite top 40 mm past the shutters (with the counter-mount basin and tap on a sink unit), part of the unit's model and price. Exported to SpaceCraft as `own_top` |
| `mc.counter-top` (fit) | same | what goes over an open-topped unit: the kitchen counter (with the sink), a vanity's 20 mm granite with its counter-mount basin, a TV unit's counter top. Exported to SpaceCraft as `counter_top` / `basin` |
| `mc.drawer-space` | HL Junior CID | a drawer next to open space (a niche over it, knee space under it) closes on a fixed shelf |
| `mc.blind-panel` | Kitchen CID V4, Blind Corner 2026 | a blind corner's blind part is closed by a coloured blind panel |
| `mc.fronts-inside` | module library | no front reaches outside its unit (a formula read wrong) |

On 81 live SKUs they found nothing after the October 2026 generator fixes; before them they caught every one of: wardrobe and tall-door handles near the top of the door (kitchen rule applied to tall units), open-topped side table, puja and units that never get a counter, the study table's and shoe rack's inbuilt counter top standing up as a door, drawers with no box, open blind sections. Across the whole module library (6,528 templates built at mid size), 286 still fail, mostly library data (a Pantheon puja door 8 mm taller than its unit, grinder pull-outs with a sideways internal drawer): a SKU made from one is blocked until it's fixed or overridden with a reason.

The **Live catalogue > Model check** view draws every live library module as it is built now, with what the rules find. Live cards draw every SKU built by a generator (library modules, presets, furniture, appliances, curtains, concepts) from its model as built now, at the card's shape (a captured thumbnail is kept with the version it was taken of, and published versions don't change), so a generator fix shows everywhere at once; only a SKU with an uploaded model shows its capture. A capture is always rendered at 480 x 400 with the camera matched to it, so it can't come out squashed when the editor panel is hidden (the 15 Oct batch was captured that way at 600 x 300; the cards no longer show those). When a fix changes a live model's size, `npm run reissue:models -w server` lists those SKUs and `-- --send` re-issues them as new versions for Category check.

## Presets

A preset is live SKUs put together as one unit: a TV unit (or two) with a wall panel over them, a wardrobe with a study table or a dresser beside it, a loft on a wardrobe, a tall unit with its built-in oven inside. It is a made-to-measure (Nucleus) SKU on the generator `preset.assembly@1`, filed under Presets by room (migration `012_presets.sql`).

- **Parts are live SKUs, as approved.** Each part keeps its live version's definition (`geometry.preset.components[].build`), so a published preset is built the same way until someone refreshes a part. On every save the server takes each part's definition, fit and price again from its pinned version (`services/presets.ts`); the client is never trusted for them. Each part's approved version is a reference (a link to its page).
- **Placed against each other.** The first part starts the row; each later part goes against an earlier one: `right` or `left` (beside, with an optional gap), `above` (on top, e.g. a loft), `wall` (on the wall over a part, or over a run `of` ... `to`, at its own height unless `y`), or `inside` (an appliance in a unit's opening: the tallest stretch of the unit's face no front covers, its face in line with the doors). `arrangePreset` in `packages/core/src/generators/preset.ts` does it; the generator moves every part's boards into place, names each part's fronts after it and keeps each part a separate box for the drilling. Since 17 Oct 2026 also `on`: mounted on the face of a part (a TV on its wall panel, a mirror on cladding), centred on it unless `y` or `dx` move it; it shares that part's space by design, so the overlap check passes it.
- **Its own rules** (`packages/core/src/rules/preset.ts`), in the system check: every part live at the version the preset has (else refresh it), the price as the sum of the parts' approved prices (derived, citing each part and version), nothing overlapping, an appliance fitting its opening by the cutout its maker states (`requires cutout.*`), floor units with their faces in line, and gaps between parts (a filler up to 150 mm).

Make one three ways: **Create with Claude** ("make a living room preset: two TV units with the Linea panel over them": Claude finds the live parts with `find_live_skus`, then `create_preset`; `set_preset_parts` changes the parts), **Put together a preset** on In progress or Create (opens the preset builder), or `POST /api/presets`. The editor opens a preset in its builder (Preset / All fields): parts with their version, size and price, where each goes, a search of the live catalogue to add more (an appliance goes inside the unit with an opening, a wall piece over the floor units, anything else beside the last), refresh to a newer live version, room and canvas role, one finish across the parts, and the checks.

`export:spacecraft` packs every live preset as one unit (group "Preset", its room and role, its own model, the sum price, and where each part sits), and SpaceCraft offers it in Nucleus by room. A live `tvWall` preset replaces the TV units and panel in the living-room reveal for the bigger budgets, with the counter top over its TV units.

Showcase living rooms (17 Oct 2026, PD: "a complete living room preset for the TV unit, including wall cladding ... different combinations"). Each was made by one plain message in the Create chat, PD's way of showing that a preset needs no form. Five TV walls of live SKUs, all waiting for Category check. They are not for SpaceCraft work, and if approved they would go out with the next release.
- PRE-FEB-SWPTV46-LF: Fusion 2100 base, Salvis 1800 panelling, 55-inch Neo QLED on it. Rs ….
- PRE-FES-LINEA-LF: floating Fusion 1800 console hung 300 mm up, Linea cladding, 50-inch TV. Rs ….
- PRE-FEB-C-OVALIS-LF: glass crockery talls either side of a Fusion 1500 base, Salvis 1500 panelling, 55-inch TV. Rs …. Corrected in the same chat from an 1800 panel that didn't fit between them.
- PRE-FES-SWPTV46-LF: compact 2BHK wall, Fusion 1500 console, Salvis 1500, 43-inch TV. Rs ….
- PRE-C-FEB-FLORET-LF: 900 glass crockery tall, Fusion 1800 base, Floret cladding, 65-inch The Frame. Rs ….

The same day: loose furniture (`LF-TV-55`) is no longer taken for a loft frame (`LF-S-...`) by the preset rules.

Samples sent for Category check (9 Oct 2026): PRE-B2SPO-LINEA TV wall (two TV units with the Linea panel, 1800, Rs …; made in the chat), PRE-HW-STPDR wardrobe with a study table (Rs …), PRE-HW-HWD2ED wardrobe with a dresser (Rs …), PRE-T1BS1TSO-APL oven tower with a built-in oven (Rs …; the oven is the sample SKU APL-OVN-60S, illustrative).

- **Parts still being made.** A part can be a SKU still being made (a draft, or a version in Category check): the builder and Claude find them (`/api/presets/parts?in_progress=1`, `find_live_skus` with `include_in_progress`) marked "being made". The preset is built and checked straight away, but `ps.live` holds it until every such part is approved at the version the preset has, so a composite can be put together from new library parts in one go.
- **Composites from library modules.** A unit like a TV wall with glass side cabinets is a preset of modules: stack them with `above`, span a panel or open shelves over parts with `wall` (`of`, `to`) at height `y`. Sample (10 Oct 2026, from PD's photo): PRE-TVWALL-GLASS-2100, side cabinets of a 1 shutter base, a medium tall aluminium-glass unit and a 1 shutter top, a console of two drawer-and-open-niche units, a 1200 front panel and two open wall units, 2100 x 473 x 2318, Rs …; it and its 14 new parts (`catalogues/living-room.json`) wait for Category check.
- **Kitchen units for other rooms.** A kitchen base module made into a SKU with `own_top` (the module form, `create_from_module`, or a manifest entry) closes with its own 18 mm counter top in the shutter finish instead of waiting for the kitchen counter (`ModuleSpec.own_top`, rule `mc.own-top`), is coded `-OT`, can be filed in another category, and is priced from the estimate (the quoted kitchen unit has no top). Samples: B2S-800-OT, B3DR-600-OT.

## Maker-checker

The app is laid out along the flow: **In progress** (drafts and checks, as a board), **Create** (Claude, a form, or a module template), **Live catalogue** (approved SKUs only, in green; what quotes and SpaceCraft read, with the developer feed behind a toggle) and, set apart, **Module templates** (the design platform's module definitions: where made-to-measure SKUs start, never live themselves).

- **Maker: anyone.** Creates or changes a SKU and sends it for checking. Every save records who made it (`sku_version.edited_by`).
- **Checker 1: the system.** The validation checklist (sources, sizes, finishes, price). A version with issues can't be sent, and it runs again on approval.
- **Checker 2: the Category team.** Someone on the team (`category_checker`, managed from the role pill in the top bar) approves it into the live catalogue or sends it back with a reason. Never someone who made that version (`version_makers()`). Discontinuing or reinstating a live SKU is a Category decision too.

The database enforces it (`db/migrations/011_maker_checker.sql`: `publish_sku_version`, `reject_sku_version`, `set_sku_discontinued` call `assert_checker`), so the API and scripts can't skip it. Anyone can add the first Category checker; after that only the team changes the team. There's no sign-in yet, so the team matches the name in Working as. The scripts send versions for Category check; `CHECKER=<name on the team>` lets that person approve them in the same run. Seed sample SKUs go live without a checker.

**Approving several at once.** The Category check column on In progress has a box on every version this checker may approve, **Select all** and **Approve N**: `POST /api/versions/publish-many` approves each in turn (parts before presets) through the same database checks and the system check, and says how each went.

**Checkers who approve their own work** (`db/migrations/013_self_approval.sql`, 10 Oct 2026, asked for by PD). `category_checker.self_approve` lets a checker approve versions they worked on (PD has it; `PATCH /api/team/:name` changes it, team only); such an approval is recorded as "Approved own change (maker and checker: …)". The database and the to-check count honour it. In the app everyone wears one hat at a time: the top bar's **Maker | Checker** switch (remembered per browser). As Maker you make and send; as Checker the editor and the bulk approve offer **Approve**, on your own versions too when the team lets you, saying it is recorded as approving your own change. Checker needs someone on the Category team: from any other name it opens the team, where **Check as PD** switches to that person and to Checker. The team dialog also has each checker's "approves own work" switch (team only).

## API

| | |
|---|---|
| `GET /api/catalogue` | the room-builder feed: current SKUs, live version, full definition |
| `GET /api/model-check` | every live library module and preset, its model as built now, and the rule findings on it |
| `GET /api/presets/parts?q=`, `/api/presets/part/:code` | live SKUs a preset can take; one as a preset part |
| `POST /api/presets` | a new preset draft: name, room, role and parts `{sku, place, y}` |
| `GET /api/skus`, `POST /api/skus` | library; create a draft |
| `GET /api/shades`, `POST /api/shades/import`, `POST /api/shades/:code/texture` | the Core finish board; the sheet's shades in; a sheet shade's finish image |
| `POST /api/shades/:code/sheet-code` | a colour not on the sheet given its sheet shade, or `null` to take it back (Category team) |
| `GET /api/next`, `POST /api/next/calls`, `PUT /api/next/themes/:id`, `POST /api/next/brief` | what to build next; a call on a suggestion; a theme's weight; Claude's brief |
| `POST /api/next/asks` (localhost origins), `GET /api/next/asks`, `DELETE /api/next/asks/:id` | a search that found nothing, from SpaceCraft; the list; take a test one out |
| `GET /api/control?source=sim\|data`, `GET /api/control/item?ref=` | the catalogue: inputs, SKUs, usage, groups, coverage, flags, switches; one item in full (refs like `sku:B3DR-600`, `hardware:hinge`, `finish:acrylic`) |
| `POST /api/control/impact` `{ref, to}` | what switching an item to `closed_new`, `discontinued` or `live` would touch, and whether it may go now |
| `POST /api/control/switches`, `POST /api/control/switches/:id/{make,decline,withdraw}` | propose a switch (anyone); make or decline it (Category team); withdraw it |
| `POST /api/control/ask` | Ask the catalogue: Claude with the page's working as tools |
| `GET /api/control/closed`, `GET /api/control/closed-inputs` | the SKUs closed to new designs; the shades and finishes switched off: for the SpaceCraft export |
| `GET /api/skus/:id?version=` | SKU + version + references + checks + fit matches |
| `PUT /api/versions/:id` | save a draft |
| `POST /api/versions/:id/{submit,reject,publish}` | workflow |
| `POST /api/skus/:id/new-version`, `/discontinue` | lifecycle |
| `POST /api/skus/:id/references[/upload]` | add sources |
| `POST /api/versions/:id/extract` | `{mode: "ai" \| "heuristic"}` proposals |
| `POST /api/versions/:id/model`, `/thumbnail` | GLB upload (scale-checked), captured thumbnail |
| `GET /api/versions/:id/{model.glb,plan.svg,elevation.svg}` | exports |
| `GET /api/versions/:id/cutlist.{csv,json}?param=value` | cut list for a configured modular unit |
| `GET /api/versions/:id/drilling.{dxf,csv,json}?param=value` | drilling for a configured modular unit (the JSON includes the hinge schedule and review issues) |
| `GET /api/versions/:id/drilling.html?param=value` | printable drilling review pack |
| `GET /api/versions/:id/elevation.svg?holes=1` | elevation with hinges and drilling issues |
| `GET /api/creator/sessions` | the chat log: every chat, its SKUs, tokens and cost |
| `POST /api/creator/sessions`, `GET /api/creator/sessions/:id` | start or open a chat (with spend, limit and SKUs) |
| `POST /api/creator/sessions/:id/{attachments,turn,current}` | add a file; send a message (NDJSON stream); pick which SKU Claude edits |

## Known limits

- **Sample data is illustrative.** Every sample SKU carries a reference saying so. Rates, dimensions and the oven/sofa/fridge are not real products.
- **Swatches are partial.** The Core Finish Sheet is in (the Core finish board), but HomeLane's finish images cover 169 of its 507 current shades and RAL codes 3 more; the rest need the vendor's swatch. Shades not on the sheet have display colours only. The 3D view and the GLBs don't use the finish images as textures yet (that comes with the 3D realism work, with the module GLBs' missing UVs).
- **Usage in SKU Creator's catalogue is simulated** until HomeLane's order lines are connected: the default source is a made-up book, labelled on every screen. Inputs are known by type from the rate card (a soft-close hinge, a 160 mm bar handle), not by make and model; brands are stated on 7 SKUs.
- **The Next page's real data is thin.** Seven HomeLane quotes; customer asks and defects come from test journeys until the apps collect real ones. Each suggestion says what backs it.
- **Claude is tested on one drawing set.** The G-profile chat was replayed live on Sonnet 5.5 and Haiku 4.5; other file types (photos, spec sheets, scans) only with the scripted stand-in. "Read with Claude" extraction is untested live.
- **Citation checks need a text layer.** Values read from photos and scanned PDFs cannot be checked against text: they go to the Category checker marked "not checked".
- **Older chats** now send their long PDFs as the text index too, so Claude may call `view_pages` to see a drawing it saw whole before.
- **No login yet.** The UI sends a "working as" name; the MyHQ plugin brings real identity.
- **Image-to-3D is not wired.** Fixed SKUs use a proxy until a GLB is uploaded; the upload is checked against the stated size. Concepts are laid out from parts instead (see Concepts).
- **Link reading is tried on public pages, not yet on shop product pages.** Shops that build pages entirely in the browser give too little text; the chat says so and asks for the sizes.
- **Library models are built from Nucleus's front list.** Nucleus gives the fronts and a construction name, not the carcass, internals, tops, counters or basins; the generator fills those in from the CIDs, and the model checks are the guard. Not drawn yet: jali patterns on puja shutters (Shoji jaali screens are drawn since 15 Oct), the HL Junior wheels and radii, the dresser's set-back upper part, the vertical support between two side-by-side pencil drawers.

## Next

1. Turn on Claude and build a small golden set (10 real spec sheets / CIDs with known values) to measure extraction.
2. Image-to-3D provider behind the same "upload model" path (Meshy / Tripo / Hunyuan3D / self-hosted TRELLIS), always scaled to the stated size.
3. Finishes: vendor swatches for the 335 sheet shades HomeLane has no image of; the finish images as textures in the 3D view and GLB export.
4. More generators: curtains hosted on a window (today they are drawn on their own), beds made to measure.
5. Point the SpaceCraft room builder at `GET /api/catalogue`.
6. Control: HomeLane's order lines in place of the simulated book; hardware by make and model (Hettich Sensys, Blum Clip top) so a brand's switch-off knows its modules, and its close-up shows that make.
7. Create as strong as the chat that made the beds: a bed or sofa *recipe* the agent fills in from a photo (headboard type, channels or tufting, wings, legs, storage, fabric weave) in place of the hand-coded designs, and a tool to read a product page. Today the agent makes more of the 17 coded bed designs but a new design only from boxes and rods.
8. Close-ups of a lift-up (its gas strut), a corner carousel and a pull-out basket; a wardrobe's internals.
