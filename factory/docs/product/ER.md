<!-- hand-written data model: npm run docs leaves this file alone -->
# Factory planner: data model

The Factory planner prototype keeps no database. Its store is one JSON file, `.data/state.json`, written whole and atomically by `src/store.ts` (one process at a time). Beside it sit a copy of V2's modules and one folder per batch, run, upload, scenario run and comparison. Projects are not stored: they are read from Homebook each time and turned into parts and sheets in memory. Everything under `.data/` is outside git. `FACTORY_DATA` moves the folder; `FACTORY_CATALOGUE` moves the catalogue copy.

## The store: configuration and stock (`.data/state.json`)

```mermaid
erDiagram
  STATE ||--o{ MACHINE_TYPE : machineTypes
  STATE ||--o{ FACTORY : factories
  STATE ||--o{ STOCK_ROW : stock
  STATE ||--o{ SHEET_SIZE : sheetSizes
  STATE ||--|| RULES : rules
  STATE ||--o{ OVERRIDE : "overrides (by project id)"
  STATE ||--o{ PURCHASE : purchases
  STATE ||--o{ BATCH_INDEX : batches
  STATE ||--o{ PLANNED : "planned (project id to batch id)"
  FACTORY ||--o{ ROUTE_STEP : route
  FACTORY ||--o{ MACHINE : machines
  FACTORY ||--o{ REACH : reach
  MACHINE }o--|| MACHINE_TYPE : type
  MACHINE ||--o| SAW_SETTINGS : saw
  MACHINE ||--o{ DOWN_DAYS : down
  STOCK_ROW ||--o{ ARRIVAL : arrivals
  RULES ||--|| BUFFER : buffer
  BATCH_INDEX ||--o{ PLANNED : "projects in it"

  MACHINE_TYPE {
    string id
    string name
    string stage
    string cut "nest or saw"
    bool programs
    number per_hour
  }
  FACTORY {
    string id
    string name
    string city
    string region
    string_list serves
    bool active
    object working "days_per_week, shifts, hours_per_shift"
  }
  ROUTE_STEP {
    string stage
    number lead_days
    string note
  }
  REACH {
    string city
    number extra_days
  }
  MACHINE {
    string id
    string name
    string type
    string make
    string format "mpr, cix, ptx or null"
    number per_hour
    number efficiency_pct
    number shifts
    bool active
  }
  SAW_SETTINGS {
    number kerf_mm
    number trim_mm
    number min_strip_mm
    number book_mm
    number phases
  }
  DOWN_DAYS {
    date from
    date to
    string note
  }
  STOCK_ROW {
    string board "material|thickness|finish"
    string sap
    string kind "msl or jit"
    number on_hand
    number msl
    number max
    number lead_days
  }
  ARRIVAL {
    number sheets
    date on
    string ref
  }
  SHEET_SIZE {
    string material
    number thickness
    number length
    number width
    string note
  }
  RULES {
    number site_days
    number make_days
    number move_in_buffer_days
    object programme
    number late_cost_per_day
    object weights
    number reserve_pct
    string nest_by
  }
  BUFFER {
    number horizon_days
    number wait_days
    number min_gain_days
    number max_extra_days
    string cross_region
    bool reserve_for_urgent
  }
  OVERRIDE {
    string priority "normal, escalated, hold"
    string note
    string by
    datetime at
    number programme
  }
  PURCHASE {
    string board
    number sheets
    string_list for
    date raised
    date arrives
    string kind "jit or msl top-up"
  }
  BATCH_INDEX {
    string id
    date date
    datetime made
    string_list factories
    string_list projects
    number sheets
    number sheets_alone
    datetime pushed
    object loads
  }
  PLANNED {
    string project_id
    string batch_id
  }
```

