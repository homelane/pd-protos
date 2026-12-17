# SKU Creator v2: one catalogue, run by agents and people, priced by one engine

*Draft spec for PD's review. SKU Creator is PD's prototype, not a HomeLane system. Nucleus, Valence and the Asset Platform are HomeLane's production systems, described here from their own documents (sources at the end). How we build it: [v2-architecture.md](v2-architecture.md).*

**The governing thought.** A new SKU or module should go from its source (a drawing, a vendor sheet, a photo) to live in every application in 5 minutes or less. We call this target **5 minutes to live**. To get there, v2:
- keeps Nucleus's shape: materials, construction, modules, price versions and a BOQ for every order;
- holds made-to-measure and fixed-size items in one catalogue;
- has agents do the creation and upkeep that people type in by hand today;
- works out every price with one engine;
- lets people and agents work on the same web screens.

## The scenario

- **Situation.** HomeLane runs its catalogue in 3 systems:
  - **Nucleus** holds the modular, made-to-measure catalogue. It has a desktop Configurator and Price Manager, 3 MySQL databases (the catalogue alone is 140 tables), an API that SpaceCraft Pro prices against, and an AutoCAD plug-in that turns each order into cut lists and CNC files.
  - **Valence** holds traded goods.
  - **The Asset Platform** holds the 3D models between them and SpaceCraft Pro.

  SKU Creator already holds both kinds of item in one catalogue. It reads Nucleus's module export (4,664 modules), and all 6,550 enabled layouts build.
- **Complication.** Setting up a module like an existing one takes hours, and a release waits up to 2 weeks. A person types every rate, markup, mapping and construction exception into desktop tools, and most mistakes show up only when someone asks for a price.
- **Question.** Can one catalogue, run by agents and people together, take a new item live in 5 minutes and price it from cost and margin, without a mistake reaching a quote?
- **Answer.** Largely yes, and mostly with parts SKU Creator already has. The new parts are:
  - pricing every configuration from its costs;
  - one item record for made-to-measure and fixed items;
  - a web screen for every layer;
  - publishing an item on its own;
  - 5 agents.

## What is hard today

1. **Changes are slow to reach users.**
   - A change waits for a release window of up to 2 weeks, against a target of 2 days or less.
   - Any product or price change reloads the API's cache: 2 to 5 minutes in which every call but health checks is refused.
   - A module like an existing one takes hours to set up.
   - A new city is about 20 steps across 5 roles and takes 3 days.
2. **Costs and markups are typed in, and nothing checks the margin.**
   - Nucleus does price from cost: "Base Price: What we pay suppliers", times a markup factor. But people type both in, for each price version and city:
     - base prices go into 8 tables;
     - markups go into 4 more: by room, product, module, core and city; by finish variant; by wardrobe internal set; and by city.
   - Nothing checks a price against a margin floor. Labour, delivery and fitting are not lines: the sample's process fee is 0.
   - When a price is missing, the engine quietly falls back to the same version for all cities, then to the latest version. So a project locked to an older version can be priced from a newer one without anyone knowing.
   - Anything added after a version is made has no price in it.
   - The only check before publishing is no zero prices and no zero markups, so errors mostly show up at quote time.
3. **Construction is hard-coded or copied.**
   - 18 mm board and the laminate backer (coloured at HomeLane, white at Doowup) are in code.
   - Hardware can't follow a module's depth, so modules are duplicated by size range, and DesignCafe runs as a parallel set of "-DC" copies.
   - The drilling app recognises panels by name, and each new panel type is added to its rule files by hand.
4. **There are too many hand-offs between systems.**
   - A new module goes from the Configurator through the AutoCAD designer, Blender, the Asset Platform, SpaceCraft Pro and the drilling app to the BOM and cut list team: 7 steps across 5 teams.
   - Drilling review takes about 2 hours a model, upload about 1 hour, and validation cycles run past 24 hours.
   - Each new SKU's SAP fields (procurement type, sourcing, reorder point, HSN) are set by hand.
5. **There are 2 catalogues, run from desktop tools.**
   - Nucleus and Valence both hold SKUs.
   - The Configurator and Price Manager are Windows desktop apps, installed by hand from the vendor's code repository.
   - The Asset Platform has a web front end of its own.
   - SpaceCraft Pro's repeat tickets include many Configurator and 3D-module issues.
