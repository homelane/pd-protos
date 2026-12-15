# Protos

PD's private prototyping folder. **Homebook** (in `OMS Alterego`) is our prototype of an order ledger and console; it was called Roster until 15 Oct 2026, and HomeLane's real Roster is a separate tool. Code and settings still say roster (`roster_link.js`, `ROSTER_IDS`, `ROSTER_URL`); those names stay. Each project is a working stand-in ("Alterego") for a HomeLane system or journey, built to show what it could become. All of it is PD-only until he says it's built out correctly: localhost only, not shared with the team.

This file is the index. Each project has its own README with the full folder map; this page explains what each project is, how they connect, how to start them, and where the data lives.

*Index checked against the code on 10 Oct 2026. If you add a project, change a port or add a link between projects, update this file, [CLAUDE.md](CLAUDE.md), `.claude/launch.json` and `tools/lib.mjs`, then run `npm run doctor`.*

---

## Working across the whole folder

Run these from `Protos/` (Node 22 or later; no install needed, they use Node's built-ins only):

| Command | What it does |
|---|---|
| `npm run up` | Starts the sandbox, website, SpaceCraft, Timeline and SKU Creator in one terminal, each log line labelled. An app already running is left alone. It builds the sandbox pages and seeds an empty sandbox if needed. Ctrl-C stops only what it started. `npm run up -- timeline roster-dev` starts named apps (`all` for every one) |
| `npm run status` | Which apps are up, where to open them, which ledger each talks to, the sandbox's day, homes, events and save points |
| `npm run doctor` | Checks across folders without starting anything. Do all apps default to the same ledger? Do ports match each app's config and `.claude/launch.json`? Do Homebook and SpaceCraft list the same test IDs, and does the Recorder use the same demo code as the website? Are the files one project reads from another still in place, and does SpaceCraft's Homebook code load in Node? Is the catalogue complete, and does every live SKU reach SpaceCraft? Is everything installed, and are the keys kept out of git? |
| `npm run test:all` | The doctor, then every project's own tests: Homebook model (190) and ledger (20), Timeline (34), SKU Creator (44), and the website's build, checks and journeys. Logs go to `tools/.logs/`. `npm run test:all -- timeline sku` runs only those |
| `npm run test:story` | The hand-offs end to end, about 20 seconds. It starts its own sandbox, Timeline and website on spare ports with temporary data. Then it walks one home through the apps: phone number on the website → Homebook home → estimate and visit → SpaceCraft design, quote and BOM → Timeline plan on the sandbox's day → booking → plan published → clock moved on all three → Homebook's trail checked in order. It removes everything afterwards and checks it left no trace in the shared sandbox, the website's `.data` or Timeline's plans. `-- --keep` leaves the copies running to look at |
| `npm test` | `test:all`, then `test:story` |
| `npm run journey` | Save points for the customer journeys, and reset one journey (or all) on demand. See "Playing and resetting journeys" below |
| `npm run design-sync` | Keeps journey 02's customer app in step with SpaceCraft: when its design settles after a save, each changed option goes to Homebook as SpaceCraft's Send makes it, with SpaceCraft's presentation and quotation. Run it in a terminal tab while 02 is being designed (`--once`, `--dry`, `--from <file>` to sync once from a saved copy of the home, `--resend` to send each option again when SpaceCraft changes what a version carries) |
| `npm run specs` | Rebuilds `SPECS.html`, the overview of every project's product spec, and gives every `SPEC.html` the shared look. See "Product specs" below |
| `npm run er` | Rebuilds `ER.html`, the data model of everything Protos stores: AICore's, SKU Creator's and Homebook's tables built in memory from their own SQL, Homebook's event types folded into entities, the file stores (SpaceCraft, Timeline, the website) by the keys of their newest file, how the apps hand off, and the ids that join them. Opens nothing for writing; row counts when AICore's store is free and the sandbox is up. Run it after a migration or a new event type |
| `npm run docs` | Writes each product's generated pages in `<project>/docs/product/`: its data model as Mermaid ER diagrams (from `ER.html`), every test file and test, every agent eval, and every commit; and the index `docs/products/README.md` with how Protos is tested (`docs/products/TESTING.md`). Never touches the hand-written one-pagers and PRDs. `-- --check` says what is out of date |
| `npm run coverage` | Is every live SKU in SKU Creator usable in SpaceCraft? Each one sent to SpaceCraft (the export), priced, drawable, and placed by a first design (every sample brief on every template plan, headless, about 2 minutes; `-- --fast` skips the designs). Lists what isn't and why. `npm run doctor` checks the sending part offline (PD, 17 Oct 2026) |
| `npm run trace-bench` | SpaceCraft's floor-plan tracing bench: runs v3's tracer on every test plan and scores it against the confirmed plans and the printed room sizes (about 15 s, macOS). `-- b3` runs only matching plans. Report in `SpaceCraft Alterego/prototype-5/bench/latest/report.md` |
| `npm run play` | Plays a test home's journey one step at a time, across the apps, from its script in `tools/journeys/<NN>.mjs` (since 12 Oct 2026; 02 first). `npm run play -- 02` lists the steps; `next` plays the next one through the doors its app uses; `next --live` waits while you do it in the app; `to <step>`, `back` and `reset` (the journey tool's resets, from a save point taken before every step) |
| `npm run release` | **The release gate** (21 Oct 2026): a change tested wherever it reaches in the customer journey, end to end on throwaway copies. It works out the gates from what changed (`git status`), or takes one by name (`-- spacecraft`, `catalogue`, `homebook`, `customer`, `timeline`, `deploy`, `live` ...); `-- --plan` says what would run. SKU Creator's releases and SpaceCraft's live restart refuse to go out red, and the commit hook runs its quick tier. See "The release gate" below |

### Product specs

**Start at [SPECS.html](SPECS.html).** It shows, for every project, what's built, partly built and planned, plus a "Recently built" list across Protos.

Each project folder has a `SPEC.html`, all in the same layout. SpaceCraft has one per version as well, because v3 (designer canvas), v4 (design agent) and v5 (the plan lab) serve different people: `SpaceCraft Alterego/prototype-3/SPEC.html`, `prototype-4/SPEC.html` and `prototype-5/SPEC.html`. Its top-level spec covers the family. Each spec has:
- **Product spec:** problem, users, principles, scope.
- **What's built:** every feature with its state (built, partial, planned or dropped) and the day it got there, with a filter.
- **Workflows,** step by step: who acts, in which app, what happens, what's recorded.
- **How it works,** connections, run and check.
- **Decisions and open questions.**
- **A dated build log, and what's next.**

Keeping them current:
- **When you build or change a feature,** update its row in that project's `SPEC.html` (state and date) and add a build-log line. Set `<meta name="spec-updated">` to today, then run `npm run specs`.
- **`npm run doctor` warns when a spec is older than its project's code** (last commit or uncommitted edit). `SPECS.html` shows the same warning on that project's card.
- **The layout and styling live in `tools/spec/`** (`template.html` for a new project; `spec.css` and `spec.js` are copied into every spec by `npm run specs`). Edit them there, not in a spec.

### The release gate

PD, 21 Oct 2026: "whenever we make a change to either SpaceCraft, the SKU Creator, the customer app, or whichever version we're talking about, the end-to-end repercussions to the system are tested." Each app's own tests passed on the day PD found a sofa missing in 3D and a TV panel on the wrong wall by clicking through a home. The gate tests the journey instead.

```bash
npm run release                          # the gates the changes in the working tree reach, end to end (a few minutes)
npm run release -- --plan                # what would run for those changes, and the seam each check proves
npm run release -- spacecraft            # a gate by name; several, or all
npm run release -- catalogue --candidate # what SKU Creator would release now, designed and sent before it goes out
npm run release -- --only designs,handoff
npm run release -- --list                # every gate and check
npm run release -- --save-known-from tools/.release/last.json   # record a reviewed run's problems as known (no second run)
```

**Which gate a change reaches** (`tools/release/gates.mjs`; SPECS.html shows the table):

| A change to | Gate | Runs |
|---|---|---|
| SpaceCraft v3 (`prototype-3`), its engine, plans or server | `spacecraft` | engine tests, first designs, reference designs, design cases, designs made ahead, v5, the AI showcase, the sandbox pages, hand-off, design sync, AICore, the deployed build and its browser run, the story, the browser run |
| A catalogue release: SKU Creator's export, core rules, costing, catalogues, or the catalogue files it writes | `catalogue` | SKU Creator's tests and rules, coverage, engine, first and reference designs, design cases, designs made ahead, Homebook's model, v5, hand-off, design sync, the deployed build and its browser run, the browser run |
| Homebook (OMS) | `homebook` | Homebook's model and ledger, the pages, hand-off, design sync, AICore, the story, the browser run |
| The customer app | `customer` | Homebook's model, the pages, hand-off, design sync, the browser run |
| Timeline | `timeline` | Timeline, Homebook's model (its planner is bundled in), the pages, hand-off, the story |
| The website, v4, v5, the deployed build, AICore, SKU Creator's app, the showcase, tools, docs | `website` `v4` `v5` `deploy` `aicore` `sku` `showcase` `tools` `docs` | their own suites and the seams they reach |
| What `mac:restart` will put live | `live` | `deploy/dist` as it is: its tests, first designs and designs made ahead on the build's own scripts, the deployed page in the browser (a build older than `prototype-3` is a warning) |

