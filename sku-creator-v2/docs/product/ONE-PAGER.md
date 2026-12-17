# SKU Creator V2: one-pager

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Status: active (built in phases 0 to 6 from 4 Nov 2026, the 3D platform on 14 Nov, SpaceCraft's whole catalogue on 15 Nov, uploaded real models on 23 Nov), 73 features built, 24 partial, 0 planned, 2 dropped (from SPEC.html, 10 Dec 2026).

## The business case

- **The problem today.** HomeLane's catalogue sits in 3 systems: Nucleus (modular), Valence (traded goods) and the Asset Platform (3D). In Nucleus a person types every rate, markup and mapping, and nothing checks a price against the margin floor. A module like an existing one takes hours to set up (HomeLane's own documents and handover recordings, `docs/nucleus-today/`; not measured here).
- **The cost in SKU Creator v1, measured on a copy.** A price is frozen per SKU version, so a cost change means re-versioning SKUs (148 for the margin floor, 106 for the load rules). A release waits about 10 hours, then a 15 to 22 minute gate (`phase0/RESULTS.md`). The engine is not the bottleneck: gaps a person must fill, the Category check and the release are.
- **Why this approach.** Keep Nucleus's shape, but price every configuration on request from rows in price versions, let agents draft and people approve on the same screens, and tell the apps by a feed instead of numbered releases.
- **The value if it works**, measured by time to live, wrong prices caught, items re-versioned per cost change and margin per project:
  - A new item live in every app in 5 minutes (the goal; not yet run end to end on real Claude). Measured: approval to SpaceCraft's palette in 4.1 s.
  - A cost change re-versions no item (measured: a laminate change moved 173 items, no SKU re-versioned).
  - Margin per project: journey 02's synthetic design came out higher on Nucleus's bill than on v1's costs.

## What it is

One catalogue, run by people and agents, priced by one engine. Every change is proposed, checked, approved by a second person and published as one event. It holds 33,084 live items: Nucleus's modules and the HomeLane Store's items.

- Prices any item at any setting from price version rows (Nucleus's bill for modular, the store's selling price for the rest); cities and brands as multipliers on one Bengaluru price.
- Takes in Nucleus's dumps, the store's catalogue and SAP extracts, every error decided by a named rule.
- Changes many items as one change set, approved and undone as one.
- Draws any module for the factory: 3D with every hole, cut list, BOM, DXF, SAP lines, drilling programs.
- Agents on Claude draft, check and answer (Ask V2 for everyone); they never approve, publish or undo.
- A 3D platform: every live item has a 3D status; models built by code, drawn by Claude to store photos, or uploaded (3D Studio's real beds), then checked.

## Who uses it

- **Admin (PD):** people, roles and the approval policy; acts on anything.
- **Approver:** passes what others made, never their own (four eyes).
- **Creator, Category, Procurement, D2M, Pricing:** make items, masters, costs, rules and prices within their role.
- **Core design:** checks in every new module before an approver sees it.
- **Viewer:** the Catalogue and Ask V2, never a cost.
- **Sales managers:** approve discount requests up to their limit (not yet called by Homebook).
- **Agents:** draft and propose under their own names.

## How it fits

- Reads v1 only on a copy (`npm run phase0:clone`, :4191); never writes v1.
- Reads Nucleus's dumps, the HomeLane Store's public pages and SAP extracts.
- Hands SpaceCraft v3 and v4 its catalogue (Catalogue menu; since 15 Nov `npm run spacecraft:export`, read by default, with V2's units, sofas, beds, appliances and store pieces).
- Keeps 3D Studio's real beds, uploaded as "3D Studio", and shows them in place of its own models.
- Is SKU Creator V3's read-only reference (the construction system brief, `docs/construction-system.md`).
- Receives each SpaceCraft design's lines on V2 for project profit.
- Hands the factory planner (Factory Alterego) its no-cost snapshot and its geometry code.

## Where it stands

- **Built:** engine, price versions, feed, screens with undo, roles, change sets, Nucleus and the store in, price gaps closed by rule, Configurator, Drawings, Ask V2, Postgres service, SpaceCraft's whole catalogue, uploaded 3D models.
- **Partial:** other cities (not live), SAP (no real extract yet), machine programs (never run on a machine), 3D platform (steps 1 to 3 and uploads; Claude only for kinds with a design type), discounts (steps 1 to 4 of 7), phase 6 (the 20 real orders wait for Nucleus's output).
- **Proven by:** 289 named tests in 54 files, 6 live agent evals, `npm run continuous` on copies.
- **Biggest open risk:** costs are partly assumed (store items from HDS lines until Valence gives buying prices), and the 5 minute goal has not been run end to end on real Claude.

## Read more

- [PRD](PRD.md)
- [Data model](ER.md)
- [Tests](TESTS.md), [Agent evals](EVALS.md), [Changelog](CHANGELOG.md)
- [SPEC.html](../../SPEC.html), [README](../../README.md)
- [The original spec](../v2-catalogue-and-pricing.md), [architecture](../v2-architecture.md), [as built, 8 Nov](../prd.md)
