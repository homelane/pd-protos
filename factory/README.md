# Factory Alterego: the factory planner

Product documents: [docs/product/](docs/product/) holds the one-pager (with the business case), the PRD with epics and stories, the data model, every test and agent eval, and the commits.

Production planning for modular work (PD, 12 Nov 2026). A separate application, connected to SKU Creator V2 and Homebook:

- **Knows the boards**: MSL boards held in stock to a minimum level, just-in-time boards bought for the projects and when they arrive.
- **Knows each project's programme**: 45, 55 or 75 days from All-Set-Go (R2P) to handover, by its work mix (all modular, other trades, many other lines) or set by a person. Its handover is due at the earliest of the programme's end, the date the customer was told and move-in less 3 days; it must dispatch 10 days before that, and start its factory's route before that. The Due screen lists every project late, to start now, at risk or on track, with its open escalations.
- **Chooses the day**: scored by days late (₹… a day), urgency, open escalations in Homebook, days waiting and a person's escalation or hold; highest first, it gets a factory that serves its city with room at every stage of its route (cutting tried by nesting the day with it; edge banding, drilling, assembly, packing by their day's capacity), if its boards are here. What waits says why; a board it waits for becomes a purchase.
- **Forecasts each customer's timeline**: the day's plan run day by day over a horizon (14 days), so every project gets the day it is cut, the factory, its dispatch and its handover, against the handover it is due (the Due screen). Board arrivals, factories' days off and machines marked down count.
- **Follows buffer rules when its own factory is full**: a project's own factory is Homebook's, else every factory home to its city. It waits there up to `wait_days` (2); past that, or when waiting makes it late, another factory takes it only if it hands over at least `min_gain_days` (1) sooner, within `max_extra_days` (3) on the road, in another region only when late at home (or as set), and never split. The reserve opens to late or escalated projects. Each move and refusal names its rule; the rules are on the Rules screen.
- **Is configured, not coded**: machine types, factories (shifts, hours, days, cities served), each factory's route (stages and the days each adds) and its machines (type, make, format, rate an hour, efficiency, shifts), on the Factories and route screen. A stage's day is each machine's rate x hours x shifts x efficiency, added up.
- **Writes the saw files and keeps them** (PD, 12 Nov 2026: both factories cut on beam saws): the day's panels nested across projects, board by board, then each saw's sheets as one PTX file (Pattern Exchange, V1.09, as Magi-Cut publishes it; HOLZMA saws read it through HolzLink or CADLink). The nest cuts as a beam saw does, in up to four phases (13 Nov 2026): strips ripped along the sheet, pieces crosscut from them, rows recut from a piece, and parts cut along a row; it tries several orders and keeps the fewest sheets (a batch tries 200 more, shaken from a fixed seed; the day's plan its 7 quick ones). Each sheet is ripped along the board or turned first and ripped across it (PTX pattern type 1), whichever takes fewer sheets, as Cut Rite and OptiPlanning choose sheet by sheet (14 Nov 2026); a board with grain turns too (9 Dec 2026: the grain turns with the board, so each part keeps its grain along the stocked length, written GRAIN 2 on a turned pattern). On five real projects it takes 225 sheets, as Cut Rite does (OptiPlanning 226), and 208 cutting cycles against 214 and 175 (`npm run compare`, about two minutes: the 1,182-part board is most of it). A part's grain is the cut list's `finishedGrainDir`: 1 runs along its cut length (`cutLength`, the shorter side on 167 of 869 grained parts) and it is never turned against the sheet; 0 turns freely. On 9 Dec 2026 that flag matched Cut Rite's grain field on all 7,623 parts of the Cut Rite jobs and OptiPlanning's on all 3,825 of the others. A sheet may also be cut across first (a head cut, 9 Dec 2026, as Cut Rite cuts some): the cut at the first part's length, each part then ripped on its own, written as PTX pattern type 2 (MAIN the head cut, a HEAD record opening the part beyond it, no retrim, RULE2 on) and replayed by the reader. It is searched on a board's last 60 parts, where one sheet more or less is decided: the cut tried at the parts' lengths and where a plain nest's pieces end, either part filled first, then moved to where the strips end; on the last 25 parts new strips also open either way, the parts shuffled from a fixed seed. On a board's last 25 parts strips are also filled as a knapsack (10 Dec 2026: for each strip width, the parts whose lengths fill the strip most, a piece holding one part or parts stacked across it; OptiPlanning filled two 495 mm strips with 445 + 445 + 455 + 565 and 455 + 455 + 455 + 545 where widest first left 374 mm no part fitted), for whole sheets and for each part of a head-cut sheet (lengths in 0.1 mm, so parts that fill a strip exactly fit). A board's three emptiest sheets, where two could hold them (93% full or less), are also planned onto two together (11 Dec 2026: OptiPlanning put a prelam board's 31 parts on two sheets, the awkward parts on its head-cut sheet and the repeating ones on the other; filled fullest first, ours took three): the parts split in two, then moved or swapped across, size by size, until each sheet holds its own. One head cut a sheet, across the length only (a second one, or one along the length, PTX type 3, is not made). **The benchmark** (`npm run benchmark`, PD 9 Dec 2026: the factories' own jobs to check the efficacy and train the nester on): every folder in `Zip files/` (a factory's cut list with its Cut Rite `.saw` or OptiPlanning `.zip`, real customers, never in git) nested as a run nests it, checked by the cut rules and the PTX replay, and counted against the factory board by board; `.data/benchmark/<stamp>/` holds jobs.csv, boards.csv (every board where the counts differ) and summary.txt, and `history.jsonl` keeps each run's totals, the score a nester change has to beat. On 9 Dec 2026, 20 jobs, 11,399 parts: 1,175 sheets against the factories' 1,155 before head cuts (the same on 8 jobs), 1,163 with them (the same on 16, more on 4, never fewer), about five and a half minutes for all 20. Where the factory's file optimised fewer parts than the cut list (one job: 536 of 573 parts), the benchmark says so: its sheets there leave parts out. Sheets cut alike run as one pattern in books. Every file is read back by an independent reader (`src/ptxcheck.ts`) that replays each cut with the file's own kerf and trims, and the batch is refused unless every part comes out once, where the nest put it. Then the drilling centre's programs per part (`.mpr` at MA Interiors, `.cix` at Avayukta), named on each part's saw label, and a cutting list (CSV) for a factory that runs its own optimiser. A nesting machine, if configured, still gets one `.mpr` or `.cix` program per shared sheet.
- **Draws the sheets for a person to check**: each machine's shared sheets to scale, parts coloured by project, with names, sizes and the holes drilled on the nest; on the Optimise screen's run, pick a project to see only its sheets. A printable `sheets.html` is kept with each batch.
- **Sends the new BOM and cut list back**: each project's parts where they landed, its share of each sheet, as Homebook's next `bom.version`; Homebook files its own BOM, cut list and cutting plan from it.

