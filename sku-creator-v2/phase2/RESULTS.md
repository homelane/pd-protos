# Phase 2: the price version

*4 Nov 2026. v2 has its own store, and PD's HomeLane costs are its Latest price version. The exit test passes on a copy of the store. Run again with `npm run phase2:seed -- --fresh`, `npm run phase2:apply-hl` and `npm run phase2:exit`.*

**The governing thought.** A cost is now a row of a price version, not a field of an item.
- **Changing a cost makes a new version** with its difference written down. It never makes a new item version.
- **A saved design keeps the prices it was quoted at,** and can be priced again exactly on the snapshot it came from.
- **v2 runs on its own data.** It read v1 once, through the copy, and now runs on its own store.

## What was built

- **The store** (`packages/store`, PGlite in `.data/store`, one process at a time).
  - **Cost and policy rows are never edited or removed.** The database itself refuses it. A change writes a new row that replaces the old one in New.
  - **A price version is the set of rows it holds:** New, Latest or Old, one New and one Latest at a time. Only New's set can change, and the database refuses anything else.
  - **Items and their publication:** which item version is live, and from which price version it joined. An item joining Latest is a publication row, not a new price version.
  - **The change log:** every step, with who, before, after and the evidence.
- **Costs by city.** A city's own row beats the all-India one in that city only. A city with no rows of its own prices at the all-India rows, which is the stated scope, not a fallback.
- **Policy as layers:**
  - each class's discount and margin;
  - a channel layer (customer only);
  - a brand layer (HomeLane and DesignCafe, both 1, as today: one canvas, only the logo changes);
  - the order's offer and design fee.
- **An item's own costs are rows of the version:** 744 buying prices and cost inputs. When the Buyer changes one, it's a cost change, not a new version of the item.
- **The version check.**
  - It prices every live item on New and on the version it came from, in every city, channel and brand New covers.
  - It proves selling rates against costs to the rupee, and writes down the difference: rates, policy, and each item's move.
  - It stops the publish if any item that was whole (a price, no rate missing) is no longer whole. A missing rate is never filled from elsewhere.
- **Publish.**
  - It takes only New, and only with a passing check of New as it is now; there is no overwriting Latest.
  - Latest becomes Old and New becomes Latest.
  - It writes one snapshot for consumers, content-addressed and kept. The snapshot holds:
    - selling rates for every card rate in every class, so every setting is covered and not only the defaults;
    - each class's discount band, the offer and the design fee;
    - every live item without its costs.

    No cost or margin is in it.
- **Locks** (`packages/engine/src/lock.ts`, so they ship in the bundle).
  - Each saved line records the price version and snapshot it was priced on.
  - A requote keeps every unchanged line and prices only changed or added lines on Latest.
  - A saved line priced again on its own snapshot comes to what it saved.

## PD's decision, applied

**PD's words (4 Nov 2026):** "Apply the HomeLane costs and start phase 2."

| | |
|---|---|
| Versions | `pv-market-2026-10` (v1's card, market estimates) is now Old; `pv-hl-rm-2026-02` is Latest, published by PD, carried out by Claude |
| What changed | 14 rates take HomeLane's price-list values (`data/costs/hl-rm-2026-02.json`; fabrication was already at its value) |
| Items | 931 live, 910 priced before and after: none lost a price |
| Moved | 202 items, most a little down |
| By group | kitchens, storage, lofts, presets and wardrobes down; ceilings and panelling up |
| Most down | GOLA-B3DR and the other Gola drawer units |
| Most up | the mirror panel MSOCPW50VF, then tall glass units T1AGS-S and T2AGS-S |

Each move is in `phase2/results/apply-hl.json`, and both versions are written down in `data/versions/`.

**This is v2 only.** v1, SpaceCraft and every app still price from v1's catalogue releases on the market card. SpaceCraft reads v2 from phase 3.

## The exit test

The test is that a laminate cost change makes a new version with its difference, and no SKU is re-versioned. It ran on a copy of the store, thrown away after.

| | |
|---|---|
| The change | laminate's rate a sq ft raised by a test amount (a test, not a price) |
| New version | made, checked and published: Latest; the HomeLane version became Old; a new snapshot |
| Difference | 1 rate; 173 items move, median +0.4% (p90 +1.6%); ceilings and panelling most (+1.8%) |
| No SKU re-versioned | 931 item versions and 931 publications byte for byte the same |
| Locks | a saved B2S, W2S, T2S and wall light kept their prices; the same B2S added after the change took the new price; every line priced again on its own snapshot came to what it saved |
| Time | New and the change 0.04 s, the check 0.8 s, the publish 0.3 s |

**Passed** (`phase2/results/exit-laminate.json`).

## Nothing else moved

- **Phase 1's parity is unchanged.**
  - 849 v2 prices match v1's;
  - the other 82 sit ₹10 to ₹20 away, from v1's rounding;
  - all 931 match under v1's rounding;
  - the selling rates match the costs on all 892 they apply to.
- **The sandboxed bundle** quotes all 931 items as the engine does.
- **24 tests pass:** 17 for the engine and 7 for the store.

## Changes to the engine

- **Policy has a brand layer and the order's terms.** A version records its cities.
- **The version's rows beat an item's own embedded costs.** Before, an item's own costs won. The two hold the same values today, so no price moved.
- **Recipe inputs are priced by the card rate they come from** (`site.paint_sqft`), so they follow a change to it. v1 copied each rate into the item; the copy is kept for parity checks. 3 items use a recipe, and their prices are the same.

## Not yet

- **SpaceCraft on the locks.** The locks work on snapshots, in the bundle. SpaceCraft uses them once it reads v2's feed and bundle (phase 3). Its own kept prices hold until then.
- **The check covers each item at its default setting only.** Every size step, finish and city is the item check (phase 3).
- **The reference designs re-quoted.** They live in SpaceCraft (phase 3).
- **City costs.** The mechanism is there and tested; no city has costs of its own yet.
- **Values for the open decisions.** A B2B or dealer channel, a brand priced differently, exact pricing against v1's rounding, and boards and hinges at HomeLane's own cost: these stay PD's. The layers take them as rows.
- **The release gate.** Publishing a version runs v2's own check, not Protos' release gate. That is wired with SpaceCraft in phase 3.
