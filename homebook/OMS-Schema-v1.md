# Homevista OMS: Schema v1

**Scope:** Booking to Handover. HomeLane and DesignCafe. End to end homes.
**Status:** Draft for review. Every invented value is marked `[ASSUMED]`. Nothing marked `[ASSUMED]` should survive contact with your ops team.

---

## 1. Purpose

An OMS answers three questions about every order, in order:

1. **Where is it?**
2. **Will it land on the date we promised?**
3. **If not, what happens next and who owns it?**

Every entity below earns its place by serving one of those. Anything that serves none of them is reporting, not order management, and belongs somewhere else.

---

## 2. Four decisions that shape everything

### 2.1 The order is the home. The scope item is what moves.

You confirmed one order per home. So `Order` is the aggregate root and the commercial envelope: one customer, one site, one promise, one set of milestones.

But a home does not travel through stages as a single object. It travels as twenty or thirty things moving down four different paths at different speeds. Concealed electrical finishes in week 2. The kitchen is still in the factory in week 6. Furniture has not been ordered yet.

So the unit that carries state is the **Scope Item**, not the Order. `Order.state` is a **derived rollup**, never a stored field.

This is the single most consequential decision in the schema. If order state is stored, the list view will lie to you the moment a home is doing two things at once, which is always.

### 2.2 Four fulfilment archetypes, because you own all four trades

You confirmed full end to end: civil and MEP, ceiling and painting and flooring, modular, and furniture and decor and appliances. Those are not variations on one process. They are four genuinely different paths.

| Archetype | Covers | Path | Fails because |
|---|---|---|---|
| `SITE_WORK` | Civil, plumbing, electrical, ceiling, painting, flooring | survey, freeze, schedule, in progress, signoff | Site access, labour, sequencing, rework |
| `MANUFACTURED` | Kitchen, wardrobes, TV and crockery units, study, pooja, vanities | design, freeze, factory, QC, dispatch, transit, install, signoff | Material short, QC reject, transit damage, measurement mismatch |
| `PROCURED` | Furniture, decor, appliances, lighting, soft furnishing | select, freeze, PO raised, vendor ready, transit, install, signoff | Vendor lead time, stock out, model discontinued |
| `SERVICE` | Deep clean, styling, measurement, handover services | schedule, in progress, signoff | Scheduling only |

A scope item's archetype determines which states are legal for it. One state machine per archetype, not one per company.

### 2.3 Sequence is a template until a human confirms it

You told me the on-site sequence lives with the project manager, not in a system. That is the most important thing you have said so far, and the schema has to be honest about it rather than pretend otherwise.

So: the system ships a **Sequence Template** (the standard trade order for a home). Every scope item inherits planned dates from it. Each scope item then carries a confidence marker:

| `sequenceConfidence` | Meaning | How the UI must treat it |
|---|---|---|
| `template` | Derived from the standard sequence. Nobody has looked at it. | Show the date greyed, marked "planned". Never alert on it. |
| `pm_confirmed` | The PM has looked and agreed. | Show as a commitment. Alert on slippage. |
| `pm_adjusted` | The PM changed it. | Show as a commitment, with the delta from template visible. |

**Why this matters:** a predicted handover date built on template guesses is not the same fact as one built on a PM's commitment, and an OMS that displays them identically teaches operators to distrust every date it shows. That is exactly the alert-fatigue failure, moved one layer up.

**Why it is also a product opportunity:** the system proposes the sequence, the PM corrects it. You collect the dependency data as a by-product of the PM doing their job, instead of asking them to maintain a second tracker. Within a quarter you have real sequence data you do not have today.

### 2.4 Brand is a process variant, not only a theme

You said HomeLane and DesignCafe are converging but not converged. So brand cannot be purely cosmetic in the schema.

`Order.processVariant` resolves to a brand's current state machine and milestone structure. Where the two brands agree, they share. Where they do not, the deviation is registered explicitly rather than forked into a second codebase, and the UI marks it: *"This step exists in HomeLane only."*

Convergence then becomes measurable: count the registered deviations and watch the number fall.

---

## 3. Entities

### 3.1 Order

The home. One commercial envelope.

