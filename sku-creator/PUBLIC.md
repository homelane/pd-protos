# SKU Creator (v1): what this public copy leaves out

This is a cleaned copy of a private prototype. Code, rules and docs are here; confidential data is not.

- **No catalogue price data.** The seed catalogues holding prices, rates or costs are deleted: the starter catalogue, HomeLane Store price lists and pieces, quote price files, surfaces, paints, ceilings, fixtures, appliances, beds and sofas, partitions, wallpapers and the rest. Kept: the homelane.com style sets, the kitchen looks, Hettich handle sizes, props and furniture shapes.
- **No module library extracts.** The catalogue files picked from Nucleus (corners, fillers, lofts, living, wardrobes, walls) are deleted, as are the Core Finish Sheet, the Townhall deck notes, the image library list, the removed-drafts and store takeback files, the simulated order book and the curtain fabric photos.
- **No HDS margins and no pricing PDF.** `docs/hds-margins.md` and the construction rules and pricing PDF (and its HTML) are deleted.
- **Rate card blanked.** `packages/core/src/rates/market-2026-10.ts` keeps its shape (every line, label and unit) with every rate, source and note removed. Its pricing policy (discount bands, margins, offer, design fee, multipliers, benchmarks) is all zeros.
- **Money constants set to 0** where they sat in code: the seed SKUs' rates, the wardrobe internals' rates, the bay fitting rates, the counter top line, the price rule's own-source rates, the storefront's offer and design fee stand-ins, and the budget thresholds in `packages/core/src/rules/spacecraft.ts` (the space, kitchen and material rules are kept, and so is the budget-fit rule).
- **Docs redacted.** In README, SPEC, the PRDs, TESTS, CHANGELOG and the one-pager, prices read "₹…", margins, discounts and markups read "…%" or "x…".
- **Tests.** The two margin and price rule test files are deleted. Tests that compute prices from the rate card will not give the private figures, and some may fail without them.
- Code that reads the left-out files (Nucleus, store, quote and Timeline readers) is kept; it reports the file as missing.
