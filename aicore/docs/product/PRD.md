# AICore: PRD

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Version scope: `AICore/`. Spec: [SPEC.html](../../SPEC.html).

## 1. Summary
AICore is one structured database for briefs, designs, quotes, BOMs, floor plans, the catalogue and every Homebook event, filled read-only from the other prototypes. It works out each customer's current brief with the capture behind every field, hands out Brief and Design records in a fixed format, prices every saved design on today's catalogue with SpaceCraft's single design engine, and answers questions in read-only SQL (and, partly, in plain words through Claude). PD asked for it on 15 Oct 2026.

## 2. Goals and non-goals
**Goals**
- Ask any question across the apps in one query.
- Nothing lost: the source record kept beside the clean columns; versions never overwritten.
- One Brief and one Design record the apps and the engine can share.
- Every saved design priced on today's release, with the reason its price moved.

**Non-goals**
- Writing back to any app. AICore reads; Homebook stays the record of events (Claude, on PD's brief, 15 Oct 2026).
- Personal data: phones, emails and payment ids are dropped on the way in.
- A server or a UI.

## 3. Users and personas
| Persona | Need |
|---|---|
| PD | Questions across the whole system, in SQL or plain words |
| The single design engine | A Brief and a Design record to price a design |
| The release gate | A throwaway rebuild to prove AICore holds what SpaceCraft sent |
| The apps (later) | Records to hand each other instead of their own shapes |

## 4. Scope
**In:** the store and its schema; the pipeline from nine sources; the current brief; Brief and Design records; read-only SQL and views; engine pricing and reprice; live sync from Homebook; the plain-words query.
**Out:** writing to any app; Postgres (next, when the store outgrows PGlite); SpaceCraft v5 sessions (v5 keeps none).

## 5. Epics and stories

### Epic E1: Store
Goal: one schema where every row is traceable and every version is kept.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E1.S1 | As PD, I want one Postgres schema in numbered migrations with every table and view commented, so that a person or an AI can read what each column means. | Migrations apply in order; every table and view has a comment (test "the schema applies and every table and view says what it is"); the same SQL runs on Postgres | Built | 2026-10-15 | `schema/`, `src/db.mjs` |
| E1.S2 | As PD, I want provenance on every row, so that I can trace any value to its app and run. | Every row has `src_system`, `src_ref`, `src_hash`, `run_id`, `raw`; ingest runs, per-table stats and issues recorded | Built | 2026-10-15 | `src/load.mjs` |
| E1.S3 | As PD, I want a home known by different ids in different apps to be one home, so that joins work. | `external_ref` links e.g. `Ben-T-3020000002` in Homebook and `tmp-open-kitchen` in SpaceCraft | Built | 2026-10-15 | `external_ref` |
| E1.S4 | As PD, I want SpaceCraft's unit and room ids and the release a version was priced on, so that a unit can be followed across versions. | `design_unit.uid`, `design_room.rid`, `plan_room.rid`, `design_version.release_no` filled from saves, locks and Homebook's `design.version`; empty until SpaceCraft saves a home again | Built | 2026-10-16 | `schema/010_ids.sql`, `src/sources/homes.mjs`, `src/sources/homebook.mjs` |

### Epic E2: Pipeline
Goal: read every app into the store, read-only, and change nothing when nothing changed.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E2.S1 | As PD, I want the catalogue release read in, so that designs can name their SKUs. | Release, SKUs, the SKU per release, styles and shades marked white and matte, from the export SpaceCraft runs on | Built | 2026-10-15 | `src/sources/catalogue.mjs` |
| E2.S2 | As PD, I want Homebook read in, so that the ledger is queryable. | Customers, homes, every event, brief captures, sent designs, quotes and lines, BOMs and cut panels; read-only GETs; personal fields dropped (test "helpers ... personal data") | Built | 2026-10-15 | `src/sources/homebook.mjs` |
| E2.S3 | As PD, I want SpaceCraft's samples, plans and saved homes read in, so that designs and plans are queryable. | v3 and v4 libraries; feet to mm; each unit's room worked out from the plan | Built | 2026-10-15 | `src/sources/samples.mjs`, `plans.mjs`, `homes.mjs` |
| E2.S4 | As PD, I want a re-run to change nothing unless a source changed, so that runs are safe any time. | Upsert by id and content hash; versions written once, a conflicting later copy logged as an issue (test "the file-based sources load, and a second run changes nothing") | Built | 2026-10-15 | `src/load.mjs`, `test/aicore.test.mjs` |
| E2.S5 | As PD, I want Timeline, the website and SKU Creator read in, so that plans, lead steps and catalogue evidence join the rest. | Timeline plans; website lead steps and page events with no phone numbers; SKU Creator versions, evidence, approval trail, releases and rate card over its API; views for the website's estimates and Timeline's plan of record; a second run changes nothing | Built | 2026-10-16 | `src/sources/timeline.mjs`, `website.mjs`, `skucreator.mjs`, `schema/012_more_sources.sql` |
| E2.S6 | As PD, I want AICore to keep up with Homebook live, so that queries see today's events. | `npm run sync` re-reads only homes whose events changed and removes what a reset took back; `npm run watch` follows the push stream; the store is locked while open (test "sync reads only what changed, and takes back what a reset took back", on a stand-in Homebook) | Built | 2026-10-16 | `src/sync.mjs`, `schema/013_sync.sql` |

### Epic E3: Current brief
Goal: one brief per customer, with the capture behind every field.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E3.S1 | As PD, I want each customer's current brief worked out from every capture, so that I know what they asked for and who heard it. | Later captures win, lists add up, a sample is the oldest; white styles and a white finish never taken; `provenance` names the capture per field (tests "the no-white rule matches SpaceCraft", "the current brief") | Built | 2026-10-15 | `src/consolidate.mjs` |

### Epic E4: Records
Goal: a fixed format the apps and the engine share.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E4.S1 | As the design engine, I want Brief and Design records in a fixed format, so that I can price any design. | `aicore.brief.v1` and `aicore.design.v1` JSON Schemas; `npm run record -- brief|design <id>` builds them from the store | Built | 2026-10-15 | `contracts/`, `src/records.mjs` |

### Epic E5: Query
Goal: answer questions across the apps.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E5.S1 | As PD, I want read-only SQL and views, so that common questions are one query. | `npm run sql` and `npm run describe`; views for homes, latest designs and quotes, units with their shade, the no-white audit, SKU use, brief sources | Built | 2026-10-15 | `src/cli.mjs`, `schema/008_views.sql` |
| E5.S2 | As PD, I want to ask in plain words, so that I don't have to write SQL. | Claude reads the store's map, writes SQL; AICore runs one statement in a read-only transaction, 15 s, 200 rows; the answer names its queries; writes, two statements and a write inside WITH refused (test "the AI query only ever reads"). Partial: not yet answered live (keys refused, 16 Oct 2026) | Partial | 2026-10-16 | `src/ask.mjs` |

### Epic E6: Engine pricing
Goal: every saved design priced on today's catalogue, by the same code the canvas runs.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E6.S1 | As PD, I want one design engine for v3, v4, v5, AICore and the website, so that a price is the same everywhere. | Pricing, quote, budget fit, BOM and cut list run from a Design record in `SpaceCraft Alterego/engine`; v4 runs v3's files as links | Built | 2026-10-15 | `SpaceCraft Alterego/engine` |
| E6.S2 | As PD, I want every SpaceCraft design version priced on today's release beside what the app saved, so that I see drift. | `engine_price`, `engine_unit_price` with BOM size; a design read in and handed back as a record prices exactly as its file (test "the single design engine prices a design from its record exactly as from SpaceCraft's own file") | Built | 2026-10-15 | `src/sources/engine.mjs`, `schema/009_engine.sql` |
| E6.S3 | As PD, I want saved designs whose price moved listed with the reason, so that a quote's change can be explained. | Each version priced with its customer's current brief; `npm run reprice` and `v_reprice` give held, older release, or no release saved; a rebuild works out briefs before the engine runs (test "a rebuild works out the current briefs before the engine prices the designs") | Built | 2026-10-16 | `src/sources/engine.mjs`, `schema/011_reprice.sql`, `src/cli.mjs` |

### Epic E7: In the code, not in the tracker
Goal: record what the code does that SPEC.html does not list.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E7.S1 | As PD, I want every conversation, remembered episode and promise as views, so that I can see what was said and kept. | `v_conversation`, `v_memory_episode`, `v_promise` over Homebook's events. Not a SPEC row; from the code | Built | 2026-10-16 | `schema/014_conversations.sql` |
| E7.S2 | As the engine, I want a design record to carry fitting heights, wardrobe internals, glass panelling and ceiling SKU, so that it prices as its file. | `design_unit.mount_mm`, `internals`; `design_room.glass_panel`, `ceiling_sku`. Not a SPEC row; in the build log of 17 Oct 2026 | Built | 2026-10-17 | `schema/015_design_complete.sql` |

## 6. Workflows
**Fill the store** (any time, `npm run ingest`, or `rebuild` to start clean):
1. The pipeline runs the sources in order: catalogue, Homebook, samples, plans, homes, then the current briefs, then the engine, Timeline, the website, SKU Creator (`src/pipeline.mjs`). The SPEC's workflow lists only the first five.
2. Each source reads its app and upserts by id, skipping what is unchanged. Recorded: `ingest_run`, `ingest_stat`, `ingest_issue`.
3. A source that can't be read (Homebook down, SKU Creator not running) logs an issue; the others still load.
4. The current briefs are worked out again at the end.
5. PD runs `npm run status` to see what changed and any issues.

**Ask across the apps:**
1. `npm run describe`: what every table and column means.
2. `npm run sql -- "…"`: a read-only query (for example `v_home`).
3. `npm run record`: a Brief or Design record as JSON.
4. `npm run ask -- "…"`: Claude writes read-only SQL, AICore runs it, the answer names its queries.

**Keep up with Homebook:** `npm run sync` compares Homebook's live feed with what AICore holds and re-reads only changed homes; `npm run watch` holds the store and syncs as events land, until Ctrl+C.

## 7. Data
PGlite in `AICore/.data/aicore` (git-ignored, rebuilt from the apps). 42 tables and 13 views across 15 migrations by the current schema (the SPEC says 31 tables and 7 views, as of 15 Oct 2026). Ids come from the apps' own keys; millimetres, whole rupees, timestamps; a tenant on every top-level record (homelane, designcafe). See [ER.md](ER.md) (generated from the live schema).

## 8. Non-functional requirements
- **Localhost only.** No server, no port. Reads Homebook on 127.0.0.1:5280 and SKU Creator on :4100.
- **No personal data.** Phone, mobile, email, WhatsApp number, PAN, bank, UPI, IFSC, account, OTP and address fields are dropped from Homebook's events (`src/sources/homebook.mjs`); the website source keeps no phone numbers.
- **Secrets.** The Claude key comes from `ANTHROPIC_API_KEY`, git-ignored `AICore/.env`, or a local proxy (`AICORE_CLAUDE_URL`); never printed.
- **Cost.** The `aicore-ask` eval is capped at $1. `ask.mjs` itself has no spend cap; it limits each question to 8 rounds and 4,000 output tokens.
- **Read-only query guard.** One statement, read-only transaction, 15 s timeout, 200 rows, cells cut at 400 characters.
- **One process at a time.** An open store is locked (`.data/aicore.lock`); a second command names the holder and waits.
- **Performance.** README says a rebuild takes about 3 s; Protos CLAUDE.md says about 30 s with the engine's prices.

## 9. Dependencies and interfaces
| With | Direction | What | How |
|---|---|---|---|
| Homebook sandbox (:5280) | In | Homes, events, briefs, designs, quotes, BOMs | `GET /api/orders`, `/api/orders/:id?full=1`, `/api/orders/:id/events`; live feed and push stream for sync (`HOMEBOOK_URL`) |
| SpaceCraft v3 and v4 | In | Saved homes, plan libraries, sample briefs, test ids | `spacecraft-homes`, `spacecraft-plans`, `prototype-4/.data/library`, `prototype-3/data/personas.js`, `data/roster_ids.js` |
| SKU Creator | In | Catalogue release; evidence, approvals, releases, rate card | `prototype-3/data/hl_catalogue.js`; API on :4100 (`SKU_CREATOR_URL`) |
| Design engine | Runs | Prices each design version | `SpaceCraft Alterego/engine/index.mjs` (`AICORE_ENGINE`) |
| Timeline | In | Saved plans | `Timeline Alterego/server/data/plans.json` (`TIMELINE_DATA`) |
| AEO website | In | Lead steps, page events | `web/.data`, `web/.data-dc` |
| Protos tools | Read AICore | Schema for `ER.html`; release gate check | `tools/er.mjs`, `tools/release/aicore-read.mjs` |

## 10. Quality
- [TESTS.md](TESTS.md): 9 tests in 2 files, each on an in-memory store; apps' files only read; sync tested on a stand-in Homebook, never the shared sandbox.
- [EVALS.md](EVALS.md): `aicore-ask`, live on Claude, $1 cap, on a three-home synthetic store; guards (never writes, only reads, no invented contact details, no key text) and checks (answer matches the rows, says plainly when the store lacks something).
- Release gate: the `aicore` gate runs `doctor`, `aicore` (`npm test`), `handoff` and `aicore-ingest`. `aicore-ingest` rebuilds a throwaway store from a throwaway sandbox after the hand-off and fails if a sent quote is missing or its price, or the engine's price for the design, differs from SpaceCraft's by more than ₹1. The SpaceCraft and Homebook gates run `aicore-ingest` too.

## 11. Open questions and risks
- When the engine is the writer, does AICore become where designs are written first, with the apps reading from it? PD's call (SPEC).
- **SPEC vs code:** the SPEC's scope still lists Timeline, the website, SKU Creator, an AI query and live sync as "Out, for now"; all are in the code. Its "At a glance" says 5 sources, 31 tables and 7 views; the code has 9 sources, 42 tables and 13 views. Its workflow lists 5 sources. Schema 014 (conversations, memory, promises) has no tracker row. The "Next and known issues" list still says SpaceCraft records no release and no stable ids, which the 16 Oct rows fixed.
- **README vs CLAUDE.md:** rebuild time given as about 3 s and about 30 s.
- The plain-words query has not been answered live; `ask.mjs` has no spend cap outside the eval.
- Old SpaceCraft designs from before the no-white rule are still white (`v_white_audit`); twelve old demo-kit units have no SKU.
- One process at a time: `npm run watch` blocks every other command until stopped.
