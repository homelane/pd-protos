# The catalogue creator and configurator: product requirements

**Date:** 25 Oct 2026 · **Version:** 1.0 · **Confidential**

> **Scope.** This document covers the catalogue creator and configurator, known internally as SKU Creator: the application where every item HomeLane designs with is made into a SKU, built, checked against the construction rules and standards, costed, priced, approved and released to SpaceCraft and Roster, with the internal storefront that shows the live catalogue. SpaceCraft (the designer's canvas), Roster (the order system) and the design platform's module library are specified separately. Where SKU Creator meets one of them, this document describes only SKU Creator's side; the full rules, standards, rates and price terms are on the Rules and Engines page.

> **Status.** Each feature carries its status in the current build: **Built** (with the date), **Partial** or **Planned**. Many Partial items are made and wait only for the Category check.

---

## The governing thought

The catalogue creator turns every item HomeLane sells into **one checked SKU**, built from evidence and the construction rules, costed from what it is made of, priced by one rule, approved by a person who did not make it and released to every application, so every design, quote and factory file reads the same record.

---

## 1. The scenario

**Situation.** A HomeLane unit is defined in many places: the CID and PID drawings, the design platform's module export, the Core Finish Sheet, quotes and HomeLane Store pages.

**Complication.**
- None of them is a single, checked record that a design tool can build, draw, cost and quote from.
- Values get guessed, and a value nobody stated gets read as "not compatible".
- Discontinued units stay in designs, and nothing stops an item being pulled while a booked project still needs it.
- Nobody can say what a unit costs us against what we charge, so prices drift under the margin floor.
- Each application keeps its own copy of prices and rules, so the same design can be priced 2 ways.

**Question.** Can one application hold every SKU as a checked, buildable, priced record, and be the only place the live catalogue comes from?

**Answer.** SKU Creator makes each item one SKU with a source behind every value. Code builds its 3D model, drawings, cut list and drilling from the construction rules; its cost comes from its cut list and its price from one rule. 2 checks stand before live (the system's, then a person on the Category team), and numbered releases, tested end to end first, carry the live catalogue, its rules and its price policy to SpaceCraft and Roster.

---

## 2. Who uses it

| Who | How they use the catalogue creator |
|---|---|
| **Maker** (anyone creating or changing a SKU) | Makes or changes a SKU with Claude, in the editor, from a module template, as a preset or from the HomeLane Store, then sends it for the Category check. |
| **Category checker** (the Category team) | Approves versions into the live catalogue or sends them back, confirms sizes estimated from photos, approves styles, makes or declines switches (closed to new designs, discontinued) and makes releases. |
| **Price owner** | Approves price lists by city and date. |
| **Designer**, through SpaceCraft | Designs homes only on released SKUs. Is told in SpaceCraft and in Roster when a unit they used is retired. Their searches that find nothing feed what to build next. |
| **Operations and finance**, through Roster | Take each home's margin unit by unit from the unit costs every release carries. |
| **Internal teams**, through the storefront | Browse every live SKU with its photo, 3D, sizes, offer price and why it costs what it does. |
| **Developers and integrations** | Read the catalogue feed, 3D models, drawings, cut lists and drilling files over the API. |

---

## 3. What success looks like

- **Primary: every design is built on SKUs that can be made and priced.** Every live SKU reaches SpaceCraft drawable, priced and placeable, and none is left out of a release without a stated reason.
- **Evidence.** Every stated value has a source; estimates and assumed rates say so wherever they show.
- **Margin.** No live price sits under the margin floor at the deepest discount in its class's band.
- **Control.** Nothing is discontinued while a project between booking and installation uses it, and designers are told when a unit they used is retired.
- **Category team time.** Low-risk changes clear quickly, and checkers spend their attention on the risky ones.
- **Safe releases.** No release reaches designers before it has passed the release gate.

There are no baselines yet. The app can already show the coverage list of every live SKU and why one did not go out, the rule register's findings across the live catalogue, a check of the whole catalogue as built, the Category check queue graded by risk, and use and gaps on Insights (on a simulated order book until real order lines are connected).

---

## 4. Product rules

These hold across every feature below.

- **Evidence for every value.** Each stated value has a source, a quote and how it was found. No evidence means "not stated", never "not compatible".
- **Never present an assumed number as fact.** Estimates say so: "to confirm", "assumed", "ballpark", "code pending", "no swatch".
- **Claude proposes, code builds.** Claude reads references and proposes values; deterministic code builds the geometry, so the output is repeatable and accurate enough to make.
- **Rules before AI.** Standard edits and checks run as code at no cost; Claude is called only for judgement, such as reading a drawing.
- **2 checks before live.** The system check must pass, then someone on the Category team who did not work on the version approves it. The database enforces it, and an approval is never recorded on anyone's behalf.
- **Latest version wins.** A live version is frozen. A change is a new version, and the old one stays live until the new one is approved.
- **A SKU is a build, not a size.** A made-to-measure unit has one code per family, never a width, and is made at any size inside its ranges and steps.
- **Price from cost, by class.** A price is what the item costs us, delivered and fitted, times its class's markup. No price may sit under the margin floor at the deepest discount.
- **One price version.** Each class's discount band, the offer and the design fee are set here and go out in every release; every application prices by them.
- **Close, never pull.** An item that a project between booking and installation still needs is closed to new designs, never discontinued, until that project is installed. The Category team makes a switch; Claude only proposes one.
- **Tested where it reaches.** A release goes out only when the release gate passes.
- **Internal only.** Customers never pick materials, finishes or hardware by name; the catalogue stays behind the designer.

---

## 5. The journey at a glance

1. **Make or change a SKU:** with Claude, in the editor, from a module template, as a preset or from the HomeLane Store.
2. **The system builds it:** 3D model, plan and elevation, cut list, drilling and cost, all from the same geometry.
3. **The system check:** construction rules and standards, the build check at every setting, the price rule and the one-product check.
4. **Send for the Category check:** the pre-review grades each change by risk.
5. **A checker who did not make it approves it,** or sends it back with a reason.
6. **Release:** by hand, with a reason, after the release gate passes; SpaceCraft and Roster take it.
7. **Designers design with it.** A closed or discontinued item leaves new designs, and Roster gets an ask on each home that uses a retired unit.
8. **The Category team watches the catalogue:** use, gaps, duplicates, switches and what to build next.

---

## 6. Features and user stories

### Epic 1. Making and changing a SKU

Every way in goes through the same save path and the same checks.

**1.1 The In progress board.** Built, 9 Oct.
*As a maker, I want my drafts and what waits for the Category check in one place, so that I can see what is mine to finish.*
- Drafts and the Category check as columns, with the count waiting to be checked.
- Create with Claude is the page's one main action.

**1.2 The SKU editor.** Built, 29 Sep; tabs 10 Oct.
*As a maker, I want to see the unit change as I edit it, so that I know exactly what I am sending for check.*
- Tabs for Sources, Basics, Size and model, Options, Finishes, Hardware and fits, Price and Specs; a tab with something to fix carries the count, and an item on the system checklist opens its tab.
- A live 3D, plan and elevation preview beside the fields; parameter values and finishes can be tried, with the price.
- Kitchen base units open in a Guided view: what it is, what is different, what the rules set (each value with its reason, basis, source and an Override), the checks, then send.
- A made-to-measure unit's size is never asked for: it comes from its generator at its defaults.
- Chat with Claude reopens the conversation that made the SKU.

**1.3 Module templates.** Built, 1 Oct.
*As a maker, I want to start a made-to-measure unit from the design platform's own module, so that it is built the way the factory builds it.*
- The design platform's module library (Nucleus) is imported: 7,129 modules, 6,550 enabled, with their fronts, accessory fits and hardware.
- Search by words or code, filter by brand and class, preview in 3D, elevation and plan, set the size inside the module's range and steps, then Create SKU. No AI.
- Each SKU copies its module's definition, so it builds the same however the library changes later.
- A module's detail lists the SKUs made from it, with their use and state, and Discontinue, Close to new and Continue it (17 Oct).
- Broken rows in the export are repaired as they are read (20 Oct); what can't be repaired is listed for the library owner.

**1.4 Presets.** Built, 9 Oct; parts made to measure 19 Oct.
*As a maker, I want to put live SKUs together as one unit, so that a TV wall or a wardrobe with a study table is one thing to place and price.*
- Parts are placed beside, above, on the wall over, inside (an appliance in a unit's opening) or on the face of another part (a TV on its panel).
- Each part keeps the live version it was added at; the preset's price is the sum of its parts.
- Its own checks: every part live, nothing overlapping, an appliance fitting its opening by the maker's stated cutout, floor units in line, gaps no wider than a filler.
- A part made to measure goes in at the size the preset needs, inside its ranges, so a preset uses a family's one SKU rather than a SKU per size.
- A part still being made can be used; the preset waits until every part is approved.
- Made in the preset builder, through Create with Claude, or over the API.

**1.5 Values read from files.** Built, 29 Sep, without AI; Partial, 1 Oct, with Claude.
*As a maker, I want values found in a drawing or spec sheet for me, so that I don't type them.*
- A pattern matcher finds values in text without AI.
- Read with Claude in the editor proposes values from PDFs and photos, each with its quote and place. Partial: in the build, not yet tried live.
- *Planned:* a golden set of 10 real spec sheets and CIDs, to measure how well values are read.

### Epic 2. Create with Claude

The fastest way in: a conversation that makes the draft, cites its sources and sends it for check.

**2.1 Create a SKU by chatting.** Built, 30 Sep.
*As a maker, I want to drop a drawing, photo, spec sheet or link and say what the item is, so that the draft is made for me with its sources.*
- Claude creates the draft (kind, category, generator, name) as soon as it can tell what the item is, cites what the files state, and asks for what is missing.
- For a made-to-measure unit it finds the matching library module and makes the SKU at the stated size; a size outside the module's range is refused.
- Several SKUs in one chat, one after another; a range sheet is listed first and the maker picks which to make.
- The draft updates in 3D beside the chat. Each turn shows its tokens and cost against a spending limit per chat.
- Tried live on one 22-page drawing set; other file types only with a scripted stand-in so far.

**2.2 Rules before AI.** Built, 1 Oct.
*As a maker, I want plain edits applied at once and at no cost, so that Claude is used only for judgement.*
- Plain edits ("width 900", "3 drawers", "bar handle") and width variants are applied by the rules, marked as such, and still work after a chat reaches its limit.
- A message the rules only partly understand goes to Claude whole, never half-applied.
- Long PDFs go as their text; Claude opens only the pages it needs.

**2.3 Sent for check when done.** Built, 11 Oct.
*As a maker, I want a finished SKU sent for check without another step, so that nothing clean sits in drafts.*
- A finished turn sends each SKU it made or changed with nothing to fix for the Category check.
- A status card under the turn says what came from the files, from the maker and from defaults, and what was checked and what wasn't. It is built from the saved draft, not from Claude's wording.
- Asking to change a sent SKU takes it back from the check, changes it and sends it again.
- Claude never publishes, and never fills in typical values: only a size read off a photo may be estimated, for the checker to confirm (see 4.4).

**2.4 Read a link.** Partial, 11 Oct; shop data in full 17 Oct.
- A pasted link, or one Claude finds: the page text, a shop's product data (every size and colour, swatch colours, each variant's price and MRP, a photo per colour), up to 6 photos and a listing's product links.
- The HomeLane Store's, Shopify's and schema.org product data are read in full.
- Partial: a page built entirely by script, with no product data, still gives too little; the chat then asks for the sizes.

**2.5 Beds from a store page, checked against the photo.** Built, 17 Oct.
*As a maker, I want a bought piece modelled to look like its photo, so that designers and customers see the real thing.*
- Any bed from its store page as a recipe: the headboard's outline and face, band, wings, trim, base, legs and every fabric it is sold in; its other sizes become SKUs, each size and price cited to the page.
- Claude looks at its own model beside the store photo, names what differs and corrects it: one correction round per model, and no turn ends on a change it hasn't looked at.
- *Planned:* a sofa recipe. Sofas and other furniture are laid out from parts today.

**2.6 Concepts from outside photos.** Built, 11 Oct; moving parts 18 Oct.
*As a maker, I want to show something the catalogue doesn't make yet, so that a design can include it.*
- Arches, jaali and parts laid out to a stated size, marked Concept and never presented as a HomeLane product; size and price come only from a link or the person.
- A part can belong to the closed or the open pose (a footrest out, a flap down) and can tilt; a Pose option shows it open, and the stated size is the closed one.
- Claude says when its closed model misses the stated size by more than 3%.
- *Partial:* concepts reach SpaceCraft only when listed or filed under loose furniture.

**2.7 Use what is live, closed by default.** Built, 18 Oct.
*As the Category team, I want Create to reuse a live unit rather than make a duplicate, so that the catalogue does not fill with twins.*
- An ask for a live unit at a size inside its made-to-measure range makes nothing and shows an Already live card that opens it; a separate SKU is made only when the person asks for one.
- Wardrobes, lofts, TV walls and cabinets get a side panel at each end, a top and fronts; the searches say which units are open.

**2.8 The Create showcase and chat housekeeping.** Built, 12 to 18 Oct.
- 11 example asks on the empty Create page, in 2 groups (modular units and combinations; beds, sofas and more), each put into the message box to read, change and send.
- Delete a chat: it says first what goes and what stays (live SKUs, shared SKUs and preset parts always stay).
- Older chats keep working after Claude's instructions change.

### Epic 3. The HomeLane Store as a source

Bought pieces come from the store's own pages, priced as the store sells them.

**3.1 Read the store and make SKUs in bulk.** Built, 20 Oct.
*As the Category team, I want the store's pieces in the catalogue from its own pages, so that designers can place what HomeLane sells.*
- The store's Spacecraft collection is read: products and size options, brand, selling price, MRP and stated size. Vendor prices are never read.
- Ready-made SKUs are made from it in our categories, drawn at the store's size by the generator for their kind, priced at the selling price, citing the page, and sent for the Category check.
- Duplicates and products with no stated size are skipped and listed.

**3.2 Sizes read in their own units.** Built, 21 Oct.
- Each number is read in its own unit (metres, inches), the metric figures where the store gives both, and with no unit the unit its category fits.
- A sofa's width is its longest side when it clearly is, and a coffee table's height its shortest.
- Reading sizes again makes a new version of each SKU whose size changes, citing the page and how its unit was read. A size the store states wrongly stays for the checker.

**3.3 Store pieces look as they are.** Built, 21 Oct.
- Each piece is drawn by the generator for what its name and the store's fields say it is (chairs, storage with its doors and drawers, lights by type, sinks with their bowls), in the store's colours as shades of their own.
- Its photo is its picture, and the store's details (materials, colour, warranty, type) are in its notes.
- Colours are display colours read from the store's colour names, not a specification.
- An approved version's pictures are frozen with it, so a new look shows once its new version is approved.

**3.4 A curated few, the rest taken back.** Built, 25 Oct.
*As the Category team, I want a few pieces per category drawn in detail rather than many drawn roughly, so that what designers see is worth placing.*
- Of the 1,289 store SKUs in 15 categories (sofas, chairs, tables, mandirs, lights, chimneys, hobs, sinks, water purifiers, geysers, TVs, small appliances and more), 65 chosen for their range are drawn to their photos, with their colours read off the photo.
- The other 1,224 are discontinued; nothing in a project or a design used them.
- Sizes are corrected where the store's own label or the maker's listing shows the import read them wrong.
- Beds, storage, kids' furniture, fridges, ovens, microwaves, washers and dishwashers stay as they were.

### Epic 4. The SKU record

One definition for every item, with its versions, its evidence and its code.

**4.1 One definition for every item.** Built, 29 Sep; site work 11 Oct.
*As a designer, I want every item, from a kitchen unit to a sofa, described the same way, so that SpaceCraft never needs to know what kind of item it is placing.*
- 5 kinds, set when the SKU is made and never changed: made from parameters (made to measure), hosted (sized by what it sits in, such as wardrobe internals), fixed (an object at a stated size), surface (paint, wallpaper) and site work.
- Fits between SKUs: an oven needs a cutout, a wardrobe offers a bay.
- One catalogue since 20 Oct: made-to-measure, ready-made and site-work SKUs in one line; how a SKU gets its size is its kind.
- Every SKU belongs to one price class: woodwork, services, furnishings, furniture or appliances.

**4.2 Versions and status.** Built, 29 Sep.
- Numbered versions. A live version is frozen and a change is a new version; the database holds one published and one open version per SKU.
- Only current SKUs, at their live version, reach the catalogue feed.
- Each version records the rule set it passed when it was sent for check and when it was approved (20 Oct).

**4.3 Evidence behind every value.** Built, 29 Sep; source check 11 Oct.
*As a Category checker, I want to see where every value came from, so that I approve facts, not guesses.*
- A source, quote, place and method behind every stated value; no evidence means not stated.
- Sources sit on the SKU as R1, R2 and so on: drawings, spec sheets, photos, product links and catalogue knowledge-base documents.
- The source check: a value cited to a PDF's text or a page must be stated there, or it is refused. A passing value is recorded as confirmed by the source check, never under a person's name.
- A value that can't be checked (read from a photo or a scan) is a note for the checker, not a block.

**4.4 Sizes estimated from a photo.** Built, 12 Oct.
- Only width, height and depth may be estimated, and they are recorded as estimates; prices are never estimated.
- Each estimate stops approval until the checker confirms it, one by one. Bulk approve refuses these units.

**4.5 One code per family.** Built, 19 Oct.
*As a designer, I want one unit for one build across its sizes, so that I pick a unit and size it rather than choose between near-identical codes.*
- A SKU from a library module is coded by its module, never a width. Its sizes are its ranges and steps, and a size asked for lands on the steps.
- 159 SKUs were re-coded. Every old code is kept as an alias, so saved homes, quotes, Roster and old chats still find them.
- A family's code can move to the SKU that should carry it (the priced, standard, most-used one).
- Names lead with plain English and carry no size.

**4.6 No duplicates.** Built, 19 to 20 Oct.
- A second SKU from a module that already has one is refused; Create says the existing SKU covers the size.
- Width variants are not made for modules.
- 2 live bought-in SKUs with the same name, category and size are one product twice: refused at the system check and listed.
- Live duplicates are proposed for closing, and duplicate drafts listed for sending back, for the Category team.

**4.7 Made to measure.** Built, 11 Oct.
*As a designer, I want a unit made to the space it stands in and priced by what it is made of, so that runs close without odd fillers and the price is fair.*
- Each unit's size ranges and steps come from its module; its fronts follow the size by the module's own formulas.
- A release sends the ranges, the unit's cost at sizes along each range, each part's shape at the fewest sizes needed, and its cost in each front finish.
- SpaceCraft draws the unit at any size from the part shapes (a door grows, a handle keeps its size) and prices it at the published price times the cost ratio for that size and finish, not pro rata.
- The cut list and drilling for that exact size are available on request.

### Epic 5. Building the unit: 3D, drawings, cut list and drilling

What is drawn is what is cut: one geometry gives the model, the drawings, the cut list and the drilling.

**5.1 Generators build every SKU.** Built, 29 Sep; library generator 1 Oct.
*As the factory, I want every unit built by code from its construction, so that the model, the drawing, the cut list and the drilling agree.*
- One library generator builds every module from its construction and the design platform's own front formulas; the formulas are read, never run as code.
- Template units (base, wall, tall, hinged wardrobe) and composite TV units drawn as their CID (13 Oct).
- Generators for false ceilings, ready-made proxies, styling props and loose furniture, surfaces, curtains and pelmets, electrical fixtures, beaded wall panels, HomeLane's own sofas and beds, and 7 store generators (25 Oct).

**5.2 One mesh for every picture.** Built, 15 to 18 Oct.
- One mesh builder for the 3D view, the card pictures and the exported model: crowned and tufted cushions, turned shapes, tubes and rounded outlines.
- Fabric surfaces (linen, velvet, boucle, leather, chenille) and wood grain at its true scale on any finish.
- Cards draw every generator-built SKU from its live model, so a generator fix shows everywhere at once.
- The same SKU always exports as the same model file, so SpaceCraft loads a model again only when its geometry changes.
- A model can be drawn to a picture from a product photo's angles, without a browser, to check it against its photos.

**5.3 Uploaded models.** Built, 29 Sep.
- A fixed item shows as a proxy (appliance, sofa, table, box) until a model is uploaded; an upload is checked against the stated size.
- Replace model on a live piece starts a new version.
- *Planned:* image-to-3D for ready-made items, scaled to the stated size.

**5.4 The cut list.** Built, 30 Sep; boards on every part 21 Oct.
- From the same geometry that draws the unit: panels by board, edge band, grain, hardware counts and the sheet layout on 8 x 4 ft sheets (2440 x 1220 mm).
- Every board part has its board stated by the board rule.
- A panel bigger than a sheet comes in pieces that fit one; a top, bottom or kick board longer than a board is made in pieces joined over a partition.

**5.5 Drilling.** Built, 30 Sep; whole library clean 20 Oct.
- Drilling from the construction rules (joints, hinges, shelf pins, runners, handles) as DXF, CSV and JSON, with a printable review pack.
- The whole module library drills clean: 103 issues across 6,550 modules brought to none.
- Shelf pins skip a spot a connector holds, hinge plates clear shelf pins on both faces, a hinge that would land on a fixed board moves along the door, and a joint with no room for a cam is dowelled and glued.
- Not covered yet: back-panel grooves, lift-up fittings and corner hinges.

**5.6 Shelves that don't sag.** Built, 19 Oct.
- A unit whose shelves would span past the limit for its board and use gets support partitions at the joints between its doors, else in equal bays, and its shelves are cut bay by bay.
- Wardrobes and storage allow for years of creep; kitchen, bathroom and TV units are held to the limit.

**5.7 Wardrobe internals in the wardrobe.** Built, 30 Sep; in the wardrobe 21 Oct.
*As a designer, I want a wardrobe's insides to come with it and swap bay by bay, so that the customer pays only for what changes.*
- A wardrobe's bays are found between its sides and partitions. A bay holding only loose shelves takes a fitting (hanging, long hanging, shelves, or drawers with a shelf) built to its size; a bay its module fits itself is kept.
- The wardrobe's price includes its default fittings; a swap adds or takes off the difference.
- Internals sold on their own are hosted SKUs sized to the bay; presets no longer take internals as a part.
- 12 live wardrobes have a new version with their bays, waiting for the Category check. The internals' rates are still sample data.

### Epic 6. Construction rules and standards

The rules settle what the construction documents and standards already settle, so a maker decides only what is left.

**6.1 The construction rulebook.** Built, 9 Oct.
*As a maker, I want the rules to work out what the CIDs already decide, so that I only decide what is left.*
- Rules of 4 kinds: derive (works a value out), allow (limits a choice), check (blocks or warns) and fit (how a SKU sits with the rest of the catalogue).
- Each rule carries the sentence a maker reads, its source and its basis: a construction document, the module library, a convention, a standard or a policy.
- A rule from a construction document blocks; a convention only advises until the Category team approves it.
- A derived value never overwrites one a person stated; an override needs a reason and shows to the checker.
- *Planned:* the rulebook beyond kitchen base units.

**6.2 Model checks.** Built, 9 Oct.
- They read the built 3D model: handles where the hand meets the front, a drawer box behind every drawer face, closed tops, blind panels, loft closures and fronts inside the unit.
- Nothing found on live SKUs after the October fixes. 286 library templates still fail, mostly library data, and a SKU made from one is blocked until it is fixed or overridden with a reason.

**6.3 Standards on record.** Built, 19 Oct.
*As the business, I want our construction held to published standards, so that what we sell is safe and lasts.*
- 20 standards on record, 14 adopted, among them BIS board and safety-glass standards, EN 1116, EN 14749, KCMA A161.1, System 32, Hettich and Blum hinge guidance and HomeLane's published kitchen sizes. Each says what HomeLane takes from it, with its source.
- They set the HomeLane specification: boards, glass, sheet, drilling, hinges, shelves, fittings and sizes.
- The Standards page shows the register, the specification, the units of cost, and every live module and preset checked against each rule. It is rechecked when the live catalogue or the rate card changes.

**6.4 Must-haves and good-to-haves.** Built, 19 to 20 Oct.
- Every check has a tier: a must-have blocks approval, a good-to-have warns.
- Must-haves include boards to standard, hinge counts, System 32 drilling, safety glass, fixing, the board allowed for the zone, shelf spans, one code per family, the sizes a unit is made at, the price rule and one product.
- Sink and vanity carcasses in BWP plywood is a must-have.
- Closure is checked as cabinets are built: an L corner has an end side on each arm, and a frame loft is closed by the walls, ceiling and unit round it, else a loft box. Units open by design are named.
- The register runs on its own before a release and fails while any must-have fails.

**6.5 Versioned rules.** Built, 20 Oct.
*As the Category team, I want to know which rules a unit passed, so that a rule change never slips into designs unreviewed.*
- Each rule has the date its definition took effect, in a dated change log; retired rules stay in it.
- The rule set has a version: its latest change and a fingerprint of every rule's definition and code, the specification, the board rule and the checks they call. It holds 58 rules today.
- A version records the rule set it passed; a release records the one it went out under, so a home's release says which rules its units passed.
- Before a rule change goes out, the register on the live catalogue and on the whole module library is compared with a reviewed baseline, and SpaceCraft's 8 reference designs are run on the catalogue the release would send. A release is refused while the rule set differs from the baseline.

**6.6 The build check.** Built, 21 Oct.
*As a designer, I want every setting a unit offers to build, so that nothing comes out inside out when I resize it.*
- A piece is built at its own settings and at every setting it is offered: each number at its least and most, each option and switch, and all sizes at their least together and at their most together.
- A part that comes out with no size, or less, fails: the piece can't be sent for check or approved.
- The generators hold their settings to what each piece takes: a detail that does not fit is left out, never the body.
- A check of the whole catalogue as built takes every SKU's live and open version through the system check at every size and option, with its price, and for a unit with a cut list its panels against a sheet, its drilling, costing and margin.

**6.7 One register with SpaceCraft.** Built, 20 Oct.
- SpaceCraft's space planning (compact homes, living layout by size, walkways, TV distance, dining, small rooms, walking room round a bed), kitchen planning (runs, fridge bay, fillers) and material rules (the least grade a unit is made at) are held here.
- They show on the Standards page, go out with each release and are part of the rule set's fingerprint.
- The fillers are one set of numbers for the preset rules and for SpaceCraft.
- A change here reaches SpaceCraft only through a release.

### Epic 7. Materials: boards, finishes, styles and hardware

Any finish on any unit its board allows, with real shade codes and named hardware.

**7.1 Boards by zone and finish.** Built, 19 Oct.
- The carcass and front boards each zone allows (wet, kitchen, dry), and the boards each front finish goes on (PU and membrane on HDHMR or MDF, pre-lam on its own board, glass and mirror in a frame).
- A default by rule where none is chosen, and a must-have that the chosen ones are allowed.
- Each library module is costed on every board its zone allows, and SpaceCraft prices the unit by the board chosen. A weaker board can cost more, because it needs support partitions.

**7.2 The Core finish board.** Partial, 17 Oct.
*As the Category team, I want HomeLane's Core Finish Sheet in the catalogue, so that units and styles use real shade codes.*
- Every shade on the sheet (656, 507 current) with its HomeLane code, vendor number, surface, use, edge band, ranges and status.
- Discontinued shades are kept for what used them and never offered.
- A swatch comes from HomeLane's finish image or the shade's RAL code, else the shade is marked as needing one; nothing is guessed from a name.
- Partial: 172 of the 507 current shades have a swatch, and the rest need the vendor's. The finish images are not yet textures in the 3D view or the exported models.

**7.3 A sheet shade for every colour.** Built, 17 Oct.
- A colour not on the sheet (a style's colour read off a homelane.com photo) is given its sheet shade by the Category team, with suggestions on the board: the same name first, then the nearest by colour.
- Styles using it go to SpaceCraft as that shade, with HomeLane's finish image painted on the units.

**7.4 The finish library.** Built, 21 Oct.
*As a designer, I want any shade on any unit its board allows, priced in that finish, so that the customer's look is not limited to a preset style.*
- Every current front, pre-lam and glass shade (593) goes to SpaceCraft with its finish, family, surface, vendor, HomeLane code, colour and image.
- Every unit is priced in every front finish (laminate, high gloss, thermo laminate, metallic, acrylic, PU, membrane, veneer, pre-lam), each on the board that finish goes on in its zone.
- Metallic laminate (brushed stainless) and veneer were added at market rates.
- 337 shades have no image or colour yet: they go out marked no swatch, never with a colour guessed from a name.

**7.5 Kitchen, wardrobe and TV unit styles.** Built, 11 Oct.
*As a designer, I want a room's colours to follow one of HomeLane's own designs, so that a first design looks like a HomeLane home.*
- A kitchen style sets the shade on the base, wall, loft and tall units, the accents and the counter. A wardrobe style sets its shutters, a second colour by pattern, inserts and profile; a TV unit style its console, back panel, cabinets and accents.
- Each cites the homelane.com design it is taken from and is drawn as a front view on the Styles page, with any problem.
- A style sets colours only: handles or Gola, and hinged or sliding doors, stay with the units.
- A Category checker approves styles under the same maker-checker rule; editing an approved style sends it back for approval, and an approved style goes out with the next release.
- 20 kitchen, 19 wardrobe and 17 TV unit styles are approved. Marble counters carry a market ballpark, marked as such.

**7.6 More finishes on shutters.** Built, 11 Oct.
- High-gloss laminate and glass on shutters, and mirror on wardrobes, so the styles' colours can be chosen on real units.
- Live units were re-issued as new versions for the Category check, with their prices unchanged.

**7.7 Hardware by make and model.** Built, 20 Oct.
*As the factory, I want each unit's fittings named by make, model and part number, so that the right hardware is ordered.*
- Each unit's drawer systems, lift-ups, hinges and runners are picked from what the module library fits it, and recorded on the version with make, model and part number.
- The other makes the library fits are choices in the editor; the Standards page lists the makes and the defaults.
- Catalogue control knows which modules a brand switch-off reaches.
- Live versions record theirs when they are next saved.

**7.8 The default shade and paints.** Partial, 17 Oct.
- Units default to a wood laminate instead of grey, through new versions waiting for the Category check; wood shades with HomeLane's image show it in 3D.
- 12 paints, one SKU per colour and no whites, for SpaceCraft's walls; the colours are representative until a paint maker's shade card is matched. Waiting for the Category check.

### Epic 8. Costing

What a unit costs us, line by line, with the source of every rate.

**8.1 The market rate card.** Built, 2 Oct; units of cost and rate cards from a file 19 Oct.
*As the business, I want every cost line to say where its rate came from, so that we know which costs are real and which are assumed.*
- Every line has economy, typical and premium values with its sources; a rate with no source must be marked assumed, or the card warns.
- These are market estimates, not HomeLane procurement prices, and they say so.
- Every rate carries the unit costing multiplies it by (26 units, from a sq ft of board to a sliding wardrobe set); a card that breaks this is refused.
- A rate card can be read in from a CSV with effective dates, and one chosen for costing. The costing, the release and the editor all read the active card.
- *Planned:* procurement rates in place of market rates.

**8.2 Cost from the cut list.** Built, 2 Oct; fixings 19 Oct.
- Boards, faces, edge band, glass, profiles, hardware and fabrication, from the unit's own cut list and drilling, with wastage, checked against market benchmarks.
- Fixings are costed: hanging brackets on wall-hung units, anti-tip fixings on tall units and wardrobes, sliding fitting sets, toughened glass and wood-frame rails.
- Rates were added to close cost gaps (aluminium shutter and glass profiles; a hanging rail and a solid wood frame, both marked assumed until the Category team sets them).

**8.3 Full cost, delivered and fitted.** Built, 13 Oct.
- Full cost is the cost to make plus delivery and fitting: packing, transport by volume, installation and consumables.
- A piece (a filler, a panel) costs less to deliver and fit than a cabinet, and a wall panel is fixed on site by the sq ft, not fitted as a cabinet (21 Oct).
- Delivery and fitting rates are assumed until finance sets them, and say so.

**8.4 The costing view.** Built, 13 Oct.
- Each line with its rate and its sources, the cost to make, delivery and fitting, and the full cost.
- The margin the SKU's price earns across its class's discount band, and the list price that holds the band.

### Epic 9. Pricing

Every price worked out the same way, held above the margin floor, and sent to every application as one price version.

**9.1 Prices with a source.** Built, 6 Oct; store prices 7 Oct; estimates 11 Oct.
- A live price is HomeLane's quoted price where a quote has the same module at the same size, else the market estimate scaled by the median gap between estimates and quoted prices; each is cited. Customer details are removed from the quote lines.
- Ready-made pieces are priced from the closest HomeLane Store product.
- Where nobody stated a price, the estimate is filled in and waits for one click to confirm; a stated or confirmed price is never replaced.

**9.2 One price rule.** Built, 21 Oct.
*As the business, I want every price worked out from what the item costs us, so that no SKU is sold at a loss.*
- Price is the full cost, delivered and fitted, times the class's markup (woodwork, site services, curtains and blinds, loose furniture, appliances), line by line where a piece holds more than one class.
- The cost comes from the cut list for a made piece, its cost inputs for work on site and curtains, a bought piece's buying price, or a preset's parts.
- A price under the floor at the deepest discount fails the system check and can't be sent or approved.
- Where no buying price is known for a bought piece, it is assumed at the level that just holds its class's floor, marked assumed everywhere, until procurement gives one. Such a piece passes its price check by construction.

**9.3 The margin window.** Built, 19 Oct; by class 21 Oct.
- Every SKU has a window: the prices that earn the floor, target and ceiling margins at the deepest discount in its class's band, and whether its price is under, inside or over it.
- Shown in the costing view and on each storefront card.

**9.4 Bringing the catalogue onto the rule.** Built, 21 Oct.
- Boards stated, cost inputs written, wardrobe swaps priced, and prices under the floor raised to the rule's price; a price inside or over the window is kept, and those over it are listed.
- Each raised price is a new version waiting for the Category check; nothing changes a live price by itself.
- On 21 Oct, 148 unit versions were raised to hold the floor and wait for the check.

**9.5 One price version.** Built, 21 Oct.
*As the business, I want every application to price a design the same way, so that a customer never sees 2 prices.*
- The price policy is held here and goes out in every release: each class's discount band, the offer and the design fee.
- The offer: the MRP struck out; each class's default discount (…% off woodwork, …% off the rest) on an order of ₹… or more at those discounts, and half of every band under it.
- The design fee: …% of the whole order's MRP, at most ₹…, not discounted.
- SpaceCraft's quote engine prices by it for every application that prices a design, and the storefront shows both prices.

**9.6 Price lists by city and date.** Built, 20 Oct.
*As a price owner, I want to set a city's prices from a date, so that a regional cost difference reaches the quote without a new version of every SKU.*
- A list for one city or every city, from a date, adds surcharges (on every SKU or a category, as a percentage or rupees a unit) and a SKU's own price.
- A city's own list wins over an all-India list, and the latest in force wins; a SKU's own price beats a surcharge.
- A price owner approves a list, not the Category check. A line under its unit's margin floor is refused, as is a list with no reason or one that changes nothing.
- The app shows a SKU's price in a city on a day, and how it was reached.
- SpaceCraft and Roster still price at the list price; city prices reach them once they know a home's city.

**9.7 Price by front finish.** Partial, 11 Oct.
- SpaceCraft gets each finish's cost and scales the price by it.
- Partial: the approved price is still one price for every finish.

### Epic 10. Approvals and governance

2 checks before live, a queue sorted by risk, and nothing pulled while a project needs it.

**10.1 Maker and checker.** Built, 9 Oct; own-work approval 10 Oct.
*As the business, I want 2 checks before anything goes live, so that no one person can put a mistake in front of designers.*
- The system check first (sources, sizes, finishes, price, rules, build); a version with errors can't be sent, and the check runs again on approval.
- Then a Category checker who never worked on that version approves it or sends it back with a reason. The database enforces this, so no script can skip it.
- Anyone can make or change a SKU, and every save records who made it.
- A checker may approve their own work only when the team allows it, and it is recorded as such.
- The Category team is kept in the Team dialog: anyone can add the first checker, and after that only the team changes the team.

**10.2 Checker tools.** Built, 10 Oct; no batch limit 20 Oct.
- A Maker or Checker switch in the top bar: one role at a time.
- The editor's review banner says how many values were found in their sources and which weren't checked; Confirm sizes confirms each estimate under the checker's name.
- Bulk approve: Select all, then Approve, parts before presets, showing progress and reporting every version not approved and why. It skips units with estimated sizes.

**10.3 Take back to edit.** Built, 11 Oct.
- The maker who sent a version can pull it back while it waits, to change it. The chat does this when asked to change a sent SKU.

**10.4 The approval path.** Built, 19 Oct.
- Set on the platform for 3 steps: publishing a SKU, making a switch and making a release. Each says whether it needs approval and whether an approver may approve their own work.
- Only the Category team edits it.

**10.5 Sign-in.** Built, 20 Oct.
- Off until someone sets a passphrase. Then the signed-in person acts on every request, someone not signed in can only read, and the Category team, price owners and maker-checker go by who signed in.
- Passphrases and price owners are kept in the Team dialog.
- Off on the live catalogue today, where a "Working as" name stands in.
- *Planned:* single sign-on through MyHQ in place of the passphrase.

**10.6 The pre-review.** Built, 21 Oct.
*As a Category checker, I want waiting versions sorted by risk, so that I spend my attention on the changes that matter.*
- Every waiting version is compared with its live version (the price and by how much, size, drawing, boards, cost inputs, picture, notes, fittings) and its system check is read.
- Each is graded low, medium or high risk with a one-line reason, and the Category check column lists the riskiest first.
- High: errors, a price cut, a large rise, a price under the floor, a redraw, or a change to the model, fittings or boards. Medium: a moderate rise, a size or structure change, a price over the ceiling, a preset, or a new look on a piece not from the store.
- Worked out in the background and kept until the version or its live version changes.

**10.7 The approval policy.** Built, 21 Oct.
- 4 rules, each off until it is switched on: a price raised to the price rule within a set rise; cost inputs only; a store piece's look; boards stated.
- A version every change of which an enabled rule lets through is approved under the policy, through the normal approval, after a preview and the checker's confirmation of the count. The rules it matched go on its review record.
- Never approved this way: a version with a system-check error, a new SKU, a closed or discontinued SKU, or a preset.
- All rules shipped off; the policy is set by people, never by the system.
- Undo: an approval under the policy can be undone while it is still live. The SKU goes back to the version live before, as a new version, and the change waits for a check again; undo is refused once anything else is open on the SKU.

**10.8 Claude's review.** Built, 21 Oct.
- A one-line review of the riskiest waiting versions, up to 25 at a time, only when a checker asks. Its cost is shown and the review is kept on the version.
- Never automatic and never on a page load. Claude never approves or decides.

**10.9 Close, never pull.** Built, 9 Oct; switches 17 Oct; one guarded path 19 Oct.
*As operations, I want nothing pulled from the catalogue while a booked project needs it, so that no home in production loses a part.*
- 2 switches: closed to new designs, allowed at any time; and discontinued, refused while a project between booking and installation uses the item. A refusal names how many projects and the last installation date, and offers closing to new designs instead.
- Switches apply to SKUs and to what they are made of: boards, finishes, shades, edge bands, hardware, profiles, glass and brands.
- Anyone proposes a switch, Claude included (recorded as proposed by Claude); the Category team makes or declines it.
- Discontinuing or putting back, from the editor, Templates or the API, goes through the same checks, is made only by someone on the approval path and is recorded as a switch.

### Epic 11. Releases to SpaceCraft and Roster

The live catalogue reaches the other applications only as a numbered, tested release.

**11.1 What a release carries.** Built, 4 Oct; every live SKU 17 Oct.
*As a designer, I want only live, buildable SKUs in SpaceCraft, each with its model, size and price, so that every design can be made.*
- Each live unit's model, size, materials, icon and price, and what goes over it (the counter, its own top, a basin); presets, furniture, props, appliances, surfaces, approved styles, fixtures, wiring and curtain fabrics.
- Each unit's full bill of materials and the shade codes of its carcass and fronts, so SpaceCraft's BOM orders every fitting (18 Oct).
- The rules SpaceCraft plans with, and the price policy.
- Every live SKU goes out, with a coverage list of every live SKU and why one did not. One SKU that fails to export no longer stops the run.
- Every store appliance goes out with its role, room and mounting height from its category (20 Oct).
- Loose furniture's models and pictures go as separate files, loaded when a piece is placed (17 Oct); the catalogue went from 56 MB to 6.2 MB.

**11.2 Releases by hand, with a reason.** Built, 11 Oct; by hand 19 Oct; reasons 20 Oct.
- Numbered releases record what was added, changed, removed and retired.
- Releases are made by hand, in cycles, when the catalogue is ready to go live; making one is a step on the approval path.
- Every release says why it goes out. The release bar lists releases with who, when, why and what changed.
- A release compares SKUs by their id, so a re-coded SKU is a change, never a removal.

**11.3 The release gate.** Built, 21 Oct.
*As the business, I want a release tried end to end before designers get it, so that a catalogue change never breaks a design, a quote or a hand-off.*
- Before it records anything, a release runs a dry run of itself on a throwaway copy and takes it through the journey: SpaceCraft's first designs and reference designs, Roster's catalogue, the send from SpaceCraft into Roster, what the customer sees in Roster, and SpaceCraft's hosted build.
- A red gate refuses the release, as does a rule set without its reviewed baseline.
- Only a new problem fails it. Problems already found are listed as bugs to fix, never as acceptances.
- Sending past a red gate is an explicit decision, and the release's reason says so.

**11.4 Rollback.** Built, 20 Oct.
- Rolling back to an earlier release sends its SKUs at the versions it sent, as a new release.
- A SKU whose old version fails a must-have today stays at today's version; styles go at today's version.

**11.5 Closed and retired items reach designers.** Built, 11 Oct; closures 17 Oct.
*As a designer, I want to know when a unit I used is retired, so that I replace it before the quote is locked.*
- A discontinued unit goes out marked, at its last version, so homes designed with it still show it.
- Homes that use a retired unit are listed by designer; SpaceCraft holds Lock quote and offers Replace.
- Each Roster home that uses it gets an ask for its designer, due in 2 days. The ask closes once the design no longer uses the unit, at the next scheduled check, without waiting for a release.
- A SKU closed to new designs leaves the Add panel, the swaps and fresh designs, and stays in saved ones. Styles with a closed shade or finish, and a unit's closed finishes, are closed too.

**11.6 Roster's catalogue and unit costs.** Built, 13 Oct; one catalogue 17 Oct.
- Every release writes Roster's catalogue: every live SKU (and the discontinued) with its room, group, state, finishes and parts, and each unit's cost to make, deliver and fit, with the margin policy.
- Roster takes each home's margin unit by unit from it.

**11.7 The feed and files over the API.** Built, 29 Sep.
- The catalogue feed (current SKUs at their live version), 3D models, plan and elevation drawings, and the cut list and drilling for a configured unit.
- *Planned:* SpaceCraft reads the catalogue feed from the API instead of release files.
- *Planned:* site work placed in SpaceCraft, with made-on-site lines in its BOM and quote.

### Epic 12. Catalogue control and insights

The Category team sees the whole catalogue, what it is made of, how it is used and what it lacks.

**12.1 The Catalogue page.** Built, 17 Oct.
*As the Category team, I want every SKU by category with its state and use, so that I can see and act on the catalogue as a whole.*
- SKUs by category as one even grid of tiles, each drawn as built, with its 6 months of use, its state, any newer version in progress, and its switch.
- A list, the model check and the developer feed as views; SpaceCraft's release and the usage source shown at the top.

**12.2 The item panel and 3D close-ups.** Built, 17 Oct.
- Any SKU or part opens from anywhere (the catalogue, Parts, Insights, the editor, the chat) with its use by project stage, its switch and that switch's impact, what it is made of or goes into, its hardware in 3D, its group and swaps, and its history.
- 3D close-ups: a door swinging on its concealed hinges where its drilling puts them, a drawer running out on its runners, bar handles and knobs, the Gola channels in section, and glass fronts; in the panel and under Claude's answers.
- Hinge brands are not modelled yet: the hinge shown is a typical soft-close one.

**12.3 Parts: what goes in and what comes out.** Built, 17 Oct.
- Every input (boards, surface finishes, liner, edge band, hardware, profiles, glass, shades, hardware brands) and every SKU it goes into, is built with or is offered with.
- What each SKU is made of, line by line, from its own costing.
- The Core finish board is the shades tab.

**12.4 The impact of a switch.** Built, 17 Oct.
- Before a switch: the SKUs that close with an input, defaults that move, styles affected, groups left with no swap, needs of a home left with nothing, and designs and projects in flight.
- Checked before the switch is proposed and again when it is made.

**12.5 Groups and coverage.** Built, 17 Oct.
- A group is the SKUs that can replace one another: a kitchen unit only by the same width, place in the run and handle line; a wardrobe by type and width; a bed by mattress size; a sofa by seats.
- Coverage of a home, room by room, against a list of what a home needs. The list is the team's to grow, not a HomeLane standard.

**12.6 Insights.** Built, 17 Oct.
- Raised for the team: unused and barely used SKUs, twins, units with no swap, coverage gaps, unused inputs, missing brand data, idle sheet shades and closed items ready to discontinue. Each flag says what backs it.
- Numbers at a glance, flags as a count with a few SKUs, and coverage as a colour map.

**12.7 Usage.** Partial, 17 Oct.
- Use comes from a simulated 6-month order book of 900 made-up projects, labelled on every screen, or from HomeLane's quotes and test homes only.
- Partial until HomeLane's order lines replace the simulated book.

**12.8 Ask the catalogue.** Built, 17 Oct.
*As the Category team, I want to ask the catalogue a question in plain words, so that I get an answer that points at the items it is about.*
- Claude with the page's own working as tools: find, look at an item, the impact of a switch, what is flagged, rankings, coverage and a 3D close-up.
- It cites every item it names, so the page opens it, and says "in the simulated book" with every usage number.
- It can propose a switch, never make one.
- It sits beside any page, and the conversation is kept between pages.

**12.9 What to build next.** Built, 17 Oct.
*As the Category team, I want the catalogue's next moves ranked with their evidence, so that we build what the business needs.*
- What to make, fix or look at next, from HomeLane's quotes, the module library, the Townhall decks and the Core finish board (HomeLane data), the margin checks (our estimate), test homes, and searches collected from SpaceCraft.
- Each suggestion with its evidence, how far to trust it, the rupees at stake and the modules to start from, ranked Now, Next and Watch.
- Theme weights, and calls on a suggestion (Doing it, Not now, Done, with a note); nothing is marked unless someone marks it.
- Searches that find nothing in SpaceCraft's Add panel are collected with their words and room kind only.
- A written brief from Claude on the suggestions as they stand, saying how far to trust each point.
- Real data is thin: 7 HomeLane quotes so far.

**12.10 Finding your way.** Built, 22 Oct.
- One search for everything (Cmd K, Ctrl K, or / outside a field): any SKU by code or name, every page and hidden view, a new SKU by form, a preset, rebuilding the storefront. What it can't find goes to Ask the catalogue as a question, and what you opened comes first next time.
- The top bar in 3 groups: making (In progress, Create), the catalogue (Catalogue, Storefront, Styles, Parts) and its rules (Standards, Prices, Insights), with who is working in one chip.
- One page header: the title, one line on what the page is for, its actions, and the longer explanation behind About this page.

### Epic 13. The storefront

Every live SKU as an internal shop, with the price and the reasons behind it.

**13.1 Every live SKU as a shop.** Built, 21 Oct.
*As someone in an internal team, I want to browse the catalogue the way a customer browses a shop, so that I can find a unit and see what it costs without knowing its code.*
- Every live SKU under types and groups, with each type's 2 or 3 chosen units first.
- Filter by group, type, who makes it, how it is priced, offer price, something to look at, and closed to new designs; sort by offer price, name, flags or family size; search over each unit's own words.
- Each card: its photo in a room, its store photo, its 3D to turn, its sizes and its price across them, its price in every front finish, its boards, and its card as text an AI can read.
- The photos are each unit's own model in a photo room, not renders.

**13.2 One application with the catalogue creator.** Built, 22 Oct.
- The storefront is the app's Storefront tab, at the same link. A card opens its SKU in the app, and a live SKU's panel and editor open it in the storefront.
- The bar says which release the storefront was built on and when, and flags when the catalogue has moved on; Rebuild builds the cards again (about 15 s), then the photos of what changed.

**13.3 Families.** Built, 21 Oct.
- A store product in its sizes and colours, a wall paint in its colours, else the catalogue's family code; one card per family, and a unit's family in its panel.
- The storefront works out store pieces' families from the store's product code, as the catalogue holds no family for them yet.

**13.4 Plain-English names.** Built, 21 Oct.
- Names lead with plain English and the code comes second: the chosen units' proposed names, every other made unit named by rule (what it is, then what makes it different, never a size), and bought pieces by their store name. Each is marked by where its name came from.
- The names by rule are a first pass for the Category team to correct.

**13.5 The offer price.** Built, 21 Oct.
- The MRP struck out and the offer price on an order of ₹… or more (…% off woodwork, …% off the rest), and the price at half that discount under it.
- The deepest discount and the margin at the offer sit beside it, for internal teams only.
- The same price version SpaceCraft's quote applies.

**13.6 Why each unit costs what it does.** Built, 21 Oct.
*As someone reviewing prices, I want the working behind every price, so that a price can be justified or challenged line by line.*
- Every cost line with its rate's source and whether it is assumed, the markup by class, the rule's price and its window, the MRP and why it differs.
- Checks on what the price does not explain: under the floor, over the ceiling, too much of the cost on assumed rates, a jump between 2 sizes, the same build priced twice, a cove with no cove costed, delivery heavy against the cost, a cabinet priced by the running foot, and an assumed buying price.
- The numbers come from the price rule, and the words are written from them by rules, never by an AI.

**13.7 Librarian and Pricer agents.** Planned, 21 Oct.
- A Librarian agent (names, cards, families, duplicates, closing) first, and a Pricer under it (justification, checks, proposed prices), both working under the Category check.
- Card text and checks kept with each version; photos taken in SpaceCraft itself.

### Epic 14. Ranges in the catalogue

What the catalogue holds beyond single units, and what still waits for the Category check.

**14.1 Kitchens, wardrobes and lofts.** Built, 4 to 9 Oct.
- A starter catalogue for SpaceCraft, begun from 3 sample quotes: kitchens in the handle and Gola lines, wardrobes, lofts, corners, fillers, loft closures and refrigerators.
- Lofts as the Loft CID draws them, on wall units and on tall units.
- *Partial:* push-to-open lofts for handleless kitchens (14 Oct) wait for the Category check.

**14.2 TV walls, living storage and more wardrobes.** Built, 13 Oct.
- TV walls, living storage and more kinds of wardrobe from the module library, including composite TV units drawn as their CID.

**14.3 Furniture and kitchen appliances.** Built, 15 Oct.
- Ottomans and poufs, dining sets, centre and console tables, sofa cum beds, a futon, a wall bed, a daybed, accent and office chairs, standing desks and TVs, each drawn at its source's size.
- Kitchen appliances: OTGs, microwaves, built-in ovens, a hot plate, cooktops and hobs, induction and chimneys.
- Priced from the HomeLane Store or the brand's page; the few assumed shapes and sizes are labelled.

**14.4 HomeLane's own sofas and beds.** Partial, 16 Oct.
- The 12 HomeLane Sofas in every configuration the store sells (47 SKUs) and the 17 HomeLane Beds in every size and headboard height (41 SKUs), each modelled to the store's drawings and photos, in every fabric or finish they are sold in.
- Partial: waiting for the Category check; one sofa cum bed is not modelled, printed florals show their ground colour, some bed sizes are derived or estimated for the checker, and SpaceCraft gets each in its default fabric.

**14.5 Walls and soft furnishings.** Partial, 15 to 17 Oct.
- Partitions, jaali screens, wall and mirror panels, beaded and fluted panelling, lacquered glass, a pelmet and a curtain box, curtains and blinds, and wallpapers.
- Curtain designs: the eyelet curtain in 15 designs and the sheer in 3, each with its colour, pattern, price per panel and swatch; no white or cream grounds.
- Partial: waiting for the Category check; 3 partitions carry placeholder rates from a maker's listing.

**14.6 Fixtures, ceilings and TV walls.** Partial, 17 Oct.
- A split AC, 2 ceiling fans and 2 wall lights from the HomeLane Store, with the wiring each is quoted with, per point. Fan drops and the AC point's run are flagged for the checker.
- False ceilings: a central island raft, a two-step peripheral and a round central cove, beside the peripheral band and full ceiling, each measured the way the store quotes it. Light installation and wiring are not in the price.
- A beaded TV wall: the panel and rounded console are live, and the preset with its TV and wall lights waits for the check.
- 5 showcase TV walls, each made in the Create chat from one message, for showing rather than for design work.

---

## 7. Non-functional requirements

- **Speed.** Pages load in under a second, and moving between the main pages takes a fraction of that. The whole-catalogue check runs in about 10 s (2,175 SKUs, 34,111 builds); the pre-review grades about 2,100 waiting versions in about 20 s; a storefront rebuild takes about 15 s.
- **Where it runs.** In the browser, for internal users only. Customers never see it; SpaceCraft and Roster carry what customers see.
- **Data.** Approved versions never change. A release can hold up to 20,000 entries. One process at a time opens the catalogue's database, so a script can't damage it while the app runs.
- **AI.** Create with Claude, Read with Claude, Ask the catalogue, the brief on what to build next and Claude's review need the AI service and the internet. Each shows its cost, each chat has a spending limit, and the rules keep working without Claude.
- **Quality.** Rules tests run without AI calls. The build check runs on every send and approval; the rule register and the reference designs run before a rule change goes out; the release gate runs before every release.
- **Privacy.** Vendor prices are never read from the store. Customer details are removed from quote lines. Searches collected from SpaceCraft carry only their words and room kind, and a phone number or email in one is dropped.

---

## 8. Out of scope

Specified separately:
- SpaceCraft: designs, quotes, budget fit, the BOM and the cut plan.
- Roster: orders and what the customer sees.
- The design platform's module library (Nucleus), read as a source.
- The Rules and Engines page: the full rules, standards, rates and price terms.

Out for now:
- Orders, production and anything a customer sees.
- The Decko and Cubico lines.
- Procurement rates (market rates stand in) and image-to-3D (planned).

Decisions that shaped the build:
- A person confirming every AI-read value before approval was replaced on 11 Oct by the source check, with a note for the checker on what could not be checked.
- Pricing from the rate card's fixed multiplier alone was dropped on 6 Oct: it underpriced HomeLane's list.
- A separate line for ready-made and site work was folded into one catalogue on 20 Oct.
- Automatic releases every 10 minutes gave way to releases by hand, with a reason, on 19 Oct.

---

## 9. Planned, partial and open

**Partial**
- Read a link: pages built entirely by script, with no product data, give too little.
- Read with Claude in the editor: in the build, not tried live.
- Price by front finish: one approved price for every finish.
- The Core finish board: swatches for 172 of 507 current shades; finish images not yet textures in 3D.
- Usage: a simulated order book until HomeLane's order lines are connected.
- Concepts reach SpaceCraft only when listed or filed under loose furniture.
- Ranges waiting for the Category check: HomeLane's sofas and beds, walls and soft furnishings, curtain designs, fixtures, false ceilings, the beaded TV wall preset, paints, the wood default shade and push-to-open lofts.

**Planned**
- Single sign-on through MyHQ.
- A golden set of 10 real spec sheets and CIDs to measure how well values are read.
- Image-to-3D for ready-made items.
- The construction rulebook beyond kitchen base units.
- Procurement rates in place of market rates.
- SpaceCraft reading the catalogue feed from the API.
- Site work placed in SpaceCraft, with made-on-site lines in its BOM and quote.
- A sofa recipe in Create with Claude.
- Librarian and Pricer agents.

**Open questions**
- Delivery and fitting rates are assumed: finance to set them.
- Procurement rates and buying prices for bought pieces: who supplies them, and when.
- Who sits on each approval step and owns the approval policy; today there is one approver.
- When single sign-on replaces the passphrase sign-in.
- Whether SpaceCraft should read the catalogue from the API instead of release files.
- The sheet codes for the styles' colours not on the Core Finish Sheet: the Category team's call.
- Vendor swatches for the sheet shades HomeLane has no image of.
- Library data for the library owner to fix: fronts with no position or outside their unit, modules with no fronts, and templates that fail the model checks.
- A frame's rails (aluminium shutters, shoji frames) are costed at the wardrobe hanging-rail rate; fixing it moves prices and waits for a decision.
- A backlog of versions waits for the Category check (prices raised to the floor, wardrobes with their bays, store fixes); the pre-review and the approval policy are there to clear it.

---

## 10. Terms

- **SKU:** one catalogue item with its build, evidence, cost, price and versions.
- **CID:** construction and installation document. **PID:** the product document beside it. Together, the sources for how each unit is built.
- **Module library (Nucleus):** the design platform's module definitions, where made-to-measure SKUs start.
- **Made to measure:** a unit built at any size inside its SKU's ranges and steps.
- **Family:** one build across its sizes, carrying one code.
- **Preset:** live SKUs put together as one unit, priced as the sum of its parts.
- **Concept:** an item made from an outside photo to show in designs; not a HomeLane product.
- **Style:** which shade goes where in a kitchen, wardrobe or TV unit, taken from a HomeLane design; colours only.
- **System check:** the checks every version passes before it can be sent or approved: rules, build check, price rule and one product.
- **Build check:** building a piece at every setting it is offered, to make sure every part has a size.
- **Category check:** a person on the Category team, who did not work on the version, approving it into the live catalogue.
- **Must-have, good-to-have:** a check that blocks approval; a check that only warns.
- **Rule set:** all the rules at a point in time, with a version that changes when any rule does.
- **Switch:** closed to new designs (no new designs, saved ones keep it) or discontinued (gone, only once no project in flight uses it).
- **In flight:** a project between booking and installation.
- **Full cost:** what an item costs to make, deliver and fit.
- **Price rule:** price is the full cost times the class's markup.
- **Margin floor, window:** the least margin a price may earn at the deepest discount; the prices that earn the floor, target and ceiling margins.
- **Price version:** each class's discount band, the offer and the design fee, sent in every release.
- **MRP:** the list price, struck out in the offer.
- **Release:** a numbered, recorded send of the live catalogue to SpaceCraft and Roster.
- **Release gate:** the end-to-end run a release must pass before it is recorded.
- **BWR, BWP:** boiling-water-resistant and boiling-water-proof plywood. **HDHMR:** high-density high-moisture-resistant board. **MDF:** medium-density fibreboard.
- **Gola:** a handleless profile. **Loft:** the storage unit above a wardrobe or wall unit.
- **Roster:** the order system that takes each release's catalogue and unit costs, and the designers' asks on retired units.
- **The Rules and Engines page:** the reference for every rule, standard, rate and price term in full.
