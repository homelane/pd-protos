# Module Analytics Alterego

Every module in the Nucleus config dump, HomeLane against DesignCafe, in text and numbers. Built on 25 Nov 2026 at PD's
ask: "a separate platform where I can see the distribution and the details ... of all the HomeLane modules and the
DesignCafe modules, just the textual details, not the visual".

It is PD's prototype on his Mac, not a HomeLane system. It binds to 127.0.0.1 only.

## Run it

```bash
npm run snapshot   # reads the dump as SKU Creator V2 staged it, into .data/modules.json (half a second)
npm start          # http://127.0.0.1:5286
npm test
npm run construct              # every module built from Nucleus's own panel formulas (V2's code, V2's tsx), half a second
npm run read -- --trial        # Claude reads about 50 modules on V2's key ($5 cap)
npm run read -- --all --cap N  # every module, under a cap PD sets
npm run merge -- --cap 2       # Claude merges the free principles and issues into one statement each
npm run deconstruct            # every module taken apart and drilled by V2's generator, QC gate every 200 (.data/qc.log)
```

No installs: plain Node (24, for `node:sqlite`).

## What it shows

- **Overview:** the totals, each split by brand: live, disabled and past their end date. Also how many HomeLane modules
  are priced, how many DesignCafe modules have a HomeLane twin by name, and how many HomeLane modules V2's ingest took in.
  Four splits sit below.
- **Compare:** one table per split of the modules, HomeLane against DesignCafe, each with its count and its share of
  that brand's own modules. Seventeen splits:
  - type (the DC mark off) and type as named in Nucleus;
  - base, wall, tall or loft; product line; category and subcategory;
  - shutters; construction; what it is used as; features;
  - the brands it is sold under; sizing; widest size; standard sizes listed;
  - cities priced; year created; status; and V2's ingest decision.
  Live modules by default. Click a row for its modules.
- **Modules:** every module, searchable and filtered by brand, status or a split's value. Click one for its full record:
  - remarks, brands, line, type, category;
  - shutters, construction, uses, features and accessories;
  - each size's range and step, and the standard widths;
  - which products price it and in how many cities (never what they charge);
  - its dates, V2's ingest decision, and its twin in the other brand.
- **Like for like** (called DesignCafe against HomeLane until 26 Nov 2026): every live module of both brands compared on how Nucleus builds it, not its name
  (`src/sameness.mjs`): **the same unit** (one carcass, the same inside, the same fronts within 20 mm, opened the same way,
  overlapping sizes), **partly similar** (the same carcass, or the same fronts and inside on another carcass, at most 2
  things different) and **standalone** (nothing close on the other side). Each pair opens side by side in 3D, flown
  together, with the reasons it is the same or what differs.

- **Modules:** a card for every module with its unit drawn in 2D (the front, from Nucleus's construction) or 3D (V2's parts, from the corner), grouped and filtered by family on the left, every family selected to start. A family is one carcass (`src/families.mjs`): the same kind and plinth, overlapping sizes, and a box (sides, top, bottom, back) that matches panel for panel within 20 mm at the kind's typical size, so near-identical carcasses are one family; shelves, partitions and drawer boxes go with the fronts as the set each card shows. No Claude needed for the grouping.
- **Extended like for like** (`src/structures.mjs`, PD 26 Nov 2026): every live module split in two. **Structures** (the
  box: sides, back, bottom, top and the rails between, at the kind's typical size, without shelves, partitions, drawer
  boxes or the plinth) are compared across the brands: the same kind and a box matching panel for panel within 20 mm is
  one structure, whatever the modules' sizes. Each shows its HomeLane and DesignCafe modules, size ranges, Nucleus
  constructions and the facades fitted on it; filter by both brands, HomeLane only or DesignCafe only, and by kind.
  **Facades** (each piece outside the box: shutter, drawer front, filler, lift-up, glass ...) are listed, not compared:
  one per Nucleus front type, what it is, its names, which brands use it, how many modules, and its widths and heights
  over those modules' size ranges (`frontSizes`, made by `npm run construct`).
