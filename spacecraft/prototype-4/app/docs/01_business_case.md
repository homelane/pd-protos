# SpaceCraft Alterego — Business Case (One-Pager)

**Author:** Priyadeep Sinha · **Created:** 3 Aug 2026 · **Updated:** Aug 2026 (as-built) · **Status:** Prototype built (vision demo) · **Confidential**

---

## The one line

An AI-first home-design system that lets a first-week designer walk a customer through a complete, priced, presentation-ready home — 2D plan, live 3D, a world-class quotation, and a shareable deck — in a single sitting, work that today takes a trained expert days.

## The problem

Interior design output is bottlenecked on the designer, not the customer.

- **The tool needs an expert.** Current 3D software has a steep learning curve; new-designer ramp is measured in weeks and quality stays uneven, capping how fast we grow the bench.
- **Requirements get lost between the customer and the canvas.** What the customer wants lives in notes, calls and memory, then gets manually re-interpreted into a design. Rework eats the cycle.
- **Design and production speak different languages.** The 3D design and the BOQ/BOM are assembled separately; manual translation means pricing errors and margin leakage that surface in production.
- **Design and OMS drift apart.** When the design isn't the single source of truth, order data is re-keyed — two systems, reconciliation overhead, downstream disputes.

Net: long cycles, heavy dependence on senior talent, quoting errors, a fragile design-to-order seam — and, most costly, customers who leave the first meeting undecided.

## The idea

A guided, AI-assisted environment built around the company catalogue, so the hard parts are automated and the designer *curates* instead of *constructs*.

1. **AI requirement capture.** A structured store-visit intake becomes a sharp brief (space, family, budget, style, must-haves) the system can act on.
2. **AI auto-layout — the "Design Reveal."** From the brief, the system builds a first-pass home from the empty shell — modular core, services and furniture placed by rules — staged and narrated in the designer's voice.
3. **Designer curation, not construction.** The designer edits an 80%-there design with catalogue-native, snap-together components, in 2D and live 3D.
4. **One model, all outputs.** The same design drives the 2D plan, the live 3D, the quotation (BOQ), and the priced material picture (BOM) — no re-keying.
5. **Win the room.** A shared designer-and-customer quotation plus a downloadable presentation close the first meeting.

## What is built today (prototype)

A high-fidelity, filesystem-run vision demo (`prototype-3/editor.html`) — no production backend:

- **Intake → brief → persona → auto-fit** across sample customers, with a **searchable customer picker** and **CRM-style pipeline stages** (new lead / qualified / store-visit → design-ready); a beautifully structured **customer Brief** (their way of life + what it means for us to deliver).
- **Live 2D plan + interactive 3D view** (Three.js): dollhouse orbit, **SketchUp-style wall cutaway**, open **balconies**, procedural material textures, and **feature wallpaper** behind the hero pieces.
- **World-class quotation — one shared view** for designer and customer: purpose-led summary, embedded **3D renders**, room-by-room line items split into **Accepted (in the quote)** vs **Recommended (optional)** across modular, services *and* loose furniture, the headline number (list → saving → payable incl. GST), and **live Phase 1 / Phase 2** staging.
- **Budget reconciliation = a live materials calculator:** Fit-to-budget re-grades units to a target (no items removed), then every unit has a grade selector that re-prices live.
- **Presentation + email:** a full-screen **presentation deck**, emailable as an HTML presentation with a **PDF** rendered from the 3D, wired to the **ZeptoMail** send path.
- **Pricing calibrated to two real HomeLane quotes:** high list → design/PM fee → per-bucket discounts (modular budget-steered; loose and services each in their own band) → GST-inclusive payable; **material grades incl. a pre-lam value tier** give genuinely different price flavours per customer.
- **Data-separated, API-ready architecture** (`HLData`): catalogue, personas and rate card live as swappable data behind the engine; HomeLane-branded UI.

## Real vs. pending

- **BOQ:** ✅ the quotation is a live, itemised BOQ.
- **BOM:** ⚙️ computed per unit for pricing, **not yet exported**; **cutlist** not built (both buildable from the parametric geometry).
- **Photoreal renders:** today the 3D snapshots are real-time WebGL; **photoreal** is a fast-follow via screenshots → an image model (img2img / depth-ControlNet) into the same render slots (one backend hop).
- **OMS sync:** not built; one-way (design → OMS) at production hand-off is the target.
- **Live LLM intake:** personas are pre-authored (deterministic) for the demo; live transcript→brief extraction is the front-of-flow fast-follow (the engine that consumes it is ready).

## Why now / why us

- **Catalogue is our moat.** Every element is catalogue-drawn, so AI suggestions are always buildable and priced — not generic renders we can't fulfil.
- **We own the whole chain.** Design, materials, manufacturing, installation already sit under one roof; closing the design-to-OMS seam is an integration only we can.
- **AI has crossed the threshold.** Requirement understanding, layout generation and structure-preserving image models are now reliable enough to put a strong first draft — and a photoreal path — in front of a designer.

## What it's worth (illustrative, to be validated)

| Lever | Today | Target | Why it matters |
|---|---|---|---|
| First-meeting conversion | Customer leaves undecided | Concept + renders + quote in the room | The headline outcome |
| Designer ramp time | Weeks to competence | Days to first production design | Scale the bench without scaling training |
| Design cycle time per home | Baseline | Materially faster first pass | More designs per designer per month |
| BOQ/BOM accuracy | Manual, error-prone | Generated from one model | Protects margin, fewer production surprises |
| Design-to-OMS reconciliation | Manual re-keying | Unified sync | Removes a class of disputes and rework |

**Primary business case:** win the customer in the **first meeting** — they leave with a 2D concept, a live 3D of their home, renders, and a clear, trustworthy quotation, and choose us. Speed, capacity and margin protection are the compounding second-order wins.

## Locked decisions (as-built)

1. **Primary goal: first-meeting conversion.** Same-meeting concept, renders and quotation. Speed/efficiency is the enabler, not the headline.
2. **The build is a vision demo first** — high-fidelity, clickable, no production backend. See [03_prd_decisions.md](03_prd_decisions.md); as-built detail in [04_canvas_build.md](04_canvas_build.md).
3. **Live 3D is in.** *(Supersedes the original "2D-only, no live 3D editor" decision.)* The prototype ships an interactive 3D view alongside the 2D plan; renders are real-time WebGL snapshots today, with photoreal as the fast-follow.
4. **OMS sync: one-way** (design → OMS) at production hand-off; bi-directional is a fast-follow.
5. **Whole-home** is the unit of design.

---

*Living document — kept in sync with the as-built prototype ([04_canvas_build.md](04_canvas_build.md)) and rate card ([05_pricing_ratecard.md](05_pricing_ratecard.md)).*
