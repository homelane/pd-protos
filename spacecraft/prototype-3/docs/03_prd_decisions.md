# SpaceCraft Alterego — Decisions to Lock (Prototype scope)

**Date:** 3 Aug 2026 · **Status:** Open for decisions · Anchored on [02_prd.md](02_prd.md)

> **SCOPE CHANGE (3 Aug 2026, v2): Vision demo, not a working app.**
> Leaders need to *visualise the proposed tool*, so the deliverable is a **high-fidelity, clickable prototype** styled as close to the end-state product as possible. No real data model, persistence, or engines — screens are scripted around one realistic scenario.
> **Hero flow (the whole point of this build):** customer first meeting → **transcript ingested** → AI extracts a structured brief → **system auto-builds the base home design** (2D + simple 3D) with a live BOQ → clean handoff. Everything else is context chrome around that moment.
> Catalogue is **limited/illustrative**; visualisations are **basic** (clean floor plan + simple 3D blocks). This supersedes the "thin working slice" framing below for the first build.

> **PROTOTYPE UPDATE (3 Aug 2026, v3):**
> - **HomeLane brand system applied.** Lato typeface; Royal Blue `#284180` dominant (internal tool), Crimson Day `#E71C24` for primary CTAs and alerts; no green (positive/within-budget uses Royal Blue, over-budget uses Crimson); HomeLane Gem as the app mark. Follows the `hl-brand-guidelines` skill.
> - **Real imagery.** Swipe cards, taste thumbnails, and the render view use actual HomeLane interior renders (from the brand assets), not SVG placeholders. Pinterest was declined on copyright grounds; the HomeLane renders are on-brand and licensed. Stored in `prototype/assets/renders/`, so the prototype is now a **folder**, not a single file.
> - **Swipe is on the customer's device.** Framed as a tablet the customer uses; SpaceCraft receives the aggregated liked/disliked set plus a generated taste/persona profile (the "rule" it designs against).
> - **SpaceCraft Studio screen added.** A designer workspace: canvas with a full tool rail, catalogue library, and properties panel. Flow is now 7 acts: Intake, Taste, Concept, Studio, Budget, Quote, Decision.

> **Reframe (v1):** This is a **prototype**, not production. Guiding rule: no deep backend. Everything downstream of the design (catalogue, OMS, pricing rules, persistence) is **seeded or mocked**. We prove the *loop and the feel*, not the plumbing. We build and lock **section by section** in the order below.

## What "prototype" removes from the PRD

Deferred entirely (not built, mocked only):
- Real OMS integration → replaced by a **mock push** (show payload + simulated success + a sync-status screen).
- Catalogue *service* + versioning infra → replaced by a **seed catalogue** (a JSON file of representative items).
- Auth, roles, multi-user, audit infra → single local user, no login.
- Reliability/idempotency/scale NFRs → not applicable to a prototype.
- BOM depth (materials/parts explosion) → simplified or stubbed (see §6).

Kept, because they *are* the demo:
- AI intake, auto-layout, 2D + 3D, live BOQ, and the "sent to production/OMS" moment.

---

## The build order (each is a section we lock, then build)

0. **Foundation** (stack, data model, seed data)
1. **Requirement intake**
2. **Catalogue (seed)**
3. **Auto-layout**
4. **2D editor**
5. **3D view**
6. **BOQ / BOM**
7. **Mock OMS push + status**

---

## Section 0 — Foundation

| # | Decision | Recommended prototype default |
|---|---|---|
| 0.1 | Tech stack | React (HomeLane internal-tool standard) + a 3D lib (react-three-fiber / three.js) |
| 0.2 | Persistence | In-browser (local state + localStorage). No DB. |
| 0.3 | Data model | The single-source model from PRD §4 (Design Element joins geometry + commercials), held client-side |
| 0.4 | Deployment | Runs locally / as a shareable static build for demos |

## Section 1 — Requirement intake

