# SKU Creator V2: technical documentation, as built

*PD's prototype, on his Mac; not a HomeLane system. As built on 8 Nov 2026. What V2 is for and who uses it is in
[prd.md](prd.md); how it was planned is in [v2-architecture.md](v2-architecture.md); running it is in
[operations.md](operations.md); every Nucleus decision is in [nucleus-ingest.md](nucleus-ingest.md). The full data
model, drawn from the schema, is the SKU Creator V2 tab of the Protos ER page (`npm run er` in Protos, then `ER.html`).*

**V2 is one store, one engine and one set of screens, and agents work through the same doors as people.** Every price
is worked out on request from rows that are never edited, so a cost change moves prices without re-versioning an item,
and every write goes through one checked path whoever makes it.

---

## 1. The picture

```mermaid
flowchart LR
  subgraph mac["PD's Mac (127.0.0.1 only)"]
    pg[("Postgres 17\n:4196\n.data/pg")]
    srv["V2 server :4192\npackages/server"]
    web["Screens\npackages/web"]
    sc["SpaceCraft v3 :5199\nCatalogue menu = V2"]
    claude["Claude API\nV2's own key"]
  end
  nucleus["Nucleus dumps\n.data/nucleus (staged)"] -->|npm run nucleus:*| pg
  hls["homelanestore.com\npublic prices and photos"] -->|npm run hlstore:*| pg
  srv <--> pg
  web <-->|/api, signed-in person| srv
  srv -->|/spacecraft/patch.js, /feed, models| sc
  sc -->|/spacecraft/profit: a design's lines| srv
  srv -->|agents: only propose| claude
```

