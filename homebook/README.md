# OMS Alterego · Homebook

Part of [Protos](../README.md). PD-only prototype on synthetic data, localhost only.

Product documents: [docs/product/](docs/product/) holds the one-pager (with the business case), the PRD with epics and stories, the data model, every test and agent eval, and the commits.

An AI-first order management system for Homevista (HomeLane, DesignCafe) that follows a home from lead to handover. The product is called **Homebook**. It keeps the existing OrderWise core, adds an append-only **ledger** beside it, and builds its features on that ledger. Other Protos apps (SpaceCraft, Timeline, the AEO website) read and write the same ledger.

| Word | Meaning here |
|---|---|
| Roster | HomeLane's real order system, a separate tool. Our prototype was called Roster until 15 Oct 2026; code and settings still say roster |
| Homebook | The product and its web console: Overview, Analysis, Prediction, Homes, Attention, Planning, Flow, Learning, My work, Intelligence |
| OrderWise | HomeLane's live OMS. Here it is only a stub ("core rows"); a correction is a new row, never an overwrite |
| Ledger | Append-only event store (Fastify + PGlite) in `oms-console/server` |
| Sandbox | The ledger service with `ROSTER_MODE=sandbox` on **:5280**. It holds only the test journeys and adds a movable clock, save points, live push, and a launcher page that plays the story across apps. **Every Protos app uses this one by default** (since 10 Oct 2026) |
| Dev ledger | The same service on **:5180**: a seed book of about 1,300 synthetic homes plus the test set. Now only for Homebook's own console in dev mode (`npm run dev`) and the maintenance scripts |
| InsitePro | Phone tool for project managers and field roles, on the same ledger |
| HomeLane Partner | The vendor app (16 Oct 2026): a partner firm's phone app for its work orders, from the purchase order to the payment (`src/vendor/`, sandbox `/vendor`) |
| Work order | What HomeLane asks a partner firm to do on a home (`src/model/workorders.js`): a site service HDS gave a vendor, or the modular installation the rules raise when production starts. The firm accepts it, names the crew, confirms the start, proves each day at the site with photos and says it is done; the PM checks it; the rules pay it on the pass. Amounts are the rate card's, assumed |
| Test set | Four nameless journeys, `Ben-T-3020000001` to `…004` (`src/data/testset.js`), and `Ben-T-3020000010`: one finished home with every conversation from lead to handover (`server/scripts/journey-10.js`, story in `server/scripts/fixtures/files/ben-t-3020000010/STORY.md`) |
| Context | What the ledger has learnt, adopted as numbered versions (`server/context/*.md`) |

**State (10 Oct 2026):** working prototype. 210 model assertions and 34 server tests (counted 16 Oct 2026). Sandbox phase 0 is built; phases 1 to 5 are planned in `sandbox-plan/Roster-Sandbox-Plan.md`.

## Start it

Install once: `npm install` in `oms-console/`, then again in `oms-console/server/`.