| # | Decision | Recommended prototype default |
|---|---|---|
| 1.1 | Real LLM or scripted? | **Real LLM** for intake (this is cheap and shows the magic); auto-layout can be simpler (see §3) |
| 1.2 | Conversational or form? | Hybrid: a few guided questions, not a long chat |
| 1.3 | Brief fields (minimal set) | rooms in scope, budget band, style, family/lifestyle, must-haves/no-gos |
| 1.4 | Editable brief before generation? | Yes — always show the structured brief, editable |

## Section 2 — Catalogue (seed)

| # | Decision | Recommended prototype default |
|---|---|---|
| 2.1 | Format | Static JSON seed file |
| 2.2 | Room coverage | Whole-home *shape*, but seed **3 rooms richly** (e.g. kitchen, wardrobe/bedroom, living) + light coverage elsewhere |
| 2.3 | Item count | ~30–50 representative items, enough to make layouts look real |
| 2.4 | Item attributes | id, name, category, dimensions, price, finishes, simplified placement rule (e.g. "against wall", "needs floor") |
| 2.5 | Configurable products? | Keep simple: pick size variant + finish, not full parametrics |

## Section 3 — Auto-layout

| # | Decision | Recommended prototype default |
|---|---|---|
| 3.1 | Generative approach | **Heuristic/rule-based placement** seeded by the brief (fast, reliable for a demo), optionally LLM-assisted for item selection |
| 3.2 | Scope shown | Generate the seeded rooms end-to-end; other rooms stubbed |
| 3.3 | Explainability | Short per-placement rationale (nice differentiator, cheap to add) |
| 3.4 | Regenerate granularity | Per-room regenerate |

## Section 4 — 2D editor

| # | Decision | Recommended prototype default |
|---|---|---|
| 4.1 | Floor plan entry | **Pre-loaded sample floor plans** (2–3 to choose from). No draw-your-own in prototype. |
| 4.2 | Interactions | Place / move / rotate / delete from catalogue, with wall snapping |
| 4.3 | Validation feedback | Light: overlap + "off-wall" flags. Not full clearance engine. |
| 4.4 | 2D↔3D link | Shared model; edits reflect in both |

## Section 5 — 3D view

| # | Decision | Recommended prototype default |
|---|---|---|
| 5.1 | Fidelity | **Simple block geometry** (correct dimensions + finish colors/materials), not photoreal or detailed models |
| 5.2 | Editable in 3D? | **View + select only**; editing happens in 2D. Keeps scope tight. |
| 5.3 | Navigation | Orbit / pan / zoom the whole home |

## Section 6 — BOQ / BOM

| # | Decision | Recommended prototype default |
|---|---|---|
| 6.1 | BOQ | **Live**, derived from placed elements: item, qty, unit price, line total, home total vs budget |
| 6.2 | Pricing complexity | Simple (unit × qty). No tax/discount/package engine in prototype. |
| 6.3 | BOM | **Simplified**: show it's derivable (grouped materials/summary), not a full parts explosion |
| 6.4 | Export | On-screen + a simple export (PDF/CSV) if cheap |

## Section 7 — Mock OMS push + status

| # | Decision | Recommended prototype default |
|---|---|---|
| 7.1 | Integration | **Mocked**: build the structured Order payload, simulate a push, show success |
| 7.2 | Status view | A simple "sent to production / OMS" confirmation with the payload visible |
| 7.3 | Versioning | Lightweight: lock the design on push, show a version/order reference |

---

## The highest-leverage decisions — LOCKED (3 Aug 2026)

1. **Prototype fidelity: Hybrid.** Real LLM intake + real placement/BOQ logic; catalogue and OMS seeded/mocked.
2. **3D depth: Simple blocks.** Correct dimensions + finish colors, orbit/pan/zoom, view-and-select only.
3. **Catalogue scope: 3 rooms rich.** Kitchen + wardrobe/bedroom + living seeded richly (~30–50 items); other rooms light.
4. **Start point: Foundation + 2D canvas.** Stack + data model + seed catalogue, then a floor plan you can place items on.

With these locked, the per-section defaults in the tables above are adopted unless flagged. We now build **section by section**: I confirm the section's specifics, build it, you review, we move on.
