# OMS prototype: revision plan

**Purpose:** relook at the console built so far against everything learned from OrderWise, lock the decisions taken on 2026‑09‑12, define the edit model, and set the build order for the prototype and its intelligence extension.
**Prototype rule:** 3 to 4 customers, hand‑authored, perfected across stages. No large synthetic book. It exists to show what is possible.

---

## 1. Decision log

| # | Decision | Consequence |
|---|---|---|
| D1 | Final payment is collected after production, before dispatch. Dispatch Payment Milestone gates Dispatch. | Milestone model: booking 5% on value at booking; A1, A2 cumulative points; pre‑production tranche computed per order; balance gates Dispatch. Computation rule still to be ratified (D8). |
| D2 | Extend our own tool. The queryable layer sits on top of the console, not beside it. | One data model, one scope policy, one set of components. The console is revised first (section 2), then extended. |
| D3 | The OMS carries a button to an Intelligence surface. Past queries are logged and stored. Actions execute on the OMS surface. | Intelligence answers and points back; it does not become a second place to do work. |
| D4 | Data is created in the app. Customer arrives automatically from Salesforce; everything after that is added and revised in this interface. | The console needs an edit layer with role × stage × field permissions (section 3). |
| D5 | Work queue: Project Manager first, Designer second. | Phase 1 obligations authored for PM, then Designer. |
| D6 | The model never sees PII. Redacted always. Seeing PII means entering the app, entering the ID, and passing the role check, audited. | Section 5. |
| D7 | Semantic model ratified by the head of product and engineering with senior engineers. | Definitions group named. |
| D8 | Open: the pre‑production tranche computation (told as 50% woodwork + 100% services; does not reproduce the observed 59%). | Modelled as a per‑order stored tranche until ratified. |
| D9 | No Google Chat or WhatsApp delivery for now. But conversational data between customer and stakeholders is stored in our database and is part of what gets queried. | A Conversation entity joins the model and the corpus (section 6). |
| D10 | Prototype data: 3 to 4 customers across stages. | Section 4. |
| D12 | SpaceCraft Pro modelled as the design tool with a catalogue layer: modules composed of materials, finishes, hardware, accessories, appliances, services, each priced and mapped to input materials; design versions behind every quote and BOM; persona as a filter on the catalogue. | Semantic‑Model‑v1 §3d; open items 21 to 23. |
| D11 | One pass at the data from the ideal experience backwards, not from OrderWise forwards: the promise as told, why the date matters, tags, touch and next touch, pulse, decisions, what the customer must do, what the customer sees, room states, site constraints, escalations, change requests, touchpoint feedback, handoffs. | Semantic‑Model‑v1 section 7b. All terms [PROPOSED] until ratified; open items 13 to 17. |

## 2. Relook at the console: keep, change, remove

### Keep
- The shell: collapsible left panel, breadcrumb as the way back out, role‑scoped navigation, phone layout for PM.
- The information architecture: overview → city → person → home → task, every number a door.
- Scope applied in the data layer, not the UI. Extend it with field‑level masking (already mocked).
- The journey‑chaptered profile (mockup) as the home page: Identity, Spine, Now, chapters, back‑office fold.
- The timeline grammar: text in columns, text‑free bars, planned versus actual versus forecast. It matches OrderWise's own Plan tab almost exactly.
- The delay ledger idea: attribute delay to the task that added it, collapse consequences.
- Verdict before evidence, everywhere.

### Change
| What we built | What OrderWise shows | Change |
|---|---|---|
| Seven template trades as the order's stages | Three Plan phases (Design, Production, Installation) with 35 named tasks, each with planned, expected, actual, presence flag, delay reason | Replace trades with Plan tasks. Phases become the timeline's groups. Chapters 2 and 3 of the profile map to Design and Production+Installation. |
| Invented order stages | Order status vocabulary: Order Booked … Installed … Handed Over; Plan task states; drawing set states; gate states | Adopt OrderWise's states. |
| `predictedEnd` from a pace model | Expected Date per task, sometimes MANUAL | `expected` is a stored field with a source: derived, MANUAL, confirmed. Forecasting fills it only where OrderWise has none. |
| Eleven invented exception codes | Delay Reason per task, Final Design QC rejections with reasons, R2p Delayed events, Snags with types, Escalation tab, Notifications | Exceptions become a union of these real signals. No invented codes. |
| Fixed 10/45/95/100 milestones | 5 · A1 10 · A2 20 · pre‑production (computed) · balance before dispatch | Per D1. |
| One PM and one designer per order, one city | Twelve stakeholder roles in Sales, Design, Delivery; two showrooms | Adopt the stakeholder groups. City derives from showroom. |
| `HL‑BLR‑nnnnn` ids | Customer ID `City‑Letter‑10 digits`, Order ID 11 digits, SAP ids | Adopt. |
| 1,200 generated orders | | Four authored customers (section 4). |
| Exceptions view | | Becomes **Attention**: delayed tasks, QC rejections, open snags, unpaid gates, readiness gaps, notifications. Same queue shape. |
| Overview "Where homes are" by trade | | By Plan phase and task. "Why they are stuck" by delay reason, rejection reason, snag type. |
| Brand follows the order | | Keep. Three HomeLane customers, one DesignCafe, so theming stays demonstrable. |