6. **Custom work sits outside the system.**
   - Many projects ask for custom sizes or construction, and their cut list, BOM and drilling are done by hand.
   - Items that run out of stock have no replacement path.
7. **The knowledge sits in code and with a few people.**
   - The documents are handover notes from a vendor and from a takeover team.
   - Module pricing is being written up from the source code.

## What we can build on

- **HomeLane is already moving this way.**
  - Nucleus moved to Java in October 2026 as 5 services; the database and Configurator are unchanged.
  - The P&T plan names:
    - one SKU application across Nucleus and Valence;
    - a rule and validation engine shared by SpaceCraft Pro and the catalogue;
    - CSV onboarding;
    - an AutoCAD designer tool.
- **SKU Creator already has most of the parts:**
  - one store, one price rule and one check for parametric, fixed and site items;
  - geometry to 3D model, drawings, cut list, drilling and cost, so a module needs no separate modelling;
  - Create with Claude, which makes a SKU from a drawing, a store page or a photo;
  - rules as data, with a tier and a basis;
  - maker and checker, and close, never pull;
  - a release gate that plays the whole journey;
  - kept prices.
- **What v1 gets wrong, and v2 fixes.**
  - **Frozen prices.** v1 freezes a price on each SKU version, so a cost or rule change means new versions of every unit it touches: 148 units for the margin floor, 106 for the load rules.
  - **Whole-catalogue releases.** Releases go out by hand, in cycles, so a new item waits for the next one.
  - v2 stores costs and rules, prices a configuration when it is asked, and lets an item go live on its own.

## The structure: 6 layers, 1 engine, 1 set of screens

| Layer | What it holds | Today | Agent | Who approves |
|---|---|---|---|---|
| 1. Masters | Every board, finish, shade, edge band, glass and hardware item, with evidence, ERP code, brands and the cities it is sold in | Configurator tables and 6 city tables | Librarian | Category team |
| 2. Costs | Cost per sq ft, running metre or piece, by city and date; a bought item's buying price; fabrication, delivery and fitting as their own lines | 8 base-price tables per price version; Valence prices | Buyer | Price owner |
| 3. Price policy | Markup by class, with the floor held at the deepest discount; layers for channel (customer, dealer) and brand; offer, design fee, GST | 4 markup tables per price version | Buyer drafts, Checker tests | Price owner |
| 4. Construction rules | Thickness, backer, hardware by depth and load, edge band, drilling patterns, panel names, each with a tier and a basis | In code and in the drilling app's files | Engineer | Category team |
| 5. Items | One record per family. Made to measure: size ranges and steps, shutter combinations, allowed options, defaults. Fixed: the same record at one size. Site work: priced per sq ft or running ft. A brand is a style on the item, not a copy | Nucleus: cabinet type, subtype, sizes, shutter combinations; Valence: traded SKUs | Engineer, Librarian | Category team |
| 6. Price version | Layers 1 to 5 frozen together, moving New, then Latest, then Old | PVID, cloned in the Price Manager | Checker | Price owner publishes |

**The engine.**
- **Input:** a configuration (item, size, options, city, channel and version).
- **Output:**
  - the panels, the cut list, and drilling and a DXF for each panel;
  - the 3D model;
  - the hardware;
  - each line's cost and price, with its source;
  - the SAP lines.
- **Fixed items:** for a fixed item, the engine reads its one size and its buying cost.
- **Who uses it:** SKU Creator, SpaceCraft, the factory and finance call the same code.
- **What agents can't do:** they never work out a price themselves.

**One set of web screens, for people and agents together.**
- Every layer has a web screen. Together they replace the Configurator, the Price Manager and the Asset Platform's front end.
- On each screen, a person can do everything an agent does.
- Every agent change shows on the screen as a proposal, or as a done change, with who made it, its evidence and an undo.

**Agents work under a policy that people set.**
- The approval policy says what an agent may finish on its own: for example, a buying price refreshed within a set band, a missing ERP field filled in from its class, or an item's photo replaced.
- Everything else waits for a person on the same screen.
- Nothing is switched on by default, and every change can be undone.

