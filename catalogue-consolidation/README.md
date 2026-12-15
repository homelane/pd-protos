# Catalogue Consolidation Alterego

PD's catalogue consolidation artifact ("Catalogue Consolidation V1.0: HomeLane and DesignCafe") made click-through, on
this Mac, in the artifact's own look (PD, 27 Nov 2026: "using the front that the artefact has, we build a click-through
system that helps us understand what we are looking to keep, what we are discontinuing, and what the logic of that is").

On its page it is **Project Atom** (PD, 28 Nov 2026): our two catalogues are Nucleus and Valence, and a nucleus with its
valence electrons makes an atom, so merging Nucleus and Valence into one catalogue is Project Atom. The folder and the
commands keep their name.

**Carries Nucleus input costs and quote counts: 127.0.0.1:5288 only, never deployed, no container, `.data/` never in git.**

## Run it

```
npm run import -- --artifact <saved artifact html> --shades-hl <file> --shades-dc <file> --boards <file>
npm run import -- --sap <saved chunk>,<saved chunk>,...   # SAP's code and description list (scripts/sap-lookup.sql)
npm run import -- --use-hl <file> --use-dc <file>      # utilisation by Nucleus ID, the agreed rule (scripts/use.sql)
npm run import -- --groups boards=<file>               # distinct homes per board variant and physical board
npm run import -- --shades-use <file> --fronts-use <file>   # shade utilisation (scripts/use-shades.sql, use-fronts.sql)
npm run workbooks   # the seven category workbooks into .data/workbooks (python3 with openpyxl; CC_WORKBOOKS, default ~/Downloads)
npm run team-files  # the category and data teams' files of 30 Nov and 1 Dec 2026 (DesignCafe SKU Insights, DesignCafe JIT and MSL tagging, HomeLane's SKU wise Monthly Bucket) into .data/workbooks (python3 -I; CC_INPUTS, default ../Catalogue Consolidation Inputs)
npm run designcafe  # DesignCafe on its own costs and stocking: each quote key matched to its own codes, costed on its own buying price, tagged MSL or JIT; its factory, installation and logistics, into .data/designcafe.json (after team-files; then r2p, consumption, simbase and pricing)
npm run abc         # the working catalogue's rows and pre-work, category by category, into .data/abc.json (after simbase and inputs; the page's changes stay in .data/abc-choices.json)
npm run library-swatches   # HomeLane's material library swatches (material_dump_ap.csv in ../Catalogue Consolidation Inputs, PD 2 Dec 2026): each signed swatch on HomeLane's image server downloaded once into .data/library-swatches (images only), matched to its Nucleus shade by id, added to .data/pictures.json as a source (then npm run inputs and npm run abc)
npm run build       # joins everything into .data/decisions.json
npm run pictures    # shade pictures from HomeLane's catalogue folder, with measured colours (.data/pictures)
npm run own-pictures # handle, accessory and raw board pictures from HomeLane's own material (after workbook-pictures.py; then npm run inputs and npm run atom)
npm run inputs      # the catalogue baseline's input SKUs into .data/inputs.json, with each loop's checks
npm run export      # the baseline as an AI-readable file: .data/export/catalogue-baseline.jsonl and .md (no prices)
npm run modules     # step 2: every module set unbundled, priced and on quotes, into .data/modules-<set>.json (V2's tsx; -- kitchen or -- wardrobes for one)
npm run pricing     # step 2: pricing and margins of every module, into .data/pricing.json (after npm run modules)
npm run calls       # step 2: our draft keep or discard call on every live module, into .data/calls.json (after pricing)
npm run atom        # the recommendation in one place: every module and input, one call each, into .data/atom.json (after calls)
npm run r2p         # materials on R2P projects into .data/r2p.json (after the extract: node scripts/r2p.mjs sql keys|homes, then save)
npm run consumption # utilisation on R2P projects, by list, and the parts and combinations of every cabinet, into .data/consumption.json; each project's elements in the A, B and C lists into .data/coverage.json, for the dashboard (after r2p and the cube)
npm run prices      # the module pricing tool: every structure's modules priced and costed (buying price) by layer at every width step and at their smallest and largest size, with the finishes each allows, into .data/prices.json (after npm run modules and the buying table; V2's tsx, about 3 s)
npm run simulate -- [--module-line 0.99] [--material-line 0.99] [--quantity-line 0] [--breadth 0.01] [--palette laminates,handles] [--all-modules] [--name <n>]   # a cut, on this Mac
node scripts/cube-save.mjs <first result> <pages folder> --since <time>   # the simulation cube's saved pages into .data/cube (scripts/cube.sql)
node scripts/quotes-save.mjs <head file> <pages folder> [--query <id>]   # the year's quotes, saved pages into .data/quotes (scripts/quotes-store.sql); src/quotes.mjs reads them
node scripts/homes-facts-save.mjs <saved page> …   # each R2P home's city, BHK and order value into .data/quotes/homes-facts.txt (scripts/homes-facts.sql)
node scripts/year-export.mjs [--under 100]   # every item of the year in one CSV (homes, units, shares) and the long tail under 100 homes in markdown, into .data/export
npm run simbase     # the scenario simulator's base: every item, every home's needs (a cabinet at the size it was built), what may stand in for what, each material's stocking from SAP, into .data/sim-base.json (after npm run year; about 3 s)
npm run stock -- <saved result> …   # SAP stock beside the year's quote keys (scripts/stock-pull.sql: each key's SAP codes, each code's purchasing group, today's stock and value) into .data/quotes/sap-stock.txt; then npm run simbase
npm run year        # last year's R2P from the stored quotes: homes and orders, modules by space, standard and non-standard sizes, input materials, into .data/year.json (after the quote store, the home facts and npm run consumption)
node scripts/pages.mjs modules|materials|margins|depth|items --len <n> --head '<json>' <page file>@<start> …   # a big result's saved pages into .data/modules-use
npm run catalogue-pdf -- <pdf> --maker merino   # a maker's e-catalogue swatches (PyMuPDF)
npm start           # http://127.0.0.1:5288
npm test
```

The artifact's page is saved by reading it through Claude's Artifact tool (`read`); the three demand files are the
Snowflake connector's saved output of `scripts/demand.sql`.

**The agreed rule** (PD, 28 Nov 2026): every home that reached R2P (the production_start stage) in the 12 months to
28 Nov 2026, both brands, read once on its **R2P quote**, the latest production start quote on or before its R2P date.
Every extract reads it: `scripts/use.sql`, `use-shades.sql`, `use-fronts.sql`, `use-groups-boards.sql`, `demand.sql`
(homes at R2P), `modules-use.sql` and `modules-materials.sql` (all three sets in one run), `modules-margins.sql` (with the
SAP buying prices), `quotes.sql`, `depth.sql` and `r2p.sql`. Until the evening of 28 Nov the tool read each home's
design-finalised quote first; the design-finalised extracts are not kept, only their depth (`depth-df.json`) for the
comparison on the R2P page.

## What it shows

**The flow** (PD, 28 Nov 2026: built around the recommendation, not around how it was built). The page opens on the
**Overview**: today against recommended for every module set and input category in one table, the biggest moves, PD's
progress and the checks. **Decide** has one page per area (three module sets, seven input categories), all alike:
recommendations grouped by call, each row with its one-line reason, what it touches and PD's Keep or Discard. **One
drawer** for every item: our draft and why, use, price and margin, where it sits, and a button for the full record (the
module's bill, or the input's makes and rows). **Evidence** (quotes, pricing, materials, principles), **Detail** (the
boxes and the module rules) and **the artifact's view** sit below; Loops and review and Disabled at the foot. One set of
words and colours for every call: Keep, Merge, Close to new designs, Review, Discontinue (the artifact's verdict
colours); an input loop's own word ("Keep for now", "Decide later") is kept as a tooltip. A hardware kit, consumable or
service ("not decided here") follows its modules: through Nucleus's own links (a module's construction, the kits and
parts on it, a kit's parts), it is kept with the modules that are kept, goes when every module that uses it is proposed
to discontinue, and is reviewed when no live module uses it (`src/atom.mjs`; `src/recommend.mjs` stays the input loops'
draft rules).

**A recommending system** (PD, 28 Nov 2026: "this platform is an intelligent system that has built a whole set of
recommendations based on certain rules and guiding principles. We show the rules and guiding principles to people. We
show the decisions made"). Every recommendation is the system's, and names its rule: modules M1 to M10 and X1 (kit parts
follow their modules), each input category's own rules (boards, shades, edge bands, handles, hardware, accessories,
glass), all on **Rules and principles** (`#rules`) with how many items each decided (a click shows them), beside the
guiding principles (pricing P1 to P8, construction K, W, L, S, B, C, J, O). People record the final call (Keep or
Discard). **Modules drawn:** each module row has its front drawn, and its drawer shows front, side and top (Module
Analytics' `draw.js` on its `construction.json`) and a 3D view on a click (the parts V2's generator built, Module
Analytics' `deconstruct/`, in three.js from V2's packages, `web/view3d.js`); a merge shows the module beside what it
merges into, in 2D and in 3D side by side, and a kept configuration shows what folds into it. **Prelam apart from laminates:** a
prelam board comes laminated from the mill, so its 65 colours are their own area, each listing the boards it comes on;
a laminate's drawer shows its Nucleus listings and makers' codes becoming one, with their swatches.

