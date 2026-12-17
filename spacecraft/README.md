# SpaceCraft v3 and v4

SpaceCraft is a home-interiors design canvas. A floor plan is traced, rooms are laid out with modular units
(kitchens, wardrobes, TV units, beds) from HomeLane's catalogue, checked against space and design rules, and shown in
2D, 3D and as drawings, cut lists and a quotation.

## Start here

| Read | What it tells you |
|---|---|
| [docs/product/ONE-PAGER.md](docs/product/ONE-PAGER.md) | The business case and where the product stands |
| [docs/product/PRD-v3-designer-canvas.md](docs/product/PRD-v3-designer-canvas.md) | v3, the designer canvas: epics and stories, each built, partial or planned |
| [docs/product/PRD-v4-design-agent.md](docs/product/PRD-v4-design-agent.md) | v4, the canvas run by a design agent in conversation |
| [docs/product/PRD-v4-for-visitors.md](docs/product/PRD-v4-for-visitors.md) | v4 for visitors: a visitor's own society and flat, designed and shown in 3D |
| [docs/product/ER.md](docs/product/ER.md) | The data model |
| [docs/product/TESTS.md](docs/product/TESTS.md), [EVALS.md](docs/product/EVALS.md) | What is tested, and how the AI parts are judged |
| [docs/product/CHANGELOG.md](docs/product/CHANGELOG.md) | What changed, by date |
| [prototype-3/SPEC.html](prototype-3/SPEC.html), [prototype-4/SPEC.html](prototype-4/SPEC.html) | Feature trackers and build logs (open in a browser) |
| [prototype-3/docs/](prototype-3/docs/) | Design notes: space rules, kitchen rules, baseline rules for every home, quotation, 3D, drawings, design cases |

## Folders

| Folder | What it is |
|---|---|
| `prototype-3/` | v3, the designer canvas: plan tracing and editing, layouts, design checks, 3D, drawings, cut lists |
| `prototype-3/data/` | The catalogue (list prices only), finishes, 3D models, thumbnails, sample briefs and plans, designs made ahead |
| `prototype-3/data/v2/` | SKU Creator V2's own 3D models (GLB) and thumbnails, as its SpaceCraft export makes them; V2's catalogue file itself is not here |
| `prototype-4/app/` | v4, the same canvas run by a design agent (most of its `js/` and `data/` link to v3's) |
| `prototype-4/agent/` | A small server-side design agent |
| `prototype-4/external/` | v4 for visitors: society and flat, a first design in 3D, a conversation to change it |
| `engine/` | The shared engine: the canvas run headless in Node, the design brief format, design checks, room budgets |
| `engine/v3/` | SKU Creator V3's rulebook and builder: each unit built at request time from its layers (carcass, facade, accessories, front type, shade, board), run by `engine/layers.mjs` |
| `engine/planner/` | The space planner: Claude looks at a home's plan and first design and suggests changes |

## What is not here

This is a public copy. It leaves out:
- every cost, margin, markup and discount, the pricing and quote code (`engine/quote.js`, `js/materials.js`,
  `js/kept_prices.js`, `js/budget_fit.js`, `js/quote_summary.js`, `js/hl_grades.js`) and the pricing policy;
- the figures from delivered homes (each room's budget share, the kitchen kit's usage, how many homes and pieces chose
  each V3 module, front, board or fitting: V3's `board-use.json`, `module-links.json` and `front-chosen.json` are left
  out, its rules keep the sizes homes bought without the counts), sales trends and the SKU Creator V2 catalogue export;
- SKU prices and quote totals in the design notes (shown as ₹…); budgets and the budget rule stay;
- makers' and vendors' photos, third-party 3D Warehouse models, and the 35 V2 models textured from store photos, which may not be republished;
- V3's assumed material rates and the code that prices with them (`engine/v3/src/rules/pricing.mjs`, `js/v3_price.js`), and
  V3's sofa, bed and dining models (`data/v3/sofas/`, `data/v3/pieces/`);
- customer homes, keys and the deployed build.

So the canvas does not run as it is: it needs the pricing code and a catalogue release. The docs describe how pricing
works in words, without its numbers.

The third-party libraries in `prototype-3/js/lib/` (three.js, Konva) keep their own licences.