**Checked before publish, at 2 levels.**
- **An item.**
  - Before it goes live, it is built and priced at every size step, finish and city it is sold in.
  - It then joins the Latest price version on its own. Adding an item moves no other price, so it needs no new version and no release window.
- **A price version** (a cost or policy change).
  - The whole catalogue is built and priced. Any combination that fails to build, has no cost or sits under the margin floor blocks it.
  - The Checker writes the difference against Latest and re-quotes the reference designs.
  - Every publish is a new version; there is no overwrite.

## 5 minutes to live, worked through one new module

The case Nucleus finds slowest is a module like one that already exists ("Need to reduce time from hours to mins"). In v2, each minute below is a target:

1. **Minute 1.** The Engineer reads the drawing or the request and drafts the item from its nearest family: sizes, shutters, hardware by depth and allowed finishes. If it needs a master that doesn't exist yet, the Librarian proposes it in the same draft.
2. **Minute 2.** The engine builds the item at every size step: 3D model, drawings, cut list, drilling, BOQ, cost and price. Nobody uploads a model separately.
3. **Minute 3.** The Checker runs the item's checks:
   - the construction rules;
   - the build at every setting;
   - a price at or above the floor in every city.

   The ERP mapper proposes its SAP fields.
4. **Minute 4.** Someone on the Category team sees one screen and approves. The screen shows the item, what it was made from, the check, and the prices and margins.
5. **Minute 5.** It joins the Latest price version and reaches SpaceCraft through the catalogue feed.

**Today**, the same module takes 7 steps across 5 teams, then waits up to 2 weeks for a release.

**A fixed item**, such as a sofa from a vendor sheet, takes the same 5 steps with one size and its buying price. Its 3D model is made from the vendor's file or its photo.

## Pricing and price versions

**One module, priced both ways.** Nucleus's documents price one sample: B1S, a single-shutter base unit, 450 × 560 × 650 mm, its panels and its hardware priced apart.

- **Today, from Nucleus's BOQ code:**
  - **Panels.** Each panel's size is a formula on the cabinet, such as width "W-4" and height "H-36". Its price is worked out as:
    - panel price = area (m²) × core rate + area × top laminate rate + area × bottom laminate rate + perimeter × edge band rate;
    - each rate per m² = base price per sq ft × markup × 10.764.

    The documents' own example works a BWP Ply 18 mm core this way: its base price a sq ft, times its markup, as a rate a m², times a 596 × 764 mm panel's area.
  - **Swapped boards.** A mapping table can swap a panel's board, for example a back panel in BWP Ply, "for cost optimization or availability".
  - **Hardware.**
    - Hinges follow shutter height: up to 600 mm takes 2, 900 mm 3, 1,200 mm 4, 1,500 mm 5, and anything taller 6. They are then picked by make, soft-close or not, 9C and blind corner.
    - Drawer channels follow cabinet depth less 50 mm, in lengths of 250 to 550 mm.
    - Other quantities come from a formula, such as "W / 1000", rounded up.
  - **The module.** Its price is woodwork (panels and shutters) + hardware + accessories.
  - **Channel layers.** A customer markup comes from the request when its flag is set, and a reseller markup comes from the city markup table.
  - **The sample.** For B1S, the markup factor is typed into a markup table. Since price version 10078, core and laminate markups are generic, no longer set per material.
  - **What we can't see.** From the price alone, nobody can tell what the unit costs us, what margin it earns or what labour it carries.
- **In v2:** the same lines come from the item, with the same structure (cost × markup for each component). Three things change:
  - **New lines:** fabrication, delivery and fitting become lines of their own.
  - **The markup** is the class's, set so the woodwork margin stays at the margin floor or more at the deepest woodwork discount.
  - **Formulas** for sizes, hinge counts and channel lengths become construction rules, each with a basis. A missing cost blocks the item's check instead of falling back.
  - The BOQ shows cost, markup and price on every line, and the unit's margin.
- **When a rate changes,** a new laminate cost moves every unit that uses it in the next version, and nobody edits a module or a markup grid.

