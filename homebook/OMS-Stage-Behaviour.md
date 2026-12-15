# What the OMS does at each stage of the journey

**Source of the journey:** as told on 12 Sep 2026. This supersedes Part B of `Customer-Journeys-Narrated.md`, which has been replaced with a pointer here.
**Structure:** for each stage, the customer's experience, who acts, what the OMS records, what it derives, what it asks, what each role sees, and what is open. Tasks named in **bold** are the OrderWise Plan tasks or the pre‑OB steps added to the model; events in `code` are ledger event types.

---

## The journey, as told

1. **Lead.** The customer shows interest, or a lead arrives through a channel.
2. **Contact.** Inside sales calls and asks them to come to the Experience Centre.
3. **Appointment.** The sales champ confirms and invites them; the slot is booked by the champ or, sometimes, by the customer.
4. **Experience Centre visit.** A walkthrough of materials, finishes and categories, and a conversation about what they want.
5. **Design session.** A prototype of their home in SpaceCraft, which produces the **first quote**: a sense of price.
6. **Alignment.** One or more further design sessions. Expectations, price point and catalogue are brought together. Customisations not in SpaceCraft go to the central design team for a yes or no.
7. **Order booked.** About 10% collected. If the site is not ready, 5% at booking and the other 5% before measurement.
8. **Measurement.** The real site is measured; the data comes back into the system; designs are revised.
9. **Masking.** A ballpark layout in tape on site, designer and project manager present.
10. **Final design and final quote.** The customer accepts the material deck and the process and signs off. Internal design QC checks for gaps against production. Works contract signed. **Request for production.**
11. **Production and procurement.** Factory makes the modules. Site services (false ceiling, wall panelling by vendors) and procured items (accessories, appliances, electronics) get scheduled and ordered. The balance is collected before dispatch.
12. **Arrival and installation.** Delivery; segregation; pre‑install site works finish (ceiling, panelling); modular installation; painting if in scope; final QC; snags; handover.
13. **After handover.** Warranty, service.

Two things are true across all of it: there is a lot of back‑and‑forth (revisions, customisation requests, QC loops), and a lot of validation (internal QC, central design approval, customer acceptance). The OMS's job is to record the back‑and‑forth as events with reasons, and to make the validations gates.

---

## Stage 1 to 3. Lead, contact, appointment

**The customer** fills a form, is referred, or walks in; gets a call from inside sales; gets an invitation and a slot.

**Who acts.** Inside sales (contact), sales champ (confirm and invite), the customer (may book the slot).

**What the OMS records.** `order.created` from Salesforce with the lead fields (source, sign‑up source, appointment type, enquiry time, requirement fields). `lead.contacted` by inside sales. `appointment.booked` by the champ or the customer, with the slot. Stakeholder assignments for Sales.

**What it derives.** Pre‑OB tasks **Lead received → Contacted → Appointment booked**, with actuals. No order value, no plan, no gates yet.

**What it asks.** Nothing of the OMS roles yet; this is Salesforce's territory. [to confirm whether inside sales and the champ work in the OMS at all, or only in Salesforce.]

**Who sees what.** Sales and leadership see the lead and the appointment. Design sees the appointment as a coming meeting. Nobody else sees the customer yet.

**Open.** Whether the OMS should hold the lead at all before booking, or receive it only at booking with its history attached. Today OrderWise holds it inside the order (Status, Whats up with your Opportunity), which suggests it arrives early.

## Stage 4 and 5. Experience Centre visit, design session, first quote

**The customer** walks the centre, talks about the home, then sits with a designer while a prototype is built in SpaceCraft. Receives a first quote.

**Who acts.** Designer 1 runs the visit and the session and writes the minutes. SpaceCraft generates the quote.

**What the OMS records.** `meeting.done` (kind pre_ob, duration, stage Pre Ob), `quote.version` (v1, created then emailed). The prototype itself lives in SpaceCraft; the OMS holds the reference and the quote it produced.

**What it derives.** **EC visit** and **Design session** done; **First quote emailed** done. A provisional order value from the quote, for reporting only.

**What it asks.** Nothing yet.

**Who sees what.** Design and sales see the quote and the minutes. Leadership sees a lead with a first quote.

