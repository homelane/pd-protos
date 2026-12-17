# Nucleus ingest: results by stage

*6 and 7 Nov 2026. Nucleus's preprod dumps of 6 Nov 2026 (config and prices, as PD shared them in Protos's root). N0 staged them and ran the first rule set; N1 crosswalked the masters HomeLane's modules use and tried the change set of new ones on a copy of V2's store. N2 turned Nucleus's base prices for them into rate rows and tried them in New on a copy. N3 made HomeLane's modules V2 families with their one sizing, and tried the size change on V2's own families on a copy. N4 made each module's construction data: V2 builds its carcass from Nucleus's own panel rows. N5 rebuilt Nucleus's own selling price for every HomeLane family under each product in Bengaluru; N6 brought in the SAP codes; N7 worked out the other cities' factors; N8 is the watch on the next dump; N9 has V2 price its library modules by Nucleus's bill; N10 makes every HomeLane module a V2 family and withdraws V2's own designs; N11 gives wardrobes Nucleus's internal sets; the store's own prices price everything else. The plan and PD's decisions are in `docs/nucleus-ingest.md`. Run them again with `npm run nucleus:stage`, `npm run nucleus:rules`, then `npm run nucleus:masters`, `npm run nucleus:costs`, `npm run nucleus:families`, `npm run nucleus:construction`, `npm run nucleus:shadow`, `npm run nucleus:sap`, `npm run nucleus:cities`, `npm run nucleus:watch`, `npm run nucleus:pricing`, `npm run hlstore:prices` and `npm run nucleus:catalogue`.*

# On V2's own store: the ingest run (7 Nov 2026)

PD, 7 Nov 2026: "run the ingest on the real store", after reviewing the copy. Backed up first (`.data/backups/store-before-ingest-2026-11-07`). Run in the copy's order (`nucleus/work/real.sh`, git-ignored; its log `real.log`), 09:25 to 10:32. Each change set approved and published as **PD via Claude** (`--real --as`), the reason PD's words; the sets were made by Nucleus ingest (Claude), so four eyes held.

| Step | What | Result |
|---|---|---|
| 1. PD's waiting sets | #1, N1's masters; #2, N3's sizes | 132 masters live; 99 of 100 sizings (BLC2S fails its check, left out) |
| 2. N9's layer | Into New, `pv-2026-11-07-1` | 7,163 Nucleus rows, 81 rates New lacked |
| 3. The store's prices | Read again from homelanestore.com (public selling prices only) | 451 into New |
| 4. Library rebased | Set #3, then the variants folded | 176 rebased (166 pass, 10 no worse); 16 of 16 variants folded; 99 warnings on 64 items for the Category team |
| 5. New families | Sets #4 to #16, by subcategory, with Nucleus's own default shades | 1,820 live; 4 skirtings left out (they build wrong with a plinth of 0) |
| 6. V2's own designs | Set #17 | 304 withdrawn, kept in V2's history |
| 7. Items New can't price | Set #18, each with its rule (decision 18) | 126 closed: 90 `nx.price.core`, 18 `nx.price.gone`, 8 `nx.price.kit`, 7 `nx.price.drawer`, 2 `nx.family.drawn`, 1 `nx.price.handle` |
| 8. Shades (decisions 19, 20) | Sets #19 to #25 | 469 kept, 383 retired: 6 used ones with their replacements (28 items), 377 closed as one set; no new family needed another default |
| 9. Anything newly unpriced | New's check again | None |
| 10. New's check | Every item against Latest | Passes: 2,431 items, none loses its price, every selling price agrees; most prices down |
| 11. New published | As PD via Claude | `pv-2026-11-07-1` is Latest |

**V2's own store now:** 2,431 live items: 1,980 Nucleus modules (1,854 open and all priced by Nucleus's bill, 126 closed by rule) and 451 HomeLane Store items at the store's price; none of V2's own designs. Against HomeLane's own costs (margins only): 586 of Nucleus's prices and 449 of the store's under the margin floor.

**For the Category team:** 1,996 of the 2,000 items the N10 sets carried went in (the 4 skirtings stopped). V2's standards find 1,978 warnings on 961 of them, as Nucleus builds them (`catalogue-faults.csv` beside the stage): 431 \`std.board-choice\`, 415 \`std.worktop-height\`, 380 \`std.wet-zone\`, 197 \`mc.fronts-inside\`, 174 \`mc.blind-panel\`, 122 \`mc.drawer-space\`, 79 \`std.shelf-span\`, 66 \`kb.blind-door-450\`, 60 \`std.system32\`, 43 \`std.door-width\`. Warnings, not stops (decision 11).

**Against the copy:** the same steps and the same results, but 47 fewer items: modules with no panel rows, which `nx.family.drawn` now holds as families are made (the copy made them, then closed them), so 126 closed, not 173.

# PD's decisions 18 to 21: closed, retired and Nucleus's own shades (built 7 Nov 2026, on a copy; run on V2's own store 7 Nov 2026, above)

PD, 7 Nov 2026: "close them, 1 yes 2 yes 3 margins only". `npm run nucleus:catalogue -- --close`, `npm run nucleus:shades`; the stage's `shades.csv` and `shades.md`.