| Process | Where | Started by |
|---|---|---|
| Postgres 17 (embedded, from V2's `node_modules`) | 127.0.0.1:4196, data in `.data/pg` | `npm run pg`, or `npm start` if it is down |
| The server: API, screens, feed, SpaceCraft's patch | 127.0.0.1:4192 | `npm start` (supervised) or `npm run serve:pg` |
| SpaceCraft v3 (a consumer) | :5199 | Protos `npm run up` |

The store also runs on PGlite (`.data/store`), for copies and tests; `Store.open(url)` takes either.

---

## 2. Packages and folders

| Package | What it holds |
|---|---|
| `packages/engine` | The pricing and building engine, pure TypeScript, no I/O. `configure.ts` (an item at a setting: geometry, cut list, drilling, quantities, BOQ), `price.ts` (quantities × rates × markup, layers, selling rates), `nucleus.ts` and `nucleusPrice.ts` (Nucleus's bill and pricing), `offers.ts`, `lists.ts` (price lists), `lock.ts` (quoted-price locks, snapshot diffs), `skeleton.ts` (the cost-free card consumers get), `hds.ts` (HDS margin lines) |
| `packages/geometry` | The geometry IR, generators, GLB and SVG out |
| `packages/store` | The store: `store.ts` (rows, versions, items, change log, caches), `items.ts` (proposals, publish, feed), `publish.ts` (version publish, snapshots), `check.ts` and `itemCheck.ts`, `sets.ts`, `masters.ts`, `access.ts`, `undo.ts`, `projects.ts`, `agents.ts`, `erp.ts`, `families.ts`, `draft.ts`, `sweep.ts`, `policy.ts`, `rules.ts`, `shadecard.ts`, `schema.ts`, `db.ts` (PGlite or Postgres) |
| `packages/server` | One HTTP server: `server.ts` (security, compression, static files, caches), `api.ts` (every `/api` route), `spacecraft.ts` (patch, feed client, profit), `platform.ts`, `configurator.ts`, `drawings.ts`, `factory.ts`, `create.ts`, `main.ts` |
| `packages/web` | The screens: React, built with esbuild into chunks per screen (`build.mjs`) |
| `packages/agents` | The agents and their tools: `agents.ts`, `runtime.ts`, `claude.ts`, `tools.ts`, `ledger.ts`, `offers.ts`, `create.ts`, `shadecard.ts`, `sources.ts` |
| `packages/nucleus` | The Nucleus ingest: staging, the 29 rules, masters, costs, families, construction, sizing, pricing, SAP, shades, the watch |

| Folder | What it holds |
|---|---|
| `hlstore/` | The HomeLane Store import: `prices.ts`, `catalogue.ts`, `build.ts`, `ingest.ts`, `looks.ts`, `photos.ts` |
| `phase0` to `phase6` | Each phase's scripts and exit test, with `RESULTS.md` |
| `continuous/` | One round of every phase's test and the real store's invariants, on copies |
| `tools/` | `start.ts` (the service), `pg.ts`, `pg-lib.ts` (clone, dump, restore), `pg-backup.ts`, `pg-restore.ts`, `snapshots-compact.ts`, `perf.ts`, `continuous.ts` |
| `.data/` (not in git) | The store, Postgres, backups, logs, media, the token, `pg.url`, staged dumps, agent spend |

---

## 3. The data model

28 tables in 9 groups. The ER page draws them with every declared key and 11 links the schema doesn't declare.

| Group | Tables | What holds there |
|---|---|---|
| Price versions | `price_version`, `cost_rate`, `policy_row`, `version_cost`, `version_policy`, `version_check` | Costs and policy are rows never edited; a version is the set it holds |
| Items and what is live | `item`, `publication`, `proposal`, `change_set`, `snapshot` | Item versions as JSON; one live per SKU; drafts; sets; what consumers get |
| Masters and SAP | `master_row`, `master_current`, `master_request`, `erp_mapping` | Versioned masters with a current pointer; requests for an approver; SAP fields |
| The feed | `outbox`, `consumer_cursor` | What consumers are told, in order, and how far each read |
| People and approval | `person`, `role`, `approval_rule` | Who may do what; the approval policy |
| Agents | `agent_run`, `agent_step`, `sweep` | Each run and step with its cost; the Checker's sweeps |
| Activity | `change` | Every change with before, after, evidence and reason; an undo points at what it takes back |
| Project profit | `project`, `cancel_stage` | Each design priced through V2; the cancellation model |
| Housekeeping | `kv`, `store_rev` | Settings; a count per cached table |

```mermaid
erDiagram
  price_version ||--o{ version_cost : holds
  price_version ||--o{ version_policy : holds
  cost_rate ||--o{ version_cost : "is held by"
  policy_row ||--o{ version_policy : "is held by"
  cost_rate |o--o| cost_rate : replaces
  policy_row |o--o| policy_row : replaces
  price_version |o--o{ price_version : parent
  price_version ||--o{ version_check : "checked by"
  item ||--o| publication : "live version"
  price_version ||--o{ publication : "joined on"
  item ||--o{ proposal : "drafted as"
  change_set |o--o{ proposal : groups
  price_version ||--o{ snapshot : "sent as"
  snapshot |o--o| snapshot : "diff from (base)"
  master_row ||--o| master_current : current
  role ||--o{ person : holds
  agent_run ||--o{ agent_step : steps
  agent_run |o--o{ proposal : made
  change |o--o| change : undoes
```

The rules the schema enforces:
- **Rows are never edited.** Triggers refuse an update or delete on `cost_rate`, `policy_row` and `master_row`; a change writes a new row that `replaces` the old.
- **Only New changes.** A trigger refuses an insert or delete in `version_cost` or `version_policy` unless the version is New. One exception: publishing an item may add its own `item.*` cost row to Latest when Latest has none for that key (`v2.additive`), which moves no other price.
- **One New, one Latest.** Two partial unique indexes.
- **Caches know when they are stale.** Statement triggers move a count in `store_rev` on every change to `item`, `publication`, `version_cost` and `version_policy`. Each process reads the counts in one query and keeps its caches (item versions, the live list, price versions) until they move, so two processes on one Postgres stay right.
- **Policy layers** are `general`, `class`, `channel`, `brand`, `order`, `rule`, `offer`, `nucleus`, `list` and `hds`, held by one check constraint. The schema runs whole on every open and re-adds that check several times as it grew, so every one of those adds names every layer: a check naming fewer layers than the rows hold fails the open (found 8 Nov, when the first `hds` rows went in).

---

## 4. The engine and pricing

1. **Configure.** `configure(item, settings, context)` builds the item at a setting: its geometry, cut list, drilling, and its quantities (board area by material slot, edge length, hardware counts, services). The factor of the price list that applies is worked out once, at the top.
2. **Price.** `priceQuantities` multiplies quantities by the price version's rates for the city (a rate index kept per rates array and city), then applies the layers: the class markup set from the margin floor, the channel, the brand, the list factor.
3. **Nucleus's way.** A Nucleus module is priced by Nucleus's own bill for the configuration chosen (`nucleusChoice`, `nucleusBill`): its markups and 18 pricing rules are rows of the `nucleus` layer. Nucleus's selling price wins over the margin floor (PD's decision), and the margin is shown.
4. **Store items.** A HomeLane Store item is priced at its Bangalore selling price, held as its own `item.*` cost row; `priceBySelling` applies the list factor.
5. **Locks.** A quoted line keeps its price (`lock.ts`); a snapshot diff says what moved between two versions.

What comes out for consumers is the **skeleton**: every live item priced, with no cost, no margin and no rate.

---

## 5. Changes, approval and publishing

```mermaid
stateDiagram-v2
  [*] --> draft: a person or an agent proposes
  draft --> checked: item check (rulebook, cities, brands, finishes)
  checked --> checked_in: core design checks a new module in
  checked --> approved: a person with items.approve (not its maker)
  checked_in --> approved
  approved --> published: items.publish
  checked --> refused
  approved --> refused
  published --> [*]
```

- **The item check** (`itemCheck.ts`) builds every setting the item allows, each slot finish, every city and brand, against the rulebook and the catalogue rules, on Latest. **No worse than today**: an item that fails today goes live when its live version fails the same way and nothing new is found.
- **Four eyes.** Nobody approves or checks in their own work, unless their role holds `approve.own`.
- **Change sets** (`sets.ts`): kinds `bulk`, `retire`, `shades`, `masters`, `items`, `withdraw`, `close`. Each item's new version is a proposal of the set; the set is checked item by item and approved, published and undone once.
- **Design trials** (`designs/scripts/trial.ts`, `npm run designs:trial`, 9 Nov 2026): the same sofa drawn from one brief (the kit and building blocks as code, its sizes, seat height and legs, three store photos) by Opus, Sonnet and Haiku on Claude's API with V2's key (each call in the spend ledger, a run capped at $6 inside the $20), each seeing its front, side and plan drawn and fixing it once; a model's code runs sealed (`node:vm`, only the kit and blocks, no code from strings, 2 s). Each result keeps its parts and every fabric's colours in `designs/trials/<run>/`; `server/src/trials.ts` draws them (`/api/trials`, `/api/trials/:run/:sofa/:by/front.svg|model.glb?fabric=`) without running any model's code; the Design trials screen shows them side by side with V1's live design.
- **A fixed item's design** (`items.ts` `ItemEdit.design`, 9 Nov 2026): `{ generator, params, dims?, source }` draws a fixed item (a sofa, bed, appliance) by a `kinds: ['fixed']` generator with those values as its defaults, keeping `source` as its `design` evidence; `null` takes the drawing off; a module is refused. `designs/scripts/fixed.ts` (`npm run designs:fixed`, `-- --propose` on a copy, `--publish`, `--real`) maps the live HomeLane Store's HomeLane sofa and bed variants to V1's designs (`furniture.hlSofa@1`, `furniture.hlBed@1`) by their names, and draws three items in every group of fixed items with fewer than three drawn (`appliance.storeLarge@1`, `furniture.storeBedroom@1`, the store's sofa, TV), colours from a fabric's name, a colour word or the photo; its plan is `designs/fixed-plan.csv`. Items with a real model (not a `proxy.*` box) come first on Items and in the Catalogue, and carry a 3D mark; a store family's page shows the first drawn variant in 3D.
- **Sofas modelled the V1 way** (`generators/sofaDesign.ts`, `furniture.sofaDesign@1`, 9 Nov 2026): the store's other makers' sofas drawn with V1's upholsterer's kit (`hlsofa/kit.ts`), one file per design in `sofadesigns/designs/` holding its spec (maker, store families, legs, seat height, every piece's size, where each figure comes from) and its build of one piece; sets (`set_211`, `set_311`, `set_32`, `set_321`, an L shape with its ottoman) are laid out by the generator, side pieces turned to face in (`sofadesigns/turn.ts` combines a part's own turn with the piece's). Each design is drawn to the store's photos (`designs/scripts/sofa-photos.ts` keeps them in `.data/sofa-photos/`) and checked against them with V1's software renderer (`designs/scripts/render.ts`, copied from v1). Fabrics are read off every variant's photo by Haiku (`designs/scripts/sofa-fabrics.ts` with `lib/photo-colour.ts`; generated `sofadesigns/fabrics.ts`, every reading in `designs/sofa-fabrics.json`); `designs/scripts/sofas.ts` maps each store variant to its design, configuration (`sofaConfigOf`, from its seating and name) and fabric, and makes the change set (`--propose` on a copy, `--publish`, `--real`). V1's HomeLane fabrics take their sofas' photographed colour where three or more photos agree (`designs/scripts/hl-colours.ts`, generated `hlsofa/photoColours.ts`), else V1's swatch.
- **Photoreal materials** (`server/src/glb.ts`, 9 Nov 2026): every fabric or wood part carries its weave as a normal map and its tone (`fabricToneMap`) as a base colour texture, the colour lifted by the tone's mean so it still averages to its own colour; `withSheenAndCoat` writes velvet's, chenille's, linen's and boucle's sheen (`KHR_materials_sheen`, the cloth's own colour a little paler) and leather's and wood's coat (`KHR_materials_clearcoat`) from `FABRIC_LOOK`, named only in `extensionsUsed`. Wooden legs carry the wood's grain (`legSurface`).
- **Publishing an item** writes its `publication` row, updates the snapshot incrementally and adds one `outbox` event. It also proposes the item's ERP mapping.
- **Publishing a price version**: New is checked (`check.ts`: every live item priced on it, what got worse, any list under the margin floor), then becomes Latest, the old Latest becomes Old, and one event goes out.
- **Snapshots** (`publish.ts`): built incrementally with a memo per item, identified by a part-wise hash (`snapshotId`). Each is stored whole or as its difference from the one before (`base`, `depth`), at most 40 steps from a whole one; `snapshotOf` replays the differences. `npm run snapshots:compact` rewrites old whole ones as differences.
- **The approval policy** (`policy.ts`): 7 rules that would let low-risk checked work through under the policy's name. All start off; switching one on is PD's.
- **Undo** (`undo.ts`): every change in `change` can be undone, which is a change of its own pointing at it. A whole change set undoes as one.

