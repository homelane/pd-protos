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
| `prototype-4/app/` | v4, the same canvas run by a design agent (most of its `js/` and `data/` link to v3's) |
| `prototype-4/agent/` | A small server-side design agent |
| `prototype-4/external/` | v4 for visitors: society and flat, a first design in 3D, a conversation to change it |
| `engine/` | The shared engine: the canvas run headless in Node, the design brief format, design checks, room budgets |

## What is not here

This is a public copy. It leaves out:
- every cost, margin, markup and discount, the pricing and quote code (`engine/quote.js`, `js/materials.js`,
  `js/kept_prices.js`, `js/budget_fit.js`, `js/quote_summary.js`, `js/hl_grades.js`) and the pricing policy;
- the figures from delivered homes (each room's budget share, the kitchen kit's usage), sales trends and the
  SKU Creator V2 catalogue export;
- makers' and vendors' photos and third-party 3D Warehouse models, which may not be republished;
- customer homes, keys and the deployed build.

So the canvas does not run as it is: it needs the pricing code and a catalogue release. The docs describe how pricing
works in words, without its numbers.

The third-party libraries in `prototype-3/js/lib/` (three.js, Konva) keep their own licences.
