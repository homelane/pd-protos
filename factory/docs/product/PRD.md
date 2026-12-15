# Factory planner: PRD

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Version scope: `Factory Alterego/` (one version). Spec: [SPEC.html](../../SPEC.html).

## 1. Summary

The Factory planner prototype plans modular production for a day. It reads the projects ready to produce (R2P) from Homebook and V2's live modules, scores each project, gives it a factory and a cutting machine with room at every stage of its route if its boards are on hand, nests the day's panels across projects, writes the saw files (PTX), drilling programs, labels and sheet drawings, and sends each project's re-made BOM and cut list to Homebook as its next `bom.version` when a person sends the batch. It runs on 127.0.0.1:5270.

PD decided (12 Nov 2026): a separate application connected to V2 and Homebook; modular only; the factory's re-made BOM and cut list go back to Homebook as a new version. PVC skirting is a run item, never nested (PD, 12 Nov 2026).

## 2. Goals and non-goals

**Goals**
- Pick the day's projects in rupees: days late at ₹… a day (PD, 17 Oct 2026), plus urgency, waiting and escalations.
- Cut fewer sheets by nesting across projects; match the factories' own optimisers (Cut Rite, OptiPlanning) on sheets and cutting cycles.
- Never let a file out that breaks a cut rule: every nest checked by one rulebook, every PTX file replayed cut by cut.
- Give every project a forecast cut day, dispatch and handover, and say why when it waits.
- Close the loop: the BOM the factory cuts goes back to the order.

**Non-goals**
- Loose furniture, services, or anything not modular.
- Writing to V2's catalogue or editing Homebook events (only new versions are added).
- Writing a saw's own `.saw` program (Homag's signed format); the PTX goes through the saw's link software.
- Real stock from SAP; factories outside Bengaluru (a synthetic Pune factory exists in the demo only).
- Claiming any file is machine-ready.

## 3. Users and personas

| Persona | What they need |
|---|---|
| Production planner | The day's plan, who waits and why, a run with its files, and one press to send it to Homebook |
| Factory (MA Interiors, Avayukta) | Its machines, shifts and saw settings kept; saw files, drilling programs, labels and drawings it can check |
| Stores | Board stock (MSL and just in time), arrivals, and the purchases the plan raises |

## 4. Scope

**In:** priority, factory and machine choice; route capacity per stage; programme and due dates; the 14-day forecast and buffer rules; MSL and just-in-time stock, purchases and top-ups; the four-phase nester and the rulebook; PTX saw files, drilling programs (`.mpr`, `.cix`), nesting programs when a nesting machine is configured, labels, cutting lists, sheet drawings; batches and runs; the push to Homebook; the cut-list upload and the sample run; two capped Claude agents.

