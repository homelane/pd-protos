# SKU Creator V2

The second version of the SKU and module creator and configurator: **one catalogue, run by agents and people, priced by one engine**. It is PD's prototype, not a HomeLane system. HomeLane's Nucleus, Valence and Asset Platform are its reference for how catalogue and pricing work today.

Product documents: [docs/product/](docs/product/) holds the one-pager (with the business case), the PRD with epics and stories, the data model, every test and agent eval, and the commits.

**It never touches v1** (PD, 4 Nov 2026: "don't touch V1 at all. Make a separate folder for V2"). `SKU Creator Alterego/` is read only through a copy:
- v1's own read-only snapshot endpoint makes the copy;
- v1's own server code runs against it on :4191, with catalogue sync to SpaceCraft and Homebook asks turned off.

Nothing here writes to v1's folder, database, uploads, SpaceCraft or Homebook.

## What's here

```
docs/
  v2-catalogue-and-pricing.md   the spec: goals (5 minutes to live, one catalogue), layers, pricing, price versions, agents
  v2-architecture.md            how it is built: components, data model, engine, publishing, agents, screens, phases
  nucleus-today/                how HomeLane works today, from its own documents and handover recordings
  nucleus-ingest.md             taking Nucleus into V2: PD's decisions (6 Nov 2026), the rules that decide every error, stages
  sap-ingest.md                 SAP's extracts into V2 by rule (8 Nov 2026)
  3d-platform.md                the 3D platform: one way in and out, the 3D status, the routes, uploaded models (section 11)
  construction-system.md        a brief for SKU Creator V3 (8 Dec 2026): every module as a box and its fittings, built by
                                agents from one rulebook; its research in construction-research/. Nothing in V2 is built from it
  product/                      the one-pager, the PRD, and the generated data model, tests, evals and changelog
packages/
  geometry/                     v2's own copy of v1's core at 0257a92 (generators, cut list, drilling, costing, rules); ORIGIN.md
  engine/                       configure, quantities, price versions, pricing, selling rates, locks; tests and fixtures
  store/                        cost and policy rows, price versions (New, Latest, Old), the version check, publish and
                                snapshots, items and their publication, the item check, proposals, the outbox and
                                consumers' cursors, masters as rows, rule tiers, undo, the change log, roles and people
                                (access.ts) and master requests (PGlite); tests
  server/                       the one process holding the store, 127.0.0.1:4192: the screens and their API (a person
                                signed in, checked against their role, or a script with the token in .data/token), the
                                feed, snapshots, the bundle, textures, SpaceCraft's patch (?catalogue=v2); tests
  web/                          the screens (React 18, built with esbuild into web/dist): a sign-in, then Home, the
                                Catalogue, Items, the Configurator, Drawings, Create, Analytics, Projects, Check-in,
                                Accessories, Masters, Looks, Costs, Policy, Discounts, Cities and brands, 3D models,
                                Trials, Rules (with Finishes, the old Offers), Versions, Approvals, Activity, Agents,
                                Admin, each shown as the member's role allows; the chat and Ask V2 beside every screen
  nucleus/                      Nucleus's dumps read into a staging store (credentials never loaded, prices for the Latest
                                version only), and the ingest's rules with the sizing they decide; tests
  agents/                       the agent runtime (runs, steps, spend caps and the ledger), the Engineer, the Librarian,
                                the Offers agent, the module agent, the Checker's review, Create and Ask (Claude with
                                V2's own key, ~/.protos/sku-creator-v2.env); tests
  sap/                          SAP's extracts staged and planned by rule (bank and identity columns never loaded); tests
data/
  costs/                        HomeLane's raw-material price list (hl-rm-2026-02), as PD shared it
  sap/                          what V2 is told about SAP: config.json (the reference plant, which price: PD's) and crosswalk.json (each SAP code a person agreed prices a V2 cost)
  versions/                     each published price version written down: record, check, policy, card rates
.data/store                     v2's own store (ignored by git; made again by phase2:seed, phase2:apply-hl, phase4:masters)
.data/media                     shade textures, copied from the copy of v1 by phase4:masters (ignored by git)
.data/models                    the 3D platform's kept models, a GLB and four thumbnails each, by hash; made again from the
                                items, never edited (docs/3d-platform.md; ignored by git; V2_MODELS=off switches it off)
.data/nucleus/<dump>/           a Nucleus dump staged (staging.sqlite, manifest.json) and the rules' decisions on it
                                (decisions.sqlite, .md, .json); ignored by git, made again by nucleus:stage and nucleus:rules
.data/sap/drop                 an SAP extract dropped as files (CSV or tab-separated); .data/sap/sap-<date>/ its stage (stage.sqlite, manifest.json)
                                and its plan (plan.md, materials.csv, cases.csv, matches.csv, keys.json); ignored by git
sap/scripts, sizes/scripts      SAP in (docs/sap-ingest.md) and sizes in 5 mm steps (npm run sizes:steps)
hlstore/scripts                 the HomeLane Store's catalogue, prices, photos and looks into V2
designs/                        3D for fixed items: scripts (fixed, sofas, fabrics, photo-3d on Claude, trials, render) and
                                beds-real/ (three real beds at high detail, 16 Nov 2026)
tools/spacecraft-export.ts      SpaceCraft's whole catalogue from V2 (npm run spacecraft:export)
exports/                        3D passes and exports kept for review
phase0/                         v1 measured on a copy (done 4 Nov 2026)
  RESULTS.md                    the numbers and what they set for v2
  scripts/                      snapshot.ts, clone-up.sh, bench-engine.ts, time-create.ts
  results/                      the measured outputs (small, tracked)
  work/                         the copy, logs, export (ignored by git, about 700 MB, made again by the scripts)
phase1/                         the engine against Nucleus and v1 (done 4 Nov 2026): RESULTS.md, scripts/, results/
phase2/                         the price version (done 4 Nov 2026): RESULTS.md, hl-costs.md, scripts/, results/
phase3/                         item publish and the feed (exit test passed 4 Nov 2026): RESULTS.md, scripts/, results/
phase4/                         the screens (exit test passed 4 Nov 2026): RESULTS.md, scripts/, results/ (screens/)
phase5/                         the agents (built 4 Nov 2026): RESULTS.md, cases.json (the 10 real cases), scripts/, results/
phase6/                         rules out of code, families, factory outputs (built 5 Nov 2026): RESULTS.md, scripts/, results/
nucleus/                        the Nucleus ingest (from 6 Nov 2026): RESULTS.md, scripts/
tools/continuous.ts             one round of continuous testing: every phase's test, then the real store's invariants on a copy
continuous/                     each round's results (last.json)
dist/                           the engine as one file and its cost-free snapshot (made by npm run phase1:bundle; not in git)
```

