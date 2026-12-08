# SpaceCraft v3 and v4 (code only)

SpaceCraft is a home-interiors design canvas: a floor plan is traced, rooms are laid out with modular units
(kitchens, wardrobes, TV units, beds), checked against space and design rules, and shown in 2D, 3D and as drawings.

| Folder | What it is |
|---|---|
| `prototype-3/` | v3, the designer canvas: plan tracing and editing, layouts, design checks, 3D views, drawings, cut lists |
| `prototype-4/app/` | v4, the same canvas run by a design agent in conversation (most of its `js/` links to v3's) |
| `prototype-4/agent/` | a small server-side design agent |
| `prototype-4/external/` | v4 for visitors: a visitor picks their society and flat, sees a first design in 3D and talks to change it |
| `engine/` | the shared engine: the canvas run headless in Node, the design brief format, design checks |

This repository holds the code only. It does not run as it is: the catalogue (units, finishes, 3D models,
pictures), every price, the pricing and quote rules, plans, documents and keys are not included.
The third-party libraries in `prototype-3/js/lib/` (three.js, Konva) keep their own licences.
