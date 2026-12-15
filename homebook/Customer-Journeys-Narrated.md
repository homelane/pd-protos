# The customer journey, told twice

**Purpose:** plain language. For each stage, what the customer lives through, and in parallel what our people do and what the system records. Then the same for each of the four homes in the prototype, so we can see whether everything that happens is being captured, and where the interface should be showing it.
**Principle behind it:** the database holds everything; the interface shows what the current state and stage call for, to the role looking at it. Visibility is a function of state, stage and role, never a fixed page.

---

## Part A. How to read this

Every moment in a home's life has three lanes:

| Lane | Who | What it is |
|---|---|---|
| **The customer** | the family | what they see, decide, sign, pay, wait for |
| **Our people** | sales, design, order desk, planner, factory, PM, installers, QC | what someone does, and the reason they record |
| **The system** | Salesforce, SpaceCraft Pro, SAP, the OMS, the payment gateway | what gets created, versioned, synced, gated; every one of them an event on the ledger |

The interface is a fourth thing, and it is not a lane. It is a *reading* of the three lanes for one role at one moment. A PM on site in September should see the installation chapter open, the snags, the IQC date and the gate to handover. Not the quote history. Not the payment instruments. The database has those; the screen does not need to.

## Part B. The journey, stage by stage

Superseded on 12 Sep 2026 by the journey as told, in `OMS-Stage-Behaviour.md`. In one line each: lead → inside sales contact → appointment by the sales champ → Experience Centre visit and walkthrough → design session in SpaceCraft and first quote → alignment sessions, with customisation requests to central design → order booked at about 10% (5% if the site is not ready, the rest before measurement) → measurement → design revision → masking with designer and PM → final design and quote, material deck and process accepted, internal design QC, works contract → request for production → factory modules, site services and procured items in parallel → balance before dispatch → delivery and segregation → pre‑install site works → modular installation → painting if in scope → final QC → snags → handover. What the OMS records, derives and asks at each of those steps is in that document.

## Part C. Four homes, told twice

Today is **12 September 2026** throughout.

### Home 1. Neha Verma, Patna, 2 BHK, HomeLane. Booked two days ago.

| When | What the customer lived through | What happened inside | Recorded as |
|---|---|---|---|
| 20 Aug | Filled the estimate form on the website | Salesforce created the customer and lead; pre‑sales owner set; Iron Man and sales manager assigned | order.created, stakeholder.assigned ×3 |
| 6 Sep | First meeting at the showroom, 26 minutes, and a short follow‑up | Designer 1 logged two pre‑OB meetings; SpaceCraft generated quote v1 at ₹… | meeting.done ×2, quote.version |
| 10 Sep | Received quote v2 at ₹…; decided; paid ₹… (5%) by UPI | Salesforce booked the order; quote v2 marked used; design team assigned; OMS set scope (kitchen, three wardrobes, TV unit, lighting, painting, false ceiling), the tranche schedule (5 · 10 · 20 · 54 · 100) and the plan (measurement 15 Sep, handover 25 Nov); timeline 55 days; gateway received the booking; measurement meeting scheduled; system raised "customer has not joined the Google Space" | order.booked, quote.used, scope.set, milestones.set, plan.set, payment.received, timeline.updated, meeting.scheduled, notification.raised |
| 11 Sep | Got a welcome message with the measurement date | Community manager wrote on the Google Space | message |

**Where it stands.** Order Booked. On plan, zero days to breach. One open item: the customer has not joined the channel. One action, for the community manager: get the customer onto the Google Space, due 12 Sep.

**Is everything covered?** Almost. Not captured: the welcome email as an event, the SMS appointment confirmations that OrderWise's Description field shows, and the lead's requirement fields (family size, product list, budget) beyond source and appointment type. All are in the OrderWise inventory and belong in `order.created`.

### Home 2. Arjun Reddy, Hyderabad, 3 BHK, HomeLane. In design, stuck at QC.