### Remove
- The seed generator and its distributions.
- Sequence template durations and the `sequenceConfidence` machinery as built (the idea survives as the `source` on expected dates).
- Invented exception catalogue, invented owner roles, invented vendor names.

### Add
- Event ledger as the base table; state derived from it (OrderWise History is the shape).
- Edit layer with permissions (section 3).
- Conversations entity and corpus (section 6).
- Actors and provenance: systems as first‑class actors, artefact versioning, integration map, material funnel (sections 3a to 3c).
- Intelligence surface (section 7).
- PM obligations and action queue (section 8).

## 3. Edit model: who may change what, when

Draft for ratification. Legend: **E** edit · **V** view · **M** masked, reveal by role and audit · **–** hidden. Stages are OrderWise's Plan phases plus Pre‑OB and Handover.

### Field groups
Identity (name, ids, showrooms) · Contact (phone, email) · Requirements and lead fields · Quotes and price versions · Drawings · Design dates and MoM · Payments and gates · Stakeholders · Production and factory · Dispatch and site readiness · Installation, QC, warranty · Snags and rework · Plan dates (planned, expected, delay reason) · Conversations.

### Matrix (by role, across stages)

| Field group | Salesforce (system) | Order Desk | Designer | Community Mgr | Planner / Factory | Project Manager | Install QC | Leadership |
|---|---|---|---|---|---|---|---|---|
| Identity | creates | E | V | V | V | V | V | V |
| Contact | creates | M | M | M | – | M | – | – |
| Requirements, lead | creates | E (Pre‑OB) | E (Pre‑OB, Design) | E (Pre‑OB) | – | V | – | V |
| Quotes, price versions | – | V | E (Pre‑OB, Design) | V | V | V | – | V (totals) |
| Drawings | – | V | E (Design) | V | V | V | – | – |
| Design dates, MoM | – | V | E (Design) | E (Design) | – | V | – | V |
| Payments, gates | – | E (all stages) | V own tranches | V | V gate status | V gate status | – | V totals |
| Stakeholders | creates Sales | E | – | E (Design group) | E (Factory) | E (Delivery group) | – | V |
| Production, factory | – | V | – | – | E (Production) | V | – | V |
| Dispatch, site readiness | – | V | – | – | E dispatch dates | E readiness (Production, Dispatch) | – | V |
| Installation, QC, warranty | – | V | – | – | – | E (Installation) | E QC fields | V |
| Snags, rework | – | V | – | – | – | E (Installation, Handover) | E approval | V |
| Plan dates | – | E expected, delay reason | E Design tasks | – | E Production tasks | E Installation tasks | – | V |
| Conversations | – | V | E own | E own | – | E own | – | – |

Rules that sit under the matrix:
- **Stage locks fields.** A Design field is editable in Design and read‑only after Ready to Produce, unless a rework or change order reopens it, which is itself an event.
- **Every edit is an event** with actor, before, after and reason. This is what makes History complete and what the AI cites.
- **Some edits are gated actions**, not free text: marking a gate cleared requires a payment record; moving Handover requires a delay reason.
- **Salesforce creates, never edits after.** Anything Salesforce would change later arrives as a proposed change the Order Desk accepts.

## 3a. Actors and provenance: systems are actors too

The matrix in section 3 covers people. Most of what moves an order is not entered by a person. It is generated by one system and landed in another. So the edit model has three actor classes, and every object carries its **provenance**: who created it, who may change it, and how it gets replaced.