## Phases

The phases and their exit tests are in `docs/v2-architecture.md`.

| | Phase | State |
|---|---|---|
| 0 | Measure v1 on a copy | Done: `phase0/RESULTS.md` |
| 1 | The engine: `configure`, quantities and rates apart, selling rates, one bundle; B1S matched line by line | Done: `phase1/RESULTS.md` |
| 2 | The price version: costs by city and date, policy layers, New, Latest and Old, locks; HomeLane's costs are Latest (PD, 4 Nov 2026) | Done: `phase2/RESULTS.md` |
| 3 | Item publish and the feed; SpaceCraft on the feed (opt-in, `?catalogue=v2`), then on the bundle and the locks | Exit test passed: `phase3/RESULTS.md`. SpaceCraft on the bundle still to do |
| 4 | The screens: Items, Masters, Looks, Costs, Policy, Rules, Versions, Activity, every change undone from Activity | Exit test passed: `phase4/RESULTS.md` |
| 5 | The agents: Engineer and Checker, then Buyer, Librarian, ERP mapper | Built: all five, proven offline; the 10 real cases pass with canned agents and wait for V2's key on Claude (`phase5/RESULTS.md`) |
| 6 | Rules out of code; factory outputs against Nucleus | Built: rule numbers as rows, twins found and folded by a person, cut list, DXF and SAP lines for every module; 176 of 176 modules match Nucleus's definitions in what they are. The 20 real orders wait for Nucleus's own output for them (`phase6/RESULTS.md`) |
| | Finishes offered by rule (PD, 5 Nov 2026) | Built: rules in the price version (layer `offer`) that offer or withhold finishes on every item they reach, on top of each item's own list; bulk edits, a preview over the whole catalogue, rules drafted from today's items, New's check pricing every finish newly offered; a conversation (the Offers agent, on V2's key) that proposes changes as a card the person puts in New |
| | Roles and people (PD, 5 Nov 2026) | Built: Admin, Approver, Creator, Viewer and Agent, and any role an admin adds, each a set of capabilities, optionally held to some categories; sign-in by name (and a passcode if the person sets one); four eyes; Approvals and Admin screens (`docs/v2-architecture.md`, "Roles and people") |
| | Change sets (PD, 6 Nov 2026) | Built: pick many items on Items and change them as one (a finish offered or stopped on a slot, a default shade, a size range), or retire a shade or finish with its replacement on Masters; each previewed, checked item by item, approved and published once, and undone as one from Activity (`docs/v2-architecture.md`, "Change sets") |
| | A vendor's shade card (PD, 6 Nov 2026) | Built: on Masters, a card (a finish workbook or PDF from the catalogue folder, or uploaded) read, matched against V2's shades and its new ones proposed as one change set; a PDF is the Librarian's to read (on V2's key) |
| | Nucleus into V2 (PD, 6 Nov 2026) | N0 built: Nucleus's dumps staged without their credentials, and the rules deciding every error found (non-standard sizes as standard, markups by module and product in Bengaluru, shades merged, prices missing). N1 to N3 built on a copy: every master HomeLane's modules use crosswalked (132 new ones as one change set of masters), Nucleus's base prices for them as 565 rate rows into New as one change, the modules as families (139 in V2, 2,136 new) with their sizing, their constructions as data (exact parity 136 of 160, 2,061 of 2,152); N5 to N8 built: Nucleus's own prices rebuilt (B1S to the paisa; V2 pricing by them waits for PD), SAP codes (coded lines 1,122 of 1,765), the other cities' factors (not live), the watch on the next dump (`docs/nucleus-ingest.md`, `nucleus/RESULTS.md`) |
| | Approval policy (PD, 6 Nov 2026) | Built: on Approvals, seven rules (all off) that let low-risk checked work go live without a second person, under the policy's name, undone like any change (`docs/v2-architecture.md`, "The approval policy") |
| | Configurator and Drawings (PD, 7 Nov 2026) | Built: any live item at any setting the dump allows, priced as it changes with the rule behind every no (`GET /api/items/:sku/configure`); and its drawings at that setting (`GET /api/items/:sku/drawings`, `.glb`, `/cutlist.csv`, `/bom.csv`, `/panels.dxf`, `/pack.html`): 3D with every hole, elevations, a section, drill sheets, and the cut list and bill of materials as Nucleus's bill cuts it, checked against the drawing; a module drawn at the thicknesses Nucleus cuts it from (`docs/app-structure.md`) |
| | Create and check-in (PD, 7 Nov 2026) | Built: ask Claude for a module on Create (`POST /api/create/chat`, on V2's key): a live module at a setting where one makes it, else a new one from the dump only (`POST /api/create/draft`: a live construction with a live module's fronts, inside both their sizes; the server refuses anything else). Every new module a person or an agent makes waits on Check-in for the Core design role (`/api/checkin`, `/api/proposals/:id/checkin`, `/send-back`) before an approver passes it |
| | The Catalogue and Analytics (PD, 7 and 8 Nov 2026) | Built: the Catalogue (the Module Platform until 8 Nov; `#/platform` lands on it), every live module and store item for anyone at HomeLane by department, group, family and item, with sizes, fronts, finishes and price, no costs; Analytics (`GET /api/analytics`), only what V2 holds: the dump in V2 and held by rule, prices and margins (costs roles only), faults, check-ins, agents, the store's prices, the dumps |

