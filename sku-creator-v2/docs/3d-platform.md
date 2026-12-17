# The 3D platform: design

*PD's prototype, on his Mac; not a HomeLane system. Designed 14 Nov 2026; steps 1 to 3 of section 8 built the same day
(section 9 says what was built and what it found). PD asked for 3D models and thumbnails as an activity of their own,
called by the Configurator rather than living in it, with one route for modular items and one for non-modular.*

**3D becomes one module in V2 with one way in and one way out: an item version goes in, and its model, its thumbnails,
a check report and a 3D status come out.** Modular items are built by code from the same geometry the factory files
come from. Non-modular items are drawn by Claude from photos and size, checked against those photos and approved by a
person. It runs as a worker on V2's own store, under V2's access rules, not as a separate app.

---

## 1. Where it starts (14 Nov 2026)

- Of V2's live items, 5,504 have some 3D:

  | 3D today | Items | How it is made |
  |---|---:|---|
  | Modular | 1,854 | Nucleus's bill or a V2 generator, drawn at the setting asked |
  | Designed model | 1,884 | a fixed-item design (sofa, bed, appliance, TV...) set from name, size and photo |
  | Stand-in shape | 1,765 | a box at the item's size: furniture 957, appliances 597, decor 210 |
  | Run item | 1 | the skirting by the run |

- 27,455 live items have no 3D. Most are services, furnishings and decor that need none, so the real gap is much smaller
  than this number. Section 7 asks how to tell the two apart.
- **Models are made on request, not kept.** `/api/items/:sku/model.glb` builds the GLB from the item's generator and
  settings each time (`buildGeometry`, then `irToGlb` in `server/src/glb.ts`). SpaceCraft loads the same address.
- **Thumbnails are made in three places:** the browser (`web/src/pages/Thumbs3D.tsx`, one WebGL view, a picture per
  model), an SVG elevation (`/icon.svg`), and a software renderer with no browser (`designs/scripts/render.ts`, used
  to check sofas against store photos).
- **Non-modular 3D so far came from scripts**, each run by hand and sent in as a change set: `designs:fixed` (9 Nov,
  3 items a group plus V1's sofas and beds), `sofas.ts`, `sofa-fabrics.ts`, `sofa-photos.ts` (Haiku reading photo
  colours), `trial.ts` (Haiku and Sonnet against V1's sofas). The Create agent drafts a new fixed item on its nearest
  family's generator and says it is a stand-in.
- **An uploaded GLB can be read and checked** for size (`inspectGlb`, `scaleCheck`), but no screen uses this yet.

Hence the parts exist. What is missing is one place that owns them: a queue, a status per item, kept outputs, and a
check that says whether a model is good enough.

## 2. One way in, one way out

**In: a 3D job.**

- the item and its version (`sku_id`, `version_id`)
- the settings to draw it at (`params`, `picks`, shade), or none for its default
- why: `preview` (the Configurator, a person waiting), `publish` (a change set went live), `batch` (a person asked for a
  group or a category), `repair` (a check failed)
- who asked, under their role, as every write in V2

**Out: what the job made, kept against the version.**

- the GLB, and thumbnails in 3 views (three-quarter, front, side) at 2 sizes
- the check report: size against the item's stated W x D x H, triangle count, for non-modular the photo comparison and
  its score, what the model was made from (generator, settings, source photos), and the cost of any Claude calls
- the item's **3D status** (section 3)

**Kept by content.** A model is a function of the version, the settings and the generator's code version. The kept
file is keyed by a hash of these three, so a cost change never rebuilds anything (costs are not in the version), a
new version or a generator change does, and the same setting is never built twice. `model.glb` keeps working as now,
and serves the kept file when there is one.

## 3. The 3D status

Each live item carries one status, shown on Items, the item panel and the Catalogue:

| Status | Means | Who moves it |
|---|---|---|
| `none` | no 3D, and it needs one | |
| `not-needed` | a service, a fabric by the metre, a charge: nothing to draw | a rule by category, or a person |
| `stand-in` | a box or a family's look at its size | the platform |
| `drawn` | a model made for this item, checks not yet run or not all passed | the platform |
| `checked` | every check passed | the platform |
| `approved` | a person has looked at it and agreed | a person, through a change set |

- Modular items go straight to `checked` when the geometry builds and its size checks pass: the model is the cut list,
  so there is nothing further to agree.
- Non-modular items stop at `checked`. They are customer-facing pictures of something HomeLane buys, so a person's yes
  makes them `approved`, as the sofas were on 9 Nov.

## 4. Route 1: modular

- **Built by code only, from `@v2/geometry`.** The same generator and settings that give the cut list, the DXF, the
  drilling programs and the price give the model. This link is the reason modular 3D can be trusted, so the platform
  never takes a modular model from anywhere else: no upload, no Claude.
- **Nucleus modules** are drawn as Nucleus's bill cuts them (`nucleusDrawn`), at the version's Nucleus layer.
- **What is kept:** each item's default setting, and every setting a design actually used (SpaceCraft's sent designs,
  Homebook projects). Any other setting is built on request, as today, and kept after.
