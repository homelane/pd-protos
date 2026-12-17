# Homebook (OMS Alterego): what this public copy leaves out

This is a cleaned copy of a private prototype. Code and docs are here; confidential data is not.

## Left out (deleted)
- Every sandbox save point (`oms-console/server/data/sandbox/savepoints/*.json`). They held whole test ledgers with quote lines, prices, unit costs and margins.
- The catalogue copies `oms-console/src/data/hl-catalogue.js` and `hl-catalogue-v2.js` (prices and unit costs per SKU) and the generated `src/data/testset-snapshot.js`.
- The quotation, presentation and customer-timeline PDFs of the test homes.
- The screenshots in `sandbox-plan/screens/` and one stage image showing costs.
- `OrderWise-Field-Inventory.md`, a field inventory taken from screens of HomeLane's internal order system.

## Blanked or reworded
- The rate card in `src/data/rates.js`: every cost, rate, list multiplier, discount, margin target and design-fee number is 0. The code still runs, but every cost and price it works out is 0.
- Fixture designs (`server/scripts/fixtures/...spacecraft.json`, `.../designs.json`): prices, costs, discounts and totals set to null.
- The four seed customers (`src/data/customers/c1.js` to `c4.js`): quote values, discounts and payment amounts set to null; customer IDs swapped for the synthetic `Ben-T-3031…` series; order numbers and flat addresses replaced.
- Rupee figures in docs, mockups, stories and context files read "₹…". Exact amounts spoken in the test transcripts read "[amount]". Customer budgets and ballpark ranges are kept.
- The margin band, discount bands, offer and design-fee rules are left out of the docs and comments.

## To run it
- The app imports `src/data/hl-catalogue.js` and `hl-catalogue-v2.js`. Generate them with SKU Creator's export (and SKU Creator V2's `spacecraft:export`) before building.
- The sandbox starts empty. Seed it and make your own save points (`server/scripts/sandbox-baseline.js`, the journey scripts) before playing a journey.
- The cut list and margin views show zeros until you put your own rates in `src/data/rates.js`.