| Entity | Where it lives | What it holds |
|---|---|---|
| State | `.data/state.json` | The whole store; an old store is upgraded on load (`upgrade()` in `src/store.ts`) |
| Machine type | `state.machineTypes` | A kind of machine: its stage (cutting, edge banding, drilling, assembly, packing), whether it nests or saws, whether it reads programs, a typical rate |
| Factory | `state.factories` | MA Interiors and Avayukta by default (`DEFAULT_FACTORIES`), with working pattern, home cities, region and backup reach |
| Route step | `factory.route` | Each stage a factory's panels go through and the days it adds |
| Machine | `factory.machines` | A machine's type, make, file format, rate, efficiency, shifts and down days |
| Saw settings | `machine.saw` | A beam saw's blade, trims, narrowest strip, book height and cut depth (`DEFAULT_SAW`: 4.4, 10, 55, 45, 4 phases) |
| Stock row | `state.stock` | One board (material, thickness, finish): MSL or just in time, on hand, minimum, top-up level, lead days, arrivals |
| Sheet size | `state.sheetSizes` | Boards stocked at another size than 2440 x 1220, matched on material and thickness |
| Rules | `state.rules` | Site and make days, move-in buffer, programmes (45, 55, 75), ₹… a late day, score weights, reserve share, who nests |
| Buffer | `state.rules.buffer` | Horizon (14), wait days (2), minimum gain (1), extra days (3), cross-region rule, reserve for urgent |
| Override | `state.overrides[projectId]` | A person's escalation or hold, who, why, when, and a programme set by hand |
| Purchase | `state.purchases` | A board order raised by a batch for waiting projects or an MSL top-up |
| Batch index | `state.batches` | Each batch made: date, factories, projects, sheets against sheets alone, when pushed, what each machine and stage took |
| Planned | `state.planned` | Projects already in a batch, never planned twice |

## Read in, held in memory

```mermaid
erDiagram
  CATALOGUE ||--o{ MODULE : modules
  HOMEBOOK_ORDER ||--|| PROJECT : "read as"
  PROJECT ||--o{ LINE : lines
  LINE }o--|| MODULE : code
  LINE ||--o{ PART : "drawn by V2 as"
  PART }o--|| STOCK_ROW : board
  SHEET ||--o{ PLACED : placed
  PLACED }o--|| PART : part
  SHEET ||--o{ CUT_STRIP : strips
  CUT_STRIP ||--o{ CUT_PIECE : pieces
  CUT_PIECE ||--o{ CUT_ROW : rows
  CUT_ROW ||--o{ PLACED : parts
  PLAN ||--o{ DECISION : decisions
  DECISION }o--|| PROJECT : project

  CATALOGUE {
    string id
    string source
    datetime pulled_at
    object vocab
  }
  MODULE {
    string code
    string sku_id
    string version_id
    string name
    string category
    object version
  }
  PROJECT {
    string id
    string city
    string status
    date r2p
    date moveIn
    date dispatchDue
    string factory
    number designVersion
    number bomVersion
    bool started
    date promised
    list escalations
  }
  LINE {
    string uid
    string code
    string room
    number w
    number h
    number d
    number qty
    object picks
  }
  PART {
    string id
    string project
    string module
    string name
    number length
    number width
    number thickness
    string board
    string grain
    object band
    list ops
  }
  SHEET {
    string id
    string board
    number length
    number width
    number kerf
    number trim
    number minStrip
    bool turned
    number yieldPct
  }
  PLACED {
    number x
    number y
    number w
    number h
    bool turned
  }
  CUT_STRIP {
    number y
    number width
  }
  CUT_PIECE {
    number x
    number len
  }
  CUT_ROW {
    number y
    number h
  }
  PLAN {
    date date
    list loads
    list stages
    list purchases
  }
  DECISION {
    string project
    string status
    number score
    list why
    object due
    string factory
    object moved
    bool urgent
  }
```