**Out, for now:** stock by factory and board moves between factories; Biesse XML for the Selco saw; edge bander programs; hold-down tabs, onion skin and lead-ins; grooves and cut-outs (V2's model has holes only); a second head cut on one sheet, or one along the length (PTX type 3); SAP stock.

## 5. Epics and stories

Status and dates come from SPEC.html's tracker (20 rows), checked against the code. Stories marked "not in tracker" are built in the code and logged in the SPEC's build log (13 and 14 Nov 2026) but have no tracker row.

### Epic E1: Projects and parts in

Goal: read what is ready to produce and turn each modular line into V2's panels with their holes.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E1.S1 | As a planner, I want every active project read from Homebook, so that I plan from the order's own dates and design. | R2P, move-in, dispatch due, factory, the locked design's modules, the last BOM version, the promise told and open escalations read per project; sandbox on 5280 by default (`FACTORY_LEDGER`) | Built | 2026-11-12 | `src/homebook.ts` |
| E1.S2 | As a planner, I want each modular line drawn by V2's geometry at its size, so that the panels and holes are V2's own. | One part per panel with board, finish, edge band, grain and every hole; PVC skirting listed apart, not cut; a slot with no board takes the carcass board and says so. Test: "a project's parts are V2's panels..." | Built | 2026-11-12 | `src/parts.ts`, `src/v2.ts` |
| E1.S3 | As a planner, I want a copy of V2's live modules kept here, so that planning works while V2 is down. | `npm run catalogue` keeps only `nucleus.module@1` items from V2's no-cost snapshot in `.data/catalogue.json`; with no copy, V2's offline fixture (B2S only) is used and the header says so. Not in tracker | Built | 2026-11-12 | `src/catalogue.ts` |

### Epic E2: Factories, machines and capacity

Goal: factories, routes and machines are configured, not coded, and a project goes only where every stage has room.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E2.S1 | As a factory, I want machine types, factories, routes and machines kept as configuration, so that the plan follows our real line. | Machine types (stage, cut by nest or saw, reads programs, typical rate); factories (shifts, hours, days, cities served); route stages with lead days; machines (type, make, format, rate, efficiency, shifts); a stage's day = rate x hours x shifts x efficiency. Rates assumed until the factories give theirs | Built | 2026-11-12 | `src/store.ts`, `/api/config` |
| E2.S2 | As a planner, I want a project placed only where every stage of its route has room, so that the plan is buildable. | Cutting checked by nesting the day with it; edge banding and drilling in panels; assembly and packing in modules; a waiting project names the full stage; a beam-saw route sends every hole to the drilling centre. Tests 9 and 10 in `factory.test.ts` | Built | 2026-11-12 | `src/planner.ts`, `src/programs.ts` |
| E2.S3 | As a factory, I want a region, home cities, backup reach and machine down days, so that breakdowns and distance count. | Each factory has a region, the cities it is home to, cities it can reach with extra days; a machine marked down has no capacity on those days | Built | 2026-11-12 | `src/store.ts` |
| E2.S4 | As a factory, I want each saw's blade, trims, narrowest strip and book height, and each board's sheet size, so that the nest matches our saws. | Defaults from the factories' Cut Rite and OptiPlanning settings: 4.4 mm blade, 10 mm trims, 55 mm narrowest strip, 45 mm books; Hazel Cambric 7.3 mm and PLPB 12 mm at 2440 x 1800. Editable. Test 8 in `saw.test.ts`. Not in tracker | Built | 2026-11-13 | `src/store.ts` |

### Epic E3: Choosing the day and forecasting

Goal: the highest-priority projects go first, each with a due date, a forecast and a reason.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E3.S1 | As a planner, I want the day chosen by score, factory, machine and boards, so that late and urgent work goes first. | Score by lateness, urgency, waiting and escalation; highest first; a factory serving the city with a machine with room; boards in stock or arrived; every project has reasons; earlier batches the same day take their machine time first. Test 4 | Built | 2026-11-12 | `src/planner.ts` |
| E3.S2 | As a planner, I want each project's programme and handover due, so that I see who is late before it happens. | 45, 55 or 75 days from All-Set-Go by work mix or set by a person; handover due at the earliest of the programme's end, the promise told and move-in less 3 days; dispatch by and start by; state late, start now, at risk or on track. Test 8 | Built | 2026-11-12 | `src/planner.ts` (`dueOf`, `programmeOf`) |
| E3.S3 | As a planner, I want the plan run day by day over 14 days, so that every project gets a forecast slot and handover. | Each project's cut day, factory, dispatch, handover and slip cost; stock drawn and purchases arriving; days off and machines down count. A greedy forecast, not an optimiser, and not a commitment | Built | 2026-11-12 | `src/schedule.ts` |
| E3.S4 | As a planner, I want buffer rules for when its own factory is full, so that a move is made only when it helps. | Waits up to `wait_days` (2); moves only if it hands over at least `min_gain_days` (1) sooner, within `max_extra_days` (3); another region only as set; never split; the reserve opens to late or escalated work; every move and refusal names its rule. Tests 11 and 12 | Built | 2026-11-12 | `src/planner.ts`, `src/schedule.ts` |
| E3.S5 | As a planner, I want to escalate or hold a project with who and why, so that a person can override the score. | Priority normal, escalated or hold; escalated or held needs who; a programme can be set by hand. Test 7 (forms refuse what makes no sense) | Built | 2026-11-12 | `src/server.ts` |

### Epic E4: Board stock

Goal: boards on hand, arriving and ordered are right every day, and checked twice.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E4.S1 | As stores, I want MSL and just-in-time boards kept with arrivals, so that the plan knows what is here. | MSL rows (on hand, minimum, top up to, lead days) and JIT rows with arrivals; a missing board holds a project and raises a purchase; an MSL board drawn low is topped up. Entered by hand, no SAP feed. Test 5 | Built | 2026-11-12 | `src/store.ts` |
| E4.S2 | As stores, I want board counts under ten scenarios checked by code and by a verifier agent, so that orders are right. | Every board, every day: on hand, arrived, cut, left, ordered, on order; checked by code against the stock rules and by Claude working the counts out alone; spend logged and capped ($10 default). Test 13; eval `factory-verifier` | Built | 2026-11-12 | `src/scenarios.ts`, `src/verifier.ts` |
| E4.S3 | As stores, I want each factory's own stock and the days to move boards between factories, so that a moved project counts its boards right. | Stock per factory; transfer days counted on a move | Planned | 2026-11-12 | |

### Epic E5: The nest and the rulebook

Goal: a nest that cuts as a beam saw does, as tight as the factories' optimisers, and checked by one rulebook whoever made it.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E5.S1 | As a factory, I want the day's panels nested across projects in up to four phases, so that we cut fewer sheets. | Strips, pieces, recut rows and parts in a row; several orders tried, a batch 200 more from a fixed seed; on five real projects 225 sheets (Cut Rite 225). Tests 6 and 9 in `saw.test.ts`. Not in tracker | Built | 2026-11-13 | `src/nesting.ts` |
| E5.S2 | As a factory, I want a sheet turned before ripping where it takes fewer sheets, so that we match Cut Rite. | A board with grain too, since 9 Dec 2026 (its grain turns with it; GRAIN 2 on a turned pattern); PTX pattern type 1; drawn 1220 x 2440. Test 10 in `saw.test.ts` (120 lists). Not in tracker | Built | 2026-11-14 | `src/nesting.ts`, `src/saw.ts` |
| E5.S3 | As PD, I want one rulebook for code and agents, so that the structure and rules are the same whoever does the work. | `CUT_RULES` and `STOCK_RULES` with ids; every rule has a code check and every check a rule; agents get the words verbatim; `checkNest` runs before any file is written. `test/rules.test.ts` (7 tests). Not in tracker | Built | 2026-11-13 | `src/rules.ts` |
| E5.S4 | As a planner, I want an optimisation agent to re-lay a few sheets, so that a board saves a sheet or a cycle where it can. | Claude sees the platform's nest, answers in the nest's structure; the board is rechecked by every rule and the saw file replay; kept only if better; one repair round. Test 7 in `rules.test.ts`; eval `factory-nestagent`. Not in tracker | Built | 2026-11-13 | `src/nestagent.ts` |
| E5.S5 | As PD, I want our nest compared with Cut Rite and OptiPlanning on a real cut list, so that I know where we stand. | `npm run compare` reads a Nucleus cut list, runs the batch's nest, PTX writer and check, and reads the factories' counts from their own files; writes a comparison CSV. Not in tracker | Built | 2026-11-13 | `src/compare.ts` |
| E5.S6 | As a factory, I want a sheet cut across first where that fills it fuller, so that a small board takes one sheet where Cut Rite takes one. | A head cut (PTX pattern type 2: MAIN the cut, HEAD the part beyond it, no retrim, RULE2 on); each part ripped on its own; searched on a board's last 60 parts, the cut tried at the parts' lengths, the pieces' ends and moved to where the strips end; checked by the head cut rule and replayed by the reader. Test 12 in `saw.test.ts`. Not in tracker | Built | 2026-12-09 | `src/nesting.ts`, `src/saw.ts`, `src/ptxcheck.ts` |
| E5.S7 | As PD, I want every job the factories send run against their own saw software's file, so that we see the efficacy and train the nester on it. | `npm run benchmark` over `Zip files/` (Cut Rite .saw or OptiPlanning .zip beside each cut list; real customers, never in git); jobs.csv, boards.csv, summary and a history line a change has to beat. Not in tracker | Built | 2026-12-09 | `src/benchmark.ts` |

### Epic E6: Machine files

Goal: files a factory's software can read, never presented as machine-ready until run on a machine.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E6.S1 | As a factory, I want each saw's day as one PTX file, replayed cut by cut, so that a wrong file never leaves. | PTX V1.09 from our own nest; sheets cut alike as books; labels name the drilling programs; an independent reader replays every cut and the batch is refused unless every part comes out once where the nest put it; a cutting list CSV too. Tests 1 to 7 in `saw.test.ts` (400 random lists). Not yet loaded on a saw; kerf, trims and book height from the factories' files, version 1.08 and cut sequence assumed | Partial | 2026-11-12 | `src/saw.ts`, `src/ptxcheck.ts` |
| E6.S2 | As a factory, I want a program per shared sheet for a nesting machine and drilling programs per part, so that the drilling centre has its work. | Face A holes where each part lies, then each part cut out; drilling centre programs for edge and face B holes (`.mpr` at MA Interiors, `.cix` at Avayukta). Test 3. Not run on a machine; macros, tools, direction and depth assumed (`NEST_ASSUMPTIONS`); no hold-down tabs | Partial | 2026-11-12 | `src/programs.ts` |
| E6.S3 | As a factory, I want Biesse XML for the Selco saw and edge bander programs, so that Avayukta's saw reads its own format. | Waits on one of the factories' own files | Planned | 2026-11-12 | |

### Epic E7: Batches and the push to Homebook

Goal: a batch kept by day with every file, and each project's new BOM in Homebook only when a person sends it.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E7.S1 | As a planner, I want each batch kept by day with every file, a README and a zip, so that the factory gets one folder. | Files under `.data/batches/<id>/`; each project's share of each shared sheet; stock drawn and purchases raised when made. Test 6 | Built | 2026-11-12 | `src/batch.ts` |
| E7.S2 | As a planner, I want each project's new BOM version sent to Homebook with stable ids, so that the order holds what the factory cuts. | `bom.version` (cut list and shared cut plan, source `factory`), `factory.assigned` when Homebook held another, `factory_file.synced` per file kind; stable ids so a resend skips; tried on a throwaway sandbox. Test 6 | Built | 2026-11-12 | `src/batch.ts` (`writesFor`, `pushBatch`) |
| E7.S3 | As a planner, I want every shared sheet drawn to scale, parts coloured by project, so that a person can check the nest. | Per machine; names, sizes, holes on the nest, origin and trim; pick a project to see only its sheets; `sheets.html` kept with the batch (a PDF too for a run) | Built | 2026-11-12 | `src/drawing.ts` |

### Epic E8: Screens, runs and the test batch

Goal: a simple way to start a run, from Homebook or a file, and a demo PD can show.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E8.S1 | As a planner, I want two screens, Optimise and Settings, so that the tool is simple. | Optimise: projects with due dates and forecast, system picks or a person ticks, one button, the run's files, folded drawings, Send to Homebook, past runs. Settings: stock and sheet sizes, factories and machines, planning rules. SPEC row still lists the old seven tabs (see section 11) | Built | 2026-11-12 | `web/index.html`, `src/server.ts` |
| E8.S2 | As a planner, I want one step from projects to files, from the screen, the API or the terminal, so that the same thing happens everywhere. | `POST /api/optimise` and `npm run optimise` (`--projects`, `--date`, `--send`); a project asked for that cannot go says why. Not in tracker | Built | 2026-11-13 | `src/optimise.ts`, `src/cli.ts` |
| E8.S3 | As a planner, I want to upload a cut list the Homag or Biesse project planner exports, so that I can run without Homebook. | `POST /api/upload` then `POST /api/runs`; pick projects, saw and agent; every cut rule and the replay before the files; a cut list carries no holes, so no drilling programs; kept under `.data/runs/<id>/`. `test/flow.test.ts` test 2. Not in tracker | Built | 2026-11-13 | `src/filerun.ts` |
| E8.S6 | As a planner, I want the sheets of each board counted when I add a cut list (and its BOM, if I have one), so that the BOM and cut list come back with the boards as an output. | `bom.csv`: each project's share of the shared sheets and its sheets on its own, edge band in metres, pieces not cut, the run's whole sheets; an uploaded BOM (`POST /api/upload/bom`) written back in its own columns, board lines counted, others as they came, missing boards added. `cutlist-placed.csv`: the planner's columns with each piece's sheet and position. Edge band on four edges assumed. `test/flow.test.ts` test 3 | Built | 2026-11-22 | `src/bom.ts`, `src/filerun.ts` |
| E8.S4 | As PD, I want Try with sample projects, so that I can show the flow with synthetic data. | `samples/sample-cutlist.csv` made by `npm run sample` from the ten test projects, nameless. `test/flow.test.ts` test 1. Not in tracker | Built | 2026-11-13 | `src/sample.ts` |
| E8.S5 | As PD, I want ten synthetic projects played end to end on a throwaway Homebook, so that the whole loop is shown without touching the shared sandbox. | `npm run demo`: stock and priorities through the forms, the day planned, made, sent and read back; a synthetic Pune factory and MA's machine down three days; report in `.data/demo/demo-report.json` | Built | 2026-11-12 | `src/seed.ts`, `src/demo.ts` |

**Dropped**

| What | Why |
|---|---|
| Seven tabs (Today, Projects, Board stock, Factories and route, Rules, Batches, Due) | Replaced by Optimise and Settings on 13 Nov 2026 (PD: "the interface is also simple, without too many tabs") |
| A nesting agent that nests a board from nothing | Replaced on 13 Nov 2026 by the optimisation agent that improves the platform's nest (PD: "give it the validation function") |

## 6. Workflows

**Plan and cut a day (from Homebook)**
1. Stores keep board stock on Settings (on hand, arrivals, sheet sizes).
2. The planner escalates or holds a project, with who and why.
3. On Optimise, the planner presses Start a run; the projects ready to produce show with their due dates and forecast; the system picks, or the planner ticks.
4. The planner presses one button: the day is planned (factory, machine, boards), nested, checked by every cut rule, written (PTX, drilling programs, labels, cutting list, drawings, README, zip) and the saw file replayed. Stock is drawn and purchases raised. Nothing goes to Homebook yet.
5. The planner checks the drawings and presses Send to Homebook: `bom.version`, `factory.assigned` and `factory_file.synced` per project.
6. Planned: the factory loads the files, prints labels, drills after edge banding, and production start goes back to Homebook.

**Run from a cut list**
1. Upload the planner's export (or Try with sample projects), and its BOM if there is one.
2. Pick the projects, the saw and whether the optimisation agent improves the nest.
3. The files are written only after every cut rule and the replay pass: the saw file, the BOM and cut list with the sheets counted, labels and drawings.

## 7. Data

The planner keeps one JSON store (`.data/state.json`, written whole and atomically), a copy of V2's modules, and folders per batch, run, upload, scenario and comparison. All of `.data/` is outside git. It reads Homebook's orders and events and V2's snapshot; it never writes V2. Full model: [ER.md](ER.md).

## 8. Non-functional requirements

- **Localhost only:** the server listens on 127.0.0.1:5270.
- **No costs:** the catalogue copy is V2's no-cost snapshot; nothing here holds a price.
- **Claude key and cap:** both agents use the key in `~/.protos/claude.env` through `src/claude.ts`, never printed; every call is logged in `.data/verifier-spend.jsonl`; no call starts once the log reaches `FACTORY_VERIFIER_CAP_USD` ($10 by default; PD raised it to $25 for the 13 Nov 2026 run, the default stays $10). The agents are off unless asked (`--no-claude`, the Settings switch).
- **Real customer data:** the factories' test exports hold real customer names; they are kept out of git. An uploaded cut list is kept in `.data/uploads/`. `npm run compare -- --agent` sends only sizes and grain, no names or IDs; the scenarios send only synthetic data.
- **Shared sandbox:** the demo runs its own Homebook on a spare port. Sending a batch to the shared sandbox writes BOM versions to its homes: take a save point first.
- **One process at a time** on the store.
- **Performance:** `npm run compare` on five real projects takes about two minutes (the 1,182-part board is most of it).
- **Offline:** with no V2 copy it falls back to V2's fixture; with no Homebook it has nothing to plan, but a cut-list run still works.

## 9. Dependencies and interfaces

| With | Direction | What | How |
|---|---|---|---|
| SKU Creator V2 | In | Live modules, slots, vocabulary (no costs) | `GET /snapshot/latest` on :4192 (`FACTORY_V2`), copied by `npm run catalogue` |
| SKU Creator V2 code | In | Geometry, cut list, drilling, nester, zip | Imports `SKU Creator V2/packages/geometry/src/index.ts` and `packages/server/src/zip.ts`; reads `packages/engine/fixtures/v1-items.json`; runs on V2's `node_modules/.bin/tsx` and its Claude SDK |
| Homebook sandbox (:5280) | In | Active homes, dates, factory, design, last BOM | `GET /api/orders`, `/api/orders/:id?full=1`, `/api/orders/:id/events`, `/api/health` |
| Homebook sandbox | Out | `bom.version`, `factory.assigned`, `factory_file.synced` | `POST /api/events`, stable ids |
| Release tools | In | A throwaway sandbox for the demo | `tools/release/world.mjs` |
| Claude API | Out | Verifier and optimisation agent | `src/claude.ts`, `claude-opus-5-5` |

Settings: `FACTORY_LEDGER`, `FACTORY_PORT`, `FACTORY_DATA`, `FACTORY_V2`, `FACTORY_CATALOGUE`, `FACTORY_VERIFIER_CAP_USD`.

## 10. Quality

- **Tests:** 32 offline tests in 4 files ([TESTS.md](TESTS.md)): the planner, stock and buffer rules (13); the run flow (2); the rulebook held together with code and agents (7); saw files replayed on hundreds of random cutting lists (10). No network, no Claude.
- **Agent evals:** `factory-nestagent` and `factory-verifier`, $1 cap each, run by a person ([EVALS.md](EVALS.md)).
- **Measured runs:** `npm run demo` (ten projects), `npm run scenarios` (ten stock scenarios), `npm run compare` (five real projects against Cut Rite and OptiPlanning), `npm run saw:check`.
- **Release gate:** none. `tools/release/gates.mjs` has no gate for `Factory Alterego/`, so `npm run release` does not run its tests (see section 11).

## 11. Open questions and risks

- **Files not machine-ready.** No PTX, `.mpr` or `.cix` file has been loaded on a machine. Macros, tool numbers, direction, depth, PTX version and cut sequence are assumed. Each needs a factory's real program, a simulation and a dry run on scrap.
- **Avayukta's saw format.** A Selco saw reads Biesse XML through XML Link, which is not published; whether it imports PTX is unconfirmed.
- **Machines and capacities assumed** until each factory gives its list.
- **Owners' open items (from SPEC.html):** the factories' tool tables and one real program per machine; the priority weights and delivery and installation days (PD's); SAP's MSL levels and open purchase orders; whether a factory's BOM version should wait for a person's approval before Homebook gets it.
- **SPEC vs code:**
  - The tracker's "Screens" row lists seven tabs; the code has two screens, Optimise and Settings (13 Nov 2026).
  - The tracker has no rows for the four-phase nester, the rulebook, the optimisation agent, sheet turning, the factory's sheet sizes and saw settings, `npm run compare`, the cut-list upload or the sample run; they are only in the build log. This PRD lists them as "not in tracker".
  - SPEC "Scope, Out for now" still lists "Beam saw files (Cut Rite PTX)", which the code now writes.
  - SPEC's at-a-glance says "10 tests passing"; TESTS.md lists 32.
- **No release gate** covers the planner, though it imports V2's geometry: a V2 change could break it unseen.
- **Uploaded cut lists** may hold real customer names and are kept in `.data/uploads/` with no clean-up.
- **Forecast is greedy,** not an optimiser; the customer's date it shows is a forecast, not a commitment.
- **Board stock is one pool** across factories until stock by factory is built.