Modular only: loose furniture and services stay out, and PVC skirting is a run item (bought by the run, cut on site), never nested.

## Run

```bash
npm run catalogue     # once, with V2 running: copies V2's live modules (no costs) to .data/catalogue.json
npm start             # http://127.0.0.1:5270, reading Homebook's sandbox on 5280: two screens, Optimise and Settings.
                      # Optimise: Start a run, then where the projects come from (Homebook, or a cut list the Homag or
                      # Biesse project planner exports, with its BOM if there is one), pick them, get the files: the saw
                      # file, bom.csv and cutlist-placed.csv with the sheets counted, labels, drawings; Try with sample
                      # projects shows the flow
npm run sample        # samples/sample-cutlist.csv: the ten test projects as a planner's cut list (synthetic, for the showcase)
npm run optimise      # the day's batch: the system picks the projects, or -- --projects id,id; -- --date YYYY-MM-DD; -- --send to Homebook
npm run plan          # the day's plan and the forecast in the terminal, read only (-- --date YYYY-MM-DD, -- --json)
npm run demo          # the test batch end to end on a throwaway Homebook; -- --keep leaves it running on 5270
npm test
npm run saw:check -- .data/batches/<id>   # read back every PTX file and replay its cuts
npm run scenarios     # board counts under ten stock scenarios, checked by code and by the verifier agent (Claude, about $0.13 a scenario); -- --no-claude, -- --only S2,S9
```

It runs on SKU Creator V2's own `tsx`, and V2's geometry runs in its process, so V2's folder needs its installs. V2's server only needs to run for `npm run catalogue`.

Settings: `FACTORY_LEDGER` (Homebook, default `http://127.0.0.1:5280`), `FACTORY_PORT` (5270; the demo's `--keep` uses it too), `FACTORY_DATA` (`.data`), `FACTORY_V2` (V2's server, `http://127.0.0.1:4192`), `FACTORY_CATALOGUE`.

## The test batch

`npm run demo` starts its own Homebook sandbox on a spare port (never the shared one), puts in ten synthetic modular test homes (`src/seed.ts`), each with its own design of V2 modules, colours and dates:

| | What it is there to show |
|---|---|
| T1 | L kitchen, all modular (45 days), day 38: late |
| T2 | Galley kitchen, escalated in Homebook (L2) and here |
| T3 | Two bedrooms of wardrobes, on an MSL board running low; Homebook gave it MA Interiors |
| T4 | With painting (55 days), a shade with no stock: waits, a purchase is raised |
| T5 | With a false ceiling and painting (55 days), just started: lowest priority |
| T6 | Homebook already gave it Avayukta: it stays there |
| T7 | Acrylic kitchen whose boards arrive tomorrow; Homebook gave it MA Interiors |
| T8 | Not ready to produce: left out |
| T9 | Held by a person (site not ready), though it should start now |
| T10 | Whole home (75 days) whose customer was told an earlier handover, and asked (L1) |

The demo also enters, through the forms, a synthetic backup factory in Pune (West, 2 extra days to Bengaluru) and marks MA Interiors' nesting machine down from the day after tomorrow for three days: T7 and T3 can't wait that long, so they move to Avayukta; Pune is refused because it hands over no sooner. The board stock and priorities go in through the app's own forms, the day is planned, the batch is made and sent, and each project's new BOM is read back from Homebook. The report is `.data/demo/demo-report.json`, the batch's files `.data/demo/batches/`.