**On the copy of the run end to end, after it:**

| Step | What | Result |
|---|---|---|
| 1. Defaults (decision 20) | Every new family's default shades as Nucleus offers its module in Bengaluru, from its template's each time | 1,867 new families: 399 changed in one set, all pass; 111 more on a second pass once the rule's tie-break was fixed (below) |
| 2. Shades used by items (decision 19) | Each a retire set with its replacement | 6 sets, 28 items, all pass: Frosty White 100 to Frosty White (12), Walnut to Graphite Walnut (8), Chalk Board to Chalk Grey (5), Blonde Wood to Reserve Wood, Olive to Straight Pine, Sand to Creamy Brown |
| 3. Shades used by none | One masters set closing them | 377 closed |
| 4. Items New can't price (decision 18) | One close set, each with its rule | 153 closed: 90 \`nx.price.core\`, 29 \`nx.family.drawn\`, 18 \`nx.price.gone\`, 8 \`nx.price.kit\`, 7 \`nx.price.drawer\`, 1 \`nx.price.handle\`; then 20 more \`nx.family.drawn\` (end panels that went in after the first check) |
| 5. New's check | Every item against Latest | Passes: 2,478 items, none loses its price, 173 closed and listed with why, every selling price agrees; most prices down |
| 6. New published | As a test approver | Published; SpaceCraft's feed marks the 173 closed |

**Shades, 852 live on the copy:** 469 kept (248 the dump's, by the crosswalk; 205 the store's; 15 colours Nucleus makes a prelaminated core in, Frosty White among them; Plain Mirror, the one items use of a finish Nucleus makes with no shades). 383 retired: 319 from the Core Finish Sheet but not in the dump, 62 from homelane.com pages, 2 from indiamart. Closed, not discontinued: a design that has one keeps it.

**What the rules settled on the way:**
- **Board colours are the dump's too.** Frosty White, the carcass on almost every module, isn't a Nucleus laminate shade but a colour Nucleus makes its prelaminated boards in; kept by rule.
- **A replacement comes from the dump first.** The first pass replaced Sand with a store sofa's laminate; now the store's shades stand in only where the dump has none of that finish.
- **A name before a colour.** Walnut has a swatch; the dump's walnuts don't. It goes to a shade sharing a word of its name.
- **The dump's shades mostly have no swatch colour,** so "nearest in colour" fell back to code order on the first pass. The tie-break is now the shade Nucleus offers the most modules (Caribe, 2,590 modules), and a front's default is never a white unless its template's was.
- **Two V2 shades named Frosty White** on prelam: the carcass rule now takes the one most items use. The other is a twin for the team.
- **A check is fresh for New's own rows, not for items that went live since.** The closing step trusted the first run's check and missed 20 end panels added after it; it now checks New every time.

**Found, for next:** SpaceCraft's feed sends 130 of V2's items; 1,867 new families wait for a place on its canvas (the feed asks which live unit each was made from, and they were made from the dump). The Configurator and Drawings show them meanwhile.

**On V2's own store** (the plan, read only): the 1,824 new families take Nucleus's own default shades as they go in; the 19 items on ended or disabled modules are closed with the items New can't price. The shades step runs there after the new families publish.

# N10, N11 and the store: one catalogue, end to end (built 6 and 7 Nov 2026, on a copy; run on V2's own store 7 Nov 2026)

PD, 6 Nov 2026: all of V2's modular furniture from the dump (decision 9), every price from HomeLane's own catalogue (decision 14), V2's own designs withdrawn (decision 16). `npm run nucleus:catalogue`, `npm run hlstore:prices`; the stage's `n10.md`, `catalogue-*.csv` and `pricing-v2.csv`, and `.data/hlstore/`.

**The run, on a fresh copy of V2's store, in the order V2's own store would take it** (7 Nov 2026, 2 h 20 min):

| Step | What went in | Result |
|---|---|---|
| 1. The two sets waiting for PD | #1, 132 new masters; #2, 100 families' sizes | Published as a test approver: 132; 99 (BLC2S's check fails, left out) |
| 2. N9's Nucleus layer | Policy rows of layer `nucleus` and the rates New lacked | 7,163 rows and 81 rates into New |
| 3. The store's prices | V2's 496 store items, looked up on homelanestore.com | 451 priced at the store's selling price (354 sell under their MRP; 120 found only by the store's search); 45 the store no longer lists |
| 4. Rebase and fold | V2's 176 library items rebuilt on the dump | 166 pass, 10 no worse, all published; 16 variants folded into 14 families |
| 5. New families | Every other HomeLane module, as change sets by V2 category | 1,843 of 1,880 in; 37 stopped (below) |
| 6. Withdraw | V2's own designs in neither the dump nor the store, and the 45 store items | 304 withdrawn; 17 items on modules Nucleus ended or disabled, as change set #18 for the Category team (not published) |
| 7. Prices at each item's defaults | Every library item, by Nucleus's bill | 1,956 of 2,003; most under V2's own price on Latest |
| 8. New's check against Latest | Every item | Does not pass: 153 items lose their price (below) |