---

## 6. People, roles and access

Every `/api` request carries a signed-in person (the screens' cookie, then an HMAC of the person signed with the token,
kept 30 days) or the bearer token (scripts act under the name they give; `agent:*` names act as the Agent role).
`hideCosts()` strips cost, margin, rate and markup fields from every answer to a role without `see.costs`.

22 capabilities (`access.ts`). ★ the Agent role may hold it; § held to the role's categories if set.

| Group | Capabilities |
|---|---|
| See | `see.costs`★, `see.activity`★, `see.agents`★, `see.factory`★ |
| Make | `items.draft`★§, `masters.edit`★, `masters.retire`★, `prices.edit`★, `erp.propose`★, `checks.run`★, `agents.run` |
| Approve | `items.checkin`§, `items.approve`§, `items.publish`§, `masters.approve`, `prices.publish`, `erp.approve`, `approve.own` |
| Undo | `undo.own`, `undo.any` |
| Admin | `people.manage`, `roles.manage`, `policy.manage` |

| Built-in role | Capabilities |
|---|---|
| Admin | all 22, set again on every open |
| Approver | the 4 See, `checks.run`, `items.approve`, `items.publish`, `masters.approve`, `prices.publish`, `erp.approve`, `undo.any` |
| Creator | the 4 See, `items.draft`, `masters.edit`, `masters.retire`, `prices.edit`, `erp.propose`, `checks.run`, `agents.run`, `undo.own` |
| Core design | `see.factory`, `see.activity`, `see.agents`, `checks.run`, `items.checkin` |
| Viewer | none: it reads the catalogue, priced, with no cost |
| Agent | `see.costs`, `see.factory`, `items.draft`, `masters.edit`, `prices.edit`, `erp.propose`, `checks.run` |