## Stage 6. Alignment

**The customer** comes back for one or more design sessions. Expectations, price point and catalogue are reconciled. If they want something not in the catalogue, they wait for an answer.

**Who acts.** Designer 1 revises the prototype and the quote. The **central design team** answers customisation requests. The champ keeps the customer engaged.

**What the OMS records.** Further `meeting.done` and `quote.version` events. `design.customisation_requested` (what, why, by whom) and `design.customisation_decided` (permissible or not, with reason). This is the first validation loop and it should be visible as one.

**What it derives.** **Alignment** task open while sessions continue; a count of quote versions and open customisation requests; **Order booked** pending.

**What it asks.** If a customisation request is open more than N days: an action for central design. [threshold to confirm]

**Who sees what.** Designer sees open requests and answers. Leadership sees conversion in progress: quote versions, days since first meeting.

**Open.** Whether customisation requests flow through SpaceCraft, Salesforce or neither today, and who owns the SLA on the answer.

## Stage 7. Order booked

**The customer** decides and pays. Normally about 10%. If the site is not ready, 5% now and 5% before measurement.

**Who acts.** Salesforce books. The gateway takes payment. The OMS opens the journey.

**What the OMS records.** `order.booked` with the value at booking; `quote.used`; `scope.set` (items with fulfilment path); `milestones.set` (this order's tranche schedule: booking 5 or 10, A1 to 10, A2 to 20, pre‑production computed, balance to 100); `plan.set` (planned dates from the template); `timeline.updated` (55 days or Estimated Timeline Commitment); design team `stakeholder.assigned`; `payment.received` for the booking; `notification.raised` for the communication channel.

**What it derives.** Status **Order Booked**. Chapter 2 opens. The plan is a template until people confirm dates. **Site Measurement** is a gate: 10% cumulative must be paid.

**What it asks.** Community manager: customer onto the channel within 2 days. Order desk: collect to 10% before the measurement date if the booking was 5%.

**Who sees what.** Designer sees the measurement date and the gate. Order desk sees the schedule. Leadership sees one more active home.

**Open.** The exact rule for 5 versus 10 and who decides "site not ready". The template durations behind the plan.

## Stage 8. Measurement

**The customer** hosts the designer at the site.

**Who acts.** Designer 1 measures; the data goes back into SpaceCraft; the design is revised.

**What the OMS records.** `meeting.scheduled` and `task.done` for **Site Measurement**, `payment.received` A1 if it was pending, revised `quote.version`s, then **Space Planning Done**, **3D Design and Quote Finalisation** (customer present), **First Cut QC Upload** and **Approval** from SpaceCraft and Design QC, **Design Finalize Payment Milestone** (gate on A2).

**What it derives.** Status **Design In Progress**. Order value tracks the used quote. Delay per task against the template.

**What it asks.** Designer: pre‑production link within a day of design finalised [moved from here if the rule is different].

**Who sees what.** Designer sees revision state; PM is not yet assigned in OrderWise until scope approval, which means the PM is not in the room for masking unless assigned earlier. [to confirm: the journey says the PM is present at masking.]

## Stage 9. Masking

**The customer** sees the layout on the floor and walls in tape, with the designer and the PM.

**What the OMS records.** `meeting.scheduled` (masking, with the PM named), `task.done` **Site Masking**, any `task.delayed` with reason. If the PM attends, the PM must be assigned before this: `stakeholder.assigned` earlier than OrderWise does today.

**What it derives.** Masking done. The final drawing set is now expected.

## Stage 10. Final design, sign‑off, QC, request for production

**The customer** receives the finalised design and the final quote; accepts the material deck and the process; signs off; signs the works contract.

**Who acts.** Designer 1 finalises and uploads. Design QC checks against production (Drawings Missing, Quote & Drawing Mismatch are the observed rejections). The PM approves the scope of work. The customer signs. The order desk collects the pre‑production tranche. The OMS releases to production.

**What the OMS records.** `drawing.version` and `drawing.status` for each QC round, with reasons; `design.material_deck_accepted` by the customer; **Drawings Quality Check**, **Scope of Work Approval**, **Design Sign‑off**, **Works Contract Sign Off** (customer's own event), `payment.received` pre‑production, **Ready to Produce**.

**What it derives.** **Ready to Produce** is a gate: final 2D approved, design signed off, works contract signed. **Production Start** is a further gate: pre‑production paid, files reviewed. QC rejection count. The delay ledger attributes design‑phase slip to the QC loop when that is where it came from.

**What it asks.** Designer: final QC approved by the Design due date; fix and re‑upload with the rejection reason. Community manager or designer: tell the customer when a rejection moves the date (today nothing records that the customer was told).

**Who sees what.** Designer: QC state and reason. PM: scope approval waiting on them. Desk: the tranche. Customer‑facing roles: sign‑off state. Leadership: R2P done or not, against due.

**Open.** Whether the pre‑production link should go out before final QC passes (it did on one home).

## Stage 11. Production, procurement, site services

**The customer** is told production has started and gets a delivery estimate. Is asked to get the site ready. Receives the balance link once produced.

**Who acts.** Planner assigns the factory, reviews files, sets production start, updates T2. Factory reviewer accepts BOMs. SAP raises purchase orders. Vendors are engaged for site services (false ceiling, wall panelling). Procurement orders appliances, accessories, electronics: some to the warehouse, some direct to site. The PM holds the kick‑off meeting and submits readiness. The desk collects the balance.

**What the OMS records.** `factory.assigned`; `bom.version` and `factory_file.synced` from SpaceCraft; `bom.synced` to SAP; **Received Files**, **Reviewed Files**, **Production Start**, **KOM Task**, **T2 Updated Date**; `po.status` and `material.availability` from SAP; `service.ordered` and `service.scheduled` for each site service with its vendor and window; `procurement.ordered` for appliances and accessories with their path (stocked or direct); `readiness.updated`; **Produced**, **Procured**; `payment.link_sent` and `payment.received` for the balance; **Dispatch Payment Milestone**.

**What it derives.** Status **In Production**. Material availability. Readiness completeness. **Dispatch** is a gate: balance paid, readiness complete, produced. Per scope item, where it is on its own path.

**What it asks.** PM: readiness 7 days before expected dispatch; KOM before production start. Desk: balance before expected dispatch. Planner: services scheduled so that pre‑install works finish before modular delivery [new obligation].

**Who sees what.** Planner: files, sync, T1, T2, material. PM: readiness, gate, customer conversation, service schedule. Desk: the balance. Leadership: expected dispatch against planned.

**Open.** SAP's real purchase‑order shape. How site‑service vendors are engaged today (in OrderWise, SAP, or outside).

## Stage 12. Arrival and installation

**The customer** receives material; sees segregation, then assembly; pre‑install works (ceiling, panelling) are finished before modular install; painting after, if in scope; a QC visit; snags fixed; handover.

**Who acts.** Delivery manager confirms delivery. Vendors finish site services. The install team assembles. The PM runs the steps, raises snags, schedules IQC. Install QC checks. The customer signs the handover.

**What the OMS records.** **Dispatch**, **Deliver At Site**, **Segregation**; `service.done` for pre‑install works; **Carcass Assembly**, **Shutter Assembly**; **HDS Phase 2** (decor); **Installation**; `service.done` for painting if in scope; **Installation Quality Check**; `snag.raised` and `snag.status`; **Ready for Handover**; **Handover**.

**What it derives.** Status **Delivered At Site → Installed → Handed Over**. **Ready for Handover** is a gate: IQC done, no open snags. Delay attribution to the task that added it. Snags by module.

**What it asks.** PM: IQC within 3 days of installed, held within 7; snags for approval within 2 days; a reason whenever handover is expected past planned. Planner: pre‑install services done before delivery [new].

**Who sees what.** PM on a phone: today's steps, snags, IQC, the gate. Install QC: the check and the report. Customer‑facing roles: the handover date and why it moved. Leadership: the same in aggregate.

## Stage 13. After handover
Warranty document, NPS, service. Recorded, not managed, by the OMS for now.

---

## What this changes in the model

| Change | Why |
|---|---|
| Pre‑OB tasks: Lead received → Contacted → Appointment booked → EC visit → Design session → First quote → Alignment → Order booked | the journey has seven steps before booking, not four |
| Roles: inside sales, sales champ, central design | they act before and during design |
| Events: `lead.contacted`, `appointment.booked`, `design.customisation_requested` and `_decided`, `design.material_deck_accepted`, `service.ordered`, `service.scheduled`, `service.done`, `procurement.ordered` | the validation loops and the site‑services path were not recorded |
| Gate: **Site Measurement** requires 10% cumulative paid | as told |
| Obligation: desk collects to 10% before measurement when booking was 5% | follows from the gate |
| Booking tranche 5 or 10, decided by site readiness at booking | as told; rule owner [to confirm] |
| PM assigned before masking | the PM is present at masking |
| Site services as scope items on the service path with their own scheduled and done events, sequenced before modular install (ceiling, panelling) or after (painting) | as told; today HDS phases stand in for this |

The Plan tab's task names stay as the system's names for the design, production and installation steps; the additions sit around them.

---

## Iterations, and the voice of the customer

**The reality.** Nobody books on the second quote. A home runs five to ten quote versions across the Experience Centre visit, the design session and the alignment sessions before the customer commits, and more again between measurement and sign‑off. Each version is a round of listening, redesigning in SpaceCraft, and re‑pricing. The count is not noise; it is the clearest measure we have of how well the first sessions understood the customer.

**The hypothesis.** If the sessions are captured (ASR on the conversation) and a **persona** is extracted from them, structured and in the designer's hands before the prototype is built, the design starts closer to what the customer wants and locks in at v2 to v4 instead of v5 to v10. Fewer sessions, faster booking, and a design phase that starts from agreement rather than from correction.

**What the OMS does with it.**

| | |
|---|---|
| **Records** | `meeting.transcribed` for every Experience Centre visit, design session and alignment session: a redacted transcript, speaker roles only, tagged with themes. `customer.persona_updated`: budget band and what is protected inside it, style, must‑haves, things to avoid, household context. Both written by the voice‑capture system; the persona can be corrected by the designer. |
| **Derives** | **Quote versions to book**, **quote versions to R2P**, **sessions to book**, **voice captured yes or no**. Per home, per designer, per centre, and as two averages side by side: with voice capture and without. |
| **Asks** | Designer: read the persona before the design session (an obligation once the flow is live). Central design: answer customisation requests raised from the persona's must‑haves within the SLA. |
| **Shows** | In the profile's first chapter a sixth lens, **Heard**: the persona, and the first lines of the transcripts. In the overview a tile, **Quote versions to book**, with the two averages beneath it. In the Intelligence surface, later: "what did this customer say about the kitchen?" answered from the redacted transcript with the meeting cited. |
| **Protects** | Transcripts are the most PII‑dense thing in the system. They are redacted at capture (names, phones, emails, PAN, account numbers) and stored with speaker roles, never names. The persona holds preferences, not identity. Both sit under the same field‑level permissions as conversations: design roles and the desk see them; leadership sees the averages. |

**In the prototype.** The Patna home is the new flow: two sessions on 6 September, transcribed, a persona extracted the same day, two alignment sessions, four quote versions, booked. Hyderabad and Pune are the old flow: no capture, five versions each before booking, and on Hyderabad the design phase then ran to v9 through the QC loop. The overview tile shows the two averages. Four homes prove nothing; the point is that the measure exists from day one, so that when voice capture goes live the claim can be tested on the book rather than believed.

**Open.** Which sessions are captured (all, or Experience Centre and design only). Consent and where the recording lives. Who owns the persona once the designer edits it. Whether the persona should also feed the timeline type and the tranche computation, since it knows the categories the customer wants before the quote does.


## Correction, 12 Sep 2026: the voice stack is present at every stage

Earlier sections describe voice capture around the first sessions. Read every stage
above with this addition: wherever the customer is in the room or on the line, the
session is transcribed, and what changes in it is extracted as events. The call
after the first quote, the measurement, the masking, sign‑off, kick‑off, check‑in
calls, the quality check, the handover. Two extractions join the ledger from those
sessions: an expectation change, open until a quote, decision, drawing or plan
change reflects it; and a commitment heard, a date one of our people said aloud,
tracked against the task it names. See Semantic‑Model‑v1 §7a‑ii.
