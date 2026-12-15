# An AI‑first OMS, for people: concept and scope

**Status:** thinking document. Nothing here is built. It sets the shape of the platform, the scope of the first build, and the decisions needed before that build starts.
**Inputs:** OrderWise field inventory (both orders), Schema v1, Architecture v2, the profile mockup, and the payment and visibility conversations.

---

## 1. The reframe

The three things asked for are one capability worn three ways:

- *Ask anything about any project and get an answer.*
- *See structured information that fits my role and the customer's stage.*
- *Be told what to focus on, so the system runs the people.*

A question in chat, a tile on a dashboard, and an item in someone's work queue are all **queries against the same model of the business**. The chat is the ad‑hoc question. The console is the set of questions we already know people ask, pre‑asked and laid out. The work queue is the set of questions the system asks itself on your behalf, every hour, and turns into actions.

If that model of the business is good, all three are cheap and they agree with each other. If it is bad, all three are expensive and they contradict each other, which is where OrderWise is today: the same fact appears on four tabs with three names, and nobody can ask a question the screens did not anticipate.

So the platform is the model. The application is a set of views on it. That is the duality.

## 2. What "AI‑first, for people" has to mean operationally

Five properties, each of which is testable:

1. **One vocabulary.** Every business term has one definition, held in one place, used by every surface. "Days to breach" means the same thing in a chat answer, a leadership tile and a PM's to‑do. Today OrderWise has Handover Date, Site Handover, Expected Handover and Delivery Timeline, related but undefined against each other.
2. **The model computes, the AI narrates.** Numbers, dates, counts and rankings come from deterministic code over governed definitions. The language model chooses which query to run and explains the result. It never does arithmetic on the data, and it never guesses a state.
3. **Every answer shows its work.** An answer cites the events and fields it came from. "3 days late because Delivery slipped to 26 Aug (event: Delivered At Site, 27 Aug)." No citation, no answer.
4. **Scope is enforced below the AI.** What a role may see is applied in the data layer, exactly as the console already does. The conversational layer cannot leak what the console would hide. Field‑level masking (money, contacts, instruments, payouts) applies to prose too.
5. **The system proposes, the person decides, the system remembers.** Actions are suggested with a reason and a defined response. Accepting, overriding and snoozing are all logged with a reason. That is how the system earns trust, and how it learns where it is wrong.

## 3. Architecture: three layers

```
┌───────────────────────────────────────────────────────────────────────┐
│  SURFACES                                                             │
│  Role consoles (laptop) · PM app (phone) · Conversational (in‑app,    │
│  Google Chat, WhatsApp) · Headless API · Customer status (later)      │
└───────────────┬───────────────────────────┬───────────────────────────┘
                │ typed answer blocks       │ actions + confirmations
┌───────────────┴───────────────────────────┴───────────────────────────┐
│  REASONING                                                            │
│  Query planner (question → semantic query) · Narrator (result → text  │
│  with citations) · Obligation engine (state → actions per role) ·     │
│  Forecaster (expected dates, delay attribution)                       │
└───────────────┬───────────────────────────────────────────────────────┘
                │ semantic queries only, never raw tables
┌───────────────┴───────────────────────────────────────────────────────┐
│  PLATFORM                                                             │
│  Semantic model (entities, states, metrics, rules, vocabularies) ·    │
│  Event ledger (append‑only, from OrderWise History, Salesforce, SAP,  │
│  Spacecraft) · Derived state store · Scope and masking policy ·       │
│  Action and audit log · Unstructured index (call logs, MoM, snags)    │
└───────────────────────────────────────────────────────────────────────┘
```

**Why the middle layer only speaks "semantic".** If the language model queries raw OrderWise tables, it will invent joins, misread "5% Order Value" as a percentage, and give a different answer each time. If it can only ask for defined things ("homes in scope where days_to_breach < 0, grouped by city"), it is choosing among correct queries. Constraining the model is what makes it reliable.

## 4. The semantic model

This is the platform's core asset and the piece to build first. The OrderWise inventory is its raw material. Five kinds of definition:

### 4.1 Entities
Customer · Order (Main Order and other orders) · Quote version · Drawing set (First Cut, 2D vN) · Module (Woodwork M01 to M11, HDS items) · Plan task · Payment milestone · Event · Snag · Stakeholder role · Showroom · Factory · Meeting (pre‑OB, measurement, masking, sign‑off, KOM, IQC).

Identity resolution is part of the model: Customer ID, Order ID, SAP Customer ID and SAP Sales Order No. all name the same home.

### 4.2 States and their machines
Order status (Order Booked → … → Installed → Handed Over) · Plan task state (pending, done, delayed) · Drawing set state (Created, Published, Emailed; Approved, Rejected) · Gate state (booking, pre‑production, pre‑dispatch: cleared or not) · Snag state (Open, fixed, approval) · Timeline type (55‑days, Estimated Timeline Commitment) and the rule that flips it.

