# Customer profile: structure by journey

**Status:** proposal for discussion, mocked on one customer (`mockups/customer-profile.html`). Not yet applied to the console.
**Source of fields:** `OrderWise-Field-Inventory.md`. Every field below already exists in OrderWise; this document only redistributes them.

## 1. The principle

OrderWise organises the profile by system module (Quotes, Orders, Design, DP Payouts, Dispatch). The customer experiences none of those. They experience time: before they met us, while we designed, while we built. The profile should follow that thread.

So the page is **chapters, not tabs**, and every chapter answers the same five questions in the same order:

| Lens | Question | OrderWise sources |
|---|---|---|
| Who | who was involved in this chapter | Stakeholders |
| Agreed | what was agreed, and where the document is | Quotes, Drawing 2D, Design files, MoM |
| Paid | which tranches fell due here and were they collected | Payment Status, Order Summary, Last Payment |
| When | planned against actual, for this chapter's dates | Design Dates, Target Dates, Timeline, Production, Dispatch, Installation |
| Open | what is unresolved from this chapter | Notifications, Escalation, Snags, Rework |

Learn the rhythm once and every chapter reads the same way.

## 2. The chapters

| # | Chapter | Boundary | Milestones | Money |
|---|---|---|---|---|
| 1 | Before we met | lead to order booking | OB | 5% |
| 2 | Designing the home | first meeting to R2P | A · A1 · A2 · B | 10% · 20% · 54% |
| 3 | Building and installing | R2P to handover | B · C · D | 100% at D |
| 4 | After handover | snags closed, warranty, service | none | none |

Chapter 4 exists so the thread has an end. It is outside the OMS boundary and stays a stub.

## 3. What is always visible

Above the chapters, three things the reader needs before any detail:

1. **Identity**: name, Customer ID, Order ID, Main Order tag, brand, Spacecraft type, program tags (Customer Type, Order Type), scope, city, both showrooms, order value, masked contact with reveal, call and chat actions, Launch IQ and Launch Spacecraft.
2. **The spine**: the A to D stepper with each milestone's cumulative percentage and its date (actual, planned or target), the payment bar, and approved · paid · outstanding. This is the whole order in one glance.
3. **Now**: one sentence on where the customer is, one on what is blocking, and the open actions. The verdict comes before the evidence.

## 4. "Backward journey", as built

The present is the top of the page and the past is behind you. The current chapter is open. Completed chapters collapse to one summary line each (booked date, quote used, tranche collected, meetings held) and expand on click. Future chapters show a stub: who is not yet assigned, how much money is left, which OrderWise tabs will fill them. The stage switch in the mockup shows how the same page re-reads at booking, at design sign-off and mid-installation.

The alternative reading, reverse chronological (latest event first), was not built. It suits an activity feed, not a profile.

## 5. Field placement

| OrderWise field | Placed in |
|---|---|
| Customer Name, Customer ID, Order ID, Main Order, Status, Site Address, Brand, Timeline (55 days), Spacecraft Option/Type, Customer Type, Order Type, Scope, Order Booking City, OB Showroom, Installation Showroom, Order Value, Phone, Email, Google Chat Link | Identity |
| Milestone stepper A to D, Payment Status %, Total Approved / Paid / Outstanding, Handover Date | Spine |
| Notification (Action Required), open escalations and snags | Now, and the owning chapter's Open lens |
| Sales stakeholders (Iron Man, Captain, Sales Manager) | Ch.1 Who |
| Quote versions, value, discount, status, dates, Used in order, Order Price Version | Ch.1 Agreed (later versions also Ch.2) |
| Booking 5%, Last Payment (method, bank, dates), Virtual Account status | Ch.1 Paid |
| Pre‑OB Minutes of Meeting, quote email dates, Booked On | Ch.1 When |
| Design stakeholders (Designer 1, Designer 2, Community Manager, MMT) | Ch.2 Who |
| Drawing 2D, Measurement Meeting Files, Masking Files, design sign‑off, Track Order | Ch.2 Agreed |
| A1 · A2 · B tranches, Tentative and Actual 49% Collection Date | Ch.2 Paid |
| Measurement Meeting, Space Planning, 3D Design (planned, actual, comments), Tentative Design Completion Date, Design Finalized On, R2P Done | Ch.2 When |
| Delivery stakeholders (Project Manager, Installation Manager, Delivery Manager, CSR, Install QC) | Ch.3 Who |
| Production order, dispatch lots, installation plan (Production, Dispatch, Installation, Plan tabs) | Ch.3 Agreed and When |
| B · C · D tranches | Ch.3 Paid |
| Snags, Rework, Escalation | Ch.3 Open |
| History | the audit behind every When lens, not a chapter |
| SAP Customer ID, SAP Sales Order No., SO Delivery Plant, SO Region, Parent Customer ID, GST, PAN, Bill To Party, DP Payouts, Virtual Account details, Unsettled Smart Collect | Back office fold |