- **When it runs:** on a publish, for every item the change set touched; when a generator's code version changes, for
  every item on that generator (in the background, oldest first); in the Configurator, for the setting on screen.
- **Cost:** nothing beyond machine time. 1,854 items at a default each is a few minutes.

## 5. Route 2: non-modular

The non-modular route turns a product's photos, size and name into a model on one of V2's design types. Claude never
writes a mesh: it picks a design type and sets its settings, which are data, and V2's code draws it.

1. **Gather.** The item's photos (store pages, a vendor's sheet), stated size, name and category. Without a photo or a
   size, the job stops at `stand-in` and says what is missing.
2. **Pick the design type.** By rule first (an AC is `appliance.storeLarge@1`, a bed is `furniture.storeBedroom@1`),
   Claude only where the rule can't tell. Where no design type fits, the job stops and records the item for a new
   design type, which needs code first, never made on the fly.
3. **Set it.** Claude (Sonnet) reads the photos and sets the design type's settings: proportions, parts, legs, arms,
   headboard, colours by part. Haiku reads photo colours where only colours are needed, as on 9 Nov.
4. **Render and compare.** `render.ts` draws the model from the photo's angles, and Claude compares the two and corrects
   the settings. At most 3 rounds, then the job keeps its best attempt and its score.
5. **Check.** Size within tolerance on each axis, colours within tolerance of the photo, the photo score above the bar
   (section 7).
6. **Propose.** Passed items go into New as one change set a batch, each with its photos, its renders side by side and
   its report. A person approves. Agents never approve or publish.

- **Spend:** through V2's key (`~/.protos/sku-creator-v2.env`), every call in its own ledger
  (`.data/3d-spend.jsonl`), with its own cap set by PD, apart from the agents' $20. Each batch shows its estimate before
  it runs and stops at its share of the cap.
- **Families first.** One design per family, then its variants (sizes, fabrics, colours) set from it without Claude
  where the name and size say enough, as the sofa fabrics were. Most of the cost is per family, not per item.
- **An uploaded model** (a vendor's GLB, or the 3D team's own) is the third way in: read, scaled and checked by
  `scaleCheck`, then proposed the same way. It wins over a drawn one when both pass.

## 6. Where it runs and who calls it

- **A worker beside the V2 server**, on the same Postgres, the same `access.ts` and the same change-set path. A job
  table (`model_jobs`) holds the queue; one worker takes jobs in order of why: `preview` first, then `publish`,
  `repair`, `batch`. A long batch never slows a screen.
- **Kept files** in `.data/models/` by hash, with a row per kept model (`item_models`: version, settings hash, GLB and
  thumbnail paths, report, status). The database stays small; the files can be rebuilt.
- **Callers:**
  - Configurator: a `preview` job for the setting on screen; it shows the kept model at once when there is one.
  - Publish: `publish` jobs for every item the change set touched.
  - A new 3D screen: statuses by category, start a batch with its estimate, review proposals with photo and render side
    by side, retry, mark `not-needed`.
  - SpaceCraft and the look-only catalogue: read the kept GLB and thumbnails, never start a job.
  - Create and the module agent: start a non-modular job for what they drafted, rather than leave a stand-in.
- **Not exposed beyond this Mac.** Nothing new reaches the look-only catalogue except the files SpaceCraft already gets.

## 7. Open questions for PD

- **What is "good enough" for a non-modular model:** size within a tolerance (5%?), colour close to the photo, and a
  photo score above a bar, or a person's yes on every item regardless?