### 4.3 Metrics, with one definition each
| Metric | Definition (draft, to be ratified) |
|---|---|
| Days to breach | Plan › Handover planned date minus Handover expected date |
| On track / at risk / breaching | thresholds on days to breach, per timeline type |
| Collection gate cleared | milestone paid before the task that it gates |
| Design QC rejection count | Final Design Qc Rejected events per order |
| Open snags by module | Snags with Status Open, grouped by Sub‑Category |
| Delay attribution | per task, actual minus planned, net of inherited delay, with Delay Reason |
| Unconfirmed plan | tasks whose expected date is template‑derived, not MANUAL or PM‑confirmed |

### 4.4 Rules
The pre‑production tranche computation (to confirm against Woodwork Value) · which tasks gate which (Dispatch Payment Milestone gates Dispatch; Site Readiness gates Dispatch) · what flips the timeline type · which roles own which task · SLA per task.

### 4.5 Vocabularies
Task names per phase (from the Plan tab) · History status values · Snag types · Rejection reasons · Stakeholder roles · Lead sources. These are the words the AI is allowed to use and the words it must recognise when a person uses them.

**Governance:** a small definitions group (ops, finance, product) owns the model. A metric that is not in the model does not exist, and the AI says so rather than improvising. This is what fixes "information hierarchy is missing": the hierarchy lives in the model, and every surface inherits it.

## 5. The event ledger

OrderWise's History tab is already an append‑only log with actor, status, date and reason. Salesforce writes to it, System writes to it, the customer writes to it (Wc Signed Off). That is the spine of the platform.

The platform ingests those events, normalises them (the reason text carries structured facts in prose: old and new dates, version numbers, factory names) and derives every state from them. Consequences:

- **"What happened" and "why" are the same query.** The delay ledger is a reading of events.
- **"As of" questions work.** What did this home look like on 20 Jul? Replay to that date.
- **Every AI answer has something to cite.** Events are the receipts.
- **Prediction has a training set.** Planned versus actual per task, per city, per factory, per designer, across the whole book.

## 6. The work model: the system runs the people

This is the part that makes the tool tell each person what to focus on. Two objects:

**Obligation.** A rule of the form: *for this role, at this stage, this must be true by this time.* Examples drawn from the two orders:

| Role | Obligation | Source in OrderWise |
|---|---|---|
| Designer | Final Design QC approved by the Design due date | Plan › Design due 25 Jul; History shows four rejections |
| Designer | Drawings and quote must match before QC upload | rejection reason "Quote & Drawing Mismatch" |
| Order Desk | Dispatch Payment Milestone cleared before expected Dispatch | Plan task; Orders › payment link |
| Project Manager | Site Readiness Details submitted 7 days before Expected Dispatch | Dispatch › Site Readiness; History event |
| Project Manager | Installation Quality Check within N days of Installed | Plan; IQC meeting rescheduled three times |
| Install QC | Install QC report uploaded before Ready for Handover | Installation › Report Uploaded: No |
| Community Manager | Customer joined Google Space within 2 days of booking | Notification on the Patna order |
| Planner | KOM completed before Production Start | KOM scheduled 3 Aug, completed 8 Sep |

**Action.** What the obligation engine emits when an obligation is at risk or breached: owner, due, the reason in plain words, the defined response, one‑tap execution where possible (send reminder, schedule meeting, request approval), snooze with a reason, escalation path after N hours. Ranked by consequence: days to breach, order value, customer‑presence tasks, open P1s.

The role console's landing page becomes **the queue of actions**, not a list of orders. The PM's phone shows today's three things. Leadership has no obligations; leadership asks questions. Everyone else has a queue the system rewrites every hour as the book moves.

Two disciplines carried over from earlier work: **no action without a defined response**, and **rationalise before you alert**, or the queue becomes the 300‑alarm console people learn to ignore.

## 7. Conversation design

Four kinds of question, handled four ways:

| Kind | Example | How it is answered |
|---|---|---|
| Point lookup | "Where is Ben‑C‑3008471222?" | resolve entity → state summary block (the profile's Identity, Spine and Now, in a card) |
| Aggregate | "How many Bengaluru homes will miss handover this month?" | semantic query → deterministic count and list → narrated with the definition used |
| Explanation | "Why is this home late?" | delay ledger + cited events → narrative, root cause first, consequences collapsed |
| Action | "Remind the customer to join the Space" | tool call, role‑checked, confirmed, logged |

**Answers are typed blocks, not paragraphs.** A home card, a table, a timeline, a ledger, a single number with its definition. The chat renders the same components the console uses, so structure survives the conversation. Prose wraps the blocks; it does not replace them.

**Guardrails.** Scope from the data layer. Masking rules from the visibility policy (a PM asking "how much has this customer paid" gets the gate status, not the amount, with a sentence saying why). Undefined metric → "we do not define that yet; here is the closest thing we do." Forecast → labelled as expected, with its confidence (template, MANUAL, confirmed). Every answer cites. Every question is logged, because the questions people actually ask are the specification for the next pre‑asked view.

**Headless.** The conversational layer is an API before it is a chat window. The same endpoint serves the in‑app assistant, Google Chat (already the customer channel), WhatsApp, and a future customer‑facing status bot. "Headless website" is one client among several.

## 8. Surfaces

| Surface | For | What it is |
|---|---|---|
| Role console (laptop) | Order Desk, City head, Design, Factory | action queue on top, pre‑asked views beneath, ask‑anything always available |
| Phone app | Project Manager, Install QC | today's actions, the home in hand, capture (photos, readiness, snags) |
| Conversational | everyone, leadership especially | in‑app assistant, Google Chat, WhatsApp; typed blocks |
| Customer profile | everyone, scoped | the journey‑chaptered profile from the mockup, now generated from the model |
| Headless API | other systems, future surfaces | semantic query, actions, event stream |
| Customer status (later) | the customer | "where is my home" over the same model, with the customer's own scope |

## 9. Scope of the first build (the platform version)

**Phase 0, foundation, read‑only, one quarter.**
- Connect to OrderWise (read replica or API), Salesforce and SAP for the fields in the inventory. No writes.
- Build the event ledger from History plus the dated fields on every tab.
- Semantic model v1: the entities, states, metrics and vocabularies in section 4, ratified by the definitions group.
- Derived state for every active order: status, gates, days to breach, delay attribution, open snags.
- Re‑point the existing console (leadership overview, homes, exceptions, PM view, profile) at real data.
- Conversational Q&A, read‑only, all four question kinds except Action, with citations.
- **Exit test:** for 50 sampled orders, every number the platform shows matches OrderWise, and 20 leadership questions are answered correctly without a screen being built for them.

**Phase 1, work.**
- Obligation engine and action queue for two roles: Project Manager (phone) and Designer (the QC loop).
- Write‑back for a handful of safe actions through OrderWise: send payment link, remind customer, schedule or reschedule a meeting, record a snooze with reason.
- Delivery to Google Chat and WhatsApp.
- **Exit test:** actions acted on within SLA rises measurably; PMs open the phone surface daily.

**Phase 2, outside‑in.**
- Customer‑facing status over the same model (the WISMO deflection the research brief argued for).
- Forecasting from planned‑versus‑actual history, replacing template dates.
- Factory role.

**Out of scope for now:** replacing OrderWise, quoting and design tooling (Spacecraft, IQ), payroll and payouts logic, anything post‑handover.

## 10. Decisions taken (2026‑09‑12)

Recorded in full in `OMS-Prototype-Revision-Plan.md` section 1. In short: extend our own tool, intelligence surface reached by a button with stored query history, actions execute on the OMS surface, data is created in the app after Salesforce creates the customer, role × stage edit permissions, PM queue first then Designer, the model never sees PII, definitions ratified by the head of product and engineering with senior engineers, no chat channels for now, conversations between customer and stakeholders are stored and queryable, prototype on 3 to 4 customers. Final payment is collected after production and before dispatch.

## 10a. Decisions that were needed (kept for the record)

1. **Position relative to OrderWise.** Alongside, reading from it (recommended) or replacing it. Alongside means OrderWise stays the system of record for writes during Phase 0 and 1.
2. **Where actions execute.** In the new surfaces with write‑back to OrderWise, or link out to OrderWise for every write. Write‑back requires OrderWise APIs or a shared database; this is the largest technical unknown.
3. **First work queue.** Project Manager (phone, most obligations, most delay) or Designer (the QC loop is the clearest single failure mode seen). Recommended: PM first, Designer second.
4. **Channels.** In‑app only, or Google Chat from day one since customers and staff already use it.
5. **Data residency and masking.** What the model may see in prose. Customer contact and PAN never. Money by role. The Description free‑text field contains PII inline and needs redaction before indexing.
6. **Who owns definitions.** Name the two or three people who ratify the semantic model. Without them, "on track" will mean four things again within a month.

## 11. Risks, honestly

- **The model computing.** The single biggest failure mode of AI over operational data. Mitigated by design: it never touches numbers.
- **Stale or dirty data.** Bulk updations, "Quote changed from version: to 4", four rejections logged as four events. The semantic model has to be defensive, and the ledger has to record ingestion time so answers can say how fresh they are.
- **Alert fatigue.** If obligations are not rationalised, the queue is ignored within weeks. Every obligation needs an owner and a defined response before it ships.
- **Surveillance perception.** "The system runs the people" can land as monitoring. Frame and build it as an assistant that takes the remembering off people, with override always available and never punished by the tool.
- **Write‑back availability.** If OrderWise has no APIs, Phase 1 becomes link‑outs, which is weaker but still useful.
- **Definitional disputes.** Payment tranche computation is already unresolved between what was told and what the screens show. Expect more. The definitions group exists for this.

## 12. How we will know it works

- Answers match OrderWise for the sampled orders, and stay matched as data moves.
- Leadership questions answered without a new screen, per week.
- Time from question to answer, for the ten commonest questions, before and after.
- Actions acted within SLA, per role.
- Internal "where is this order" messages in Google Chat, before and after.
- On‑time handover, the number the whole thing exists to move.