**The checks that prove the seams** (`tools/release/`; each runs on throwaway copies: its own sandbox, Timeline and SpaceCraft library on spare ports, its own build folders):
- **First designs** (`designs.mjs`, `design-check.js`): every sample brief on every template plan, and each journey's brief on its own plan (52 designs, about 80 s, six engines side by side). On each: a living area with a sofa and a TV in front of it, facing it; a TV panel behind the TV; every bedroom its bed; every wardrobe its loft; nothing SpaceCraft itself says it left "to move by hand" (a sofa in the way in, a bed in a door's swing, no clear walkway); no white; every unit priced and in a room; floor units not in each other; the budget rule; no unit discounted below the margin floor (units priced under it before any discount are a warning, for SKU Creator's price rule); every code Send gives Homebook in Homebook's catalogue (read with Homebook's own `itemOf`); Send's quote at SpaceCraft's price; every piece's 3D model file there. And fillers and runs end to end (PD, 21 Oct 2026): the lofts start and end where the wardrobe or wall units under them do, with no hole (a filler-sized one fails; a loft left out over more than 300 mm is a warning) and no side panel left standing alone; each loft joint over a joint or shutter line of the unit under it, and each joint between those units under a loft joint; one top and bottom line for the lofts, the wall units and the wardrobes on a wall; the counter on units end to end (a gap at a wall wants a filler). A piece of the next wall reaching into a wall's strip, such as its corner unit, counts for that wall.
- **Hand-off** (`handoff.mjs`): each test journey's home designed headless and sent as SpaceCraft's locked Send sends it (design, quote with its overview, quote used, BOM and cut list) to a throwaway sandbox; then Homebook's own derivation (design version, every module in its catalogue, the quote used, the BOM), the customer app's own projection (`customerView` over `deriveOrder`, as the page does: SpaceCraft's version and price, room cards adding up, nothing the customer must not see) and Timeline (plans it on the sandbox's day; one home books and Timeline publishes its plan of record).
- **Design sync**: journey 02's saved home (an unlocked copy) through `npm run design-sync` to a throwaway sandbox: every option a version, with SpaceCraft's presentation, quotation and summary.
- **AICore**: a rebuild into a throwaway store from that sandbox.
- **The browser run** (`browser.mjs`, `chrome.mjs`: this Mac's Chrome, headless, no install): a new website home, opened by its ID in SpaceCraft v3 on a throwaway library and sandbox, designed (Design reveal), the design check run in the page, the 3D view checked to draw every piece and unit, Lock quote, Send to Homebook (with the plan and the 3D views), then the customer app (`/customer`, built fresh) showing that version at SpaceCraft's price. Claude's API is mapped to nowhere and SpaceCraft's key file is answered with nothing. Screenshots in `tools/.release/shots/`.
- **The deployed build**: built into a throwaway folder (`DEPLOY_DIST`), its catalogue checked for costs and every quote priced to the rupee against `prototype-3`. **Live**: `deploy/dist` itself, as it will be staged: its tests and first designs on its own scripts; a build older than `prototype-3` is named as a warning (`npm run build` takes the newer files live).
- **The deployed build in the browser** (`browser.mjs` `browserDeployCheck`), on the build just made (not run when that build fails; the live gate opens `deploy/dist`): its own server on a spare port with sign-in off and a throwaway data folder (as `npm run try` runs it): a new customer ID, a plan from the plans library, Design reveal, the design check, Lock quote, Send for production, and the Production queue holding the BOM, cut list, order list and plan.
- **Designs made ahead** (`engine/ahead.mjs --check`): the first design a fresh home opens with is laid from `prototype-3/data/ahead/` when it was made by these scripts, catalogue and rules, on this plan, for this brief. One kept for all of that which the scripts no longer make fails (the canvas would lay the old design; remake them with `node "SpaceCraft Alterego/engine/ahead.mjs"`). One made by other scripts or rules, or with a unit no longer live or open, is a warning: the home is designed when it opens instead. A design made on an earlier catalogue release keeps that release's prices (PD, 22 Oct 2026: the customer gets the older price), so a catalogue release alone never fails it.
- **Every public home's rooms** (`v4rooms`: `prototype-4/external/scripts/rooms.mjs`, PD 7 Nov 2026): every society home a visitor can open, designed as they first see it (198 homes, 4 or 5 at a time, about 15 minutes), each room judged by the builder's name for it: a living room's sofa, a dining room's table, a living and dining's both, a bedroom's bed, a kitchen's units, the sofa never in the Dining while the Living goes without. A room without its main piece fails; a living room's missing TV unit or a small living and dining with no table is a warning.
- And the projects' own suites, the doctor, the reference designs and the story.

**How a run goes.** It copies `prototype-3` first (other sessions edit it all day; every engine, send and browser in the run uses that one copy), builds what the rest need (the candidate catalogue, the sandbox pages), then runs two lanes side by side: the engine tests, reference designs, designs made ahead and deployed build in one, everything else in order in the other. The SpaceCraft gate takes about eight minutes; the catalogue gate, with its dry-run export, a little longer.

**Green or red.** A check fails on a new problem. Problems found before are in `tools/release/known.json`: recorded as found (each a bug to fix, not an acceptance), listed under "Known, still to fix" on every run, and not failing it; when one is fixed the run says so, and `npm run release -- --save-known` (after a review) rewrites the list from that run, or `--save-known-from tools/.release/last.json` from a run already made and reviewed. Warnings (units priced under the floor before any discount, a piece SpaceCraft found no place for, the doctor's notes) never fail a run. A changed reference design fails until it is reviewed and saved (`node "SpaceCraft Alterego/engine/reference.mjs" --save`). The report is `tools/.release/last.json`, each check's log is in `tools/.release/logs/`.

**Where it is wired** (a release can't go out red):
- **SKU Creator's releases**: `export:spacecraft` (the Release button and a script run alike) first runs `npm run release -- catalogue --candidate`: a dry run of the export into a throwaway copy of SpaceCraft, then the gate on that copy. Red refuses the release, as a changed rule set without its baseline already does.
- **SpaceCraft's live site**: `npm run mac:start`, `mac:install` and `mac:restart` (in `SpaceCraft Alterego/deploy`) stage the live copy through `mac/stage.sh`, which runs `npm run release -- live` first. Red: nothing is staged or restarted, the live copy stays as it was (and `mac:start` starts that copy).
- **Commits**: `tools/git-hooks/pre-commit` runs the quick tier on the gates the staged files reach (no throwaway apps; the doctor, first designs one brief per plan, the fast suites: seconds to about half a minute). A new problem refuses the commit.
- **Skipping it is PD's call only**: `RELEASE_GATE_SKIP="<why>"` on a release or a restart (a release records the reason), `PROTOS_RELEASE_GATE=off` on a commit.

### Playing and resetting journeys

A journey is one test home (`Ben-T-30200000NN`) across the apps:
- its events in Homebook's sandbox;
- the homes SpaceCraft saved for it;
- what SpaceCraft's plans learned from those homes;
- Timeline's saved plans for it.

```bash
npm run journey                                  # save points, where each journey stands, and stray files
npm run journey -- save before-demo              # save every journey now: Homebook and the apps' files
npm run journey -- reset 01 --to before-demo     # put journey 1 back; journey 2–4, the clock and everything else stay
npm run journey -- reset 02 03 --to before-demo  # several at once
npm run journey -- reset all --to before-demo    # every journey, the sandbox clock and the website's test leads
npm run journey -- undo                          # put back what the last reset changed
npm run play -- 02                               # journey 2's script: its steps, done, next and to come
npm run play -- 02 next                          # play the next step for you (--live: you do it in its app)
npm run play -- 02 back                          # take the last step back in every app (reset goes to the start)
```

- **It shows what will change and asks before doing anything.** Add `--yes` to skip the question.
- **Every reset first saves `_before-reset`,** so `undo` can always bring the moment before back.
- **Never reset, because they are fixes rather than journey data:** code, rules, docs, SKU Creator's catalogue, SpaceCraft's confirmed plans (their rooms and versions; only the lessons a journey's homes taught are taken back), Timeline's assumptions, Homebook's adopted context, and SpaceCraft homes that are not test journeys (sample, library and TMP homes). A home pinned to a journey in SpaceCraft's `data/roster_ids.js` (`ROSTER_HOMES`, e.g. 02 → `tmp-open-kitchen`, PD's open-kitchen design) counts as that journey's even if its record lost the link. It is never removed, and what it taught plans is never forgotten; a save point that holds it still puts it back as saved.
- **Save points made in the launcher or by `sandbox:baseline`** (`baseline`, for one) hold Homebook only. A reset to one of those puts Homebook back. It clears the apps' files only for a journey that came later than the save point; for the others they stay. Take full save points with `npm run journey -- save <name>` before you play. Their file copies live in `tools/.journeys/`, which git ignores because they hold customer details.
- **Close any SpaceCraft tab showing a home you reset,** or its autosave writes it back. The website keeps a visitor's answers in that browser: use "Clear my answers" there.
- **One-journey resets need the sandbox to run the code from 11 Oct 2026 or later.** An older sandbox is refused, because it would put every home back; restart it to pick up the change.
- **`npm run test:story` tests all of this on throwaway copies:** reset one journey, undo, then reset all.

The tools live in `tools/`. `tools/lib.mjs` is the one list of apps, folders, commands and ports; change it first, then let `npm run doctor` check the apps agree.

**Git.** Protos is one local git repo (since 10 Oct 2026) with **no remote: never add one or push it**. It tracks code, docs, source data and hand-off files. It does not track installs, builds, runtime stores (SKU Creator's database and uploads, both Homebook ledgers' stores, the website's `.data`, Timeline's saved plans), keys, or real customer data (Timeline's seed quotes, SpaceCraft's homes). `tools/git-hooks/pre-commit` refuses any commit holding an Anthropic key, a key file, `node_modules`, a runtime store or customer data. Use git to see what a cross-app change touched (`git status`, `git diff`) and to undo it (`git restore <file>`).

---

## The projects

| Project | What it is | State | Start it | Opens at | Guide |
|---|---|---|---|---|---|
| **SpaceCraft Alterego** | Designer's 3D home-design tool, with one design engine (`engine/`, since 15 Oct 2026) that v3, v4, v5 and AICore price through. Brief or Homebook order → floor plan → auto-design on real HomeLane SKUs → quote → locked BOM and cut list → sent to Homebook | **Active.** `prototype-3` changes daily; `prototype-2` frozen (team version) | `python3 serve-spacecraft.py` | http://localhost:5199/editor.html | [README](SpaceCraft%20Alterego/README.md) |
| **SpaceCraft v4** (`SpaceCraft Alterego/prototype-4`) | SpaceCraft you talk to (since 14 Oct 2026): a conversation (typed, spoken, photos and floor plans) on the left, the home on the right, no buttons. An agent runs v3's engine through 40 tools, reads each home's whole brief, puts any confirmed plan or brief on a home, answers what rules can (views, price, catalogue pictures, rules check) before the AI, and reasons with HomeLane's design rules (must-have or good-to-have; Vastu as an optional lens): open or start a home, trace and fix the plan, the brief, design, change, options, quote, fit to budget, lock and send to Homebook. `app/` is v3 forked whole; its own homes and plans library; same catalogue (symlinked), Claude key and Homebook ledger. `?ui=classic` gives v3's editor back. **v4 for visitors** (`external/`, PD 1 Nov 2026): a visitor finds their society among 112 (search, a city map by part, areas, filters; open ones Avalon Park's nine and Meridian Park's apartment layouts and Aspen Greens' four villas, two floors each, at The Prestige City; any other shows a home like theirs and takes an ask), signs in with their mobile number and a one-time code (always 1234, a prototype), picks their flat, says how they live and yes to product photos, and the home opens designed, dressed from SKU Creator's whole catalogue and drawn in 3D by v3 itself (its dollhouse, walk through and light; v3 draws it in a headless Chrome on this Mac and the visitor gets the scene without the catalogue), and they change it by talking with Claude: a room's layout changes by tapping the room (each of its layouts drawn as a plan) or by asking (PD, 7 Nov 2026), from each room's layouts by name; a room used otherwise, a look, the plan flipped, a room shown, the last change undone; every change on a trail; one ballpark, no codes. Its `/admin` (this Mac only) adds societies from the plan corpus or an uploaded sheet, has Claude make each layout's first cut and opens v5's plan lab to correct it | **Agent mode** (14 Oct 2026); **for visitors** (1 Nov 2026) | `python3 serve.py`; `node server/server.mjs` in `external/` | http://localhost:5210/editor.html; http://localhost:5212 (`/admin`) | [README](SpaceCraft%20Alterego/prototype-4/README.md) |
| **SpaceCraft v5** (`SpaceCraft Alterego/prototype-5`) | The plan lab: builders' sheets traced by its bench (`bench/`) and corrected by a person (`bench/lab-plans`), and the public home flow modules (`server/public/`) that v4 for visitors runs. Its customer interface (the website's kitchen widget, the public home page and their chat) was removed on 15 Nov 2026 (PD) | **Plan lab only** (since 15 Nov 2026) | `node server/server.mjs` | http://localhost:5220/lab | [README](SpaceCraft%20Alterego/prototype-5/README.md) |
| **AICore** | The consolidated core (since 15 Oct 2026): one structured database for briefs, designs, quotes, BOMs, floor plans, the catalogue and every Homebook event, filled read-only from Homebook, SpaceCraft v3 and v4, the catalogue export, Timeline, the website and SKU Creator. Current brief per customer with the capture behind every field; Brief and Design records in a fixed format; every design priced on today's catalogue by SpaceCraft's design engine, and the moves since it was saved (`npm run reprice`); read-only SQL | **Active** | `npm run rebuild` in `AICore/` | no server: `npm run sql`, `npm run status` | [README](AICore/README.md) |
| **Factory Alterego** | The factory planner for modular work (PD, 12 Nov 2026): reads the projects ready to produce from Homebook and the board stock (MSL and just in time), picks the day's projects by priority (days late against dispatch at a daily delay cost, urgency, waiting, a person's escalation or hold), factory and saw, nests the day across projects with SKU Creator V2's own geometry, writes each saw's patterns as a PTX file (checked by replaying every cut) plus the drilling centre's programs (.mpr or .cix) and labels and keeps them by batch, and sends each project's new BOM and cut list to Homebook as its next BOM version. Machines and capacities assumed; programs not yet run on a machine | **Active** (12 Nov 2026) | `npm start` in `Factory Alterego/` (`npm run demo` for the ten-project test batch on a throwaway Homebook) | http://127.0.0.1:5270 | [README](Factory%20Alterego/README.md) |
| **3D Studio Alterego** | HomeLane items in 3D, made more real (PD, 18 Nov 2026: the 3D creator forked out of SKU Creator V2, V2 untouched). Reads V2's live items, versions, photos and shades over V2's API (no prices or costs), draws them with its own copy of V2's geometry to rework freely, dresses beds for a real look (puffed upholstery, a made bed, real fabric textures), and draws bought items to their photos on Claude with V2's key (spend counted in V2's 3D ledger). Each model kept by its version, look and the studio's code. Modular units only ever show V2's own model, drawn from the geometry their factory files come from. Results go to V2 only as a change set in New that a person approves there | **Active** (18 Nov 2026) | `npm start` in `3D Studio Alterego/` (V2 running) | http://127.0.0.1:5285 | [README](3D%20Studio%20Alterego/README.md) |
| **SKU Creator V3** | The catalogue built from the ground up (PD, 9 Dec 2026): a few standard boxes, the fronts and fittings on them, the makers' profiles and the rules, every module worked out at runtime (parts, drilling after the fittings are placed, cut list, BOM, price, 3D). Built one unit at a time in loops, each checked by code and in 3D: kitchen first, then wardrobes, living room and TV units, the rest. Reads SKU Creator V2 read-only as its reference | **Active** (loop K1 live, 10 Dec 2026) | `npm start` in `SKU Creator V3/`; `npm run loop -- K1 --live` runs a loop | http://127.0.0.1:5293 | [README](SKU%20Creator%20V3/README.md) |
| **Module Analytics Alterego** | Every HomeLane and DesignCafe module in the Nucleus config dump, split and compared in text and numbers (PD, 25 Nov 2026): totals live, disabled and ended; each brand by type, line, construction, shutters, features, sizes, cities priced, year and V2's ingest decision; every module's full record; DesignCafe's modules against HomeLane's by name. Reads the dump as SKU Creator V2 staged it, read-only; no prices, no visuals | **Active** (25 Nov 2026) | `npm run snapshot`, then `npm start` in `Module Analytics Alterego/` | http://127.0.0.1:5286 | [README](Module%20Analytics%20Alterego/README.md) |
| **Nucleus Pricing Alterego** | What the Nucleus pricing dump holds, laid out simply (PD, 27 Nov 2026): the 23 price versions (Feb 2023 to Oct 2026) with their dates, cities and changes; every input price (boards, finishes, hardware, handles, glass, edge band, legs, sub-designs) in every version with its history; and the markups (multipliers on cost) by city, product and module, with the placeholder markups (below 1x or above 10x) counted apart. Since 30 Nov 2026 DesignCafe's price export beside it (one export, no versions), with a brand switch and a Side by side tab. `npm run snapshot` reads the 1.9 GB dump and DesignCafe's workbooks once, read-only, with names from the config dump SKU Creator V2 staged, into `.data/pricing.json`; the server only reads that. HomeLane's and DesignCafe's costs and margins: 127.0.0.1 only, never deployed, no container, `.data` never in git. | `npm start` (127.0.0.1:5287) |
| **Catalogue Consolidation Alterego** | The catalogue consolidation artifact ("Catalogue Consolidation V1.0: HomeLane and DesignCafe") made click-through, in its own look (PD, 27 Nov 2026): what we keep, merge, close and discontinue, and the logic for each. Every material item takes the artifact's own scenario action (its engine, run unchanged), then evidence tests: homes that chose it in the last year (Snowflake), homes in production with it, whether it is in Nucleus, and its Nucleus input cost and price trend. Every module is decided on its quote use, structure (Category A), construction principles and opening. `npm run import` (the saved artifact and the Snowflake demand), `npm run build`. Since 28 Nov 2026 also the catalogue baseline, loop by loop (`npm run inputs`; boards first): every input SKU with its brand tags, SAP code, Nucleus base price and purchase price, a configurable unit price for cost, Loops and review, and a Disabled tab; the server writes only the page's choices (`.data/settings.json`, `.data/loops.json`). Carries input costs and quote counts: 127.0.0.1 only, never deployed, no container, `.data` never in git. | `npm start` (127.0.0.1:5288) |
| **Atom Simple Alterego** | A simpler Project Atom beside Catalogue Consolidation (PD, 2 Dec 2026): last year's R2P utilisation for HomeLane and DesignCafe apart (homes, modules by room, standard and made to measure, materials), the whole catalogue with the category team's choices (every category of Atom's working catalogue, each item A, B or none per brand, kept on its server with the person's name in `.data/choices.json`; PD's confirmed sections shown as decided, the rest as proposals; `src/confirmed.mjs` switches a section to decided), the structures Atom's kit keeps with every facade Nucleus allows on each (fronts, finishes, glass, last year's use), and every module in 3D on Atom's canvas, split as Structure and facade (the box with its fronts) and Internals (shelves, partitions, panels, drawers inside a shutter); a drawer's box goes with its drawer, which slides out whole, as on Atom's canvas. Projects and quantities only, no cost or price; reads Atom's data and code read-only and writes only its own choices file. 127.0.0.1 only, never deployed, no container, `.data` never in git. | **Active** (2 Dec 2026) | `npm run build`, then `npm start` in `Atom Simple Alterego/` | http://127.0.0.1:5289 | [README](Atom%20Simple%20Alterego/README.md) |
| **Base Unit Lab Alterego** | The standard kitchen base unit alone (PD, 4 Dec 2026): in high-definition 3D (16 mm sides, bottom and rails, a 6 mm back in a groove, every board drawn as made, every hole where it is drilled), every front layout homes chose on it in handle, G-profile and Gola at the heights Nucleus draws them, with hinges, three drawer systems, Gola channels and notches; and whether one box with a set of rules makes them all: the side panels each of six ways of drilling needs (44 as each unit needs it, 1 line-bored on a mirrored 32 mm grid), where each hinge and runner lands, and the box among every kitchen base unit. One rulebook (`src/rules.mjs`), every number sourced. Reads Atom and Module Analytics read-only; 127.0.0.1 only, no container, `.data` never in git. | **Active** (4 Dec 2026) | `npm run catalogue`, then `npm start` in `Base Unit Lab Alterego/` | http://127.0.0.1:5290 | [README](Base%20Unit%20Lab%20Alterego/README.md) |
| **Restyle Alterego** | A top-of-funnel web app, open to any visitor (PD, 6 Dec 2026: "take floorplans, videos and images of spaces and convert into fully rendered images", web first): take or upload a photo of a room, say which room it is, pick one of SpaceCraft's room styles (the Showroom's rendered looks as samples) and see the room restyled, with a before and after, the look and pieces like it from the catalogue (V2's export; a picture and a kind only, never a name, code or price). P0: the image model is a stand-in that grades the photo toward the style's colours on this Mac (`RESTYLE_PROVIDER=mock`), labelled a colour preview; a real image model is the next step and its choice is PD's. Floorplans, video and the lead hand-off are P1 and P2. Reads SpaceCraft read-only; uploads and results deleted after a day | **P0** (6 Dec 2026) | `npm run looks`, then `npm start` and `npm run web` in `Restyle Alterego/` | http://127.0.0.1:5292 (API :5291) | [README](Restyle%20Alterego/README.md) |
| **Customer 360 Alterego** | A customer 360 platform (PD, 17 Nov 2026): every conversation logged for every customer, remembered as episodes, and built into a persona for customers who show intent. Sales champs, designers and project managers see only the customers they manage; central functions ask across everyone, as insight (no conversations, no contact); the admin sees everything. A RAG chat answers from what the asker may see, with sources. Built from Homebook's conversation, memory and customer profile sections; one customer (journey 10) is copied from Homebook once. In HomeLane's design system. Synthetic book of 2,461 customers, stands alone | [README](Customer%20360%20Alterego/README.md), [flow](Customer%20360%20Alterego/docs/FLOW.html) |
| **SKU Creator Alterego** | Turns any catalogue item into a standard digital SKU (size, parameters, finishes, price, 2D/3D, evidence), with Claude proposing values and Category-team approval. Feeds SpaceCraft's catalogue | **Active** | `npm run dev` | http://localhost:5195 (API :4100) | [README](SKU%20Creator%20Alterego/README.md) |
| **SKU Creator V2** | The second version of the SKU and module creator and configurator (PD, 4 Nov 2026): one catalogue run by agents and people, priced by one engine from costs and price versions, with HomeLane's Nucleus, Valence and Asset Platform as the reference. Its own folder: it never changes v1, and reads v1 only on a copy. Phases 0 to 2 done: v1 measured, the engine, and the price version in its own store (`.data/store`), with HomeLane's costs as Latest (PD, 4 Nov 2026); v1 and SpaceCraft still price on the market card. Phase 3's exit test passed: a new item is checked on its own, approved and published with one event on its feed, and SpaceCraft opened with `?catalogue=v2` has it seconds later. Phase 4's too: every layer (items, masters and looks, costs, policy, rule tiers, price versions) has a screen, and every change is undone from Activity. Phases 5 and 6 built: five agents (Claude, with V2's own key in `~/.protos/sku-creator-v2.env`, spend capped at $20 by PD; the runs on Claude wait for the key) draft items, costs and SAP mappings for a person to approve; the rules' numbers are rows; twins fold into one family; every module's cut list, DXF and SAP lines, checked against Nucleus's own definitions. Roles and people (5 Nov 2026): a person signs in by name and works under their role (Admin, Approver, Creator, Viewer and any an admin adds); a viewer sees no costs, a creator's changes wait on Approvals. Finishes offered by rule: one rule reaches every item it matches, bulk edited, previewed, checked and published in the price version, or proposed in conversation. Change sets (6 Nov 2026): many items changed as one, or a shade or finish retired with its replacement, approved, published and undone as one. A vendor's shade card into new shades as one set, and an approval policy (rules, all off) for low-risk work. Nucleus into V2 (6 Nov 2026): HomeLane's preprod dumps staged without their credentials (`npm run nucleus:stage`), every error in them decided by a rule (`npm run nucleus:rules`). `npm run continuous` runs one round over every phase | **Phase 6, roles** | `npm start` in `SKU Creator V2/` (its Postgres, server and screens on :4192, restarted on a fault; or `npm run pg` then `npm run serve:pg`); `npm run phase0:clone` there (v1's code on a copy, :4191) only to seed its store | `127.0.0.1:4192/`; SpaceCraft at `/editor.html?catalogue=v2` | [README](SKU%20Creator%20V2/README.md) |
| **OMS Alterego** (Homebook) | AI-first order management for a home from lead to handover. An append-only **ledger** that other apps read and write, a web console, InsitePro (field app), customer page, and a **sandbox** that plays the whole story | **Active** | `npm run ledger` / `npm run sandbox` | :5180 (dev ledger), :5280 (sandbox launcher) | [README](OMS%20Alterego/README.md), then `oms-console/SHOWCASE.md` |
| **Timeline Alterego** | Move-in date + quote → plan worked back from move-in; says if the date can be met and what pushes it out. Designer, planner and printable customer views | Built 29 Sep; Homebook link added 9 Oct | `npm run dev` | http://localhost:5191 (API :5190) | [README](Timeline%20Alterego/README.md) |
| **AEO Web Alterego** | HomeLane website built for AI answer engines (AEO + GEO), and the same site for DesignCafe on :5202. Content blocks over one facts layer, prices behind a phone number, persona engine, leads go to the Homebook sandbox with the floor plan the customer shares; with `ANTHROPIC_API_KEY` in `web/.env`, the assistant answers typed questions in its own words from the approved facts | **Active** (Phase 2 A–B built) | `npm run dev` in `web/` | http://localhost:5201 (`/internal` for PD) | [README](AEO%20Web%20Alterego/README.md) |
| **Conversation Recorder** | Sales champ's phone app: verify number by OTP, find or create the Salesforce lead, record the meeting. All simulated | Finished demo (28 Sep); used by the sandbox | Open the HTML file | file in Chrome, or http://127.0.0.1:5280/recorder | [README](Conversation%20Recorder/README.md) |
| **CRO Experiments** | Research on AI-led conversion for homelane.com, plus a chat-estimator homepage prototype | Dormant since 28 Aug; ideas moved to AEO Web | Open `ai-cro/*.html` | file in Chrome | [README](CRO%20Experiments/README.md) |


### Tech stack

What each project is built with, so a change lands in the right idiom. Everything runs on Node 24 on this Mac (SpaceCraft v3 and v4 serve their files with Python). No project needs a database server: the ledgers are PGlite (Postgres in-process).

| Project | Front end | Back end | Data | AI |
|---|---|---|---|---|
| SpaceCraft v3 and v4 | Plain browser JavaScript, no build: Konva 9 (2D canvas), three.js (3D), one `<script>` per file | `serve-spacecraft.py` and `prototype-4/serve.py` (static files and the saved homes and plans, Python standard library) | JSON files: `spacecraft-homes/`, `spacecraft-plans/`, `spacecraft-drawings/`; the catalogue as a script (`prototype-3/data/hl_catalogue.js`) | Claude from the browser with the local key (design chat, plan reading, v4's agent) |
| SpaceCraft design engine (`SpaceCraft Alterego/engine`) | none | Node: the v3 canvas's own scripts run headless in a `vm` (real Konva over stand-in page elements) | reads the homes, plans and catalogue on disk; writes nothing | none |
| SpaceCraft v5 | The plan lab page (`web/lab.html`), plain JavaScript | Node `http` server (`server/server.mjs`), no framework: the lab's API only | corrected plans in `bench/lab-plans` | none |
| AICore | none | Node scripts (`src/cli.mjs`) | PGlite 0.5 in `AICore/.data/aicore` | none yet (the AI query is next) |
| Customer 360 Alterego | Plain HTML, CSS and JavaScript, no build; Lato from Google Fonts | Node `http` (`src/server.mjs`), no dependencies | JSON file in `.data/store.json`, generated; in memory at run time | Claude Sonnet 5.5 for answers (`fetch`, no SDK), key in `~/.protos/claude.env`; only the retrieved records go out |
| AI Showcase Alterego | Plain HTML, CSS and JavaScript, no build, system fonts, a Content-Security-Policy that allows only this server | Node `http` (`src/server.mjs`), an outbound guard that allows only `api.anthropic.com` (`src/egress.mjs`) | JSON seeds in `seed/` (copied once); v5's server code and SpaceCraft's design engine used in place; writes journey 10's snags, photos and item requests to the Homebook sandbox | Claude Opus 5.5 (`@anthropic-ai/sdk`), key in `~/.protos/claude.env`; v5's chat inside it uses the same key |
| OMS Alterego (Homebook) | React 18 + Vite 5 (console, customer app, InsitePro) | Fastify 5 (`oms-console/server`) | PGlite 0.5: dev ledger and the sandbox ledger with save points | Claude through a local proxy (`~/.homevista-oms`) |
| SKU Creator Alterego | React 18 + Vite 5, three.js (`web/`) | Fastify 5 in TypeScript, run by tsx (`server/`) | PGlite 0.3; catalogues as JSON in `catalogues/` | Claude (Anthropic SDK) proposes values with evidence |
| Timeline Alterego | React 18 + Vite 5 (`web/`) | Fastify 5 (`server/`), pdf.js for quotation PDFs | JSON in `server/data/` (plans, rulebook, assumptions) | none |
| AEO Web Alterego | Astro 7 with React 19 islands, three.js | Astro server routes (`src/pages/api`) | JSON in `web/.data/`; content and facts as files in `src/content` | Claude (optional, `web/.env`) for the assistant |
| Conversation Recorder, CRO Experiments | Single HTML files | none | none | none |

---

## How they fit together

The **Homebook sandbox ledger on :5280** (in OMS Alterego) is the hub, and every app uses it by default (since 10 Oct 2026). It holds only the test journeys (`Ben-T-30200000NN`), has one clock that only moves forward, save points that rewind everything, and a launcher page that plays the story across the apps. A lead made on the website shows up in Homebook and SpaceCraft; once SpaceCraft sends its quote, Timeline plans it. Everything each app sends shows up in Homebook's screens and the launcher's feed.

The older **dev ledger on :5180** (about 1,300 synthetic homes plus the test set) is now used only by Homebook's own console in dev mode (`npm run dev`, :5173) and OMS's maintenance scripts. No other app talks to it unless you point it there with a setting (`ROSTER_LEDGER` for Timeline and the website, `window.ROSTER_LEDGER` for SpaceCraft).

```
                         SKU Creator  (web :5195 · API :4100)
                                │
                                │ catalogue releases: pushed by SKU Creator's server when the live
                                │ catalogue changes (checked every 10 min), or Sync now / export:spacecraft
                                ▼ writes SpaceCraft prototype-3/data/hl_catalogue.js (+ release, impact)
  AEO website ◄── capture ── SpaceCraft  (:5199)
  (:5201)       (by hand,       │     ▲
     │          dev only)       │     │ Homebook projects to design
     │                  design, │     │
     │                  quote,  │     │
     │                  BOM     ▼     │
     │  leads,       ┌──────────────────────────────┐   plan.set   ┌─────────────────────┐
     │  estimates,   │ Homebook SANDBOX ledger :5280  │ ◄─────────── │ Timeline            │
     └─────────────► │ test journeys · one clock ·  │ ───────────► │ (API :5190 · :5191) │
        visits,      │ save points · launcher at /  │ quotes, dates,└─────────────────────┘
        sandbox day  └──────────────────────────────┘ context, day
                                │
                                └── serves /recorder ── Conversation Recorder (HTML file)

  AICore reads the sandbox, SpaceCraft's homes and plans and the catalogue export into one store (read-only; it writes back to nothing)
  AI Showcase (:5250) runs SpaceCraft's design engine and reads its catalogue in its own process, and writes journey 10's snags, photos and item requests to the sandbox
  Not wired to anything: CRO Experiments (dormant)
```

| From | To | What flows | How | If the other side is down |
|---|---|---|---|---|
| SKU Creator V2 | Factory planner | Its live modules (no costs: slots, parameters, the vocabulary), copied by `npm run catalogue`; V2's geometry, cut list, drilling, nester and machine program code run in the planner's process | `GET /snapshot/latest` (no auth); imports from `SKU Creator V2/packages/geometry/src/` | The planner keeps its last copy; with none, V2's offline fixture (B2S only) |
| Sandbox | Factory planner | Active homes: ready to produce, move-in and dispatch dates, factory, the locked design's modules, the last BOM version | `GET /api/orders`, `/api/orders/:id?full=1`, `/api/orders/:id/events` | Nothing to plan |
| Factory planner | Sandbox | A batch, when a person sends it: each project's next `bom.version` (cut list and shared cut plan, source `factory`), `factory.assigned` where Homebook held another, `factory_file.synced` for the programs, cut list and labels; Homebook files its BOM, cut list and cutting plan from it | `POST /api/events`, stable ids | The batch stays unsent; Send again from Batches |
| SKU Creator | SpaceCraft | The live catalogue as numbered releases: live SKUs, furniture, props, surfaces, appliances, with 3D models and prices; discontinued SKUs at their last version, marked; SKUs closed to new designs in SKU Creator's catalogue (`closed`, `closed_because`: not offered for new designs, kept in saved ones), styles with a shade or finish switched off (`closed`) and each unit's switched-off finishes (`closed_finishes`); which saved homes use them, by designer; every approved piece under Loose furniture (Décor as props by room, the rest by category), uploaded models as they are with their facing (`rot_y`); approved kitchen, wardrobe and TV unit styles (which shade goes where, from HomeLane designs); each unit's width range and its cut-list cost across it, so SpaceCraft makes units to measure; what each unit costs us (made, delivered and fitted) and the margin policy, so SpaceCraft never discounts the woodwork below the floor | SKU Creator's server runs `export:spacecraft` when the live catalogue changes (every `CATALOGUE_SYNC_MINUTES`, default 10) or on Sync now; it writes `prototype-3/data/hl_catalogue.js`, `hl_catalogue_release.json`, `catalogue_impact.json` and the `?v=r<release>` token in `editor.html` | SpaceCraft keeps the last release; open designs are told when a newer one is out |
| AEO website | Sandbox | New test home on phone confirm (full number), estimate seen, visit booked; reads the sandbox day | `web/src/server/roster.ts` | Site works; no hand-off |
| Sandbox | SpaceCraft | Homebook projects to start a design from; a test home's brief (its styles, and since 17 Oct 2026 the rich brief a design session can carry: `budgetInr`, `grade`, `finish`, `counter`, `mix`, `products` (the catalogue photos they said yes to), `appliances`, `internals` and `decor` with curtains and their colours, panelling, partitions and ceilings, folded onto the customer by `prototype-3/js/homes.js` foldPersona) and the floor plan the customer shared (a `floor_plan` file), which SpaceCraft traces where you can see it and matches to a confirmed plan | `GET /api/orders`, `/api/orders/:id?full=1`, `/api/files/:sha` (`js/homes.js`) | Everything else works; a test home opens on its test plan |
| Journey player | SpaceCraft | SpaceCraft's steps of a journey (open, trace, confirmPlan, reveal, options, pick, lock, send), run on screen in the open SpaceCraft tab | `POST /api/journey/do` on :5199, `GET /api/journey/result` (`serve-spacecraft.py`'s queue; `js/journey.js` in the tab takes the steps) | The step answers `no-tab`: open SpaceCraft |
| SKU Creator | Sandbox | An ask for the designer on each Homebook home whose design uses a discontinued SKU (`action.raised`, role `designer_1`, action `CAT-<code>-r<release>`), closed (`action.closed`) once the design no longer uses it | `POST /api/events` from `server/src/services/catalogueImpact.ts`, after every release and every scheduled check (`ROSTER_LEDGER`, default the sandbox; `off` turns it off) | The asks wait; the next check raises or closes them |
| SKU Creator | Sandbox (Homebook's one catalogue) | Every live SKU by code (and the discontinued at their last version), as SKU Creator holds it: name, room, group, size, price, live or closed to new designs or discontinued, the finishes it offers and its default finish and shade (gloss or not), handles, what it is built with (boards, finishes, edge band, hardware, from its own costing); for each unit, what it costs us: make (its cut list at market rates), delivery and fitting (Homebook's assumed rates, as a cabinet or a piece), line by line, across its sizes and finishes; and the margin policy. Homebook's designs, cut list and margin read only this (since 17 Oct 2026; its placeholder catalogue is gone) | The same export writes `OMS Alterego/oms-console/src/data/hl-catalogue.js` with each release, from `GET /api/catalogue/homebook.json` and its own unit costs; `npm run bundles` in oms-console puts it in the sandbox pages | Homebook keeps the last file; a unit with no cost there falls back to Homebook's own estimate, and a design module whose code isn't in it shows as not in the catalogue |
| SpaceCraft | Sandbox | `design.version`, `quote.version`, and for a locked version `quote.used` and `bom.version` (with the cut plan); the 2D plan of each version as a `drawing` file (`<ID> · Design vN, Option X (plan).png`); its 3D views as `render` files (the whole home and each room the quotation shows, `about.view` the room's label), which the customer app's Design tab shows | "Send to Homebook" → `POST /api/events` (`js/roster_link.js`), `POST /api/files` (`js/lock.js`) | Says "Homebook is not running" |
| Sandbox | Timeline | Customers, published quotes, actual dates, context, the sandbox day | `GET /api/quotes`, `/api/orders/:id`, `/api/context`, `/api/health` | Falls back to its mock backend |
| Timeline | Sandbox | The plan of record (`plan.set`) | "Publish to Homebook" | Publish fails (503) |
| Timeline | Customer app (Homebook) | Timeline's planner, so a home with no plan of record still gets a date for every step, worked back from the customer's move-in date (and the customer can set that date in the app, as `order.date_driver_set`) | Bundled into `/customer` at build time by `oms-console/scripts/make-customer.sh` | Not needed at runtime; the page keeps the planner it was built with |
| SpaceCraft | AEO website | Designed template homes and plan images, for the website's estimates | Paste `web/scripts/spacecraft-capture.js` into SpaceCraft's console | Not needed at runtime |
| Sandbox, SpaceCraft, SKU Creator's export | AICore | Homes, events, briefs, designs, quotes, BOMs; saved homes, plans and sample briefs; the catalogue release | `GET /api/orders`, `/api/orders/:id?full=1`, `/api/orders/:id/events`; files (`AICore/src/sources/`) | A source that can't be read logs an issue; the others still load |
| SpaceCraft | SKU Creator | A search in the Add panel that finds nothing: its words and the room kind only, never the customer or the home. SKU Creator's Next page lists them (since 17 Oct 2026) | `POST :4100/api/next/asks` from `prototype-3/js/finder.js` (v3, and v4 through its links), 1.5 s after typing stops | The search works as before; the ask is lost |
| Timeline, SpaceCraft, Sandbox | SKU Creator (Next page) | Read only, to rank what to build next: Timeline's seed quotes (lines: group, value, shutter finish and colour; never who they are for), each unit's margin check in the catalogue export, SpaceCraft's saved homes (budget-fit cuts, briefs), the sandbox's missing-part and snag events | `server/src/services/next/sources.ts`: files, and `GET /api/events/live` on the sandbox | Each source says it was not read; the others still count |
| Sandbox | Conversation Recorder | Serves the Recorder page as a story screen | Reads `Conversation Recorder/ConversationRecorder-prototype.html` | 404 "Not built yet" |
| AI Showcase | Sandbox | Journey 10 only (Ben-T-3020000010): the concierge's snag (`snag.raised`, from the customer) with the family's photo, and a photo check's photo (`photos.uploaded`, from InsitePro) with an item request (`items.requested`) for each thing missing or damaged; photos as `file.stored` | `POST /api/events`, `POST /api/files` (`AI Showcase Alterego/src/homebook.mjs`; `SHOWCASE_HOMEBOOK`, default the sandbox, refused if not on this machine) | The pages say Homebook is not running; the snag stays in the chat |
| SpaceCraft v5 | AI Showcase | The catalogue and its looks, read through v5's catalogue reader | Imports `prototype-5/server/catalogue.mjs` (`AI Showcase Alterego/src/catalogue.mjs`) | v5 need not be running |
| Design engine | AI Showcase | The copilot's brief (aicore.brief.v1) designed on the Type B3 plan, priced; the society's unit types at three tiers (`npm run predesign`) | `engine/index.mjs` in a child process (`AI Showcase Alterego/scripts/design-brief.mjs`) | The copilot says SpaceCraft stopped |

**Code that reaches into other folders. Don't move or rename these:**

- SKU Creator V3's props (`SKU Creator V3/scripts/props.mjs`, 12 Dec 2026) reads, read-only, SpaceCraft's `prototype-3/js/props3d.js`, `js/lib/three.min.js` and `data/v2/hl_catalogue.js`, SKU Creator V2's staged store pages (`.data/hlstore/catalogue/pages`) and its three.js (`node_modules/three`, the GLB exporter, also served by V3's page as its GLTFLoader), and drives the release gate's headless Chrome (`tools/release/chrome.mjs`).
- The factory planner (`Factory Alterego/src/v2.ts`, `src/server.ts`, `test/`) imports SKU Creator V2's `packages/geometry/src/index.ts` and `packages/server/src/zip.ts`, reads `packages/engine/fixtures/v1-items.json`, and runs on `SKU Creator V2/node_modules/.bin/tsx` (and its `tsx/dist/loader.mjs` for tests); its demo imports `tools/release/world.mjs` for a throwaway sandbox.
- The 3D Studio (`3D Studio Alterego/`) runs on `SKU Creator V2/node_modules` (its `node_modules` is a link to it, made by `npm run setup`; tsx and its loader for tests), imports SKU Creator V2's `packages/geometry/src/index.ts` (to propose only design types V2 has), reads V2's `.data/token` and appends to V2's `.data/3d-spend.jsonl`. Its `geometry/`, `src/build.ts`, `src/draw.ts`, `src/glb.ts`, `src/render.ts`, `src/png.ts` and `src/claude.ts` are copies of V2's, changed freely there.
- Module Analytics (`Module Analytics Alterego/src/snapshot.mjs`) reads SKU Creator V2's `.data/nucleus/preprod-2026-11-06/staging.sqlite` and `decisions.sqlite` (read-only; `MA_STAGE` points elsewhere) and borrows V2's name rule for DesignCafe twins (`lessDc`, copied from `packages/nucleus/src/families.ts`).
- Nucleus Pricing (`Nucleus Pricing Alterego/src/snapshot.mjs`) reads `Nucleus Pricing Database Dump/` (read-only; `NP_DUMP` points elsewhere), DesignCafe's Excel export in `DC_Nucleus Price dump/` (read-only, through `src/dc_read.py` in isolated Python with openpyxl; `NP_DC`; ignored by git and kept out of container images) and the names behind their ids from SKU Creator V2's `.data/nucleus/preprod-2026-11-06/staging.sqlite` (read-only, never a credential table; `NP_STAGE`).
- Catalogue Consolidation's Ask Atom (`Catalogue Consolidation Alterego/src/agent.mjs`, 1 Dec 2026) imports the Claude SDK from `SKU Creator V2/node_modules/@anthropic-ai/sdk` and reads the shared key in `~/.protos/claude.env` (never printed); its room kits draw with Module Analytics' `.data/deconstruct` parts, as the module canvas does.
- Catalogue Consolidation's room check (`Catalogue Consolidation Alterego/src/sckitchen.mjs`, 1 Dec 2026) reads SpaceCraft's `prototype-3/data/v2/hl_catalogue.js` (each unit's code, role and sizes, and `rules.kitchen`) and serves SpaceCraft's `prototype-3` read-only at `/sc/` on 127.0.0.1:5288 (never a file outside it, so never `spacecraft-claude-key.js`), its kitchens as SpaceCraft home records only that server holds (`/api/homes/atom-…`), every write SpaceCraft's page tries dropped; nothing is written to `spacecraft-homes`, plans or drawings.
- Catalogue Consolidation (`Catalogue Consolidation Alterego/src/build.mjs`) imports Module Analytics' `src/structures.mjs`, `principles.mjs`, `principles-page.mjs`, `utilisation.mjs` and `sameness.mjs` (and `src/carcass.mjs` its `families.mjs`, for the kitchen base units by carcass) and reads its `.data/` (modules, construction, utilisation; `CC_MODULES`), reads Nucleus Pricing's `.data/pricing.json` (`CC_PRICING`) and SKU Creator V2's staged `staging.sqlite` (read-only, never a credential table; `CC_STAGE`), also from `src/inputs.mjs`; `scripts/workbooks.. Its step 2 (`src/modules.mjs`, `src/atom.mjs`) and its module pricing tool (`src/prices.mjs`, which also reads the stage's finish series and the finishes each module allows) run SKU Creator V2's `packages/nucleus/src/construction.ts`, `families.ts` and `boq.ts` on `SKU Creator V2/node_modules/.bin/tsx`, reads Module Analytics' `src/construct.mjs` and `.data/principles.json`, and its server serves Module Analytics' `web/draw.js`, `.data/construction.json` and `.data/deconstruct/<id>.json` (the modules drawn in 2D and 3D) and V2's `node_modules/three/build/three.module.js`, all read-only.
- Atom Simple (`Atom Simple Alterego/`, 2 Dec 2026) reads Catalogue Consolidation read-only: its build imports Atom's `src/quotes.mjs`, `r2p.mjs`, `consumption.mjs`, `year.mjs` and `kit.mjs` as they are and reads its `.data/quotes/`, `modules-{kitchen,wardrobes,other}.json`, `inputs.json`, `consumption.json` and `modules-use/r2p-keys.json` (`ATOM_DIR`), and through those readers SKU Creator V2's staged `staging.sqlite` (listed sizes, shutter names); its server reads Atom's `.data/abc.json` and `abc-choices.json` and serves Atom's `.data/front.css`, `.data/pictures/` and `web/canvas3d.js`, Module Analytics' `.data/deconstruct/<id>.json` (`MA_PARTS`) and V2's `node_modules/three/build/three.module.js`; its `src/facades.mjs` reads V2's staged `staging.sqlite` (shutter types, finish types and series, glasses and their links; names only, never a rate, cost or margin). It writes nothing outside its own `.data/`.
- Base Unit Lab (`Base Unit Lab Alterego/`, 4 Dec 2026) reads Catalogue Consolidation's `.data/base-units-carcass.json`, `base-units-homes.json` and `year.json` (`LAB_ATOM`) at `npm run catalogue`, which runs on SKU Creator V2's tsx and imports V2's `packages/nucleus/src/families.ts` to read the front formulas from V2's staged `staging.sqlite` (read-only, `LAB_V2`, `LAB_STAGE`); its server serves V2's `node_modules/three` (three.js and its orbit controls, `LAB_THREE`); `npm run export` runs Protos' `tools/release/chrome.mjs` and Chrome. It writes nothing outside its own `.data/`.
- Restyle (`Restyle Alterego/`, 6 Dec 2026) reads SpaceCraft read-only: `prototype-3/js/room_styles.js` and `prototype-3/data/v2/hl_catalogue.js` (`npm run looks`, into its `.data/looks.json`), and serves the Showroom's `showroom/renders/<flat>/` images and the catalogue's `prototype-3/data/thumbs/` by opaque name, never any other file.
- SpaceCraft's room budgets (`SpaceCraft Alterego/engine/room-budgets.mjs`, `npm run room-budgets`, 6 Dec 2026) read Catalogue Consolidation's `.data/export/room-budget-model.json`, `home-profiles.json` and `src/allocation.mjs` (read-only; `npm run budget-split` and `scripts/home-profiles.mjs` there make them; the second was written by SpaceCraft's session beside Atom's own and reads the same quote store) into `SpaceCraft Alterego/prototype-3/data/room_budgets.js` (generated, git-ignored, left out of the deployed build and the containers: HomeLane order-value aggregates, this Mac only). `allocation.mjs` is carried as it is, so it must keep having no imports. `npm run doctor` says when SpaceCraft's copy is older than Atom's model.
- SpaceCraft's shade colours (`SpaceCraft Alterego/engine/shade-colours.mjs`, `npm run shade-colours`, 12 Dec 2026) read Catalogue Consolidation's `.data/inputs.json` (loop 1.2's shades), `.data/pictures.json` and `.data/maker-catalogues/merino/index.json` read-only, and write `prototype-3/data/shade_colours.js` (a colour from a flat swatch, and its source, for each finish library shade SKU Creator sends without one; colours only, no price or use; filled in by `js/finish_library.js`) and `prototype-3/shade-colours.html` (every known colour, and Merino's colours we have nothing close to).
- `OMS Alterego/oms-console/server/scripts/showcase.js` imports SpaceCraft's `prototype-3/js/roster_link.js` and `prototype-3/data/hl_catalogue.js`, and Timeline's `server/src/schedule/plan.js`, `server/src/roster/map.js`, `server/src/roster/context.js`, `server/data/rulebook.json`, `server/data/assumptions.default.json`. `sandbox:baseline` and `new-home.js` run it too.
- The customer app's build (`OMS Alterego/oms-console/scripts/make-customer.sh`) bundles Timeline's planner through `scripts/timeline-planner.mjs`: `server/src/schedule/plan.js` (and what it imports), `server/src/roster/map.js`, `server/src/roster/context.js`, `server/data/rulebook.json`, `server/data/assumptions.default.json`. A home with no plan of record gets every date to come from it, worked back from the customer's move-in date. Run `npm run bundles` in `oms-console` after Timeline's scheduler or default assumptions change.
- The sandbox serves `Conversation Recorder/ConversationRecorder-prototype.html`.
- `AI Showcase Alterego` reads the catalogue through SpaceCraft v5's `prototype-5/server/catalogue.mjs` at runtime; the copilot and `npm run predesign` run `SpaceCraft Alterego/engine/index.mjs` and read `prototype-3/data/hl_catalogue.js`; `npm run seed` copies journey 10's `designs.json` and studio transcript (OMS fixtures) and four renders from `prototype-3/assets/renders`.
- SpaceCraft v4's `app/` symlinks `prototype-3/assets`, `js/lib`, `test-plans` and the three generated catalogue files (`data/hl_catalogue.js`, `hl_catalogue_release.json`, `catalogue_impact.json`), so SKU Creator's releases reach v4 without SKU Creator knowing v4 exists; `serve.py` and the agent read `SpaceCraft Alterego/spacecraft-claude-key.js`.
- SpaceCraft v5's catalogue reader (`server/catalogue.mjs`) reads, and never writes, `SpaceCraft Alterego/prototype-3/data/hl_catalogue.js`, and `server/key.mjs` reads `SpaceCraft Alterego/spacecraft-claude-key.js`. Its tracing bench (`prototype-5/bench/`) runs `SpaceCraft Alterego/prototype-3/js/plantrace.js` unchanged and reads the images in `prototype-3/test-plans/`; its plan lab reads the sheets in `plan-corpus/prestige/`. Its public home flow modules (`prototype-5/server/public/`, run by v4 for visitors) run `SpaceCraft Alterego/engine/index.mjs` in a worker thread with its own empty sandbox.
- SpaceCraft v4 for visitors (`prototype-4/external/`) runs v5's public home flow modules in place (`prototype-5/server/public/plan.mjs`, `designer.mjs`, `worker.mjs`, `looks.mjs`, `view.mjs`, `layouts.mjs`, and `server/catalogue.mjs`, `server/key.mjs`), so it designs a home exactly as v5's public flow does (`worker.mjs` hands back the home as v3 saves it and each room's layouts, and takes a visitor's brief, when asked; `view.mjs` names curtains, panels and fixtures and gives pieces photo ids when asked); shows the catalogue's furniture pictures from `prototype-3/data/thumbs/` (made small, as photos with no name or code); builds its society directory from `plan-corpus/prestige/projects.json` and `plans.json` (`npm run directory`); draws each home in 3D with v3's own canvas page (`prototype-3/editor.html` and every script and file it loads, served read-only to a headless Chrome from a private loopback server) through the release gate's `tools/release/chrome.mjs`; serves v5's plan lab (`web/lab.html`, `lab.js`, `tracedplan.mjs`) on `/lab` with its own lab API over the societies; and serves v3's 3D engine files from `prototype-3/js/lib/` at `/vendor/`. Its whole-home looks are v3's living themes: `server/themes.mjs` reads `prototype-3/js/living_themes.js` and the `finish_library` in `prototype-3/data/hl_catalogue.js` (14 Nov 2026). It reads and writes the society files in `SpaceCraft Alterego/societies/`, and reads the builders' sheets in `SpaceCraft Alterego/plan-corpus/` (`prestige/`, and `uploads/images/` for sheets added on its admin page, not in git) and `plan-corpus/prestige/reading-rules.json` for Claude's first cut. Don't move or rename those.
- SKU Creator's export writes into `SpaceCraft Alterego/prototype-3/data/` (the catalogue, its release manifest and impact report, and since 17 Oct 2026 `models/` and `thumbs/` for loose furniture and `finishes/` for styles' finish images, which v4's `app/data/` links), rewrites the `data/hl_catalogue.js?v=` token in `prototype-3/editor.html`, reads `SpaceCraft Alterego/spacecraft-homes/*.json` to find homes that use a discontinued SKU, and writes `OMS Alterego/oms-console/src/data/hl-catalogue.js` (Homebook's one catalogue: every live SKU, its parts and finishes, each unit's cost and the margin policy, which Homebook's `src/data/catalogue.js` reads).
- SKU Creator's storefront (`storefront/build.mjs`) reads `SpaceCraft Alterego/prototype-3/data/hl_catalogue.js` and prices each piece's offer with `SpaceCraft Alterego/engine/quote.js` (`offerFor`, the quote engine's own maths, since 28 Oct 2026), and `storefront/serve.mjs` (and SKU Creator's server, `server/src/routes/storefront.ts`, at `/storefront/sc/`) serves the `data/models/` and `data/thumbs/` files it names from there; `storefront/shoot.mjs` imports `tools/release/chrome.mjs` for its headless Chrome.
- SKU Creator's Next page (`server/src/services/next/sources.ts`) reads `Timeline Alterego/server/data/seed/quotes/*.json`, `SpaceCraft Alterego/prototype-3/data/hl_catalogue.js` and `SpaceCraft Alterego/spacecraft-homes/*.json`; SpaceCraft's `prototype-3/js/finder.js` posts empty searches to SKU Creator's `/api/next/asks`.
- `tools/design-sync.mjs` (`npm run design-sync`) reads `SpaceCraft Alterego/spacecraft-homes/tmp-open-kitchen.json` (journey 02's home), runs `SpaceCraft Alterego/engine/index.mjs` with the canvas's own `RosterLink.fromCanvas`, `RosterLink.eventsFor`, `buildDeckHTML` and `buildQuoteHTML`, embeds `prototype-3/assets/` files in the papers, attaches SpaceCraft's summary (`js/quote_summary.js` `SCQuote.rooms()` and the decor services, or `SCQuote.overview()` if SpaceCraft has one) to each quote version as `overview`, which the customer app's quote leads with, and posts to the Homebook sandbox. It never sends an option saved with no units or no price. What it last sent is in `tools/.design-sync/`.
- The release gate (`tools/release.mjs`, `tools/release/`) runs other projects' code on throwaway copies and points it there with settings they read: OMS `scripts/make-sandbox.sh` (`PREVIEW_DIR`) and the sandbox (`ROSTER_PAGES_DIR`, its pages from that build), `tools/design-sync.mjs` (`DESIGN_SYNC_LEDGER`, `DESIGN_SYNC_STATE`), SpaceCraft's engine and `serve-spacecraft.py` (`SC_ENGINE_SCRIPTS`, `SC_LIBRARY_ROOT`), the deployed build and its catalogue test (`DEPLOY_DIST`), SKU Creator's export (`EXPORT_DRY_RUN`, `HOMEBOOK_CATALOGUE_OUT`), AICore (`AICORE_DATA`, `HOMEBOOK_URL` and its other sources). It imports OMS `src/model/derive.js`, `customer.js` and `src/data/catalogue.js`, and SpaceCraft's `js/roster_link.js`. Two release paths call it: SKU Creator's `server/src/scripts/export-spacecraft.ts` and SpaceCraft's `deploy/mac/stage.sh` run `tools/release.mjs`; don't move it.
- SpaceCraft's deployable build (`SpaceCraft Alterego/deploy`, `npm run build` there) copies `prototype-3`'s pages, `js/`, `data/` and `assets/` into its `dist/`, writes the catalogue without costs from `prototype-3/data/hl_catalogue.js` (and reads `js/materials.js` `MARGIN`), and seeds its plans from `spacecraft-plans/`; its test runs `SpaceCraft Alterego/engine` on both. A deployed page reads `window.SC_DEPLOY` (its `deploy-config.js`) in `js/claude_client.js`, `homes.js`, `lock.js` (Send for production, to the server's `/api/production`), `roster_link.js`, `journey.js`, `finder.js` and `photoreal.js`.
- SpaceCraft's live restart (`deploy/mac/stage.sh`) runs SKU Creator's `npm run lookonly:stage -w server`, which copies SKU Creator's server, core, catalogues, storefront and a look-only build of its page, SpaceCraft's `prototype-3/data/models` and `thumbs`, and a snapshot of SKU Creator's database dumped by its running server (`POST /api/lookonly/snapshot`, service token) into `~/.protos/sku-creator/live`, checks the copy for anything look only should not send, and only then swaps it in. SpaceCraft's live server (`deploy/src/lookonly.mjs`) runs that copy on 127.0.0.1:5297 and passes `/catalogue` reads to it after its own sign-in (PD, 26 Oct 2026).
- SKU Creator V2 reads, and never writes, `SpaceCraft Alterego/prototype-3/data/hl_catalogue.js` (its server's `?catalogue=v2` patch takes each unit's room, group and role, and shade colours, from the release), and its phase 3 exit test drives SpaceCraft with the release gate's `tools/release/chrome.mjs`. SpaceCraft's `editor.html` has one line that, only with `?catalogue=v2` on this Mac, loads V2's `/spacecraft/patch.js` from :4192 (its script tag is split in the string so `ahead.mjs`, the deploy build and the doctor never list it).
- SKU Creator V2's `npm run nucleus:stage` reads, and never writes, the Nucleus dumps in Protos's root (`Nucleus Config Database Dump/`, `Nucleus Pricing Database Dump/`, ignored by git); move them with `V2_NUCLEUS_CONFIG` and `V2_NUCLEUS_PRICES`.
- The test IDs are written twice by hand, in `OMS Alterego/oms-console/src/data/testset.js` and `SpaceCraft Alterego/prototype-3/data/roster_ids.js`. Change both together.
- The website's `scripts/spacecraft-plans.mjs` reads three confirmed plans from `SpaceCraft Alterego/spacecraft-plans/` (Type B3, the traced open-kitchen plan, Lakeside) and their images in `prototype-3/test-plans/`, for "See your home in 3D". It only reads; re-run it after those plans change.
- The website's `scripts/homelane-studios.mjs` and `scripts/designcafe-studios.mjs` read the saved crawls in `AEO Web Alterego/content-engine/data/` (through `content-engine/lib.mjs`). `AEO Web Alterego/web-dc/` (DesignCafe's dev server root) imports `web/astro.config.mjs` and links `web/package.json` and `web/node_modules`.

---

## Ports

| Port | What | Project | Started by |
|---|---|---|---|
| 4100 | SKU Creator API | SKU Creator | `npm run dev` (with the web app) |
| 4191 | SKU Creator V2, phase 0: v1's own server code run on a copy of v1 (never v1's database), to measure it (4190 is on fetch's blocked list) | SKU Creator V2 | `npm run phase0:clone` in `SKU Creator V2/` |
| 4192 | SKU Creator V2's server: it holds V2's store; its screens (a person signed in, under their role) and the write API (token), the feed, snapshots, the engine bundle, shade textures and SpaceCraft's `?catalogue=v2` patch; 127.0.0.1 only | SKU Creator V2 | `npm run serve:pg` in `SKU Creator V2/` (on its Postgres, since 7 Nov 2026; `npm run serve` on the PGlite folder) |
| 4196 | SKU Creator V2's Postgres 17, run from V2's own folder (embedded-postgres), its data in `.data/pg`: V2's store since 7 Nov 2026 (PD); 127.0.0.1 only | SKU Creator V2 | `npm run pg` in `SKU Creator V2/` |
| 5173 | Homebook console, hot reload | OMS | `npm run dev` in `oms-console/` |
| 5180 | Homebook dev ledger, the 1,300-home book (only Homebook's own console in dev mode and OMS scripts use it now) | OMS | `npm run ledger` in `oms-console/` |
| 5190 | Timeline API (and the full app under `npm start`) | Timeline | `npm run dev` |
| 5191 | Timeline web app | Timeline | `npm run dev` |
| 5195 | SKU Creator web app | SKU Creator | `npm run dev` |
| 5199 | SpaceCraft (app, key file, homes and plans API) | SpaceCraft | `python3 serve-spacecraft.py` |
| 5210 | SpaceCraft v4: the fork of v3 (its own library in `prototype-4/.data/library/`) | SpaceCraft | `python3 serve.py` in `prototype-4/` |
| 5211 | SpaceCraft v4's first standalone agent, superseded by agent mode on 5210 (sessions in `prototype-4/.data/agent-sessions/`) | SpaceCraft | `node server/server.mjs` in `prototype-4/agent/` |
| 5212 | SpaceCraft v4 for visitors: societies and their layouts, the home designed and drawn in 3D by v3, talk with Claude (`/`, `/api/societies`, `/api/home/*`); `/admin`, `/lab` and `/api/admin/*` for this Mac (`SC4X_PUBLIC=1` turns them off); stores the society files, its 3D scenes in the system's temporary folder (`sc4x-scenes`) its tokens' secret and visitors' asks for a society (a count) in `~/.protos/spacecraft-visitors/`; `npm run public` there serves the visitor half only; each society and home has its own address (`/aspen-greens/b1`); its headless Chrome is served v3 on a spare loopback port | SpaceCraft | `node server/server.mjs` in `prototype-4/external/` (`npm install` there first) |
| 5214 | SpaceCraft Showroom: a flat's rooms, each in a few finished looks, as pictures made ahead in Blender (`/`, `/api/flats`, `/renders/*`); keeps nothing | SpaceCraft | `node serve.mjs` in `showroom/` (`node make/make.mjs <flat>` makes the pictures) |
| 5220 | SpaceCraft v5 plan lab (`/lab`, `/api/lab/*`): builders' sheets traced and corrected; its kitchen widget and public home page were removed on 15 Nov 2026 | SpaceCraft | `node server/server.mjs` in `prototype-5/` |
| 5230 | Customer 360: the screens and API (`/`, `/api/*`, `/flow` for the flow diagrams) | Customer 360 | `npm start` in `Customer 360 Alterego/` |
| 5250 | AI showcase: five showcases of AI doing the work | AI Showcase | `npm start` in `AI Showcase Alterego/` |
| 5260 | The catalogue storefront on its own (internal prototype): every live SKU by group, type and family, with its photo in a room, its 3D, its offer price, its text card and why it costs what it does. Since 22 Oct 2026 it is also SKU Creator's Storefront tab (http://localhost:5195/shop, served at `/storefront/` by SKU Creator's server), so it needs no server of its own | SKU Creator | `npm run storefront:serve` in `SKU Creator Alterego/` (optional; `npm run storefront` builds it, or Rebuild on the Storefront tab) |
| 5270 | Factory planner: the day's plan, board stock, factories and machines, rules, batches and their machine files, the push to Homebook | Factory | `npm start` in `Factory Alterego/` |
| 5285 | 3D Studio: V2's items in 3D in each look (V2's own, the studio's, dressed real), their checks and photos, Claude runs | 3D Studio | `npm start` in `3D Studio Alterego/` |
| 5293 | SKU Creator V3: each live loop's unit in 3D at any configuration, its tests and the modules it covers | SKU Creator V3 | `npm start` in `SKU Creator V3/` |
| 5294 | SpaceCraft's agents: the design review agent's page (pick a saved home, review it by code and by eye, accept or dismiss findings, acknowledge or put down rules), Claude on `~/.protos/claude.env`; this Mac only | SpaceCraft | `npm start` in `SpaceCraft Alterego/agents/` |
| 5286 | Module Analytics: the Nucleus dump's modules, HomeLane against DesignCafe, text only | Module Analytics | `npm start` in `Module Analytics Alterego/` |
| 5287 | Nucleus Pricing: the Nucleus pricing dump (price versions, input prices, markups), this Mac only | Nucleus Pricing | `npm start` in `Nucleus Pricing Alterego/` |
| 5288 | Catalogue Consolidation: keep or discontinue, and why, across materials and modules; this Mac only | Catalogue Consolidation | `npm start` in `Catalogue Consolidation Alterego/` |
| 5289 | Atom Simple: last year's utilisation, the catalogue with the team's A, B or none, structures with every facade, modules in 3D; this Mac only | Atom Simple | `npm start` in `Atom Simple Alterego/` |
| 5290 | Base Unit Lab: the standard kitchen base unit in 3D, its fronts, holes and cuts, and whether one box and its rules make them all; this Mac only | Base Unit Lab | `npm start` in `Base Unit Lab Alterego/` |
| 5291 | Restyle's API: style packs, restyle jobs, result images and catalogue thumbnails by opaque name (`/api/*`); uploads and results in `Restyle Alterego/.data/`, deleted after a day | Restyle | `npm start` in `Restyle Alterego/` |
| 5292 | Restyle's web app (Next.js), `/api` passed to :5291 | Restyle | `npm run web` in `Restyle Alterego/` |
| 5296 | SpaceCraft for HomeLane, served from this Mac (sign-in on): listens on 127.0.0.1 only, reached by colleagues through Tailscale Funnel | SpaceCraft | `npm run mac:start`, or the login item (`npm run mac:install`), in `SpaceCraft Alterego/deploy/` |
| 5297 | SKU Creator, look only, for `/catalogue` on SpaceCraft's live address (PD, 26 Oct 2026): run by SpaceCraft's live server from `~/.protos/sku-creator/live`, 127.0.0.1 only, reads only | SKU Creator (run by SpaceCraft) | `npm run mac:restart` in `SpaceCraft Alterego/deploy/` stages and starts it |
| 5298 | SpaceCraft's deployable build, tried on this Mac only (sign-in off, its own `.data/`) | SpaceCraft | `npm run try` in `SpaceCraft Alterego/deploy/` |
| 5299 | SKU Creator, look only, tried on this Mac (`SKU_LOOK_ONLY=1` on a staged copy), shown at `/catalogue` by `npm run try` with `CATALOGUE_URL=http://127.0.0.1:5299` | SKU Creator | `npm run lookonly:stage -w server -- <folder>`, then its server with the look-only settings (SKU Creator README) |
| 5201 | AEO website. Binds `localhost` (IPv6) only: `127.0.0.1:5201` doesn't answer | AEO Web | `npm run dev` in `web/` |
| 5202 | AEO website built for DesignCafe (same code, `BRAND=designcafe`); no Homebook hand-off | AEO Web | `npm run dev:dc` in `web/` |
| 5280 | Homebook sandbox ledger, launcher at `/`, plus `/roster`, `/insitepro`, `/vendor` (HomeLane Partner, the vendor app), `/siteflow` (one home's site work with both phones side by side), `/customer`, `/recorder` | OMS | `npm run sandbox` in `oms-console/server/` |
| 8767 | Homebook single-file previews | OMS | `python3 -m http.server 8767` in `oms-console/preview/` |
| 8770 | Ask proxy (Claude for Homebook's Ask view) | OMS | `bash scripts/demo.sh` in `oms-console/` |
| 4173 | `vite preview` in any Vite project | several | |

`.claude/launch.json` holds attach-only entries for the in-app browser (`timeline` 5191, `sku-creator` 5195, `storefront` 5260, `factory` 5270, `spacecraft` 5199, `spacecraft-v4` 5210, `spacecraft-v4-agent` 5211, `spacecraft-v4-external` 5212, `showroom` 5214, `spacecraft-v5` 5220 (the plan lab), `spacecraft-deploy` 5298, `aeo-web` 5201, `aeo-web-dc` 5202, `roster-ledger` 5180, `roster-sandbox` 5280, `ai-showcase` 5250, `sku-creator-v2` 4192, `restyle` 5292). They open a URL; they don't start anything. Ports 5000 and 7000 are taken by macOS (AirPlay), not by Protos.

---

## Starting things

**The quickest way is `npm run up` from `Protos/`** (see "Working across the whole folder"). Whichever way you start them, **start servers from a terminal tab.** macOS blocks the app's preview launcher from reading `~/Downloads`, so servers started that way fail. Start the server in a terminal, then attach with the `launch.json` entry.

### One app on its own

| App | From | Commands |
|---|---|---|
| SpaceCraft | `SpaceCraft Alterego/` | `python3 serve-spacecraft.py` |
| SKU Creator | `SKU Creator Alterego/` | `npm install` once, then `npm run dev` |
| Timeline | `Timeline Alterego/` | `npm run setup` once, then `npm run dev` |
| AEO website | `AEO Web Alterego/web/` | `npm install` once, then `npm run dev` (DesignCafe: `npm run dev:dc`) |
| Homebook sandbox ledger | `OMS Alterego/oms-console/server/` | `npm install` here and in `oms-console/` once, then `npm run sandbox` (the first time, also `npm run sandbox:baseline`) |

### Everything together (the sandbox story)

1. In `OMS Alterego/oms-console/`: `npm run bundles` (the sandbox's Homebook, InsitePro and customer pages 404 without it).
2. In `OMS Alterego/oms-console/server/`: `npm run sandbox`. The first time, also `npm run sandbox:baseline`: it seeds journeys 2–4, adopts context v1 and saves the `baseline` save point. Journey 1 starts live on the website.
3. Start the website, SpaceCraft, Timeline and SKU Creator as above.
4. Open http://127.0.0.1:5280. The launcher has six screens, the story panel, the event feed, the clock and save points.
5. Walk it: confirm a phone number on the website (code 1234) → the next free test home appears in Homebook and SpaceCraft → design it in SpaceCraft and Send to Homebook → Timeline shows the quote and plans it on the sandbox's day → publish the plan once the home has booked.
6. Restore `baseline` to start over. Every connected page reloads.

After a save-point restore, the next website lead can get a test ID that SpaceCraft has already saved a home under (`spacecraft-homes/roster-ben-t-…`). Delete those test homes when you restore.

### In containers

Each product can also run in its own container, on this Mac (PD, 21 Nov 2026; Docker is Colima here, every image builds and every product but SKU Creator v1 has run). The container files alone, without the products' code, are also on GitHub (PD, 22 Nov 2026: the private repo a private GitHub repo, merged into its `main`). The setup is in [containers/README.md](containers/README.md): one Dockerfile per product, `containers/compose.yaml`, and `.dockerignore`, which keeps keys and real customer data out of every image. The apps stay unchanged on 127.0.0.1 and share a gateway's network, and ports are published on 127.0.0.1 only. Keys are mounted read-only at run time, and runtime data lives in volumes. `npm run containers -- check` needs no Docker; `build`, `up <profile>` and `down` do. Nothing is pushed anywhere.

### Refreshing data between projects

- **HomeLane catalogue in SpaceCraft:** SKU Creator's server pushes a new release by itself when the live catalogue changes (Sync now on its Live catalogue page pushes at once; `npm run export:spacecraft -w server` by hand also works). Never hand-edit `hl_catalogue.js` or Homebook's `src/data/hl-catalogue.js`; after a release, `npm run bundles` in `OMS Alterego/oms-console` puts the new catalogue in the sandbox pages.
- **Website estimates from SpaceCraft:** see "Refreshing the SpaceCraft estimates" in the [AEO README](AEO%20Web%20Alterego/README.md). It writes sample homes into SpaceCraft's library, so clean up after.
- **Homebook console's offline snapshot:** with the ledger running, `node scripts/snapshot.js` in `oms-console/server/`, then `npm run bundles`.

---

## Where the data lives

| Data | Where | Written by | Sensitive? | Safe to delete? |
|---|---|---|---|---|
| SKUs, versions, evidence, chats, module library | `SKU Creator Alterego/server/.data/pglite` (122 MB) | SKU Creator | Internal | **No.** Only copy. `db:reset` wipes it and the uploads, and breaks the catalogue manifests, which point at its record IDs |
| SKU uploads, thumbnails, reference PDFs | `SKU Creator Alterego/server/storage` (13 MB) | SKU Creator | Internal | No (the database points here) |
| SKU Creator, look only: a copy of its server, core and page, a snapshot of its database, the live SKUs' pictures | `~/.protos/sku-creator/live` (about 700 MB, mostly packages and models), logs in `~/.protos/sku-creator/logs` | `npm run lookonly:stage -w server` (each live restart) | Prices, no costs sent (the snapshot itself holds what the database holds) | Yes: the next live restart stages it again; `/catalogue` is down until then |
| Catalogue manifests and price evidence | `SKU Creator Alterego/catalogues/` | Hand + scripts | Prices | No |
| HomeLane catalogue for SpaceCraft | `SpaceCraft Alterego/prototype-3/data/hl_catalogue.js` (9 MB) | SKU Creator export | Prices | Regenerable (SKU Creator running) |
| Homebook's catalogue (every live SKU, its parts, each unit's cost) | `OMS Alterego/oms-console/src/data/hl-catalogue.js` (280 KB) | SKU Creator export | **Costs** | Regenerable (SKU Creator running); Homebook won't build without it |
| Homes designed in SpaceCraft | `SpaceCraft Alterego/spacecraft-homes/` | SpaceCraft autosave | **Customer details** | Only test homes |
| Confirmed floor plans and what they learnt | `SpaceCraft Alterego/spacecraft-plans/` | SpaceCraft | Society, city | Only test records; reset `learned` after tests |
| The test plans the admins keep (verified or not, briefs, checks) | `SpaceCraft Alterego/spacecraft-testplans/`; deployed: `DATA_DIR/testplans` | SpaceCraft (`js/test_plans.js`) | None | Admins only on the deployed build |
| 2D drawings and site measurements | `SpaceCraft Alterego/spacecraft-drawings/` | SpaceCraft (`drawings.html`) | Customer ID, home name | Only test records; goes with its home |
| TV wall library | `SpaceCraft Alterego/spacecraft-tvwalls/` | SpaceCraft (`tvwall.html`, the canvas's TV wall picker) | The name of who made each wall | Not in git; shared with everyone who uses SpaceCraft on this Mac |
| Homebook sandbox + save points (what every app uses) | `OMS Alterego/oms-console/server/data/sandbox/` (39 MB) | Ledger | Synthetic, except full phone numbers from website tests | Rebuild with `npm run sandbox:baseline -- --reset` |
| Homebook dev ledger | `OMS Alterego/oms-console/server/data/pg` (39 MB) | Ledger | Synthetic | To reset only (see OMS README) |
| Timeline seed quotes | `Timeline Alterego/server/data/seed/quotes/` | `npm run setup` from real PDFs | **Real customer and staff names** | Only if the PDFs are there to re-seed |
| Timeline saved plans, edited assumptions | `Timeline Alterego/server/data/plans.json`, `assumptions.local.json` | Timeline | May hold names | Yes |
| Website facts, pages, rules, PD decisions | `AEO Web Alterego/web/src/content/`, `src/lib/rules/`, `src/server/internal/` | Hand + `/internal` approvals | Public facts; decisions are PD's | No |
| Website gated prices | `AEO Web Alterego/web/src/server/gated/` | Estimates script (SpaceCraft's design engine) | **Prices** | Regenerable: `node scripts/spacecraft-estimates.mjs` |
| Website test leads and events | `AEO Web Alterego/web/.data/` (DesignCafe: `.data-dc/`) | Website | Last 4 phone digits | Yes |
| Crawls of homelane.com and designcafe.com, and their search database (`content.db`) | `AEO Web Alterego/content-engine/data/` (≈1.1 GB) | `npm run all` in `content-engine/` | Public pages only | Yes (re-crawl about 35 min; `npm run build` alone rebuilds from the saved crawl) |
| Context packs for writing pages | `AEO Web Alterego/content-engine/packs/` (2.4 MB, tracked) | `npm run packs` in `content-engine/` | Public pages only | Yes |
| AICore store (a copy of everything above it reads) | `AICore/.data/aicore` | `npm run rebuild` / `ingest` in `AICore/` | Prices, costs, synthetic customers; no phone numbers or emails | Yes: `npm run rebuild` makes it again |

---

## Secrets and personal data

Never print, commit, zip or share these.

| File | What | Notes |
|---|---|---|
| `SpaceCraft Alterego/spacecraft-claude-key.js` | Anthropic key for SpaceCraft's design chat and plan reading | Served at `:5199/spacecraft-claude-key.js` while SpaceCraft runs |
| `SKU Creator Alterego/server/.env` | Anthropic key for SKU Creator's AI | Template: `server/.env.example` |
| `~/.homevista-oms/proxy.env` (outside Protos) | Key for Homebook's Ask proxy | Looks like the placeholder line; Ask may have no working key |
| `AEO Web Alterego/web/src/server/gate.ts` | Prototype fallback for `GATE_SECRET` | Set `GATE_SECRET` for anything beyond local use |

Real names lived in Timeline's seed quotes and SpaceCraft's saved homes; neither is in this public copy. Homebook's test set is nameless by design (`Ben-T-…`).

---

## Outside this folder

| Path | Used by |
|---|---|
| `~/Downloads/HLCatalog/` (Nucleus dump) | SKU Creator's module library (first start, `check:modules`) |
| `~/Downloads/HLCatalog/.../4. All Finishes-Colors - Carcass & Shutters/` (Core Finish Sheet and HomeLane's finish images) | SKU Creator's `npm run add:core-finishes -w server`, the Core finish board |
| `~/Downloads/homelane-catalogue-kb/` | SKU Creator's catalogue references and vocabulary. `~/Downloads/CLAUDE.md` describes this knowledge base, not Protos |
| `~/Downloads/Homelane Quote Samples/` | Timeline's `npm run setup` and parser tests |
| `~/.homevista-oms/proxy.env` | Homebook's Ask proxy |

---

## Words used across projects

| Word | Meaning |
|---|---|
| Alterego | A working prototype of a HomeLane system or journey |
| Homebook | The order-management product in OMS Alterego: OrderWise core + ledger + features |
| OrderWise | HomeLane's live OMS. Only stubbed here |
| Ledger | Homebook's append-only event store. The sandbox on :5280 is the one every app uses; the dev ledger on :5180 holds the 1,300-home book |
| Sandbox / save point | The story copy of the ledger; a named snapshot you can restore |
| Context | What Homebook has learnt, adopted as numbered versions |
| Test set | Four nameless journeys, `Ben-T-3020000001` to `…004` (1 BHK to 3 BHK, Essential to Luxury) |
| Customer ID | The ID on a HomeLane quote, e.g. `Ben-T-3020000099`. It is **not** the lead ID; several quote versions share it |
| Nucleus / Valence | SKU Creator's two catalogue lines: made-to-measure (parametric, hosted, surface) / ready-made (fixed) |
| Maker-checker | SKU Creator's approval: a system checklist, then the Category team |
| CID / PID | HomeLane's product drawings and specs; the source for sizes and cut lists |
| All-Set-Go / R2P | Design sign-off before production starts |
| Grade | SpaceCraft material grade: Pre-lam, Standard, Premium, Signature |
| Tier | **Three meanings.** Website price tier (Essential, Comfort, Luxury; Pre-lam → Essential, Standard and Premium → Comfort, Signature → Luxury). Timeline delivery tier (A 45 days, B 45+10, C estimated). Homebook test homes use the website tiers |
| Persona | **Two meanings.** In Homebook: a staff role's view (order desk, PM, city head…). On the website and in SpaceCraft: a customer type (saver, analyst, visionary, sprinter) |
| AEO + GEO ("AU") | Answer and generative engine optimisation: pages AI assistants can read and cite. "AU" means this, not Australia |
| SCPro / SpaceCraft Pro | The designer tool and its assistant |
| InsitePro | Homebook's phone app for project managers and field roles |

---

## Generated files and clutter

Measured 15 Nov 2026: Protos is about 14 GB on disk, and git tracks about 400 MB of it. Most of the rest is runtime stores, model weights, crawls and installs, all ignored and regenerable or local by design.

| What | Size | Safe to delete? |
|---|---|---|
| `node_modules/` across the projects | about 2 GB | Yes (`npm install`) |
| SKU Creator V2 `.data/` (Postgres, backups, models, media) and v1 `server/.data/` store backups | about 4.6 GB | Backups: keep the newest few; the stores: no |
| SpaceCraft v5 `bench/.ml` (venv, model weights) and `bench/latest/` (trace output) | about 1.6 GB | No: the plan lab's bench needs them (PD, 15 Nov 2026) |
| `tools/.release/`, `tools/.journeys/` | about 380 MB | Yes (release gate and journey runtime output) |
| Build output: AEO `web/dist` (13 MB), OMS `preview/` (11 MB), OMS `dist/` and `.ssr/` | ≈30 MB | Yes (rebuild) |
| AEO `content-engine/data/` (site crawls in `raw/`, the search database `content.db`) | ≈1.1 GB | Yes (`content.db`: `npm run db`; the rest: re-crawl) |
| Unreferenced SpaceCraft assets (`prototype-3/assets/models/`, concept PNGs, `renders/`, `test-plans/traced/`) | ≈10 MB | Probably; check first |
| `.DS_Store` files | small | Yes |

The cleanup of 15 Nov 2026 removed the merged Claude worktrees, stray scratch and backup files, and logs. It also removed AEO's duplicate `Photos/`.

---

## Known issues across projects

Found while indexing on 10 Oct 2026. Project-specific doc drift is listed in each project README.

Still open:
1. **The capture bridge only accepts `localhost:5199`.** The sandbox launcher opens SpaceCraft at `127.0.0.1:5199`. Browsers treat those as different origins, so a capture run from that tab is refused (`web/src/pages/api/internal/spacecraft-import.ts` matches the origin exactly).
2. **The Recorder doesn't talk to the ledger yet,** so it can't find website leads and its sessions don't reach Homebook.
3. **Open doors on localhost.** The ledgers accept events from any page (open CORS, no auth), and SpaceCraft serves its key file without an origin check. Fine for a localhost prototype; not for anything shared.
4. ~~The story test covers SpaceCraft through its own Homebook code, not its screens.~~ Since 21 Oct 2026 the release gate's browser run designs, locks and sends a home in SpaceCraft v3's screens and checks the customer app shows it (`npm run release -- --only pages,browser`).

Fixed on 10 Oct 2026:
- Every app uses the Homebook sandbox ledger (:5280) by default. SpaceCraft and Timeline moved from the dev ledger; Timeline plans Homebook homes on the sandbox's day.
- The Recorder's demo code is 1234, like the website and the sandbox (was 2468).
- Protos is a local git repo with a pre-commit guard, and the five root commands exist (see "Working across the whole folder"). The story test's first run caught a break: a `"type": "module"` in the new root `package.json` stopped SpaceCraft's `roster_link.js` loading in Node. It was removed, and `npm run doctor` now checks for it.
- HomeOS's dev server moved from 5180 to 5185, so it no longer clashes with the Homebook dev ledger.
- AEO's `npm run verify` and `npm run journeys` pass again (`engine.ts` now imports `./clock.ts`).
- SpaceCraft's and Timeline's "Homebook isn't running" messages name `npm run sandbox` (SpaceCraft's said `npm run server`).
- The sandbox's "Not built yet" page names `npm run bundles` (was `npm run sandbox:build`). It shows after the sandbox's next restart.

---

## Folder layout

```
Protos/
├── README.md                  this index
├── CLAUDE.md                  working rules for Claude sessions in this folder
├── SPECS.html                 overview of every project's product spec (npm run specs)
├── ER.html                    every store's data model in one page (npm run er)
├── package.json               the root commands: up, status, doctor, test:all, test:story, journey, specs, er, docs, release, containers, test
├── tools/                     those commands (lib.mjs = the app registry), release/ (the release gate), spec/ (spec template),
│                              journeys/, git-hooks/pre-commit, docs.mjs (npm run docs); .logs/, .release/, .journeys/ ignored
├── docs/                      cross-project documents; docs/products/ (the product index and how Protos is tested, generated);
│                              PUBLIC.md (what this public copy leaves out)
├── .gitignore                 what the local repo leaves out: installs, builds, runtime stores, keys, customer data
├── .dockerignore              what the container builds leave out: the same, plus heavy regenerable files
├── containers/                one Dockerfile per product, compose.yaml and the gateway (npm run containers; README there)
├── .claude/launch.json        attach-only browser entries (see Ports)
├── AEO Web Alterego/          AI-citable HomeLane and DesignCafe website (Astro): PLAN.md, PLAN-2.md, web/, web-dc/, content-engine/
├── AI Showcase Alterego/      AI that does the work: concierge, studio copilot, photo checks, society pre-design (:5250)
├── AICore/                    one read-only store across the apps (PGlite in .data/, ignored), its pipeline and Ask
├── Customer 360 Alterego/     conversations, memory and persona by role, with an Ask over what you may see (:5230); stands alone
├── CRO Experiments/           dormant CRO research + homepage prototype (ai-cro/)
├── Conversation Recorder/     sales-champ recorder demo (one HTML file)
├── Factory Alterego/          factory planner: the day's plan, saw and drilling files, BOM back to Homebook (:5270)
├── 3D Studio Alterego/        V2's items in 3D made more real: its own geometry copy, dressed beds, Claude to photos (:5285)
├── Module Analytics Alterego/  the Nucleus dump's modules, HomeLane against DesignCafe, in text and numbers (:5286)
├── Nucleus Pricing Alterego/  the Nucleus pricing dump: price versions, input prices, markups (:5287, this Mac only)
├── Catalogue Consolidation Alterego/  the consolidation artifact click-through: keep, merge, close, discontinue and why (:5288, this Mac only)
├── Atom Simple Alterego/      a simpler Atom: utilisation, the catalogue and the team's choices, structures and facades in 3D (:5289, this Mac only)
├── Base Unit Lab Alterego/    the standard kitchen base unit in 3D, its fronts and drilling, and whether one box makes them all (:5290, this Mac only)
├── Restyle Alterego/         a photo of your room restyled in a HomeLane look, with pieces like it from the catalogue (web :5292, API :5291)
├── OMS Alterego/              Homebook: design docs, sandbox-plan/, oms-console/ (console + ledger server), customer-app/
├── SKU Creator Alterego/      SKU Creator v1: packages/core, server/, web/, db/, catalogues/, storefront/
├── SKU Creator V2/            SKU Creator V2: packages/ (store, server, web, geometry, agents, nucleus, sap), phase0..6/, docs/
├── SpaceCraft Alterego/       design system: engine/, prototype-3 (v3), prototype-4 (v4, v4 for visitors), prototype-5 (plan lab),
│                              deploy/, societies/, plan-corpus/, homes + plans libraries
├── Timeline Alterego/         move-in planner: server/, web/, scripts/
├── Nucleus Config Database Dump/, Nucleus Pricing Database Dump/   HomeLane preprod dumps (ignored: never in git)
└── HomelaneStore-production/  the HomeLane Store's Magento code, reviewed only (ignored: holds the store's credentials)
```

Every product folder has `docs/product/`: a one-pager with the business case, a PRD per version with epics and stories (both written by hand), and its data model, tests, agent evals and commits (generated by `npm run docs`). The index is [docs/products/README.md](docs/products/README.md).