| When | What the customer lived through | What happened inside | Recorded as |
|---|---|---|---|
| 12 Jul | Referred by a broker; visited the Square showroom | Salesforce created the lead; sales assigned | order.created, stakeholder.assigned |
| 2 to 5 Aug | Ninety‑five minute first meeting; quote v1 ₹…, then v2 ₹…; booked, paid ₹… | Design team assigned; scope of six modules plus lighting and false ceiling; schedule 5 · 10 · 20 · 57 · 100; plan set (R2P 7 Sep, handover 24 Oct) | quotes, order.booked, scope.set, milestones.set, plan.set, payment.received |
| 11 Aug | Designer measured the site; paid A1 | site_measurement done; A1 received | task.done, payment.received |
| 16 Aug | Space plan discussed, three minutes recorded | space_planning_done; a short sign‑off meeting | task.done, meeting.done |
| 24 to 28 Aug | Quote v3 at ₹…; 3D design presented; paid A2 | 3D finalised; first cut 2D v1 uploaded and approved by QC; quote v4; A2 received; order value set to ₹…; Design Finalize Payment Milestone cleared | quote.version, task.done, drawing.version, drawing.status, payment.received, order.value_set |
| 31 Aug | Site masked | site_masking done | task.done |
| 1 to 2 Sep | Nothing visible to the customer | Final 2D v2 uploaded; **QC rejected it: Drawings Missing** (BR3 wardrobe internals, dining crockery elevation). Order taken back to Masking Done | drawing.version, drawing.status, message |
| 3 to 5 Sep | Still nothing visible | Quote v5; 2D v3 uploaded; **QC rejected it: Quote & Drawing Mismatch** (crockery 1800 vs 2100). Designer formally delayed R2P from 7 Sep to 12 Sep, reason recorded | quote.version, drawing.version, drawing.status, task.delayed, timeline.updated |
| 6 Sep | Asked on the channel when drawings would be ready | Designer replied with the mismatch and the new sign‑off date | message ×2 |
| 8 Sep | Received the pre‑production payment link | Designer sent it; quote v6 | payment.link_sent, quote.version |
| 11 Sep | Nothing yet | 2D v4 uploaded for QC, crockery corrected | drawing.version, message |

**Where it stands.** Design In Progress. Handover expected 5 days late because R2P moved. Production gate blocked: pre‑production unpaid, files not yet reviewed. One action, P1, for the designer: get Final Design QC approved (two rejections, Design due 7 Sep). No PM assigned yet, correctly.

**Is everything covered?** The QC loop is fully captured, which is the point of this case. Not captured: the QC checklist itself (what "Drawings Missing" was checked against), whether the customer was told about the rejection (they were not, which is itself a finding), and the MoM content. Also: the pre‑production link went out on 8 Sep while QC was still failing. Whether that is policy or a slip is worth asking.

### Home 3. Meera and Karthik Joshi, Pune, 3 BHK, DesignCafe. Produced, waiting on the customer.