| Actor class | Members | What they do |
|---|---|---|
| **Systems** | Salesforce · SpaceCraft Pro · SAP · the OMS itself (System) | create and version artefacts, sync state, advance tasks when conditions are met |
| **People, by role** | Order Desk, Designer, Community Manager, Planner and Factory, Project Manager, Install QC, Leadership | collect information during onboarding, move the journey, confirm and approve, record reasons |
| **Customer** | the customer | signs (Wc Signed Off is in History as the customer), pays, confirms, converses |

### The integration map, as observed and as told

| System | Direction | What crosses | Evidence |
|---|---|---|---|
| **Salesforce → OMS** | inbound, creates | customer, lead and opportunity fields, order booking, address, both showrooms, sales stakeholders | History actor "Salesforce": Order Booked, Address Captured, city and showroom events |
| **SpaceCraft Pro → OMS** | inbound, versioned artefacts | quote versions and price versions, 2D drawing sets, BOM versions, factory files (Cutlist, Packaging List, MPR, CIX, Edge Band, Beam Saw, Cutlist Pattern) | Production › Files with source "Spacecraft", "Sync Spacecraft" button, SC Ref on every factory file, "Launch Spacecraft" in the header |
| **OMS → SAP** | outbound, system of record | sales order, delivery plant, BOM and cutlist for procurement and production; SAP returns sync status and references | SAP Customer ID, SAP Sales Order No., SO Delivery Plant, "Synced to SAP" with timestamp, SAP Ref on Cutlist |
| **SAP → OMS** | inbound, status | material availability, procurement and production progress (told: purchase orders are raised from the BOM) | History "Procured … 100% Material available", "Bulk Updation" events from the planner; PO objects not visible on screen, **[to confirm]** |

### Ownership of objects

Legend: **S** system creates and versions · **H** a person edits, within stage and role · **A** a gated action, not a free edit · **–** nobody edits after creation.

| Object | Created by | Changed by | Replaced how | Synced to |
|---|---|---|---|---|
| Customer, lead, opportunity | Salesforce (S) | Order Desk, Designer during Pre‑OB and Design (H) | later Salesforce changes arrive as proposals the Order Desk accepts (A) | – |
| Order, booking, showrooms | Salesforce (S) | Order Desk (H, limited) | – | SAP sales order (S) |
| Quote version, price version | SpaceCraft Pro (S) | – | a new version from SpaceCraft supersedes; "Used in order" is an action (A) | – |
| 2D drawing set | SpaceCraft Pro (S) | – | new version supersedes; Approve or Reject is an action with a reason (A) | – |
| BOM version | SpaceCraft Pro (S); "Manual" source exists as an exception | – | new version supersedes; Disabled BOM Item is an action (A) | SAP (S), with status and timestamp |
| Factory files (Cutlist and the rest) | SpaceCraft Pro (S) | – | regenerated on sync (S) | Cutlist to SAP (S) |
| Purchase orders, material status | SAP (S) **[to confirm]** | – | – | read back as events |
| Plan tasks: planned dates | System, from the plan template (S) | Order Desk (H) for the plan as a whole | – | – |
| Plan tasks: expected, actual, delay reason | System when a condition is met (S); person when it is a human step (H) | owning role (H) | – | – |
| Payments and gates | payment gateway and virtual account (S) | Order Desk records manual payments (A) | – | SAP **[to confirm]** |
| Site readiness, installation, snags | Project Manager, Install QC (H) | same (H) | snag approval is an action (A) | – |
| Conversations | people and customer (H) | – (append only) | – | – |
| Events (History) | everyone and every system | – (append only) | – | – |

### Rules that follow

1. **System‑generated artefacts are never hand‑edited and never hand‑uploaded in the normal path.** The "Manual" BOM source and the Upload action exist in OrderWise and should exist here as a visible, audited exception, not the default. The UI shows *source* on every file.
2. **Replacement is a version, not an overwrite.** A new quote, drawing set or BOM supersedes the previous one; the previous one stays, with its sync history. "Quote changed from version 5 to 10" is already how History records it.
3. **Journey moves are triggered, not typed.** A task's actual date is set by the system when its condition is met (file synced, payment received, approval recorded, meeting marked done) or by the owning role marking a human step done. Nobody types a date into "Actual" to move a stage. The presence flag and delay reason are the human inputs.
4. **Systems write facts, people write reasons.** Salesforce, SpaceCraft and SAP never write a delay reason or an approval. People never write a sync status.
5. **SAP is the system of record for money, materials and the sales order; the OMS is the system of record for the journey.** The OMS holds SAP references and read‑back status, never a competing copy of an SAP fact.