- **Utilisation** (`src/utilisation.mjs`, PD 26 Nov 2026): which modules each brand's quotes used in the last year and at
  what level, from Snowflake, matched on Nucleus's module id (`MODULE_ID`). HomeLane: `HDW.DATAMART.SC_PRO_CATEGORY_DATA`,
  6 stages (design start, measurement, design finalised, production, delivery, handover). DesignCafe:
  `HDW.DATAMART.SC_PRO_CATEGORY_DATA_DC`, 3 stages (order booking, design finalised, production). For each module, the
  homes whose quote held it at each stage, pieces quoted and its most quoted sizes; its level is its homes at its
  brand's last stage as a share of every home of that brand there (High 1% or more, Medium 0.1% to 1%, Low under,
  Quoted only, Not quoted). Both brands together compare on the stages both record (quoted, design finalised,
  production). Also rolled up by structure and facade. Counts only, no prices. To refresh: run `scripts/utilisation.sql`
  through the Snowflake connector (this Mac has no warehouse login), then `npm run utilisation -- --brand <brand>
  --usage <file> --sizes <file> --totals '<json>'` on the saved output, once per brand.
- **Taken out (PD, 26 Nov 2026):** the Claude-read Like for like tab (it covered only the constructions read so far) and the Principles tab; their code in `src/reading.mjs` stays for when a full read is run.
- **Construction principles** (`docs/construction-principles.html`, made by `npm run principles:page` and kept out of git since it holds the quote counts; served at `/principles` and linked at the top; PD 26 Nov 2026): one page covering every module. Every module accounted for by class; the box and front principles per kind with each brand's share of modules and of homes quoted, and their variants; pieces that are not boxes; standard sizes; where the brands differ; variants to review; every Nucleus module type; and every module, searchable, with the core principles it follows or breaks. Made by `src/principles-page.mjs` (`npm run principles:page`) from `src/principles.mjs`.
- **Build checks (taken apart):** off the main bar since 26 Nov 2026 (PD), behind the small link at the top.
- **On every page:** a card's info icon says what it counts, and a small Source line names the tables its numbers come from.

## The construction platform (PD, 25 Nov 2026)

PD: "visually construct all these modules ... using the Claude key ... passing every single nucleus module through it",
then find modules alike beyond the name, list the construction principles and their conflicts, and group modules as one
carcass with separate fronts. The one-pager is `docs/construction-and-families.md`.

- **Code builds, Claude reads.** `src/construct.mjs` runs V2's own evaluator (`packages/nucleus` construction.ts and
  families.ts) on each module's panel and front formulas at a typical size inside its ranges, into
  `.data/construction.json`; the page draws it front, side and top (`web/draw.js`).
- **Claude reads each distinct construction once** (`src/read.mjs`, V2's key `~/.protos/sku-creator-v2.env` through V2's
  client, PD's pick): carcass topics as fixed choices, the fronts, free principles and issues (`src/reading.mjs`). Every
  call's cost goes in `.data/claude-spend.jsonl` (this app's own ledger, not V2's agents'), and a run stops at its cap.
- **Like for like:** same kind, same carcass as read, the same number and kinds of fronts fitted the same way, sizes that
  overlap. **Families** (PD's rule): the same carcass as read (panels, board, back, plinth or legs), sizes that overlap
  in width, height and depth; each front set is a front module under it. A proposal only.
- **Deconstruction** (`src/deconstruct.mjs`, PD 25 Nov 2026): every module built by V2's library-module generator from
  its Nucleus spec and rows, drilled by V2's drilling rules and checked (builds at its typical, least and most sizes; V2's
  model rules; the drilling review; its panels against Nucleus's). Each module's parts, drilled panels and findings go in
  `.data/deconstruct/<id>.json`, the summary and the QC batches in `.data/deconstruct.json`. **QC every 200 modules**
  (PD): a batch stops the run if the code broke on a module, a rebuild of its sample differs, a file doesn't read back,
  or a new kind of error shows on more than 5 modules; a stop is looked at, then `--from <n> --accept` carries on.
  The two faults of V2's this QC found (drawers drawn twice where a module's rows have their own boxes; a dowel drilled
  onto its bolt on a short joint) were fixed in V2 at PD's word on 25 Nov 2026; the first is still checked here.