- **Should a stand-in box show anywhere a customer sees it** (SpaceCraft's customer views, v4 visitors), or should the
  item stay hidden there until it is `checked`?
- **Which categories are `not-needed`** by rule: services, fabrics by the metre, installation charges, and what else?
- **The spend cap** for the non-modular route, and which categories go first. The 957 stand-in furniture items are the
  most visible.
- **An uploaded model against a drawn one:** when both pass, the uploaded one wins, unless PD says otherwise.

## 8. Build order

1. **Statuses and kept files.** `item_models`, the status per item, modular models and thumbnails kept on publish and
   by hash. The Items screen shows the status. No Claude.
2. **The worker and the queue.** `model_jobs`, the Configurator's preview through it, the generator-change rebuild.
3. **The 3D screen.** Statuses by category, `not-needed` rules, batches, review.
4. **Route 2 on one category,** 20 stand-in furniture items, on a copy, with the cost per item and the hit rate, before
   PD sets the cap.
5. **Route 2 at scale,** by family, then the upload path.

Each step goes into `SPEC.html` and the tests as it is built, and each runs on a copy of the store before V2's own.

## 9. Built: steps 1 to 3 (14 Nov 2026)

**The modular route runs, and every live item has a 3D status.** No Claude anywhere in it; nothing is spent.

- **Where it is.** The store's side is `packages/store/src/models3d.ts` (tables `item_model`, `model_job`,
  `model_mark`); the server's is `packages/server/src/models3d.ts` (the loop), `models3d-build.ts` (one model built and
  checked), `models3d-thread.ts` (the worker thread) and `models3d-api.ts` (the screen's routes); the renderer moved to
  `packages/server/src/render.ts`. The screen is 3D models (`#/models`), under Design and factory. Tests:
  `packages/server/test/models3d.test.ts` (11).
- **The loop runs in V2's server**, the one process that holds the store, and builds each model in a worker thread.
  Files are in `.data/models/<hash>/` (`V2_MODELS=off` switches the platform off). A model is about 70 to 150 KB with
  its four thumbnails.
- **What asks for models:**
  - an item's own `model.glb` with no setting (the Items panel, SpaceCraft's fetch through it): served from the kept
    file when there is one, else drawn now and a preview job asked for;
  - the Configurator opening an item (a 3D chip by its name, linking to the 3D screen);
  - a publish or a change set going live: the platform follows the outbox as a consumer (`models3d`), from the moment
    it first starts, not the history;
  - a batch from the 3D screen, its size, time and cost ($0) shown first;
  - a repair of a failed job, from the item's panel;
  - the code changing: on each start, every live item's model made on older code is asked for again, last.
- **Only each item's own setting is kept.** A setting changed on the Configurator is drawn on request as before. Keeping
  "every setting a design actually used" (section 4) waits for SpaceCraft's and Homebook's designs to be read.
- **Stand-ins are every `proxy.*` design type** (1,765 live items, the same count as the 14 Nov list); they are not
  built.
- **Who may do what.** Reading needs only a sign-in. A batch or a repair needs Run checks; marking what needs no model
  needs Draft and edit items (held to the role's categories); agreeing a designed model needs Approve items. Each mark
  is a change in Activity, undone there.
- **The checks, as built** (`models3d-build.ts`):
  - builds: the design type draws parts;
  - finite: every size a number above zero;
  - size: on each axis, the unit's body against its size setting, or the whole model against the item's own overall
    size, within 8% or 30 mm. Nucleus states a module's overall size (830 mm high on its legs, its depth with its
    shutters) and its setting the carcass (720 mm, 560 mm), so either holds. The body leaves out legs, skirting and a
    plinth, and in depth the fronts and handles, found by their part's name. A bed's stated height is its base's, so a
    bed only has to reach it;
  - glb: the GLB within 8% of what is drawn (it catches a model in the wrong unit, 10 or 25 times off);
  - triangles: at most 300,000, for SpaceCraft's canvas.
