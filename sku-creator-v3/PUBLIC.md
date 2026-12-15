# What this public copy leaves out

- **Pricing rates.** `src/rules/pricing.mjs` keeps its shape, but every assumed input rate and the multiplier are null.
- **Usage from real quotes.** Homes and pieces counts from last year's quotes are null in `data/live.json`, `data/module-links.json`, `data/board-use.json`, `data/front-chosen.json`, `data/prelam.json` and `data/storage-layouts.json`. The same figures and shares are taken out of the docs (`docs/module-map.md`, `docs/catalogue-map.md`, `docs/units.md`, `docs/loops/*.md`), the README, the SPEC and code comments.
- **Private working data.** `.data/` is not here: the module map, the loop records and the Claude ledger. Tests and loops that read `.data/module-map.json` fail until it is made again from the private sources.
- **Sofa models.** The sofa GLBs (`data/sofa/models/`) are removed. They were modelled on store sofas from their store photos. The sofa code and rules stay.
- **Kept:** the rulebook, builders, checks, 3D, drilling, the makers' published hardware data and CAD meshes, the appliance props, and the front formulas each layout uses.
- Meshes made from Hettich's CAD files (data/hardware/hettich-*.json) are left out: their licence for redistribution is unchecked. The CAD studio makes them again from Hettich's own downloads.