**The 37 stopped, and the rules that settle them:**
- **21 sizes listed off a grid** (end panels 18, 19 and 25 mm thick): the step was the smallest gap, so 25 was never reached. `nx.family.size-setting` now steps a list by its gaps' common divisor.
- **4 codes V2 would not take:** OB and CT need -UNIT, and two tall units carried a size (TOL1FS2RS-UPTO-600MM-S). `nx.family.v2-code`: a new family is coded as V2 codes a family (OB-UNIT, TOL1FS2RS-S).
- **8 Cubo glass baskets** with no panel rows in Nucleus. `nx.family.drawn`: a module with no panel rows of its own is held.
- **4 skirtings:** V2 offers them a plinth from 0 mm, where they build nothing, and Nucleus gives no skirt height to set it from. For the Category team.
- **Tried again on the copy:** 24 more went in; only the 4 skirtings still stop.

**With the fixes, on V2's own store** (the plan, read only): 1,824 new families ready, no two with one code. 72 held: 56 by `nx.family.drawn` and 16 whose code a V2 item already carries. The 56 are end panels, curved end panels (left and right), fillers, top panels, the Cubo baskets and two inset sliding semi-modular units. Nucleus gives none of them panel rows, so neither V2 nor Nucleus's bill can draw or price them from the dump.