- **On V2's live catalogue** (`npm run models:check`, on a throwaway copy, 14 Nov 2026): 3,621 of 3,865 modular and
  designed models pass every check. The 244 that don't look like real faults in the data or the drawing, and stay
  drawn with the reason:
  - 110 HomeLane beds (one family, `HLS-FUR-0102-000148-*`) drawn 1,700 x 2,280 mm against a stated 2,070 x 1,590 mm;
  - 40 sofas drawn turned a quarter (813 mm wide against a stated 1,575 mm, and the other way in depth);
  - 36 sofas stated 9,754 mm high (a listing's typo);
  - 27 Nucleus wall boxes (`CUBO-WM*`) drawn as a 16 mm board against 300 mm or 600 mm;
  - 13 L-corner lofts deeper than they state, and some 18 others, one or two of a kind.
- **The first of step 4: TVs on Claude** (14 Nov 2026, PD: "Make the TVs look like the real products using Claude API
  Keys"). A TV design type, `appliance.tv@1` (`packages/geometry/src/generators/store/tv.ts`: bezels and chin, slim
  panel and the housing behind, feet, pedestal or none, logo, a Frame TV's rails; the screen always dark, PD's rule of
  17 Oct). `designs/scripts/photo-3d.ts` (then `tv-3d.ts`) has Claude (Sonnet, V2's key) set it from each TV's store photos and listing,
  renders front, three-quarter and side, and lets it compare and correct, at most three rounds; its spend goes to
  `.data/3d-spend.jsonl`, $3 a run unless `TV3D_CAP_USD` says. The three TVs of the 14 Nov batch ran for $0.13 in all
  and went live as change set #156 (rehearsed on a copy first, published as PD via Claude): the Crystal 4K from its six
  photos; the Neo QLED and the Frame TV from what Claude knows of the exact models, since V2 holds no photo of either.
  The size check now also lets a body meet the item's stated size (a TV's listing gives it without its stand).
- **Then ovens, microwaves and OTGs** (14 Nov 2026, PD: "Do ovens, microwaves and OTG"): a design type
  `appliance.oven@1` (`generators/store/oven.ts`: a built-in's fascia or a counter-top body on feet; the door's window
  into a dark cavity, or a mirror door; steel bands; the control strip or column with display, knobs and touch buttons;
  the handle; vents; logo). The script is now one for any design type, `designs/scripts/photo-3d.ts --design <key>`;
  an item that states no size gets one from Claude, said as assumed. Six items from their store photos for $0.24 (two
  Faber and Glen built-in ovens, two Faber microwaves, two Glen OTGs whose sizes Claude gave), live as change set #157
  after a copy rehearsal; no price moved. 3D spend so far $0.38, all in `.data/3d-spend.jsonl`.
- **The 3D screen as cards, and sharper pictures** (14 Nov 2026, PD: "it should just be like cards", then "the models
  look very patchy ... can they be sharpened further with more accentuation"). The 3D screen lists items as cards with
  their model's picture, opening on the items that have one (a list view stays). The renderer (`packages/server/src/render.ts`)
  draws like a product shot: a studio reflection across glass, gloss and metal, shading where parts meet (from the
  depth), and a fine line where parts meet, along creases and round the outline (light on a dark part). Thumbnails are
  twice the size (960 x 720; the card's 480 x 360, with the large one on sharp screens). The renderer and the thumbnail
  sizes are part of the code version (`geometryRev`), so a change to them makes every kept model again.
- **The Claude detail pass** (14 Nov 2026, PD: "go ahead with the Claude detail pass"). The TV and oven design types
  gained detail settings, each off by default so a model set before is drawn as it was: a TV's rounded corners, metal
  rim, bezel and stand finish, and its logo on a Frame TV's rail; an oven's rounded body, the window's printed border,
  ribbed glass and the racks seen through it, lit clock digits, rings round the knobs, a printed label, a frame round a
  mirror door, and where its logo sits. Refrigerators have a design type of their own, `appliance.fridge@1`
  (`generators/store/fridge.ts`: one door, the freezer over or under, French doors over a drawer, or side by side; the
  dark gaps; the door finish and rounded edges; bars, a pocket, a lip, a recess or no handle; a dispenser; a display with
  lit digits; the base grille; hinge caps; the logo top centre or in the corner). `photo-3d.ts --detail --model opus`
  starts from each item's current settings, shows Claude its current render, sends 800 x 600 renders and allows four
  rounds. Twelve items on Opus for $2.23 (two runs: the first's notes found racks and ribs drawn behind the glass and
  vents on the unseen side, fixed, and three settings missing, added): three refrigerators (moved from
  `appliance.storeLarge@1`), three TVs, six ovens, microwaves and OTGs; live as change sets #158, #159 and #160 after a
  rehearsal on a copy; no price moved; every model checked. The Electrolux 537L has no photo in V2: Claude set it from
  the model it names (ETE5722BA, dark stainless) after a first run read it as steel grey, and reads its listing's width
  and depth as swapped; both are unverified. The five lights and the bed were left: each is drawn by its own design
  made to its photo, and their design types take only colours. 3D spend so far $2.62.
- **The Claude route in the server** (14 Nov 2026, PD: what a pass learns "should already be baked into the tools ...
  Even if I run the same activity there directly, I get the same output"). The drawing moved from the script into
  `packages/server/src/models3d-claude.ts` (what each design type draws and its rules, the loop, the renders, the edits)
  and `models3d-claude-api.ts` (`/api/models/claude`: what it can draw and costs; `estimate`; `runs` to start one,
  checks.run; a run's progress, files and results; `runs/:id/propose`, items.draft, held to the person's categories).
  Each item's design type follows its category. What the passes learned is kept there: the current render shown
  first, renders at 800 x 600, four rounds, Opus by default, every tool call answered, no forced tool choice. The 3D
  screen's **Draw to photos with Claude** (for the items shown, cost first) and an item's **Draw to its photos with
  Claude** start the same run; a run's panel shows each store photo beside its model, what Claude read and what the
  design type can't show, and **Put in New as a change set** proposes it as the person. A run never proposes,
  approves or publishes by itself. `designs/scripts/photo-3d.ts` now asks the server for a run and follows it, so the
  two give the same result. Every server writes to V2's one ledger, `.data/3d-spend.jsonl` (a copy's run spends from
  the same key). Rehearsed on a copy: one refrigerator drawn, change set #161 on the copy only, $0.10.
- **The next passes** (PD, 14 Nov 2026): five items a category in `docs/3d-next-passes.md`, 26 categories, picked one
  product family each, across brands, photos first.

## 10. Every item in the platform, and the visualising agent (PD, 14 Nov 2026)

PD: "we want all the models that are available in the catalogue, whether modular or non-modular, to be available in
this system, almost as if it was created using this. What we will eventually be able to run is a visualising agent
whose job will be to identify models whose finish isn't world-class and will then apply AI through our cloud API to
enhance and accentuate those."

**Every item kept here.** Of 33,085 live items on 14 Nov:
- **Modular and designed items drawn by code (3,851):** their batch was asked for on 14 Nov as PD via Claude, $0,
  about 8 hours in the server's worker. Each is kept with its thumbnails and checks.
- **Stand-ins (about 1,760):** a box at the item's size until a pass draws it; kept as they are meanwhile.
- **Items with no design type, by kind:**
  - finishes on a surface (curtains, wallpapers, cladding, flooring, about 18,800): a finish route, a swatch from the
    photo laid on a wall, a window or a floor;
  - objects (headboards, mattresses, mirrors, chimneys, hobs, sinks, taps, fans, lights): a design type each, then
    Claude passes;
  - services and custom work (about 1,900): nothing to draw, marked as needing no model by a person.

**The visualising agent (not built).** The platform already has what it needs: every kept model with its views and
checks, the store photos, and a Claude run that improves a model and proposes the result. The agent would add:
1. **A finish score per kept model.** Claude looks at its views (and its photo, where there is one) and scores how
   real it reads, against a written bar, with what lets it down (flat colour, missing parts, wrong proportion, no
   detail). Kept with the model as part of its report.
2. **A queue of the weakest.** Lowest score first, by category, with the cost of improving each.
3. **The improvement:** the Claude run of section 9 (its settings set and corrected against the photo). Where the
   design type can't show what's missing, the agent says so: that is a design type to improve, not a run.
4. **A person's yes:** the results go in New as a change set, checked and published as any other.

Open questions, PD's: the bar for world-class (a written rubric and reference pictures), the spend cap per run and per
month, whether the agent runs on a schedule or when asked, and who agrees its change sets.

- **Not built yet:** the rest of steps 4 and 5 (the non-modular route on Claude for other kinds; uploads are built, section 11), and the open questions of section 7,
  which stay PD's. No category is marked as needing no model: the screen offers the 35 categories of services and custom
  work that have no design type, for a person to mark.

## 11. Uploaded models (PD, 23 Nov 2026)

PD: "let V2 keep uploaded GLBs and swap in real beds". A model made outside the platform (3D Studio's real beds) is
kept for a live item's version and shown in place of the platform's own.

- **In:** `POST /api/models/upload` with the item, its live version, the GLB (base64, a binary glTF 2.0 file, 40 MB at
  most), who made it (`source`) and its check report. Drafting (`items.draft`), held to the role's categories. A model
  made for an older version is refused.
- **Kept:** in `.data/models` by the file's own sha256, as the platform keeps its own, and in `item_model` under the
  setting `upload` (never the item's own setting), so the platform's own model and its rebuilds stay as they are.
- **Shown:** by an upload mark (`model_mark`, kind `upload`, its value the model's hash, for that version), a change in
  Activity. Undone, the item shows the platform's model again; `/api/models/mark` with kind `upload` points the item at
  another upload of its own, or (value null) at none. A new version of the item shows its own model until an upload is
  made for it.
- **Out:** the item's `model.glb`, the 3D board (its status judged by the uploaded model's checks; never stale) and
  SpaceCraft's `/spacecraft/model` serve it; `/spacecraft/model-source` says which upload a piece shows, and the
  SpaceCraft export fetches a piece again when that changes. The footprint the export sends stays the frame's (the
  platform's model), so layouts and clearances are the same: a real bed's bedding hangs a little over it.
- **First use:** 3D Studio's real beds, at its light level, each checked by its bed rulebook (`npm run real:push` in
  `3D Studio Alterego`).