```
Order
  id                    string        [ASSUMED format] eg HL-BLR-24817
  brand                 homelane | designcafe
  processVariant        ref ProcessVariant

  customer              ref Customer
  site                  ref Site
  config                string        2BHK | 3BHK | 4BHK | Villa | Duplex

  bookedAt              datetime      order opens when the advance is receipted
  promisedHandover      date          the date we are contractually judged on
  predictedHandover     date          DERIVED. rolls up from scope items.
  handedOverAt          date | null

  contractValue         money         current, after approved change orders
  originalValue         money         at booking, for variance reporting

  state                 DERIVED       never stored. see 4.1
  healthScore           DERIVED       see 4.3
  owner                 ref User      the order desk owner, single throat to choke

  [ASSUMED] promisedHandover is set at booking and only moves through an
  approved change order. Confirm whether your contract allows silent revision.
```

### 3.2 Scope Item

The unit that actually moves. This is the heart of the schema.

```
ScopeItem
  id                    string
  orderId               ref Order
  category              ref Category      eg kitchen, false_ceiling, concealed_electrical
  archetype             SITE_WORK | MANUFACTURED | PROCURED | SERVICE
  room                  string | null     kitchen, master bed, living. null for whole-home trades.

  quantity              number
  unit                  sqft | rft | nos | lumpsum
  rate                  money
  amount                money

  sourcing              OWN_FACTORY | PARTNER_VENDOR | SUBCONTRACTOR
  vendor                ref Vendor | null

  state                 string            must be legal for this archetype
  stateEnteredAt        datetime

  plannedStart          date              from sequence template or PM
  plannedEnd            date
  predictedEnd          date              DERIVED
  actualEnd             date | null
  sequenceConfidence    template | pm_confirmed | pm_adjusted

  owner                 ref User

  [ASSUMED] a scope item belongs to exactly one room or is whole-home.
  Confirm whether you ever split one kitchen across two scope items
  (eg base units and tall units sourced differently).
```

### 3.3 Dependency

What makes homes hard and parcels easy.

```
Dependency
  fromScopeItem         ref ScopeItem
  toScopeItem           ref ScopeItem
  type                  FINISH_TO_START | START_TO_START
  lagDays               number            curing time, drying time, buffer
  source                template | pm

  Canonical chain, whole home:
    civil -> concealed plumbing -> concealed electrical -> false ceiling
      -> painting -> flooring -> modular install -> lighting -> furniture -> styling
```

Dependencies are what turn a status list into a forecast. Without them, the OMS can only report the past.

### 3.4 State machines

```
ProcessVariant
  brand                 homelane | designcafe
  archetype             ...
  states                ordered list of State
  isDeviation           bool      true where this brand differs from the target model

State
  id, label, shortCode
  standardDurationDays  number    used by the sequence template
  entryGate             rule | null    eg "pre dispatch milestone must be settled"
  owningRole            ref Role

  [ASSUMED] every state duration below. These are placeholders sized to a
  roughly 60 day home. HomeLane markets 45 days: I do not know whether that
  counts from booking or from design freeze, and the difference matters.
```

### 3.5 Milestone

Money, triggered by state transitions rather than by calendar dates.

```
Milestone
  orderId               ref Order
  label                 string
  percentOfValue        number
  amount                money        recomputed when contract value changes
  triggerState          ref State    the transition that makes it due
  dueAt                 date         DERIVED from the predicted trigger date
  settledAt             date | null
  blocksState           ref State | null   the state this gates if unpaid

  [ASSUMED] milestone structure entirely. I do not know your percentages,
  your trigger events, or which stages a shortfall actually blocks.
  This is contractual and I should not guess it.
```

`blocksState` is the important field. A payment that blocks nothing is a reminder, not a milestone, and should not sit in this table.

### 3.6 Exception

An open deviation, with an owner and a defined response.

```
Exception
  id
  subject               ref Order | ref ScopeItem   most attach to a scope item
  code                  ref ExceptionCode
  tier                  P1 | P2 | P3
  openedAt              datetime
  openedBy              ref User | SYSTEM
  owner                 ref User                    a person, not a team
  rootCause             ref Exception | null        null means this IS the root
  shelvedUntil          datetime | null             with a reason, always
  closedAt              datetime | null
  closedResolution      string

ExceptionCode
  code, label, tier
  appliesToArchetype    list
  definedResponse       string     what the owner is supposed to DO
  escalatesToRole       ref Role
  escalatesAfterHours   number
```

