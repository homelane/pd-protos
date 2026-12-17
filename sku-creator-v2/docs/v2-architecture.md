# SKU Creator v2: how we build it

*Draft for PD's review, and the companion to the spec, [v2-catalogue-and-pricing.md](v2-catalogue-and-pricing.md). SKU Creator is PD's prototype, not a HomeLane system.*

**The governing thought.** v2 is one store, one engine and one set of screens, and agents work through the same doors as people. The spec's goals all come from 4 design choices:

1. **One engine that runs everywhere.**
   - It is one pure TypeScript package. SKU Creator, SpaceCraft (in the browser and headless), the workers and the factory outputs all call the same code.
   - So a model, a cut list and a price can't disagree.
2. **Price is quantities × rates.**
   - The engine works out an item's quantities once for each size: board area by material slot, edge length, hardware counts and services.
   - Pricing a finish, city or channel is then only a multiplication by that price version's rates.
   - This keeps an item's check to seconds and the whole catalogue's check to minutes.
3. **Additive changes join Latest; anything that touches a live item makes a new version.**
   - Adding something changes no existing price, so a new item can go live within minutes.
   - Prices for everything already live stay versioned.
4. **Agents have no private path.**
   - They call the same API, under the same workflow rules that the database enforces for people.
   - The approval policy decides what an agent may finish on its own.

## The picture

```mermaid
flowchart LR
  subgraph In[Sources]
    D[Drawings, vendor sheets, photos]
    RC[Rate cards]
    NX[Nucleus export]
    ST[Store and Valence items]
  end
  subgraph Agents
    LB[Librarian]
    BY[Buyer]
    EN[Engineer]
    CK[Checker]
    ER[ERP mapper]
  end
  subgraph People
    CT[Category team]
    PO[Price owner]
  end
  subgraph SC[SKU Creator v2]
    UI[Web screens]
    API[Catalogue API]
    DB[(Catalogue store)]
    ENG[[Engine]]
    JOB[Job runner]
    PUB[Publisher and feed]
  end
  subgraph Out[Consumers]
    SP[SpaceCraft: canvas, v4, v5, deployed build]
    HB[Homebook]
    FC[Factory: cut list, DXF]
    SAP[ERP]
  end
  D & RC & NX & ST --> LB & BY & EN
  LB & BY & EN & CK & ER --> API
  CT & PO --> UI --> API
  API --> DB
  API --> ENG
  JOB --> ENG
  JOB --> DB
  API --> PUB --> SP & HB & FC & SAP
  SP -. runs the same engine .- ENG
```

## The components

| Component | What it does | In v1 today | New in v2 |
|---|---|---|---|
| **Catalogue store** | Holds the 6 layers, the workflow, every change and who made it | Postgres (PGlite) with SKUs, versions, parameters, material slots, finishes, shades, hardware, price lists, releases, switches, approvals and agent runs | Costs by city and date, policy layers, construction rules as rows, the price version, item publication, the change log with undo |
| **Engine** (`packages/core`) | Builds, costs, prices and checks any configuration | Generators to IR, cut list, drilling, GLB, drawings, `costSku`, the price rule, rules and `buildCheck` | A quantities step split from pricing, the BOQ as one output, pricing by selling rates, one browser bundle for SpaceCraft |
| **Catalogue API** (Fastify) | Every read and write, for people and agents alike | REST for SKUs, versions, workflow, control, creator chat and exports | Layer endpoints, `configure` and `check`, item publish, price version publish, the feed |
| **Job runner** | Runs checks, builds models, sweeps | `check:catalogue` and scripts run by hand | A queue in Postgres, with engine work in worker threads |
| **Agent runtime** | Runs the 5 agents on request, on events and on a schedule | Create chat (20 tools), Ask the catalogue, extraction runs, Claude's review | One runtime: agent definitions, triggers, spend caps, and the approval policy as their scope |
| **Web screens** (React) | Where people and agents work on the same records | 15 pages, among them Workbench (the Category check), Catalogue, Modules, Create, Editor, Finishes, Prices (city price lists), Standards (rules, units of cost), Insights, Next and the Storefront | Costs, Policy, Looks, Versions and Activity, with Rules grown from Standards and proposals inline everywhere |
| **Publisher and feed** | Sends what is live to every consumer, all or nothing | Numbered releases to a 17.9 MB catalogue file, gated end to end | An item feed, price version snapshots, and an outbox per consumer |
| **Importers** | Bring outside catalogues in | Nucleus module export, HomeLane Store, Core Finish Sheet, rate card CSV | Nucleus base prices and markups (for parity), Valence items, procurement cards |

