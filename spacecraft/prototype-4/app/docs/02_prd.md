# SpaceCraft Alterego — Product Requirements Document (PRD)

**Author:** Priyadeep Sinha · **Date:** 3 Aug 2026 · **Version:** 0.3 (Draft for review) · **Confidential**
**Anchored on:** [01_business_case.md](01_business_case.md) · **Decisions log:** [03_prd_decisions.md](03_prd_decisions.md)

> **v0.3 reshape — progressive enrichment.** The transcript is no longer the spine. The system **always holds a credible, budget-fit design and sharpens it as more signal arrives**: minimal intake → swipe preferences → base design → optional transcript personalisation → **AI budget reconciliation**. Two mechanics are now first-class: (a) **swipe-based taste capture** on full-room images, producing **2–3 lifestyle-archetype** variants; (b) **AI budget reconciliation** that keeps the essentials and trims/reconfigures the excess to fit budget, using natural-language logic over catalogue data, not hard-coded rules. The experience is a **living canvas**: one design that visibly transforms through each stage, not a slideshow of screens.
>
> **Still standing from v0.2.** Two decoupled activities — **Generation** (back-stage, efficient) and the **First Experience** (front-stage, conversion). North star: **conversion in the first meeting**. Output is **2D + layout-faithful renders** (3D optional, derived), no live interactive 3D editor. The quotation is the commercial centrepiece.

---

## 1. Summary

SpaceCraft Alterego turns a customer's first meeting into a decision. It begins with the little we know — apartment config, size, a budget ask, and maybe a floor plan — and enriches from there. The customer **swipes through full-room images** to reveal their taste, and the system generates a **first 2D design in 2–3 lifestyle-archetype options** (viewable in 3D). If a walkthrough **transcript** exists it is layered on to personalise the design; if not, the swipe-driven design stands on its own. Then **AI budget reconciliation** fits the design to the real budget — keeping the essentials and trimming or reconfiguring the excess through natural-language logic over the catalogue. The designer adds light colour, and the system produces a **simple, block-based quotation** with clear options. Throughout, the interface is a **living canvas**: the design visibly transforms as each signal lands, so the intelligence is legible, not narrated.

The product's job is to **win the customer in meeting one**. The system always has a showable, budget-fit design; every stage makes it sharper.

## 2. Goals, non-goals, metrics

### 2.1 Goals

- **G1. Convert in the first meeting.** Deliver a concept + renders + quotation the customer can say yes to, in one sitting.
- **G2. Make the value and trust unmistakable.** The customer clearly grasps what they are getting, the value-add, and why our process is trustworthy, with SpaceCraft doing that work.
- **G3. Efficient generation.** A credible first 2D + renders is produced fast and reliably enough to happen live in the meeting.
- **G4. Effortless quoting.** The designer can assemble and adjust a clear quotation, including custom and made-to-order items, with minimal effort.
- **G5. Consumable quotation.** The customer understands exactly what they pay for, block by block, with easy ways to trade up or down.

### 2.2 Non-goals (this phase)

- Live interactive 3D editing (design is authored in 2D; renders are a back-stage output).
- Full production BOM and OMS handoff as part of the *first experience* (these belong to the post-conversion stage; see §6.6, kept but out of the meeting flow).
- Photoreal, fully-custom architectural visualisation beyond what the render pipeline reliably produces.
- Multi-designer co-editing, customer self-serve.

### 2.3 Success metrics

Conversion is primary; everything else is an enabler or guardrail.

| # | Metric | Type | Why |
|---|---|---|---|
| M1 | **First-meeting conversion / win-rate** | **Primary** | The whole point |
| M2 | Time to concept-in-meeting (inputs → 2D + renders) | Enabler | Must fit inside a live meeting |
| M3 | Render turnaround and reliability (success rate, time) | Enabler | Renders carry the visual persuasion |
| M4 | Designer effort to produce a quotation | Enabler | "Easy to plug in a quotation" |
| M5 | Quote acceptance and trade-up rate | Signal | Tells us the tiering works |
| M6 | Designs/quotes per designer (capacity) | Secondary | Compounding business win |

Targets set at kickoff once we baseline the current first-meeting process.

## 3. Personas