- **Taken apart, in 3D** (`web/fly.js`, PD 25 Nov 2026: "open every module as a fly-by from the side and show its
  details"): each module's record opens its parts in 3D, flown by from the front round to the side as it comes apart,
  every drilled hole on its panel; click a part for its size, edging and holes. three.js is V2's own copy, served from
  this Mac. The **Taken apart** tab holds the QC record: by brand, by kind of error, and each batch's gate.
- Claude is sent construction and sizes only: no markups, prices or login tables (`npm test` checks).

## On Vercel (PD, 26 Nov 2026)

- **Only the analytics go up:** `npm run vercel:build` makes `.vercel-deploy/.vercel/output` (about 60 MB: the server code, screens, principles page, built data, the parts for 3D and the quote counts). Never the Nucleus dump (330 MB, in SKU Creator V2), V2 itself, a key, `.env` or the Claude spend ledger; the build lists every file and stops if one of those is in it, then checks the function loads with no dump on its path.
- **One function answers everything** behind the sign-in (`src/gate.mjs`, the insights agent's model): a work email (homelane.com or designcafe.com) on the access list plus one shared password. The list is checked again on every request, so taking an email off it shuts that person out at once. Wrong tries are limited per address; a session lasts 12 hours; changing the password signs everyone out.
- **Who may sign in:** `access.txt` here, one work email per line (PD's file, kept out of git, sent in the build; the build stops if it is empty). **The password** is `APP_PASSWORD` on the Vercel project, set by PD. Without it the site answers "not ready". A change to either takes effect on the next deploy.
- **To deploy:** `npm run vercel:build`, then `npm run vercel:deploy` (the first time, it asks which Vercel project to link).
- **On this Mac** the app stays on 127.0.0.1:5286 with the sign-in off.

## How it counts

- **A module** is a row of `cabinetsubtypes`, Nucleus's module table.
- **Its brand:** its `Brands` list decides HomeLane (the list names HOMELANE) or DesignCafe (DC); anything else is other.
  No module names both. HomeLane's are often sold under its other brands too: Luxe, Dealer, HL Value, Doowup, Brigade.
- **Live** means enabled and not past its end date as of the dump's day (6 Nov 2026).
- **Twins and types** are matched with DesignCafe's DC mark taken off. This is V2's own rule (`lessDc`), so it is a first
  cut: a module spelled differently in the two brands shows as DesignCafe only.
- **Priced** means some product carries a markup for it in some city. No DesignCafe module has a markup in this dump.
- **V2's ingest decision** is what SKU Creator V2's Nucleus ingest decided on 7 Nov 2026 (taken in, merged, held, set
  aside for later, left out), not V2's live state today.

## Where its data comes from

`src/snapshot.mjs` reads SKU Creator V2's `.data/nucleus/preprod-2026-11-06/staging.sqlite` and `decisions.sqlite`,
read-only (`MA_STAGE` points elsewhere). It reads only the module tables: never the dump's login tables, and never a
markup's value. For a new dump, stage it in V2 (`npm run nucleus:stage` there) and make a new snapshot.

| Path | What |
|---|---|
| `src/snapshot.mjs` | the dump to `.data/modules.json`, one row per module |
| `src/analytics.mjs` | the splits, the summary and the twins (pure; the server and tests share it) |
| `src/server.mjs` | the screen and `/api/summary`, `/api/dimensions`, `/api/breakdown?dim=&status=`, `/api/modules?q=&group=&status=&dim=&value=`, `/api/modules/:id`, `/api/twins` |
| `web/` | the one page |
| `test/` | the counting rules, and that nothing priced or secret is read |