**153 items lose their price in New** (decision 14: no fallback to V2's own price), each with the rule that says why:
- **29 with no construction rows:** new families that went in before `nx.family.drawn` held them. On V2's own store they are held.
- **90 with no core rate for their own core at their thickness:** 39 at 25 mm, 25 at 16 mm, 8 each at 32 and 6.2 mm, 4 at 8 mm, 3 at 5.5 mm, 2 at 44 mm, 1 at 12 mm. The dump prices those thicknesses for other cores only.
- **18 on modules Nucleus ended, disabled or keeps for DesignCafe:** proposed for closing (decision 12).
- **9 with a part Nucleus doesn't price:** the Tyrox wardrobe rail (4 wardrobes), the Arka brush sealing strip (4 sliding units), a handle board prototype (1).
- **7 with no Nucleus drawer system** that fits their drawer front (the Gola and G-profile drawer units).

New's check stops a publish while any item loses its price, so New cannot be published as it stands. That is PD's decision (below).

**How prices move** (New against Latest, every item at its defaults): most go down, modular furniture more than the store's furniture and appliances. 606 library items fall under V2's margin floor on HomeLane's own costs and keep Nucleus's price (decision 7).

**Faults V2's standards find in what Nucleus builds** (warnings, decision 11; `catalogue-faults.csv`): 2,102 on 1,014 items, most of them:
- 431 board choice;
- 415 worktop height;
- 380 wet zone (a vanity or sink carcass in BWR, not BWP);
- 197 fronts inside the carcass;
- 174 blind panel;
- 124 size steps;
- 122 drawer space.

**N11, wardrobe internals:** each wardrobe takes one of Nucleus's internal sets per section (Left, Mid, Right from its own rows; one Mid where they name none). The default is the plainest Regular set that fits at its own size with every part priced; every other set it is offered is listed to choose from. Rules `nx.internals.section`, `default`, `options`.

**The store's prices** (`hlstore/scripts/prices.ts`): each store item is looked up on the store's public GraphQL, its selling price and MRP only, never vendor prices. The selling price goes in as a rate row `store.<code>` in New, and the source keeps the MRP and the page.

**Decided by PD, 7 Nov 2026 (decision 18):** close them to new designs in the same change, each with its rule. Done on the copy (above).

**Parked for the team:**
- How Nucleus prices end panels, fillers and curved end panels, which have no panel rows.
- The core rates the dump lacks at 25, 16, 32 and 6.2 mm, among others.
- The skirtings' least plinth.
- Prices for the Tyrox rail, the Arka strip, and drawer systems for the Gola units.

# N9: priced as Nucleus prices it (built 6 Nov 2026, on a copy; waits for PD's review)

PD, 6 Nov 2026: "use each item's defaults, build the Nucleus pricing". `npm run nucleus:pricing`; the stage's `n9.md`, `pricing-*.csv` and `pricing-layer.json`.

**How V2 prices a library module now** (`packages/engine/src/nucleusPrice.ts`):
- **When:** the price version holds a Nucleus layer and the item carries Nucleus's construction rows. Otherwise, since decision 14 (6 Nov 2026), no price, saying why. Below, "V2's own price" is how N9 first ran.
- **The bill:** Nucleus's own, for the configuration chosen, and the item's own defaults until something is chosen:
  - each panel's core as Nucleus picks it;
  - a laminate front's core, face laminate and the cabinet laminate inside it;
  - edge bands;
  - the module's kit;
  - hinges, handle and legs;
  - a drawer system behind each drawer front, where the module offers them.
- **The markup:** the module's markup under the product it is placed as. Each item has a product by rule; a setting (SpaceCraft's placement) may name another.
- **Rounding:** each panel and hardware line to the paisa, as Nucleus does.
- **Cost and margin:** the cost stays V2's own costing, so the margin shows. Nucleus's price stands under the floor (PD's decision 7).
- **No costs in hand:** a consumer pricing by selling rates gets the same price. It gets the layer's rules without its markups (`nucleusShape`), and the markups come in the selling rates.
- **Proof:** the B1S sample comes to Nucleus's own total to the paisa through V2's bill, and the same from selling rates alone.

**The layer** (policy rows of layer `nucleus`, one per entry; changed in New as a cost is, in bulk with `POST /api/policy/bulk`, undone as one):

| | Rows |
|---|---|
| Markups by module and product, Bengaluru | 5,733 |
| V2 shades with a Nucleus face | 225 |
| Drawer systems | 53 |
| Twins priced as the kept one | 27 (3 under V2's items) |
| Modules V2's items use that Nucleus no longer sells | 18 (20 items) |
| All rows, with core selection, boards, bands, parts, fronts and the rest | 7,126 |

**58 rates New lacked** go in as one bulk change: the inside laminates (Laminate Cabinet series), the bar handle, the legs, the Hettich Onsys hinge V2's items name (priced in Nucleus), and the parts with no V2 master yet.

**V2's 176 library items, on a copy:**
- **Change sets:** each item's rows (with the core a row names), kit, drawer systems and product.
- **V2's construction kept:** 30 items, where the rows would make V2's standards worse. Their rows still price them.
- **Priced by Nucleus's bill at their defaults:** 122. Nucleus's price is mostly under V2's own on Latest, some over.
- **Under the floor:** 34 fall under V2's margin floor on HomeLane's own costs and keep Nucleus's price, B1S-S for one. The margin takes GST out of Nucleus's price, as if GST were in it. See GST below.
- **New's check passes:** 122 item prices move, none loses its price, and selling rates agree on every one.
- **V2's own price, and why:**
  - 20 drawer units whose runners Nucleus keeps as ₹0.01 placeholders, with no drawer system linked;
  - 19 on modules Nucleus ended (4 Mar 2025) or disabled, and 1 kept for DesignCafe;
  - 4 fluted glass fronts and 3 shelves with no core rate at their thickness;
  - 3 with a brush sealing strip Nucleus doesn't price;
  - 2 with frames with no core rate;
  - 2 with no Nucleus rows.

**Rules N9 adds** (each decides every case it reaches):
- `nx.price.markup`, `product`, `core`, `carcass`, `front-core`, `face`, `back`, `front-band`, `hinge`, `handle`, `leg`, `kit`, `drawer`, `extra`, `round`, `floor`, `gst`, `alias`, `gone`, `none`.
- Each rule's wording is in `packages/nucleus/src/pricing.ts` and in `n9.md`. The ones that move prices most:
  - **Product:** the module's product whose modules V2 files in the item's category; else its top category's; else the one with the most modules.
  - **Carcass:** a V2 shade Nucleus doesn't make on the board is priced as the board's base colour (Frosty White on BWR ply).
  - **Front core:** BWP Ply-RT 16 mm behind a laminate front on V2's BWR plywood, between two 1 mm laminates.
  - **Face:** V2's own generic shades (Sand, Olive and the like) at Nucleus's Solid Suede laminate's rate a sq ft.
  - **Hinge:** the item's own (Hettich Onsys), else the sample's Tyrox; 5 screws a hinge.
  - **Drawer:** the system of the item's own runner make that fits the front. V2's drawer items name Hettich runners, so they take Hettich's Avantech, at Nucleus base several times the price of Tyrox's Slimbox for the pot-and-pan size.

**Found on the way:**
- **Tele and Quadro runners at ₹0.01:** Nucleus prices them as placeholders in 20 of V2's drawer units, whose modules link no drawer system. Nucleus's own quote for those units carries nothing for their drawer hardware.
- **A schema bug, fixed:** V2 rebuilds its policy-layer check on every open, and two older copies of the list lacked the new layer, so a store holding Nucleus rows would not open again. Now tested.

**Parked for the team:**
- **GST:** Nucleus's documents never mention it. V2 takes Nucleus's number as it is; one switch in the layer (`general:gst_on_top`) adds GST on top.
- **Knobs:** no HomeLane knob is priced in Nucleus, so a knob keeps V2's own price.

# N5 to N8 (built 6 Nov 2026; N5's prices wait for PD)

## N5: shadow prices

- **Nucleus's own bill, rebuilt from the dump, reproduces its B1S sample to the paisa:** at the sample's rates, its panels with their band and its hardware each to the paisa. Its panels from the construction rows, each core as Nucleus picks it (`panelcoreselection`, newest rule first: the back's 7.3 mm board), the band round each panel, the kit's parts, the legs, the hinges (V2's count; Nucleus's rule is lost from its documents) with five screws each, the handle with two; the panels times the module's markup under the product, rounded once a panel.
- **Every HomeLane family under each HomeLane product in Bengaluru, at its typical size, in the reference configuration** (the sample's: Prelam BWR Ply 18 Frosty White carcass, a laminate front on BWP 16, the sample's handle, hinges and legs, on October 2026's prices; the sample's front core has no price now, so the BWP 16 one that has, `nx.shadow.reference`): 5,100 of 5,556 pairs price in full; 456 have a 16 or 44 mm panel whose rows name no board and the carcass board has no rate at (held, listed in `shadow.csv`).
- **Against V2's own prices at V2's default size (144 families):** Nucleus's is mostly below V2's, some above. Part of it is the finish: V2's price is at its own default finishes, Nucleus's at the laminate reference. **On HomeLane's own costs, 26 of them would sell under the margin floor at Nucleus's price** (B2DR-430D-S for one).
- **Not done yet:** V2 pricing by Nucleus's bill (its engine already prices a Nucleus bill exactly, phase 1). PD decided Nucleus's price wins over the margin floor (6 Nov 2026).
- **Proposed on V2's own store, 6 Nov 2026, for PD:** change set #1 (N1's 132 masters, all pass), New `pv-2026-11-06-1` (N2's 565 rates, no price moves), change set #2 (N3's sizes, 99 of 100 go). N4's rows follow once #2 is published (they change the same items).

## N6: SAP

- **1,429 SAP material codes** from the dump (619 hardware, 445 edge bands, 217 handles, 144 boards, 4 legs) in `.data/nucleus/erp-codes.json`, which V2's factory SAP lines and its Nucleus lookup now read (the older hardware list in HLCatalog stands in only when it is absent). 69 of the 109 hardware parts HomeLane's modules use have one.
- **V2's generic keys take the code of the part Nucleus uses for them** (`nx.sap.class`): a minifix its cam, socket and dowel; a dowel Hepo's 8 x 40; the carcass board Prelam BWR Ply 18 Frosty White; and eight more.
- **Coded SAP lines across V2's Nucleus modules: 1,122 of 1,765, from 223.**
- **Nucleus's module SAP mappings are all its unconfigured default:** HSN "100", purchasing group ZFG, MRP type ND, item category ERLA on all 5,037; its HSN table is empty in the dump. Nothing is taken from them (`nx.sap.default`): a module's HSN stays the ERP mapper's.

## N7: the other cities

- **32 cities against Bengaluru:** most of their markups follow their city's one factor within 1%; the others are kept as their own rows so the price stays Nucleus's (`nx.city.factor`, `nx.city.exception`); 999 is "not sold there". In `city-factors.json`. **Nothing is live but Bengaluru;** a city goes live when PD says.

## N8: the watch

- **`npm run nucleus:watch` compares the newest stage with the one before** and lists each change with the stage that would propose it: a module's fate (N3), a markup in the city (N5), a base price (N2), a new part or shade (N1).
- **Tested on a planted second dump:** a module disabled, a hinge's price, B1S's markup and a new shade, and exactly those four came back. Planting the markup in the finish table alone was caught too: the core markup no longer agreed, so the rule held B1S and its duplicate became the family, all of which the watch reported.

## Tests

89 pass in V2: N5's bill to the paisa on the sample, N8's planted dump, and the earlier stages'.

# N4: construction parity (built 6 Nov 2026, on a copy; waits for PD's review)

**The governing thought.**
- **A construction is data, not code.** Nucleus keeps each one as panel rows (a name, a board, and its size and place as formulas in W, H, D, T, F and S). A library module that carries them is built from them: its carcass, back, shelves and frames are those panels at the size asked for, in place of the typical ones V2's code drew by construction type.
- **Parity is a number, module by module, at the least, a typical and the largest size,** panel by panel within 1 mm.

| | Families | Exact at all three sizes, as V2 draws today | Exact, built from Nucleus's rows |
|---|---|---|---|
| In V2 already | 160 | 2 | 136 |
| New | 2,152 | 75 | 2,061 |

- **What V2 drew differently today:** an 8 mm back in grooves where Nucleus's is 9 mm, W−26 by H−26, set 13 mm in; shelves and support partitions of its own where Nucleus's construction has none; a typical top where Nucleus says a ripper; boxes for designed units (a space partition is some 30 panels in Nucleus, three shelves in V2).
- **What is still not exact:** 62 jaali frames and 37 wall panels, which V2's generator draws by their CIDs on paths of their own, 16 other special designs, and 64 new families whose Nucleus construction has no rows (kits, ruled in N0). They keep V2's drawing for now.

**V2's 176 Nucleus items given their rows, on a copy (one change set, each item its own edit):**
- 135 pass, 9 fail today too and are no worse: 144 published, then undone as one.
- **30 are left out by V2's own standards, which find faults in Nucleus's constructions:** shelves that sag past L/200 (13; a 1,023 mm shelf of 18 mm board with no support partition), fronts not inside the carcass (9), a blind corner with no blind panel (6), a drawer under open space (6), System 32 drilling (2), a drawer box (1). They keep V2's construction until the rows are fixed at the source: the standard decides.
- **Prices at each item's own setting:** 153 move, most a little, PLP-DC and SP-D7-BLOC (Nucleus's real partition) the most.

**Errors found and the rules they made:**
- **Nucleus's "symbol" panels are shaped, not absent:** Gola sides with their channel cut out, an L corner's top and bottom (157 constructions). Built from their full size and named "(shaped)"; skipping them had left Gola units with no sides.
- **A drawer box is its drawer system's** where a construction's rows have no drawer panels (`nx.construction.drawer-box`): V2's InnoTech box stays, as Nucleus prices the drawer by its system.

**Built.**
- `packages/nucleus/src/construction.ts`: rows read and evaluated, compared panel by panel.
- V2's generator (`packages/geometry/src/generators/nucleus.ts`): `ModuleSpec.panels`, `rowParts`; a module with rows is built from them.
- An item edit can carry a module's rows (`ItemEdit.module.panels`), said in a set's preview.
- `nucleus/scripts/construction.ts` (`npm run nucleus:construction`, `-- --propose`, `-- --trial`): writes `parity.csv` and `n4.md` beside the stage.
- 2 tests; 87 pass in V2.

**Next.** PD reviews N1 to N4; then they go to V2's own store. N5: the shadow price, Nucleus's selling price for each module and product in Bengaluru from its base prices (N2) and markups, against V2's.

# N3: families and their sizes (built 6 Nov 2026, on a copy; waits for PD's review)

**The governing thought.**
- **Every HomeLane module the rules let in now has one V2 family, its V2 category and its one sizing,** or a rule that says why not.
- **The specs V2 needs are drafted from the dump, and the drafting is checked on the families V2 holds:** drafted from Nucleus's tables, 151 of V2's 153 say what V2's own specs say (Nucleus has since renamed the other two constructions).

| HomeLane modules in or held (2,482) | Families |
|---|---|
| In V2 already (by Nucleus's own id) | 139 |
| New | 2,136 |
| Held | 207: 31 by N0's rules, 176 with no V2 category (most of them wardrobes), for the Librarian |

- **New families by V2 category:** kitchen 1,294; storage 572; hinged wardrobes 72; vanities 69; jaali 54; lofts 33; beds 20; wall panelling 10; sliding wardrobes 7; partitions 5.
- **Built by V2's generator at their default size:** 1,843 of the first 1,859 drafted (the room rule added more since); 16 build nothing.
- **Category, by rule (`nx.family.category`):** a new family goes where V2 put its Nucleus products' other modules; with none, where its room's families went if one category holds at least 75% of 20 or more; else the Librarian.

**Sizes (non-standard as standard, module by module).**
- **100 of V2's families take Nucleus's sizing as one change set,** each its own edit: B2S goes from 600 to 900 mm at 50 mm to 600 to 900 at 1 mm, height 570 to 720 at 50 to 550 to 750 at 1, depth 330 to 560 at 10 to at 5.
- **On a copy:** 95 pass, 4 fail today too and are no worse, 1 is made worse and left out (BLC2S: at 700 mm high its worktop is at 830 mm, under the 850 mm standard). 99 published, then undone as one.
- **54 settings kept as V2 has them:** 49 where Nucleus lists sizes off any one grid, which V2's setting cannot hold yet (`nx.size.list`), and 5 of V2's own variants of a module (B2S-OT, B1S-S-450-590), made for their sizes (`nx.size.v2-variant`).

**Errors found and the rules they changed:**
- **V2's 50 mm grid (28 Oct) refused Nucleus's steps** on 59 of the 100. PD's 6 Nov decision (steps "based on the module") now has a rule number, `size.own_steps` (on): a library module keeps its own steps; off, the 50 mm grid applies again. Its other checks stand: the standard size inside the range, the steps reaching the top, the worktop.
- **The front combination V2 keeps is the shutter subtype's name ("KIT-2S"),** and fronts are in name order; a module whose own subtype has no fronts takes them from the subtypes it lists.
- **V2's older import repeated "no shutter" rows** (three on OW-1RS): read as no front.

**For PD (not ruled on):**
- **23 of V2's families stand on Nucleus modules that are no longer in:** 14 ended (the hinged wardrobes HW-1S and HW-2S ended 4 Mar 2025), 5 disabled, 3 built on the duplicate Nucleus kept as an alias (GOLA-W1S), 1 DesignCafe's (PLP-DC). Nothing is discontinued while a project uses it, so closing them to new designs is the Category team's call.
- **DesignCafe:** 612 of its 1,412 modules have a HomeLane twin by name (594 on the same construction), ready to fold as a brand layer; 800 have none.

**Built.**
- `packages/nucleus/src/families.ts`: the families, the drafted specs, the size edits, DesignCafe's twins.
- `nucleus/scripts/families.ts` (`npm run nucleus:families`, `-- --propose`, `-- --trial`): writes `families.csv`, `size-edits.json`, `specs.json`, `spec-checks.json`, `builds.json`, `dc-fold.csv` and `n3.md` beside the stage.
- In V2: a change over many items can carry each item's own edit (`BulkSpec.edits`); the steps rule's number `size.own_steps`.
- 2 tests; 85 pass in V2.

**Next.** PD reviews; then N1's masters, N2's rates and N3's sizes go to V2's own store. N4 then makes each new family's construction exact (Nucleus's panel formulas), so the 2,136 new families can be added as items and priced in N5.

# N2: base prices (built 6 Nov 2026, on a copy; waits for PD's review)

**The governing thought.**
- **2,343 priced things HomeLane's modules use are 565 rate rows in V2.** A rate is kept once where Nucleus repeats it; an exception only where a price differs.
- **Nucleus's base prices sit beside V2's costs, never in place of them.** They are what Nucleus's markups multiply, not what HomeLane pays: HomeLane's own price list buys the same hardware and edge band for a fraction (phase 2). V2's costs stay HomeLane's, for margins; Nucleus's base prices are keyed `nx.*`, for selling prices (N5).

| Kind | Priced by a shared rate | Its own row | No usable price | Rate rows |
|---|---|---|---|---|
| Boards (by core material and thickness) | 145 | 4 | 17 | 46 |
| Shades (by Nucleus series: a finish's design and surface) | 1,535 | 233 | 29 | 394 |
| Edge bands (by thickness and width) | 308 | 19 | 34 | 26 |
| Hardware parts | 98 | 1 | 10 | 99 |

- **Every rate is for every city:** Nucleus's base prices carry no city; the city is in the markup (N5).
- **Pricing by series beats pricing by shade:** 394 rows against 1,202. Membranes are the exceptions: their price follows both the design and the foil (Tuscan Red is one price in every membrane design).
- **On a copy:** the 567 rows of the first run went into New as one change. New's check passes, and no item's price moves against Latest, since no item reads an `nx.*` rate yet. One undo took all 567 back out. The two rows since held (below) leave 565.

**Errors found and the rules they made:**
- **₹0.01 is a placeholder too** (the HGP boards, among others): added to `nx.price.placeholder`, now 217 cases.
- **One board named twice:** "HGP-HDF-18" and "HGP-HDF-18." (`nx.base.same`: one row where the price agrees).
- **Parts priced by the millimetre under another unit:** a 3.66 m wardrobe rail priced a piece, a brush strip a metre, each at a tiny figure. `nx.base.too-low` holds a part under ₹1 rather than guess.
- **For PD to look at, not ruled on:** two prelam surfaces at a few rupees a sq ft (AQS-MDF Clr BSL, Solid Matt and Wooden Grain Matt). They may be colour premiums on top of the board's own price.

**Built.**
- `packages/nucleus/src/costs.ts`: the rates.
- `nucleus/scripts/costs.ts` (`npm run nucleus:costs`, `-- --propose`, `-- --trial`): writes `base-rates.csv`, `base-cases.csv` and `n2.md` beside the stage; into New on a copy only unless `--real`.
- In V2's store: many costs into New as one change (`POST /api/costs/bulk`, `store.setCosts`, action `cost.bulk`), undone as one. The Costs screen has a Nucleus base group; Activity says what a bulk change and a masters set did.
- 1 test; 83 pass in V2.

**Next.** PD reviews N1's shade merges and N2's rates; then both go to V2's own store (N1's masters set for PD's approval, N2's rates into New for PD to publish). Then N3, the families and their sizes.

# N1: the masters (built 6 Nov 2026, on a copy; waits for PD's review)

**The governing thought.**
- **Every master HomeLane's modules use now has one V2 answer and the rule that gave it.** Nothing is left without a rule.
- **What is new goes to V2 as one change set of masters,** checked, approved once and undone as one, like a vendor's shade card. On a copy: 132 masters proposed, all 132 pass their check, published and undone cleanly.

**What HomeLane's 2,482 modules (in or held) use, and where it goes:**

| Kind | In V2 already | New | Later | Left out | Held | Librarian |
|---|---|---|---|---|---|---|
| Cities | 1 (Bengaluru) | | 51 | | | |
| Finish types (45) | 25 | 12 | | 7 disabled | | 1 (HL Juniors) |
| Boards (44 core materials) | 35 | 6 | | 1 (named "-") | | 2 (Prelam EW) |
| Hardware kits | | | 749 (their constructions', N4) | | | |
| Hardware parts (167) | | 109 | | 25 Dummy | | 33 no maker |
| Shade rows (2,193) | 1,700 | 97 | | 42 (disabled finish types) | 4 (HL Juniors) | 350 no maker |

**To propose: 132 new masters.**
- 2 finishes: aluminium profile (12 Nucleus finish types, frames and floor to ceiling) and jaali.
- 5 boards: commercial plywood, comply, MR plywood, rubber wood, WPC.
- 116 hardware: 7 makes V2 lacked (Tyrox, Arka, Lite, Local and others) and 109 parts, each under its make by the maker's code.
- 9 shades: Heritage's prelam (Ivory, Urban Teak, Columbian Walnut, Silver Grey) and five Renolit membranes.

**Shades.**
- 1,906 Nucleus shade rows cross to 275 V2 shades: 268 V2 holds and 9 new.
- 116 V2 shades stand for more than one Nucleus row (`shade-merges.csv` beside the stage): the copies Nucleus keeps for each thickness, side and series. That list is PD's to review.
- 7 of them join two maker's codes (River Stone SuperMatt as D59 and RENO 14, for instance), each through Nucleus's own link from a copy to the shade it copies.

**Errors found and the rules they made:**
- **Gloss and matte merged as one shade.** "Jade Black" 1015 GF and 1015 MF share a name and maker. `nx.shade.same` now says two maker's codes are two shades, and a row without a code joins the one coded shade of its name. 5,107 enabled rows are 1,518 shades.
- **V2's own matcher did the same by name.** Nucleus's acrylic "Ivory" in four surfaces (LG 1006, SM 1006, UG 006, BM 006) all landed on V2's SM 1006 shade. V2's matcher, which a vendor's shade card uses too, now matches by name only where the numbers agree or one side has none.
- **Hardware is mostly kits.** 749 of the 771 hardware rows HomeLane's modules name are kits ("Kitchen-Base Cabinet With Ripper Top") of 167 parts. A kit stays with its construction (`nx.hardware.group`) and is no longer counted as hardware without a maker or a price.
- **"Dummy" as a maker** (25 parts): left out, as a Dummy name is.

**Built.**
- `packages/nucleus/src/masters.ts`: what HomeLane's modules use, and the crosswalk.
- `nucleus/scripts/masters.ts` (`npm run nucleus:masters`, `-- --propose`, `-- --trial`): it proposes only on a copy unless told `--real`.
- In V2's store, a change set kind `masters`: new finishes, boards, hardware makes and parts and shades in one set. Each kind is checked as it is added (a shade's finish, or a part's make, live or added in the same set), and a code given twice keeps the first. Approvals shows it.
- 2 tests (`packages/server/test/masters-set.test.ts`); 82 pass in V2.

**Next.** PD reviews the shade merges; then the set is proposed on V2's own store for PD to approve. The Librarian's queue (350 shades, 33 hardware parts, 2 boards, 1 finish type) waits for a budget. Then N2, costs in Bengaluru.

# N0: staging and the rule set

**The governing thought.**
- **The dump is staged once, read only, without its credentials, in 15 seconds,** and staging it again gives the same store table by table.
- **Every error found is decided by a named rule.** Nothing is left without one, and the same dump gives the same decisions case by case.

## The stage (`.data/nucleus/preprod-2026-11-06/`, ignored by git)

| | |
|---|---|
| Tables in the dumps | 162 (147 config, 15 prices) |
| Loaded | 155 tables, 2,132,466 rows |
| Never read | 7 tables holding logins and credentials (named in the private copy only) |
| Latest price version | 10128, "Oct - 2026" |
| Markups kept | 285,681 finish and 285,681 core markups, of 11,749,582 and 6,784,888 across 23 versions |
| Time and size | 14.7 s; 316 MB, from 2.1 GB of dumps |
| Staged again | the same, table by table (row counts and a hash of every row) |

## The rules on it (HomeLane, Bengaluru; 0.5 s)

**Modules (5,078 in Nucleus):**

| Fate | Modules | Rules |
|---|---|---|
| In | 2,451 | |
| Held | 31 | 13 constructions with nothing to build, 18 with no usable markup in Bengaluru |
| Merged | 27 | one module per name |
| Later | 1,439 | not HomeLane: 1,412 DesignCafe (a brand layer later), 14 Luxe only, 13 dealer only |
| Left out | 1,130 | 530 disabled, 591 past their end date, 9 with no size |

**Sizing (non-standard sizes as standard, PD 6 Nov 2026), 2,482 modules:**
- **266,942 listed sizes in Nucleus become 9,399 rows in V2.** Every listed size is kept; a range at a step stores the rest.
- **1,627 modules now sell every size in their range at their own step.** The grids allow about 4 billion size combinations in all.
- By dimension: width a grid on 1,597 modules, a list on 885; height 1,355 and 1,127; depth 903 and 1,579.
- Steps worked out from listed sizes on 409 modules; 6 ranges trimmed to their last whole step; 7 listed sizes outside their range kept; 335 listed runs compressed to a range; 12 modules keep only their listed combinations.

**Markups in Bengaluru (6,939 rows):**
- 619 modules are priced differently under different products: kept, priced by module and product.
- 1,037 rows are under products not enabled for HomeLane: later.
- 5 markups above 10: held. None below 1, no 999 under a HomeLane product here, and the core markup equals the finish markup on every row.

**Inputs with no price (enabled in Nucleus; hardware kits are priced by their parts, so not counted):**
- 4,163 have no price row, or a placeholder (96).
- 2,947 are used by no HomeLane module: left out.
- 1,216 are held: 33 boards, 47 shades and 8 hardware parts a HomeLane module uses; and 657 edge bands, 412 handles, 55 glasses and 4 legs whose use isn't traced yet.

**Shades and hardware:**
- **5,107 enabled shade rows are 1,518 shades** (3,589 merged: same maker's code, or Nucleus's own link to the shade it copies; a row without a code joins the one coded shade of its name; N1 corrected this).
- **2,521 shades and 92 hardware parts have no maker:** for the Librarian.
- 56 Dummy hardware parts left out.
- 80 of 82 finish types carry "applicable to non-standard size" off: read as no limit, parked for the team.

## Tests

4 tests, in `packages/nucleus/test/`, on a made-up dump in Nucleus's own format with one planted case for each rule: the reader, the sizing, the stage (a credentials table whose rows would fail if parsed; prices for the Latest version only; staged twice the same) and the rules (every planted case decided by its rule, the same way twice). 80 pass in V2.
