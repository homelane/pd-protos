# What this public copy leaves out

- **The market rate card.** `geometry/rates/market-2026-10.ts` keeps its keys, but every rate, note figure and source link is removed. The pricing policy (margins, discounts, offer, design fee, wastage, multipliers, benchmarks) is zeroed.
- **Price constants and figures.** The wardrobe bay rates and the counter line rate are 0. Rupee figures and margin targets are taken out of the code comments.
- **Assets.** Poly Haven CC0 textures are fetched by `npm run real:fetch`. They are not stored here.
- **Kept:** the geometry, the bed rulebook and its checks, the generators, the drilling and cut-list code, and the costing and price-rule code, which now runs on empty rates.