- **The Customer (audience of the experience).** Not a user of the tool, but the person it must persuade. Needs clarity, confidence, and a sense of "this is *my* home."
- **Primary user: the Designer (beginner to mid).** Runs the meeting with SpaceCraft, curates the generated 2D, adds colour, assembles the quotation. Needs the system to do the heavy lifting and to make quoting trivial.
- **Secondary: Sales / Account owner.** Owns the commercial relationship; may co-run the meeting. Cares about conversion and quote clarity.
- **Back-stage: Generation pipeline (system).** Not a person; the automated activity that produces the Expectation Document, the 2D, and the renders.
- **Later-stage consumers:** Production and OMS, downstream of conversion (out of the first-experience scope).

## 4. The two pillars

### 4.1 Generation (back-stage, automated, efficient)

The activity that turns raw meeting inputs into a first design. Deliberately separated from the experience so efficiency can be engineered here.

- **Inputs:** ingested meeting transcript; the catalogue items/"skills" the customer pointed to in the walkthrough; the floor plan; the budget; prior ideas/notes.
- **Step 1 — Expectation Document (internal, unseen).** A structured, machine-readable articulation of the customer's expectations. The customer does not see it; it is the input to design generation.
- **Step 2 — First 2D design.** A whole-home 2D layout assembled from the catalogue as a sensible combination for this home and budget, including placeholders for custom and made-to-order elements.
- **Step 3 — Layout-faithful renders.** Renders of the proposed home produced by a fast, reliable pipeline (hybrid: curated image library first, AI to personalise/fill; 3D-backed rendering permitted where needed for fidelity). Renders reflect the actual layout, not just a mood.
- **Efficiency is the design goal here:** reuse of patterns across similar floor plans/budgets, catalogue-combination presets, render caching and library reuse, batchable steps.

### 4.2 First Experience (front-stage, in the meeting, conversion)

The activity that wins the customer.

- The designer receives the generated 2D and renders as a **starting point**, not a blank canvas.
- The designer **curates**: adjusts the layout, swaps items, and adds **light colour/finish "for a sense"** (finish is a thin layer, not the hard part).
- The designer assembles a **simple, block-based quotation** with trade-up and trade-down options.
- Throughout, SpaceCraft actively conveys **what you're getting, the value-add, and why to trust the process** (the Trust & Value layer, §6.5).

## 5. End-to-end first-meeting flow (living canvas)

The design is a single persistent canvas that transforms through each act. It is always in a showable state.