| Entity | Where it lives | What it holds |
|---|---|---|
| Catalogue | `.data/catalogue.json` (`npm run catalogue`), else V2's `packages/engine/fixtures/v1-items.json` | V2's live `nucleus.module@1` modules and the vocabulary that names boards and shades; no costs |
| Project | In memory, from Homebook (`src/homebook.ts`) | An active home's R2P, move-in, dispatch due, factory, locked design's modules, last BOM version, promise and open escalations |
| Line | In memory | One module in the locked design, its size, quantity and shutter shade |
| Part | In memory (`src/parts.ts`) | One panel drawn by V2's geometry: size, board, grain, edge band, holes; PVC skirting goes to "not cut" |
| Sheet, strip, piece, row, placed | In memory (`src/nesting.ts`) | The nest as a beam saw cuts it, checked by `checkNest` in `src/rules.ts` |
| Plan, decision | In memory (`src/planner.ts`, `src/schedule.ts`); a batch's copy in `plan.json` | Each project's status, score, reasons, due dates, factory, move under the buffer rules, and the boards it waits for |

## Files written

```mermaid
erDiagram
  BATCH_INDEX ||--|| BATCH_FOLDER : "batches/<id>/"
  BATCH_FOLDER ||--o{ PROJECT_BOM : "boms/"
  BATCH_FOLDER ||--o{ SAW_FILE : "saw/"
  BATCH_FOLDER ||--o{ DRILL_PROGRAM : "drilling/"
  PROJECT_BOM ||--|| BOM_VERSION_EVENT : "sent to Homebook as"
  FILE_RUN ||--o| UPLOAD : "from"
  SPEND_LINE }o--|| AGENT_CALL : logs

  BATCH_FOLDER {
    json batch
    json plan
    text README
    csv labels
    csv sheets
    html sheets
  }
  PROJECT_BOM {
    string project
    string factory
    string version
    json bom
    csv cutlist
    number sheets_alone
    number sheets_share
  }
  SAW_FILE {
    ptx patterns
    text check
    csv cutting_list
  }
  DRILL_PROGRAM {
    string part_barcode
    string format "mpr or cix"
  }
  BOM_VERSION_EVENT {
    string id "project-factory-bom-batch"
    string type
    string actor "sys:factory"
  }
  FILE_RUN {
    string id
    string source "upload or sample"
    list projects
    string machine
    number sheets
    number cycles
    object agent
    list files
  }
  UPLOAD {
    string name
    string text
  }
  SPEND_LINE {
    datetime at
    string agent
    string scenario
    string model
    number input
    number output
    number usd
  }
```

| Entity | Where it lives | What it holds |
|---|---|---|
| Batch folder | `.data/batches/<id>/` | `batch.json`, `plan.json`, `README.txt`, labels, sheet list, `sheets.html`, saw files with `check.txt`, drilling programs, sheet programs for a nesting machine, a zip |
| Project BOM | `.data/batches/<id>/boms/<project>-bom-v<n>.json` and `-cutlist-v<n>.csv` | Each project's new BOM: programme, boards, shared cut plan, cut list with sheet and place, what was not cut, what was assumed |
| Homebook writes | Homebook's ledger, sent by `pushBatch` | `bom.version`, `factory.assigned`, `factory_file.synced` with stable ids |
| File run | `.data/runs/<id>/run.json` and its files | A run from an uploaded or sample cut list: projects, saw, sheets, cycles, boards turned, agent result, files (PTX, cutting list, labels, drawings, README, zip) |
| Upload | `.data/uploads/<id>.json` | An uploaded cut list's name and text, as exported by the factory's project planner |
| Spend log | `.data/verifier-spend.jsonl` | One line per Claude call: agent, tokens, cost; the cap is checked against it |
| Scenario report | `.data/scenarios/<stamp>/report.json` | Ten stock scenarios: each board's ledger by day, the code check and the verifier's answer |
| Comparison | `.data/compare/<stamp>/` | A cut list through our nest against Cut Rite and OptiPlanning: PTX, check, comparison CSV, drawings, the agent's result |
| Demo | `.data/demo/` | The test batch's own store, batches and `demo-report.json` |
| Sample | `samples/sample-cutlist.csv` (in git) | The ten synthetic test projects as a planner's cut list |