## Folders

```
src/
  server.ts     the screens' API and the forms (127.0.0.1 only)
  optimise.ts   one step from projects to files: the system picks or a person names them, then the batch (screen, API, CLI)
  filerun.ts    a run from a cut list (an upload or the sample): the picked projects nested, checked and written as the final files
  bom.ts        the BOM and cut list written back with the sheets of each board counted; an uploaded BOM in its own columns
  sample.ts     the sample cut list, from the test projects
  zip.ts        a zip of a run's files, text and PDF
  cli.ts        npm run catalogue, npm run optimise, npm run plan
  scenarios.ts  the stock scenarios: each board's count day by day, and the code check of it
  rules.ts      the one rulebook: cut rules and stock rules, the agents' instructions and the code's checks (checkNest)
  nestagent.ts  the optimisation agent: Claude re-lays a few sheets of the platform's nest; kept only if every rule holds and it is better
  claude.ts     the agents' key, spend log and cap
  verifier.ts   the verifier agent: Claude works the counts out on its own and compares
  homebook.ts   projects in, events out
  catalogue.ts  V2's live modules, copied from its no-cost snapshot
  v2.ts         V2's geometry, run here (read only)
  parts.ts      a line as panels with holes
  planner.ts    the day: scores, factories, machines, boards, purchases, the buffer rules
  schedule.ts   the forecast: the plan run day by day, each project's slot and handover
  nesting.ts    the shared nest, a part's frame on its sheet
  saw.ts        saw files: the nest as PTX patterns (rip, crosscut, recut, books), the cutting list
  ptxcheck.ts   an independent PTX reader that replays every cut (npm run saw:check)
  programs.ts   nesting programs (.mpr, .cix), drilling programs, labels
  drawing.ts    the sheets drawn for a person to check (sheets.html)
  batch.ts      the batch's files, BOM versions, the push
  store.ts      factories, machines, stock, rules, priorities, batches
  seed.ts, demo.ts   the test batch
web/index.html  the screens
test/           offline tests on V2's fixture
.data/          the store, the catalogue copy and the batches (never in git)
```

## Board counts, checked twice

`npm run scenarios` runs the ten test projects through the planner's own forecast under ten stock and machine scenarios (as stocked; carcass MSL low; carcass MSL empty; just-in-time late and missing; all in; demand doubled; a tighter MSL policy; saws down; a short delivery; a long MSL lead). For every board, every day: on hand, arrived, cut, left, ordered, on order; then the handovers. Each scenario is checked by code (stock carried day to day, never below zero, the day's cut recounted from its own nests, MSL rows topped up, waiting projects ordered for, nothing over-ordered) and by the verifier agent: Claude (`claude-opus-5-5`, the key in `~/.protos/claude.env`) gets the inputs and the rules in plain words, works the ledger out on its own, and lists every number it gets differently. Its calls and their cost go to `.data/verifier-spend.jsonl`; it stops at `FACTORY_VERIFIER_CAP_USD` ($10 by default). The report is kept under `.data/scenarios/`.

## Before a program goes to a machine

- Saw files: load one PTX into the saw's link software (HolzLink or CADLink on a HOLZMA saw) or Cut Rite's PTX import, and dry-run a pattern on scrap. The link software writes the saw's own `.saw` program from the PTX; we never write `.saw` ourselves (Homag's own format, unpublished, each file signed by their software). Ask each factory which link software its saw has and which PTX version it reads (1.08 on newer saws, 1.02 on older). Each saw's blade (4.4 mm), trims (10 mm), narrowest strip (55 mm) and cutting height (45 mm: two 18 mm sheets a book) are its machine's settings, taken from the factories' own Cut Rite and OptiPlanning files (13 Nov 2026) and changed on the Factories screen; boards stocked at another size (Hazel Cambric 7.3 mm and PLPB 12 mm at 2440 x 1800) are on the Board stock screen. The nest, the saw file and the drawings follow both. The PTX version (1.08) and cut sequence are assumed (`SAW_ASSUMPTIONS`).
- A Biesse Selco saw reads Biesse XML through XML Link (or CPOUT through CP Link); its schema isn't published. Until we have one of Avayukta's files, its saw gets PTX (for a link that takes it) and the cutting list (for OptiPlanning).
- Patterns are cut strip by strip (rip, then that strip's crosscuts); an angular saw that crosscuts strips together re-sequences them, as the format allows.

- Homag and Biesse don't publish these formats. The macros follow open-source writers and CAM vendors; the cut-out macros, router, direction, depth and tool numbers are in `NEST_ASSUMPTIONS` (`src/programs.ts`), the drilling ones in V2's `MACHINE_ASSUMPTIONS`. Match them to one real nesting program from each factory, then simulate and dry-run.
- The machines and their capacities are assumed until each factory gives its own list (Factories and machines screen).
- No hold-down tabs or onion skin yet: small parts may move on a vacuum table.
- Hole positions are V2's typical System 32 positions, not a CID or a hardware template.