## 3b. File lifecycle

Every file is an **Artefact** with: type · version · source system · source reference (SC Ref) · target reference (SAP Ref) · file status (Success, Reuploaded, Accepted, Does not Exist) · sync status and timestamp · superseded‑by. It appears in the profile under the chapter's Agreed lens and in the timeline as the event that landed it. Replacing a file is a sync from the source system; the Upload path is the audited exception.

## 3c. The material funnel, down from the BOM

Told, not yet seen on screen, so modelled as a hypothesis for the semantic model and marked **[to confirm]** throughout:

```
Design sign‑off → Ready to Produce (R2P)
  → SpaceCraft Pro generates BOM vN and factory files → synced to OMS → synced to SAP
    → SAP raises purchase orders for material and services against the BOM
      → Procured (material available %) → Production Start → Produced
        → Dispatch Payment Milestone (gate) → Dispatch → Deliver At Site
```

What the OMS needs from this for the prototype: the BOM version that went to SAP, the PO references and their status, material availability as a percentage (History already shows "100% Material available"), and which scope items the POs cover. The Planner role owns this stretch. Where SAP does not expose PO status, "Procured" stays a human step by the Planner, as it is today.

### Additions to the semantic model
Source system · Artefact (with version, source, sync status) · Purchase order and material status **[to confirm]** · Proposal (a change arriving from an external system awaiting acceptance) · Sync event.

## 4. The four customers

Authored by hand from the shapes of the two real orders, anonymised, with two more shapes added so every stage has a home to point at.

| # | Brand | Shape | Where it sits | What it demonstrates |
|---|---|---|---|---|
| C1 | HomeLane | the Patna order | Order Booked, day 1, measurement planned, Google Space not joined | Pre‑OB chapter, first obligation, empty plan ahead |
| C2 | HomeLane | mid‑Design, mid‑July | 3D done, Final Design QC rejected twice, R2P delayed once, 39% link sent | The design rework loop, delay attribution inside Design, Designer queue |
| C3 | DesignCafe | Production into Dispatch | Produced, Procured, Dispatch Payment Milestone unpaid, site readiness half filled | The gate, the readiness checklist, PM queue, brand theming |
| C4 | HomeLane | the Bengaluru order | Installed 10 Sep, IQC rescheduled three times, 10 snags open, handover 8 Oct expected 15 Oct | Installation chapter, snags by module, forecast late handover, Install QC role |

Each carries: full identity (fictional), stakeholders by role, quote versions, drawing sets, Plan tasks with planned/expected/actual, payments and gates, History events end to end, snags where relevant, and a conversation thread (section 6). Names, contacts, PAN and addresses are fictional and flagged as PII in the schema so the redaction layer has something to redact.

## 5. PII: the model never sees it

- Fields are tagged `pii` in the semantic model: name, phone, email, PAN, GST, full address, site inspector contact, bank and UPI identifiers, free‑text Description.
- The semantic query layer **cannot return a pii field**. The AI addresses the customer as "the customer on Ben‑C‑…". Prose is redacted before indexing; the Description field is redacted by pattern (emails, phone numbers, names in the pasted lead record) before it enters the corpus.
- **Reveal is an in‑app action**: enter the ID, pass the role check, see the field, write an audit event (who, which field, when). The eye icon OrderWise already has becomes that action.
- Conversations are stored with speaker roles (customer, designer, PM) not names, and their text is redacted the same way.

## 6. Conversations

A new entity, because the database already holds customer‑to‑stakeholder messages and they are part of what gets queried.

```
Conversation
  orderId · channel · participants (roles) · startedAt
  Message: at · speakerRole · text (redacted) · attachments · linkedTask | linkedEvent | null
```

Messages link to the task or event they were about where that can be inferred (a message on 22 Jul about "drawings missing" links to the QC rejection). Then "why was design late" can cite both the event and what was said. In the profile, a chapter's Open lens shows the last exchange; the intelligence surface can quote it, redacted.

## 7. The Intelligence surface

Reached by a button in the OMS top bar. Same scope, same session.