| | Discount system (PD, 10 Nov 2026) | Partial: steps 1 to 4 of 7 (the sales organisation, the standard discount by quote value, the authority ladder and quotas, requests and approvals) and the V2 side of step 5; numbers are placeholders, and Homebook and SpaceCraft do not call it yet |
| | 3D platform (PD, 14 Nov 2026) | Partial: every live item has a 3D status, models built by code or drawn by Claude to store photos (for kinds with a design type), kept by hash and checked (`docs/3d-platform.md`); uploaded models (23 Nov: 3D Studio's real beds) shown in place of V2's own |
| | SpaceCraft's whole catalogue (PD, 15 Nov 2026) | Built: `npm run spacecraft:export` writes it from V2 (units, sofas, beds, appliances, store pieces, their models as files), V1's rules and price policy kept; SpaceCraft v3 and v4 read it by default |

## Commands (from this folder, with v1 running on :4100)

| | |
|---|---|
| `npm run phase0:snapshot` | a copy of v1's catalogue, through v1's read-only endpoint |
| `npm run phase0:clone` | v1's server code on the copy, :4191 (run in a terminal tab) |
| `npm run phase0:check` | v1's whole-catalogue check, on the copy |
| `npm run phase0:bench` | the engine steps, timed |
| `npm run phase0:export` | v1's export as a dry run into `phase0/work/export/` |
| `npm run phase0:create` | Create on two CIDs, timed (calls Claude, about $0.40) |
| `npm test` | the engine's tests, offline: Nucleus's B1S line by line, v1's items, selling rates, no costs |
| `npm run phase1:parity` | every live SKU against v1's own rule price, on the copy (:4191) |
| `npm run phase1:bundle` | the bundle, the cost-free snapshot, and every live item priced in a bare sandbox |
| `npm run phase2:seed` | v2's store from the copy (:4191): the market card as the first version, every live item published (`-- --fresh` to replace) |
| `npm run phase2:apply-hl` | PD's HomeLane costs as a new version: made, checked, published as Latest |
| `npm run phase2:exit` | phase 2's exit test on a copy of the store: a laminate change, its difference, no SKU re-versioned, locks |
| `npm run serve` | v2's server and its screens on http://127.0.0.1:4192/ (run in a terminal tab; Ctrl-C stops it cleanly): it holds the store, so the phase 2 and 4 scripts wait until it stops |
| `npm run web:build`, `web:watch` | the screens into `packages/web/dist` (`serve` builds them first) |
| `npm run phase4:masters` | masters as rows, once, from the copy (:4191): boards, finishes, hardware, every shade on the Core Finish board with its look and texture |
| `npm run phase4:exit` | phase 4's exit test: every layer changed by a person on its screen and undone from Activity, on a copy of the store, in a headless Chrome |
| `npm run phase6:nucleus` | every live module against Nucleus's own definitions (the dump in HLCatalog), and every module's cut list, DXF and SAP lines |
| `npm run nucleus:stage` | Nucleus's dumps (Protos's root, as PD shared them) into `.data/nucleus/<dump>/staging.sqlite`: credentials never read, prices for the Latest version only; says whether a dump staged again is the same |
| `npm run nucleus:rules` | the ingest's rules on the newest stage: every module's fate and sizing, every case decided (`decisions.sqlite`, `decisions.md`); says whether the decisions changed |
| `npm run nucleus:masters` | N1: the masters HomeLane's modules use, crosswalked to V2 through a server's API (`V2_API`, default a copy on :4199; `V2_TOKEN_FILE` beside that copy's store), into `crosswalk.sqlite`, `n1.md` and `shade-merges.csv`; `-- --propose` proposes the new ones as one change set, `-- --trial` also publishes and undoes it, on a copy only unless `--real` |
| `npm run nucleus:costs` | N2: Nucleus's base prices for what HomeLane's modules use as rate rows (`nx.*`, beside V2's costs), into `base-rates.csv`, `base-cases.csv` and `n2.md`; `-- --propose` puts them in New as one change and checks New, `-- --trial` also undoes it, on a copy only unless `--real` |
| `npm run nucleus:families` | N3: HomeLane's modules as V2 families (V2's own read through a server's API), their categories, sizings and drafted specs, each built with V2's generator; DesignCafe's twins; `-- --propose` proposes V2's families' sizes as one change set, `-- --trial` also publishes and undoes it, on a copy only unless `--real` |
| `npm run nucleus:construction` | N4: each family's panels from Nucleus's construction rows against V2's generator at three sizes, today and built from the rows (`parity.csv`, `n4.md`); `-- --propose` gives V2's Nucleus items their rows as one change set, `-- --trial` also publishes and undoes it, on a copy only unless `--real` |
| `npm run nucleus:shadow` | N5: Nucleus's own selling price for every HomeLane family under each product in Bengaluru, rebuilt from the stage in the reference configuration (`shadow.csv`), and against V2's prices at V2's default sizes (`shadow-v2.csv`, `n5.md`); reads only |
| `npm run nucleus:sap` | N6: the dump's SAP codes into `.data/nucleus/erp-codes.json` (V2's factory SAP lines read it) and each family's SAP fields; `-- --measure` counts coded SAP lines through a server |
| `npm run nucleus:cities` | N7: each other city's factor on Bengaluru and its exceptions (`city-factors.json`); nothing switched on |
| `npm run nucleus:watch` | N8: the newest stage against the one before: each change and the stage that would propose it (`watch.json`, `n8.md`) |
| `npm run nucleus:pricing` | N9: the price version's Nucleus layer (markups by module and product, the `nx.price.*` rules' data, the internal sets' and drawer systems' parts) and the rates New lacks, into `pricing-*.csv`, `pricing-layer.json` and `n9.md`; `-- --propose` puts them in New on a copy; `-- --measure` prices every library item on New at its defaults and under each of its products (`pricing-v2.csv`); V2's own store only with `--real` |
| `npm run sap:stage` | S0: an SAP extract (`.data/sap/drop`, or `-- --drop <folder> --as-of <date>`) into `.data/sap/sap-<date>/stage.sqlite`: each file known by SAP's field names or its screens' words, bank and identity columns never loaded; says whether the same extract staged again is the same |
| `npm run sap:plan` | S1 to S3 on the newest stage: every row decided by a rule, each material matched to the V2 cost it prices (an agreed code, Nucleus's code, or its name as a proposal), and the cost rows SAP's prices give against Latest (reads V2 on :4192, writes only beside the stage: `plan.md` and its tables) |
| `npm run sap:propose` | S3's moved cost rows into New as one change, on a copy (`V2_API`, default :4199) unless `--real`; never publishes |
| `npm run sap:agree -- --by "<name>"` | a person agrees name matches (`<code>=<key>` pairs, or `--words` for all of the newest plan's) into `data/sap/crosswalk.json`; never run on someone's behalf |
| `npm run sap:watch` | S4: the newest SAP stage against the one before: materials added, gone, deleted or blocked, and prices moved (`watch.json`) |
| `npm run sap:bayone` | a first trial: HomeLane's Bay One costing sheet written as an SAP price extract into `.data/sap/drop-bayone` (not an SAP extract) |
| `npm run sizes:steps` | sizes in 5 mm steps (PD, 8 Nov 2026): the plan, then `-- --propose` / `--publish` as a change set on a copy, `--real` on V2's own; a unit sized by its part keeps its own sizes on that part's axes |
| `npm run hds:policy` | HomeLane's HDS lines as the price version's `hds` layer (an assumed cost is its list price times its line's cost to MRP): the lines, then `-- --propose` / `--publish` on a copy, `--real` on V2's own |
| `npm run nucleus:catalogue` | N10 and N11: one catalogue for modular from the dump: V2's library items rebuilt on it, variants folded, every new HomeLane family as change sets by subcategory (`-- --new <category or all>`), wardrobes' internal sets, V2's own designs withdrawn (`-- --withdraw`), every item New's check finds without a price closed to new designs with its rule, with the items on modules Nucleus ended (`-- --close`, decision 18); `-- --trial` publishes each set on a copy as a test approver; `-- --report` reads every N10 set back (`catalogue-*.csv`, `n10.md`); V2's own store only with `--real`, each set approved and published there only under a name given with `--as` (PD's say, as on 7 Nov 2026) |
| `npm run nucleus:shades` | Decisions 19 and 20: each live shade kept (in the dump, a Nucleus core colour, the store's) or retired, closed to new designs; one an item uses as a retire set with its replacement by rule, the rest as one masters set; the new families' default shades as Nucleus offers each module (`shades.csv`, `shades.md`); `-- --propose` / `--trial` on a copy, V2's own store only with `--real` (and `--as <name>` to approve and publish there, on PD's say) |
| `npm run pg` | V2's Postgres 17 (since 7 Nov 2026, PD: "move the backend to Postgres"), from the embedded-postgres package in V2's own folder: 127.0.0.1:4196, data in `.data/pg`, its URL and password made once in `.data/pg.url` (never print it); run it in a terminal tab, Ctrl-C stops it cleanly |
| `npm run serve:pg` | V2's server on its Postgres (`V2_DATABASE_URL`); `npm run serve` stays on the PGlite folder (copies, the way back) |
| `npm start` | V2 as a service: its Postgres started if it isn't up, the screens built, the server on it (warmed, a backup a day), started again if it stops on a fault (at most 5 times in 10 minutes); Ctrl-C stops both cleanly |
| `npm run models:check` | Every live modular and designed item's model built and checked on a throwaway copy of the store, nothing kept: how many pass the 3D platform's checks, and what fails, grouped (docs/3d-platform.md) |
| `npm run pg:backup` | V2's store backed up while its server runs: every table in one consistent snapshot, gzipped, into `.data/backups/v2-<when>/`, the last 14 kept (`--db <name>` another database) |
| `npm run pg:restore -- --from <backup> --db <name>` | A backup put back into a database of V2's Postgres, made if new, emptied first, every count checked; V2's own store (`--db v2`) only with `--real` and its server stopped |
| `npm run pg:copy` | A PGlite store copied into Postgres: the schema, every table row for row (triggers held off), each id counter set, every count checked (`--from <dir> --to <url> --replace`) |
| `npm run snapshots:compact -- --db <name>` | Snapshots written whole before 7 Nov 2026 kept as their difference from the one before, each checked to make the same content again and read back whole; then the table packed. On a database of V2's Postgres by name (`--db v2copy`); V2's own store only with `--real`, its server stopped |
| `npx tsx tools/perf.ts` | How fast V2 answers at its size: every item listed, the Module Platform, one item configured (median, 95th percentile), SpaceCraft's patch; `tools/.perf/` |
| `npm run hlstore:prices` | The HomeLane Store's own prices for V2's store items (HLS-<the store's SKU>): its public selling price and MRP only, never vendor prices; the selling price into New as `store.<code>` with `-- --propose` (a copy unless `--real`); the items the store no longer lists in `.data/hlstore/missing.json` |
| `npm run hlstore:photos` | Every live item's HomeLane Store photo copied into V2's own media ahead (480 px, `.data/media/photos`), so no card waits on the store; resumable (`-- --at 2` two at a time) |
| `npm run hlstore:catalogue` | The HomeLane Store's whole catalogue as the Bangalore store view lists it (PD, 7 Nov 2026: retire the store; Valence is the master, Magento its interface): every product, its variants, the store's tree, prices, pictures and the attributes a customer sees, never a cost field; staged raw in `.data/hlstore/catalogue/pages`; `--dates` adds when each product was made and last changed in the store, and its SAP and Automat codes (`dates.json`) |
| `npm run hlstore:build` | The staged catalogue as V2 holds it: SKUs (a simple product or each variant), families (the store's configurable products), groups (the store's tree) and V2 categories (room and kind), sizes read never guessed, the unit each is sold by; every decision a case with its rule (`build/report.md`, `cases.csv`) |
| `npm run hlstore:ingest -- --prices / --items / --trial` | Into V2 on a copy (`V2_API`, `V2_TOKEN_FILE`): the new SKUs' Bangalore prices into New first (an item is checked against Latest), then the SKUs as change sets by category; `--trial` approves and publishes as a test approver; `--real --as` only once PD has reviewed the copy |
| `npm run continuous` | one round of continuous testing: typecheck, the tests, every phase's exit, the real store's invariants on a copy (its Postgres cloned while its server runs, dropped after), Protos' doctor and story (`continuous/last.json`); `-- --no-claude` leaves out the real agents' run, which spends from the $20 |
| `npm run phase5:exit` | phase 5's exit test: the 10 real cases from source to SpaceCraft (:5199) on real Claude, timed and scored (`-- --scripted` for canned agents, no Claude; `-- --only <id>,<id>`) |
| `npm run spacecraft:export` | SpaceCraft's whole catalogue from V2, through the running server, into `SpaceCraft Alterego/prototype-3/data/v2/` (models and icons as files, kept by version and upload) |
| `npm run nucleus:near-thickness`, `nucleus:own-top`, `nucleus:vanity-top` | the three Nucleus pricing rules for what the dump leaves unpriced (15 and 16 Nov 2026), each says what it would do on a copy (`V2_API`, default :4199), `-- --publish` does it there, V2's own store only with `--real` |
| `npm run designs:fixed`, `designs:sofas`, `designs:sofa-fabrics`, `designs:trial`, `designs:render` | 3D for fixed items: designs onto store items, V1's sofa system, fabric colours from photos (Haiku), model trials, a model rendered to a PNG |
| `npm run phase3:exit` | phase 3's exit test: a new module approved through the API on a copy of the store, timed into SpaceCraft (:5199) in a headless Chrome |

Phase 0's scripts run with v1's installed `tsx` and read v1 only through its endpoints. From phase 1, V2 has its own installs (`npm install`) and its own copy of v1's core; it imports nothing from v1. From phase 2 it has its own store, seeded once from the copy; only `phase2:seed` and the phase 1 checks need :4191. From phase 3 its server is the one process that holds the store; SpaceCraft opens on it with `http://localhost:5199/editor.html?catalogue=v2`. From phase 4 the same server serves the screens at `http://127.0.0.1:4192/`. Since 5 Nov 2026 a person signs in there by choosing their name (PD is Admin; nobody has a passcode until they set one), and the server checks every read of costs and every write against their role. Scripts with the token act with every capability under the name they give.
