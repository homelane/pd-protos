# AICore

Part of [Protos](../README.md). PD-only, synthetic data, localhost only.

Product documents: [docs/product/](docs/product/) holds the one-pager (with the business case), the PRD with epics and stories, the data model, every test and agent eval, and the commits.

**AICore is the consolidated core:** one structured database that holds the brief, the design and everything around it (homes, floor plans, quotes, BOMs, the catalogue, every Homebook event), and the pipeline that fills it from the apps. Asked for by PD on 15 Oct 2026, after the apps proved too far apart to query together, by hand or by AI. SpaceCraft's single design engine reads the same Brief and Design records, and prices every design in the store.

What it is built around, as in reality: **Homebook** (our order ledger, called Roster until 15 Oct 2026; HomeLane's real Roster is a separate tool) and **SpaceCraft**. AICore reads them; it never writes back to them.

## Commands (run in `AICore/`)

| Command | What it does |
|---|---|
| `npm run rebuild` | Empties the store and reads every source again (about 3 s). Safe any time: the store is a copy |
| `npm run ingest` | Reads every source into the store. Only what changed is written; a run that finds nothing new changes nothing. `npm run ingest -- homebook` reads one |
| `npm run sync` | Catches up with Homebook: its live feed against what AICore holds; re-reads only the homes with a new event, one Homebook took back (a journey reset), or one whose content changed under the same id (a save point from another day of the story), then the current briefs. Seconds; nothing when up to date |
| `npm run watch` | Stays on Homebook's push stream and syncs a moment after events land. It holds the store: other AICore commands say so and wait until you stop it (Ctrl+C) |
| `npm run status` | Rows per table, the last runs, what each changed, and any issues |
| `npm run sql -- "select …"` | A read-only query, printed as a table |
| `npm run describe` | Every table and view with its comments: what a column means. This is what an AI query will read to write SQL |
| `npm run record -- brief Ben-T-3020000002` | A customer's current brief as an `aicore.brief.v1` record |
| `npm run record -- design tmp-lakeside` | A design (by home code, SpaceCraft file id, or `dv:` id) as an `aicore.design.v1` record |
| `npm run ask -- "which homes are over budget?"` | A question in plain words. Claude reads the store's map (`npm run describe`), writes read-only SQL, AICore runs it in a read-only transaction, and the answer names the queries it ran. Needs `ANTHROPIC_API_KEY` (or `AICore/.env`, ignored by git), or `AICORE_CLAUDE_URL` pointing at a local proxy that holds a key (Homebook's Ask proxy: `http://127.0.0.1:8770/v1/messages`) |
| `npm run reprice` | Saved designs whose price moved on today's catalogue release, by how much, and why (held, older release, no release saved) |
| `npm test` | Schema, helpers, the current-brief rules, and a re-run that must change nothing (also in `npm run test:all` at the root) |

The store is PGlite (Postgres in-process) in `AICore/.data/aicore`, ignored by git. One process at a time: an open store is locked (`.data/aicore.lock`), and a second command says which process has it. `AICORE_DATA` moves it; `HOMEBOOK_URL` points the pipeline at another ledger (default: the sandbox on :5280). It has no server and no port.

## Folder map

```
AICore/
  schema/            numbered migrations, applied once each, in order (plain Postgres)
    001_core.sql       tenants, source systems, ingest runs, stats, issues, cross-system ids
    002_catalogue.sql  releases, SKUs, the SKU in each release, styles and their shades
    003_identity_ledger.sql  customers, homes, every Homebook event
    004_brief.sql      brief captures (each source, each time), style picks, the current brief
    005_plan.sql       floor plans, versions, rooms, openings, what each plan learned
    006_design.sql     designs (options), versions (working, locked, sent), units, loose pieces, rooms
    007_quote_bom.sql  quotes and their lines, BOMs and their cut panels
    008_views.sql      v_home, v_design_latest, v_quote_latest, v_unit, v_white_audit, v_sku_use, v_brief_sources
    009_engine.sql     engine prices; sizes to a hundredth of a mm; a design's rooms by their place in its own plan
    010_ids.sql        SpaceCraft's unit and room ids; the release a design version was priced on
    011_reprice.sql    v_reprice: each design on today's release against its saved price
    012_more_sources.sql  Timeline plans, the website's lead steps and page events, SKU Creator's evidence, approvals, releases and rate card
    013_sync.sql       how far AICore has caught up with Homebook
    014_conversations.sql  v_conversation (recorded calls and sessions, chat, milestone notices), v_memory_episode (the customer's episodic memory), v_promise (every promise and whether it was kept)
  contracts/         the records apps exchange: brief.v1, design.v1 (JSON Schema)
  src/
    db.mjs             open the store, run migrations
    load.mjs           the Loader: upsert by id, content hashes, stats, issues, cross-system ids
    pipeline.mjs       runs the sources in order, then works out the current briefs
    consolidate.mjs    the current brief from all captures
    records.mjs        brief and design records from the tables
    cli.mjs            the commands above
    ask.mjs            the AI query: the store's map, read-only SQL, the tool loop
    sync.mjs           npm run sync and watch: Homebook's live feed and push stream
    sources/           one file per source (below)
  test/aicore.test.mjs   schema, helpers, briefs, sources, the engine round trip, the AI query's guard
  test/sync.test.mjs     sync against a stand-in Homebook (never the shared sandbox)
```

## How rows are kept

