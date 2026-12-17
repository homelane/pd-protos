# Phase 1: the engine

*4 Nov 2026. Built in `SKU Creator V2/` only. v1 was read through the phase 0 copy and never changed; v2's geometry is its own copy of v1's core at commit 0257a92.*

**The governing thought.** v2 now has one engine. It:
- works out each configuration's quantities;
- prices them from a price version's rates;
- prices them again from selling rates alone, for consumers that must never see a cost.

It prices Nucleus's own B1S sample to the paisa, and every one of v1's 931 live SKUs exactly as v1's own price rule does. From a cost-free 2.8 MB snapshot it quotes the whole catalogue the same way, to the rupee.

## What was built

- **`packages/geometry`:** v2's copy of v1's core (generators, IR, cut list, drilling, costing, rules). One change: each cost line keeps its exact quantity (`ORIGIN.md`).
- **`packages/engine`,** new:
  - **`configure(item, settings, context)`:** one item at one setting gives its quantities and its BOQ, plus its geometry, cut list and drilling when asked. It follows v1's price rule path by path: preset, made, bought, the item's own cost inputs, or the rate card's recipe for what it is.
  - **Quantities and rates are separate.** A quantity has no money in it (key, amount, unit, class). A price version holds rate rows by key, city and date, plus the class policies.
  - **`priceQuantities`:** quantity × rate × class markup × channel layer, line by line. Each line keeps its source.
    - A class markup is worked out from the margin policy (v1's rule), or stated outright (Nucleus's way).
    - A rate missing for the city is listed, never filled in from another version or city.
    - A channel PD hasn't decided (dealer) is refused.
  - **`sellingRates` and `priceBySellingFor`:** each rate × its class markup × the layer, keyed by rate and class. With them, a consumer quotes from quantities alone, presets included.
  - **`skeletonCard` and `withoutCosts`:** the rate card's shape with every value set to 1, and items with their buying prices and input rates blanked, so a consumer can work out quantities without any cost.
  - **`fromNucleus`:** a Nucleus BOQ in the engine's terms, for comparing line by line.
- **The bundle:** `dist/v2-engine.js`, one 0.5 MB file, built in 55 ms. It runs in a page or in Node with no imports.
- **The snapshot:** `dist/snapshot-<version>.json`, 2.78 MB. It holds the skeleton card, the vocabulary, all 931 live items without costs, and 792 selling rates.

## The exit tests

| Test | Result |
|---|---|
| Nucleus's B1S sample (7 panels, 16 hardware lines), from Nucleus's own base prices and markup | **Every line to the paisa, and the total** |
| Every live SKU in v1 (931) against v1's own rule price, with v1's rounding | **931 of 931 the same:** price, window and full cost |
| The same, priced exactly (v2's way) | 849 the same; 82 differ by ₹10 (median) to ₹20, from rounding only |
| Selling rates against cost × markup, every item that has quantities (892; presets are tested through the sandbox) | **892 of 892 the same,** to the rupee and to 1e-6 before rounding |
| Quantities worked out with no costs (skeleton card, items without costs) | **892 of 892 identical** to those worked out with costs |
| The bundle in a bare sandbox (no require, no process, no network), every live item from the snapshot | **931 of 931** quote what the engine quotes with costs in hand |
| Costs in the snapshot | **None:** every card value is 1, every buying price 1, every input rate 0 or 1 |
| Engine tests (`npm test`) and typecheck | 17 of 17; clean |

**Speed.**
- `configure` takes 0.16 ms at the median and 0.84 ms at p95. The slowest is a preset that loads its parts, at 118 ms.
- The whole catalogue configures in 0.8 s, and the bundle in the sandbox takes 0.16 ms an item.

## What the tests turned up

1. **Nucleus converts sq ft as m² × 10.7639,** the same constant v1 uses, not mm² ÷ 92,903.04. Only 10.7639 reproduces all 7 panel prices to the paisa.
2. **Nucleus rounds each panel and hardware line to the paisa before adding them up.**
   - The engine states this as a price-version setting (`round_parts`); it doesn't hide it in a test.
   - Nucleus's sample is also inconsistent on hinges. The hinge line shows qty 1, charges for 2, and Nucleus's own rule says 3 for a 648 mm shutter. The fixture keeps that as found.
3. **v1 rounds each made unit's cost lines to the rupee** before marking them up (`costSku` returns rounded amounts). v2 prices exactly instead.
   - **Why exact:** a consumer pricing from selling rates never sees a cost, so it can't round one. Only exact pricing lets SpaceCraft, the deployed build and a storefront quote to the rupee what SKU Creator quotes.
   - **What it moves:** 82 of 931 list prices, by ₹10 to ₹20.
   - **How it was proved:** a switch (`v1Rounding`) reproduces v1's rounding, and with it all 931 match.
4. **v1's B1S-S isn't built like Nucleus's B1S.** At 450 × 560 × 650, v1's geometry differs:
   - sides 660 high, against Nucleus's 650;
   - a back panel of 524 × 414 × 8 mm, against 624 × 424 × 7.3 mm;
   - a shelf, which Nucleus's B1S doesn't have;
   - a 558 mm shutter, against 648 mm;
   - a plinth board where Nucleus has plinth legs.

   Board area is 19.2 against 17.2 sq ft. The price maths matches Nucleus; the construction doesn't yet. This is phase 6's work (factory outputs against Nucleus), and needs Nucleus's construction formulas.
5. **"Reference designs price as today" moves to phase 3.** It needs SpaceCraft on the engine. Phase 1 proves the stronger, per-item version: every live SKU prices as v1's rule does.

## Decisions for PD

- **Exact pricing:** v2 prices exactly, so every consumer quotes the same price from selling rates. 82 list prices move by ₹10 to ₹20. The other choice is to keep v1's rounding and give up quoting from selling rates. I recommend exact.

## What phase 1 doesn't do yet

- **Costs:** the rate card still decides which cost lines a made unit has (v1's costing). Phase 2 moves costs into price-version rows by city and date, and phase 6 moves the rules out of code.
- **Outputs not in `configure` yet:** GLB models (still made by v1's server code), a DXF for each panel, and SAP lines. Each needs masters that phase 2 and later bring.
- **Channel layers other than customer, and city rows:** the engine supports both; the data waits for PD's decisions.

## Run it

From `SKU Creator V2/`:
- **`npm test`:** the engine tests, offline. They need no copy of v1.
- **The whole-catalogue checks:** with the copy of v1 running (`npm run phase0:clone`):
  - `npm run phase1:parity`: every live SKU against v1;
  - `npm run phase1:bundle`: the bundle, the snapshot and the sandbox run.

  Their results go to `phase1/results/`.
- **`npx tsx phase1/scripts/b1s-geometry.ts [code]`:** v1's construction against Nucleus's B1S.