**What a price version is.**
- **What needs a new version:** a change to a cost, a markup, the policy, or a rule that changes what an item is made of. A new item, or a new master nothing existing uses, joins Latest instead.
- **States:** New, then Latest, then Old.
- **Projects:** a project keeps the version it was quoted at. Nucleus already does this ("each project locks to a specific PVID"), and so do SpaceCraft's kept prices.
- **Cities and channels** are layers on one cost: a city's own cost where it differs, and a markup layer for each channel and brand.
- **Costs stay in SKU Creator.** A version carries a selling rate for each component, so SpaceCraft prices with the same engine and never sees a cost.

## The Asset Platform

**What it is today.** This comes from the 6 handover sessions (October 2025), the roadmap and the P&T notes.

- **The 3D and look layer between Nucleus and SpaceCraft Pro.**
  - Items come from Nucleus through Synapse, SpaceCraft Pro's backend (also called the aggregator), and are pulled in with "fetch and save".
  - A 3D artist adds the 3D, and publishing sends it back through Synapse to SpaceCraft Pro.
  - It runs on staging and pre-production only. There is no production instance.
- **Every item needs a hand-made model and hand tagging:**
  - **Modules:** the artist adds a dimension and uploads a Collada (.dae) model. Then they tag every mesh from drop-downs (which shutter, panel group, visible side and exposed panel), and set scale and grain.
  - **Wardrobe internals:** the same, with lighter tagging.
  - **Multi-part shutters:** the artist picks a dimension, uploads a model, and links each mesh to a shutter piece.
  - **Designs and sub-designs:** a design is the pattern on a front, such as a groove; a sub-design is that design for one zone, size and shutter type. There is one model per design, sub-design and shutter type, uploaded one by one, with no copy script.
- **Materials.**
  - There are about 112 mesh types, each with one default material.
  - A material's look (metalness, roughness, opacity, textures) is set here.
  - A new category shows in SpaceCraft Pro only after someone sets its default cabinet, shutter, core, colour and glass, and makes a preset, by hand.
  - A new mesh type is a code change and a deployment.
- **What goes wrong.**
  - **Failures are silent.**
    - A mesh with a missing or old shutter tag shows no material, while the API reports success.
    - A design larger than its module disappears.
    - A category whose materials are untagged gives a server error.
  - **Copying a family loses its mesh links,** and a developer rebuilds about 1,000 of them from a CSV.
  - **Syncs are run by hand,** a dozen refresh calls in a set order. They create duplicate materials and categories, which are cleaned up by deleting database rows.
  - **Bulk changes are SQL run by a developer.** There is no written table map, no check that a model matches its module, and no audit trail.
  - **Nothing says why an item is missing.** A material shows to a designer only once Nucleus has tagged it and the Asset Platform has published it, and no single place answers "why can't the designer see it".
  - **The API key belonged to one person** and was shared between pre-production and production. When that person left, every call broke.

**In v2.**
- **Made-to-measure items:** the engine makes the 3D model from the same geometry as the cut list, with every part named by its role. There is no upload and no tagging, and the model can't differ from what the factory makes. SKU Creator already makes its models this way.
- **Designs and sub-designs** become construction rules on the front: pattern, zone, sizes, shutter types and handle side. The engine draws them, so every live combination has a model.
- **Materials:** one record per shade code, with its look settings and textures, attached by part role. Mesh types are data, not code. SKU Creator's Finishes board holds 507 current shades.
- **Fixed items:** each model comes from the vendor's file, or is made from its photo and checked against it.
- **One publish, all or nothing.** An item goes live only when its model, materials and defaults pass the item check, so nothing reaches a designer half-made. A failure names what is missing and who fixes it.
- **What happens to the Asset Platform:** it becomes the 3D and material screen of the one catalogue, where people and agents look, compare and approve.

## The agents: creation and upkeep

| Agent | Creates | Keeps up |
|---|---|---|
| Librarian | Master rows from vendor sheets, drawings and the Core Finish Sheet, with evidence; fixed items from vendor sheets and store pages | Duplicates, stale evidence, missing photos and textures |
| Buyer | Costs from procurement rate cards (CSV, PDF, email), matched to masters | Buying prices, stock-outs (with a replacement proposed), what moved in each card |
| Engineer | Made-to-measure items and construction rules from drawings; custom requests as configurations the engine builds | Items a rule change breaks; duplicated modules folded into one family |
| Checker | The item check and the price-version check | A nightly build and price of the whole catalogue; items near the margin floor |
| ERP mapper | SAP fields for each new item, from its class and supplier | Items missing ERP codes after a publish |

