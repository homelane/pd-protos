# Semantic model v1

**Canonical source:** `oms-console/src/model/` (vocab.js, rules.js, derive.js, metrics.js, permissions.js, redact.js). This document mirrors the code for ratification by the definitions group (head of product and engineering, senior engineers). Where the two disagree, the code is wrong and this document is the ask.
**Everything tagged [ASSUMED] or [to confirm] is a placeholder awaiting a decision.**

## 1. What the model is for

One vocabulary for every surface. A tile, a chat answer and a work‑queue item all read from these definitions. The AI may only use terms defined here, and reports the definition alongside the number.

## 2. Actors and systems

| Actor | Owns |
|---|---|
| Salesforce | customer, lead, opportunity, order booking, showrooms |
| SpaceCraft Pro | quotes, price versions, drawings, BOM versions, factory files |
| SAP | sales order, materials, purchase orders, stock, plant, finance |
| OMS | the journey: tasks, milestones, gates, stakeholders, conversations |
| Payment gateway | payment records |
| People, by stakeholder role | reasons, approvals, confirmations, human steps |
| Customer | signs, pays, confirms, converses |

## 3. Chapters, phases, tasks

Chapters are the customer's view; phases are OrderWise's Plan. Four chapters: Before we met (pre‑OB) · Designing the home (Design) · Building and installing (Production, Installation) · After handover.

Forty‑three tasks in sequence: 8 pre‑OB from the journey as told (Lead received → Contacted by inside sales → Appointment booked → Experience Centre visit → Design session in SpaceCraft → First quote emailed → Alignment sessions → Order booked), then 13 Design, 13 Production, 9 Installation, exactly as named on the Plan tab. Each carries: phase, owner role, trigger (system, human, gate), predecessor, customer‑presence flag. The full list is `TASKS` in vocab.js.

Three trigger kinds:
- **system**: set when a condition is met (a file synced, a payment received).
- **human**: the owning role marks it done.
- **gate**: system, but only once its gate clears (section 6).

## 3d. SpaceCraft Pro as the design tool, and the catalogue layer (12 Sep 2026)

SpaceCraft Pro is not a file source. It is the design environment, the equivalent
of SketchUp for our homes. The designer works in the measured space and places
modules from the catalogue. A module is a composition of layers: core material,
finish, hardware, accessories, appliances, site services. Each layer item carries a
price basis and unit and the input materials it becomes. That is the only reason a
design can produce a quote the same day and a BOM, cutlist, MPR and edge‑band file
at release: the price and the material are attached to the thing placed, not typed
afterwards.

Added to the model, all [PROPOSED] until SpaceCraft's owners confirm the shapes:

- `design.version` event: rooms with placed modules (module ref, quantity,
  dimensions, finish override, label), against a catalogue version. `src/data/catalogue.js`
  holds an illustrative catalogue: 6 layers, 22 items, 15 module templates.
- Quote and BOM versions now point at the design version they were generated from
  (defaulting to the latest design version at their time). Derived `design.chain`
  reads design v → quotes → BOMs → drawings, so a quote version with no new design
  version is visibly a price change only. On the Bengaluru order two design versions
  carry ten quote versions; on Hyderabad four carry nine.
- Derived `design.composition`: finishes, materials, hardware, accessories,
  appliances and services in the current version, by count.
- Derived `designFit`: the persona read against the catalogue. Patna's design v2 put
  acrylic gloss on the TV unit for a customer who said to avoid gloss; the model
  raises it as a P2 and v3 clears it. The persona is a filter on the catalogue, not
  a note in a file.
- The rooms strip on the profile now lists the placed modules and finishes under
  each room; the design chapter's Agreed lens shows the design version, module count,
  composition and chain.

To ratify (21 to 23): the module and layer shapes as SpaceCraft actually stores
them; whether the OMS receives design versions on every save or only on quote
generation; whether the catalogue version is pinned per order at booking.

## 4. States

**Order status** ladder: Lead → Order Booked → Design In Progress → Design Signed Off → R2P Done → In Production → Dispatched → Delivered At Site → Installed → Handed Over, plus explicit On Hold and Cancelled. Observed in OrderWise: Order Booked, R2P Done, Dispatched, Delivered At Site, Installed, On Hold, Cancelled. The others are derived names [ASSUMED] until the Status dropdown is captured. Status is derived from the highest ladder task with an actual date; an explicit status overrides.

**Task status**: done · pending · overdue (planned date passed, no actual) · unplanned.

