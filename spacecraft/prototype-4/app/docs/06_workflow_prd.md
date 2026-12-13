# SpaceCraft — Experience & Workflow PRD

**Author:** Priyadeep Sinha · **Date:** Aug 2026 · **Status:** For review · **Confidential**

> **What this document is.** A classic, **technology-agnostic** PRD describing the *workflow* — what happens at each stage of the customer journey, **how the system understands what to do**, and **the human–system interfaces** that make it work.
>
> **What it is not.** An implementation spec. How the prototype does these things (Konva/Three.js, a persona engine, procedural pricing, filesystem data) is documented separately in [04_canvas_build.md](04_canvas_build.md). The real system may implement any of this very differently — different models, services, and infrastructure. Treat every stage below as a **capability and an interface**, not a technology choice.

---

## 1. The outcome we are designing for

**Win the customer in the first meeting.** They should leave with a 2D concept of their home, a view of how it will look, and a clear, trustworthy quotation — and choose us. Everything in the workflow serves that, with two compounding second-order wins: a designer bench that ramps in days not weeks, and a design that is the single source of truth for pricing and production.

Three experience principles run through every stage:

1. **One shared view.** The designer presents from the exact surface the customer sees. No separate "internal" and "customer" versions to reconcile.
2. **The designer is the expert; the system is invisible.** To the customer it must feel like the designer did the work. The automation, personas and reconciliation live in the designer's cockpit, never in front of the customer.
3. **Accepted vs recommended.** At every point the system separates what the customer has *committed to* from what we're *suggesting*. The quote is only what they accepted; recommendations are optional and never inflate the price.

---

## 2. Actors

| Actor | Who | Role in the workflow |
|---|---|---|
| **Customer** | The homeowner (often a couple/family; a decision made together) | Expresses needs; experiences the reveal, quote and presentation; decides. |
| **Inside Sales (ISA)** | First-touch tele/relationship agent | Captures the lead and intent; qualifies; books the visit. |
| **Salesperson / RM** | Store or relationship manager | Deepens qualification (budget, occupants, timeline); owns the relationship. |
| **Designer** | In-house design expert (target: productive in week one) | Runs the requirement capture, curates the auto-generated design, walks the customer through it, closes. |
| **The System** | SpaceCraft | Captures requirements, proposes the design, prices it, produces the quote/presentation, and feeds production. Treated as a first-class actor below. |
| **Production / OMS** | Manufacturing + order management | Consumes the approved design as BOQ/BOM/cut list (downstream; largely out of v1 scope). |

---

## 3. The journey, stage by stage

Each stage answers three questions: **what happens**, **how the system understands what to do**, and **the human–system interface**.

### Stage 0 — Lead capture (ISA)
- **What happens.** An inbound or referred lead is logged: who they are, the home (config, project), and a first read of intent.
- **How the system understands.** It records the lead as a structured record and marks its **pipeline stage** ("new lead"). It knows this customer is *not yet designable* — there is no brief, so no design or price is attempted.
- **Interface.** A lightweight **lead-capture form / CRM record** (human → system). The lead becomes selectable everywhere downstream by name or ID.

### Stage 1 — Qualification (Sales)
- **What happens.** A sales conversation adds budget range, occupants, timeline, and early leanings; the store visit is booked.
- **How the system understands.** It enriches the record and advances the stage to "qualified." It still holds back from designing — it now has *shape* (budget band, household) but not the *brief*.
- **Interface.** A **qualification capture** view (human → system) and a **pipeline list** the team can filter by stage.

### Stage 2 — Requirement capture → the Brief (Designer + Customer, at the visit)
- **What happens.** The heart of the front end. Through a guided conversation (and, in a mature system, the store-visit walkthrough itself), the customer's expectations are captured: lifestyle, who lives here, must-haves, budget discipline, style, materials, and per-room needs.
- **How the system understands.** It converts an unstructured conversation into a **structured brief** — a consistent set of fields the rest of the system can act on:
  - *Lifestyle & purpose* (who they are, how they live, the emotional goal of the home).
  - *Non-negotiables* (the things that must be true).
  - *Budget* (all-in target + how strict).
  - *Style & materials* direction (finish, counters, quality posture).
  - *Per-space needs* (kitchen use, bedrooms, storage, accessibility, hosting…).
  - *Furniture & services* the customer **requested** (accepted) vs. what we'll **recommend**.
  It also captures a **read of the customer** (their disposition — value-led, statement-led, detail-led, time-led) that tunes later suggestions. Crucially, the brief is the **durable, auditable instruction** that drives everything downstream — not the conversation itself.
- **Interface.** Two surfaces: a **requirement-capture** experience (human → system) and the **Brief** — a structured, readable summary usable by *both* a designer and a salesperson, split into **"who they are"** (their way of life) and **"what this means for us to deliver."** The raw conversation/transcript is available but folded away by default.

