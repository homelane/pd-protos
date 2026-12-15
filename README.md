# pd-protos
Prototypes from PD

PD's working prototypes for HomeLane: a private side project, not HomeLane's systems. Every folder is a cleaned
copy for public view: no keys, no customer data, no costs, margins, markups, discount bands or pricing policy, no
raw data from HomeLane's or DesignCafe's systems. Each folder's `PUBLIC.md` says what its copy leaves out, so some
apps need data that isn't here to run, and some tests that read it fail.

| Folder | What it is |
|---|---|
| `spacecraft/` | SpaceCraft v3 and v4: the home design canvas and its design engine |
| `sku-creator-v2/` | SKU Creator V2: catalogue management (SKUs, rules, 3D, drilling and factory files) |
| `sku-creator-v3/` | SKU Creator V3: the catalogue from the ground up (boxes, fronts, fittings, one rulebook) |
| `sku-creator/` | SKU Creator v1: the first catalogue tool and SpaceCraft's rules |
| `3d-studio/` | 3D Studio: real 3D beds made to a bed rulebook |
| `base-unit-lab/` | Base Unit Lab: one kitchen base box and its configurations in 3D |
| `factory/` | Factory planner: the production day, beam-saw (PTX) and drilling files |
| `homebook/` | Homebook: the order ledger, its console, the customer app and site flows |
| `timeline/` | Timeline: a move-in date back-scheduled into a plan |
| `aicore/` | AICore: one read-only store across the apps |
| `aeo-web/` | The HomeLane and DesignCafe websites built to be cited by AI answers |
| `cro-experiments/` | Conversion experiments on the website |
| `ai-showcase/` | AI that does the work: concierge, studio copilot, photo checks, society pre-design |
| `customer-360/` | Customer 360: conversations, memory and persona, seen by role (synthetic book) |
| `conversation-recorder/` | Records a sales call or studio visit with consent |
| `restyle/` | Restyle: a room photo in one of SpaceCraft's styles |
| `catalogue-consolidation/` | Click-through keep or discontinue decisions for the catalogue |
| `module-analytics/` | Every module, HomeLane against DesignCafe, as text and tables |
| `nucleus-pricing/` | A dashboard for the shape of the pricing data (no data here) |
| `atom-simple/` | Atom v1.1: the catalogue's A and B choices, modules in 3D |
| `protos/` | The shared tools (doctor, release gate, journeys), docs, containers and indexes |

The folders were renamed for this repo (for example `OMS Alterego` is `homebook/`), so paths between projects in
the code still use the original folder names.