| When | What the customer lived through | What happened inside | Recorded as |
|---|---|---|---|
| 2 to 20 Jun | Referred; two‑hour studio meeting; quote v1 ₹… then v2 ₹…; booked, paid ₹… | Design team, scope (five modules, chimney and hob direct from vendor, lighting, false ceiling, painting, and granite in the customer's own scope), schedule 5 · 10 · 20 · 61 · 100, plan (R2P 20 Jul, handover 20 Sep) | order.created, quotes, order.booked, scope.set, milestones.set, plan.set, payment.received |
| 26 Jun to 11 Jul | Measured; space plan; 3D presented; paid A1 and A2 | Tasks done; first cut approved; value set to ₹…; **timeline flipped to Estimated Timeline Commitment** because of the direct‑ship and customer‑scope items | task.done ×4, drawing.status, order.value_set, timeline.updated |
| 14 to 20 Jul | Masked; final drawings approved first time; design signed; works contract signed; paid the pre‑production tranche ₹… | 2D v2 approved; PM assigned and approved scope of work; customer signed the works contract (recorded as the customer's own event); R2P done | drawing.status, stakeholder.assigned, task.done ×5, payment.received |
| 22 to 25 Jul | Told production would start | Factory assigned (own SpaceCraft Pro Pune); planner, installation and delivery managers assigned; BOM 2.1 and 5.0 and factory files synced from SpaceCraft, then to SAP; files reviewed | factory.assigned, bom.version ×2, factory_file.synced ×4, bom.synced ×2, task.done |
| 28 to 31 Jul | Kick‑off meeting with the PM | Production started; KOM held; T2 set to 22 Aug | task.done ×3, meeting.done, plan.expected_set |
| 4 to 14 Aug | Nothing visible | SAP: purchase orders received, material 60% then 100% | po.status ×2, material.availability ×2 |
| 16 to 18 Aug | PM asked for civil completion and keys; customer said their painter finishes 5 Sep, keys after | Readiness partially filled (HL SOW done; customer SOW and keys missing); PM moved expected dispatch to 8 Sep with reason | readiness.updated, message ×2, plan.expected_set |
| 22 to 25 Aug | Told the home is produced; received the balance payment link | Produced; procured; order desk sent the link with the dispatch condition | task.done ×2, payment.link_sent, message |
| 6 to 10 Sep | Said painting slipped to 12 Sep and they would pay once dispatch is firm; got a reminder | PM moved dispatch to 16 Sep and handover to 14 Oct, reasons recorded; link resent; reminder sent | message, plan.expected_set ×2, payment.link_sent, message |

**Where it stands.** In Production, everything made, material 100%. Handover expected 24 days late. Dispatch gate blocked on two things: balance unpaid, readiness incomplete (customer SOW, keys). Two actions, both P1: order desk to collect the balance; PM to complete site readiness. Health: late.

**Is everything covered?** The gate and the customer‑caused delay are captured with reasons. Not captured: the direct‑ship chimney and hob (no vendor PO or delivery event; the model has the path but this home has no events for it), the granite dependency as a task (it gates installation but appears only as a scope item), and dispatch lots or vehicle. The purchase‑order events are illustrative; SAP's real shape is [to confirm].

### Home 4. Rohit Anand, Bengaluru, 4 BHK, HomeLane. Installed, waiting on QC and snags.

| When | What the customer lived through | What happened inside | Recorded as |
|---|---|---|---|
| 28 Mar to 28 Jun | Broker lead in March; Square showroom visit; 107‑minute meeting in June; quotes v1 ₹… and v2 ₹…; booked, paid ₹… | Three months from lead to booking, all in Salesforce; then the OMS set scope (eight modules, wallpaper, lighting, painting, false ceiling, hob and granite in the customer's scope), schedule 5 · 10 · 20 · 59 · 100, plan (handover 8 Oct) | order.created, meeting.done, quotes, order.booked, scope.set, milestones.set, plan.set, payment.received |
| 3 to 9 Jul | Measured; paid A1; space plan | Tasks done | task.done, payment.received |
| 15 Jul | Told R2P would move | Community manager delayed R2P from 22 to 27 Jul: designs could not be finalised within the scheduled discussions | task.delayed |
| 18 to 21 Jul | 3D presented; paid A2; masking | First cut approved; quotes v4, v5; pre‑production link sent; masking done | drawing.status, payment.received, quote.version ×2, payment.link_sent, task.done |
| 22 to 25 Jul | Four days of nothing visible, then sign‑off, contract, and the pre‑production payment ₹… | **Three QC rejections in four days**: v2 Drawings Missing, v3 Quote & Drawing Mismatch, v4 Drawings Missing; quotes v6 to v10; timeline flipped to Estimated Timeline Commitment; v5 approved; QC done; quote v10 used, value ₹…; PM assigned; SOW approved; design and works contract signed; R2P | drawing.version ×4, drawing.status ×4, quote.version ×5, timeline.updated, quote.used, order.value_set, stakeholder.assigned, task.done ×5, payment.received |
| 27 to 31 Jul | Nothing visible | Factory New MA Interiors on a leased line; planner, managers and Install QC assigned; BOM 1.0 (manual), 2.1, 2.2, 5.0 and seven factory files synced from SpaceCraft; BOMs to SAP; files reviewed | factory.assigned, bom.version ×4, factory_file.synced ×5, bom.synced ×4, task.done |
| 1 to 12 Aug | Kick‑off meeting scheduled; site readiness submitted in full; paid the balance ₹… | KOM scheduled for 3 Aug (not held); production started 4 Aug; T2 set 26 Aug; readiness complete; balance link and payment | meeting.scheduled, task.done ×2, plan.expected_set, readiness.updated, payment.link_sent, payment.received |
| 24 to 26 Aug | Told material was coming; it arrived | Produced; procured, material 100%; dispatch payment milestone cleared; dispatched; delivered | task.done ×5, material.availability, message |
| 29 to 31 Aug | Crew on site | Segregation, carcass assembly, shutter assembly done | task.done ×3 |
| 8 to 10 Sep | Kick‑off meeting finally held; installation ended | KOM done 36 days late; HDS phase 2; installed | meeting.done, task.done ×4 |
| 10 to 11 Sep | Told QC would be 14 Sep, then 15, then 11; reported misaligned drawers and scratched panels and missing wallpaper | IQC scheduled and rescheduled twice; ten snags raised against modules M01 to M11 and the HDS wallpaper, with photos; PM replied; expected IQC 23 Sep, ready for handover 25 Sep, handover 15 Oct | meeting.scheduled ×3, snag.raised ×10, message ×2, plan.expected_set ×3 |

**Where it stands.** Installed. Handover expected 15 Oct against 8 Oct planned, 7 days late. Ready for Handover gate blocked: IQC not done, ten snags open. Two P1 actions for the PM: hold the IQC (rescheduled twice), record why handover is late. The delay ledger names HDS Phase 1 (never done, 34 days) and KOM (32 days) as the largest adders.

**Is everything covered?** The installation chain, snags by module and the IQC churn are captured. Not captured: HDS Phase 1 as anything more than two never‑done tasks (what HDS work was actually due, and whether it moved to phase 2), the fixed‑snag photos and approval flow beyond a status, the installation crew as people, delivery lots, and whether the customer was told the handover would slip (no message says so; the obligation exists because nothing does).

---

## Part D. What we are not recording yet

Across all four, and against the OrderWise inventory:

1. **Escalations.** The tab exists in OrderWise; not captured, no events.
2. **Hold and Cancel.** Modelled as explicit statuses; no case, no reasons vocabulary.
3. **Rework** as a formal object, distinct from snags. The tab was empty on the captured order.
4. **Change orders after R2P.** Quote versions after design freeze would reopen scope; no case yet.
5. **Other orders under a Main Order.** OrderWise has the dropdown; the model has one order per customer.
6. **Direct‑ship items** as their own delivery events (vendor PO, vendor delivery to site).
7. **Customer‑scope dependencies as tasks** (granite, painting) that gate our tasks; today they are scope items only.
8. **Delivery lots, vehicle, warehouse legs** (Dispatched From Factory To WH, Arrived At WH, Dispatched To Customer Site).
9. **Crew and work orders** for site visits.
10. **Customer notifications sent** (SMS, email) as events, distinct from conversation messages.
11. **Lead requirement fields** in full (family size, product list, budget, possession, move‑in).
12. **Meeting minutes content**, beyond kind, duration and stage.
13. **Purchase orders** in SAP's real shape; the two events here are illustrative.
14. **Warranty, NPS, handover sign‑off document, finished home photos.** Post‑installation fields, all empty on the captured order.
15. **DP payouts.** Deliberately out of scope for the OMS.
16. **Payment failures and unsettled smart‑collect** entries.

None of these blocks the prototype. Items 1, 4, 6 and 7 change the model; the rest are more events of kinds it already has.

---

## Part E. How the database sits under this

**One hierarchy, one ledger.**

```
Customer
 └─ Order (Main Order; other orders later)
     ├─ Scope items, each with a fulfilment path; modules M01… are the as‑built units
     ├─ Artefacts, versioned: quotes, drawing sets, BOMs, factory files, photos, documents
     ├─ Plan tasks, 39, in four phases; each with planned, expected, actual, reason
     ├─ Milestones: the tranche schedule for this order; payments against it
     ├─ Gates: derived from tasks, milestones, readiness, drawings, snags
     ├─ Stakeholder assignments by role
     ├─ Meetings, snags, notifications, readiness
     └─ Conversations: messages by speaker role, linked to tasks where known
```

Everything under Order is **written as events** and **read as derived state**. Salesforce, SpaceCraft Pro, SAP and the gateway write facts; people write reasons and approvals; the OMS derives status, gates, delay and actions. SAP stays the system of record for money and materials; SpaceCraft Pro for design artefacts; Salesforce for the lead; the OMS for the journey.

**Visibility is derived too.** Stage decides which chapter is open and which fields are editable. State decides what is in the Attention list and the work queue. Role decides what is masked. The same order, at the same moment, is a different page for the PM, the designer, the desk and leadership, and all four pages are readings of the same ledger. That is what "the interface does not need to carry all of it" means in practice: it carries a projection, chosen by state, stage and role, and it can always be asked for more.