## The data model

The model grows from v1's tables, grouped by the spec's layers. Every row has a state (draft, live, closed, discontinued), evidence and who made it.

- **Masters**
  - `material` (boards and cores), `finish`, `shade` (with its look: texture, roughness, metalness, opacity), edge band, glass, profile, `hardware` (by make and model).
  - Each carries ERP code, brand and city availability.
  - New: `master_city` (where it is sold); boards move from code (`boards.ts`) into rows.
- **Costs**
  - `cost_rate`: master, unit (one of the 26 units of cost), city or all-India, effective from, value, source, the card it came from.
  - Fabrication, delivery and fitting rates, and a bought item's buying price.
  - New: today's rate card is a file chosen as active; v2 keeps cards as rows, dated and by city.
- **Policy**
  - `price_class` and its markup band, the offer, the design fee and GST (today in the rate card's `pricing`).
  - New: `policy_layer` for channel (customer, dealer) and brand.
- **Construction rules**
  - `rule`: scope, expression or parameters, tier (must or good), basis and version.
  - Today the rules sit in code, with a register and baselines. In v2 the numbers become rows, and the engine reads them.
- **Items**
  - `sku` (one per family) and `sku_version`: kind (parametric, hosted, fixed, surface, site, preset), parameters with ranges and steps, material slots and options, generator or recipe, assets.
  - This already exists. The new part is the item's price class and its publication record.
- **Price version**
  - `price_version`: id, state (New, Latest, Old), cities, brands, engine version, reason, who published it.
  - It freezes a set of cost, policy and rule rows. A row a published version uses is never edited; a change writes a new row.
- **Publication**
  - `publication`: which item version is live from which price version.
  - An item joining Latest is a publication row, not a new price version.
- **Change log**
  - `change`: who (person or agent), what (table, row, field), before and after, evidence, the policy rule that let it through, and the change it undoes.
  - Replaces ad-hoc SQL and Nucleus's "log table update history" backlog item.
- **Proposals and runs**
  - `agent_run` (exists) and `proposal`: a draft change waiting for a person, linked to its run, with its check and risk grade.
- **ERP**
  - `erp_mapping`: item, SAP fields (procurement type, sourcing, reorder point, HSN), state.

## The engine

**One call does everything.**
- `configure(item, size, options, city, channel, version)` returns:
  - the IR (every part, with its role, size, material slot and edges);
  - the cut list, drilling, a DXF for each panel, the GLB and the drawings;
  - the hardware, the BOQ lines with cost, markup, price and source, and the unit's margin;
  - the SAP lines.
- Each step already exists in `packages/core`. v2 joins them behind one function with one result.

**Quantities, then rates.**
- `quantities(item, size, options)` gives what the unit uses: m² of each board and laminate by slot, metres of each edge band, the count of each hardware item, glass and profile lengths, and service units.
- `price(quantities, rates)` multiplies by the version's rates for a city and channel, then applies the class markup and the floor check.
- This is how Nucleus's own BOQ works (area × rate, perimeter × rate, count × rate). The difference is that quantities are worked out once for each size and reused for every finish, city and channel.

**Two rate sets, one result.**
- **Cost rates** stay inside SKU Creator.
- **Selling rates** are cost × class markup, for each component, city and channel. They go to SpaceCraft, the deployed build and look-only.
- On every publish, the Checker proves the two give the same price to the rupee on every live item.
- **A consumer works out quantities with no costs.**
  - It gets the rate card's shape with every value set to 1, and items without their buying prices or input rates.
  - Which lines a unit has depends only on whether a rate exists, so the quantities come out identical.
  - Phase 1 checked this on all 892 items it applies to, and the sandboxed bundle on all 931.
- **Prices are exact, not rounded line by line** (v1 rounds each made line to the rupee first). A consumer can't round a cost it never sees, so this is what lets it quote to the rupee. 82 of 931 v1 list prices move by ₹10 to ₹20; that is for PD to decide (`phase1/RESULTS.md`).

**Rules as data.** Size formulas ("W-4"), hinge counts by height, channel lengths by depth, loads and boards by zone become rule rows that the engine reads.
- Formulas go through `formula.ts`'s safe evaluator, never arbitrary code.
- Each rule keeps its tier and basis, and the rules baseline guards changes as it does today.

**Same input, same output.**
- Every price version records the engine version.
- Golden tests fix outputs for the reference designs, Nucleus's B1S sample, and a module of every family.

**Runs everywhere.**
- `packages/core` is already shared by the browser and the server.
- v2 adds one bundle (esbuild, a single file) that SpaceCraft loads beside the version's snapshot, in place of today's per-SKU size and finish price tables.

## Publishing: items and price versions

**What makes a new version.**
- **Additive changes** join Latest after their own check: a new item, a new master, or a cost row for a master that no live item uses.
- **A change to anything a live item uses** makes a new price version: a cost, a markup, the policy, or a rule.

**Item publish** (the path of a new module):
1. A draft and its proposal are made by a person or an agent.
2. The item check builds and prices every size step, finish and city in a worker, and runs the rules and the build check.
3. A person approves it, or the approval policy does.
4. The publisher writes the publication row, the item's assets and its ERP proposal in one transaction.
5. The outbox sends the item to the feed.
6. SpaceCraft picks it up from the feed, already priced by the engine and Latest's selling rates.

**Price version publish:**
1. New is made from Latest. Changes go into New only.
2. The version check builds and prices the whole catalogue, proves selling rates against cost rates, re-quotes the reference designs, and writes the difference against Latest.
3. It goes through the release gate as today.
4. The price owner publishes. Latest becomes Old, New becomes Latest, and one snapshot (selling rates, policy, rules and the item list) is written, content-addressed and kept for as long as any project uses it. A snapshot is stored whole, or as its difference from the snapshot it was made from (at most 40 steps from a whole one), and always read whole; its id is a hash of its parts (7 Nov 2026: a whole snapshot of the HomeLane Store's catalogue was 106 MB).
5. There is no "overwrite Latest".

**Locks.**
- Each line of a saved design records the version it was priced at (today's kept prices: each line's `price` and `design.priced`).
- Changed or added lines take Latest. A saved line is never repriced by a release.
- Old snapshots stay readable, so any saved design can be rebuilt exactly.

**No fallback.** A cost missing for a city or version fails the check. It is never filled in from another version or city, as Nucleus's `GetPrice` does today.

**All or nothing.** Each consumer has its own outbox. A publish is live once its rows commit, and each consumer catches up from its last cursor, so none gets half a change.

## 5 minutes to live: the technical path

| Step | Who and what | Component | Target |
|---|---|---|---|
| 1 | The Engineer reads the drawing (Claude, with the drawing's pages as images) and drafts the item from its nearest family | Agent runtime, API | about 1 minute |
| 2 | The engine builds every size step: IR, GLB, drawings, cut list, drilling, quantities | Engine in workers | seconds |
| 3 | The item check: rules, build check, price at or above the floor in every city; the ERP mapper proposes SAP fields | Job runner | under 1 minute |
| 4 | Someone on the Category team reviews one screen (item, sources, check, prices, margins) and approves | Web screens | about 1 minute |
| 5 | The publication is written, the feed carries it, and SpaceCraft has it | Publisher, feed | under 1 minute |

What has to hold for these targets:
- **The engine never waits on a model upload.** Models come from the IR.
- **An item's check is the item's own, not the catalogue's.**
- **SpaceCraft reads the feed** rather than waiting for a release file.
- **The approval screen holds everything needed to decide.** Today's pre-review grading already ranks each change by risk.

The first build step measures each of these on v1's code, so the targets get set from real numbers.

## The agents

**How an agent is defined.**
- Its role, tools, model, triggers, spend cap and policy scope.
- Each run is an `agent_run`, with its inputs, tool calls, cost and result.
- What it makes is a `proposal`. It becomes a `change` only when a person approves it, or the policy allows it.

| Agent | Triggers | Tools (all through the API) | Writes |
|---|---|---|---|
| Librarian | A file in the inbox, a store or vendor page, a chat | Read pages, find masters, propose master rows, find duplicates | Masters, fixed items |
| Buyer | A new rate card, a stock signal, nightly | Read cards, match to masters, propose costs, propose replacements | Costs |
| Engineer | A drawing, a custom request, a rule change that breaks items | Find families, draft items, set parameters, draft rules, look at the model | Items, rules |
| Checker | Every proposal, every version, nightly | Item check, version check, diff, reference designs | Findings, risk grades |
| ERP mapper | Every item publish, nightly | Read class and supplier, propose SAP fields | ERP mapping |

**Guardrails.**
- **Evidence for every value.** A value without a source is marked assumed.
- **No pricing and no publishing.** An agent never works out a price (the engine does) and never publishes a price version.
- **Maker and checker,** enforced by the database for agents as for people. An agent can't approve its own proposal.
- **The approval policy is people's.** It ships with every rule off, and it never covers a new item type, a price cut, a discontinuation, or a version publish.
- **Each agent has its own service identity,** separate in each environment, never a person's key.
- **Spend caps for each run and day,** shown on the Activity screen.
- **A golden set for each agent:** extraction accuracy for the Librarian and Engineer, match accuracy for the Buyer, and time to live for the whole path.

**Model choice.** Claude Opus 5.5 reads drawings and makes judgement calls. Sonnet or Haiku 5.5 does routine matching. Each choice is set per task and measured on the golden set.

**People and agents together.**
- A draft can be started by either and finished by either.
- Every field shows who set it and from what (v1 already keeps evidence for each field).
- A proposal shows on the screen where its record lives, with Accept, Change and Reject.
- Every change can be undone from Activity, as a new change.

## Finishes offered by rule

*Built 5 Nov 2026 (PD: "each one of these should be configurable ... configuration that's kept ... bulk edit as and when required ... applies universally ... also via conversation").*

**The governing thought.** What finishes an item offers is a rule over the catalogue, not a list kept item by item: a finish added to a rule reaches every item the rule matches at once, and every item published after it.

- **A rule** (`packages/engine/src/offers.ts`): a name, on or off, offer or withhold, finish codes (and optionally only some shades), and what it reaches: category prefixes, slot keys (shutter, carcass, body...), the board under the slot, items only or never. A list left out reaches everything.
- **Each item's own list stays its base.** Offers add to it, then withholds take from it, in key order. No item is re-versioned; a slot no rule reaches is untouched. Only live finishes and shades are offered by a rule, so closing a finish withdraws it from every rule at once.
- **Kept in the price version** as rows of the `offer` layer: changed in New, many at once (each row a change of its own, undone on its own), checked, and published like a cost. New's check works out what every item offers on New against Latest and prices each finish newly offered at the item's own size; one that can't be priced stops the publish.
- **What reaches consumers.** The published snapshot carries each item's slots as the rules leave them; the item check, SpaceCraft's V2 entries and the item panel use the same function.
- **The Offers screen:** the rules with what each reaches and adds; bulk edits (switch on or off, add or take off a finish, take out) previewed over the whole catalogue before they go into New; rules drafted from what items list today; one rule's editor.
- **By conversation.** The Offers agent (Claude Opus 5.5, V2's key, under the spend caps) reads the rules and the names it may use, previews a change and proposes it. It never writes: the proposal comes back as a card the person puts in New with one press, under their own name and role, with what they said kept as evidence.

## Change sets

*Built 6 Nov 2026 (PD: "build the rest of 2, then 3": bulk changes as one change set, and a finish retired with its replacement).*

**The governing thought.** A change that reaches many items is one decision, so it is one proposal: one check run, one yes, one publish, one undo, however many items it holds. Each item still goes live only on its own passing check.

- **A set** (`packages/store/src/sets.ts`, table `change_set`): a bulk edit over items a person picked, or a retire. Proposing it writes each item's next version as a proposal of the set (`proposal.set_id`) and one change in Activity; those proposals are decided with their set, never one by one.
- **A bulk edit** is the item screen's own edit (`applyEdit`): finishes offered or taken off a slot, a slot's default shade, a size setting's range and default. An item without that slot or setting is passed over, and the preview says so.
- **A retire** closes (or discontinues) a shade or finish in use, with the live one that takes its place: a shade's options and defaults move to the replacement; a finish's options are taken off and the replacement offered, and a slot whose default is a shade of it takes the replacement shade a person picks (the one most items already default to is offered). Materials are not retired this way yet.
- **The preview** writes nothing: each item's change in words, its price at its own setting before and after on Latest, what is passed over, and any item with a proposal of its own open.
- **The check** runs every item's own check against Latest and keeps the count and what fails. **No worse than today** (PD, 6 Nov 2026): a version that fails goes in when its live version fails too and the check finds nothing new (a rule or build fault by its code, a setting without a price by the rate it misses, a selling price off, a twin; sizes left out of setting names), the same rule as an item's own edit and an undo. **The approval** (four eyes, as for an item; a retire also needs "approve master requests") leaves out of a bulk set what the change makes worse; a retire goes whole, since its master closes only when no live item uses it.
- **The publish** moves every item live in one transaction (`moveMany`): one snapshot of Latest, the items' own cost rows joining as one item's do, the retired master's new row with its own change, one `set.published` event on the feed and one `set.publish` change. It is refused if an item or the master changed since the set was made.
- **Undo** from Activity puts every item's version before back (each checked first) and the master as it was, as one change and one `set.undone` event; undoing the proposal withdraws the set, undoing the approval takes it back to checked.

## A vendor's shade card

*Built 6 Nov 2026 (PD: "build 4": import a vendor's shade card, every new shade proposed as one batch).*

- **Sources** are the files under the source folders (the catalogue folder's finish workbooks and PDFs) and V2's inbox, where a person uploads one.
- **A workbook is read in code** (`packages/server/src/xlsx.ts`, v1's reader copied): each sheet's header row is found by its "Shade Name" column, each row below it is a shade with its number, HomeLane code, vendor, family, type, category and status. A row whose category names a finish keeps it; the sheet's finish (what most of its rows name, which a person can change or set to "leave out") covers the rest. Lacquered glass is a glass shade, as V2 holds it.
- **A PDF is the Librarian's** (`packages/agents/src/shadecard.ts`, on V2's key, under the caps): it reads the pages and reports every shade as the same rows. It never adds a shade.
- **Matching** (`packages/store/src/shadecard.ts`): known by HomeLane code (or its `cfs-` code), by vendor and number, or by finish and name with V2's finish words taken out ("Almond Green lacquered glass" is "Almond Green"). A row the card marks discontinued is never added (one V2 has live is flagged for a retire); a row said twice is passed over once. A new shade gets its HomeLane code's `cfs-` code, else finish, vendor and number. No colour is guessed: a shade without a swatch shows as one.
- **One change set of kind "shades"**: checked (a code free, a name, a live finish), approved by whoever approves master requests (four eyes), added in one transaction with Latest's new snapshot and one event, and taken out again as one while no live item uses any of them.

## The approval policy

*Built 6 Nov 2026 (PD: "build 5": rules for low-risk changes to go live without a second person, every rule starting off).*

- **Rules** (`packages/store/src/policy.ts`, table `approval_rule`): an item edit that moves no price; an item edit within a price band (5% to start); a bulk change set within a band; a shade card's new shades; a shade's look; an agent's new item graded low risk; a SAP mapping complete with nothing assumed. Each is off until someone holding "Set the approval policy" (Admin) switches it on Approvals.
- **When it acts:** right after the work is checked (an item proposal, a change set, an agent's draft as the Checker grades it) or asked (a master request, a SAP mapping). If a rule that is on covers it, the policy approves it, and publishes it where that is next, as "policy", with the rule and who switched it on as the reason. Anything else waits for a person, as before. What waits already is taken only on a preview of its count.
- **Never the policy's:** a person's new item, a retire, New's publish, anything whose check does not pass (even "no worse"), roles and people.
- **Undo:** a rule change is logged and undone like any change; so is each approval and publish the policy made.

## Roles and people

*Built 5 Nov 2026 (PD: "an admin panel from where I can add different roles ... a creator role and an approver role ... someone can be a viewer only").*

**The governing thought.** Every person and every agent is a member with one role, and a role is a set of capabilities the server checks on every read of costs and every write. The store's own floor (an agent never approves, publishes or undoes) stays under every role.

- **Capabilities** (`packages/store/src/access.ts`), 21 in five groups:
  - *See:* costs and margins, Activity, agents' runs and spend, factory outputs. Every member sees the catalogue: items, prices, masters, looks, rules, versions.
  - *Make:* draft and edit items, add and change masters, close and discontinue them, change costs, policy and rules in New, fill SAP mappings, run checks, start an agent.
  - *Approve:* items, item publish (and folding twins), master requests, price versions, SAP mappings, and approving one's own work.
  - *Undo:* one's own changes, or anyone's. *Admin:* people, roles.
- **Roles.** Admin holds everything and can't be narrowed. Approver, Creator, Viewer and Agent are defaults to change on the Admin screen; an admin adds any other. A role may be held to some categories (kitchen, furniture...): its item work stays in them.
- **Four eyes.** Without "approve their own work", what a person made (an item, a master request, a change in New, a SAP mapping) is approved by someone else.
- **Masters go through a request.** A change to a board, finish, shade or hardware by a role that doesn't approve its own waits on Approvals; approved, it is applied under its maker's name, and the approval under the approver's.
- **Nobody is locked out.** A change that would leave no active person able to manage people and roles is refused; nobody gives a role that does more than their own; an agent's role never holds a person's capability.
- **Sign-in on this Mac.** A person picks their name, with a passcode if they set one (kept as a salted hash, never logged). The session is signed with the server's token and ends when the passcode changes or the person is switched off. Scripts with the token act with every capability under the name they give. MyHQ single sign-on replaces the name picker beyond the prototype.
- **Costs held back.** A role without "costs and margins" is sent no cost, rate, markup, margin or buying price, in any reply, and no cost or policy values in the change log.
- **Undone like any change.** A role or person change is logged with what it was, and undone from Activity by someone who manages them.

## The screens

| Screen | What it holds | What it replaces |
|---|---|---|
| Masters | Boards, finishes, shades, edge bands, glass, hardware, by city | The Configurator's material tabs, city tagging |
| Costs | Rate cards by city and date, what moved, gaps | The Price Manager's base prices and Excel round trips |
| Policy | Class bands, channel and brand layers, offer, design fee, GST; grows from today's Prices page | The 4 markup tables |
| Rules | Construction rules with tier, basis and baseline; grows from today's Standards page | Code, the drilling app's rule files |
| Items | Every item, made-to-measure or fixed, with 3D, drawings, BOQ and margin | The Configurator's module tabs, Valence's SKUs |
| Looks | 3D and materials: each shade on any item, models of fixed items, defaults by category | The Asset Platform's front end |
| Versions | New, Latest, Old: the difference, the check, the reference designs, publish | The Price Manager's versions and publish |
| Offers | Which finishes each kind of item offers, by rule; bulk edits; a conversation that proposes changes (built 5 Nov 2026) | Each SKU's finish list, edited one by one |
| Approvals | Every proposal, master request, waiting version and SAP mapping, graded by risk, said for who is looking (built 5 Nov 2026) | The Category check (exists) |
| Admin | People and roles: who may do what, on which categories (built 5 Nov 2026) | Nothing today |
| Activity | Every change, agent run and cost, with undo | Nothing today |
| Ask | Chat beside any page, with that page's tools | Exists (Ask the catalogue, Create) |

## The consumers

- **SpaceCraft** (the canvas, v4 for visitors, v5, the deployed build, AICore and the website's estimates):
  - It loads the Latest snapshot and the engine bundle, and listens to the feed.
  - It prices by selling rates, so it never holds a cost.
  - Each line of a design records its version.
- **Homebook** gets each design's BOQ lines and, inside, each unit's cost and margin from the internal run.
- **The factory** gets the cut list and a DXF for each panel, from the engine, when an order is placed. They are checked against Nucleus's own output for the same order while both run.
- **The ERP** gets the mapping of each published item.

## Speed and scale to measure first

Speed and scale don't have numbers yet. The first build step measures them on v1's code, then sets the targets:
- the time to build one size of a module;
- the time for one item check at every size, finish and city;
- the time for the whole-catalogue check (4,664 modules and the rest), and how far worker threads cut it;
- how long the feed takes to reach SpaceCraft;
- the size of the selling snapshot against today's 17.9 MB catalogue file.

**The database.** PGlite allows one process per data folder, which is why v1 refuses a second process today.
- In the prototype, the engine is pure, so worker threads compute and only the API process writes.
- With agents and workers running as their own processes, the store moves to a Postgres server. The same SQL runs on RDS.
- **Done 7 Nov 2026** (PD: "move the backend to Postgres"): V2's store is on a Postgres 17 server on this Mac (`npm run pg`, 127.0.0.1:4196), through one adapter (`packages/store/src/db.ts`: a query, a transaction), the PGlite folder kept as the way back and for copies. The tests run on either. Item versions and published price versions are kept in memory once read (both are written once and never changed). Measured with `tools/perf.ts`: one item configured in 11 to 19 ms, against 565 to 607 ms on PGlite before.
- **Done 7 Nov 2026, at the HomeLane Store's scale** (PD: "go ahead with 1 to 3"): with 32,631 live items the time went to remaking work for every request, not to Postgres. A version's rates are indexed once (`engine/src/price.ts`); the live items, item versions and price versions are kept in memory and checked against `store_rev`, counts that triggers move on every change, so another process's writes are seen; the Items list prices again only what moved; a snapshot is made from what the one before worked out and stored as its difference. On the copy: one item configured in 7 to 12 ms, every item listed in 70 ms once worked out, SpaceCraft's patch in 11 s, an item published in under a second. Next at this size: the Items list and SpaceCraft's patch sent in parts rather than whole (15.5 and 15.9 MB).

## Security and environments

- **Costs stay internal.** Only selling rates and the policy leave SKU Creator.
- **Sign-in:** MyHQ single sign-on for people, and a service identity for each agent, separate in each environment. On this Mac (5 Nov 2026) a person picks their name and every request is checked against their role; agents are members under their own names.
- **Changes:** no ad-hoc SQL. Every change goes through the API and the change log, and migrations go out with the build.
- **Promotion and backups:** a price version is promoted from staging to production as a snapshot, and each publish keeps its snapshot as the backup.

## What exists and what is new

| Area | Exists in v1 | New in v2 |
|---|---|---|
| One catalogue | One store for every kind (`catalogueOf` is always Nucleus) | Valence importer, city availability |
| Engine | Generators, IR, cut list, drilling, GLB, drawings, `costSku`, price rule, `buildCheck` | `configure`, quantities step, selling rates, browser bundle |
| Pricing | Rate card (file), 26 units of cost, class bands, price lists by city, kept prices | Costs as rows by city, policy layers, the price version, publication |
| Rules | Register, tiers, baselines, `check:rules` | Numbers as rows, read by the engine |
| Workflow | Maker and checker in the database, approval path, approval policy, pre-review, undo | Proposals from agents, the change log for every table |
| Agents | Create chat, Ask, extraction, review | One runtime, 5 agents, triggers, golden sets |
| Screens | 15 pages, with Prices and Standards | Costs, Policy, Looks, Versions, Activity; Rules from Standards |
| Publishing | Releases by hand, release gate, rollback, closures | Item publish, feed, snapshots, outboxes |

## Build phases, with the test that ends each

0. **Measure.** *Done 4 Nov 2026: `phase0/RESULTS.md`.*
   - Time a new module and a new fixed item end to end in v1.
   - Time the engine steps listed under Speed and scale.
   - *Ends when* the baseline and targets are written down.
1. **The engine.** *Done 4 Nov 2026: `phase1/RESULTS.md`.*
   - `configure`, quantities, selling rates and the bundle.
   - *Ends when* Nucleus's B1S matches line by line (once its markup order is known), selling rates equal cost rates to the rupee on every live item, and the reference designs price as today.
2. **The price version.** *Done 4 Nov 2026: `phase2/RESULTS.md`. HomeLane's costs are Latest (PD).*
   - Costs as rows by city, policy layers, `price_version`, publication, and locks for each line in SpaceCraft.
   - *Ends when* a laminate cost change makes a new version with its difference, and no SKU is re-versioned.
   - The locks are in the engine and its bundle; SpaceCraft uses them once it reads v2 (phase 3).
3. **Item publish and the feed.** *Exit test passed 4 Nov 2026 (4 seconds): `phase3/RESULTS.md`.*
   - The item check, the publication, the outbox, and SpaceCraft on the feed and the bundle.
   - *Ends when* an approved item is in SpaceCraft within a minute.
   - SpaceCraft takes v2 opt-in (`?catalogue=v2`), as a patch over its release with the feed's notice and Reload. Pricing on the bundle, a live merge and the other kinds are next.
4. **The screens.** *Exit test passed 4 Nov 2026: `phase4/RESULTS.md`.*
   - Costs, Policy, Rules, Looks, Versions and Activity, with proposals inline.
   - *Ends when* every layer can be changed by a person on a screen, with undo.
   - Served by V2's own server at `127.0.0.1:4192/`, with Items and Masters as well. Masters are rows; rule tiers are rows in the price version (the numbers move in phase 6); every change is undone from Activity as a change of its own.
5. **The agents.** *Started 4 Nov 2026: `phase5/RESULTS.md`.*
   - First the Engineer and Checker, then the Buyer, then the Librarian and ERP mapper, then the upkeep sweeps.
   - *Ends when* a new module and a new fixed item each go from source to SpaceCraft in 5 minutes or less, timed, on 10 real cases.
   - All five are built: the Engineer, the Librarian, the Buyer, the ERP mapper, and the Checker (code, no model: the item check on every draft, the version check after the Buyer, a sweep of the whole catalogue). The 10 cases run end to end with canned agents; on real Claude they wait for V2's own key. Spend is capped against a ledger outside any store (PD: $20 for phase 5).
6. **Rules out of code, and factory outputs.** *Built 5 Nov 2026: `phase6/RESULTS.md`. The 20 real orders wait for Nucleus's own output for them.*
   - Fold the duplicated modules and the -DC copies into families.
   - The cut list, a DXF for each panel and the SAP lines, checked against Nucleus for the same orders.
   - *Ends when* 20 real orders match.

## Risks and open points

- **Nucleus's markup order** (add or multiply) is needed for B1S parity in phase 1. It is in the source code, not the documents.
- **SpaceCraft has no bundler.** The engine bundle must load as one file in its pages and in its headless Node runs. Both are tested in the release gate.
- **Looks need textures.** 335 of the Core Finish Sheet's 507 current shades have no HomeLane image yet, so they show as colour only until the vendor swatches come in.
- **Real costs.** Procurement costs by city are needed before prices mean anything outside the prototype. HomeLane's own price list (Bay One, Feb 2026) now sets 14 rates in v2's Latest. Boards, hinges and every city's own costs are still market estimates.
- **Decisions for PD,** as in the spec: city pricing, channel and brand layers, and the first approval-policy rules.