- **Ask box** with the four question kinds: lookup, aggregate, explanation, action.
- **Answers as typed blocks** rendered with the console's own components: home card, table, timeline, ledger, single number with its definition. Prose wraps blocks.
- **Citations** on every block: the events and fields used, each a link back into the OMS.
- **Query history**, per person, stored: question, answer, time, scope at the time. Re‑runnable. The log is also the specification for the next pre‑asked view.
- **Actions do not execute here.** An action answer is a button that opens the right place in the OMS with the context loaded. The OMS executes and logs.
- **Prototype planner.** In the prototype the planner is deterministic: a set of question shapes mapped to semantic queries, so every answer is correct by construction and the demo is stable. Wiring a language model to the same semantic queries is the production step; the constraint is the point, not the model. This is stated on the surface so nobody mistakes the demo for the product.

## 8. PM obligations for the prototype

Authored from the two real orders, each with owner, trigger, due, defined response:

1. Site Readiness Details submitted at least 7 days before Expected Dispatch.
2. Dispatch Payment Milestone cleared before Expected Dispatch (owner Order Desk; PM sees the gate).
3. KOM completed before Production Start.
4. Installation Quality Check scheduled within 3 days of Installed, and held within 7.
5. Snags sent for approval within 2 days of being raised.
6. Handover expected date must not pass Handover planned date without a Delay Reason recorded.

Designer obligations (second): Final Design QC approved by the Design due date; drawings and quote consistent before upload; 39% link sent within a day of design finalised.

## 9. Build order

1. **Semantic model v1** as code and as a document: entities, states, metrics, rules, vocabularies, pii tags. From the inventory. Ratified by the definitions group before step 3 ships.
2. **Event ledger and the four customers**, hand‑authored, History‑shaped, conversations included.
3. **Derived state** from events: status, gates, days to breach, delay attribution, unconfirmed plan.
4. **Console revision**: views re‑pointed at Plan tasks and real vocabulary; profile page becomes the chaptered profile; Attention replaces Exceptions.
5. **Edit layer** with the permission matrix; every edit an event; Salesforce‑created customer simulated.
6. **PM action queue** on the phone surface; Designer queue second.
7. **Intelligence surface**: button, ask, typed blocks, citations, stored history.
8. **Conversations** in the profile and in answers.

Steps 1 to 3 are the platform. Steps 4 to 8 are the application on it. Nothing in 4 to 8 reaches around the semantic layer.

**Build order status, 12 Sep 2026.** Steps 1 to 4 done (semantic model, ledger, four customers, console rewire). Step 5 edit layer done (`edits.js`, `appendEvent`, drawer, chooser, queue actions, Salesforce simulation). Step 7 Intelligence surface done (`planner.js`, `#/ask`). Step 8 conversations: transcripts and contacts are queryable through the surface. Remaining: Part D model changes beyond what is now in (direct‑ship delivery events, customer‑scope dependencies as gating tasks), and the customer‑facing headless page.


**13 Sep 2026, site rules pass.** Six construction sequencing rules checked on every home (Semantic‑Model §19); coordination gap ceiling → delivery; field archetypes injected by sequence plus authored on C4; every recorded call has a transcript, unrecorded calls flagged with a reason; six new reasons feed the RCA; Intelligence filters and presets for site rules, coordination, short delivery, unrevised scope. Model check 135/135.


**14 Sep 2026, reference book.** Twenty HomeLane homes from story specs plus the completion pass (Semantic‑Model §20); the SOP trail persisted as events; completeness invariants in the model check; leadership SOP compliance by PM; DesignCafe parked at the gate. Generator retired from the book (file kept).


**14 Sep 2026, roots.** Rolling schedule from constraints; open items folded to roots with chains (Semantic‑Model §22); attribution at the root; waiting cost tracked; dotted baseline on the Timeline; Pune record went from 19 open items to 1.


**14 Sep 2026, two tools.** Roster stage cards on every home; Analysis section; InsitePro field tool for PM, IM, SI, ME on its own bundle (Semantic‑Model §24). Deferred by decision: the findings rule engine and the catalogue cost model.


**14 Sep 2026, cost layer.** Rate card, bill of one home, cost events with attribution, margin on the record and in Analysis (Semantic‑Model §25). Synthetic throughout.


**14 Sep 2026, scale.** Book to ~1,300 homes on a real‑looking footprint; fault areas; cancellation risk; Overview, Analysis, Prediction, Attention, Homes, Intelligence rebuilt to read the same at any volume (Semantic‑Model §27).
