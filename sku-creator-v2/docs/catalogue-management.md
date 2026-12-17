# Catalogue management: PD's brief against what is built

*PD's prototype, on his Mac. It is not a HomeLane system or a HomeLane document. Written 8 Nov 2026 from PD's brief of
the same day, against SKU Creator V2, SKU Creator v1, SpaceCraft and Homebook as they stand. What V2 is and how it is
built: [prd.md](prd.md) and [technical.md](technical.md).*

**Catalogue management is one system from SAP's master to the machine's file. The middle of it is built: modules
priced by version, checked, approved and sent to SpaceCraft. The 2 ends are not: SAP in, and machine files out.**
"SAP in, machine file out" is the measure this document comes back to.

Terms used below:
- **SAP** is HomeLane's procurement and accounting system: the master of what is bought, its codes and its buying prices.
- **Nucleus** is the modular catalogue and pricing system; the **Asset Platform** is where its 3D models live.
- **Valence** is the master for traded goods; the **HomeLane Store** (homelanestore.com, on Magento) is its visual front end.
- **HDS** is the non-modular part of a home (traded goods, services, custom work, loose furniture). The HDS Margin Monitor is HomeLane's record of what each HDS line earns.
- **D2M** is design to manufacturing: what happens to a design after SpaceCraft, up to the factory's machines.
- **KDT, Homag and Biesse** are the panel machine makers. This is my reading of "a KDT homage or a base machine, because we use lease line" in the dictated brief. OrderWise backs most of it: the factory files it syncs from SpaceCraft include MPR (Homag's program format) and CIX (Biesse's), and its "Type of Engagement" for a factory is **Leased Line**. KDT is still my reading.
- **The factories** (PD, 8 Nov 2026): **MA Interiors** and **Avayukta** make modular in Bangalore; **DC Factory** makes all custom work for all India. OrderWise names the first New MA Interiors, as both the primary and the shutter factory.

---

## Why this document

- **Situation.** V2 holds Nucleus's modules and the HomeLane Store's items as one catalogue (33,084 live items on `pv-2026-11-07-2`), prices every configuration from cost and policy rows, and sends SpaceCraft a new item about 4 seconds after its approval.
- **Complication.** PD's brief asks for more than a catalogue: SAP as the input, every price as a multiple of Bangalore's, margins at every level, no non-standard size anywhere, one internal interface for procurement, category, core design and D2M, and the factory's files made from SpaceCraft's output.
- **Question.** What of the brief is built, what is built wrong, and what is left?
- **Answer.**
  - Of 19 requirements, 2 are built end to end, 15 in part and 2 not at all.
  - 3 things that are built need correcting first, because the margins they give are wrong (below).
  - What is left starts with SAP in and ends with the machine files.

---

## The brief, requirement by requirement

**Built** does what the brief asks, end to end. **Partial** works with a named gap. **Not built** has at most some parts.

### Input: SAP, Nucleus and Valence

| # | The brief asks | Status | What exists | What is left |
|---|---|---|---|---|
| 1 | SAP as the procurement input: the SKU master, its codes and input prices, with a pipeline that keeps the master up to date | **Partial** (8 Nov: the pipeline, [sap-ingest.md](sap-ingest.md); no SAP extract yet) | SAP codes only from Nucleus's dump: every part's SAP material code and each module's SAP fields (stage N6). 86 raw-material lines with SAP RM codes and prices from the Bay One B2B costing sheet. The ERP mapper agent proposes a new item's SAP fields. Each item's SAP lines (`/api/items/:sku/factory.*`) | Built 8 Nov: an extract staged, every row decided by a rule, each material matched to the V2 cost it prices, its buying prices proposed into New, each extract against the last (S0 to S4); tried on the Bay One sheet written as SAP would export it, 13 of 14 cost rows equal to Latest's. Left: an SAP extract and its schedule, the reference plant and price basis (PD's), SAP's codes on V2's items (S5), other plants as cities (S6), traded goods' buying prices (S7) |
| 2 | Nucleus and Valence merged into one catalogue | **Partial** | Nucleus's preprod dump (2,003 library modules, 1,956 priced by Nucleus's own bill) and the HomeLane Store's public catalogue (31,104 SKUs) in one store. The Nucleus watch (N8) says what changed between 2 dumps | A live link to either: both came in as snapshots. Valence's own master (buying prices, vendors) is not read |
| 3 | Nucleus pricing, Valence pricing, price versions and HDS margins baked in, so the maths can be checked | **Partial** | Nucleus's bill rebuilt to the paisa; the store's Bangalore selling prices; price versions as rows, never edited; the HDS lines' margins in the engine | HDS margins are read wrongly (correction 1). Only 16 lines' margin on order value are in V2; the month-by-month table (May 2024 to Sep 2026) is in v1's docs only |

