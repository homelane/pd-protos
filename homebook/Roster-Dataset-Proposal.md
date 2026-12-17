# Roster reference dataset: 20 homes, nothing missing

Proposal, 13 Sep 2026. Not built yet.

## 1. What the dataset has to prove

The prototype exists to show leaders what an OMS built on a complete ledger can do: catch a home before the customer escalates, explain every slip, and learn across homes. Today's generated book of 104 homes undermines that, because the random generator leaves gaps ("no reason recorded", "Unexplained 48%") that look like a broken product rather than a broken process.

The new dataset flips the burden. Every home on it satisfies a set of **completeness invariants** that the build enforces. If an invariant fails, the build fails. The gaps we want leaders to see are the *process* gaps Roster surfaces (a ceiling done out of sequence, a scope change without a design revision), never *data* gaps.

## 2. Scale and shape

| | Proposed |
|---|---|
| Homes | 20 HomeLane. DesignCafe mirrored with the same 20 story shapes and DesignCafe names, cities and showrooms, so the brand switch still works. [ASSUMED: you said "Homevista side"; if you want DesignCafe smaller or dropped for now, say so.] |
| Authoring | Every home is a hand‑written **story spec** (one file each, ~60 lines) compiled deterministically into ledger events. The random generator is retired. The four existing authored homes (C1–C4) become four of the 20. |
| Stage mix | 2 before booking · 2 booked, design not started · 4 design in progress · 5 in production · 4 installing · 3 handed over (1 in warranty, 1 with NPS, 1 with a post‑handover snag closed) |
| Cities | Mumbai 4, Bengaluru 4, Pune 3, Hyderabad 3, Delhi NCR 2, Chennai 2, Patna 1, Kolkata 1 |
| Team | 5 PMs, 6 designers, 3 CMs, 2 installation managers, 2 site inspectors, 2 measurement executives, 1 city head per city. Each PM carries 3–5 homes so load and behaviour can be compared. |
| Names | Two homes named Meera (Mumbai, Pune) to keep the disambiguation demo. |
| Health | 12 on plan or minor slip, 8 troubled. Every troubled home carries one or two named field archetypes (section 5). |

## 3. Completeness invariants (enforced on every build)

These are the assertions the model check will run over all 20 homes. Zero tolerance.

**Conversations**
1. Every `customer.contacted` has `recorded: true` and a matching `meeting.transcribed` on the same day, with speaker roles, duration, excerpt, themes, mood. No exceptions on this dataset: the "unregistered number" case is documented in the vocabulary but not used here.
2. Every customer‑present session (first call after quote, EC visit, measurement, masking, sign‑off, KOM, IQC, handover) has a transcript. Sessions before 1 Jul 2026 carry a transcript too; the dataset assumes capture was live for the whole period. [ASSUMED]
3. Every Google Space message from the customer has a reply from us within one working day.
4. Every spoken commitment (`commitment.heard`) is either kept (matching task done by the date) or superseded by a `promise.revised` told to the customer.