- **Ids come from the apps' own keys** (`home:ben-t-3020000002`, `sku:b2s-800`, `dv:v3:tmp-lakeside:a:working:<hash>`), so a re-run finds the same row.
- **Every row says where it came from:** `src_system`, `src_ref` (the source's own id or path), `src_hash` (what was read) and `run_id`. `raw` keeps the record as read.
- **Versions are written once:** a brief capture, a locked or sent design version, a Homebook quote or BOM. If the source later shows other content for the same version, the first is kept and an issue is logged.
- **Millimetres, whole rupees, timestamps.** SpaceCraft's feet are converted (1 ft = 304.8 mm).
- **No personal data:** phone numbers, emails and payment identifiers are dropped from Homebook's events before they are stored.
- **One tenant column** on every top-level record (homelane, designcafe), so partner brands can sit beside them later.
- `external_ref` holds every id a thing has elsewhere: a home is `Ben-T-3020000002` in Homebook and `tmp-open-kitchen` in SpaceCraft.

## Sources (read-only)

| Source | Reads | Writes |
|---|---|---|
| `catalogue` | SKU Creator's release export, `SpaceCraft Alterego/prototype-3/data/hl_catalogue.js` | release, SKUs (cabinets, furniture, props, surfaces, appliances), the SKU per release (sizes, price by finish family, cost, margin check), styles and shades, each marked white or not and matte or not |
| `homebook` | `GET /api/orders`, `/api/orders/:id?full=1`, `/api/orders/:id/events` | customers, homes, every event; brief captures from `customer.persona_updated`; designs, quotes and BOMs from `design.version`, `quote.version`, `quote.used`, `bom.version` |
| `samples` | SpaceCraft's `data/personas.js` and `data/roster_ids.js` | sample customers (a sample that stands for a test home is that customer) and their briefs |
| `plans` | SpaceCraft v3 and v4 plan libraries | plans, every kept version, rooms, openings, lessons |
| `homes` | SpaceCraft v3 and v4 saved homes | homes, each option's working version and every locked version, units (with their room and SKU), loose pieces, room decor, quotes, and the brief a home carries |
| `engine` | the single design engine (`SpaceCraft Alterego/engine`), given each SpaceCraft design version's Design record and its customer's current brief (`aicore.brief.v1`) | `engine_price` and `engine_unit_price`: what each design costs on today's catalogue release (the whole canvas, headless), its BOM size, and how far that is from what the app had saved (`v_reprice`, `npm run reprice`) |
| `timeline` | Timeline's `server/data/plans.json` | `timeline_plan`: each saved plan, its quote, move-in date, programme and verdict (no customer names). Its plan of record is a Homebook event: `v_plan_of_record` |
| `website` | the website's `web/.data` and `.data-dc`: `leads.json`, `events.jsonl` | `web_lead_event` (gate started and verified, visits booked, reminders, callbacks; no phone numbers) and `web_event` (page views, scrolls, the persona ladder). The estimates leads saw are Homebook events: `v_web_estimate` |
| `skucreator` | SKU Creator's API on :4100, while it runs (its store is open in its own server) | `sku_version_state`, `sku_evidence` (each value's method, confidence, document and words), `sku_review_event` (the approval trail), `catalogue_release_log`, `rate_card` (with the pricing policy) |

SpaceCraft v5 keeps no sessions (it writes nothing), so there is nothing to read from it yet.

After the sources, **the current brief** is worked out for each customer: the latest capture that says a value wins (a sample is the oldest), lists add up, a white style or finish is never taken, and `provenance` names the capture behind every field.

## Records

`contracts/brief.v1.schema.json` and `contracts/design.v1.schema.json` are the formats the apps, and the single design engine, will hand each other. A design record is rooms, each with its units (kind, SKU, size, position, grade, finish with the shade it shows) and loose pieces, the levers it was made with, and its totals. `npm run record` builds them from the store today.

## What the pipeline found (15 Oct 2026)

- **Saved SpaceCraft designs made before the no-white rule are still white** (`v_white_audit`): they keep their units until redesigned.
- **SpaceCraft recorded no catalogue release on a design,** and reprices on open; only Homebook's sent versions and locked quotes hold prices of their time. Since 16 Oct 2026 a save and a lock record the release, and opening a home says how its price moved.
- **Units and rooms had no stable ids** in SpaceCraft; AICore numbers units per version and works out each unit's room from the plan. Since 16 Oct 2026 SpaceCraft gives each a `uid` and `rid`, kept from the next save.
- **Lofts and closures** reach Homebook under SpaceCraft's made-to-measure module id, not a SKU code; AICore matches them to the SKU they are made from.
- **Homebook merges brief updates and loses which meeting said what;** AICore keeps every capture.
- Twelve old demo-kit units (pre-HomeLane catalogue) have no SKU.

## Next

1. **The AI query, live:** `npm run ask` is built and its read-only guard tested; on 16 Oct both keys on this Mac (the website's and Homebook's proxy) were refused by the API, so no answer has been checked yet.
2. **Postgres** when the store outgrows PGlite, so a watcher and queries can share it.
3. **The apps write the records:** SpaceCraft saves each home's brief as `aicore.brief.v1` (16 Oct 2026, `SpaceCraft Alterego/engine/brief.js`), and the engine and the `homes` source read it. Next: the website's and Homebook's briefs in the same format, and designs as `aicore.design.v1`.
4. **v5 sessions,** once v5 hands its kitchen to the website lead.