## 6. Open questions

1. **"V2R2P"**: read here as *up to R2P*. If it is a specific term, the chapter 2 boundary may move.
2. **Backward**: present‑first with collapsed history (built), or latest‑event‑first (not built)?
3. **Back office**: DP payouts, SAP references and the virtual account are true and needed, but they are not the customer's story. They sit in a fold at the bottom. Should any of them be visible by default for some role?
4. **First meeting**: OrderWise has pre‑OB meetings (MoM, Design Stage "Pre Ob") *and* a measurement meeting (A1). Which one is "the first meeting" that closes chapter 1?
5. **Quotes after booking**: a new price version during design belongs to chapter 2, but the quote that booked the order belongs to chapter 1. The mockup shows the booked quote in chapter 1 and the price version in chapter 2.

## 7. Visibility by role

A well run OMS scopes rows by role (which orders you may open) and fields by role (which facts about an order you may see). OrderWise, from the screens, does the first and not the second. The test for a field is the same as the test for value: does this person change what they do because of it?

| Field group | Order Desk | Project Manager | Designer | Leadership |
|---|---|---|---|---|
| Identity, stage, dates, stakeholders | full | full | full | full |
| Contact (phone, email, call) | full, masked with reveal | full, masked with reveal | full, masked with reveal | hidden |
| Money: amounts approved, paid, outstanding | full | gate status only: cleared or not | own tranches only | totals |
| Payment instruments (method, bank, virtual account) | full | hidden | hidden | hidden |
| Designer payouts (DP Payouts) | full | hidden | own only | hidden |
| SAP references, PAN, GST, Bill To Party | full | hidden | hidden | hidden |

Implemented in the mockup as a role switch. The rule lives in the role, not in the data: the same page, the same fields, a different mask. Every reveal of a masked contact should be audited, which OrderWise's eye icon suggests it already is.

## 8. Payment logic, as told, and what it changes

As described: 5% at booking. At R2P, 50% of woodwork value plus 100% of services value, which for this home computes to 49% of order value. The balance is collected before dispatch.

This reconciles the screens: 5% booking + 49% pre‑production = **54%**, exactly OrderWise's B marker. A1 10% and A2 20% are points on the way. The final 46% takes the bar to 100%.

**What it changes in the schema:** `Milestone.amount` is not a fixed percentage. It is computed from scope composition at the time of R2P (woodwork lines × 50% + service lines × 100%), and the pre‑dispatch balance is a **gate on Dispatch**, which is what `blocksState` was for. The `[ASSUMED]` fixed tranches in `domain.js` are wrong and should be replaced by this rule.

**Two things to confirm:**
1. OrderWise's Order Summary lists the final 46% beside "R2P Done / Production Start". You said before dispatch. Which gate, or does it vary by order type (PRO, SAVER, HFN)?
2. Are A1 10% and A2 20% fixed percentages, or points inside the computed 49%?

## 9. Synchronising with the console

The console (`oms-console/`) and this profile will eventually be one system, and OrderWise is the truth both have to match. The changes that matter, in order:

1. **Milestones become computed** (section 8), with the pre‑dispatch gate blocking Dispatch. Replaces the fixed 10/45/95/100 in `domain.js`.
2. **Order level stages become OrderWise's A to D.** The console's seven trades are chapter 3 only, inside B to D. Chapter 2 needs design activities the console does not model yet: measurement meeting, space planning, 3D design, each with planned, actual and comments. Add a design phase to the schedule engine, or a DESIGN archetype.
3. **Stakeholders**: the console's single PM and designer become OrderWise's twelve roles in three groups (Sales, Design, Delivery). Scope rules (one city per PM or designer) apply to Designer 1 and Project Manager as the accountable owners.
4. **Identifiers**: Customer ID (`City-Letter-10 digits`), Order ID (11 digits), SAP Customer ID and SAP Sales Order No. The console's `HL-BLR-nnnnn` is a placeholder.
5. **Two showrooms** (OB and Installation) replace the console's single city. City is derived from the showroom.
6. **Timeline**: "55 days" needs a start event. Booking to handover on this order is 76 days, so 55 is measured from something else. The console's `promisedHandover` should be derived the way OrderWise derives Handover Date.
7. **Exceptions**: OrderWise's Escalation, Snags, Rework and Hold And Cancel are the real exception surfaces. Their option lists become the console's exception codes.
8. **Quotes and price versions** map to the console's `ChangeOrder`.
9. **What the console adds** that OrderWise does not have: predicted dates, sequence confidence, the delay ledger. In the profile these sit in chapter 3's When lens and in Now.

## 10. Screens still needed

To finish the structure and the sync: Production, Dispatch, Installation, Snags, Rework, Escalation, Plan, History and Hold And Cancel, ideally on an order that is mid‑installation. The Status, Order Type, Customer Type and Brand/Service Type dropdowns open. One Design‑finalised order showing the 49% actually computed. And the answer to "55 days from what".