A new city is a flow across them:
1. The Librarian copies availability from the nearest city.
2. The Buyer adds that city's costs.
3. The Checker lists the gaps.
4. The price owner publishes.

## What we do next

How we build it is in [v2-architecture.md](v2-architecture.md): the components, the data model, the engine, publishing, the agents and the screens. It builds in 7 phases, each ended by a test:

0. **Measure.** Time a new module and a new fixed item in v1 today, and time each engine step, so the targets come from real numbers.
1. **The engine.** One `configure` call, with quantities worked out once per size and priced by rates.
   - It must match Nucleus's B1S sample line by line.
   - Selling rates must give the same price as costs to the rupee.
2. **The price version.**
   - Costs become rows by city and date, with policy layers, New, Latest and Old, and a version lock on each line of a design.
   - A cost change makes a new version, and no SKU is re-versioned.
3. **Item publish and the feed.** An item joins Latest after its own check, and SpaceCraft reads the feed and runs the engine. An approved item reaches SpaceCraft within a minute.
4. **The screens:** Costs, Policy, Looks, Versions and Activity join today's pages, with agent proposals inline and an undo on every change.
5. **The agents:** first the Engineer and Checker, then the Buyer, then the Librarian and ERP mapper, then upkeep. A new module and a new fixed item each go live in 5 minutes or less, on 10 real cases.
6. **Rules out of code, and factory outputs.**
   - Thickness, backer and hardware by depth become rules.
   - Duplicated modules and -DC copies fold into families.
   - The cut list, a DXF for each panel and the SAP lines match Nucleus on 20 real orders.

## Open questions

- **How Nucleus's markups combine.** The Price Manager document says "Base Price × (1 + All Applicable Markups)", and the BOQ document says "Base Price × Markup Factor". Its code shows only the factor (one for core in its example), and its city markups are written as percentages. Whether the layers add or multiply needs the source code.
- **Unexplained fields, left as they are for now:**
  - S1 and S2 validity on a price version;
  - the customer price, reseller price and woodwork markup flags.
- **Real costs.** Procurement costs by city. SKU Creator's rate card holds market estimates today.
- **Decisions for PD.**
  - **City pricing:** real costs per city, or all-India cost plus city surcharges as today?
  - **Channels and brands:** which get a policy layer of their own (customer and dealer; HomeLane, DesignCafe, Doowup)?
  - **What agents may finish on their own:** the first rules of the approval policy.

## Sources

- Core-Catalog-Tech-Roadmap (slides, 2023 to 2024).
- Nucleus Architecture, Interacting with Nucleus API, Nucleus Config API Reference, Nucleus Suite Installation and Maintenance, and DXF Application Documentation (the vendor's documents, 2020 to 2021).
- Nucleus Price Manager, Nucleus BOQ System, SKU_MAPPING, Q&A, the 2 Nucleus API flow documents, the Configurator Cabinet and Shutter tab documents, MVVM Pattern Implementation, the KT plan, and Detail_Pricing.csv with Price_Payload.json.
- Catalog-Manager-Docs: DB Schema Reference, ER Diagrams, Catalog Queries, Nucleus Help.
- Asset Platform handover sessions, October 2025, transcribed on this Mac: `docs/nucleus-today/asset-platform-kt/`, with notes in `asset-platform-notes-a.md` (modules, internals), `-b.md` (multi-part shutters, material sync) and `-c.md` (designs, default materials).
- Homevista Product and Technology Monthly, October 2026; the P&T roadmap workshop and weekly catch-up transcripts, October 2026.
- The Nucleus catalogue flow page shared on claude.ai (for the city launch steps).
- SKU Creator's own PRD: `docs/prd-catalogue-creator.md`.
- Reading notes, one file per area: `docs/nucleus-today/` (pricing, configurator, database, architecture).