| To do this | Run this, from this folder | Then open |
|---|---|---|
| Start the sandbox ledger, the one every Protos app uses | `npm run sandbox` in `oms-console/server/`; the first time, also `npm run sandbox:baseline` | http://127.0.0.1:5280 (launcher) |
| Start the dev ledger (1,300-home book, for Homebook's own console work) | `npm run ledger` in `oms-console/` | http://127.0.0.1:5180 |
| Work on the Homebook console with hot reload | `npm run dev` in `oms-console/` | http://localhost:5173 |
| Open the single-file previews (Homebook, InsitePro, customer page, model check) | `npm run bundles`, then `python3 -m http.server 8767` in `oms-console/preview/` | http://localhost:8767 |
| Ask Homebook questions through Claude | `bash scripts/demo.sh` in `oms-console/`. It needs a key in `~/.homevista-oms/proxy.env`, or `OMS_PROXY_MOCK=1` | http://localhost:8767/#/ask |
| Write the test journeys into a running ledger | `node scripts/showcase.js` in `oms-console/server/` | |
| Write journey 10's site work (the vendors' and the PM's steps) into a ledger that has journey 10 | `node scripts/journey-10-site.js` in `oms-console/server/` (`journey-10.js` runs it after loading the home; idempotent) | http://127.0.0.1:5280/siteflow |
| Run the tests | `npm test` (model), `npm run ledger:test` (server), `npm run check` (model + bundle + views + bundles) | |

Gotchas:
- **Sandbox pages 404 until you run `npm run bundles`.**
- **The sandbox clock only moves forward.** To go back, restore a save point (every open page reloads).
- **With no ledger running,** the console falls back to the bundled test-set snapshot and says so.
- **Don't move the sibling folders.** `showcase.js`, and through it `sandbox:baseline` and `new-home.js`, import code from `../SpaceCraft Alterego/prototype-3` and `../Timeline Alterego/server`.
- **To reset the dev ledger:** stop it, delete `server/data/pg` and `server/context`, start it, run `node scripts/showcase.js`, then learn and adopt context.
- **`POST /api/homes` has no sandbox guard,** so calling it on 5180 creates test homes in the dev ledger too.

## What's in this folder

```
OMS Alterego/
├── *.md                      12 design and strategy docs (see "Docs here")
├── mockups/                  2 static HTML mocks: customer profile, journey architecture
├── customer-app/SPEC.html   the customer app's own spec: its flow, what's built, the plan in three phases
├── sandbox-plan/
│   ├── Roster-Sandbox-Plan.md     the current plan: journeys, what's built, phases 0–5
│   ├── samples/              synthetic call audio + transcript, timeline PDF, cut-list CSVs
│   └── screens/              (left out of the public copy)
└── oms-console/              the app
    ├── README.md             older run guide (partly stale, see Known issues)
    ├── SHOWCASE.md           ★ current guide: test set, sandbox, dev ledger, demo order
    ├── index.html, vite.config.js   Vite entry for the Homebook console (:5173)
    ├── src/
    │   ├── main.jsx, App.jsx persona + brand selection, hash routes
    │   ├── model/            the platform layer, no React
    │   │                     vocab (canonical vocabulary), rules, ledger, derive (all derived state),
    │   │                     metrics, permissions, redact, edits (every action a person can take),
    │   │                     policy, planning, predict, duties, learn, customer, quoteview (the quote room by
    │   │                     room, as the customer reads it), outlook (Timeline's planner
    │   │                     on a home with no plan of record yet, back from the move-in date), assistant (the
    │   │                     customer's assistant: answers from the record, passes the rest to a person), selfcheck
    │   ├── data/             customers/c1–c4 (fictional, PII-tagged), stories, book (≈1,300-home
    │   │                     generator), complete, catalogue, rates, bill, bom, testset,
    │   │                     testset-snapshot.js [generated]
    │   ├── lib/              api.js (ledger client, SSE, poll, snapshot fallback, clock), router,
    │   │                     scope, stage, figures, trail, photos (IndexedDB), dates, format, apps
    │   ├── intel/            queries, planner (deterministic answers), model (Claude via proxy)
    │   ├── views/            13 views: Overview, Analysis, Prediction, Homes, Attention, Queue,
    │   │                     Profile, PlanGraph, Planning, Flow, Learning, Ask, CutList
    │   ├── components/       AppShell, Bar, BrandGate, CommandPalette, DemoBar, EditDrawer, Gallery, JustHappened
    │   ├── insitepro/        the field tool
    │   ├── vendor/           the vendor app, HomeLane Partner (reuses InsitePro's form sheet and styles)
    │   ├── customer/         the customer app: Home, Journey, Chat (assistant + team), Design, Payments, Files
    │   └── styles/           tokens.css, app.css, customer.css
    ├── public/brand/         HomeLane and DesignCafe logos
    ├── scripts/              lib.sh (bundle module order: add new modules here), make-*.sh,
    │                         demo.sh, test.mjs, check-bundle.mjs, render-check.jsx, strip.mjs
    ├── preview/              [generated] 7 single-file bundles incl. sandbox-* variants
    ├── proxy/ask_proxy.py    Claude Messages proxy on :8770 (key from env or ~/.homevista-oms)
    ├── dist/, .ssr/          [generated] Vite build (stale), server-render check output
    └── server/               the Homebook ledger service
        ├── README.md         run, store, API (table incomplete)
        ├── src/              index (boot), app (all routes), book, db (PGlite schema),
        │                     core (OrderWise stub), rules (proposal engine), context, sandbox
        ├── scripts/          showcase.js, new-home.js, sandbox-baseline.js, snapshot.js
        ├── test/             context, ledger, rules, sandbox
        ├── sandbox/launcher.html   presenter page: 6 screens, story, feed, clock, save points
        ├── context/          [generated] adopted context for the dev ledger
        └── data/             [runtime] pg/ (dev store), sandbox/pg, sandbox/savepoints, sandbox/context
```

## Open these first

1. `oms-console/SHOWCASE.md`: how to run and demo everything today.
2. `sandbox-plan/Roster-Sandbox-Plan.md`: what's built and what's next.
3. `Semantic-Model-v1.md`: the model and its dated design log (§34–36 cover the ledger, test set and context).
4. `oms-console/server/src/app.js` and `sandbox.js`: every HTTP route.
5. `oms-console/src/model/vocab.js` and `derive.js`: the vocabulary, and how a home's state comes from its events.
6. `oms-console/src/model/edits.js`: every action a person can take (role × field group × phase).
7. `oms-console/src/lib/api.js`: the browser's ledger client and fallback.
8. `oms-console/server/scripts/showcase.js`: how the journeys are written using SpaceCraft's and Timeline's own code.

## Data

| Data | Where | Kind | Notes |
|---|---|---|---|
| Seed book (≈1,300 homes) | `src/data/customers`, `stories`, `complete`, `book` | Source, rebuilt at every start, never stored | c1–c4 and `bill.js` hold fictional names and phone-shaped values |
| Test set | `src/data/testset.js` | Source | Ben-T-3020000001–004, no names; map to SpaceCraft's menon, mehta, kapoor, rahul. Ben-T-3020000010: the whole-journey conversations (calls, visits, design sessions, WhatsApp and app chats, the bot, payments, site, handover), its episodic memory and the team's performance cards |
| Test-set snapshot | `src/data/testset-snapshot.js` | Generated | Don't edit. Regenerate with `node server/scripts/snapshot.js`, then `npm run bundles` |
| Dev ledger store | `server/data/pg` (39 MB) | Runtime | Delete only to reset (see Gotchas) |
| Sandbox store | `server/data/sandbox/pg` (39 MB) | Runtime | Rebuild with `npm run sandbox:baseline -- --reset`. Not in `.gitignore` |
| Save points | `server/data/sandbox/savepoints/` | Runtime | `baseline.json` (journeys 2–4 + context v1), `empty.json`. Keep |
| Context files | `server/context/`, `server/data/sandbox/context/` | Generated on adopt | Cite test IDs only |
| Browser data | localStorage (events, `oms.policy.v1`), IndexedDB (photos) | Runtime | Per browser |

Safe to delete and rebuild: `dist/`, `.ssr/`, `preview/`, both `node_modules/`.

## Connections to other Protos projects

| With | Direction | How |
|---|---|---|
| SpaceCraft (:5199) | Reads and writes the **sandbox** (default since 10 Oct 2026) | `prototype-3/js/homes.js` reads `/api/orders`; `js/roster_link.js` posts `design.version`, `quote.version`, `bom.version` to `/api/events` ("Send to Homebook") |
| Timeline (:5190/5191) | Reads and writes the **sandbox** (default since 10 Oct 2026) | `server/src/sources/roster.js` reads `/api/quotes`, `/api/orders/:id`, `/api/context`, and the day from `/api/health`; "Publish to Homebook" posts `plan.set` |
| AEO website (:5201) | Writes to the **sandbox** | `web/src/server/roster.ts`: `POST /api/homes` on phone confirm, `lead.estimate` and `appointment.booked` events, reads `/api/clock` |
| Conversation Recorder | Served by the sandbox | `GET /recorder` on 5280 serves `../Conversation Recorder/ConversationRecorder-prototype.html` |
| SKU Creator (:5195) | Not wired yet | Launcher links `/live`; per-module cut lists planned for sandbox phase 3 |
| SpaceCraft + Timeline code | Imported directly by `showcase.js` | `prototype-3/js/roster_link.js`, `prototype-3/data/hl_catalogue.js`, Timeline's `schedule/plan.js`, `roster/map.js`, `roster/context.js`, `data/rulebook.json`, `data/assumptions.default.json` |

Ledger API (same routes on 5180 and 5280):
- **Ledger:** `GET /api/health`, `GET /api/events/live`, `POST /api/events`, `POST /api/import`, `GET /api/orders`, `GET /api/orders/:id` (redacted unless `full=1`), `GET /api/orders/:id/events`, `GET /api/scope/:persona`
- **Quotes (for Timeline):** `GET /api/quotes`, `GET /api/quotes/:uuid`
- **Context:** `GET /api/context`, `/api/context/:version/markdown`, `POST /api/context/learn|recheck|adopt`; `GET /api/flow`
- **OrderWise stub:** `GET /core/orders`, `GET /core/orders/:id`, `POST /core/orders/:id/rows`, `POST /core/push`, `POST /core/reconcile`
- **Save points, one home at a time:** `POST /api/savepoints/:name/restore` with `{ orderId }` puts one test home's events and core rows back to the save point (none, if it came later), leaving the clock, the context and every other home alone. `GET /api/savepoints` says `perHome: true` when the running sandbox supports it. `npm run journey` in `Protos/` uses this.
- **Sandbox:** `GET /api/stream` (SSE), `GET|POST /api/clock`, `POST /api/homes`, `GET /api/sandbox/journeys`, `GET|POST /api/savepoints`, `POST /api/savepoints/:name/restore`
- **Pages:** `/` (launcher), `/roster`, `/insitepro`, `/vendor` (HomeLane Partner), `/siteflow?home=<id>` (a home's site work step by step, InsitePro and the vendor app side by side, looking back, read only), `/customer`, `/recorder`. InsitePro and the vendor app take `?at=<ISO moment>` to look back at a past moment, read only

## Docs here

| Doc | What it is | Status |
|---|---|---|
| `Semantic-Model-v1.md` | The model for ratification, with a dated log §1–36 | **Most current** |
| `sandbox-plan/Roster-Sandbox-Plan.md` | Sandbox journeys, what's built, phases 0–5 | **Current** |
| `oms-console/SHOWCASE.md` | Running and demoing the test set, sandbox and dev ledger | **Current, main guide** |
| `oms-console/server/README.md` | Ledger service: run, store, API | Current; API table incomplete |
| `OMS-Stage-Behaviour.md` | What the OMS records, derives and asks at each of 13 stages | Current reference |
| `OrderWise-Field-Inventory.md` | Field-by-field capture of today's OrderWise screens | Current reference |
| `OMS-Industry-Reference.md` | SCOR, engineer-to-order, BOMs, milestone billing | Reference |
| `OMS-UX-Science.md` | Six evidence-backed UX principles for complex apps | Background |
| `OMS-AI-First-Platform-Scope.md` | Three layers, semantic model, ledger, surfaces | Foundation; "nothing built" line is stale |
| `OMS-Architecture-v2.md` | Information architecture, roles, shell, mobile | Partly outdated (predates Analysis, Prediction, Planning, Flow, Learning) |
| `Customer-Profile-Structure.md` | Profile by journey chapters (mock in `mockups/`) | Applied in `Profile.jsx`; status line stale |
| `oms-console/README.md` | First run guide | Partly outdated |
| `OMS-Schema-v1.md` | First schema draft | Superseded by `Semantic-Model-v1.md` |
| `Customer-Journeys-Narrated.md` | Journey in plain words; four homes told twice | Part B superseded by Stage-Behaviour |
| `Roster-Dataset-Proposal.md` | 20-home reference dataset proposal | Superseded (built, then scaled to ≈1,300) |
| `OMS-Prototype-Revision-Plan.md` | Decision log D1–D12, build order to 14 Sep | Historical |

## Known issues (found 10 Oct 2026, not fixed)

- `oms-console/README.md` says "no backend", cites a missing `src/data/domain.js`, lists 6 of 13 views, gives preview port 8765 (it's 8767) and Node 18+ (Fastify 5 needs 20+).
- Test-set size disagrees: `Semantic-Model-v1.md` §35–36 and the `showcase.js` header say six homes (…001–006); `testset.js`, SHOWCASE and the sandbox plan say four. `sandbox-plan/samples/` still uses 005.
- SHOWCASE says 189 assertions and 15 server tests; actual is 190 and 20.
- SHOWCASE runs Timeline with `npm start` (:5190); the launcher links :5191 (`npm run dev`).
- The sandbox plan puts the launcher on 5281; it's served at 5280 `/`.
- `package.json` name and the `index.html` title still say "Homevista OMS", not Homebook.
- `check:views` relies on esbuild, which isn't declared (it comes with Vite).