**Two rules carried over from alarm rationalisation, and they are not negotiable:**

1. **No code without a defined response.** If nobody can write down what the operator does about it, it is a report line, not an exception. This single rule is what keeps a P1 queue from growing to 300 rows and being ignored.
2. **Root cause and effect are distinct rows, and the UI only surfaces the root.** One material shortage that delays a factory slot, a dispatch and an installation is one exception with three consequences, not four exceptions.

```
  [ASSUMED] the entire exception code list. This is the taxonomy your ops
  team already has in a dropdown somewhere. It is the highest value thing
  you can send me, because the exception cockpit is literally built on it.
```

### 3.7 Event

Immutable. Everything derived is derived from here.

```
Event
  at                    datetime
  actor                 ref User | SYSTEM | ref Vendor
  subject               ref Order | ref ScopeItem | ref Milestone
  verb                  STATE_CHANGED | DATE_MOVED | EXCEPTION_OPENED |
                        EXCEPTION_CLOSED | VALUE_CHANGED | NOTE_ADDED |
                        RECOMMENDATION_ACCEPTED | RECOMMENDATION_OVERRIDDEN
  from, to              any
  reason                string | null
```

Store events and derive state, rather than storing state and logging changes beside it. You get the audit trail, the "what changed since yesterday" view, cycle time analytics, and the ability to replay a disputed order, all from one table. In an operational business where the customer asks "why is this late", `reason` is half the value of the system.

### 3.8 Supporting entities

```
Customer   name, phone, email, altContact
Site       address, city, project, tower, unit, possessionStatus, accessNotes
Vendor     name, categories, cities, slaDays, reliabilityScore
User       name, role, city
Role       order_desk | design_manager | procurement | factory_qc |
           logistics | project_manager | collections | city_head    [ASSUMED]
Category   id, label, defaultArchetype, defaultUnit, defaultSequencePosition
ChangeOrder  orderId, raisedAt, items[], valueDelta, dateDelta,
             approvalState, approvedAt, approvedBy
```

`ChangeOrder` is separate from Order deliberately. Post-freeze scope change is the dominant source of both margin leak and date slip in interiors, and it deserves to be a first class, countable object rather than an edit to a row.

---

## 4. What is derived, and how

### 4.1 Order state

Order state is the **least advanced state among scope items that are not yet signed off**, qualified by how much of the order is ahead of it.

Displayed as: `Installation · 14 of 22 items complete · 2 blocked`

That single line answers "where is it" honestly for a home doing four things at once. A single word like "In Production" cannot.

### 4.2 Predicted handover

1. Every scope item gets `predictedEnd`, from current state, standard durations, and open exceptions.
2. Cascade forward through `Dependency` edges, applying lags.
3. Order `predictedHandover` is the latest predicted end across all scope items, plus handover duration.
4. Carry the weakest `sequenceConfidence` in the critical chain up to the order, and **show it**.

Step 4 is the honesty mechanism. A predicted date built on template guesses gets displayed differently from one built on PM commitments.

### 4.3 Health

Three inputs, kept separate rather than blended into one number:

| Signal | Question |
|---|---|
| **Schedule** | `predictedHandover` against `promisedHandover`, in days |
| **Exceptions** | count and tier of open, unshelved exceptions |
| **Commercial** | overdue milestone value, and whether it blocks the next state |

Rank the queue by **days to breach**, not by recency and not by a composite score. A blended health score is unarguable, and operators cannot act on a number they cannot decompose.

---

## 5. What I still do not know

Ranked by how much it changes the build.

1. **Exception and hold reason codes.** The taxonomy in your live system today. The cockpit is built on this.
2. **Real state names per archetype**, in the words ops uses out loud, and where HomeLane and DesignCafe differ.
3. **Milestone structure.** Percentages, trigger events, and which states a shortfall blocks.
4. **What the 45 day promise measures.** From booking, or from design freeze, to what end event.
5. **Roles and escalation.** Who owns which exception, who it escalates to, after how long.
6. **Whether scope items are already itemised** at BOQ level in a system today, or whether the BOQ lives in a quotation tool and never reaches ops.
7. **How change orders are handled commercially.** Does an approved change order move `promisedHandover`, or does the customer keep the original date.

Items 1, 2 and 3 are the blocking set. The rest I can model around and correct later.
