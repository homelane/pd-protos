# Taking Nucleus into V2

*PD, 6 Nov 2026. The plan for bringing HomeLane's real catalogue and prices from Nucleus into V2, the decisions PD made on it, and the rules that settle every error found on the way. Stage results are in `nucleus/RESULTS.md`.*

**The governing thought.**
- **Take in what Nucleus means, not what it stores.** Nucleus keeps every answer as a row: each size, each shade in each finish and city, each markup under each product in each version. V2 keeps the rules that give those answers, plus a short list of exceptions, and proves the rules give Nucleus's numbers back.
- **Every error is settled by a rule, never by hand** (PD: "instead of solving it manually, we'll basically figure out the rule engine and let that take a call").

## PD's decisions (6 and 7 Nov 2026)

1. **Price is Nucleus's selling price.**
2. **One city first.** Bengaluru, Nucleus's own reference city. Other cities follow as factors once it holds.
3. **DesignCafe folds in as a brand layer,** not as a copy.
4. **Size steps module by module,** from each module's own data. **Non-standard sizes are standard sizes** wherever a module allows them: a module's sizing is its range at its step, plus every size Nucleus lists.
5. **HomeLane first.** Luxe and Doowup later.
6. **Errors are decided by rules.**
7. **Nucleus's price wins over the margin floor** (PD, 6 Nov 2026, asked which wins where Nucleus's selling price falls under V2's margin floor on HomeLane's own costs: "Nucleus price"). A module priced by Nucleus's bill is not held to the floor; its margin is still shown.
8. **Each item's defaults until something is chosen** (PD, 6 Nov 2026: "use each item's defaults, build the Nucleus pricing"). V2 prices whatever a designer or customer picks as Nucleus would. Before anything is picked (a "from" price, a first design), it prices the item's own default shades, handle, hinge and runner make.
9. **All of V2's modular furniture comes from the Nucleus dumps, configuration and pricing** (PD, 6 Nov 2026: "there's no point in having non-homogeneity in V2"). The preprod dump matches production (PD: "we found that it actually matches production"). V2 is a baseline to hand to engineering.
10. **V2's variants of one Nucleus module fold into one family** (PD, 6 Nov 2026: yes). The room or use becomes the product it is placed as, as in Nucleus.
11. **Nucleus's construction as Nucleus builds it** (PD, 6 Nov 2026: "build as Nucleus does"). Where V2's standards find a fault in it, they warn rather than block, and the faults are listed for the Category team; cut lists then match what the factory makes.
12. **Items on modules Nucleus ended or disabled are proposed for closing to new designs** (PD, 6 Nov 2026: yes); the switch is the Category team's.
13. **A new family's default finishes are those V2's items in its category use today** (PD, 6 Nov 2026: yes); Nucleus names none.
14. **Every price from HomeLane's own catalogue** (PD, 6 Nov 2026: "V2 is only going to be built on HomeLane's actual pre-prod data dump ... For everything else, we pick up the pricing from homelanestore.com"). Modular is priced by the dump alone: nothing falls back to V2's own price, so a setting the dump can't price has no price, and a finish its rules can't price is not offered. Everything else is priced at the HomeLane Store's own selling price (its MRP kept beside it). V2's costs stay only to show a margin.
15. **A drawer runner Nucleus keeps as a ₹0.01 placeholder is priced as the dump prices it** (PD, 6 Nov 2026: 1a), said so on the bill, the gap listed for the team.
16. **V2's own designs, in neither the dump nor the store, are withdrawn** (PD, 6 Nov 2026), kept in V2's history; a store item the store no longer lists goes with them.
17. **Only the 496 store items V2 holds, for now** (PD, 6 Nov 2026); not the store's whole range (on 25 Oct PD had 1,224 store products discontinued in v1).
18. **An item New can't price is closed to new designs in the same change** (PD, 7 Nov 2026: "close them"), each with the rule that says why. It stays in V2 (a design that has it keeps it) and opens again when a dump prices it. New's check then lists it, and doesn't stop on it. Items on modules Nucleus ended or disabled are closed the same way (decision 12, no longer only proposed).
19. **Shades in neither the dump nor the store are retired** (PD, 7 Nov 2026: "1 yes"): the 128 V2 or v1 made up and the 271 from HomeLane's Core Finish Sheet that don't match the dump. Closed to new designs, not discontinued; an item using one takes the dump's shade a rule picks.
20. **A new family's default finishes are Nucleus's own shades** (PD, 7 Nov 2026: "2 yes"), not those V2's items use; this replaces decision 13.
21. **HomeLane's raw-material price list and the 744 item costs V2 worked out stay, for margins only** (PD, 7 Nov 2026: "3 margins only"). No price is made from them.
22. **A module is drawn at the thicknesses Nucleus cuts it from** (PD, 7 Nov 2026: "yes draw at Nucleus thicknesses"). Each row, and each section's internal set, at the thickness of the board Nucleus's bill cuts it from at that setting, and its fronts at their core's (16 mm where V2 drew 18); so its 3D, its drawings, its cut list and its drilling agree with the bill. V2's own cost of it (for margins) follows. The bill is still made from the module's own rows, so no price moves (engine `nucleusDrawn`).
23. **SpaceCraft with `?catalogue=v2` follows V2 fully** (PD, 7 Nov 2026, asked whether V2 mode should follow V2's closures: "Follow V2 fully"). A canvas unit V2 closed, withdrew or never held goes in no fresh design, matched or not; where V2 placed a family like it, the most like takes its place in fresh designs (HW-2S to HW-2S-S); V2's other placed families are the designer's to add. A saved design keeps what it has, at the prices it was quoted at. SpaceCraft without the parameter is unchanged. (`spacecraft.ts` `followV2`, SpaceCraft `js/hl_catalogue.js` `no_stand_in` and `offer_only`.)
24. **A store item's cost stays the HDS line's assumption until Valence gives buying prices** (PD, 7 Nov 2026, asked where the real buying prices of traded goods and loose furniture come from: "Keep the HDS assumption for now"). Its price less its HDS line's average margin (FY26-27 Apr-Sep), labelled assumed wherever a cost or margin shows. A modular module's cost is its inputs from Nucleus's bill; a traded piece's is its buying price times its quantity, once known. The store's transfer prices are not read.
25. **Cancellations count by a labelled model until real terms and data are shared** (PD, 7 Nov 2026: "Labelled model now"). A project's profit is its revenue less its cost; across projects, a cancelled one keeps what is not refunded and has spent the cost of the stage it reached. Each stage's share cancelled, payment, refund and cost spent is a stated assumption, shown as one, changed by a person; HomeLane's refund terms and real cancellations replace them when shared.

Decision 4 replaces PD's 50 mm grid of 28 Oct 2026 for modules taken from Nucleus: B1S is 300 to 600 mm wide at 1 mm, as Nucleus sells it. It takes effect for an item when its family is written into V2 (stage N3).

Later decisions (8 Nov 2026, from PD's catalogue management brief, `docs/catalogue-management.md`):

26. **An assumed cost is its list price times its HDS line's cost to MRP** (PD: "Yes, start with the three corrections"), not the list price less the line's margin on order value, which is after discount. This corrects decision 24's reading; the assumption itself stands until Valence gives buying prices.
27. **Sizes in 5 mm steps where applicable** (PD's brief: "All designs are basically baked in step jumps of 5mm where applicable"; "yes, move those to 5 mm too"). This replaces decision 4's 1 mm steps. **Except a unit whose sizes follow another part's** (PD: "certain models where there's a dependency, like sliding door groups. We can't do them in steps of 5 because of the door sizes and all"): on the axes its part sets, it keeps the sizes Nucleus gives it.
28. **A board with no rate at a thickness is priced from its nearest thickness, by the millimetre** (PD, 15 Nov 2026: "Nearest thickness"; rule `nx.price.near-thickness`, the layer's `general:near_thickness`). After the row's own core and the carcass board in any colour, the same board's rate at its nearest thickness Nucleus prices (the thicker on a tie) times the thickness asked over it, marked assumed on the bill. Price version pv-2026-11-14-1; change set #176 opened 78 items closed by decision 18 again. A board with no rate at any thickness still has none: the spice racks' 6.2 mm acrylic front and the shoe racks' 8 mm shelves (12 items) stay closed. Items closed for hardware Nucleus doesn't price (the Tyrox rail, the Arka brush strip, a handle board) or for a drawer front no Nucleus drawer system fits (the Gola and G profile drawer units) stay closed too (PD: "Keep closed, list it").
29. **A unit's own top in its shutter finish is drawn and priced** (PD, 15 Nov 2026: "the wooden tops are mostly calibrated and produced separately ... We need to keep that in mind"; rule `nx.price.own-top`, the layer's `general:own_top_priced`). A box Nucleus builds with no top (two sides, fronts, no top or ripper row: the HL Junior side tables HLJ-ST1DR and ALICE-ST, and its toy units) takes a top in its shutter finish as a TV unit over rippers does (geometry `openTopped`), and every such own top is priced as Nucleus prices a front: its core, face and under laminate by the sq ft over W x D and its band. Price version pv-2026-11-15-1: 111 units repriced.
30. **A vanity's granite top is priced from the HomeLane Store** (PD, 15 Nov 2026: "yes, price the vanity tops too"; rule `nx.price.vanity-top`, the layer's `general:vanity_top`). Nucleus prices no granite: the store's Black Granite 16-18 mm (HLS-SER-05-0484) and its installation without backsplash, single nosing, the basin's cut-out and polish (HLS-SER-06-2088), each by the sq ft over the unit's width and its depth with the top's 40 mm overhang, as store lines in the vanity's Nucleus bill. Price version pv-2026-11-15-2: 43 vanities repriced.

## The shape it changes

| | Nucleus | V2 |
|---|---|---|
| Markups | 285,681 rows a price version, copied whole for each of 23 versions | Bengaluru: 6,939 rows by module and product; other cities a factor each, with exceptions |
| A price rise | Every markup row rewritten | One change set |
| Shades | 6,952 rows | One record a shade; finish, thickness and brand are attributes; city availability a rule |
| Sizes | 511,110 listed sizes | A range and step a dimension, plus the listed sizes off it (HomeLane: 266,942 rows to 9,399) |
| DesignCafe | A full copy | The same families, with brand as a layer |
| Upkeep | About 100 publishes a month, by hand | Change sets, checked item by item, approved once, undone as one |
| Errors | Found when someone runs a report | Decided by a rule on every dump and every change |

## Ground rules

- **V2 only; v1 is untouched and Nucleus is only read.**
- **The dump never enters V2's store.** It is staged in `.data/nucleus/<dump>/staging.sqlite` (git ignores it), read only.
- **Credentials are never loaded** (rule `nx.secrets`). The dump holds logins, a server password, an API client secret, an ERP token and cookie, and FTP, SQL and S3 credentials. Those tables are not read past their columns, and any other column named like a secret is dropped.
- **Everything reaches V2 as change sets,** checked, approved by a person, published and undone like any other.
- **Evidence on every value:** the dump, its table and row, and the price version.
- **Code does the bulk; agents do what is left.** Claude sees only the rows no rule can decide.
- **Agents propose; people decide.**
- **A copy of V2's store first, then the real one after PD's review.**

## How errors become rules

- **Each kind of error has one rule:** what it detects, what it decides (map, merge, work out from other data, not sold here, hold, leave out, or pass to an agent) and why.
- **PD approves a rule once.** It then decides every case, today's and every later dump's.
- **Rules are data.** The set is in `packages/nucleus/src/rules.ts` with its numbers. Once PD has approved it, the numbers become rule rows in the price version: a person changes one on the Rules screen, and every case it reaches is decided again, as one change set.
- **Every record says which rule decided it,** in the stage's `decisions.sqlite`, so "why isn't this live?" always has an answer.
- **A case no rule decides goes to "no rule yet"** (`nx.none`): the signal to write a rule, never to fix the case by hand. Agents may draft a rule from that queue; PD approves it.

## The rules

| Rule | Detects | Decides |
|---|---|---|
| `nx.secrets` | Credentials in the dump | Never loaded |
| `nx.disabled` | A module disabled in Nucleus | Left out |
| `nx.ended` | Enabled but past its end date | Left out: the end date wins |
| `nx.brand` | Not a HomeLane module | Later (DesignCafe as a brand layer) |
| `nx.dup-name` | Two modules with one name | Merged: the one with a construction and a markup, edited last, is kept; the other is its alias |
| `nx.size.one` | Non-standard sizes allowed | Standard: the range at its step, plus every listed size |
| `nx.size.no-step` | Allowed, but no step | The step its listed sizes keep; with fewer than 3, the listed sizes only |
| `nx.size.range` | Allowed, but no usable range | The listed sizes only |
| `nx.size.step-range` | The step doesn't divide the range | The range ends at its last whole step |
| `nx.size.outside` | A listed size outside its range | Kept as a size of its own |
| `nx.size.compress` | Listed sizes that are a range at a step | Kept as the range and step |
| `nx.size.combos` | Listed sizes that aren't every combination | Only the combinations listed |
| `nx.size.none` | Nothing it can be built at | Left out |
| `nx.size.std-flag` | "Applicable to non-standard size", off on 80 of 82 finishes and every design | Every size kept for every finish; the flag's meaning is parked for the team |
| `nx.construction.empty` | A construction with no panels | A hardware kit if it has hardware; otherwise held |
| `nx.markup.missing` | No usable markup in the city | Held: not live there |
| `nx.markup.product` | A markup under a product not enabled for HomeLane | Later |
| `nx.markup.sentinel` | A markup of 999 | Not sold in that city |
| `nx.markup.high` | A markup above 10 | Held |
| `nx.markup.low` | A markup below 1 | Held |
| `nx.markup.by-product` | One module, different markups under different products | Kept: priced by module and product |
| `nx.markup.core` | Core markup differs from the finish markup | Held; where equal, one markup is kept |
| `nx.price.placeholder` | 999.99 and the like | Treated as no price |
| `nx.price.missing` | An enabled input with no price | Held if a HomeLane module uses it; left out if none does |
| `nx.shade.same` | One shade stored many times | Merged: same maker's code, or Nucleus's own link; a row without a code joins the one coded shade of its name, maker and finish. Two codes are two shades |
| `nx.shade.no-maker` | A shade with no maker | The Librarian |
| `nx.hardware.dummy` | Placeholder hardware | Left out |
| `nx.hardware.no-maker` | Hardware with no maker | The Librarian |
| `nx.city` | A Nucleus city | Bengaluru in; the others later |
| `nx.finish.map` | A Nucleus finish type | The V2 finish it is, by its name; thickness and side stay with its shades |
| `nx.finish.new` | A finish family V2 lacks | A new V2 finish: aluminium profile, jaali |
| `nx.finish.unknown` | A finish type no name rule reads | The Librarian |
| `nx.material.map` | A Nucleus core material | The V2 board it is, by its name; prelam marks it prelaminated |
| `nx.material.new` | A board V2 lacks | A new V2 board: commercial plywood, comply, MR plywood, rubber wood, WPC |
| `nx.material.none`, `nx.material.unknown` | A core material named "-", or none a rule reads | Left out; the Librarian |
| `nx.hardware.group` | A hardware kit | Later: its construction's list of parts (N4); its parts are the masters |
| `nx.hardware.make` | A hardware make V2 lacks | A new make |
| `nx.hardware.model` | A hardware part | A master under its make, by the maker's code |
| `nx.shade.match` | A Nucleus shade against V2 | V2's shade-card matcher: by HomeLane code, maker and number, or finish and name where the numbers agree or one side has none |
| `nx.shade.finish` | A shade whose finish type has no V2 finish | Held; left out where the finish type is disabled |
| `nx.shade.city` | A shade not sold in the first city | Later |
| `nx.base.city` | A base price | Every city's: the city is in the markup |
| `nx.base.board` | Board base prices | One rate a core material and thickness; a colour with its own price is its own row |
| `nx.base.series` | Finish base prices | One rate a Nucleus series (a finish's design and surface); a shade with its own price is its own row |
| `nx.base.edge-band` | Edge band base prices | One rate a thickness and width; exceptions as their own rows |
| `nx.base.hardware` | Hardware base prices | One rate a part, by its unit |
| `nx.base.too-low` | A part under ₹1 | Held: its unit looks wrong |
| `nx.base.same` | Two records, one key | One row where the price agrees, else the later is its own row |
| `nx.base.beside` | Nucleus's base prices and V2's costs | Keyed `nx.*`, beside V2's costs, never in place of them |
| `nx.family.known`, `nx.family.new` | A HomeLane module | Its V2 family: the one built from it (by Nucleus's id), or a new one coded by Nucleus's name |
| `nx.family.code` | A new family whose name V2 uses for another module | Coded with its Nucleus id |
| `nx.family.category` | A new family's V2 category | Where V2 put its products' other modules; else its room's, when one category holds 75% of 20 or more; else the Librarian |
| `nx.size.list` | Sizes listed off any one grid | V2's setting keeps what it has: it cannot hold a list yet |
| `nx.size.v2-variant` | V2's own variant of a module | Keeps the sizes it was made for |
| `lib.steps` (`size.own_steps`) | A library module's steps | Its own, module by module (PD, 6 Nov 2026); off, the 50 mm grid of 28 Oct |
| `nx.construction.rows` | A library module's construction | Built from Nucleus's own panel rows (carcass, back, shelves, frames); V2's standards still check it, and a module they find made worse keeps V2's construction |
| `nx.construction.symbol` | A "symbol" row | A shaped panel (a Gola side, an L corner's top), built from its full size |
| `nx.construction.drawer-box` | A drawer box | Its drawer system's, where the rows have no drawer panels |
| `nx.shadow.reference` | A shadow price | In a stated configuration: the B1S sample's, on the Latest version's prices (its front core the BWP 16 priced now) |
| `nx.shadow.thickness` | A panel its board has no rate for | Its own core where priced at that thickness, else the carcass board; in the carcass colour, else the board's lowest priced colour there; marked assumed |
| `nx.sap.class` | A V2 generic key (a dowel, the carcass board) | The SAP code of the part HomeLane's modules use most for it in Nucleus, or the reference configuration's |
| `nx.sap.default` | A module SAP mapping every module shares | Nucleus's unconfigured default: nothing taken |
| `nx.sap.hsn` | An HSN that is not 4, 6 or 8 digits | No HSN |
| `nx.city.factor`, `nx.city.exception` | Another city's markups | Its factor on Bengaluru's where within 1%; else its own row; not live until PD says |
| `nx.price.markup` | A module's markup under a product | Nucleus's in the city, where N0's markup rules keep it |
| `nx.price.product` | The product an item is priced under | The module's product whose modules V2 files in the item's category; else its top category's; else the one with the most modules. A placement may name another |
| `nx.price.core` | A carcass panel's core | Nucleus's panel core selection; else the row's own core or the carcass board at its thickness, in the carcass colour, else the board's lowest priced colour (assumed) |
| `nx.price.carcass` | A V2 carcass shade on a V2 board | The board's prelaminated core HomeLane offers most for cabinets (else its family's), in the shade's colour; a colour Nucleus doesn't make there priced as the board's base colour (assumed) |
| `nx.price.front-core` | A laminate front's core | A core Nucleus lists for the finish and HomeLane offers for shutters, on V2's board (else its family's), at the thickness that with both laminates comes nearest 18 mm |
| `nx.price.front-own-core` | A front in acrylic, membrane or PU | Made on the one core Nucleus lists for its finish; a raw core takes the inside laminate, one finished both sides none; a core at ₹0.01 is in the finish's price. Said to be not yet checked against a Nucleus quote |
| `nx.price.face` | A front's face | The V2 shade's Nucleus shade at its series' rate or its own; a V2 shade Nucleus doesn't make priced as its finish's common series (assumed) |
| `nx.price.back` | The laminate inside a front | The cabinet laminate of the carcass colour; else the cabinet series most are in (assumed) |
| `nx.price.front-band` | A front's edge band | The shade's own band of a width that fits the shutter; else the core's |
| `nx.price.hinge` | A hinged front's hinges | The item's own hinge at Nucleus's base for the same part; else the B1S sample's; counted by V2's hinge rule, 5 screws a hinge |
| `nx.price.handle` | A front's handle | A bar is the B1S sample's handle; a kind Nucleus prices none of keeps V2's own price; 2 screws a handle |
| `nx.price.leg` | A floor unit's legs | The product's leg nearest the plinth's height; else the B1S sample's |
| `nx.price.kit` | A module's hardware kit | Its construction's kit and its front combination's parts; placeholders left out, except a ₹0.01 drawer runner, priced as the dump prices it (decision 15) |
| `nx.price.drawer` | A drawer front's drawer system | Where the module offers drawer systems: the one of the item's runner make that fits the front and the unit's depth, else the one HomeLane's modules offer most; its parts and its bottom and back |
| `nx.price.extra` | A rate New lacks | A row of its own at Nucleus's base price |
| `nx.price.round` | Rounding | Each panel and hardware line to the paisa, the module to the paisa |
| `nx.price.floor` | Nucleus's price under the margin floor | Nucleus's price stands; the margin is shown (decision 7) |
| `nx.price.gst` | GST | Nucleus's number as it is; one switch in the layer adds GST on top (parked for the team) |
| `nx.price.alias`, `nx.price.gone` | An item on a merged twin, or on a module Nucleus no longer sells | The kept twin's markups; no price, saying so, and closed to new designs (decisions 14, 18) |
| `nx.price.none` | A setting no rule prices by Nucleus | No price, saying why (a part with no price, a finish no rule prices yet); an item with none at its own setting is closed (decisions 14, 18) |
| `nx.family.rebase` | A V2 library item's module | The dump's: definition, rows, kit, drawer systems, product; built as Nucleus builds it |
| `nx.family.variant` | V2 items on one Nucleus module | Fold into the one carrying the module's code (decision 10) |
| `nx.family.gone` | A V2 item on a module Nucleus ended or disabled | Closed to new designs, with the items New can't price, in one change set an approver publishes (decisions 12, 18) |
| `nx.family.template` | What Nucleus doesn't name for a new family | Hardware and slots of the V2 library item it most resembles in its category (decision 13); its default shades by `nx.family.default-shade` |
| `nx.family.default-shade` | A new family's default shades | Its front's: the template's where Nucleus offers the module that shade in Bengaluru, else the shade Nucleus offers it in that finish nearest in colour, else in any finish its front offers; its carcass's: the board's own colour in Nucleus where the template's isn't one Nucleus makes (decision 20) |
| `nx.shade.keep` | A live V2 shade HomeLane's catalogue has | Kept: the crosswalk matches it to a Nucleus shade; a prelam shade named as a colour Nucleus makes a prelaminated core in; of a finish Nucleus makes with no shades of its own (Mirror), the one items use; a HomeLane Store item's own |
| `nx.shade.retire` | A live V2 shade in neither the dump nor the store | Closed to new designs, not discontinued (decision 19): unused ones as one masters set, one an item uses as a retire set with its replacement |
| `nx.shade.replace` | A retired shade's replacement | Of its finish's kept shades, the dump's first: one sharing a word of its name, then the nearest in colour, then the one more items use; none kept: it stays live, for the team |
| `nx.close` (with the rule that priced it out) | An item New can't price (`nx.price.core`, `nx.price.drawer`, `nx.price.kit`, `nx.price.gone`, `nx.family.drawn`, `store.price`...) | Closed to new designs in the same change, with its rule (decision 18); New's check lists it, not a stop; opened again when a dump prices it |
| `nx.family.finishes` | A new family's front finishes | Those Nucleus offers the module, with its default's |
| `nx.family.default-size`, `nx.family.size-setting` | A new family's sizes | Its range at its step; its default the size Nucleus lists most; sizes listed alone, from least to most at their gaps' common divisor |
| `nx.family.v2-code` | A new family's code | As V2 codes a family: a size in it taken out (TOL1FS2RS-UPTO-600MM-S is TOL1FS2RS-S), a code under three characters ending -UNIT (OB-UNIT) |
| `nx.family.drawn` | A module with no panel rows of its own (end panels, fillers, baskets), or rows that draw none at its own size | Held: V2 draws and checks a unit by its panels, and Nucleus's bill prices it by them |
| `nx.family.sized` | Nucleus modules that differ only by a size in their code (the jaali panels) | One family coded without the size (one code per family), every size each lists |
| `nx.internals.section` | A wardrobe's sections | The sections its own rows name, each as wide as its rows' span; one Mid section where they name none |
| `nx.internals.default` | A section's own internal set | Of the Regular sets Nucleus offers that fit the section at the module's own size, every part priced: the plainest (fewest panels, then fewest parts) |
| `nx.internals.options` | A wardrobe's other internal sets | Every enabled set Nucleus offers each of its sections, listed to choose from |
| `nucleus.as_built` (rule number) | A construction standard's finding on a module built from Nucleus's rows | A warning, listed for the Category team, not a stop (decision 11); 0 makes the standards stop it again |
| `nx.price.placeholder-runner` | A drawer runner Nucleus keeps at ₹0.01 | Priced as the dump prices it, said so (decision 15) |
| `store.price` | A HomeLane Store item (HLS-<the store's SKU>) | The store's own selling price, read from its public pages (homelanestore.com GraphQL: selling price and MRP only, never vendor prices), a rate row `store.<code>` in New; one the store doesn't list has no price and is withdrawn (decisions 14, 16) |
| `nx.none` | Anything no rule decides | Waits for a rule |

## Pricing

- **Nucleus's formula** (the KT documents, checked on a 7-panel sample): a panel is (core + top laminate + bottom laminate base price) × markup × area, plus edge band, plus process fee. Hardware sells at its base price. Base price is "what we pay suppliers"; the markup carries labour, factory, logistics, install and margin.
- **V2 matches it:** Nucleus's base prices come into V2 as rate rows keyed `nx.*` (N2), beside V2's own costs; the markup is kept by module and product; the engine prices a configuration as Nucleus does. The shadow price (Nucleus's formula on the staged inputs) is the test.
- **A base price is not HomeLane's cost.** The KT documents call it "what we pay suppliers", but HomeLane's own price list buys the same hardware and edge band for a fraction of it (phase 2: 2.5 to 17.6 times). So V2's costs stay HomeLane's (for margins) and Nucleus's base prices sit beside them (for selling prices).
- **SpaceCraft has to say which product a module is placed as** (a kitchen base unit or a utility one), since the price depends on it.
- **Nucleus's price wins** where it falls under V2's margin floor (PD, 6 Nov 2026).
- **How V2 holds it (N9):**
  - Nucleus's markups and the rules that turn a V2 setting into its cores, laminates and parts are policy rows of their own layer (`nucleus`) in the price version.
  - A module carries its rows, kit, drawer systems and product.
  - The engine's `nucleusChoice` and `nucleusBill` make the bill; its markup class is `nx.m<module>.p<product>`.
  - Its cost stays V2's own costing, so the margin shows.
  - A consumer with no costs gets the layer without its markups and the same price from selling rates.

## Stages, each with the test that ends it

| | Stage | Ends when | State |
|---|---|---|---|
| N0 | Staging and the rule set | A dump stages in one command; credentials absent; the same dump stages and decides the same twice; the rules' counts reviewed by PD | Built 6 Nov 2026 (`nucleus/RESULTS.md`); counts wait for PD |
| N1 | Masters: cities, boards, finishes, shades, hardware | Every enabled master matched, new, left out or held, none unexplained; PD has reviewed the shade merges | Built 6 Nov 2026 on a copy: none unexplained, 132 new masters as one change set (tried, published and undone); waits for PD's review of the shade merges, then the set on V2's own store |
| N2 | Base prices into New | Every priced thing HomeLane's modules use has a rate, Nucleus as evidence; the change against Latest reviewed | Built 6 Nov 2026 on a copy: 2,343 priced things as 565 rows, into New as one change, no item price moves, undone as one; waits for PD's review |
| N3 | Families and sizes, HomeLane first, DesignCafe folded in | Each module in maps to one family and its sizing, or is left out with a reason | Built 6 Nov 2026 on a copy: 139 in V2, 2,136 new, 207 held, each by rule; specs drafted (151 of 153 agree with V2's); 100 families' sizes as one change set (99 pass or no worse); waits for PD's review |
| N4 | Construction parity, the 176 shared modules first | V2's panels equal Nucleus's at the least, largest and a typical size, within 1 mm | Built 6 Nov 2026 on a copy: constructions as data; exact 136 of 160 and 2,061 of 2,152; V2's 176 items given their rows as one change set (144 go, 30 kept by V2's standards); waits for PD's review |
| N5 | Shadow prices, Bengaluru, by module and product | V2's price equals Nucleus's for every module and product in Bengaluru, or the gap has its rule | Shadow prices built 6 Nov 2026 (the sample to the paisa; 5,100 of 5,556 pairs in full); V2 prices by them from N9 |
| N6 | SAP | Every family and part Nucleus maps carries its codes; gaps listed | Built 6 Nov 2026: 1,429 codes; coded SAP lines 1,122 of 1,765 (from 223); module mappings are Nucleus's default |
| N7 | Another city | The city factor rule; its exceptions decided by rule | Built 6 Nov 2026: 32 cities' factors (67% within 1%), the rest as rows; not live |
| N8 | Watch | A second dump (or a planted edit) gives exactly the expected proposals | Built 6 Nov 2026: tested on a planted dump; waits for the next real one |
| N11 | Wardrobe internals | Each wardrobe priced and built with an internal set per section, from Nucleus's own sets, the others listed to choose from | Built 6 Nov 2026 on a copy, in the end-to-end run of 7 Nov; choosing another set on a design is next |
| N10 | One catalogue for modular | V2's library items rebuilt on the dump, variants folded, the ones Nucleus ended closed, every new HomeLane family in as change sets, all priced by Nucleus | Run end to end on a copy 7 Nov 2026 (`nucleus/RESULTS.md`): 176 rebased, 16 folded, 1,843 of 1,880 new families in (with the fixes, 1,824 ready and 72 held on V2's own store), 304 withdrawn, 451 store prices; with decisions 18 to 21, 173 items closed, 383 shades retired, New's check passes and New published on the copy; run on V2's own store 7 Nov 2026 (PD: "run the ingest on the real store"): 176 rebased, 16 folded, 1,820 new families, 304 withdrawn, 451 store prices, New published as `pv-2026-11-07-1` |
| N12 | Closed, retired, Nucleus's own shades (decisions 18 to 21) | Items New can't price closed with their rule; shades in neither the dump nor the store retired; new families on Nucleus's own default shades; costs for margins only | Built 7 Nov 2026, tried on the copy (`nucleus/RESULTS.md`); `npm run nucleus:catalogue -- --close`, `npm run nucleus:shades`; run on V2's own store 7 Nov 2026: 126 closed by rule, 383 shades retired (6 with their replacements), New's check passes |
| N9 | V2 prices by Nucleus's bill | The B1S sample to the paisa through V2's own bill; every library item priced by Nucleus at its defaults, or the rule that says why not; New's check passes | Built 6 Nov 2026 on a copy: the sample to the paisa; 122 of 176 items by Nucleus (most under V2's own), the rest each with its rule; New's check passes; waits for PD's review |

## Parked for the team

- **The dump carries credentials:** a server password, an API client secret, an ERP token and cookie, and FTP, SQL and S3 credentials. Whoever made it should know; if they are live, they should be changed.
- What "applicable to non-standard size" means on finishes and designs.
- A few real Nucleus quotes or BOQs, to confirm the shadow price (they also unblock phase 6's 20 orders).
- The unit of each base price where the schema doesn't say.
- **Whether Nucleus's module price carries GST.** Its documents never say. V2 takes the number as it is; one switch adds GST on top.
- **Placeholder runners.** Nucleus prices the Tele and Quadro drawer runners at ₹0.01 in many drawer units and links no drawer system to them, so its own quotes for those units carry nothing for their drawers.
- **Knobs.** Nucleus prices no knob for HomeLane.
- **Modules with no panel rows:** end panels, curved end panels, fillers and top panels. How does Nucleus price them?
- **Core rates the dump lacks** at any thickness: the 6.2 mm acrylic front of the spice racks (SR450W to SR1200W, DW-SR450W to DW-SR1200W) and the 8 mm shelves of the shoe racks (SR1FD1BD, SR2FD1BD, SR3FD1BD, SR2FD1TD), 12 items closed. Cores Nucleus prices at another thickness are priced from their nearest (decision 28, 15 Nov 2026: 78 items opened).
- **The skirtings' least plinth** (Nucleus gives no skirt height), and prices for the Tyrox wardrobe rail (30x15, 3660 mm, chrome: the HL Junior wardrobes ALICE-W2S, DEXTER-WO3S, MANDY-W1ED2S, MIKE-W4SS), the Arka brush sealing strip (FINSW-2DR, FINSW-3DR), the handle board (HANDLE-BOARD), and drawer systems for the Gola and G profile drawer fronts at 100 to 612 mm in a 560 mm deep unit (GOLA-F-H3DR, GOLA-F-H3DR-V1, GOLA-GLASS-OB-WB-1TD, GOLA-GLASS-F-OB-WB-1TD, GP-DW-B1DR1IT, GP-H4DR, GP-DW-B2DR-NBB). Each stays closed until Nucleus prices it (PD, 15 Nov 2026).