**Expected date source**: baseline · derived (shifted by the predecessor's delay) · manual (a person set it) · confirmed.

**Drawing set**: uploaded · approved · rejected (with reason). **Quote**: created · published · emailed; one version is *used*. **BOM**: source spacecraft or manual; file status success, reuploaded, accepted, does not exist; synced to SAP with timestamp. **Snag**: open · fixed · closed; approval not sent · sent · approved · rejected. **Timeline**: 55 days or Estimated Timeline Commitment.

## 5. Milestones and money

The schedule is an object on the order (`milestones.set`), because tranches vary per order. Five milestones: booking, about 10%, or 5% when the site is not ready (on the value at booking) · A1 to 10%, which must be paid before measurement · A2 to 20% · pre‑production to a computed cumulative (54% and 59% observed) · balance to 100%. Each names the task that triggers it and the task it gates.

**Locked (D1):** the balance is collected after production and before dispatch; Dispatch Payment Milestone gates Dispatch.
**[to confirm]:** the pre‑production computation. Told as 50% of woodwork plus 100% of services; does not reproduce the observed 59%. `tranchePctTold()` holds the told rule; orders carry their observed schedule until ratified.
**[to confirm]:** whether A1 and A2 are fixed or inside the computed tranche.

## 6. Gates

| Task | Requires |
|---|---|
| Site Measurement | 10% cumulative paid (A1) |
| Design Finalize Payment Milestone | A2 paid |
| Ready to Produce | final 2D approved, Design Sign‑off done, Works Contract Sign Off done |
| Production Start | pre‑production paid, files reviewed |
| Dispatch Payment Milestone | balance paid |
| Dispatch | Dispatch Payment Milestone done, site readiness complete (Customer SOW, HL SOW, key handover), Produced |
| Ready for Handover | Installation Quality Check done, no open snags [ASSUMED] |

## 7. Metrics, one definition each

| Metric | Definition |
|---|---|
| Days to breach | Handover planned minus Handover expected. Negative is late. |
| Health | breach if Handover is forecast later than planned; risk if a gate is blocked, a task is overdue or a P1 item is open; ok otherwise. |
| Collected | payments received as a percentage of current order value |
| Outstanding | current order value minus payments received |
| Dispatch gate · Production gate | cleared or blocked, per section 6 |
| Design QC rejections | final 2D sets rejected on the order |
| Open snags | snags with status open |
| Delay added | per task, its delay net of what it inherited from its predecessor; summed |
| Unconfirmed expected dates | pending tasks whose expected date is derived, not set by a person |
| Material available | latest percentage read from SAP |
| Timeline commitment | 55 days or Estimated Timeline Commitment |

**Delay attribution rule:** a task's delay is actual (or expected) minus planned. The delay it *added* is that minus its predecessor's delay, floored at zero. Tasks that added nothing are consequences and are counted, not listed.

## 7a. Iterations and the voice of the customer

Metrics: **quote versions to book**, **quote versions to R2P**, **sessions to book**, **voice captured**. Events: `meeting.transcribed` (redacted, speaker roles, themes) and `customer.persona_updated` (budget band, style, must‑haves, avoid, household). System actor: voice capture (ASR). Hypothesis carried by the model: with capture and a persona, versions to book fall from 5 to 10 down to 2 to 4; the overview shows the two averages side by side so it can be tested.

## 7b. The customer's side: what the ideal experience needs the OMS to know

Added 12 Sep 2026 as one pass from the ideal experience backwards, not from
OrderWise forwards. None of this exists in the current tool. Every term below is
tagged [PROPOSED] in `vocab.js` until ratified. The code is canonical.

**Why.** Everything in sections 1 to 7 answers "where is the order". The customer
asks four other questions, and today nobody in the building can answer them from
a screen: *what was I told, and does it still hold? when will I next hear from you?
what do you need from me? how is my kitchen?* A fifth is asked by the team about the
customer: *how are they feeling about us?* The additions give each of those one
place in the model.

| Concept | Events | Derived | Surfaces |
|---|---|---|---|
| The promise. What the customer was told, when, by which channel, with what reason. Kept apart from the plan so drift is visible and owned. | `promise.made`, `promise.revised` | `promise.current`, `promise.revisions`, `promise.drift` (expected minus told), `promise.stale` | Profile "What the customer heard"; Homes "not told" tag; Overview "Customers not yet told"; obligation `owner_tell_customer` (P1, same day) |
| Why the date matters. Move in, lease end, ceremony, possession, school term. | `order.date_driver_set` | `dateDriver.slack` (their date minus expected handover) | Profile; Homes row; attention `driver` (P1 if missed, P2 if within 7 days) |
| Tags. Controlled list of operational facts about the household or deal. | `order.tagged` | `tags[]` | Profile chips; Homes row; search |
| Touch. Every contact in either direction, and the next one planned. | `customer.contacted`, `customer.touch_planned` (plus messages and meetings already on the ledger) | `touch.last`, `touch.silenceDays`, `touch.next` | Profile; obligation `owner_next_touch` (P2): an active home always has a next touch |
| Pulse. The mood heard at each contact, five levels. From the person who spoke to the customer, from the transcript, or mapped from touchpoint feedback. A person's reading outranks a mapped score on the same day. | `customer.contacted.mood`, `message.mood`, `feedback.received` | `pulse.latest`, `pulse.trend`, `pulse.history` | Head chip; Homes row; attention `pulse` (P1 frustrated, P2 anxious); Overview |
| Decisions. What was chosen, what was not, why, by whom, at which quote version. | `decision.recorded` | `decisions[]` | "Agreed" lens per chapter under *Decided* |
| Waiting on the customer. What only they can do and what it unlocks. Derived, never typed. | none | `customerActions[]` from unpaid milestones, readiness gate items, works contract, material deck, snag approvals, Space membership, change decisions | Profile "Waiting on the customer"; Overview |
| What the customer sees. One or two plain sentences generated from state, in their words. The headless status; the Space and the call script read the same line. | none | `customerLine` | Profile "What the customer sees" |
| Rooms. One state per scope item: designing, designed, in production or ordered or vendor engaged, ready, at site, installed, snags open, complete, customer scope. Snags attach by room. | none | `scopeStatus[]`, `rooms[]` | Rooms strip under the spine |
| Site constraints. How the home can be worked: occupancy, society permission, days and hours, curfew, parking, storage, blackout dates. | `site.constraints_set` | `constraints` | Profile "Working the site" |
| Escalations. Level sets owner and clock (L1 owner 1 day, L2 city head 2, L3 leadership 3). | `escalation.raised`, `escalation.resolved` | `escalations[]` | Attention P1; obligation `escalation_response` |
| Change requests after R2P. Cost and days carried so the delay ledger attributes the days to the customer's choice. | `change.requested`, `change.decided` | `changes[]`; approved days appear as a reason on the affected task | Build chapter "Agreed"; attention P2 while open |
| Feedback at touchpoints. One score, one comment, at design sign‑off, delivery, installation, handover. | `feedback.received` | `feedback[]`, feeds pulse | Chapter "Open" lenses |
| Team continuity. A role changing hands is a handoff with a reason. | `stakeholder.assigned` with `replaces` | `handoffs[]`, `stakeholders.*.since` | "Who" lenses; metric |

**Metrics added** (section 7 registry): promise_drift, customer_pulse, silence_days,
next_touch, driver_slack, waiting_on_customer, open_escalations, handoffs,
decisions_recorded, scope_installed.

**Obligations added** (section 9): `owner_tell_customer` P1, `owner_next_touch` P2,
`escalation_response` P1. Owner is resolved per order: the project manager once
production has started and one is assigned, the community manager before.

**PII.** Contact summaries, decision reasons, escalation text, feedback comments,
touch plans, the date‑driver note and handoff names are scrubbed or replaced in
`redactState`. Moods, tags, states and dates pass through. Meeting `with` names are
now scrubbed too (found by the check).

**Permissions.** New field group `customer_side`: edit for Order Desk, Designer,
Community Manager and Project Manager; view for Leadership, City head, Planner;
hidden for Install QC.

**What the four homes now show.** Bengaluru: told 8 Oct, expected 15 Oct, not yet
told; griha pravesh 18 Oct with 3 days of slack; frustrated at the last call; one
escalation open past its SLA; no next touch planned; kitchen 8 snags, living 2 and 2,
everything else installed. Hyderabad: told 24 Oct, drifting 5 days; lease ends 31 Oct
with 2 days of slack; anxious; nothing planned next. Pune: promise revised to 14 Oct
and holding; calm; a call planned for 13 Sep; three things waiting on the customer;
one approved change adding 3 days to Produced. Patna: delighted; five decisions
recorded from the sessions; measurement on 15 Sep is the next touch.

**To ratify.** 13. Which of these the customer may see directly (the line, their
to‑do, the rooms) on a headless page. 14. Who records mood, and whether the ASR
may. 15. The escalation ladder and SLAs. 16. Whether change requests after R2P
re‑price through SpaceCraft or are priced in the OMS. 17. Whether a stale promise
blocks anything, or only asks.

### 7a‑ii. Voice across the whole journey (correction, 12 Sep 2026)

The first cut treated voice capture as a pre‑booking instrument. That was wrong.
The stack hears every session in which the customer and our people speak, in
person or on a call, from the first visit to handover: the call after the first
quote with the designer and the sales champ, the measurement and the masking on
site, the space‑plan and design sign‑offs, the kick‑off, the check‑in calls, the
quality‑check walkthrough, the handover. Each of those can move expectations,
carry a spoken date from our side, and reveal mood.

`meeting.transcribed` now carries kind (13 session kinds), mode (in person, call,
video), participant roles, themes, mood heard and the task it belongs to. Two
extractions were missing and are added, both proposed by the stack and confirmed
by a person in the console:

- `expectation.changed`: topic, was, now, impact (quote, scope, design, timeline).
  Derived status is *open* until something on the ledger reflects it: a later quote
  version, a decision on the same topic, a new drawing set, or a plan change,
  according to the impact class. Open two days or more raises a P2.
- `commitment.heard`: one of our people said a date aloud, for a named task. Derived
  status against the plan: kept, on track, at risk, missed. At risk or missed raises
  a P1, because the customer was told something the plan no longer supports. This is
  the spoken half of the promise; `promise.made` is the written half.

Transcript mood feeds the pulse at the same rank as a message. Transcribed calls
count as touches. `iterations.voiceCaptured`, the thesis flag, now means *pre‑OB
sessions captured*; `voice.coveragePct` measures the whole journey.

On the four homes: Patna is fully captured (five sessions, one expectation open: the
customer wants the study nook in 3D before sign‑off). Hyderabad has no pre‑OB
capture but four sessions since; the 6 Sep call has the designer saying sign‑off on
the 12th while the plan expects the 16th, which the model now raises. Pune's two
check‑in calls carry dispatch and handover dates that match the plan. Bengaluru's
kick‑off has the project manager saying handover before the 8th of October; the plan
expects the 15th.

To ratify (18 to 20): whether extractions are auto‑appended or held for a person to
confirm; who hears their own commitments flagged first; retention of raw audio
versus transcript only.

## 8. Fulfilment paths (per scope item)

make · source stocked · source direct (vendor to site) · service · customer scope. From the industry reference. Customer‑scope items are not fulfilled by us but gate our work and appear as snag reasons. The presence of source‑direct or customer‑scope items flips the timeline type to Estimated Timeline Commitment [to confirm which categories actually trip it].

## 9. Obligations (what the system asks of people)

Each is: role, tier, condition, due, defined response. Shipped in v1: Project Manager (site readiness before dispatch; KOM before production; IQC after installation; snags for approval; a reason when handover slips) · Order Desk (to 10% before measurement; balance before dispatch) · Designer (final QC by the Design due date; pre‑production link after design finalised) · Community Manager (customer onto the channel). No obligation without a defined response.

## 10. Permissions

Persona × field group → view, edit, masked, hidden; edit further limited to phases. Payments are shown as amounts only to the Order Desk (and totals to leadership); everyone else sees gate status. The matrix is `PERMISSIONS` and `EDIT_PHASES` in permissions.js; the human matrix is in the revision plan, section 3; the system‑actor provenance rules are in section 3a.

## 11. PII

Tagged fields (name, phone, email, PAN, GST, address, inspector contact, bank and UPI identifiers, free‑text description) are removed from anything the model sees; free text is scrubbed for emails, phones, PANs and account numbers. Stakeholder names become their role. Reveal is an in‑app action by ID, role‑checked and audited.

## 12. Event vocabulary

Forty‑two event types, each with the actor kinds allowed to write it (`EVENT_TYPES`). Added for the journey as told: lead contacted, appointment booked, customisation requested and decided (the central design loop), material deck accepted, service ordered, scheduled and done (site services on their own path, before or after modular install), procurement ordered (appliances and accessories, stocked or direct). Systems write facts; people write reasons. The ledger is append‑only; every derived value above is a function of it.

## 12a. Roles added
Inside Sales, Sales Champ, Central Design.

## 13. Open for ratification

1. Pre‑production tranche computation.
2. A1 and A2: fixed or inside the tranche.
3. The categories that flip the timeline type.
4. Order status names not yet observed.
5. Whether Ready for Handover requires zero open snags or only zero unapproved ones.
6. Obligation thresholds (7 days readiness lead, 3 days for IQC, 2 days for snag approval).
7. Pre‑OB steps as tasks (now eight, from the journey as told).
8. The 5 versus 10 booking rule and who decides that a site is not ready.
9. When the PM is assigned, given the PM is present at masking.
10. How site‑service vendors are engaged today.
11. Which sessions are voice‑captured, consent, and where recordings live.
12. Who owns the persona once a designer edits it.

## 14. The edit layer and the Intelligence surface (built 12 Sep 2026)

**Edit layer.** `src/model/edits.js` is the rule as code: 24 actions a person can
take, each naming the event it appends, the field group it belongs to, the phase it
is open in, who may take it, its fields, and what it needs to be true. The one door
is `appendEvent()` in `api.js`: check the rule (persona × field group × phase, then
the action's own condition), build the event with the actor, append, re‑derive the
order, report what changed. Nothing writes state. System‑owned events (Salesforce,
SpaceCraft, SAP, gateway, voice) are listed as read only on the surface so nobody
looks for an edit button. A snooze is an event too, with a reason; the queue hides
the ask until the date, the ledger keeps it. Salesforce creating a customer is
simulated by the same `order.created` event it would send; the home appears as a
lead and the desk works from there. Recorded events persist in the browser for the
prototype and can be reset from the demo strip.

On the profile, the **Record…** button lists every action, open or not, with the
reason it is not: hidden for this role, view not edit, locked outside these phases,
or nothing to act on. Contextual buttons appear only where the rule allows. In the
queue, every ask carries the action that answers it, prefilled from the state.

**Intelligence surface.** `#/ask`, a button on every screen. The planner in
`src/intel/planner.js` is deterministic: it resolves which homes a question names
in the app, on the scoped index, and hands the model only ids; maps the question to
one of 25 shapes; runs semantic queries over redacted state; and builds typed blocks
(verdict, table, key‑values, quotes, metric with definition, note). Every claim
cites event ids, shown as chips that open the home. Every answer points back to the
console with links that open the right edit prefilled, so actions execute on the
OMS surface (D3). Permissions hold below the model: leadership sees that Neha said
five things about the kitchen and which events they are, not the excerpts; a
project manager sees payment gates, not amounts. Questions are logged per person
with their shape and citations.

To ratify (24 to 27): whether the edit registry is the permission matrix's source
of truth or a projection of it; whether snoozes need a second person above a tier;
whether a real language model may sit in front of the planner, and if so what it is
allowed to see (redacted state only, as designed) and say (only what a shape
returns); retention of the query log.

## 15. The customer's page (built 12 Sep 2026)

The fourth surface. Headless in the strict sense: `src/model/customer.js` projects
an order's derived state into the customer's payload, and the page renders that
payload and nothing else. The selection is the customer permission set. Not in the
payload: pulse and mood, the delay ledger and its reasons, attention, the team's
asks, staff contact details, any other home. Asserted by the model check against a
forbidden‑field list.

What the customer sees: the plain line; the handover date they were told, and the
date we now expect when it has moved, with the reason last given; their own
deadline acknowledged; what is theirs to do, with amounts and what each unlocks;
the journey as twelve steps with dates; room by room, with the placed modules and
finishes; payments with the schedule; what we heard from them and what was decided,
with their reasons; what we said aloud, tracked against the plan; their snags; their
team; documents; their site; their escalation; changes they asked for; recent
messages.

What the customer may do, each an event appended as actor `customer` through the
same door as every other edit: approve or reject a fixed snag, accept the material
and process deck, confirm a time that suits them (it becomes the next touch on both
sides), message the team.

**A position taken, to ratify (28).** The page shows the expected date beside the
told date the moment they differ. The team's obligation to call first still stands;
the page does not wait for the call. The alternative, holding the old date until
someone has spoken, is what every WISMO complaint is made of.

Brand rules hold: the page takes the order's brand through the same tokens; no red
appears anywhere on it, because nothing on a customer's page is an alarm. Built by
`scripts/make-customer.sh` into `preview/customer.html`; the console links to it
from every profile. Access in production is a personal link or OTP; the prototype
opens any home from a list.

## 16. The cut, Part D and the query registry (12 Sep 2026)

**The cut.** The screens were carrying the model's richness. Now: one bar (back,
brand, the question box, who you are), and four routes. *Today* is the default
answer for this person: leadership reads three sentences (on time against what the
customer was told; customers not yet told; versions to book with and without
voice); a city head reads who will be disappointed this week; the desk reads which
gates are waiting on money, each with the link button; every other role reads at
most five asks, each with its one action. A home is a page of sentences: where it
stands, what is asked, the customer, what changed; six folds closed by default
(rooms, payments, plan, heard, snags, team). The homes list keeps six columns for
the two roles that work from a list. The customer page is one sentence, one date,
one ask, then four folds. Every sentence carries a *why* that opens the same query
on Ask.

**The query registry.** `src/intel/queries.js`. Every list, count and sentence on
any screen is a named query with a definition and the events it cites; Ask runs the
same queries, so a screen and an answer cannot disagree. Book queries are filter
chains (`FILTERS`, composable from words) with a shape of answer (list, count,
disappoint, money gates, versions, on time, not told, waiting on customers, by PM,
recent, my asks). Home queries answer one question about one home (standing, why,
heard, promise, waiting, money, snags, who, touch, rooms, asks, recent). The planner
resolves homes in the app, then composes filters and picks a query. `describeEvent`
gives every event a plain sentence; "recently" on every screen reads from it.

**Part D closed:** customer tasks that gate ours (`customer_task.set/done`,
gate kind `customer_tasks`); direct‑ship vendor legs (`vendor.po_raised/dispatched/
delivered`, scope state *on its way*); our own delivery legs (`delivery.leg`);
notifications sent as proof we told them (`notification.sent`, counted as touches);
rework distinct from snags (`rework.raised/done`, blocks Ready for Handover);
post‑handover (`handover.signed`, `warranty.issued`, `nps.received`). Left by design:
other orders under a main order, crew work orders, DP payouts, payment failures, SAP
purchase‑order shape until SAP is looked at.

## 17. The model in front of the registry (12 Sep 2026)

Ask now answers through Claude when the local proxy is up. The proxy (`proxy/ask_proxy.py`,
standard library, ~90 lines) holds the key and forwards; it stores nothing. The browser
runs the tool loop (`src/intel/model.js`): the model receives the question, three tools
(`run_book_query` with the registry's shapes and filters, `run_home_query` with the home
views and keywords, `define_metric`), and a redacted index of the homes in scope: ids,
cities, status, dates, never names. It chooses; the page runs the query over redacted
state and returns the result; it writes two to six sentences from the result and ends with
the event ids it relied on. The page restores names by id on the way to the screen.
Follow‑ups keep the thread. If the proxy is down or a call fails, the deterministic planner
answers and the page says so. Every turn shows how it was answered and can show the
evidence returned by each tool. Ratifies item 26 in practice: the model sees redacted
state only and may say only what a query returned.

## 18. Reasons, attribution and the RCA (13 Sep 2026)

**Premise.** An unexplained slip should be as impossible as an unpaid gate. Every task
that adds delay carries a reason from a vocabulary, and the reason carries attribution:
who absorbs the days.

**Vocabulary** (`REASON_FAMILIES`, `REASONS`): six families with a second level.
Customer (payment held, site not ready, change of mind, unreachable, own vendor late),
Design (QC rejection, quote and drawing mismatch, customisation pending, designer
capacity), Factory (material shortfall, slot moved, damage in production, file error),
Supply (vendor late, direct‑ship missing, warehouse leg), Site (access or society,
damage in transit or on site, crew availability), Our process (handoff, no next touch,
not told, data error, other). Attribution: customer, us, vendor.

**Three ways a reason reaches the ledger.** Deduced by the system where the evidence is
unambiguous: a payment gate unpaid, a QC rejection, a customer task or readiness item
not done, a vendor past ETA, an approved change request, open rework or snags before
handover. Recorded by a person from the dropdown (`delay.reason_recorded`), which
overrides a deduction and is marked as such. Mapped from legacy free text on
`task.delayed` and `plan.expected_set`, marked legacy.

**Who records, by phase** (`REASON_OWNERS`): design: designer, measurement executive,
project manager; production and installation: project manager, site inspector,
installation manager. Two roles added for this: measurement executive and site
inspector, with personas and permissions. Pre‑OB has no reasons.

**Nudges.** `record_reasons` (P2) to the phase owner the day a slip has no reason;
`record_reasons_im` (P2) to the installation manager when a production or installation
slip is two days old and still unexplained.

**Gate policy** (`policy.js`). Soft everywhere to start: a date may move without a
reason and the ask follows the same day. Leadership may flip a phase to hard, which
makes the reason mandatory on date moves; each flip is logged. The overview shows the
readiness of each gate: slips, explained share, explained within a day, share of
“other”, system deductions overridden.

**Where it shows.** Issues tab: Why and Absorbed‑by columns, record or correct inline,
attribution totals in the verdict. Overview: “Why homes slip”, days by cause and by
who absorbs them, with the unexplained share; the reason gates fold. Intelligence:
the `causes` query and “why do homes slip, and who absorbs it”. Metrics: slips
explained, unexplained days, days attributed to the customer.

**On the scale book today:** 245 slips, 125 explained (100 by people, 25 deduced);
of 1,063 days added, 176 customer, 252 us, 50 vendor, 585 unexplained. That number is
the point: the system now knows what it does not know, and asks.

To ratify (29 to 31): the reason vocabulary itself; whether the installation manager
may override a PM's reason; which deductions are trusted enough to skip confirmation.


## 19. Site sequencing rules and field realism (13 Sep 2026)

Every home follows the same construction order, and the model checks each home against it. `SITE_RULES` in `vocab.js` [PROPOSED]:

1. Electrical rough‑in before the false ceiling starts.
2. False ceiling done and inspected before modular material is delivered.
3. Civil and plaster complete before painting starts.
4. False ceiling before painting.
5. Light fixtures and fans after painting.
6. Granite laid after the base carcasses are up.
7. Painting after the modular installation (14 Sep 2026, per Priyadeep: the false ceiling is before installation; the countertop and painting are after).

Each rule is a `before` and an `after` reference (a task, a site service or a customer task). The derivation reads actual dates and marks the rule `kept`, `violated` (with the days by which it was broken), `holding` (the earlier step is done, the later one is waiting), `pending` or `not_applicable`. A violation is a P1 attention item of kind `sequence`, lands in the Site and supply bucket, and is deduced as the reason `site.sequence_broken` on the delivery and installation slips that follow. When the customer does a step themselves (their own ceiling contractor), the customer task of the same kind stands in for the service.

**Coordination.** Modular material should follow the ceiling inspection within `COORDINATION_TARGET_DAYS` (3) [ASSUMED]. The gap is derived per home; a wider gap is attention kind `coordination` and the deduced reason `site.coordination_gap` where nothing upstream explains the wait.

**New events.** `service.started`, `scope.changed` (an item added or removed after design finalisation; the model flags it `unrevised` until a later `design.version` exists), `delivery.shortfall` (items missing or damaged on delivery). Contacts carry `recorded` (default true); the rare `recorded:false` must carry `unrecordedReason` (an unregistered number, a personal phone).

**New reasons.** design: `scope_unrevised`, `tool_mismatch` (SketchUp panelling never superimposed on the SpaceCraft module), `measurement_error`; site: `sequence_broken`, `coordination_gap`; supply: `short_shipment`.

**Field archetypes on the book.** The generator injects, by sequence so the mix is stable: ceiling descoped after finalisation with no design revision (wardrobe and loft heights wrong on site); SketchUp and SpaceCraft not superimposed (panelling redone); short shipment on delivery with a reorder; ceiling finished after material arrived; ceiling finished early and material waited; beam missed at measurement and found at masking; additional orders folded into the same lot; fixtures fitted before paint. C4 (Bengaluru) carries the first three by hand. Every recorded call and every session after 1 Jul 2026 has a transcript; the Customer profile says "every call recorded" or counts the exceptions.

**Sources for the sequence and the failure modes** (Indian home‑interior practice): HomeLane false‑ceiling guide, Trybuildcalc renovation sequence, Indiframe order of work, Artful Abode ceiling guide and kitchen fails, Cohere TDA on Bengaluru interior delays, Endless Interiors on modular kitchen failures, Limpid on why projects slip, Dee Modular on late kitchen decisions.


## 20. The reference book and the SOP trail (14 Sep 2026)

The book is now twenty HomeLane homes: four hand‑authored (C1–C4; C3 moved from DesignCafe) and sixteen compiled from story specs in `src/data/stories.js`. Nothing is random. DesignCafe is parked; its gate card says "later".

**Story spec → ledger.** Each story names the home, its team, how many pre‑booking sessions and quote versions, the last task done, the slips (task, days, reason, hours to record, an optional escalation flag), an open slip on the current task (new expected date with reason), the field archetypes, snags, NPS and a mood trail. The compiler throws if a story's dates do not fit the plan (a task that would be done after today, a current task past its date with no slip declared), so the book cannot drift.

**The SOP on the ledger.** Every ask the system raises is persisted as `action.raised` (obligation, role, task, due), answered by the owner's event carrying `closesAction`, and closed by `action.closed` with the hours it took. `action.escalated` records a missed 24‑hour window moving to the installation manager. `NUDGE_SLA_HOURS` holds the SOP: 24 hours for a reason, 48 to tell the customer. Two homes (Hyderabad, Chennai) exercise the escalation path on purpose. The derivation exposes `trail` and `sop` per home; the leadership Overview shows asks raised, share answered in time, median hours and escalations, by project manager; Intelligence answers "SOP compliance by project manager".

**Completion pass.** `src/data/complete.js` derives each home once and appends what the SOP says must exist: a reason (asked and answered) for any slip older than a day, a transcript for every recorded call and every customer‑present session, a call when the handover moved, a next touch when none is planned. It runs on all twenty homes.

**Completeness invariants** (`selfcheck.js`, I1–I17) fail the build if broken: every recorded call transcribed the same day; no unrecorded calls; every session transcribed; every slip older than a day explained; every recorded reason in the vocabulary with a note; every late answer escalated first; attribution sums; the trail exists; exactly two escalation homes; no open ask past its SLA; no customer owed a call; a next touch on every live home; the service sequence on every post‑R2P home; rules kept except where a story breaks one; every rework with cause and due date; the live queue still carries the asks that surfaced yesterday.

**Asks use the visible day.** `record_reasons` and `record_reasons_im` now time the ask from the day a slip surfaced (planned date plus what the task inherited), not from the planned date, so a task that only just became late is asked of the PM today rather than escalated at once.


## 21. Stage tabs, second layout (14 Sep 2026, previewed on one home)

The three stage tabs (Before booking, Booking to R2P, Production and installation) carry four things and nothing else: **who from our side** was part of the stage (with handoffs); **what happened, when**, as headline milestones only, linking to the Timeline tab for the granular plan and to Payments for money; **the customer's journey**, the steps the customer took and went through in that stage, read off the ledger (sessions attended, quotes received, decisions, sign‑offs, their own work, changes asked, escalations, handover); and, above the cards, **one or two lines** that summarise the stage: how it ran against plan, how the customer came to book or what added delay and whether it was explained, how the customer's mood moved, escalations and changes. (The earlier "how it went" card was dropped in favour of this line, 14 Sep 2026.) Money is out (it lives in Payments). What was heard is out (it lives in the Customer profile, as progressive profiling; spoken commitments now appear there too).

Previewed on Meera and Karthik Joshi (Pun‑D‑3009588120) via `STAGE_V2_HOMES` in `Profile.jsx`; the other homes keep the earlier six‑lens layout until this one is agreed. The four sections are individual cards in a grid that reflows by width (four across on a wide screen, two on a tablet, one on a phone), never columns squeezed inside one card.

**Voice before booking.** Every pre‑booking session is transcribed: authored on C3 (design session and two alignment sessions, with the persona, an expectation and a spoken commitment), and by the completion pass on every other home. A handover expectation heard before booking is reflected by the promise made at booking.

**Communication log.** Every recorded conversation appears in the Communication tab: sessions in person or on a call (design session, alignment, measurement, masking, sign‑off, kick‑off, quality check, handover) alongside calls, Google Space messages and system sends, each with mode, duration, participants, mood and the recorded flag. A call and its transcript are one entry.


## 22. The rolling schedule and root‑cause folding (14 Sep 2026)

**Two timelines.** The baseline is the plan at booking and what the customer was told; it survives as the dotted ghost on the Timeline and as the handover drift. The living schedule rolls forward: a task's expected date is the later of its baseline shifted by its predecessor's delay and any *constraint* that decides when it can happen. Constraints (`constraintOf` in `derive.js`): an unpaid milestone (the customer's committed pay date, `payment.committed`, else "no date"), a customer task's expected date, incomplete site readiness, a before‑install service not yet done and inspected (its scheduled date plus a day), a vendor item past its date (for installation), unapproved drawings, open snags, open rework (its due date). A date set by a person may compress the plan but cannot precede what the task directly waits on. Each task records `shiftFrom`: the predecessor it inherits from, the constraint that decides it, or itself when its inputs were ready and it still did not happen.

**Roots.** Every shifted, not‑done task resolves through `shiftFrom` to one root: a payment, a customer task, readiness, a service, a vendor item, rework, snags, an approval, or a task late in its own right. Consequences fold under the root; `s.roots` lists the few roots with the tasks waiting on them and whether the handover moves. A constraint with no date behind a gate due within a week is a *soon‑root*. The Issues tab opens with "One thing holding this home" and the chain; the old fan of gate, overdue, service, payment and customer‑task items is gone. Health reads risk when a root exists and breach when the handover has moved.

**Attribution at the root.** Delay‑ledger rows exist only for a task's own slip, net of what it inherits from its predecessor *and* from any task it waits on. A row on a constrained task carries the root's deduced reason (payment held, site not ready, service redone, vendor late, drawings rejected) with a `root` reference. Finished material sitting at the factory is `s.waiting.materialIdleDays`: tracked for leadership, never attributed to the factory.

**Asks are not items.** A vendor past its date with installation weeks away is not an open item; it is an ask of the PM (`pm_vendor_new_date`). The ask queue and the open items stay separate on purpose.

**Data changes.** Pune (C3): the root is the customer's balance, committed for 5 Sep then 15 Sep; painting is our after‑installation service; the granite follows the base carcasses and gates handover; readiness complete. Bengaluru (Ben‑H): the false ceiling failed inspection, the vendor redoes it on 15 Sep, material waits at the factory, handover told +3 days; the factory carries nothing. Kolkata: dispatch slipped on the warehouse leg (recorded); the late chimney is chased by the PM. Delhi: ceiling early, material waited (coordination gap).

Assertions R1–R6 cover the above; model check 157/157.

**Design before booking (14 Sep 2026).** The first design and its drawings exist in SpaceCraft before any quote; every quote version is generated from a design version (`quote.designVersion`, inferred from the latest design at the time when not stated). After booking the design is redrawn to the measured site (v2) and the detailed drawings go through first‑cut QC; the journey wording says so, and never implies drawings first appear after booking.


## 23. One design per quote; the Issues tab as open and closed (14 Sep 2026)

**Quote ↔ design, one to one.** Every quote version is generated from a design version of the same number: quote v5 means design v5. The derivation maps a quote to the design with its number; the completion pass synthesises a design version behind any quote that lacks one ("Design revision behind quote vN"); authored homes were renumbered so a design takes the number of the quote it generated the same day (Pune: v6 to the measured site, v7 for CH1; BOMs follow). Assertion Q1 holds this on every home. A scope change after finalisation counts as reflected only by a later design that names the item, not by any later version.

**Issues tab.** Three blocks and nothing else. The headline sentence. **Open issues**: one card per root with what it is, who it depends on, when it clears, the scenario in a sentence (produced date, link sent, the customer's committed date; or the failed inspection and the redo date), what it holds, and the next ask on it. Other open items and asks of us follow as single lines. **Closed issues**: a dated log of slips explained (what slipped, why, whom it depended on, who recorded it and when), escalations resolved, rework done, short deliveries made good, customer work finished, customers told. The delay table, "what the system is asking" and the hours‑to‑answer trail are gone from this tab; SOP timing stays in the leadership Overview.

**Leadership reads conversations (14 Sep 2026).** The permission matrix now gives leadership view access to conversations, so the Communication log and the Customer profile show the summary and excerpt of every recorded session and call. Contact details stay masked with reveal; roles hidden from conversations remain the factory‑side ones.


## 24. Two tools, one ledger: Roster and InsitePro; the Analysis section (14 Sep 2026)

**Roster** is the web OMS, built mobile‑aware: the card stage layout is now on every home, and on a phone wide tables scroll inside their card. Roles: order desk, designers, community managers, planners, city heads, leadership.

**InsitePro** is the field tool: a phone‑only web surface for the project manager, installation manager, site inspector and measurement executive (`src/insitepro/`, bundle `preview/insitepro.html`). Same ledger, same rules, same edit layer as Roster, so nothing forks. Screens: My sites (homes allocated to me, ordered by what is asked of me today, each with the one‑line state and the root if any); Today (the asks of my role across my homes, with the action to take); a Site with Today (roots and asks), Site (services in sequence with start, done and inspection; the rules on this home; readiness, the customer's own work, deliveries and shortfalls; snags and rework), Plan (my phases, dotted original against the living date, done and date buttons), Customer (what they were told, what they have said as directions, mood, next touch), Log (closed on this home); Me (how I keep the SOP, my homes). The measurement executive sees design‑phase tasks and no Site tab. New edit actions: `service_started`, `service_done` (with inspection result).

**The call layer is internal.** Field and design roles (designer, PM, installation manager, site inspector, measurement executive, install QC, planner) no longer see call logs or excerpts; they receive directions derived from conversations: expectations, commitments, mood, customer tasks, what to tell the customer. Leadership, city heads, the order desk and the community manager keep the log.

**Analysis** is a leadership and city‑head section beside Overview: where the days go (by cause, phase, reason and who absorbs them, roots only), what is holding homes now (recurring roots with homes and handover days), waiting cost (material idle at the factory), site sequence and quality (rules broken by vendor, coordination gaps, rework, short deliveries, unrevised scope, tool mismatch), how the SOP is kept by role, and the shape by booking month. Filters by city, PM and booking month. Findings with proposed structural fixes come from the rule engine, deferred; the rupee cost model over the catalogue and BOM is deferred with it.


## 25. The cost layer: rate card, bill, and the rupee cost of what went wrong (14 Sep 2026)

Built for one home, Bengaluru (Rohit Anand, Ben‑C‑3008471299), final design v10. Everything is synthetic: no name, code, SKU or figure from any real quote or drawing is kept; the shape mirrors a real HomeLane detailed quote and 2D drawing set.

**Rate card** (`src/data/rates.js`, every rate [ASSUMED] until finance ratifies against SAP): board and finish per square foot, edge band per metre, hardware per piece, factory labour per minute, packing per module, logistics per cubic metre per leg, installation per module, crew and QC day rates, storage per cubic metre per day, vendor rates for services; the list‑price policy (cost × multiplier by category) and the category discounts the quote shows (modular 40%, countertop services 15%, accessories 10%, countertop material 6%, cladding 40%, plumbing and cleaning none); the 8% management fee on the pre‑discount value and 18% GST. Module archetypes give factory minutes and hardware counts by module type.

**The bill** (`src/data/bill.js`): lines as the drawing set has them, room by room: module code, type, W×H×D in millimetres, carcass board, shutter finish, handle tier, accessories; and service lines with quantity, unit and vendor. Costing turns dimensions into panel areas, edge‑band metres and hardware counts (the cut‑list summary), then material, hardware, labour, logistics and installation cost; list price, category discount and the customer's price follow. Room totals reconcile to the home; the customer's totals appear the way the quote shows them, in two buckets (woodwork and accessories; decor and services). The order value on the ledger is the bill ex GST.

**Cost of what went wrong**: `cost.incurred` events on the ledger, each with a kind (remake, rework, reorder, visit), an amount, the bill line, and the reason it traces to; attribution follows the reason. Waiting cost is storage on the packed volume for the days material sat finished. `marginFor` gives planned margin, unplanned cost by cause, realised margin and erosion. The record shows this on a **Bill and cost** tab (money roles only); Analysis shows **What the issues cost** across the book. Assertions B1–B6 hold reconciliation, margin sanity, attribution, and that nothing from the shared documents survives.

**Deferred**: the catalogue layer that produces bills for every home, panel‑level cut lists, and the SAP connect.


## 26. Money on every home, prediction, and building for scale (14 Sep 2026)

**Every booked home carries a bill.** Where no bill is authored, `billFromScope` builds one from the scope items and the configuration: modules of typical sizes per item, the service lines that go with them, the same rate card. Costs the ledger implies without a recorded cost event are priced by `impliedCosts`: a rework is a remake (a share of a module, a small leg, half a crew day), a short delivery is a reorder and a leg, a failed inspection is our crew's lost half day, a rescheduled quality check is a QC day. `timeCost` prices time itself: days late at the delivery‑guarantee exposure rate, and capital tied up while finished material waits. The Overview now opens with what the issues have cost and where the money leaks; Analysis shows rupees beside every day count.

**Prediction** (`src/model/predict.js`, view `Prediction.jsx`). Nineteen drivers, each a fact on the ledger with a weight: a root with no date, the block sitting with the customer or a vendor, mood down, promise stale, silence, no next touch, expectations unreflected, QC rejections, many quote versions, scope unrevised, sequence broken, coordination gap, vendor late, a tight date driver, an open escalation, P1 asks open, rework open, produced but site not ready. Score is the sum capped at 100; high from 45, medium from 20. Expected further slip is score × a per‑stage rate; rework likelihood rises with the score; money at stake is predicted slip at the delay rate plus likely rework plus a goodwill allowance. Every number is explained on the record ("Looking ahead" on the Issues tab and a risk line in the header) and on the Prediction page by stage, team and city. Weights and rates are hand‑set [ASSUMED]; the production model trains on closed homes and recalibrates monthly.

**Scale.** The platform is built to read at 3,000–4,000 open homes, 300 project managers, 600 designers and 200 sales champions: the Homes table pages at 25; the Prediction list pages at 25 with counts and money first; Analysis and Prediction distil to the top eight of any dimension with the rest on request; the role strip filters by typed text. Nothing on a page grows with the book except a count.


## 27. The book at scale and the leadership surfaces rebuilt for it (14 Sep 2026)

**The book.** About 1,300 homes compiled from story shapes (`src/data/book.js`): roughly 1,020 live, 200 handed over in the last months, 78 cancelled on the order book. Footprint: five big cities with four to six showrooms each (Bengaluru, Hyderabad, Pune, Kolkata, Chennai), a middle band (Mumbai, Delhi NCR, Ahmedabad, Coimbatore, Kochi, Lucknow, Jaipur), and a long tail of one‑showroom towns (Ranchi, Patna, Siliguri, Salem, Guwahati and others). Staff pools sized to the book, not round: 173 project managers, 338 designers, 71 community managers, 118 sales champions, 39 installation managers, 52 site inspectors, 27 measurement executives, all city‑bound. Slips lean to our side (70/30). The twenty anchors stay and are inspected one by one; the rest is held by invariants S1–S9. The ledger is indexed by order so derivation is linear; the console derives the book in a few seconds behind a boot line.

**Where the issue sits.** Six fault areas replace the old buckets: Design error, Factory error, Installation error, Supply and vendor, Coordination (ours: customer not told or answered, no next touch, handoffs, waiting), Customer side. Every reason family, root kind and open item maps to one (`FAULT_AREAS`, `faultAreasFor`). Signals such as mood, a tight date or an unreflected expectation are not faults and are not counted. "With an issue" splits into *issue on our side* and *waiting on the customer only*.

**The order book is not a sale.** `cancelRisk`: base by stage and payment (40% booked unmeasured, 30% measured, 15% design finalised, 5% past 20% paid, none after R2P), moved by stall, silence, quote versions, a discount ask, a competitor mentioned, an unpaid measurement tranche, mood and an unanswered customer; margin exposed is probability × 42% planned margin; each home gets the action that fits (talk, discount, collect, measure). Cancelled homes carry `order.status_set cancelled` with the customer's words. Two delivery‑risk drivers were added: a customer unanswered for 24 hours, a harsh Space message this fortnight.

**Surfaces.** Overview is one fold: seven KPIs (live, issue on our side, waiting on the customer, order book at risk with margin, delivery risk with money, cost so far, SOP kept), where the issues sit, one distillation by city, showroom or stage. Analysis opens with what needs solving fastest, ranked by rupees with evidence and a fix, then money by fault area, the order book lost and at risk, by month, by city, SOP by role; no people. Prediction is two models read as counts and money, never lists, each card drilling into Homes. Attention for leaders is need against getting, by city, fault area and role. Homes has structured filters (stage, payment band, city, showroom, PM, designer as type‑ahead; our side, customer, likely to cancel, delivery risk) and pages at 25. Intelligence is the loud red item and opens on leadership questions about the order book. Roles are shown by example: the person of each role carrying the most live homes stands in for the role.

## 28. Who caused it, who paid: parties, loss kinds, delivery quality, and surfaces built for action (14 Sep 2026)

**Parties.** Everything on site is a vendor's work; modular and custom woodwork are ours. `PARTIES` in `vocab.js`: design, factory_modular, factory_custom, coordination (in‑house) and installer, site_vendor, logistics, customer (not ours). Every rework and shortfall event may carry `party` and `debit` ('us' | 'vendor'); when it does not, the loss kind supplies them.

**Loss kinds.** `LOSS_KINDS`: measurement_remake (design → full remake, second dispatch, return visit), panelling_moulding (custom woodwork drawn in two files, both redone), scope_unrevised, transit_damage (8–10 panels crushed, items missing; logistics debited), short_shipment, drill_error (installer debited), post_install_damage (installer, ours to absorb), paint_inferior (site vendor debited), service_redo, iqc_revisit, waiting. Each maps to a fault area and a reason. `RATE_CARD.loss` prices them [ASSUMED]; a vendor debit recovers the gross less a handling residual, so a debited loss still leaves a small net with us.

**One pricing path.** `impliedCosts` derives kind → gross → recovered → net from ledger facts; recorded `cost.incurred` events go through `lossKindOf` so both books read the same. `lossesByParty` and `lossesByKind` feed Analysis and Intelligence; `marginFor` now exposes `gross` and `recovered` beside `unplanned`.

**Delivery quality.** `s.quality` on every home: on time (handover actual ≤ planned), on time when the customer added no delay (`otdClean`, null when a customer attribution exists), first time right (installed, no rework, no failed service, at most three snags), first time complete (one install visit, nothing short, one quality check). `qualityMetrics(states)` gives the shares with the count judged.

**Order values.** 2 BHK ₹…, 3 BHK ₹…, 4 BHK ₹…, so the book averages about ₹….

**Surfaces.** Overview is actions first: an "Act now" strip (likely to cancel; customer waiting a day for a reply; our root open with handover inside two weeks; asks past SLA; high delivery risk), each a count linking to the filtered Homes list or Attention, then where the issues sit and how we deliver. Analysis holds the detail: quality strip, findings ranked by rupees with option tags the rule layer suggests (a person picks), "Who caused it, who paid", "What went wrong", money leaks, order book, month, city, SOP. Every row and figure clicks through to Homes with the filter set (`party`, `loss`, `ftr`, `otd`, `month`, `status`, `unanswered` join the existing filters; chips name them). Intelligence opens with "What the book is saying today" (four insights, each with Ask why and See the homes), answers two new questions (`losses_party`, `quality`), and offers follow‑ups that depend on the last answer.

## 29. Field roles live in InsitePro; InsitePro rebuilt for ease (17 Sep 2026)

**Where a role lives.** The project manager, installation manager, site inspector and measurement executive work only in InsitePro. Roster no longer offers them as a login; it shows them as data on every home and in the SOP tables. What Roster used to show a PM ("My work") was the same action list InsitePro's Today renders from `actionsFor(scope, role)`, so nothing was lost by removing it.

**Built for the field.** The model of ease is the Urban Company partner app: one job at a time, one button per job, few words, targets of 44 px or more, 16 px type. Three screens: **Today** (a greeting, "N jobs today", a card per job with a short job name from `IP_JOB`, the customer's first name and area, one primary button that opens the same edit layer Roster uses, and a "Why" that folds the reason out only when asked); **Sites** (one line per home: who it is waiting on and the date, or on plan and the handover date; a red badge for jobs on it; handed‑over homes with the customer's star rating); **Me** (four big numbers: on time, answered in time, homes this month, customer rating; then my homes). A site opens with Call, Route and Chat under the customer's name (the call goes through the company line and the platform reads it), then Do now, then Steps with the next step lit and a Done button, done and later steps folded, then Site work (services with Start and Done, readiness items in plain words such as "Get the keys", snags) and Customer (what they were told, what they want, mood, next visit), both folded. A Hindi toggle switches the app's own words; ledger content stays English for now. The delay ledger, rule checks, log and constraint detail are gone from the phone; they belong to Roster.

## 30. InsitePro: the day, the sheet, the person (19 Sep 2026)

**The day.** Today is built from the ledger, not only from the rules' asks: the asks; the steps this role owns that fall due within three days and that the role may mark done; sessions booked with the customer (kick‑off, quality check, handover, check‑in, measurement, masking); calls due, unless a session that day already covers the home; a site service starting or awaiting inspection; and a visit to every site where a crew is working. Three bands: Now (overdue or today), Today (visits, sessions, calls), Next 3 days. A project manager with ten live homes sees four to six items now and a handful coming, which is the shape of a real day.

**The sheet.** The same actions and the same door as Roster's form, rendered as a bottom sheet for a thumb. A field the job already answered is shown as a line, not asked; required fields come first; the rest fold under "More". Up to eight options are chips; a long reason list is chips grouped by family; longer lists stay a native picker. Dates default to today. Site readiness asks only for the threshold items still missing, in plain words ("Get the keys"), as Done / Not yet.

**The person.** Me is counts only: live homes, on site now, handed over all time, handed over this month, on time, answered in time, customer rating; then the live homes. Handed‑over homes are counted, never listed or opened: that data is closed on the phone.

## 31. The project manager's job on a home (19 Sep 2026)

**The duties.** `model/duties.js` turns a home's state into the project manager's job, in order and in three groups. Before delivery: masking day; kick‑off meeting with the customer; site readiness; check each before‑install vendor's work on the day they finish (false ceiling, electrical); tell the customer the delivery date; confirm delivery date and crew. Delivery and installation: receive the material; tell the customer installation starts; segregation photos; three installation visits (day 1, mid‑way, finishing). Finish and handover: quality check with the customer; check each after‑install vendor (countertop, painting, fixtures); final check of the finished work; rate the crew and every vendor; tell the customer the handover date; handover day. Each duty knows its due date, whether it needs the person at the site, what evidence closes it, and which action records it. Status: done, late, now, soon, later.

**The evidence.** New events, all by a person: `site.visit` (purpose, photos, location against the site, and for a vendor check whether the work passed, for a delivery whether everything came), `photos.uploaded`, `items.requested` (missing, damaged or extra, at module and panel level, from the bill's module lines), `vendor.rated`, `customer.notified` (three milestones), `coordination.confirmed`, `handover.completed` (OTP from the customer, gift given, photos; completes the handover task). The generator writes this evidence on every compiled home and on the anchors, skipping one in five on purpose so the record has the gaps a real one has. `dutyScore(s)` counts on‑the‑day, late, never recorded and away‑from‑site for Roster.

**Location.** A duty that needs the person at the site carries a location field. The sheet finds the phone's position, measures it against the site (a synthetic point per project until sites carry coordinates), and will not save from farther than 300 m. The prototype strip switches between simulated and real GPS.

**Words and hierarchy.** The task is the title; the button says what the task ends in. Where a duty has an outcome, each outcome is a button and pressing it saves: "Check false ceiling by Nova Ceilings · Work passed | Send back for redo", "Receive the material · All received | Items short", "Final check · Approve the work | Snags remain". Otherwise one verb: "Site readiness · Update", "Masking day · Masking done", "Kick‑off meeting · Meeting done", "Tell the customer … · Customer informed", "Segregation photos · Photos uploaded", "Installation visit · Visit done", "Handover day · Hand over". Being at the site is a precondition shown as a line, never a button. Photos are taken with the phone's camera from the sheet and land on the home; the prototype keeps the thumbnails and the count.

## 32. Photos, stored (20 Sep 2026)

The ledger carries photo ids, never bytes. `lib/photos.js` is the store behind the camera tile: a capture is shrunk to a 1280‑px JPEG on the device, saved to the browser's IndexedDB with the home, the purpose, the time and the size, and its id goes onto the event (`site.visit`, `photos.uploaded`, `handover.completed` carry `photoIds`). Derivation lists a home's photos as `s.gallery` (id, time, what it shows) and counts them as `s.photoCount`. The shared Gallery component renders the ids: a tile with the image where this device holds the bytes, a cloud tile where it does not (taken on another device, on the server), and a viewer on tap with the size and dimensions. InsitePro shows the gallery on the home and the store's count and size on Me; Roster shows a Photos tab on the home. Production keeps the same shape with an object store behind `savePhoto`: capture, compress, upload, keep the id on the event. The demo reset empties the store.

## 33. Adding data, and the central teams (23 Sep 2026)

**Adding data.** Nothing in Roster is typed into a record; every change is an action in the edit layer that appends an event, checked against the role, the field group and the phase. The role that owns a fact records it: the order desk receives a booking from Salesforce and sends payment links; the designer records design dates; the planner assigns the factory; the project manager records the site from InsitePro. Leadership and city heads read and never write, by design. The Record menu on a home shows a person only the actions open to them.

**The system proposes, a person verifies.** Three decisions the central teams take are first written by rules (`model/planning.js`) as `proposal.raised` events with the rule and its reasons: the factory for a home (the unit serving the city with the most room), the production slot (the first day after files clear with panel capacity), and the vendor for each site service (the least loaded vendor in the city, rating from the project managers breaking ties). Control Tower confirms or changes factory and slot; HDS confirms or changes vendors; each with `proposal.confirmed` or `proposal.changed` and a reason. The assignment follows the decision. A proposal waiting more than two days shows red. Two personas carry this: Control Tower and HDS, central scope, with a Planning desk as their landing.

**Planning desk.** Verify: what is waiting, by team, oldest first, with the reasons and one‑tap Confirm or Change. Factories: each unit's homes in production by stage (files, on the line, made and waiting for dispatch), panels and boards from the cut lists, today's panels against capacity, a 14‑day load bar, and the homes behind it. Vendors: each vendor's open jobs by state, cities, rating, and a 14‑day load bar. Factories, vendors and capacities are synthetic [ASSUMED]; boards are 8 × 4 sheets from carcass and front area. Leadership reads the desk.

## 34. The ledger service, beside the core (9 Oct 2026)

Roster is one product: the existing OrderWise core, plus a ledger beside it, plus the capabilities built on the ledger (Overview, Analysis, Prediction, Attention, Planning, Intelligence, the customer page, InsitePro, and next the vendor portal). The core stays the master of what it holds and is not rebuilt; it exposes read endpoints and keeps every correction as a new row. The ledger keeps history and every fact the core never held.

`oms-console/server` is the ledger service: PGlite store, the core stub shaped from the field inventory, the sync adapter (push on each core row, a reconcile poll every 2 minutes and every hour), and one API. People write through the edit layer (`actionId`, checked by role, group and phase); systems write vocabulary events (`event.type` must be in `EVENT_TYPES`). Events keep their ids end to end, so an event is never applied twice whichever path it arrives by. Roster and InsitePro connect on load, read live events, poll every 30 seconds and write every action through the service; without it they run on local data. Timeline owns the plan; HomeOS stays a visualiser outside the flow. Next: SpaceCraft and Timeline write to the service.

## 35. The connected showcase (9 Oct 2026)

Every event carries the app that wrote it (`actor.app`, from the source the service stored it with; the generated baseline is attributed by its actor), one registry in `src/lib/apps.js`. A home's Trail tab lists every event with its app; the Flow page counts each app's events on every home the connected apps have written to.

**SpaceCraft** writes `design.version` (rooms and modules with code, size, price), `quote.version` (value ex GST, plus the quote in Timeline's normalised shape) and `bom.version`, from one mapping file (`SpaceCraft Alterego/prototype-3/js/roster_link.js`) used by its Send to Roster button and by the showcase. When a design with sized modules has arrived, the bill's module lines come from it, so cut lists, panels and boards on the Planning desk are the design's.

**Timeline** reads homes and SpaceCraft quotes from Roster (`createRosterSource`, merged over its own data), maps Roster's actual dates into its forward pass, and publishes the plan of record at booking as `plan.set` in Roster's task vocabulary (`Timeline Alterego/server/src/roster/map.js`). Booked homes in the showcase are compiled on Timeline's plan (`compileStory` takes `sp.offsets`).

**The rules engine** (`server/src/rules.js`) responds to facts as they arrive: R2P raises the factory proposal; a factory decision makes the core record the assignment and raises the slot proposal; a slot decision sets the expected production start; a service ordered raises the vendor proposal; a vendor decision assigns the service (`service.assigned`). Live responses carry the trigger's time; imported history gets a realistic gap, never later than now.

**The showcase** (`server/scripts/showcase.js`, guide in `SHOWCASE.md`): six homes at six stages, each written through the API by its owning apps, history imported with `POST /api/import` (same checks as one write). Website estimates arrive as `lead.estimate`.

## 36. The test set, the cut list and the context file (9 Oct 2026)

**The test set.** Six homes known only by customer ID, `Ben-T-3020000001` to `Ben-T-3020000006`, one at each stage from lead to handed over (`src/data/testset.js`). No names, no projects: the customer record carries the ID as its name and "Test site" as its project. New test homes take the next free ID in the series. The order value of a test home is its booked SpaceCraft quote ex GST, and its team are Bengaluru people of the seed book, so every role's own view shows it. The test set ships in every bundle as a snapshot with the adopted context (`src/data/testset-snapshot.js`, from `server/scripts/snapshot.js`), so Roster and InsitePro show it when the ledger is not running and on published links. Snapshot events keep the ledger's ids.

**The cut list** (`src/data/bom.js`). A SpaceCraft design with sizes becomes panels: two sides, top and bottom, shelves (from the stated shelf pins), partitions every 900 mm on wide units, a back in one piece per bay and two lengths on tall units, and fronts (shutters, drawer fronts, sliding doors; counts from the label, then the stated hinges and channels). Panels are nested onto 2440 × 1220 sheets by material, best‑fit shelf packing either way round, 4 mm kerf, 10 mm trim; laminate is nested the same way for the fronts; edge band is measured. Hardware is what SpaceCraft states on each module. Labour, packing, transport and install come from the module archetypes. Revenue is the booked quote by category, ex GST; services and appliances are costed back from their price until vendor rates are on the ledger. The result: sheets and yield by material, cost line by line, gross margin for the home, woodwork and services, headroom over the margin we hold (38% [ASSUMED]) and the floor price, and each module's margin. Planning sizes a home's production slot from its cut list when one exists. All rates are [ASSUMED] in `src/data/rates.js`.

**The context file** (`src/model/learn.js`, `server/src/context.js`). The system reads every home on the ledger and writes a version: per‑home facts (quote versions, cut and margin, the plan against Timeline's dates, what the central teams did with each proposal, site shortfalls, items, geotags, ratings) and lessons, each with a finding, an action, the homes that show it, a confidence that grows with them, and optionally a rule change. Lessons cover sales (versions to book), design (carcass depth against sheet width), margin (modules that lose money at catalogue price; headroom), plan (the first step to slip), planning (slots and factories changed, vendors kept), site (shortfalls, geotags) and vendors (ratings). A version is never edited. A person adopts one and chooses the rule changes; one‑home lessons are offered, not applied, by default. The adopted version sets the planning rules' guidance (slot lead days, vendors passed over), goes onto every home that books afterwards as `context.applied` with only what applies to it, lengthens Timeline's durations for Roster homes where the file asks for float, sits in front of Intelligence, and is written to `server/context/ROSTER-CONTEXT.md`. Each new home makes the next version: learn, compare, adopt. API: `GET /api/context`, `POST /api/context/learn`, `POST /api/context/adopt` (needs `by`), `GET /api/context/:version/markdown`. Roster's Learning page carries all of it.