**Materials on R2P projects** (`#r2p`, PD, 28 Nov 2026: "focus on the R2P projects only ... cover 100% of the cost
price of 100% of the projects ... match whether the data that we have right now is equivalent to that and correct").
Every home that reached R2P in the 12 months to 28 Nov 2026, read on its **R2P quote** (the latest production_start quote
on or before its R2P date), every line of it: each line classed once (board, finish, edge band, hardware, handle, glass,
legs, profile, processing) and keyed the way the baseline keys its items, costed at SAP's buying price by RM code or its
type ratio (`scripts/r2p.sql`, rendered and saved by `scripts/r2p.mjs`, built by `src/r2p.mjs` into `.data/r2p.json`).
The page shows the bill by category and item, how few items carry 50, 80, 95 and 99% of the cost, every project's own
bill and how much of it sits on live baseline items, and checks: every R2P home in, lines adding up to the quotes,
projects adding up to the keys, where the cost comes from, what the baseline lacks or Nucleus has switched off. Every R2P
home also has a design-finalised quote, and they often differ in value; since 28 Nov 2026 every
extract in the tool reads the R2P quote (PD: "move everything to R2P quotes"), and the page keeps the design-finalised
figures from before the switch (`.data/modules-use/depth-df.json`) only to show the difference. DesignCafe's installation line (INSTALLATION COST-DC) is a service,
kept apart from materials.

**Simulations on this Mac** (PD, 28 Nov 2026: "test out different cuts of data ... run multiple simulations ...
without having to query Snowflake every time"). `scripts/cube.sql` pulls, once, the links any cut needs from every R2P
quote: which inputs each module carries (cost and homes per pair), which modules each home has,
which inputs each home used, and the key dictionary, saved in `.data/cube` by
`scripts/cube-save.mjs`, each text checked to its exact length. `npm run simulate` then runs PD's two steps in under a
second, every setting a flag: cabinets ranked by material cost per brand and set, cut past the module line unless 1% of
the set's homes chose them (fillers, end panels and shelves follow their cabinets), each cut cabinet given its kept
alternate used by more homes (same box, its preset, same kind and widths), the inputs only cut cabinets carried freed;
then materials ranked per brand and category, cut past the material line unless a guard holds (breadth, a part inside a
module's build, an edge band whose laminate or prelam stays, launched in the last 6 months), each cut item given its
alternate; laminates and handles go to the palette, not the line (PD's decision: 99% for both lines, the palette decides
laminates and handles). Results go to `.data/simulations/<name>.json`. Anything already discontinued (switched off in Nucleus) is kept apart on its own record with
nothing to decide (PD, 28 Nov 2026), mostly handles and laminates. A test pins the local run, with those put back (`--with-discontinued`), to what
Snowflake gave for the same cut. The cube is refreshed only when the 12 months move on.

**The year's quotes on this Mac** (PD, 30 Nov 2026: "pull the exact dump of quotes from Snowflake and store it in our
system so that we can apply different analytics or cuts seamlessly ... 1 year only"). The cube says which homes used
what, not how much each home used or which module sat where. `scripts/quotes-store.sql` reads every line of every R2P
quote of the year and keeps it at module level in `.data/quotes`: every home; every
module in it, with its Nucleus module, size, room, category, position and construction, and the boards,
finishes, handle, accessories, glass, legs and profiles it carries; each home's quantity and value (Nucleus base and
selling price) of every element, processing included; the element keys (as the cube's) and the Nucleus modules. The
connector here returns about 240,000 characters a call, so each part is compressed (ZSTD) in Snowflake and read in
pages; `scripts/quotes-save.mjs` joins them and writes nothing unless every chunk decodes to its exact length and row
count and the homes, lines and values add up to Snowflake's totals by brand. Left out to keep it to about 110 pages:
each panel's own line, and each module's hardware and edge bands (they are in the home's elements). Every line, panel by
panel, needs a direct Snowflake sign-in on this Mac. `src/quotes.mjs` reads it as columns.

**Last year's R2P** (PD, 30 Nov 2026: "the overarching: the number of homes that were R2P, HomeLane, DesignCafe ... the
universe of the modules used: for kitchen, living, and bedrooms ... standard sizes and ... nonstandard sizes ... input
materials ... a tighter correlation between modules, systems, and projects"), a section of four tabs after the dashboard
(`web/year.js`, `/api/year`, `src/year.mjs`, `npm run year`). Homes and orders: homes by brand, city and BHK, the order
value (HomeLane's woodwork and accessories after discount, DesignCafe's modular amount; a record under a tenth of the
home's own quote before discount is left out and counted apart), its spread and the smallest and largest orders. Modules
by space: the quote's room type (kitchen, living, bedroom, bathroom), its groups as the quotes name them, the cabinets as
3D pictures, the parts cut to the site in a line, and every module in a table. Standard and non-standard: a cabinet at a
size Nucleus lists for it (`cabinetsubtypesizes` in V2's staged dump, read-only), made to measure inside the span its
listed sizes cover (Nucleus often lists a range's two ends), or outside it; parts cut to the site apart. Input materials:
every input as Utilisation names it, its homes, quantity and value, and for what sits on a module, the spaces and the
cabinets that carry it (a laminate in kitchens against bedrooms). City, BHK and order value come from
`scripts/homes-facts.sql` (the module-usage tables on the R2P quote, else the customer's latest there; HomeLane's
CATEGORY_WW_AND_ACC; DesignCafe's handover data), saved beside the quotes. **One module view** (`web/moduleview.js`): any
element with `data-mv` opens it, so a module's 3D picture on Utilisation, the tools, the catalogue, the kit and these tabs
all open the same drawer: the 3D canvas (`web/canvas3d.js`), its homes, pieces and spaces, its sizes against what Nucleus
lists, and what it carries.

**The scenario simulator** (PD, 30 Nov 2026: "simulation software that's running on top of a certain type of data ...
the simulation should be doable from first principles, so that I can actually change the rules, but the thresholds or the
numbers for the rules ... should automatically change ... whoever has access to this tool should be able to build a
scenario and compare other scenarios created by others ... one rule set for both brands, but you can define if this rule
is applicable to only HomeLane, only DesignCafe, or both"), its own section first in the menu after the dashboard
(`#sim-home`, `#sim-edit`, `#sim-compare`; `web/studio.js`, `src/solver.mjs`, `src/simapi.mjs`, `src/simbase.mjs`). A
scenario is a ruleset and its pins, saved with who made it. Rules are written as sentences and each says its brand (both,
HomeLane or DesignCafe): the homes check (the lists a home must be built from in full), goals (A, or A and B, lets so many
of a brand's homes be built in full), volume (A carries so much of a list's units), thresholds (homes, units, shares; any
or all), caps, what stands in (lookalike laminates and prelam within a closeness, cabinets of the same family whose
Nucleus range covers the size the home built, across brands or not), board structure (one board per grade and job, or
thickness, or grade) and the tail. The solver keeps pins, thresholds and volume, sets the tail aside, then finds the
fewest items that reach every goal and applies caps; B is drawn from what A leaves. Every item carries its reasons ("needed
for N% of DC homes; alone it holds up N homes", "stood in for by <a lookalike>", "past A's cap of N"), each list shows the
numbers the rules came to (the smallest item in A, by brand), and a goal a cap or pin breaks shows as not met. Anyone can
open every scenario, try changes without saving, and duplicate any scenario; only its author saves it (a name kept in the
browser; on a shared server, the sign-in). Compare puts two to four side by side with every item placed differently and
why. The platform's starting rules: each brand's homes 70% in full by A and 90% by A and B, over boards, prelam, laminates
and cabinets; lookalikes at 8; cabinets that fit, across brands; one board per grade and job; a 3% tail under 1% of homes;
Utilisation's lines for the other lists. A run takes about a quarter of a second.

Two more levers (PD, 30 Nov 2026: "in A, we should have the option to drop X% of the tail end of HomeLane or DesignCafe
projects ... if something was used for just one tiny piece in 1,000 homes, that also should be a conscious call to drop for
a catalogue A ... check for MSL and JIT and add that as a factor here"), both in the platform's rules, switched off:
- **Depth:** what a brand uses thinly (in its last share of units, or under so much a home it is in, in the list's own
  unit) stays out of A and never holds that brand's homes back in A; it may still be in B. Both brands: each by its own
  use, and an item stays out of A only when every brand that uses it uses it thinly. A home served in A with a thin item
  nothing in A stands in for is counted as a designer's judgement. Switched on, A shrinks with every goal met; some homes A serves then have a thin or tail item nothing in A stands in for.
- **Stocking:** each material item's stocking type is SAP's purchasing group for the SAP codes on its quote lines (MSL
  when any of them is MSL), else the category team's stock type, else the catalogue's (Nucleus's SAP mapping); unknown
  otherwise, never guessed. The stock is HomeLane's SAP: DesignCafe's lines carry codes SAP's inventory view mostly does not
  have, so since 1 Dec 2026 (PD: "plug all four in the most relevant place") DesignCafe's solve stocks an item by
  DesignCafe's own JIT and MSL tagging first (the team's tagging file, not included: its materials by location, MSL when
  any location holds it to MSL, with its stock health), matched through the codes `npm run designcafe` gives each of its
  keys; DesignCafe's items with no stocking type fall sharply. The tagging follows the
  category almost entirely (hardware, boards and glass MSL; laminates, most edge bands and bath JIT) and carries no value. A threshold can be held to a stocking type ("MSL items in 200 homes or more
  go in A"), and a **stock gate** keeps a stocking type in fewer homes than a line out of A (or A and B) while it still
  holds homes back ("JIT items need 100 homes to be in A"). Each scenario shows its **stocking**: the A items bought just
  in time (to move to MSL), and the MSL stock SAP values today held for B and for C and the tail, code by code (a code an
  A item also uses is not counted). Each brand by its own A and its own stocking: an item moves to MSL for the brand whose A
  it is in and which buys it just in time, and DesignCafe's MSL items outside its A are counted with their stock health (no
  value in its file). At the platform's rules the page lists the A items to move to MSL, the MSL stock outside A, and items with no stocking
  type (figures left out of this public copy).
The SAP pull is `scripts/stock-pull.sql` (Snowflake's `HDW.UTILS.INVENTORY_VIEW`, by the `erp_sku_id` codes on the year's
R2P quote lines, codes and amounts only), saved by `npm run stock`.
- **Order size** (PD, 1 Dec 2026, from the category team's SKU wise Monthly Bucket file): each home's order value after
  discount (HomeLane's woodwork and accessories, DesignCafe's modular amount, as Last year reads it) in the team's buckets
  (0 to 4L, 4 to 8L, 8 to 12L, 12 to 16L, 16L and over), and each item's homes counted by it (`ob` in the base). A rule
  under Utilisation, in the platform's rules and switched off: what a brand's homes chose mostly in larger orders (at least
  60% of the homes that chose it ordered ₹12L or more, items in 20 homes or more) stays out of A, may be in B, and like a
  stock gate still holds homes back. Switched on, a few items leave A (mostly acrylic and PU colours) as stand-ins come in, every goal still met; at a
  lower share HomeLane's goal fails. Atom counts on its own R2P homes; the team's file (customers by dispatch month and bucket, by HomeLane SAP
  code) is the check: the same buckets carry nearly the same home-item pairs in both, and the share of top-bucket homes per item
  correlates closely. The item list shows the share of an item's homes
  at ₹12L or more when it is 40% or more.

**Each brand apart, on three parameters** (PD, 1 Dec 2026: "separate catalogues A, B, and C for HomeLane and DesignCafe";
"look at the ethos statement instead of saying what we stock and don't ... as one of the three parameters, including
utilisation ... What allows us to build, maintain, and manage with a minimum"). Every rule sits under one parameter:
**utilisation** (the rules above), **ethos** and **running with the minimum**, the last two from the Brand Key in the
approach section of PD's Catalogue Consolidation V1.1 page (`src/ethos.mjs`; the page How we decide shows it). Five
principles, each a rule in the platform's ruleset, on by default:
- **One spec** (both): the parts nobody sees (boards, carcass and liner laminates, carcass edge bands, fittings) are one
  shared catalogue: the best tier either brand gives them, each brand then solved again holding it.
- **One make per function** (HomeLane): in hinges, channels, drawer systems, lift-ups, sliding and handleless systems,
  HomeLane's A keeps the make its homes use most; the other makes' items go to B.
- **A held** (both): stocking follows from A: A items bought just in time are listed to move to MSL, MSL stock outside A
  to release (code by code, across both brands).
- **Signature looks** and **space-saving pieces** (DesignCafe): never below B (Signature from the category team's ranges;
  space-saving: corner units, pull-outs, lift-ups, baskets, and corner, pull-out, carousel and pantry cabinets).
Which items a principle reaches is Claude's first reading of the Brand Key; the principles are PD's and the brand leads'.
`solveBrands` (`src/solver.mjs`) runs each brand on its own homes, use and value (a rule for both brands applies to each
by its own numbers; what a brand never used is not in its catalogue); a pin holds for one brand (`HL:list|key`) or both.
The shared core is in both brands' catalogues, whichever brand used it. At the platform's rules each brand's A meets its goals (70% of its homes in full, A and B 90%), each with the shared
core in A; one make moves some hardware items to B, DesignCafe keeps its Signature shades and space-saving pieces in B;
the A items to move to MSL and the MSL stock outside A are listed (figures left out of this public copy). Market availability is left out (no data yet).
DesignCafe's items are costed from DesignCafe's own Nucleus price export (Nucleus Pricing's `designcafe`, one version, 30
Nov 2026), HomeLane's from HomeLane's (`npm run build`).

**The pages** (PD, 1 Dec 2026, the sitemap he agreed): Overview (last year in numbers and the catalogue a scenario makes)
and How we decide; Last year (homes and orders, modules by room, standard and made to measure, materials); Scenarios
(each brand, the shared core, rules under the three parameters; numbers first, how each is worked out in a fold);
Catalogue (the working catalogue, A, B and C; and From a scenario: each brand's A, B and C and the shared core from one
scenario, with a CSV download); Modules (base units, by look); Tools; and the Archive, every earlier page one link away
(`web/outcome.js`). The plan for the next loops is `docs/atom-loops.md`.

**Base units, by look** (PD, 3 Dec 2026: "add all of these modules and base models on the page, and also bundle the
modules that look similar together"; then "keep the 3Ds ready in the same flow. Also, utilisation for each of these units
across the homes we've done R2Ps for"). Modules, Base units, by look (`web/baseunits.js`, `GET /api/base-units`, keeps
nothing): every live kitchen base unit in the catalogue, by its Nucleus type a kitchen module (both brands; a bed, a study, a side table, a headboard display and a reception table some quotes filed under Kitchen
are left out), each in 3D
(its picture made ahead) or drawn from the front, opening the one module view. A look is how the fronts sit, read from
Module Analytics' construction (`src/looks.mjs`): shutters, drawers, glass, flaps, a blind corner's hidden side and open
space, in rows and bays; a left and right version are one look, a skirting drawer is one whatever its height, and an L
corner is read by row. How a front opens (handle, G-profile, Gola), what is inside, the box, the sizes and the brand
don't split a look; inside each look the units are listed by how they open (some looks carried by both brands). Each
unit's use is its R2P homes last year and its share of its brand's R2P homes (from `.data/year.json`); each look's homes
count a home once, however many of its units it has (from `.data/year-coverage.json`). A second view lists every unit by
its use, sortable. `npm run baseunits` builds `.data/base-units.json` (after `npm run modules` and `npm run year`);
`npm run baseunits:3d` makes the 3D pictures into `.data/base-units-3d/` (about 90 seconds for all of them, Atom's
server running: Atom's page in a headless Chrome, its own 3D canvas, `GET /api/base-units/3d/<id>.png`); a unit without
one is drawn on the page as it scrolls in. A look is a bundle to see, not a call to merge.

**How a unit comes apart** (PD, 3 Dec 2026: "if it's a drawer or a pullout, the flyby actually needs to be the mechanics
of a pullout ... the frontage of the facade separated ... You can't just have the panel flyby"). On every page's 3D canvas
(`web/canvas3d.js`, `rig`), Fly by and Take apart leave the structure and its inner set in place: each drawer slides out
whole (its front, handle and box, matched to the front it sits behind), each pull-out the same way, top to bottom; every
door swings open about its hinge side (the side its hinge cups are drilled on, else the side its name says, else the
left; PD, 3 Dec 2026: "Should it not open along the hinge, ideally?"), a flap folds down about its bottom edge, a lift-up ("Lift Up", "Dual Liftup": each panel
about its own top edge) opens up, and fillers and a blind corner's panel, fixed to the box, stay; a handleless
channel (G, Gola, C), fixed to the box, stays with it; a cabinet turned
onto a side wall moves along its own front. A pull-out whose basket is not among its parts gets a plain frame, said to be
drawn here. `npm run baseunits:3d` also makes each base unit's picture taken apart (`<id>-open.png`), shown on hover and
as its own view on Base units, by look.

**The most used base units in detail** (PD, 3 Dec 2026: "for the drawer base system, also add the runner or the channel? For
the door base system, can you add the hinge? I want to also see the pattern of the drill and everything else ... what
similarities there are and what differences ... the kind of variations that we'll have to maintain. Only do this for units
first, which have more than 1,000 units consumed"). `npm run details` (`src/details.mjs`, after `npm run baseunits`) takes
every base unit with more than 1,000 pieces on last year's R2P quotes  and, from Module Analytics' parts
and SKU Creator V2's drilling, draws its hardware where the holes are: each hinge's cup in the door and arm (both go with
the door), and its mounting plate on the side panel's hinge plate holes (stays with the box); each drawer runner's cabinet
member on the side panel's runner holes (stays) and drawer member (slides out with the drawer). A pull-out has no runner
holes in the drilling, so no runner is drawn and the page says so. It also reads each panel's drill pattern from its nearest
edges and letters, for each panel role, the drillings the units share: the variations to maintain . `.data/base-units-detail.json`; `GET /api/base-units/detail`; `GET /api/parts/<id>` adds the
hardware for these units, so every page's 3D shows it; holes draw as holes, bored from the face they are drilled on.
`npm run baseunits:3d -- --detail` makes their pictures again with the hardware, and a picture of the structure with its
hardware and holes (`<id>-detail.png`). The page's In detail view sets them side by side, each panel's drill sheet in its
cell; a sheet opens with its holes. The drilling is the generator's typical System 32 and cam-and-dowel positions, not a CID
or hardware template, and the page says so.

**The minimum set** (PD, 3 Dec 2026: "make a choice, saying that, out of all of these units, this is the minimum set that we
should continue with in our configurator (so that we can pretty much serve every home that we want to serve) ... this gives
us a visual experience of it"). Base units, by look, The minimum set (`src/minset.mjs`, the one rule, run in the page from
`/minset.mjs` on every R2P home's base units, `GET /api/base-units/homes`, `.data/base-units-homes.json` from
`npm run baseunits`). Units that do the same job for a home stand in for each other: the same look, and by default the same
use (plain, sink, hob, cylinder, pull-out, wicker basket, inner drawer ...), the same way of opening and the same hand (a left
blind corner is not a right one, though a look counts mirror images as one); the brand and how the
box is built (modular, semi-modular, Doowup) don't split them unless switched on. In each group the unit most homes chose
stays, and another (one homes chose too) only for widths homes ordered that the first is not made in. A home is served when
every base unit it had at R2P has a stand-in kept; to reach a target short of every home (99.9% to 98%), the groups the
fewest homes need go first. At its starting rules a small share of the units serves every home with a kitchen base unit. The two decisions the
business makes (brands kept apart, builds kept apart) show side by side. Each kept unit shows in 3D with what it stands in for; the groups left
out show the homes they cost. The By look list follows the set (PD, 3 Dec 2026: "shortlist these units and move them up as
kept. The rest, move them down as not kept. Use the same family structure"): in each look the units kept come first, then
those not kept, each with the kept unit that stands in for it, both by how they open; the looks with nothing kept go last;
the list of every unit puts the kept first too. `npm run details` now takes the kept set too (and the units over 1,000 pieces): the In
detail view shows, for each panel, the drillings it takes across the kept set , or the 8 most used side by side. A proposal to see: the Category team makes every switch.

**Bifolds** (PD, 3 Dec 2026: "The dual units are bifolds"): a "Dual Liftup" pair folds up in the 3D, its top panel lifting
about the cabinet's top edge and its bottom panel, hinged to it, folding up under it with its lower edge on the cabinet's
face; other lift-ups open about their top edge.

**By carcass, with the rules** (PD, 4 Dec 2026: "Using the way we have built out the modules, can we put together the
rules file and do a carcase-level count? For the kitchen base units only"; after the 3 Dec catalogue catch-up's question of
a few carcasses with configuration rules against the many kitchen base types). `npm run carcass` (`src/carcass.mjs`, after
`npm run baseunits`; then `scripts/carcass-rules.py`, python3 with openpyxl) writes `.data/base-units-carcass.json` and the
rules file `.data/export/kitchen-base-rules.xlsx` (Read me with the count, one sheet per carcass type, rule and code; codes,
counts and sizes only). A carcass type is the box: its sides, top, bottom and back, read from each unit's panels in Module
Analytics' construction (each panel by its name: flat or upright top rails, a full top, a bottom panel or bottom rails, a
back panel or back rails; partitions, shelves, drawer boxes and a blind corner's panel are what is inside, not the type);
a composite (boxes joined at a shared panel) is a type of its own. The plinth, build, opening, hand and size are settings,
listed with the values today's units take. A rule is one front layout (look) on one type with those settings, so the rules
make today's catalogue and nothing more. The count, level by level: codes; constructions Nucleus writes (the same panel formulas); box families (Module
Analytics' `src/families.mjs`: the same box within 20 mm on the same plinth); carcass types; rules; configured units (a
rule at one set of settings). In order of homes, a handful of types serve most homes in full. The page also counts the
combinations the rules would allow if settings were free. Each type also
counts its side panels' drillings (from Module Analytics' deconstruct, the generator's typical positions): the box's own
joints, what the fronts add and shelf pins; what the fronts add follows the front layout and settings (a few combinations drilled more than one way), the box's joints follow how Nucleus writes the box. Base units, By carcass, with
the rules (`GET /api/base-units/carcass`, the file at `GET /api/base-units/rules.xlsx`); `npm run baseunits:3d` makes each
type's box picture (`<id>-box.png`, the box in focus). A way to see the catalogue, not a decision.

**Budget split by room** (PD, 6 Dec 2026: "if there was an ₹8 lakh budget, how much on average was spent in the kitchen,
how much on the bedrooms, and how much in the living room? ... the mean, median, max"). `npm run budget-split`
(`scripts/budget-split.mjs`) writes `.data/budget-split.json`: last year's R2P homes by order value band (after discount,
modular woodwork and accessories), each home's quote split by the room its modules were filed under and put on its order
value, as shares and rupees (mean, median, p25, p75, min, max) for the kitchen, the bedrooms, each bedroom and the living
room, for both brands and each, and by bedroom count. The kitchen's share falls as the budget rises (figures left out of this public copy). The discount is taken to fall evenly across rooms; bedrooms are counted by room names. Home
size and kitchen size too (PD, 6 Dec 2026: "Once you have the sizes, send the details"): each home's floor plan size (sq ft,
from its quote record) and its kitchen's base run, wall run and tall units (the widths of its Base and Wall box units added
up), by budget, by home size and on a size by budget grid. The kitchen's share follows budget and bedrooms, not home size;
the base run grows with both.
Then scope of work, BHK and city (PD, 6 Dec 2026: "the scope of work is 2 BHK, 3 BHK ... a city mix ... budget, scope of
work ... the dimensions of the house ... put in some intelligence around this so that that's how it gets plugged into the
system"): each home's scope (the rooms it did: a full home did the kitchen, the living room and every bedroom its BHK has,
bedrooms counted by room name; then kitchen, living and some bedrooms; kitchen and bedrooms; and so on to a kitchen or a
living room alone), its BHK (2.5 with 2, villas with 4 or more), its city, and each bedroom's wardrobe run (its Wardrobe box
units on the floor, lofts apart). Small budgets are mostly partial homes, so
a band is read within its scope. Once scope and BHK are fixed, the split hardly moves with budget: the kitchen's fall
with budget was more bedrooms, not more money. Cities differ in size and scope more than in budget.
`src/allocation.mjs` (no imports, so another app can carry it) builds the model from these homes into `.data/allocation.json`
and its copy for other apps, `.data/export/room-budget-model.json` (counts and medians only, no home, customer or quote),
and answers "homes like this one": `allocate(model, { city, bhk, sqft, scope, budget })`, any left out, read from the most
specific group with at least 30 homes (an assumption), dropping the least telling factor first and saying which group and
how many. The page's Room budgets (`web/budgets.js`): Homes like this one, to mix and match, and Scope, BHK and city;
`/api/budgets`, `/api/budgets/allocate?city=&bhk=&scope=&sqft=&budget=`, `/api/budgets/model.json`.
Home profiles (written by SpaceCraft's session, 6 Dec 2026, for PD's outlier rules: "the smallest project, the cheapest
project, and the most expensive project, and generally what they contain"): `npm run home-profiles`
(`scripts/home-profiles.mjs`, on the same sources, read-only) writes `.data/export/home-profiles.json`: for each scope and
BHK, and city with at least 30 homes, the spread of orders from the cheapest to the dearest and, in five budget tiers, what
the homes contain (units, kitchen runs, lofts, talls, drawers, handleless, glass, wardrobe run per bedroom, TV, crockery,
foyer, puja, study, beds, vanity), and the cheapest and dearest full home of each BHK, numbers only. SpaceCraft's
`engine/room-budgets.mjs` carries it; keep its shape or tell SpaceCraft.

**The working catalogue, A, B and C** (PD, 1 Dec 2026: "the overarching count for catalogue A/B for HomeLane and
catalogue A/B for DesignCafe, for each of the categories, in cards ... somebody from category should be able to add,
delete from that, and take it forward ... based on the count of projects where it was used"). Catalogue, A, B and C
(`web/abcdesk.js`, `src/abc.mjs`, `npm run abc`): subtabs for the Overview (a card per category with HomeLane's and
DesignCafe's A and B, and what is in neither) and one list per category: boards; decorative prelam colours; prelam boards
for the carcass, inside and back; decorative laminates; carcass and liner laminates; other finishes; acrylic, membrane,
PU and floor-to-ceiling; edge bands; handles; hardware; glass and legs; modules; parts cut to the site. Rows run in
order of the projects that used them last year, both brands together (a row that folds in several codes counts a home
once). Each row is A, B or none for each brand; anything in neither is C. The pre-work is a starting point, not a
decision:
- Boards: the 6 of the 1 Dec review, A for both brands (HDHMR 16, BWR ply 16, BWP 16, MDF-R 16, a 6 mm dry and a 6 mm
  wet-area back panel), each folding in today's codes of its grade and job, DesignCafe's 12 mm backing ply and 12 mm
  HDHMR included. The top board and the 18 mm front cores are left open.
- Prelam: the decorative colours only (chosen for a front), one range for both brands: the 15 that build the most
  HomeLane projects in full, A for HomeLane and B for DesignCafe (PD, 1 Dec 2026). Frosty White and Lucent Acacia are inside colours, never picked; their boards are
  with the carcass, inside and back prelam.
- Decorative laminates, and the fronts (acrylic, membrane, PU and duco, floor to ceiling): the laminate rule
  (`src/laminates.mjs`, PD, 2 Dec 2026: "start laminates"), each brand on its own homes. An item's use counts both the
  projects that chose it and the sq ft it used, half each (PD, 2 Dec 2026: "the factor is always dependent on both");
  items in order of use, A until the brand's A line, B until its B line, C beyond. The lines are variables on each tab
  (PD, 2 Dec 2026: "make the line a variable"), 70% and 90% for HomeLane (a curated default list) and 70% and 95% for
  DesignCafe (choice depth) to start: a line moved works the pre-work out again on the server (`POST /api/abc/lines`,
  `tierPrep` on the prep `npm run abc` keeps in `abc.json`), Save keeps it with the person's name in `settings.json`
  (`abcLines`), and Back to the starting lines takes it away. Rows a person set keep their setting. DesignCafe's Signature shades its homes chose stay at least B; an item in one brand's A that the
  other brand's homes chose is at least B there too; fronts are lined up inside their finish family. An old or
  differing Nucleus code folds into the code the team's offering keeps (the team's Nucleus HL clean-up). Each row
  carries its swatch, its vendor for each brand (the finishes workbook's Sub-category Map, All Decorative, Nucleus HL
  clean-up and Consumed not in offering, else the maker in Nucleus; VIR's names as one, Leader by Stylam as Stylam),
  its range and the team's ABC, and a note where the team's clean-up has a verdict or the laminate is bought but not
  in the team's offering. The tab shows each brand's A, B and C, the homes A and B build in full, and the vendors
  behind them; the list filters by vendor.
- Everything else: the 70% scenario (the platform's rules), each brand on its own homes.
A person names themselves (the name the scenarios use) and sets a row; every change is kept with the name and the time
in `.data/abc-choices.json`, can be undone back to the pre-work, and shows in the Overview's latest changes. The CSV
download holds every row, its tier for each brand now, its pre-work and who changed it.

**Room kits** (PD, 1 Dec 2026: "these were our most prominent kitchen constructions ... the module, the colour finish,
material, everything, for, say, this size of this particular region or city ... a visual 3D of a kitchen ... fabricating
complete setups and then determining what goes into catalogue A from there"). `npm run rooms` (`src/rooms.mjs`, after
`npm run simbase`) reads every kitchen, bedroom and living room on last year's quotes as a construction (kitchens by base
run and shape from corner cabinets, utility rooms apart; bedrooms by wardrobe, hinged or sliding, and width; living rooms
by TV unit width), for each brand everywhere, in each region and in each city with 400 or more of its homes. Each
construction carries its modules, main fronts (decorative only), two-tone pairs, carcass board and laminate, handle, its
kit (modules in 5% of its rooms or more, five main fronts) and the kit's fit on those rooms (exactly, with a stand-in of
the same family, one or two cabinets short, or more). The Kit library draws the real room closest to each kit's core in
3D with its fronts in the main finish (`web/rooms.js`, Module Analytics' parts), an L or U kitchen on 2 or 3 walls (each
corner cabinet on the floor turns the run, in quote order; `wallsOf` in `src/rooms.mjs`, `composeRoom` in `web/canvas3d.js`),
lofts above the wall units; Front palettes shows each room type's
main fronts and pairs. The **room kits rule** (on in the platform's rules) puts what the constructions holding 80% of a
brand's rooms are built from into that brand's A. At the platform's rules, with kits, both brands still meet 70% of homes in full and 90% with B. Kitchens are diverse:
a minority are built by their kit exactly or with a family stand-in, and many more are one or two cabinets short: the
gap kits close by design. Kitchen shape is read
from corner cabinets, so a parallel kitchen reads as straight; a share of HomeLane kitchens and bedrooms carry no
decorative front on the quote (prelam, most likely).

**The room check** (PD, 1 Dec 2026: "Pick some diverse quotes and fit those to the models ... point out what the long-tail
items are in that particular room. First, point them out visually ... Tell what we can do as alternates, or whether it is
not possible to build a kitchen without those alternates"). `npm run rooms` keeps 3 real kitchens for each common kitchen
construction of each brand (36 in all): the one closest to its kit, one 1 or 2 cabinets short of it and one further off,
from different cities where there are. Room check opens one in **SpaceCraft v3's own canvas** (PD: "V3 has a very good
canvas ... Apply some rules ... which you can borrow from Spacecraft V3, because the models are getting placed
incorrectly here"): `src/sckitchen.mjs` lays the quote's own cabinets by the rules v3 lays a kitchen with (`hl_reveal.js`
planK, its numbers SKU Creator's `rules.kitchen` in the catalogue): the quote's own turns for the walls, the corner unit
in the corner, tall units at an open end, the pull-out and drawers beside the hob, a cabinet between hob and sink and
between hob and a tall unit, a window over the sink when the wall units fit without it, wall units over the base run but
never over the hob or a tall unit, the wall corner unit in the corner, lofts over the walls, one top line (2,110 mm, 2,130
handleless), a counter, sink, hob and chimney; what the rules moved is said under it. It is written as a SpaceCraft home
record only this server holds: SpaceCraft's page is served at `/sc/` from `prototype-3` (never a file outside it, so never
its key), opens it as a saved home (`?home=`), and every write it tries is dropped (`project.source: 'check'`; the API it
calls answered here). Each quote module is drawn as SpaceCraft's unit of the same code (most of the sampled cabinets; the
brand mark, Gola and Doowup prefixes and version suffixes set aside), else the unit doing the same job, and said. The
long-tail units are numbered and marked in its 2D plan and its 3D (B blue, C or the long tail red, A's stand-ins green).
"Module parts" draws the same kitchen from Module Analytics' parts instead. The page lists every cabinet and material
with its tier and what in A stands in for
it (`src/roomfit.mjs`): the same build (the same family, its Nucleus range covering the size), a close one (the same job in
the same group, handleless or not as the original, what differs said), two cabinets filling the width, a lookalike laminate
or prelam (closeness 8 or less), a handle, board or fitting of the same kind; or none, when nothing in A does its job at
its size. "Show it with A's stand-ins" swaps them in. Long tail in kitchens rolls the 36 up: the items with no stand-in in
some kitchen (the case to keep them in A) and the ones A always stands in for (the case to leave them out). Any saved
scenario can be the catalogue checked; no cost or price is read.

**Ask Atom** (PD, 1 Dec 2026: "an agent on top of this platform that anybody that I share this with can use ... ask about
how it decided this and that ... Cap the spend at about $100 right now, and give me a section where I can increase the
budget"). `src/agent.mjs`, `web/ask.js`: Claude Opus 5.5 on the Messages API with read-only tools run here (last year,
the scenarios, a brand's catalogue, items and every reason, the rules and Brand Key, the room library, stocking, and a
draft change that is never saved). It answers only from what the tools return, gives the tools' reasons and adds none,
keeps the brands apart, and never sees an input cost or margin. The conversation stays in the asker's browser. Each call
is logged in `.data/agent/spend.jsonl` at the published per-token rates; Atom stops answering at the budget
(`.data/agent/budget.json`, $100 to start, raised on the Budget page with who raised it). The key is the shared
`~/.protos/claude.env`, never printed or sent to the page; the SDK is SKU Creator V2's installed copy. A question costs
about $0.04 to $0.10. The Messages API keeps nothing between questions; Managed Agents would keep session history on
Anthropic's side, so the loop runs here.

**A, B and C on the year** (PD, 30 Nov 2026: "set thresholds on what can go into A, B and C ... the number of projects,
the number of units used ... or a percentage ... for each kind of material, I should be able to cap ... not just a
percentage, but also the number of projects"), the fifth tab of Last year's R2P (`#year-lines`, `src/lines.mjs`,
`/api/year/lines`). Each of the ten lists (boards, prelam, laminates, fronts, edge bands, hardware, handles, glass,
cabinets, parts cut to the site) has its own lines for A and for B: a number of homes, a number of units, a share of the
list's units (inside the running total, most used first), a share of homes; met all together or any one; a cap on the
items the tier holds (most homes first, the rest falling to the next tier); homes counted on both brands or in either
brand alone. B is drawn from what A leaves, C is the rest. It shows each list's A, B and C with the share of its units and
value they carry, the homes A alone and A and B serve in full over the lists ticked (each brand too, exact items only),
and item by item why each falls where. It starts at the platform's lines (Utilisation's: A inside 90% of units or in 10% of
homes, B 97% or 1%) and keeps the lines only on the page's own Save (`settings.json`, `lines.year`). `npm run year` also
writes each home's items by list (`.data/year-coverage.json`) for the homes check.
Each cut item carries its quantity (sq ft, metres, pieces, from `scripts/depth.sql`), and a **quantity line** (off unless
set) keeps anything past the cost line that sits inside its category's quantity line: cheap parts used in numbers. At a high line
it keeps a few more items, nearly all glass and legs; the hardware the cost line cuts carries
a tiny share of pieces, since cheap parts many homes use are kept by the breadth guard already.

**The cost line in the recommendation** (PD, 28 Nov 2026: "go ahead, build it into the recommendation and the page").
`npm run atom` runs the simulator at PD's lines (99% for cabinets and materials, 1% of homes, the palette for laminates
and handles) after the rules and applies it as four rules, C1 to C4: a cabinet past the line closes to new designs, with
its alternate named (C1); an input only those cabinets carried goes with them (C2); a material past the line with no
guard holding closes (C3); laminates and handles past the line go to Review for the palette (C4). It only makes a call
stricter: a Keep or a Review changes, never to Discontinue (homes past R2P may still be in production), and a call that
already merges, closes or discontinues stands, flagged. A module quoted in two sets, or an item both brands use, changes
only when it is past the line in both. The calls it changes are counted by rule, each row showing its call
before the line; the overview has the cost line with its numbers, the homes it touches set by set and the record of what
is already discontinued, apart. Each area page's **cost line panel** puts every item on a share of homes against share of
cost chart, coloured by where it sits. **Try other lines** (`#sim`, `GET /api/simulate`) has sliders for both cost lines,
both breadth guards and the quantity line, the palette's categories, cabinets only, the recent-launch date and whether
items already discontinued go back in the lists; every move runs the simulator in under a second and shows what that cut
closes (set by set and category by category), the homes it touches, each closed item's alternate, and the difference from
the recommendation's own lines. It keeps nothing and changes no recommendation.

**The platform in four parts** (PD, 28 Nov 2026: "This is for catalogue leaders deciding, but they don't need to start
from scratch. We need to give them a set of recommendations from the platform, based on certain variable thresholds we
have created, which are editable"). The side menu follows the story: **Overview** (the four steps with their numbers, the
lines in force, materials kind by kind, what is already discontinued, checks folded away); **1. What homes used** (the
year's R2P quotes with quantities, materials on R2P projects, pricing and margins); **2. Materials** (one page per kind in
one template: the lines on top, then every item with its projects, quantity, cost, where it sits on the line, the
recommendation in four words and the final call); **3. The module kit**; **4. Final calls** (`#calls`, `GET /api/final`:
what the leaders recorded per kind and room against the platform, and where they differ). Rules, the cut simulator, the
module calls by rule, boxes, materials on quotes, construction principles, the artifact's view, loops and the Disabled
tab sit in a folded **Working** section. On screen there are four calls: **Keep**, **Merge** (a duplicate becomes one),
**Take out** (Close to new designs, or Discontinue when no home chose it) and **Decide** (Review, or the palette); the
underlying call and its rule id are in the tooltip and the drawer. **The lines**: every materials page and the kit open on
the saved lines, else the platform's; moving one asks the server again at those lines ("Trying these lines: not saved"),
and **Save these lines** keeps them in `.data/settings.json` (`lines.materials`, `lines.kit`, with who and when) only on
a person's click; **Back to the platform's lines** clears them. The server re-applies the cost line to every row from its
call before the line (`relabel` in `src/atom.mjs`, about 0.3 s), so the recommendation, its counts, rules and checks all
follow the saved lines; at the platform's lines it is exactly what `npm run atom` built. The module calls by rule (M1 to
M10) stay in Working until the kit replaces them.

**Boards: five grades, one board each, and why** (PD, 28 Nov 2026: "one MDF variant, one HDHMR variant at a certain
width, one BWP, one BWR ... for both"; "Keep commercial ply, MDF-R as the one MDF"; "Show this as a recommendation from the
exercise. Have an overall justification tab"). Rule B10 (`BOARD_GRADES` in `src/atom.mjs`, applied to the plain boards
before the cost line): HDHMR, BWP ply, MDF-R, commercial ply and BWR ply (prelam only, decided on Prelam boards). Each
grade keeps the thicknesses 1% or more of either brand's homes chose (a thinner use folds into the nearest kept one); at
each, the board most homes chose is the one board for both brands, the rest merge into it, or go if no home chose them.
MDF-R is preferred within MDF; where Nucleus has no plain MDF-R (18 mm, the thin board) the most chosen plain MDF stays,
flagged. The five grades' SKUs become far fewer boards; the Boards page leads with this as the exercise's recommendation.
**Why these decisions** (`#why`) explains every decision of the exercise in plain words with the numbers in force: what
the platform looked at, materials, boards, prelam, modules, the calls, and what is not settled yet.

**The high-use guard** (PD, 28 Nov 2026: "if it has high consumption either side or a combined thing, we don't
discontinue"). After every rule (a loop's rule or the cost line), a material that 1% or more of HomeLane's homes, or of
DesignCafe's, or of both together, chose on R2P quotes is never taken out: it is kept, rule U1, its reason naming the rule
it overrides. The guard is the breadth guard of the lines in force, on each item's own utilisation (so a brand the cost
data cannot see, as with DesignCafe's Hettich runners, still counts). At the platform's lines it keeps a few items, among
them widely used commercial ply boards in both brands, which the
boards rule B4 ("C in both brands: homes move to BWR ply") would have discontinued.

**Prelam: a colour on a board** (PD, 28 Nov 2026: "We need to separate them out", then "Merge PreLam boards and PreLam
colours, the same thing. PreLam is a colour configuration. The board is by default"). Boards shows the plain cores;
**Prelam** shows one row a colour: the shades loop's prelam listings (makers' codes and spellings folded into one
colour) and every live prelam board in that colour (Prelam, PLPB or PL MFC types; `isPrelam` in `src/r2p.mjs`), a
two-colour board under both colours with its quantity and cost shared, the most chosen single-colour board as the
colour's default. Its homes, quantity and cost are its boards' together. Rules P1 (homes chose it: keep, with its boards),
P2 (no home chose it: goes), P3 (too new); the cost line treats a colour as past the line only when every board it comes on
is, and the high-use guard applies. Every page now says how few items carry 80, 95 and 99% of the kind's cost. **Outside or inside** (PD, 28 Nov 2026: "Frosty White and Hazel Cambric are all colours that are for the
inners ... separate the exterior-facing prelims"): `scripts/prelam-faces.sql` reads the panel every prelam board line
cuts on the R2P quotes (its part description) and classes it outside (shutters, drawer facias, end panels,
fillers, skirting, bed heads and sides, wall panels, dummy fronts, modesty panels, counter tops), inside (carcass sides,
tops, bottoms, backs, shelves, partitions, rippers, supports, drawer boxes, internal drawers) or unclear; saved in
`.data/modules-use/prelam-faces.json`. A colour is outside when 60% or more of its cut quantity is on outside faces,
inside at 25% or less, both between. The Prelam page opens by side: outside colours, both, inside colours (Frosty White and Hazel Cambric mostly inside),
and those not cut on quotes. **Laminates and the carcass** (PD, 28 Nov 2026: "run the split and make a carcass one decision"):
`scripts/finish-faces.sql` classes every finish line (a raw core with its laminate, acrylic, membrane or PU pressed on)
the same way, saved in `.data/modules-use/finish-faces.json` and summed per laminate over its listings' keys; the
Laminates page opens by side (outside, both, inside, not cut). The carcass and liner laminates are
laminate sheets on a raw core (BWP ply, commercial ply), not prelam. **Carcass colours** (`#carcass`) adds the two
routes to a carcass colour together, prelam boards and liner laminates, per brand by the area cut into inside panels (one dominant colour per brand); banded A (90% of the area), B (to 99%), C.

**Category A, B and C, per brand** (PD, 29 Nov 2026: "a super minimal and tight catalogue ... Category A covers
literally 95%, at least 90%, of our volume. The rest is in Category B"; then "Quantity for volume, pull SAP (yes MSL is
what I meant), separate A | B | C lists for both brands based on the brand ethos - dont need to be starkly different").
`applyTiers` in `src/atom.mjs` runs after every rule and the cost line, once per brand on its own R2P quotes: per kind
and unit, items ranked by quantity (sq ft, metres, pieces; a module's pieces); what carries 95% is A, to 97% (PD, 29 Nov 2026; or 1% of
a brand's homes, or of both) is B, the rest C. SAP: each item's purchasing group from the staged Nucleus
`sapskumappings` (prefix 45 boards and prelam, 21 edge bands, 24 handles, 25 hardware and accessories, 27 legs, 28
glass; laminates are bought for each order, so not read) and its stock today from `scripts/sap-stock.sql`
(`.data/modules-use/sap-stock.json`, `HDW.UTILS.V_SAP360_INVENTORY`). An A item bought JIT where its kind (by unit) is
held at MSL, or shipped by the maker (DRP), moves to B (T4), smallest first, while A carries 90%; past that it stays A,
flagged for procurement (T5). A stock-out today is a flag only. A merge takes its target's category and adds its
quantity to it; an edge band is never below its colour; kit parts follow their modules; a preset is A or B by the
room's pieces, buildable B, out C. The category sets the call: A and B stay, C closes to new designs (discontinued when
no home chose it) or, for laminates and handles, goes to the palette. The call on every item is A, B, C or Merge (the
platform's preselected; `endState` values `A`, `B`, `C`, `merge`). The lines (A 95%, never under 90%, B 97%, high use
1%) are on every materials page and on **A | B | C, by brand** (`#abc`, `/api/tiers?brand=HL|DC`): both brands kind by
kind, then each brand's three lists. At the platform's lines A carries most of every kind for both brands.
Lead times and vendors need SAP ME2N, which this login cannot read.

**Stock and offer, and same look, another maker** (PD, 29 Nov 2026: "DesignCafe's ethos is to make it like walking with
the customer, which means that it actually needs a little bit more variety, especially for the finishes and handles";
then "yes, build the split"). The flow is now: one item, then the stock category, then each brand's offer, then people.
The cost line and the high-use guard no longer change a call (the cost line only shows where an item sits by cost; the
categories' high-use rule holds what the guard held). The category is the business's stock, one per item: A when
either brand needs it in its own A, so each brand's volume stays covered. What a brand offers is its own choice from
that stock (`offerOf`, `computeOffers` in `src/atom.mjs`; lines `wideHL`, `ownBHL`, `wideDC`, `ownBDC`, query `hw`,
`hb`, `dw`, `db`): by default its own A; in the kinds where its ethos is wider (DesignCafe: laminates, prelam, handles)
every stocked A, the other brand's too, and its own B; everything else in stock on request; C and merges not offered;
an edge band as widely as its colours (and in stock with them). At the platform's lines DesignCafe offers many more
laminates and handles by default than HomeLane, from the same stock. **Same look, another maker** (`#equiv`,
`src/equiv.mjs`, `/api/equiv`): pairs of an in-stock laminate or handle only HomeLane chose and one only DesignCafe
chose that may look the same (laminates: same family, pattern and surface, photo colours in Lab, or the same name;
handles: same kind, size and finish family); laminate and handle pairs, close ones for a person to judge. A pair merges (D1) only when a person says Same (`settings.json` `equivalents`, applied in
`relabel` before the categories). Page **Stock and offer** (`#abc`, `/api/tiers` with stock and offer in force).

**The results at the front** (PD, 29 Nov 2026: "put all of the details behind the system, but what we expose at the
front is basically the results ... what does this future catalogue or catalogues of HomeLane and DesignCafe look like?
... build it like a catalogue for A B"). The menu opens on **The recommendation**: **The catalogue** (`#catalogue`,
`web/catalogue.js`, `/api/catalogue?brand=HL|DC`), one brand's recommended catalogue, its standard range (A, offered by
default and in stock A) and its extended range (B, in stock B and its own or in its default range), kind by kind with
pictures: each room's structures, inner sets and facades as 3D stills, finishes, prelam colours and handles as swatches,
boards, hardware, accessories and glass as lists; **The module system** (`#modsys`, `/api/modsys`), a preset taken
apart into structure, inner set and facade, and every kit part in A, B or C for each brand, room by room
(`kitBrandTiers` in `src/kit.mjs`: per brand, parts ranked by the pieces its cabinets carried; out of the kit, kept for
no room, is C); and **Why these decisions**. Everything else folds under **Tune and decide** (stock and offer, the
module kit, same look, final calls), **The evidence** and **Working**.

**Utilisation decides A, B and C, and the catalogue follows** (PD, 29 Nov 2026: "We need a smaller layout ... the
utilisation of total quantum and the number of projects as the primary factors ... for HL and DC combined. Using that,
from each list of modules, laminates, boards, and prelam, we are going to make category A, category B, and category C ...
it should automatically start flowing into the actual catalogues ... Everything else, let's just put on hold"). The nav has
two groups in front:
- **Utilisation** (`#use`, `#use-<list>`): the year's R2P quotes, HomeLane and DesignCafe together, with the lines; then
  boards, prelam, laminates and finishes, and modules by their three parts: structures, inners and facades in square feet
  of board (the box; the inner layer; the front, drawer and drawer-front layers on the quotes), every combination of the
  three homes chose (a module), and panels and parts with no box. Each element with its category, projects, quantity and
  cost.
- **The catalogue** (`#catalogue-abc`): each list's A (standard range, held in stock) and B (extended range) as cards with
  pictures (photos for boards, prelam and laminates; 3D for modules and their parts), C out by default.

The rule (`categorise` in `src/consumption.mjs`): a list ranked by quantity, most first; A is inside the A line of the
list's quantity or used by at least the A share of projects; B the same at the B lines; C the rest. A combination is as
good as its weakest part. The platform's lines (`USE_LINES`): A 90% of quantity or 10% of projects, B 97% or 1% (the
quantity lines and the 1% are the lines in force for materials; 10% for A is a starting line). Each list has its own lines
(PD, 29 Nov 2026: "The sliders can be different for different types of goods or materials"): four sliders under each
list on the Utilisation page and on the list's own page (A by quantity, A by projects, B by quantity, B by projects),
tried live on release; a module takes its parts'. Save keeps every list's lines in `settings.json` as
`lines.utilisation` (`boards.a`, `boards.pa` and so on; `useLinesAll`), only on a person's click. Every other page is
folded under **On hold**, each route still working. A list sorts by units first (PD, 29 Nov 2026: "The primary should
be units"); its bar offers Units and Projects, and every column sorts from its heading, highest first, then the other way. A list reads as a table or as cards (PD,
29 Nov 2026), the parts drawn in 3D and the materials as their photos; the choice is remembered in the browser
and holds on the catalogue page (A, B and C) too, where the list view shows each range as a table.

**The dashboard** (PD, 29 Nov 2026: "what percent of last year's projects we would be able to cater completely with
catalogue A, completely with catalogue A plus B, and completely with catalogue A plus B plus C ... a sense of what's at
stake"), first in the menu and the page Atom opens on (`#dashboard`, `web/dash.js`, `/api/coverage`, `src/coverage.mjs`).
Three cards: the share of the year's R2P projects (both brands) served in full by A alone, by A and B, and by A, B and C.
A project counts only if every element it used in the lists that get A, B and C (boards, prelam, laminates and finishes,
structures, inner sets, facades, panels and parts) is in the catalogue, so a project is as good as its weakest element; a
module is its parts, so the modules list is shown but not counted again. C holds the rest of what homes used, so A, B and
C serve every project, and the card says what share needs at least one C element. Below: how close the rest come (the
median project's elements outside A and in C; the share of projects within 1, 2, 3 and 5 elements of each catalogue) and,
list by list, the share of projects whose elements are all in A or in A and B, and the projects for which this list is
the only one in the way. It follows the lines being tried on Utilisation, else the saved ones, else the platform's, and
keeps nothing. The lists on hold (other fronts, edge bands, handles, hardware, glass) are not in the check.

**The tools** (PD, 29 Nov 2026: "These are all tools and need to be outside of the core analysis"), under **Tools** in
the menu, reading and proposing only (`src/tools.mjs`, `web/tools.js`, `/api/tools/*`):
- **Module pricing** (PD: "Within a structure, I should be able to select the inners that are possible for that
  structure and the finishes that are possible for that structure, and be able to see the price dynamically ... the price
  for the entire range, the price at the smallest size, the price at the largest size ... the step jumps ... to build out
  the NSD programme"). Every structure (the box of the live cabinets) with its utilisation and category;
  pick one and choose its facade, inner set, finish and width. `npm run prices` (`src/prices.mjs`) runs Nucleus's own
  bill (V2's `boq.ts`, the October 2026 version, Bengaluru, the reference configuration `src/modules.mjs` uses) for
  every module at every width step of its structure (each listed width and every 50 mm, at the height and depth homes
  chose most on the structure's most chosen module) and at its smallest and largest size, split by layer. A facade and
  inner set that no one module carries are priced from two modules on the same box (box and inner set from one, fronts
  from the other), said so. A finish moves the fronts by its rate over the reference finish (Laminate Solid Hi Gloss),
  by the square foot at the fronts' markup, the way Nucleus prices a laminate front; finishes are the series Nucleus
  allows on the module (`cabinetfinishseriestypes`, else its finish types' series for its brand). The page shows the
  price at the chosen width, by layer; across the range; at the smallest and largest size; every width step with its
  jump and price per 100 mm; the size steps (made to measure and its mm step, the listed widths); the sizes homes chose
  on the box, listed or not; and the modules on the box. DesignCafe modules and finish series carry no markup or rate in
  this Nucleus dump, so they have no list price: a DesignCafe-only configuration says so, and one a HomeLane module on
  the same box carries is priced from that. Cost (PD, 29 Nov 2026: "put the cost price for all the modules, including
  the structures, internals, and facades"): every bill line at HomeLane's buying price as loop 2.3 measured it
  (`.data/modules-use/buying.json`: SAP's valuation price for the item's own RM code where it gives it cleanly, else its
  type's measured ratio of buying price to Nucleus base rate); a front's core, finish and balancer each on their own; a
  finish without its own SAP price at the laminates' ratio (an assumption for acrylic, PU, glass and the rest). The page
  shows cost beside price by structure, internals and facade, the material margin at list and after the median HomeLane
  home's discount, the share of the cost from items' own SAP prices, and the cost at every width step, at the corners and
  for each module. DesignCafe structures have a cost (the same bill at the reference board and finish) but no list price.
  Materials only: no factory conversion, logistics or installation, so the gross margin is lower. Nucleus's base rate is
  never used as cost.
- **Comparator** (PD: "If I select a particular material, let's say a laminate, I should be able to get the closest
  comparable laminates to it visually. If I select a module, I should be able to select what's closest available to
  it"). Laminates, prelam, boards or modules: pick one, see the 16 closest. A finish by the colour of its photograph (CIE
  Lab), then its pattern (a different one counts 25; a grain, stone, fabric, metal or flutes against a name with no
  pattern at all, 12) and surface (6); a name that only names a plain colour (Frosty White, Wool, Peanut) reads as a solid
  colour (PD, 1 Dec 2026: Frosty White prelam read as no pattern, so Lucent Acacia, a woodgrain, was its lookalike and
  held it out of HomeLane's A; fixed, it is in A, with Peanut prelam, both goals still met); a board by its kind and thickness; a module by its
  structure, facade (shutters, drawers, front kind), inner set and widths. Each shows where it sits (higher A, lower A,
  B, C) and flags a higher-A lookalike that could take its place.
- **Swaps** (PD: "if I take something in category A (lower sort of category A), I want to see if there is something in
  the higher sort of category A. If I can just swap one with the other"). For every element in lower A (or B, C, or all
  of them), the closest one in higher A (the first half of A by units) within a closeness the page sets (8 to start for
  finishes and modules, 6 for boards), with the units that would move. Proposals only; the category team decides.

**The kit decides modules; the canvas; one call** (PD, 28 Nov 2026: "You can replace all module calls with the kit";
"I need that canvas available to see every module in the module kit"; "Keep, Merge, or Discard, and whatever is our choice
is already preselected"). `npm run atom` runs the kit first (`src/kit.mjs` now reads pieces from `calls.json`) and takes
every module's call from it (rules K1 to K6: a configuration keeps, the same as a configuration or buildable merges, a module needing a
part outside the kit closes to new designs, or is discontinued if no home chose it, or reviewed if too new; fillers, end
panels and shelves follow their use); construction kits and parts (X1) follow those calls, and the saved kit lines
re-decide both on the server. The cost line now ranks materials only (C1 past the line, C2 the palette); the module
calls by rule (M1 to M10) are gone from the menu. **The canvas** (`web/canvas3d.js`, from Module Analytics' fly-by, on
its taken-apart parts with their drilling): every structure, inner set and facade row has a 3D picture, and every
structure, inner set, facade and module opens in a wide drawer with the live canvas (turn, zoom, fly by, take apart,
front, side, top and corner views, mesh, drilled holes, fronts and hardware on or off, one part of the kit alone with the
rest faint or hidden, click a part for its size and holes) and its 2D views (Module Analytics' draw.js). **Side by side**:
Compare on any row puts up to three in a tray; they open together on one set of controls, with their 2D views beneath.
**The call**: on every material and every module, one Keep / Merge / Discard control, the platform's call preselected
(outlined) and a person's click on top of it (`.data/settings.json` endState, now with merge); clicking a person's pick
again goes back to the platform's; Decide items wait for a person. Final calls count the call in force (the person's, else
the platform's), what is still to decide and where a person differs from the platform.

**The module kit** (PD, 28 Nov 2026: "construct modules using a certain set of structures, a certain set of inners,
and a variety of facades ... a separate recommendation ... today's models actually become like fabrications of
presets"; `npm run kit`, `src/kit.mjs`, page `#kit`, `GET /api/kit`). Every live cabinet is one **structure** (its box,
at any width), one **inner set** and one **facade** (the complete front: shutters by type and number, and drawers with
their fronts and boxes, as one; front names from Nucleus's shutter types). Finishes are not part of it: every facade takes
the finishes allowed for its type. Per room set, structures, inner sets and facades are ranked by what their cabinets
carried on R2P quotes (cost, quantity or projects, picked on the page); those inside the line (99%) or chosen by 1% or
more of either brand's homes in the room are the kit, and a part kept for one room is in the kit for all; one kit for both
brands. On each structure, its fabrications (inner set and facade) are ranked by pieces and the most chosen, until they carry
99% of the structure's pieces (PD: the same 99% as every other line), are **configurations**, as many as that takes (PD: "Can be as many"; a cap only if the page sets
one), under a HomeLane code where the fabrication has one. Every module today
is then a preset, the **same as a preset** (same three parts: a twin, a copy in another room, another width range), 
**buildable** from the kit, or **out** (a part not in the kit), with its nearest configuration. At the platform's lines the kit keeps
about half the kitchen's structures, inner sets and facades, still making nearly all the cabinet pieces homes chose. Every line is a slider on the page (rank by, the three lines, the breadth guard, presets'
share and an optional cap), recomputed in under half a second; nothing is kept. Each structure opens to its presets drawn, its
buildable fabrications and what goes; each module to its three parts and where it goes.

**Breadth and depth, and the cutoff** (PD, 28 Nov 2026: "two ways of computation ... the number of projects ... by
cost ... what gets disabled or enabled if the cutoff is applied"). Every row shows, per brand, its **breadth** (homes
that chose it, and their share of the brand's homes) and its **depth** (quantity in its own unit, square feet of board,
metres of edge band, pieces; what homes paid for it after their own discount; its buying cost; its share of the area's
value; a module, its share of the projects it sat in), from `scripts/depth.sql` (`.data/modules-use/depth.json`), sorted
by homes, value or quantity. Quoted area, not factory use. A prelam colour takes the value of the boards it comes on,
shared among colours that claim one board by the homes that chose each. Each area page has a **cutoff panel**, one per
area: a breadth line (default 0.1% of the brand's homes) and a cumulative depth line (default: the items that together
carry 95% of the area's value), on value after discount or buying cost (edge bands have no cost, so value); an item stays
if it clears either line. It shows per brand what would go, what the lines keep only by depth, where they disagree with
the recommendation and, for modules, the kit parts left with no module, with each item as a dot on a breadth against
depth chart. Since 28 Nov 2026 the cost line above takes its place: the panel shows the recommendation's own line, and
Try other lines moves it (the server still accepts `cutoffs` saved before). The overview adds **Paid value that stays** per area, a **walk-through**
in 5 steps, rule chips explain their rule on hover, and each area page records the final call on every row shown at once
(a second click confirms).

Two scenarios in the header (PD, 28 Nov 2026: "keep it as today and recommend it. There is no moderate"): **Today**
(the artifact's business as usual) and **Recommended**; the artifact's moderate scenario is left out. Light mode only.

- **Summary:** every material group and both brands as a bar of decisions (Keep, Merge, Cross-list, Review, Close to new
  designs, Discontinue), and the modules the same way. Click a bar for its list.
- **The logic:** the artifact's scenario rules, then each evidence test with how many items it moved, and the module rules.
- **A group** (core, carcass laminates, decorative laminates, acrylic, membrane, PU, floor to ceiling, profiles, handles,
  hardware, accessories): every item with its decision and why, consumption, homes and cost; filter by brand, decision,
  sub-group or name. Click an item for its drawer: the decision, the logic step by step, supply, demand and catalogue
  and cost side by side, the other brand's side, and what each scenario would do.
- **Modules** and **Structures:** every module decided on its quote use, structure (Category A: the fewest structures
  carrying 80% of each brand's quoted lines), construction principles and opening.

## The catalogue baseline (PD, 28 Nov 2026)

The decision on every SKU and module rests on one baseline, built step by step in loops: build a slice, check it by code,
review it on the page (Loops and review), and only an accepted pass opens the next. The plan is
`Protos/docs/catalogue-transformation/index.html`, section 9.

- **Step 1, every input SKU**, one category a loop, in 4 passes: list, describe, picture, match. Loop 1.1 is boards
  (built: the list pass, waiting for review).
- **Boards** (`#in-boards`): every board in Nucleus (a `corematerialrates` row: type, colour, thickness, finish, size)
  with every brand tag the dump gives it, the cities it is on in, SAP's description, purchasing group and MRP type (the
  dump's `sapskumappings`), its SAP code (matched by that description, on its first 40 characters, as SAP keeps it,
  against Snowflake's inventory views and the finishes workbook), its Nucleus base price (Nucleus Pricing), and the
  finishes workbook's purchase price where its variant has one. DesignCafe boards get candidate codes from the
  workbook by kind and thickness, to confirm. A quote line's SAP code is not used for boards: on a board's line it is
  often the laminate pressed onto it.
- **Three states on every view** (PD, 28 Nov 2026): today (Nucleus), the category team's recommended path (their
  Catalogue Consolidation V1.1, imported with its own engine; V1.0's import is kept in `.data/v1.0/`) and ours, more
  aggressive, drafted rule by rule in `src/recommend.mjs` for PD to edit. Boards: by variant (a grade in a thickness band,
  the team's way of counting), each board's grade, the same physical board listed more than once, and our rule for each.
- **Boards follow the category team's 13** (PD, 28 Nov 2026): each of their variants (a grade in a thickness band) is a
  row, opening to the physical boards merged into it and the Nucleus rows under those; grades their list leaves out sit
  below. Each carries utilisation by the agreed rule (`scripts/use.sql`, distinct homes per variant and per board from
  `.data/use-groups-boards.json`), the team's call, our draft (flagged where it cuts something in 10% or more of a
  brand's homes) and a **Keep / Discard** choice for the end state (`.data/settings.json`). A variant's panel shows the
  three reasons (utilisation, design and brand ethos, procurement) and what the call waits for (modules, pricing,
  margins). Nothing is decided by it today.
- **Laminates and prelam, loop 1.2** (`#in-shades`, `src/shades.mjs`): every live shade in Nucleus (4,997 rows) in the
  team's groups (decorative, carcass and liners, acrylic, membrane, PU, floor to ceiling) plus prelam colours and other
  finishes. A group opens to its décors (the team's items, both brands' sides) and the laminates in Nucleus their list
  lacks; a décor opens to the laminates merged into it by maker code, and each to the finish types it is listed under.
  Utilisation by the agreed rule: laminates and prelam from the quote line's series and "name_maker code"
  (`scripts/use-shades.sql`), acrylic, membrane, PU and floor to ceiling from the code in the panel name
  (`scripts/use-fronts.sql`), with how many homes use it on fronts. Our draft rules S1 to S6 in `src/recommend.mjs`.
- **Edge bands and handles, loops 1.3 and 1.4** (`#in-edgebands`, `#in-handles`, `src/edgehandles.mjs`): edge bands by
  thickness and width (the team's list has none), each with the shades it is matched to and that shade's picture; handles
  in the team's groups (their makes), each team handle linked by its Nucleus ID, plus the live handles their list lacks
  (Spitze and Nimmi among them). Utilisation by the agreed rule (an edge band is 21 + its ID on quote lines, a handle its
  own ID); our draft rules E1 to E5 and H1 to H5.
- **Hardware and accessories, loops 1.5 and 1.6** (`#in-hardware`, `#in-accessories`, `src/hardware.mjs`): both built on
  Nucleus's hardware table, which the team's two lists point at, in the team's sub-groups (sliding systems, channels,
  hinges ...; baskets, pull-outs, drawer systems ...). A part is 25 + its ID on quote lines; an accessory customers choose
  is 24 + its ID, so an accessory part's homes come through the accessories that carry it. A part with no quote line of
  its own that sits in a module's construction, shutter type, wardrobe internal set or design is kept until step 2;
  hardware kits per module ("Hardware SFG"), consumables and services are listed, not decided. Rules W1 to W6, A1 to A5.
- **Glass and legs, loop 1.7** (`#in-glass`, `src/glasslegs.mjs`): Nucleus's glass table (a glass is 28 + its ID on quote
  lines) in 5 kinds (lacquered, mirror, fluted, clear and tinted, fabric) and its legs table (27 + its ID). A glass is its
  kind, colour and thickness, so the same lacquered glass listed under a second wardrobe system is one item; a leg is its
  make and code. The team's list has no glass or leg group (its aluminium profiles carry names only, no Nucleus IDs, and
  wait for a later pass). Rules G1 to G4 and L1 (one leg per height: the most used, the rest merge into it). Pictures by
  colour name from HomeLane's own folders.
- **Step 2, modules: loop 2.1 kitchen units** (`#mod-kitchen`, `#mod-materials`, `#mod-principles`; `src/modules.mjs`,
  `src/layers.mjs`, `src/principles.mjs`, `web/modules.js`; PD, 28 Nov 2026). Every live kitchen module unbundled into
  layers: box (sides, bottom, back, top or rails, and what holds it together), inner set, accessories, drawer box with its
  facia, fronts, fillers. Modules with the same box (compared at one size per kind) are one module, their inner set,
  drawers and fronts its configuration (PD's rule), so the page lists boxes, each opening to the modules on it and each
  module to every piece with its material, Nucleus's own bill and the quotes. Two sources: the catalogue, by SKU Creator
  V2's Nucleus code run read-only on its staged dump (construction, cores as Nucleus picks them, edge band, kit, legs,
  fronts, hinges, handles), priced on the October 2026 version in the B1S sample's configuration under each module's
  product in Bengaluru, at the size homes chose most, at every listed width, and in every other city as a multiple; and
  the quotes (`scripts/modules-use.sql`, the agreed rule): homes, trend, pieces, rupees by layer as Nucleus billed them,
  sizes and front shades, and every material by Nucleus ID with its SAP code (`.data/modules-use/`; the connector's saved
  result, unpacked by hand for now). DesignCafe modules carry no markup in Nucleus, so they show cost from the bill and
  price from DesignCafe's quotes. Drawer systems and accessories are outside Nucleus's module bill; the quotes show them.
  Construction principles (K1 to K17, all draft until PD confirms): Module Analytics' measured topics plus the unbundling
  rules and the dependencies the configuration tool will check. Module facts are Module Analytics' snapshot, borrowed.
- **Step 2, loop 2.2 wardrobes, lofts and storage** (`#mod-wardrobes`; the materials and principles pages switch
  between sets; PD, 28 Nov 2026). The same build for a second set (`SETS` in `src/modules.mjs`). Each module is in one
  set only: the quote category most of its quotes put it in (every quote ever, both brands,
  `.data/modules-use/categories.json`), else its Nucleus type's, else its type's name; a module's pieces quoted under
  another set's category count with it (a kitchen loft is a loft). Quote categories drop their brand marks ("D-" for
  Doowup, "-DC", "-QP") and Storio counts as Wardrobe (`scripts/modules-use.sql` and `scripts/modules-materials.sql`
  take the set's categories). Boxes are compared at the size homes choose most in each group (a wardrobe 900 x 2100 x 560,
  a loft 900 x 600 x 560, storage at one size for every kind, so a floor and a hung unit with the same panels are one
  box). Every box also carries a signature at the kitchen loop's size, so a storage unit on a kitchen box says so.
  Principles W1 to W9, L1 to L4, S1 to S5, measured from this loop's own modules weighted by pieces (all draft). Layer
  rules added for wardrobes: sliding door systems, brush strips and straighteners are fronts; hanging rails are the inner
  set; skirting and a loft's "side verticals" are the box. The kitchen extract was pulled before these, so its quote split
  keeps the earlier rule for the few sliding systems and Midway rails on kitchen quotes until it is pulled again.
  Each build carries checks by code that the Loops page shows for review.
- **Quotes, 12 months** (`#mod-quotes`; PD, 28 Nov 2026: "put the data and distribution of the quotes of the last 1
  year"). Every SpaceCraft Pro quote of the year, both brands: quotes and homes at each stage (booked is design start,
  which follows the booking payment; DesignCafe's category data calls it order booking), every quote of the year, and the
  quotes read for step 2 (one a home that reached R2P). What those R2P quotes were made of: by room category (share of
  list value, share of homes with it), by line type, and every Nucleus item with its share and running total, for both
  brands or one, highest or lowest first (`scripts/quotes.sql`, `.data/modules-use/quotes.json`). Every item and line
  type carries its quantity on those quotes (PD, 28 Nov 2026: "for whatever is count-based, we need to add the count"),
  joined from `.data/modules-use/depth.json` on the same lines: boards and laminates in sq ft, edge bands in metres,
  hardware as Nucleus counts it (pieces, sets, a length or area; profiles and rails marked mm shown as recorded, since
  they read as metres or whole lengths), each the total over the year's R2P quotes, sortable by quantity.
- **Step 2, loop 2.5 module calls** (`#mod-calls`, and in every module's drawer; `src/calls.mjs`; PD, 28 Nov 2026: "go
  ahead with the keep or discard calls on modules"). Our draft on every live module, in order: no home in 12 months,
  Discontinue (or Keep if under 6 months old, too new to judge); a storage or loft module on a kitchen box under the same
  code, Merge into the kitchen's; on a shared box, its configurations (inner set, drawers, number of fronts) ranked by the
  pieces homes chose, the most chosen kept as presets under their plain code (up to 6, to 80% of the box's pieces), a
  front variant (G-profile, push-to-open, glass, aluminium glass) merged into its configuration's preset and any other
  module merged into the box; its own design, Close to new designs if no home in the last 6 months, Keep at 0.1% of the
  brand's homes in the set or more, else Review. Margin never cuts: a kept or merged module under the floor is flagged
  to reprice. Gola stays a box of its own (K9). Checks: every module one call, nothing a home chose discontinued, every
  merge names where it goes. The Keep or Discard buttons still record PD's end state.
- **Header:** Project Atom; two scenarios (Today, Recommended); light mode only.
- **Step 2, loop 2.4 beds, jaali and everything else** (`#mod-other`; PD, 28 Nov 2026: "go ahead with the remaining
  module sets"). The last set: what homes quote outside the four main categories (Miscelleneous, and DesignCafe's
  Accent Furniture, Space Savers, Parna and Tula), and every module no quote placed whose type names no other set, so
  all 3,957 live Nucleus modules sit in exactly one set. Groups: beds, kids' furniture (HL Junior), jaali and screens,
  other. A bed's "Bed Side Panel" and a jaali's left and right frame count as its box. Its own quote, materials and
  margins extracts (`.data/modules-use/other*.json`, `margins-other.json`, added to the main margins by module).
  Principles B1 to B3, C1, J1, O1, O2 (draft).
- **Step 2, loop 2.3 pricing and margins** (`#mod-pricing`, and a Price and margin block in every module's drawer;
  `src/pricing.mjs`, `scripts/modules-margins.sql`; PD, 28 Nov 2026). For every module: the list price homes were quoted,
  what they paid after their own discount (HomeLane's woodwork before and after discount, `CATEGORY_WW_AND_ACC`;
  DesignCafe's current modular value against its quoted list, `DC_LEAD_CATEGORY_HANDOVER_DATA`), and what its materials
  cost at buying prices. Nucleus's base rate is not HomeLane's cost (base prices are customer prices for hardware, and
  the markup on panels carries labour, factory, logistics and installation), so cost is SAP's valuation price (stock value
  over stock quantity, used only as a unit price) for each line's own item where its RM code gives it cleanly (hardware a
  piece; boards and laminates a sheet over its size), else its line type's measured ratio of buying price to base rate;
  edge bands take every line's ratio, since their lines carry the panel's code, not their own. The buying table is
  `.data/modules-use/buying.json`; SAP's unit for boards was checked against the Finishes workbook's price a board (close agreement). The **material margin** is paid less materials, over paid; factory conversion, logistics, installation
  and overheads are not in it for HomeLane (no source this tool reads carries them; the ERP COGS tables come back empty and
  SAP's purchase orders and moving prices are not authorised for this connection). DesignCafe's lines carry no SAP code
  SAP's views hold, so until 1 Dec 2026 its costs took HomeLane's ratios (labelled assumed). Now (`src/designcafe.mjs`,
  PD: "plug all four in the most relevant place") each DesignCafe quote key is costed on DesignCafe's own buying price from
  its SKU Insights (what it issued to the homes it handed over, a cost a Nucleus unit): hardware,
  handles and accessories by the RM codes on their quote lines whose description shares the key's name; boards by kind and
  thickness, laminates and edge bands by shade code (their lines carry no code); a match only where what the quotes carry a
  home and what DesignCafe issued a home are within a set factor. A key with no match takes DesignCafe's own median ratio
  for its class; acrylic, membrane, PU and aluminium fronts stay at HomeLane's ratio (SKU Insights carries them as prelam
  boards and profiles). Most of DesignCafe's material cost is now at its own price, the rest at a ratio. A module's cost
  moves by its keys' change (the cube's module-by-key costs). DesignCafe's factory processing, installation and logistics
  over its handed-over homes are taken off as the margin **after factory, installation and logistics**, spread on modules
  by what homes paid (an allocation, not a measured cost). Figures are left out of this public copy.
  DesignCafe's assembly and installation lines on its quotes are labour charged to the home and kept apart, as HomeLane's
  labour sits inside its markup. Last year's materials (`npm run r2p`) and utilisation (`npm run consumption`) take the
  same costs. Nucleus's own bill is costed the same way, at the brand's
  median discount, at every width. The page marks modules against a floor and target set on it (`settings.json`,
  `margins`; the figures are left out of this public copy), and drafts pricing principles P1 to P8.
- **Descriptions, pictures and the AI file** (PD, 28 Nov 2026): every board, variant, décor and laminate has a written
  description built from its own fields (`src/describe.mjs`), the same way for every item; every picture or colour has an
  image description from its measured colour and the shade's series. Pictures (`npm run pictures`, `scripts/pictures.mjs`):
  HomeLane's own catalogue folder matched by the maker code in the file name (or the name in the same family), thumbnails
  in `.data/pictures/` with the average colour measured by macOS's sips; colours from SKU Creator's Core Finish
  digitisation where there is no picture. The makers' websites (approved by PD; `npm run maker-pictures`,
  `scripts/maker-pictures.mjs` with each maker's lookup in `scripts/makers.mjs`): Stylam, Airolam, Heritage and Archidply,
  one request a second, after each site's robots.txt allows it; the RAL standard colours from RAL's own page
  (`-- --ral`). Merino is not fetched: its site blocks automated access and asks AI crawlers not to. Its laminates come from its
  own e-catalogue instead (PD downloaded it, 28 Nov 2026): `npm run catalogue-pdf -- <pdf> --maker merino` crops the swatch
  above every label (QR code, code, finish, name) into `.data/maker-catalogues/merino/`, and
  `node scripts/maker-pictures.mjs --catalogue merino` matches them by code and finish, else the same décor in another
  finish (said so); laminates Nucleus gives no maker are matched only when code and name both agree, and a name that
  differs says check by eye; VIR (PDF catalogues only), Design Tree and Olivia (no official site) are not fetched either. Handles
  (`-- --cat handles`): Tunes (one picture per design), Ebco (one per design, from its sitemap), CNR (by code) and Nimmi (one
  per finish); Häfele and Tyrox are not fetched (their robots.txt shuts automated access out), and Spitze's codes are not on
  its site. The first run found some; the rest need the makers' catalogues.
  HomeLane's own material next (PD, 29 Nov 2026: "fill the pictures where possible"; `scripts/workbook-pictures.py` copies
  the pictures out of a workbook with the row each sits on, `npm run own-pictures` matches them): the handle offering sheet
  (one picture per design and finish, matched by HomeLane code through the team's list, else maker code with the maker
  agreeing; most handle choices), HomeLane's Decko accessory folders (by name, maker and cabinet width; a
  picture that names no maker goes to each maker's accessory of that kind and size, said to be representative) and SKU Creator's drawn board samples for raw boards (said to be a drawing). HomeLane's own picture wins
  over a maker's site; `npm run pictures` keeps them when it runs again; every item's panel says where its picture came
  from. Accessories and fittings from the makers' own sites (PD, 29 Nov 2026: "start with Ebco and Hettich", then "Spitze
  and Everyday"; `node scripts/maker-pictures.mjs --cat parts`, each maker's lookup in `scripts/makers.mjs` PART_MAKERS):
  Hettich and Hepo by article number on Hettich's India eShop (its India-only articles, Avantech, Innotech and most
  9xxxxxx numbers, are not sold there); Ebco by name against its sitemap, a page that names the code winning, the rest
  said to be checked by eye; Spitze (spitzebyeveryday.com) and Everyday (everyday-india.com), one company, each site read
  whole once, by the codes its pages and picture names carry, else by name; Tyrox (tyrox.in, HomeLane's own brand: PD
  said to take everything though its robots.txt shuts clients out) by range, each item its range's own picture, said so;
  Blum (its India pages; Nucleus carries Häfele's numbers for Blum) and Kesseböhmer (kesseboehmer.com, a page per range)
  by range too (PD: "do Blum and Kessebohmer next"), inserts and organisers before the drawers their names carry. One
  request a second per site. About half the accessories homes chose have a picture; fewer fittings do. The
  AI-readable file
  (`npm run export`, or the "For AI" links: `/api/export.jsonl`, `/api/export.md`, `?cat=boards` or `shades`): one record
  per item with its description, image, utilisation, the team's call, our draft and the end state; no prices.
**The configurator** (PD, 29 Nov 2026: "allow for a configurator where people can choose the structure, the possible and
relevant facades, and the inners in a single simulation ... build and see complete systems in the three.js canvas,
including mesh internals and dimensions"; `web/configurator.js`, `/api/configurator`, under Tune and decide). Pick a room
and a structure from the kit, then a facade and an inner set: first those homes put on that structure (drawn from a
module that carries them on it), then the kit's others for the same kind of cabinet (drawn from their own module and
fitted to the box, panel thicknesses kept, said so). It says whether the three make one of today's configurations or a
new combination the kit can build. A width within the structure's range stretches the drawing. Cabinets are added one
after another into a run: what stands on the floor left to right, wall units above it, as a kitchen elevation, in one
canvas with the module canvas's tools (layers, fly-by, take apart, mesh, drilled holes, views) and dimension lines for
each cabinet and the whole run. It keeps nothing. "Presets" are called **configurations** wherever people read them
(PD, 29 Nov 2026); the rule keys and data names stay as they were.

- **The unit price for cost is configurable** (PD: "cost of goods sold ... a unit price to each element ... as a
  configurable field"): a default per category (Nucleus base or purchase price) and, for picked boards or one board, Nucleus,
  purchase or a value set by hand. A board without the chosen price takes the other, marked as a fallback. Kept in
  `.data/settings.json`.
- **Disabled** (the quiet link at the bottom of the menu): everything switched off in Nucleus, with its last-changed
  date. Nothing there needs a decision.
- **Loops and review**: each loop's state, the checks the code ran, 10 rows to check by eye with their sources, and
  Accept or Send back with a note (kept in `.data/loops.json`).

The server writes only those two files, the simulator's scenarios (`.data/scenarios/`, one file each) and the working catalogue's changes (`.data/abc-choices.json`), from this page (same origin, JSON). Recommendations come from PD and Claude; the
catalogue leaders make the final call.

## The logic

1. **The artifact's rule** for the chosen scenario (its own engine, run unchanged): keep, consolidate, cross-list,
   review or discontinue, and its reason.
2. **Evidence**, which only makes it more careful, never cuts more:
   - Homes chose it: homes whose design used it in the last year, by brand, at R2P.
   - Demand overrides: the artifact would discontinue it, but 0.1% or more of the brand's homes chose it: Review.
   - In flight: the artifact would discontinue it, use is low, but homes in production in the last 90 days use it:
     Close to new designs (nothing is discontinued while a project uses it).
   - In Nucleus, and Unused but kept: flags only.
3. **Modules:** High or Medium use, keep; no new quotes but homes still in production, close to new designs; no home in
   12 months and older than 6 months, discontinue; too new to judge, keep; low use and a Gola, G-profile or push-to-open
   copy, merge into a facade setting; other low use, review.

Every decision is a proposal: the Category team makes each switch, through the impact check.

## Where its data comes from

- The artifact (its data and its engine): consumption is the last 90 days, all locations, ABC per brand.
- Snowflake (HDW): `SC_PRO_CATEGORY_DATA` and `SC_PRO_CATEGORY_DATA_DC`, homes only (`scripts/demand.sql`).
- The Nucleus config dump as SKU Creator V2 staged it: shades, hardware, handles, boards (read-only).
- Nucleus Pricing's `.data/pricing.json`: input costs in every price version (HomeLane only; no DesignCafe prices).
- Module Analytics' code and `.data/`: modules, structures, quote use, construction principles.
- Snowflake (HDW) `UTILS.INVENTORY_VIEW` and `UTILS.V_SAP360_INVENTORY`: HomeLane SAP codes, descriptions, categories and 90-day consumption (`scripts/sap-lookup.sql`); no stock value.
- The seven category workbooks PD shared on 27 Nov 2026 (`npm run workbooks`); their register is `Protos/docs/catalogue-transformation/workbooks.json`.
