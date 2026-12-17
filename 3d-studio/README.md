# 3D Studio Alterego

HomeLane beds in 3D, made real. On 18 Nov 2026 PD asked to separate the 3D creator from SKU Creator V2, or fork it,
so it could do more real 3D. This is that fork. V2 is not changed and keeps its own 3D. The same day PD narrowed it:
"just keep the models that we are creating right now and nothing else". So the studio makes one thing, V2's live beds
(610) dressed real, each by **the bed rulebook** ([docs/bed-rules.md](docs/bed-rules.md)).

It is PD's prototype on his Mac, not a HomeLane system.

## Run it

SKU Creator V2 must be running (`npm start` in `SKU Creator V2/`). Then:

```bash
npm run setup     # once: links node_modules to V2's
npm start         # http://127.0.0.1:5285
npm test
npm run real:fetch # once: the scanned fabrics and the room light (Poly Haven, CC0, 146 MB) into assets/
npm run real:beds  # the three realistic beds of 16 Nov 2026, into exports/beds-real/
npm run real:check # the bed rulebook over a sample of V2's beds (-- --all for every one, -- <code> for one)
npm run rules:doc  # docs/bed-rules.md from real/beds/rules.ts
npm run real:levels -- <code>  # one bed at every level (full, room, light, tiny), into exports/beds-levels/
npm run real:push   # every live bed made real at the light level and uploaded to V2, shown in SpaceCraft (-- <code> for one, -- --dry to check only)
```

## What it does

- **Lists V2's live beds** (every designed item on a bed design type: 574 beds, 36 kids' beds), read over V2's API
  with V2's token, as "3D Studio". Nothing priced is kept (`src/v2.ts`).
- **Makes each one real** when it is opened: its frame is V2's own design at its settings, rebuilt in detail, and
  dressed by the bed rulebook (`real/beds/dress.ts`): scanned fabrics tinted to the SKU, a made bed, the room's shading.
- **Checks every rule** (`real/beds/rules.ts`, `checkBed`) on what was made, and keeps the model with the results. A
  bed that fails a must is marked failed. Over the budget, a bed is drawn again at lower detail.
- **Keeps every model** with its report in `.data/models`, keyed by the bed's version and the studio's code revision.

### The bed rulebook

`real/beds/rules.ts` is the one place a bed's structure is set. It holds:

- **`BED`:** the numbers: mattress, comforter drop and turn-down, quilting, pillow sizes and lean, cushions, throw,
  shading, budget. The dressing reads them from here, and a test refuses copies in `dress.ts`.
- **`RULES`:** 22 rules in plain words, each with why and whether it is a must.
- **`checkBed`:** each rule checked against what a dressing made (`BedFacts`).

`docs/bed-rules.md` is written from it (`npm run rules:doc`; a test fails when it is out of date). Whoever makes a bed,
in the studio, by script or by an agent, makes it with `dressBed` or passes its facts to `checkBed`.

### Parked

The other looks (V2's own model, the studio's plain geometry) and the Claude photo runs (`src/runs.ts`, `src/draw.ts`)
are still in the code but off the screen and the API.

## Folders

| Path | What |
|---|---|
| `src/server.ts` | the server and the looks; `/api/items`, `/api/items/:code/model.glb?look=`, `/report`, `/photo/:n.jpg`, `/api/claude/*` |
| `src/v2.ts` | the one link to V2 |
| `src/build.ts`, `glb.ts`, `render.ts`, `png.ts` | a model, its GLB, thumbnails and checks (copied from V2's server) |
| `src/draw.ts`, `runs.ts`, `claude.ts` | drawing to photos on Claude (copied from V2) |
| `geometry/` | the studio's own copy of V2's geometry package, every design type |
| `real/fabrics.ts`, `real/fetch-assets.ts` | the scanned fabrics: fetched once, tinted to any colour, a quilted cover; `assets/manifest.json` says where each came from |
| `real/beds/` | the realistic bed: `ao.ts` bakes the room's shading onto it; `dress.ts` dresses any bed; `mesh.ts`, `tex.ts`, `glb.ts` its meshes, textures and GLB writer |
| `web/` | the one screen |
| `test/` | the studio's own tests, and V2's geometry tests run on the copy |

## API

| Route | What |
|---|---|
| `GET /api/health` | up, the studio's code revision, whether V2 answers |
| `GET /api/items?q=&category=` | V2's live beds |
| `GET /api/rules` | the bed rulebook: its version, numbers and rules |
| `GET /compare?code=` | one bed at every level, side by side under one camera |
| `GET /api/levels/:code`, `/api/levels/:code/:level.glb` | each level's size and triangles; its model |
| `GET /api/items/:code/model.glb?level=` | the bed made real at a level (full by default), once, and kept |
| `GET /api/items/:code/report` | every rule's result, its checks, size, triangles, bytes, time to make |

### Into V2 and SpaceCraft (PD, 23 Nov 2026)

PD: "let V2 keep uploaded GLBs and swap in real beds". `npm run real:push` makes each of V2's live beds real at the
light level (it opens in a browser; a home holds several), checks it by the rulebook, compares its footprint with V2's
own model of it, and uploads it to V2 as "3D Studio" (`POST /api/models/upload`). V2 keeps it and shows it in place of
its own model; SpaceCraft gets it with V2's next export (`npm run spacecraft:export` in SKU Creator V2). Each upload is
a change in V2's Activity: undone there, the bed shows V2's own model again. A bed that fails a must, or whose size
strays from V2's model, is not sent. What was sent is noted in `.data/pushed.json`, so a run sends only what changed.

## Not yet

- The other levels into SpaceCraft (room for close-ups and renders), and the beds V1's catalogue places by role.
- Each bed's own fabric matched from its store photos (today every upholstered bed is velvet).
- Tufting buttons drawing the fabric in, piped headboard edges, a cloth-simulated comforter.
- Sending a real bed back to V2. V2 draws every item from its design type and settings, so a dressed model can't go
  back until V2 can keep an uploaded GLB. That would be a change to V2, so it is PD's call.