**Reasons**
5. Every delay‑ledger row carries a reason. Recorded by a person for anything the system cannot deduce; deduced by the system where the evidence is in the ledger (payment held, QC rejected, site not ready, vendor late, change approved, scope unrevised, sequence broken, short shipment).
6. Every recorded reason is in the vocabulary, has a note of at least one sentence, and names the owner who recorded it. Free text mapping (`LEGACY_REASON_MAP`) is not used on this dataset.
7. Every reason recorded by a person was recorded **within 24 hours** of the slip becoming visible (the day the task's expected date passed its planned date, or the day the task was marked done late). That is the SOP.
8. Attribution totals (customer, us, vendor) sum to the days added on every home. Unexplained is zero everywhere.

**Nudge and behaviour trail** (this is the correlation you asked for)
9. Every obligation the system raised is stored as an event (`action.raised`, new) with the role, due date and the trigger. Today obligations are derived and vanish once satisfied; they must be persisted so the trail is visible after the fact.
10. Every `action.raised` is closed by a matching event from the owning role (`delay.reason_recorded`, `promise.revised`, `customer.touch_planned`, `site.readiness_set`, and so on) with a `closesAction` reference, and the hours between the two are stored. On 18 homes the PM closes the same day. On 2 homes the PM misses the 24‑hour window, the system escalates to the installation manager on day 2 (`action.escalated`), and the IM closes it. Those two exist to show the escalation path works, not to show a failing PM.
11. No open obligation is older than its SLA on the demo date, except the ones the demo is meant to show as due today.

**Customer promise**
12. Every change to an expected handover date is followed by a `promise.revised` told to the customer within 48 hours, with the channel.
13. `customer_task.set` exists for every customer‑scope item with a planned date; done or overdue is explicit.
14. Every home has a next touch planned at every point after booking.

**Site and supply**
15. Every post‑R2P home has the full service sequence with actual dates: electrical, false ceiling (or customer ceiling task), painting, fixtures; all six site rules evaluate to kept, holding or pending, except where a story deliberately breaks one.
16. Every delivery has legs (dispatched, in transit, at site) and a packing‑list check; a shortfall, if any, has a reorder PO and a resolution.
17. Every rework has a cause, a due date, and a done date or an open status with an owner.

**Design and catalogue**
18. Every design version lists rooms and modules from the catalogue; every quote version references a design version; BOM v1 is generated from the signed design.
19. Every scope change after finalisation is followed by a design version within 3 days, except on the one home whose story is exactly that failure.

**Money**
20. Every milestone has a due trigger, an invoice, and either a payment or an open receivable with days outstanding. Order value changes reference a quote version.

## 4. The day‑by‑day layer

To show "the PM did the right thing on the right day", the dataset carries a **daily cadence** for every home from booking to today:

- **System side**: for each day, the obligations raised (with rank and due), the notifications sent, the deductions made.
- **Person side**: for each day, what each role did on the home (contacts, reasons, readiness fields, date changes, uploads), timestamped to the hour.
- **Derived**: hours from nudge to close, per role and per obligation type. This becomes the leadership metric *SOP compliance* (share closed within SLA) and *time to reason* (median hours), by city, PM and phase.

The demo date can be moved (there is already a `today` parameter in the model) to replay any day and show the queue as it stood then, and what was done by evening.

## 5. The 8 troubled homes and their stories

Each maps to a real field failure and to a Roster behaviour we want seen.

| Home | Story | What Roster shows |
|---|---|---|
| Bengaluru (C4 today) | Ceiling descoped 2 days after finalisation; design never revised; wardrobe heights wrong; panelling in SketchUp not superimposed on the SpaceCraft unit; handles short on delivery | Scope‑unrevised flag the day it happened; two reworks with design cause; reorder tracked; IQC slip explained the same afternoon |
| Mumbai (Rahul Bhat today) | Ceiling done 15 Aug, material arrived 28 Aug; site idle 13 days | Coordination gap flagged; reason "factory slot moved" recorded by PM on the day dispatch moved; customer told within 48 hours |
| Pune | Beam missed at measurement, found at masking; design v3; 4 days lost | Measurement error recorded by designer; measurement executive nudged; masking transcript quotes the customer noticing it |
| Hyderabad | Customer's civil contractor late; our dispatch held; balance held by customer | Customer attribution correct; customer task overdue; CM touches every 3 days; no escalation because the customer was told |
| Delhi NCR | Society allows work 10–5, no Sundays; installation runs 6 days over | Constraint recorded at KOM; slip attributed to site access; expected dates re‑planned once, not daily |
| Chennai | Vendor glass shutters late; direct‑ship item missing; rework | Vendor attribution; PO trail; short shipment resolved |
| Mumbai (Meera) | Additional order after R2P folded into the lot; 3 days added, customer agreed | Change request approved with days and cost; promise revised on the same call; transcript of the agreement |
| Bengaluru (Meera) | Painting started before plaster cured on customer's side; paint failure; repaint | Site rule broken (civil before painting) attributed to customer scope; customer told; repaint scheduled |

The two escalation‑path homes (invariant 10) are Hyderabad and Chennai: the PM was on leave, the IM recorded the reason on day 2.

## 6. What changes in the code (for when you say build)

1. **Story specs** in `src/data/stories/*.js`: stage, people, dates, slips with reasons and record timestamps, contacts with transcripts, archetypes, money. A compiler turns each into events. Deterministic, reviewable, diff‑able.
2. **Persist obligations**: `action.raised`, `action.escalated`, `action.closed` events emitted by the compiler from the same rules the console uses, so the trail and the live queue can never disagree.
3. **Completeness module** `src/model/completeness.js` with the 20 invariants above, run by the model check and shown as a "Data completeness: 20/20 homes" strip on the model check page. Build fails if any invariant fails.
4. **Leadership additions**: SOP compliance and time‑to‑reason distilled by city, PM and phase; "Why homes slip" shows Unexplained 0 and the cause mix.
5. **Retire** `generate.js` for the reference book (keep it behind a flag for the "what 100 homes looks like" scale demo).
6. **Optional but strong for the pitch**: an "As today's OMS" toggle on a home that hides everything the current OMS does not capture (transcripts, reasons, promises, nudges) so the same home is seen with and without Roster.

## 7. Effort and order

Step 1 story specs and compiler with 6 homes (the 4 existing plus 2 Meeras), invariants running. Step 2 the remaining 14. Step 3 leadership metrics and the toggle. Each step ends with the model check green and both brands regression‑checked.

## 8. Open decisions for you

- DesignCafe: mirror the 20, or park it at fewer homes for now.
- Pre‑July capture: assume transcripts existed all along on this dataset (proposed), or keep the real 1 Jul 2026 go‑live and accept "captured from" notes on the older homes.
- The two escalation homes: keep them (shows the path) or make all 20 same‑day.
- The "As today's OMS" toggle: in scope for this pass or later.