### Stage 3 — Auto-design ("the Design Reveal")
- **What happens.** From the brief, the system builds a first-pass home from an empty shell — the modular core, the agreed services, and the requested furniture — placed room by room. It is presented as a staged, narrated reveal.
- **How the system understands.** It turns the brief into **design intent**: which rooms get what, the starting material grade and finish, which services are in, which furniture is requested. It then **places** everything using spatial rules (circulation, clearances, adjacencies, where cabinetry vs. openings can go) and the **catalogue** as the grounding constraint — so every element is real, buildable and priced, never a generic render we can't fulfil.
- **Interface.** The **reveal** (system → customer): a first-person, designer-voiced walkthrough that ties each decision back to what the customer *said*. It is customer-facing and free of any machinery — the customer experiences their home taking shape, credited to their designer.

### Stage 4 — Co-design / curation (Designer, live with the Customer)
- **What happens.** The designer refines an 80%-there design rather than modelling from scratch — swapping finishes, resizing, adding or removing pieces, exploring the space in 2D and in an interactive 3D view.
- **How the system understands.** Every edit updates a **single design model**; the plan, the 3D, the materials picture and the price stay in lockstep. The system keeps enforcing buildability (catalogue-native, snap-together components) so the designer can't create something un-manufacturable.
- **Interface.** The **designer cockpit / canvas** (human ↔ system): a 2D plan editor, a live 3D walkthrough for the customer (with a "see inside" cutaway and real-feeling materials), a furniture library, and a per-room properties panel. This is where curation happens.

### Stage 5 — Pricing & budget reconciliation (Designer, often with the Customer)
- **What happens.** The design carries a price the moment it exists. When the number needs to move, the designer reconciles it to the customer's budget — transparently.
- **How the system understands.** It maintains a **commercial model**: a credible list price, a design/PM fee, and **calibrated discounts** that land the payable on the customer's budget without ever removing items. It can also re-specify materials (grade up/down) to move the *list* itself, and it distinguishes the deep-discount core from lighter-discount categories so the number never looks arbitrary.
- **Interface.** A **reconciliation / materials calculator** (human ↔ system): enter a target and the system proposes the material changes to hit it; then the designer can hand-tune any single unit's material and watch the price and the target-gap update live — with a full, per-unit view of *what changed and what each change saved*.

### Stage 6 — The quotation & presentation (Designer → Customer)
- **What happens.** The designer presents the home and the number, and leaves the customer with something to share.
- **How the system understands.** It translates the design + brief into a **customer-forward narrative**: it leads with the *purpose* the customer walked in with ("everything you asked for"), shows the home in 3D, lays out the build room by room, and states the number with the saving framed positively. It knows which items are **accepted** (in the price) vs **recommended** (optional add-ons), and it can stage the accepted scope into **Phase 1 / Phase 2** with rates held.
- **Interface.** Three surfaces, all customer-facing and all the *same* underlying quote:
  - the **shared quotation** (designer presents = customer sees);
  - a **presentation deck** the designer walks through;
  - a **take-home** (an emailed presentation + a PDF) the customer can share with others.
  The quote is trust-building: itemised, transparent, configurable, designer-signed.

### Stage 7 — Decision & close (Customer)
- **What happens.** The customer commits — the whole scope, or Phase 1 now with the rest held.
- **How the system understands.** It captures the accepted scope and the phasing choice; recommendations remain optional until explicitly accepted; rates are held for a defined window so waiting isn't penalised.
- **Interface.** A **staged-payment / commitment** view and clear "what happens next" (payment milestones, timeline, warranty, single point of contact).