### The catalogue: modules, prices and margins

| # | The brief asks | Status | What exists | What is left |
|---|---|---|---|---|
| 4 | Modules built with cost, price and margin for a price version | **Built** | One engine works out an item's quantities for a size, then prices them on a price version's rows. A cost change makes a new price version, never a new item version | |
| 5 | Visualise the modules | **Partial** | Nucleus's modules drawn in 3D with every drilled hole, elevations, sections and drill sheets; 9,899 store photos | 1,729 items have no photo and no model. The Asset Platform's models are not in V2 |
| 6 | Create new modules from scratch | **Partial** | Create (Claude, from the dump only: a live construction with another module's fronts); the Engineer and Librarian draft from HomeLane's drawings; core design checks each new module in | A new construction is drafted by an agent from a drawing; there is no way for a person to build one up from parts on a screen |
| 7 | Reconfigure an existing module by the construction rules (a base unit as 1 shutter, 1 drawer and 1 shutter, 2 drawers, 3 drawers), as an intelligence layer that keeps nothing it doesn't need | **Partial** | The Configurator: every option the dump allows for a module (sizes, shades, board, handle, drawer system), with why each is or isn't offered. Create can put another module's fronts on a construction, but keeps it as a new module | The front layout as a setting on any construction, priced by Nucleus's bill and checked on the fly, kept only when someone saves it |
| 8 | One price version for Bangalore; every other city a multiple of it | **Partial** | Price lists: a multiplier on the base by city or brand, by category or SKU, the narrowest winning, never under the margin floor. The other 32 cities' factors are worked out (most within 1% of Nucleus) | The factors are not live; that is PD's call |
| 9 | Gross margin at project, SKU and module level | **Partial** | A margin on every item at every setting; each project SpaceCraft prices through V2 kept with its revenue, cost and margin, by room, with cancellations as a labelled model | Corrections 1 and 3: store costs are read wrongly, and a real design's modules are still costed by v1 |
| 10 | No non-standard design: sizes in 5 mm steps where they apply, and the minimum the hardware allows where they don't | **Partial** | Every item version checked against the rulebook; sizes held to steps; hinges counted by the drilling standard; SpaceCraft's own design checks (9 of HomeLane's DQC rules, the design cases) | Correction 2: V2's steps are 50 mm, 1 mm or odd. A SpaceCraft design is not checked against V2's steps as a whole |

### Changes, people and the AI layer

| # | The brief asks | Status | What exists | What is left |
|---|---|---|---|---|
| 11 | Catalogue versions and changes done by the catalogue team themselves, checked, with no 2-day effort (the 800 handles taken out) | **Partial** | Change sets: an edit over many items, a shade or finish retired with its replacement, items withdrawn or closed, a vendor's shade card, an import; each checked item by item, approved once, undone as one Since 8 Nov, accessories too: the Accessories screen lists every kit part, drawer system and hinge or runner line on the live modules with its make, and removes, replaces or adds any of them over every item that has it (or a category's items) as one change set; by make, several at once | Handles are still a bar/knob/none setting priced by Nucleus's fixed handle, not parts on an item, so the 800 handles case needs handles as parts first. Accessories Nucleus offers but V2 doesn't hold yet (baskets, pull-outs, lift-ups, corner fittings) can't be added until they come in from the dump |
| 12 | One internal web interface for every catalogue, which designers can see by role | **Partial** | V2's screens and its Module Platform, with roles: a Viewer is never sent a cost | It runs on PD's Mac only. Designers can't reach it. SKU Creator v1's look-only page on SpaceCraft's address shows how it could be opened |
| 13 | For procurement, category, core design and D2M | **Partial** | Roles are sets of capabilities: admin, approver, creator, core design, viewer and agent are built in, and Admin can add more | No procurement or D2M role is set up. The capabilities they need exist (costs, SAP mappings, factory outputs) |
| 14 | Every action done directly or through an AI chat that understands the task and acts for each person | **Partial** | Every action on a screen. Ask V2 answers for every role, and for those who draft it proposes change sets (an edit over many items, close, withdraw, retire; since 8 Nov accessories found by name or make and removed, replaced or added in bulk) | The other agents (new item, cost from a quote, SAP fields, offers) are on their own screens, not in the chat |
| 15 | 2 query systems: one for those who edit, one for those who look (utilisation, analytics) | **Partial** | One Ask, scoped by role: it reads as the person asking and proposes only for those who draft | No utilisation data: V2 knows only the projects SpaceCraft prices through it (1 today), not which SKUs booked homes use |

### Output: SpaceCraft and the factory

| # | The brief asks | Status | What exists | What is left |
|---|---|---|---|---|
| 16 | Push to SpaceCraft, for visualisation and for the modules made | **Built** | The feed: a new item in SpaceCraft's palette about 4 seconds after approval; SpaceCraft's Catalogue menu picks V1 or V2 | The store's 31,104 items are not in SpaceCraft: they need the catalogue served in parts |
| 17 | Different BOMs to different destinations after SpaceCraft | **Partial** | SpaceCraft's Send (deployed build) puts the BOM, cut list and order list on its Production page; Homebook makes the BOM and cut list when a BOM version lands; V2 makes each item's SAP lines | The BOM split by where it goes: modular panels to MA Interiors or Avayukta for Bangalore, custom work to DC Factory, hardware to stores or a purchase requisition, bought-outs to their vendors, services to site. Each in the format that place takes. OrderWise's BOM versions (1.0 manual; 2.1, 2.2, 3.0 and 5.0 from SpaceCraft) each carry a delivery plant and go to SAP |
| 18 | Files in the exact format each machine takes (KDT, Homag, Biesse), made from SpaceCraft's output | **Partial** (12 Nov: the CNC programs) | V2's DXF of each item's panels with their holes (R12, a layer per tool) and its cut list CSV; SpaceCraft's cut list for a home. Since 12 Nov, each item's drilled panels as Homag woodWOP programs (.mpr) and Biesse bSolid programs (.cix), one per panel face, zipped with a README (Drawings' Files, `drawings/homag.zip`, `biesse.zip`, `factory.homag.zip`, `factory.biesse.zip`; `packages/geometry/src/machine.ts`). KDT's drilling centres read both. The macros follow open-source writers and CAM vendors, since neither maker publishes its format | Matched to real files from MA Interiors and Avayukta and run on a machine: until then the reference corner, edge-face directions and drilling modes are our reading (`MACHINE_ASSUMPTIONS`). Per item, not per project. Not yet: the beam saw file (Cut Rite PTX or the saw's CSV), edge band, packaging list and cut list pattern; grooves and cut-outs (V2's model has holes only); Homag's DXF layer names (in Homag's manual, not public) |
| 19 | Board optimisation every day, over the projects going into production | **Partial** | Each home's panels nested on 8 x 4 sheets, 13 ways, grain kept, the fewest sheets kept (SpaceCraft's cutopt, Homebook's optimiser) | One run a day over every project released that day, by board and shade, with the offcuts kept as stock |

---

## 3 corrections to what is built

These gave wrong numbers, so they came before anything new. PD agreed on 8 Nov 2026 ("Yes, start with the three
corrections"); each was tried on a clone of V2's store first, then made on V2's own after a backup. What each did is
under **Done, 8 Nov**.

### 1. HDS margins are applied to the wrong base

- **What V2 does.** A store item's cost, and a project line V2 can't cost, is its price without GST less its HDS line's **margin on order value**.
- **Why it is wrong.** Order value is after HomeLane's discount. A store price is a list price, before the quote's discount. The right ratio to apply to a list price is the line's **cost to MRP**, which is 1 less its margin on MRP.
- **How we know.** At HDS's own discount, V2's reading should give HDS's margin back. It doesn't: painting and furniture both come out well under HDS's own.
- **What it does to a real design.** Journey 02's design, as V2 last priced it (8 Nov): the whole project's margin, and its furniture, false ceiling and appliances, all read lower than they should.
- **The fix.**
  - Keep each HDS line's MRP, discount, order value and cost in V2, not only its margin.
  - Cost a list price by the line's cost to MRP.
  - Re-cost the 31,104 store items as one change set. Their cost is an input on each item version, so this is an approval, PD's.
- **Still assumed.** Whether HDS's amounts include GST. V2 takes them as all with or all without, which keeps the ratios right either way; a sheet mixing the two would not.
- **Done, 8 Nov.**
  - The whole Apr-Sep table is the price version's `hds` layer (`pv-2026-11-08-1`), shown and changed on Policy (`npm run hds:policy`).
  - Store items were not re-costed one by one: where a version holds the layer, the engine costs an assumed cost by the line's cost to MRP. A version without it costs as before.
  - Every line now gives back HomeLane's margin on order value within 2 points. No price moved.

### 2. Sizes are not on 5 mm steps

- **What V2 holds.**
  - Its rule rows say 50 mm widths and heights and 10 mm depths, and a library module keeps its own steps.
  - Of the 1,777 items made to measure: 657 widths go in 1 mm steps, 366 in 50 mm steps, 226 in 5 mm steps, and the rest in odd steps (300 mm, 150 mm and so on).
- **Against the brief.** v1 moved to 5 mm steps on 7 Nov (119 units, release 62). V2 has not.
- **The fix.**
  - 5 mm steps for every size made to measure.
  - Where the hardware can't follow, its minimum as a rule: the hinges a door's height and weight need, the runner lengths a depth allows, the narrowest door a hinge takes.
  - A library module's own steps switched off, so that 1 mm steps go.
  - Each change goes as a change set through the no-worse rule, so nothing in a live design breaks.
- **Done, 8 Nov.**
  - Change set #152 moved 1,123 items (2,034 axes, 1,379 of them from 1 mm steps) to 5 mm steps: 364 pass, and 759 fail today for other reasons (mostly a knob with no Nucleus price) and are no worse. None was made worse; no price moved.
  - `pv-2026-11-08-2` sets the rule to 5 mm each way with a module's own steps off.
  - Then change set #153 (PD: "yes, move those to 5 mm too"): 363 more items onto 5 mm steps. Units whose sizes follow another part's keep their own on that part's axes (PD: "certain models where there's a dependency, like sliding door groups"): sliding or folding doors, a bottle or grain pull-out, a basket, an appliance housed. 34 such axes #152 had moved went back. Live: 3,040 axes in 5 mm steps, 126 sized by their part, 377 in families made in a few sizes far apart (steps of 100 mm or more). Hardware minimums are the rulebook's as they stand; none was added.
  - A project line at a size its item isn't made at is now flagged. Journey 02 has 66 of 107 units so, for 2 reasons: sizes from before 5 mm steps (a wardrobe 371 mm deep), and units SpaceCraft and Nucleus measure differently (a loft 371 mm deep on the canvas, made at 100 mm in Nucleus; Gola base heights). The second needs each family's measures matched, unit by unit.

### 3. A real design's modules are costed by v1, not by Nucleus

- **What happens.** Journey 02's design has 93 modular lines. For 85 of them V2 holds the item but has no cost at that setting; for 8 it holds no item. All 93 are costed by v1's cost, carried in SpaceCraft's quote.
- **Why, most likely.** The design was made on v1's units (HW-2S-S, LF-S-1S and so on). V2 holds those families, but they are not in Nucleus's bill, and V2 gives no other cost (every price from HomeLane's own catalogue, with no fallback).
- **The fix.** Each v1 unit a saved design uses, mapped to the Nucleus module that makes it, so a module's margin is Nucleus's in every design, old and new.
- **Done, 8 Nov.**
  - The mapping was already there: each of these units is the same SKU in V2, with a newer live version built from Nucleus.
  - A project line is now costed by the design's own version where that has a cost, else by the SKU's live version at the same size, and says so. Each line keeps the size it was sent at.
  - Journey 02 replayed at its saved sizes on a copy: 80 of 93 modular lines costed by Nucleus (0 before), the project's margin up.
  - 13 lines stay on v1's cost: 4 V2 holds no item for (a curtain box, a beaded dado, 2 unnamed), and 9 that neither version prices at the design's size.
  - The real project on the Projects screen updates the next time SpaceCraft opens journey 02 on V2.

A fourth fault, fixed on 8 Nov: SpaceCraft sent V2 a project's whole brand record, logo and all, where V2 takes the brand's id. A DesignCafe project would then have priced as HomeLane's. SpaceCraft now sends the id, and V2 takes the id out of a whole record. It reaches the running service on its next restart.

---

## The data PD has shared, and where it is

| Data | In V2 | How it is used |
|---|---|---|
| Nucleus preprod dumps (6 and 7 Nov) | Yes: `pv-2026-11-07-1` | Masters, constructions, Nucleus's bill and markups, SAP codes; 29 rules decide every error in them |
| Nucleus's other cities | Worked out, not live | 32 cities' factors on Bangalore's |
| The HomeLane Store's catalogue (Valence's front end) | Yes: `pv-2026-11-07-2` | 31,104 SKUs at the store's Bangalore selling price; 9,899 photos |
| The Bay One B2B costing sheet (Feb 2026) | Yes: `data/costs/hl-rm-2026-02` | 86 raw-material lines with SAP RM codes; the like-for-like lines give SAP codes on V2's factory outputs |
| HDS Margin Monitor (Install) | In part | 16 lines' margin on order value; read wrongly (correction 1). The full table is in v1's `docs/hds-margins.md` |
| HLCatalog: CIDs, PIDs, the accessories master, the core finish sheet, HL Luxe's card | Yes, as sources | The agents draft from them; HL Luxe's card gave 33 shades |
| SAP extracts | No | None shared yet |
| Valence's buying prices | No | Store costs stay assumed from HDS until they come (decision 24) |
| Real modular margins, utilisation, cancellations | No | Cancellations are a labelled model (decision 25) |

---

## What we build next, in order

Each step ends with a test on V2's store or a copy, as every pass has so far.

1. **Correct the 3 faults.** Done on 8 Nov, with what is left under each above: the families SpaceCraft and Nucleus measure differently, and the 50 mm and 20 mm families for PD.
2. **SAP in.** Started 8 Nov ([sap-ingest.md](sap-ingest.md)): stages S0 to S4 built and tried; it waits for an SAP extract. The same pipeline Nucleus's dumps go through:
   - SAP's extract staged as it is;
   - every error in it decided by a rule;
   - each extract compared with the last;
   - each change proposed as a change set: a new material, a code, a buying price into New.
   - SAP's codes reconciled with Nucleus's and Bay One's, so each part has one code.
3. **Reconfigure on the fly.** The front layout as a setting on any construction (1 shutter, 1 drawer and 1 shutter, 2 drawers, 3 drawers and so on), priced by Nucleus's bill and checked by the construction rules (drawer heights by runner, hinges by door, the minimum widths), kept only when someone saves it.
4. **Handles and other parts retired in one go.** Handles (and hinges, runners, legs) as masters, and a change set that retires any of them with the replacement each item takes, so that 800 handles go as one change set, from a screen or from Ask.
5. **D2M.** In this order:
   - the BOM split by where it goes, with each module's factory: MA Interiors or Avayukta for Bangalore's modular, DC Factory for custom work;
   - one board optimisation a day over every project released for production, by board and shade, with offcuts kept;
   - each machine's program, matched to the factory's own files;
   - panel labels.
6. **People and access.**
   - Procurement, category, core design, D2M and designer roles set up.
   - V2's catalogue opened to designers by role, as SKU Creator v1's look-only page is on SpaceCraft's address.
7. **The AI layer for both kinds of user.**
   - **For those who look:** Ask with utilisation and analytics, once V2 has real usage.
   - **For those who edit:** every action above asked for in the chat (a new item, a cost from a quote, an SAP mapping, a retirement, a city's list), always returned as a proposal a person approves.
8. **Cities and SpaceCraft.** The 32 cities' factors live once PD agrees them. The store's items in SpaceCraft, with the catalogue served in parts.

---

## What we need from HomeLane

- **An SAP extract, and a way to get the next one.** Most likely the material master, purchase info records with their prices, the vendor master and BOMs, as files or through an export job. The exact tables are for SAP's owners to say.
- **The factories' machine lists and a real program file from each machine.** Which machines MA Interiors and Avayukta run, and one project's 7 factory files from OrderWise, so that V2's output is checked byte for byte against what the machines run today.
- **SAP's plant codes** for MA Interiors, Avayukta and DC Factory.
- **How production is released each day:** which projects, in what order, and what the optimiser's output goes to.
- **Valence's buying prices and vendors**, in place of the HDS assumption.
- **The Asset Platform's models**, or access to export them.
- **Whether the HDS sheet's amounts include GST.**

---

## Open questions for PD

- Is KDT one of the machines at MA Interiors or Avayukta? (OrderWise's files point to Homag and Biesse, and "lease line" is its Leased Line engagement.)
- Where MA Interiors and Avayukta both price a material in SAP, which price is Bangalore's cost? The SAP rules take the lower until PD decides.
- Which factory makes modular for the other cities: MA Interiors and Avayukta for all of them, or a factory in each?
- Should the HDS correction re-cost the 31,104 store items now, or wait for Valence's buying prices?
- Should 5 mm steps apply to Nucleus's library modules too, which today keep Nucleus's own sizes (decision: non-standard sizes as standard)?
- Which BOM goes where: does hardware go to SAP as a purchase requisition, or to stores against stock?
- Should a reconfigured module ever become a SKU of its own, or stay a setting of its construction?
- Who gets which role first: procurement, category, core design, D2M, designers?