1. **Intake (spec, not design).** Capture the basics (config, size, budget) and, from the floor plan, confirm the home spec: dimensions, window heights, openings. Show comparable HomeLane homes delivered in the society with their ballpark prices, so expectations start grounded. No aspirational imagery here.
2. **Taste (swipe, on the customer's device).** The customer swipes full-room images on their own tablet or phone. SpaceCraft receives the full liked/disliked set plus a generated taste and persona profile, and shows it building live.
3. **Concept.** The system produces the first 2D design in **2 to 3 lifestyle-archetype options** (Storage-maximiser / The entertainer / Calm minimal). The designer picks one; the canvas fills. Renders (real room imagery matched to taste) and an optional **transcript fork** personalise it.
4. **Studio.** The designer refines the design in the SpaceCraft workspace: full tool set, catalogue library, properties panel, and a light finish/colour layer for a sense of the home.
5. **Budget reconciliation (AI).** The real budget is applied. The system keeps the essentials and trims/reconfigures the excess to fit, live, with reasoning shown, and the price and canvas updating together. (Hero moment: a ₹20L intent fitted to a ₹9L budget.)
6. **Quote.** The system produces the block-based quotation with clear options; SpaceCraft frames value and trust.
7. **Decide.** Customer understands the offer and (goal) converts.
8. *(Post-conversion, later stage, out of first-experience scope):* detailed BOQ/BOM and one-way OMS handoff.

## 6. Functional requirements

### 6.1 Intake & taste capture

- **FR-INT-1.** Capture the minimal first inputs: apartment config, size, budget ask, and optional floor plan. This alone is enough to start.
- **FR-INT-2. Spec confirmation, not design.** Intake confirms the physical home spec from the floor plan: room dimensions, ceiling height, window heights and sizes, door openings, balconies. No design or aspirational imagery at this stage.
- **FR-INT-3. Comparable-home benchmark.** When a floor plan is present, show homes HomeLane has already delivered in the same or a similar society, each with its actual **ballpark delivered price**, so the customer's expectations are grounded from the start. This is reference data, not a design.
- **FR-SWIPE-1.** The swipe experience runs on the **customer's own device** (tablet or phone), not the designer's screen. The customer swipes left/right on **full-room style images**. No typing required.
- **FR-SWIPE-2.** What reaches SpaceCraft is the **aggregated result**: the full set of liked and disliked images, plus a **generated taste and persona profile** ("the understated modern family", style leanings, palette and material feel). This profile is the rule the system designs and sets finishes against.
- **FR-SWIPE-3.** The profile is a first-class object in SpaceCraft, fed into generation and available to the designer.
- **FR-CAP-3.** Ingest a walkthrough **transcript** as an *optional* enrichment input (see the fork, FR-GEN-8). The system must work without it.
- **FR-CAP-5.** All capture is low-friction and does not interrupt the flow of the meeting.

### 6.1b SpaceCraft studio (designer workspace)

SpaceCraft is the designer's tool. Once a design is generated, the designer works on it in a full studio.

- **FR-STUDIO-1.** Present the generated 2D as an editable canvas with a **tool set** (select, move, add, wall, finish, measure, text) visible and available.
- **FR-STUDIO-2.** Provide a **catalogue library** panel (browsable by category) to add elements to the design.
- **FR-STUDIO-3.** Provide a **properties** panel: select any placed element to see and edit its room, type, finish, and price.
- **FR-STUDIO-4.** Support applying a **finish/colour** across the design "for a sense", as a light layer (per FR-2D-3).
- **FR-STUDIO-5.** The studio is easy for a beginner designer; complexity stays hidden until needed.

### 6.1a Budget reconciliation (AI)

The intelligence centrepiece: fit the design to the real budget without a human re-quoting.

- **FR-BUD-1.** Given a target budget, reconcile the current design to fit: **keep the essentials, downgrade/reconfigure the enhanced, remove the non-essential**, until the total meets budget.
- **FR-BUD-2.** Reconciliation uses **natural-language logic over catalogue data**, not hard-coded rules — it reasons about what matters for *this* household and what can flex.
- **FR-BUD-3.** It is **legible**: the customer sees what was kept, what was simplified, and what was left out, each with a short reason.
- **FR-BUD-4.** It updates the **canvas and the price together**, live, so the trade-offs are visible, not buried in a spreadsheet.
- **FR-BUD-5.** It handles large gaps gracefully (e.g. a ₹20L intent to a ₹9L budget) by preserving a livable, essentials-first home and framing what can be added later.

### 6.2 Generation engine

- **FR-GEN-1.** Produce an internal **Expectation Document** from the inputs: rooms in scope, functional needs, style direction, budget posture, must-haves/no-gos, and the customer's pointed-to items. Structured and machine-actionable. Not shown to the customer.
- **FR-GEN-2.** Generate a **whole-home first 2D design** as a coherent catalogue combination appropriate to the home and budget, offered as **2–3 lifestyle-archetype options** (e.g. Storage-maximiser / The entertainer / Calm minimal) that interpret the taste profile differently. 3D is a derived view of the chosen option.
- **FR-GEN-3.** Represent **custom and made-to-order** elements (e.g. custom false ceiling, bespoke units, MTO furniture) as first-class placeholders in the design, not only catalogue SKUs.
- **FR-GEN-4.** Produce **layout-faithful renders** via the render pipeline (§6.3).
- **FR-GEN-5.** Generation is **fast and reliable enough to run live in a meeting** (see NFRs) and degrades gracefully (a partial or draft result rather than a failure).
- **FR-GEN-6.** Generation is **explainable**: key choices trace back to inputs ("added a tall pantry, heard 'we cook a lot'"), feeding the Trust layer.
- **FR-GEN-7.** Bake in **efficiency**: reuse of layout patterns, catalogue-combination presets, and render assets across similar homes.
- **FR-GEN-8.** **Transcript fork.** If a walkthrough transcript is available, personalise the generated design to it (adjust/add elements, shown with rationale). If not, the swipe-driven design stands. Generation must produce a credible design in both branches.

### 6.3 Render pipeline

- **FR-REN-1.** **Hybrid sourcing:** curated on-brand image library first; AI generation to personalise or fill gaps.
- **FR-REN-2.** **Layout-faithful:** renders reflect the actual generated/curated layout and selections, not a generic mood board. A 3D-backed rendering step is permitted where needed for fidelity, run headless/back-stage, never as a live editor.
- **FR-REN-3.** **Fast and reliable:** meets the render turnaround and success-rate targets (NFRs); reuses cached assets where possible.
- **FR-REN-4.** Covers the key rooms richly (kitchen, living, master) with lighter coverage elsewhere, matching catalogue depth.
- **FR-REN-5.** Re-render on meaningful design/colour changes, without blocking the designer.

### 6.4 2D design workspace (designer)

- **FR-2D-1.** Open the generated 2D whole-home design as the starting point.
- **FR-2D-2.** Curate: move/swap/add/remove elements, including adding custom/MTO items easily.
- **FR-2D-3.** Apply **light colour/finish** to give a sense of the home; finish selection is intentionally simple, not a full material-spec exercise.
- **FR-2D-4.** Changes flow into the renders and the quotation from one underlying design (one model, multiple outputs).
- **FR-2D-5.** The workspace is easy for a beginner designer; complexity is hidden by default.

### 6.5 Trust & Value layer

SpaceCraft must make the customer feel confident, this is a functional requirement, not decoration.

- **FR-TRUST-1.** **"We heard you → so we did this."** Surface the link between what the customer said/pointed to and what the design/quote contains.
- **FR-TRUST-2.** **Transparent pricing.** Every quotation block is clearly what-you-pay-for, no opaque lumps.
- **FR-TRUST-3.** **Clear options.** Show trade-up and trade-down alternatives plainly so the customer feels in control.
- **FR-TRUST-4.** **Why our process.** Convey what happens next and why the process is dependable (what they're getting, the value-add, the reasons to trust us).
- **FR-TRUST-5.** Delivered primarily in **natural language / text**, plain and confident.

### 6.6 Quotation

The commercial centrepiece. Simple to produce, simple to consume.

- **FR-QUO-1.** **Two-level, block-based:** organised by **Room → scope-within-room** (e.g. Kitchen → modular units / false ceiling / loose furniture), held to a "not a lot of detail, super clear" bar.
- **FR-QUO-2.** Each block shows plainly **what it is and what it costs**; the customer can see what they are paying for.
- **FR-QUO-3.** **Trade-up:** offer a package/option that moves a block (or the home) to a higher tier, framed as an easy step up.
- **FR-QUO-4.** **Trade-down:** offer clear ways to bring cost down (alternatives, value-engineering) without a sense of loss.
- **FR-QUO-5.** **Natural-language / text-first.** The quotation reads as clear language, not a raw spreadsheet.
- **FR-QUO-6.** **Custom & made-to-order** items are quotable with minimal designer effort (rate-card/template-driven; designer plugs in easily).
- **FR-QUO-7.** The quotation is **derived from the same design** the renders and 2D come from, so it never contradicts what the customer saw.
- **FR-QUO-8.** Shareable/leave-behind in a format the customer can consume after the meeting.

### 6.7 Post-conversion handoff (kept, later stage, out of first-experience scope)

- **FR-POST-1.** After the customer commits, expand the quotation/design into the detailed **BOQ/BOM** for production.
- **FR-POST-2.** **One-way** push (design → OMS) with a stable design reference for traceability.
- These are documented so the seam is designed for, but they are **not** part of the first-meeting experience this PRD centres on.

## 7. Data model and lineage (lightweight)

- **Single source design.** The 2D design is the authored artifact. Renders, the quotation, and (later) BOQ/BOM are all projections of it, so they cannot contradict each other or the renders the customer saw.
- **Lineage:** Inputs → Expectation Document → 2D Design → {Renders, Quotation} → (later) BOQ/BOM → OMS. A single design reference threads the chain.
- **Custom/MTO items** carry enough description + a price basis (rate-card/template) to appear in the design and be quoted.
- Versioning is lightweight for this phase; the quotation the customer accepts is captured as a pinned version.

## 8. Non-functional requirements

- **NFR-SPEED-1.** Generation (inputs → first 2D + renders) completes fast enough to run **live in a meeting** (target set at kickoff; order of minutes, not hours).
- **NFR-REN-1.** Render pipeline is **reliable** (high success rate) and **fast**; failures degrade to library/representative renders rather than nothing.
- **NFR-EASE-1.** A beginner designer can go from generated design to a finished quotation with minimal training.
- **NFR-CONSUME-1.** The quotation is understandable by a non-expert customer in minutes.
- **NFR-REL-1.** No loss of in-meeting work; the design and quote are recoverable.

## 9. Architecture (indicative)

- **Capture surface** — walkthrough browser + selection capture + transcript/floor-plan/budget intake.
- **Generation service** — Expectation Document builder, 2D layout generator, and the **render pipeline** (library + AI, optional headless 3D render). The efficiency core.
- **Design workspace** — the 2D curation + light-colour tool for the designer.
- **Quotation engine** — block/tier logic, custom/MTO rate-cards, natural-language rendering of the quote.
- **Trust & Value layer** — the content/UX that surfaces "we heard → we did," pricing transparency, options, and process.
- **Catalogue** — items, "skills," combination presets, render assets, and custom/MTO rate-cards.
- **(Later) Production + OMS adapter** — BOQ/BOM and one-way push.

Boundaries drawn so Generation (and its render pipeline) is replaceable/independently optimisable, per the "generation is a separate activity" principle.

## 10. Dependencies

| Dependency | Need | Risk if weak |
|---|---|---|
| Catalogue (items + "skills" + combination presets + render assets) | Structured, browsable, with imagery | Weak generation and renders. **Critical.** |
| Render capability (library + AI, optional 3D) | Fast, reliable, layout-faithful | The visual persuasion fails. **Critical.** |
| Floor plan input | Reliable way to bring the plan in | Blocks generation |
| Budget input | A figure/band | Weakens fit and quotation tiering |
| Custom/MTO rate-cards | Price basis for non-catalogue items | Can't quote custom easily |
| Transcript capture | Meeting transcript ingest | Weakens the Expectation Document |

## 11. Phasing

De-risk the two things that carry the experience: **generation speed** and **render fidelity/reliability**.

- **Phase 0 — Discovery.** Confirm catalogue/render assets, floor-plan and transcript intake, custom/MTO rate-cards; baseline the current first-meeting process; set M1–M6 targets.
- **Phase 1 — Vision demo (current build).** High-fidelity clickable prototype of the whole first-meeting flow on one scripted scenario, so leaders can visualise the tool. No production backend.
- **Phase 2 — Generation core.** Real Expectation Document + 2D generation + render pipeline (hybrid, fast, reliable) on real catalogue data.
- **Phase 3 — Quotation + Trust layer.** Block/tier quotation, custom/MTO, and the trust/value content, production-grade.
- **Phase 4 — Post-conversion handoff.** BOQ/BOM + one-way OMS.

## 12. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Generation too slow to run live | Kills the "in-meeting" promise | Separate, optimisable pipeline; presets/caching; graceful partial results |
| Renders not faithful or unreliable | Breaks trust ("that's not what I saw") | Hybrid sourcing; layout-faithful pipeline; fallback to library renders |
| Quotation too complex to produce or consume | Hurts conversion and designer ease | Two-level blocks, NL-first, easy custom/MTO entry; usability-tested |
| Custom/MTO hard to price | Gaps in the quote | Rate-card/template-driven entry from day one |
| Catalogue/render assets thin | Weak generation | Phase 0 asset audit; seed key rooms richly first |
| Conversion doesn't move | Misses the north star | Instrument the funnel (M1, M5) and iterate on the trust/quotation levers |

## 13. Open questions (Phase 0)

1. **Floor plan intake:** how does the plan enter the system today (format, source)?
2. **Transcript:** how is the meeting transcript captured and how clean is it?
3. **Render assets:** how much curated imagery exists, and what AI render capability is realistic for layout-faithful output?
4. **Custom/MTO pricing:** where do rate-cards/templates live and who owns them?
5. **Quotation format:** what does the customer-facing leave-behind need to look like?
6. **Trust content:** what proof points / process story should the Trust layer carry?
7. **Baseline:** current first-meeting conversion, so M1 has a target.

## 14. Glossary

- **Walkthrough / "skills"** — the guided tour of the catalogue's features per part of the house, shown to the customer.
- **Expectation Document** — internal, unseen, structured articulation of the customer's expectations; the input to generation.
- **Generation** — the back-stage, automated activity producing the Expectation Document, 2D design, and renders. Where efficiency is engineered.
- **First Experience** — the front-stage, in-meeting activity that curates the design and quotation to win the customer.
- **Render (layout-faithful)** — an image of the proposed home reflecting the actual layout, produced back-stage (library + AI, optional 3D), not from a live 3D editor.
- **Block (quotation)** — a Room → scope unit the customer sees priced.
- **Trade-up / trade-down** — the higher-tier package and lower-cost options offered against blocks.
- **BOQ / BOM** — detailed quantities/materials for production; post-conversion, out of first-experience scope.

---

*This PRD is a draft for review, not a build authorisation. Per the business case, no build begins until this document and its Phase 0 open questions are agreed and locked.*