### Stage 8 — Hand-off to production & OMS (System → Production)
- **What happens.** The approved design becomes the manufacturing instruction and the order.
- **How the system understands.** Because the design *is* the single source of truth, the system can emit the **BOQ** (what the customer buys), the **BOM** (what it's made of), and a **cut list** (panel-level manufacturing detail) from the same model — no re-keying — and sync the order one-way to the OMS.
- **Interface.** A **production export** (system → production) and an **OMS sync** (system → system). *(This is the downstream edge of v1; the front-of-flow value is proven first.)*

---

## 4. How the system "understands what it needs to do"

Stripped of technology, the intelligence is a pipeline of five moves. Each is a capability with a clear input and output, and each can be swapped for a better implementation later.

1. **Capture** — turn an unstructured conversation into signal. *In: what the customer says and shows. Out: raw, attributed observations.*
2. **Structure** — resolve those observations into a **brief**: a consistent ontology of needs (lifestyle, non-negotiables, budget, style, materials, per-space needs), with two critical distinctions baked in — *stated vs inferred*, and *accepted vs recommended*. *In: observations. Out: an auditable brief.*
3. **Decide** — map the brief to **design intent**: which spaces, which catalogue elements, what grade/finish, which services, which furniture — always constrained by the **catalogue** (only buildable, priced things) and by **spatial rules** (circulation, clearances, adjacencies). *In: brief. Out: a design specification.*
4. **Generate & price** — realise the specification as a placed design and a commercial model (list → fee → calibrated discount → budget-aligned, tax-inclusive payable). *In: specification. Out: a priced design model.*
5. **Narrate** — re-express the design and brief as a **customer-forward story** (purpose first, the home in 3D, the number framed as value) and as **production instructions** (BOQ/BOM/cut list). *In: priced model. Out: the quote/presentation and the manufacturing hand-off.*

**Why the catalogue is the linchpin.** Grounding every decision in our own catalogue is what makes the output *trustworthy*: suggestions are always things we can build and price, so the design, the quote and the order are the same thing seen three ways.

**The single-source-of-truth loop.** Human edits (curation, reconciliation) feed straight back into the one design model, and every output — 2D, 3D, quote, BOM — regenerates from it. There is no translation step to drift.

---

## 5. Human–system interfaces (the surfaces we build)

Grouped by direction, because that determines the design bar for each.

**Human → System (capture & control)**
- **Lead & qualification capture** (ISA/Sales): structured, fast, low-friction.
- **Requirement capture** (Designer): guided, conversational, forgiving.
- **Designer cockpit / canvas** (Designer): the 2D/3D editor, furniture library, per-room properties, reconciliation/materials calculator. Density and power are fine here — it's the expert's workspace.

**System → Human (understanding & persuasion)**
- **Pipeline & customer picker** (team): find any customer by name/ID/project; see who's a new lead vs qualified vs design-ready.
- **The Brief** (Designer/Sales): the customer's world + what we must deliver, readable at a glance.
- **The Design Reveal, the shared quotation, the presentation deck, the take-home email/PDF** (Customer): the persuasion surfaces. These carry the highest craft bar — beautiful, on-brand, designer-credited, machinery-free.

**System → System (fulfilment)**
- **Production export** (BOQ/BOM/cut list) and **OMS sync**.

**Interface design rules that hold across surfaces**
- The customer-facing surfaces and the designer's presenting surface are **the same artifact**.
- Nothing that exposes the automation (personas, discount mechanics, reconciliation) appears on a customer-facing surface.
- Every price is **itemised and configurable**; recommendations are visibly separate from the accepted quote.
- A pre-design lead degrades gracefully — the system shows what's known and says, plainly, that there's nothing to design yet.

---

## 6. Stage → capability → interface (at a glance)

| Stage | Primary actor | System understands / does | Human–system interface | Key output |
|---|---|---|---|---|
| 0 Lead | ISA | Log lead; mark "new lead"; withhold design | Lead capture; pipeline | Lead record |
| 1 Qualify | Sales | Enrich (budget, household); "qualified" | Qualification capture; pipeline | Qualified lead |
| 2 Brief | Designer + Customer | Conversation → structured brief; read the customer; accepted vs recommended | Requirement capture; **the Brief** | The brief |
| 3 Auto-design | System → Customer | Brief → design intent → placed first-pass (catalogue + rules) | **Design Reveal** (narrated) | First-pass home |
| 4 Curate | Designer | One model; enforce buildability; keep everything in lockstep | **Canvas** (2D + live 3D) | Refined design |
| 5 Price | Designer (+Customer) | List → fee → calibrated discount → budget; per-unit re-spec | **Materials calculator / reconciliation** | Reconciled price |
| 6 Quote & present | Designer → Customer | Purpose-led narrative; accepted vs recommended; phasing | **Shared quote · deck · email/PDF** | The quotation |
| 7 Decide | Customer | Capture accepted scope + phase; hold rates | Commitment / payments view | Signed scope |
| 8 Fulfil | System → Production | Emit BOQ/BOM/cut list; one-way OMS sync | Production export; OMS sync | Manufacturing order |

---

## 7. Success measures

- **Primary:** first-meeting conversion rate (customer leaves with concept + renders + quote, and chooses us).
- **Enablers:** designer ramp time (weeks → days), design cycle time per home, designs per designer per month.
- **Guardrails:** quote/BOM accuracy (generated from one model), design-to-order reconciliation effort (→ zero).

---

## 8. Scope & non-goals for this document

- **In focus:** the workflow, the reasoning stages, and the interfaces — as capabilities.
- **Out of focus (deliberately):** the specific models, rendering approach, data stores, and infrastructure — those are implementation choices that will differ from the prototype and are tracked in the build spec.
- **Downstream, later:** bi-directional OMS sync, photoreal marketing renders as a live step, freeform/non-catalogue modelling, multi-designer co-editing, customer self-serve.

---

## 9. Open questions

1. **Requirement capture modality.** How much is conversational/assisted vs. form-driven at the visit — and how much can the store-visit walkthrough itself feed the brief?
2. **Confidence & review.** When the system infers rather than is told, how is that surfaced for the designer to confirm before it drives the design or the price?
3. **Photoreal renders in the flow.** Is a "make it photoreal" step a first-meeting capability or a fast-follow (real-time views now, photoreal shortly after)?
4. **Recommendation policy.** How aggressive should Zone-B recommendations be, and how are they surfaced without undermining trust in the accepted number?
5. **Production hand-off timing.** Does BOQ/BOM/cut-list generation happen at quote time (for transparency) or only at order confirmation?

---

*Companion documents: business case ([01_business_case.md](01_business_case.md)) · as-built prototype spec ([04_canvas_build.md](04_canvas_build.md)) · pricing rate card ([05_pricing_ratecard.md](05_pricing_ratecard.md)).*