Seeded: PD as Admin; `agent:engineer`, `librarian`, `buyer`, `erp`, `checker`, `offers`, `create`. Nobody can give a role
above their own or switch themselves off, and someone can always manage people and roles. 5 wrong passcodes in a minute
gets a 429.

---

## 7. The HTTP API

| Area | Routes | Who |
|---|---|---|
| Public (any page on this Mac, no sign-in, no cost) | `GET /health`, `/feed?after&wait&consumer`, `/snapshot/latest`, `/snapshot/:id`, `/engine.js`, `/media/*`, `/spacecraft/patch.js`, `/status`, `/unit`, `/model`, `/icon`; `POST /spacecraft/profit` | anyone local |
| Session | `POST /api/session`, `/api/session/end`, `/api/me/passcode`; `GET /api/me` | the screens |
| Items | `GET /api/items`, `/api/items/:sku[/price\|/model.json\|/model.glb\|/icon.svg\|/version]`; `POST /api/items`, `/items/draft`, `/items/:sku/edit` | members; drafting needs `items.draft` |
| Families | `GET /api/families/twins\|aliases`; `POST /api/families/fold` | members; folding needs `items.publish` |
| Proposals | `GET /api/proposals[/:id]` (newest 500, `?open=1` the open ones); `POST …/check`, `/checkin`, `/send-back`, `/approve`, `/refuse`, `/publish` | by capability, with four eyes |
| Change sets | `GET /api/sets[/:id]`; `POST /api/sets/preview`, `/api/sets`, `…/check\|approve\|refuse\|publish` | by kind and capability |
| Price versions | `GET /api/versions[/:id]`; `POST /api/versions/new`, `/:id/cities`, `/:id/check\|publish\|drop` | `prices.edit`, `checks.run`, `prices.publish` |
| Costs, policy, rules, offers | `GET/POST /api/costs[/bulk\|/remove]`, `/api/policy[/bulk]`, `/api/rules[/param]`, `/api/offers[/suggest\|/preview\|/chat]`, `/api/approval-policy[/rule\|/apply]` | `see.costs` to read costs; `prices.edit` to write |
| Masters | `GET /api/masters…`, `/masters/requests`; `POST /api/masters`, `/masters/requests/:id/approve\|refuse\|withdraw`, `/api/shades/read`, `/api/inbox` | `masters.edit`, `masters.approve` |
| ERP | `GET /api/erp…`; `POST /api/erp/propose`, `/erp/:id/approve`, `/erp/hsn` | `erp.propose`, `erp.approve` |
| People and roles | `GET /api/admin/access`; `POST /api/admin/roles[/remove]`, `/admin/people[/passcode]` | `roles.manage`, `people.manage` |
| Activity | `GET /api/activity`; `POST /api/changes/:id/undo` | `see.activity`; `undo.own` or `undo.any` |
| Agents | `GET /api/agents`, `/agents/runs[/:id]`; `POST /api/agents/run`, `/api/checker/sweep`; `GET /api/create`; `POST /api/create/draft`, `/create/chat` | `see.agents`, `agents.run`, `checks.run`, `items.draft` |
| Ask | `POST /api/ask` (message, history, screen); `GET /api/me` says whether it is ready | any member; it reads as them |
| Configurator, drawings, factory | `GET /api/items/:sku/configure`, `/drawings[.glb]`, `/drawings/cutlist.csv\|bom.csv\|panels.dxf\|pack.html`, `/factory.json\|dxf\|csv`; each takes `steps` (a size's steps tried, as JSON) | members; factory files need `see.factory` |
| The Configurator's module agent | `GET /api/items/:sku/rules` (the rulebook's findings on a live item as built), `POST /api/items/:sku/agent {message, history, setting, pictures}` (Claude reads as the person; proposes cards; previews a steps change only) | members read the rules; `agents.run` to talk; a card is made by the person's own `items.draft` route |
| Catalogue | `GET /api/catalogue` (departments, groups, counts), `/api/catalogue/families` (dept, group, q, source, brand, price, width, finish, product, sort, offset, limit; facets; `price_brand`, `price_city` for whose prices), `/api/catalogue/family/:id`, `/api/catalogue/photo/:sku/:n.jpg`; departments in `data/catalogue/departments.json` | members; no cost, nothing closed |
| Cities and brands | Lists stack in four levels (engine `lists.ts`: `listsFor`, `stackFactor`; ids `all-everywhere`, `<brand>-everywhere`, `all-<city>`, `<brand>-<city>`; Bengaluru takes no city list). `GET /api/pricebook` (brands and their layers, every city, each list in Latest and New, Nucleus's city factors), `GET /api/prices?skus=&brand=&city=[&on=new]` (items priced by the engine for a brand in a city; cost and margin only with `see.costs`), `POST /api/pricebook/nucleus {brand, cities?}` (Nucleus's cities as a brand's lists, into New); a list itself is written with `POST /api/policy {layer: 'list'}` | members read; `prices.edit` to write |
| Canvas, accessories, review | `GET /api/items/:sku/drawings/inspect.glb` (the setting, `holes=1`: every part named in its node's extras, internals, holes tied to their boards); `GET /api/accessories`, `/api/accessories/items?key=`; bulk sets take `edit.accessories` and `where: { has, category }`; `GET`/`POST /api/proposals/:id/review` | members; `items.draft` to change; `checks.run` to review |
| Size steps kept | `POST /api/items/:sku/steps/preview`, `/api/items/:sku/steps` (axis, step, scope `item` or `category`, reason): one bulk change set | `items.draft`, held to its categories |
| Platform, analytics, pictures | `GET /api/platform`, `/platform/:sku.jpg\|svg\|glb`, `/api/analytics`, `/api/pictures/missing.csv` | members; analytics sections follow capabilities |
| Projects | `GET /api/projects[/:id]`; `POST /api/projects/profit`, `/projects/:id/stage`, `/api/cancel-model` | `see.costs`; `prices.edit` to change |

Writes go through one queue, so two never interleave (offers preview and the two chats excepted).

---

## 8. The screens

19 screens behind one sign-in, routed by hash (`#/items/:sku`), each loaded when first opened.

| Screen | Shows | Gate |
|---|---|---|
| Module Platform | every open live item, photo or drawn model, no costs | member |
| Items | live items, price, margin (for `see.costs`), 3D, BOQ, edits | member |
| Configurator | an item at a setting, priced, why each option is or isn't offered | member |
| Drawings | 3D with holes, elevations, section, plan; cut list and BOM for `see.factory` | member |
| Create | ask Claude for a module | `items.draft` |
| Projects | project profit, gross margin three ways | `see.costs` |
| Analytics | what V2 holds; margins and agents for the roles that see them | member |
| Check-in | the core design queue | member |
| Masters, Looks | boards, finishes, shades (in 3D), hardware; shade cards | member |
| Offers | finish rules and their conversation | member |
| Costs, Policy | unit costs by city; markups and layers | `see.costs` |
| Rules, Versions | rule tiers; New, Latest and Old, check and publish | member |
| Approvals | everything waiting, with the change sets | member |
| Activity | every change, with undo | `see.activity` |
| Agents | runs, steps, spend | `see.agents` |
| Admin | people and roles | `people.manage` or `roles.manage` |

---

## 9. The agents

Agents are members with names (`agent:engineer` and so on) holding the Agent role. They call the same functions the
screens call, through tools, and only propose: `notAgent()` refuses an agent's approve, publish or undo in the store
itself, and capabilities marked `agent:false` are dropped from any agent.

| Agent | What it does | Tools | What it may write | Started from |
|---|---|---|---|---|
| Engineer | Drafts a new module from HomeLane's drawings | find_items, get_item, find_shades, read_pages, draft_item, revise_draft, describe_model, finish | An item proposal, graded by the Checker at once | Agents screen (`POST /api/agents/run`) |
| Librarian | Drafts a fixed item from a product sheet; reads a vendor's shade card | as the Engineer; for a card: finishes, known_shades, report_shades | An item proposal; for a card, rows for a person to put in | Agents screen; Masters' shade card panel |
| Buyer | Fills costs from quotes and sheets | list_costs, set_cost, read_pages, finish | Cost rows into New (New is then checked; publishing it is a person's) | Agents screen |
| ERP mapper | Proposes an item's SAP fields | get_item, get_erp, find_nucleus_erp, propose_erp, finish | A proposed SAP mapping | Agents screen |
| Offers | Turns a sentence into finish rules | offer_rules, find_shades, preview, propose, answer | Nothing: it shows a card; the person presses Put in New | Offers screen (`POST /api/offers/chat`) |
| Create | Makes a module by asking, from the dump only | find_modules, get_module, find_shades, try_setting, show_live, draft_module, revise_draft, describe_model, propose, answer | A draft; the server decides what may be made | Create screen (`POST /api/create/chat`) |
| Checker | Grades every draft high, medium or low risk; sweeps the catalogue | none: it is code, no model | Findings and grades | every draft; Agents screen's Sweep now |
| Checker's review | Reviews a new module for the core design team from the canvas's six pictures and its drawings, drilling, price against its source module and evidence; recommends check in, send back or look closer (8 Nov 2026) | the_draft, its_drawings, its_model, price_at, a_live_module, report (reads only, as the person who asked) | A recommendation on the run; never checks in | Check-in's "Review with Claude" (`checks.run`) |
| Ask | Answers any signed-in person's question about the catalogue | catalogue_facts, find_items, get_item, price_at, find_shades, whats_waiting, recent_changes, project_profit, answer; for a role with `items.draft`, propose_change | Nothing: its reads go out as the person asking; a proposed change set is previewed only, and the person makes it | the Ask panel beside every screen (`POST /api/ask`) |

- **The model.** `claude-opus-5-5` through the official SDK (`@anthropic-ai/sdk`), not streamed, with prompt caching and an effort per agent. The key is V2's own, in `~/.protos/sku-creator-v2.env`, read on each call; without it the screens don't offer agents.
- **Spend.** Each call's tokens and cost go into `agent_step` and `agent_run`; real calls also go into `.data/agent-spend.jsonl`. Before each call the runtime checks the caps: $2 a run, $10 a day, $20 in all (`DEFAULT_CAPS`, store key `agent_caps`). A run that would pass one stops. $3.38 spent so far, all agents.
- **Ask reads as the person, not as the Agent role.** Every other agent reads as itself, and the Agent role holds `see.costs`; Ask's reads go through `get()` with the asking person's actor, so `hideCosts()` and the role checks apply to it as to their screens. Sizes come from the live item versions (no cost in them). It may post only `/api/sets/preview`, and only for a role with `items.draft`.
- **Tests** never spend: `scripted()` answers each call from a list of functions, and nothing it does reaches the ledger.

---

## 10. SpaceCraft

- **The patch.** `GET /spacecraft/patch.js` is a script SpaceCraft v3 loads after its own release file when its Catalogue menu says V2 (`prototype-3/js/catalogue_menu.js` and one line in its `editor.html`). It replaces each unit V2 holds with V2's entry, priced by its engine, adds V2's new families, closes canvas units V2 closed or doesn't hold for fresh designs (`followV2`, decision 23), and names the V2 family most like each (`placeOf`, rule `sc.place.nearest`). It is built from the snapshot and cached until the snapshot or SpaceCraft's release changes; it leaves out the HomeLane Store's own items.
- **A place of its own.** A unit no canvas unit is like (rule `sc.place.own`, 15 Nov 2026) takes the room and group its purpose and class say (a grain trolley a kitchen base unit, a built-in oven and microwave tall a kitchen tall unit, a bar unit Living / Bar, a toy or book unit Bedroom / Kids, a bed unit Bedroom / Bed), a role of its own named for them (`kTrolleyBase`, `kMicroOvenTall`, `barWall`, `kidsToyBase`) and the height off the floor of the canvas units of its kind. It is offered to a designer only (`offer_only`); no rule lays it. Fillers, panels and skirting still follow their own line, and showroom display stands are not sent. 179 units took one on 15 Nov 2026.
- **The feed client** in the patch long-polls `/feed` (25 s waits) and offers Reload when an item, a version or a change set goes live.
- **Models** of V2's units are fetched when placed (`/spacecraft/unit`), kept once made (the last 400).
- **Profit.** Every 5 seconds, once a design has settled and changed, the client posts its lines (each unit's list price and discount, services, design fee) to `/spacecraft/profit`; V2 costs them and keeps the project. Nothing that comes back carries a cost. Practice homes and test-plan checks are not sent.
- **Saved designs** keep their prices on V2, except a unit V2 makes at another size (Nucleus's base units are 820 mm high, not 830), which takes V2's size and price.

---

## 11. Data in

**Nucleus** (`packages/nucleus`, `npm run nucleus:*`; the plan and every decision in [nucleus-ingest.md](nucleus-ingest.md)):
- The preprod dumps are staged under `.data/nucleus` without their credential tables, which are never read (`nucleus:stage`).
- 29 rules decide every error in them (`nucleus:rules`); nothing is fixed by hand.
- Stages: N1 masters crosswalked, N2 base prices as rate rows, N3 modules as families, N4 constructions as data, N5 to N8 Nucleus's own bill, shadow prices, SAP codes, the other cities' factors and the watch, N9 the pricing layer, N10 and N11 the whole catalogue priced from the dump with no fallback.
- Each stage writes into New or as change sets, checked and approved like any other change.

**The HomeLane Store** (`hlstore/`, `npm run hlstore:*`):
- Its public GraphQL catalogue read as Bangalore lists it (`hlstore:catalogue`); vendor and transfer prices are never read.
- Prices first into New and published (`hlstore:prices`), then the items built (`hlstore:build`) and ingested as change sets by category (`hlstore:ingest`).
- Photos copied from the store's `/media` into `.data/media/photos` at a card's size (`hlstore:photos`).

---

## 12. Project profit

- Each project's lines are costed in this order: Nucleus's bill, the item's own cost rows, the store item's assumed cost, the HDS line's assumed cost, v1's cost as SpaceCraft's quote holds it, the design fee at no cost, else none. Every cost says its basis.
- An item line is costed by the version the design sent (a saved design keeps its version); where that version has no cost in V2, by the SKU's live version at the same size, and the line says so. Each line keeps its size and the version it was costed by, and lists each axis its item isn't made at (`off_size`; the totals count them).
- An assumed cost (`engine/hds.ts`): where the price version holds the `hds` layer (HomeLane's HDS Margin Monitor lines), a list price without GST times its line's cost to MRP (1 less its margin on MRP), so a line sold at its own discount gives its margin on order value back. A store item's own cost input counts as assumed when its source says HDS or assumed; a buying price is kept. A version without the layer costs as it did before 8 Nov (the list price less the line's margin on order value).
- Buckets: modular, services, furniture, furnishings, appliances, design fee. Stages: quoted, booked, measured, designed, production, dispatched, installed.
- The gross margin across projects is worked out 3 ways: if all are delivered, as things are, and as expected with the cancellation model (`cancel_stage`: the share cancelled at each stage, paid, refunded and cost spent, every number labelled assumed).

---

## 13. Speed

| What | How | Measured at 33,084 items |
|---|---|---|
| Configure one item | rate index per rates array and city; versions cached by revision | 7 to 12 ms |
| The Items list | priced once per snapshot, only what moved repriced, kept brotli-compressed | 1.9 MB sent, 0.1 s |
| The screens | split per screen; three.js only where a model shows | 44 KB first script |
| SpaceCraft's patch | built at start, kept per snapshot | 0.9 MB, built in about 11 s |
| Publish an item | incremental snapshot stored as a difference | under a second |
| Start | the heavy lists worked out ahead | about 15 s |

`npx tsx tools/perf.ts` measures it.

---

## 14. Security

- Binds 127.0.0.1 only and answers only the names `127.0.0.1`, `localhost` and `[::1]` (a 421 otherwise, against DNS rebinding).
- A POST from another site's page is refused (403). The token is compared in constant time. A body is capped at 64 MB.
- Database and code faults are logged with where they happened; the page is told only that one happened.
- Public paths carry no cost. Costs reach only roles with `see.costs`.
- Never printed or copied: `.data/token`, `.data/pg.url`, `~/.protos/sku-creator-v2.env`.
- Open: the Admin person has no passcode.

---

## 15. Tests

| Kind | What | Count |
|---|---|---|
| Unit and integration (`npm test`, node:test) | engine, store, server (Ask's 5 among them), agents, nucleus | 138 |
| Phase exits | phase 1 parity (931 of 931), phase 2 laminate, phase 3 SpaceCraft (3 to 4 s), phase 4 screens, phase 5 agents (10 cases, scripted), phase 6 Nucleus check (176 of 176) | 6 |
| Continuous (`npm run continuous`) | every phase's test and the real store's invariants, on a live clone | last round green: 10 passed, 2 skipped, 9 of 9 invariants |

Every test that writes runs on a copy: a PGlite folder or a clone of the Postgres store (`pg-lib.ts` `cloneDb`), dropped after.

---

## 16. What changed in the code at each pass

| Pass | Where in the code |
|---|---|
| Phase 1: the engine | `packages/engine` (configure, price, nucleus), `phase1/parity.ts`, `bundle.ts` |
| Phase 2: price versions | `packages/store` (`store.ts`, `schema.ts`, `seed.ts`, `publish.ts`), `phase2/` |
| Phase 3: publish and the feed | `items.ts` (proposals, outbox), `server.ts` (`/feed`, `/snapshot`), `spacecraft.ts` (patch), SpaceCraft's `editor.html` |
| Phase 4: the screens | `packages/web`, `api.ts`, `undo.ts`, `masters.ts`, `rules.ts` |
| Phases 5 and 6: agents and the factory | `packages/agents`, `agents.ts`, `sweep.ts`, `erp.ts`, `families.ts`, `factory.ts` |
| Roles and people | `access.ts`, the `role` and `person` tables, the Admin screen, `hideCosts` |
| Finishes by rule, Offers agent | `engine/offers.ts`, `store/offers.ts`, `agents/offers.ts`, the Offers screen |
| Change sets, no worse, shade cards, approval policy | `sets.ts`, `itemCheck.ts`, `shadecard.ts`, `policy.ts` |
| Nucleus N0 to N11 | `packages/nucleus`, `engine/nucleusPrice.ts`, the `nucleus` policy layer |
| Configurator, drawings, Create, Platform, Analytics | `configurator.ts`, `drawings.ts`, `create.ts`, `agents/create.ts`, `platform.ts`, the screens |
| New families on the canvas; V2 followed fully | `spacecraft.ts` (`placeOf`, `followV2`), SpaceCraft's `js/hl_catalogue.js` |
| The HomeLane Store | `hlstore/`, `draft.ts` |
| Postgres and scale | `db.ts`, `store_rev` and its triggers, caches in `store.ts`, `engine/price.ts` rate index, incremental snapshots with differences |
| Price lists, profit, pictures | `engine/lists.ts`, the `list` layer, `projects.ts`, `engine/hds.ts`, `platform.ts` photos |
| The 3 corrections (8 Nov) | the `hds` layer and `npm run hds:policy`; `npm run sizes:steps` (change set #152, rule numbers in `pv-2026-11-08-2`); `projects.ts` costing by the live version and `off_size` |
| Ready to run | `server.ts` (compression, ETags, caches, Host and Origin checks), `web/build.mjs` (splitting), `tools/start.ts`, `pg-lib.ts`, backups |
| SpaceCraft's Catalogue menu | SpaceCraft's `js/catalogue_menu.js`, `js/hl_catalogue.js`, `js/kept_prices.js`; `spacecraft.ts` (no practice homes) |
| Ask V2 | `agents/src/ask.ts`, `api.ts` (`/api/ask`, `/api/me`'s `ask`), `web/src/AskPanel.tsx`, `server/test/ask.test.ts` |
| A Nucleus module made at the size asked (8 Nov) | `geometry/src/generators` (`asAsked` on the generator, `settingAt`, `resolveParams`' `steps`), `engine/configure.ts` (`nucleusSetting` held to the range), `geometry/src/cover.ts` (`offSizeOf`, from `projects.ts`), `api.ts` (`/price`'s `off_size` and `at`), `server/test/off-size.test.ts` |

---

## 17. Known gaps

- The HomeLane Store's items don't reach SpaceCraft: the patch is one file, and they need the catalogue served in parts.
- Bengaluru only; the other cities' factors are not live.
- Store items' costs are assumed until Valence gives buying prices; the cancellation model is assumed.
- Nucleus has no price for some choices; items with them are closed or not offered.
- The real-Claude run of phase 5's exit test has not been run (it spends from the $20).
- Ask shares the agents' spend caps ($2 a run, $10 a day, $20 in all), so it can't serve many people yet.
- Backups sit on the same disk as the store.
