# SKU Creator V2: PRD

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Version scope: `SKU Creator V2/` (packages `engine`, `geometry`, `store`, `server`, `web`, `agents`, `nucleus`, `sap`; scripts in `phase0` to `phase6`, `nucleus`, `hlstore`, `sap`, `sizes`, `designs`, `tools`). Spec: [SPEC.html](../../SPEC.html).

## 1. Summary

The SKU Creator V2 prototype is one catalogue, run by people and agents, priced by one engine. It keeps Nucleus's shape but puts made-to-measure and fixed items together, works out every price on request from a price version's cost and policy rows, and tells the apps by a feed when something is published. Its goal is a new SKU or module from source to live in every app in 5 minutes, with no wrong price reaching a quote.

It was built in phases (0: measure v1 on a copy; 1: the engine; 2: price versions; 3: publish and feed; 4: screens with undo; 5: agents; 6: rules out of code and factory outputs), then extended by capability: roles, change sets, finishes by rule, Nucleus and the HomeLane Store taken in by rule, SAP in, Configurator and Drawings, Ask V2, Postgres, the discount system and a 3D platform. Phases are context here; the epics below follow capability.

Today (10 Dec 2026, local commit 9ffeb2d): 33,084 live items (31,104 from the HomeLane Store, the rest Nucleus's modules and V2's families) on V2's own Postgres 17 store; SPEC.html tracks 73 features built, 24 partial, 0 planned, 2 dropped.

## 2. Goals and non-goals

Goals (SPEC.html, "Goals"):
- A new SKU or module from its source to live in every app in 5 minutes or less.
- One catalogue for made-to-measure, fixed and site items (Nucleus and Valence together).
- Every price from one engine: quantities once per size, times the price version's rates, held to the margin floor.
- People and agents on the same screens; agents finish alone only what the approval policy allows.

Non-goals:
- Touching v1 (PD, 4 Nov 2026: "don't touch V1 at all"). V2 reads v1 only through a copy.
- A live link to Nucleus, Valence or SAP. Each comes in as a snapshot, by rule.
- Customer-facing pages. V2 is for people inside the organisation; the Catalogue shows no costs.
- Being HomeLane's system. It runs on PD's Mac; deploying it anywhere else is PD's and IT's call.
- Machine-ready factory files. Programs follow open-source writers and are not yet run on a machine.

## 3. Users and personas

| Role | What they do | Capabilities (`packages/store/src/access.ts`) |
|---|---|---|
| Admin | People, roles, approval policy; acts on anything | All |
| Approver | Approves and publishes what creators and agents make, never their own | See, run checks, approve items, masters, prices, ERP; undo any |
| Creator | Makes items, masters, costs, policy and rules; runs agents | Draft, edit masters, edit prices, propose ERP, run agents, undo own |
| Core design | Checks in every new module, or sends it back with a reason | Check in, see factory and activity |
| Category | What the catalogue offers: items, families, finishes, accessories, closing | Draft, edit and retire masters, run agents |
| Procurement | Costs and buying prices, SAP's prices in, boards and hardware | Edit prices and masters, propose ERP |
| D2M | Sizes, steps, construction, drawings, cut lists, SAP codes | See factory, draft, propose ERP |
| Pricing | Markups, discount bands, offer, design fee, HDS lines, cities and brands | Edit and publish prices |
| Sales or Business Manager, Business Unit Head, SVP Business | Approve discount requests up to their limit | Approve discounts |
| Viewer | The Catalogue and Ask V2; no costs, no changes | None |
| Agent | Draft and propose, never approve, publish or undo | Draft, edit, propose, run checks |
| Scripts | Act under the name they give, with the write token | All (system) |

Nobody is in the team roles yet; people are put in them on Admin (SPEC, row "Each team's workspace"). Who is in the core design team is parked for the team.

## 4. Scope

In:
- Items, families, masters (boards, finishes, shades, hardware), accessories, run items (skirting, counter tops, fillers).
- Price versions (New, Latest, Old), costs, policy layers (offer, hds, list, discount, nucleus), rule tiers, price lists by city and brand.
- Checks, proposals, change sets, check-in, approvals, the approval policy, undo, the change log.
- Ingest by rule: Nucleus dumps, the HomeLane Store's public catalogue and prices, SAP extracts.
- Configurator, Drawings, factory outputs, machine programs, the 3D platform.
- Agents on Claude with V2's own key, Ask V2 and the chat.
- Consumers: SpaceCraft's patch and export, project profit, the factory planner's snapshot, the discount calls for Homebook.

Out:
- Valence's master (buying prices, vendors): not read.
- Live cities other than Bengaluru (factors worked out, not live).
- The Asset Platform's models.
- Homebook and SpaceCraft calling the discount system (step 5 of 7, through the release gate).
- Grooves, cut-outs, beam saw and edge band files (the factory planner writes saw files, not V2).

## 5. Epics and stories

Status and dates come from SPEC.html's tracker (`data-status`, `data-since`), checked against the code: every "Where" path below exists. Section 11 lists where the tracker and the code disagree.

### Epic E1: Pricing engine

Goal: every price worked out by one engine from rows, never stored per SKU.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E1.S1 | As Pricing, I want one engine to configure an item, work out quantities and rates apart, and quote from selling rates with no costs, so that every app prices the same way. | Nucleus's B1S to the paisa; all 931 live v1 SKUs as v1's rule prices them; the cost-free bundle quotes all of them to the rupee. `engine/test/configure.test.ts`, `selling.test.ts`, `nucleus-b1s.test.ts` | Built | 2026-11-04 | `packages/engine/`, `packages/geometry/`, `phase1/` |
| E1.S2 | As D2M, I want V2 to build a module with the same panels Nucleus does, so that price and construction agree. | Same panels for the same module and size. Today the price maths matches but v1's B1S-S differs in side height, back panel, a shelf, shutter height, plinth | Partial | 2026-11-04 | `phase1/scripts/b1s-geometry.ts` |
| E1.S3 | As Procurement, I want HomeLane's raw-material price list as Latest, so that margins rest on HomeLane's costs. | 14 rates; 202 items move; none loses a price (PD's decision) | Built | 2026-11-04 | `data/costs/`, `data/versions/` |
| E1.S4 | As a designer, I want each saved line to keep the version and snapshot it was priced on, so that a requote moves only changed or added lines. | Lock in the engine and its bundle, tested through a release; SpaceCraft not yet on the bundle | Partial | 2026-11-04 | `packages/engine/src/lock.ts` |
| E1.S5 | As Pricing, I want an assumed cost to be list price without GST times the HDS line's cost to MRP, so that margin on order value matches HomeLane's within 2 points. | Live as `pv-2026-11-08-1`, no price moved. `engine/test/hds.test.ts` | Built | 2026-11-08 | `packages/engine/src/hds.ts`, `npm run hds:policy` |
| E1.S6 | As Category, I want costs to show only the margin a price leaves, so that no price is made from them (decision 21). | Every price is the dump's or the store's; Costs screen shows margin | Built | 2026-11-07 | `packages/web/src/pages/Costs.tsx` |
| E1.S7 | As Pricing, I want every other price as a multiplier on one, by city, brand, category or SKU, so that teams keep one price. | Narrowest wins; never under the class floor; checked and published as a cost. `store/test/lists.test.ts`. No list on V2's own store yet | Built | 2026-11-07 | `packages/engine/src/lists.ts`, Policy screen |
| E1.S8 | As Pricing, I want four levels that multiply (brand everywhere, brand in a city, city for every brand, one brand in one city), each drilled to a room, category or SKU, so that I set a percentage once. | Bengaluru takes no list of its own; a list naming neither city nor brand applies everywhere. `server/test/pricebook.test.ts` | Built | 2026-11-09 | `engine/src/lists.ts`, `server/src/pricebook.ts`, Cities and brands screen |
| E1.S9 | As anyone, I want V2 as fast at 32,600 items as at 2,400, so that screens stay usable. | One item configured in 7 to 12 ms; every item listed in 70 ms warm; publish in 0.6 to 0.7 s; snapshots 2,318 MB to 97 MB | Built | 2026-11-07 | `engine/src/price.ts`, `store/src/store.ts`, `npm run snapshots:compact` |
| E1.S10 | As a sales manager, I want a standard discount by quote value, an authority ladder, quotas and a request flow, so that every discount is inside a limit or has a named approver. | Steps 1 to 4 of 7 built and tested; numbers are placeholders; nothing set on the real store. `engine/test/discount.test.ts`, `authority.test.ts`, `server/test/discount-*.test.ts` | Partial | 2026-11-10 | `engine/src/discount.ts`, `authority.ts`, `flow.ts`, `store/src/requests.ts`, `quota.ts`, Discounts screens |

### Epic E2: Price versions, checks and publishing

Goal: every change checked against the whole rulebook, published as one event, and undoable.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E2.S1 | As Pricing, I want costs and policy as rows never edited, in New, Latest and Old versions with a check and a cost-free snapshot, so that a cost change never re-versions items. | A laminate change made a new version with its difference (173 items), no SKU re-versioned. `store/test/layers.test.ts`, `store.test.ts` | Built | 2026-11-04 | `packages/store/`, `phase2/` |
| E2.S2 | As an Approver, I want one item version checked on its own against Latest (every setting, finish, city, brand, rule), so that I approve with evidence. | B2S's new family: 15 settings, 6 finishes, 30 prices in 0.16 s. `store/test/items.test.ts` | Built | 2026-11-04 | `packages/store/src/itemCheck.ts` |
| E2.S3 | As an Approver, I want proposal, check, approval (stale once Latest changes), then one transaction to publish, so that no other price moves. | The database refuses anything but the item's new keys; one outbox event | Built | 2026-11-04 | `packages/store/src/items.ts` |
| E2.S4 | As a consuming app, I want the outbox in order with a cursor per consumer and the snapshot's difference, so that I hear a publish in about a second. | Server on 127.0.0.1:4192, long-polled feed, write API with a token. `server/test/server.test.ts` | Built | 2026-11-04 | `packages/server/` |
| E2.S5 | As Category, I want each rule's tier (must, good, off) as a row, so that New's check stops a publish that breaks a must-have. | 54 of 69 rules have a tier | Built | 2026-11-04 | `packages/store/src/rules.ts` |
| E2.S6 | As anyone who changed something, I want every change but an import undone as a change of its own, so that mistakes are cheap. | Refused when what it puts back has changed since; an undo can be undone | Built | 2026-11-04 | `packages/store/src/undo.ts` |
| E2.S7 | As D2M, I want the rules' numbers (filler, blind door, corner accessory, size steps, worktop band) as rows in the price version, so that I change them in New and check them across the catalogue. | The ten that decide most moved; Rules screen | Built | 2026-11-05 | `packages/geometry/src/rules/params.ts` |
| E2.S8 | As an Approver, I want a version whose check fails to go live when it fails today too and nothing new is found, so that old faults don't block fixes (PD, 6 Nov 2026). | Problems matched by rule and fault code; screens say "fails today too, no worse". 1 test | Built | 2026-11-06 | `packages/store/src/itemCheck.ts` |
| E2.S9 | As D2M, I want rules out of code and the cut list, DXF and SAP lines checked against Nucleus on 20 orders, so that factory output is proven. | Phase 6 exit. Rules out of code, twins and factory outputs built; 176 of 176 modules match Nucleus's definitions; the 20 real orders wait for Nucleus's output for them | Partial | 2026-11-05 | `phase6/`, `npm run phase6:nucleus` |

### Epic E3: Governance: roles, change sets and approval

Goal: four eyes on every change, many items changed as one, and the person always presses the button.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E3.S1 | As Admin, I want every person and agent a member with one role of capabilities, optionally held to categories, so that costs and writes follow the role. | Server checks every read of costs and every write; nobody can lock everyone out. `server/test/access.test.ts`, `org.test.ts` | Built | 2026-11-05 | `packages/store/src/access.ts`, `packages/server/src/api.ts` |
| E3.S2 | As a person, I want to sign in by name (passcode if set), see Approvals and Admin, so that I work under my role. | A master change by a role that can't approve its own waits as a request | Built | 2026-11-05 | `packages/web/src/pages/` |
| E3.S3 | As Category, I want one change over many items (a finish on a slot, a default shade, a size range), previewed, checked item by item, approved once, so that bulk work is one decision. | One change in Activity, one snapshot, one feed event; four eyes. `server/test/sets.test.ts` | Built | 2026-11-06 | `packages/store/src/sets.ts`, `pages/Sets.tsx` |
| E3.S4 | As Category, I want to retire a shade or finish with its replacement in one change set, so that no live item is left without it. | Whole or not at all; undone as one. Boards not yet. `server/test/masters-set.test.ts` | Built | 2026-11-06 | `packages/store/src/sets.ts`, `pages/Masters.tsx` |
| E3.S5 | As Admin, I want seven approval-policy rules that let low-risk checked work through, all off to start, so that I choose what goes without a second person. | Policy acts under its own name; every rule off on the real store; switching one on is PD's. `server/test/policy.test.ts` | Built | 2026-11-06 | `packages/store/src/policy.ts`, `pages/Approvals.tsx` |
| E3.S6 | As Core design, I want every new module to wait for my check-in before an approver sees it, so that construction is checked by someone who did not make it. | Check in or send back with a reason; edits of live modules and the ingest's sets skip it | Built | 2026-11-07 | `packages/store/src/items.ts`, `pages/Checkin.tsx` |
| E3.S7 | As Category, I want twins and -DC copies found, and to fold one into its family with its code kept as an alias, so that there is one code per family. | 11 twin groups found, none folded (a person's call); undone from Activity | Built | 2026-11-05 | `packages/store/src/families.ts` |
| E3.S8 | As Category, I want items closed to new designs as one change set, each with its rule, so that designs that have them keep them. | New's check lists a closed item without a price and does not stop; SpaceCraft's feed marks it closed | Built | 2026-11-07 | `packages/store/src/sets.ts` (kind close) |

### Epic E4: Masters, finishes and accessories

Goal: boards, finishes, shades and hardware as rows, offered by rule and changed in bulk.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E4.S1 | As Category, I want boards, finishes, shades and hardware as rows with codes, vendor, ERP and look, so that the vocabulary comes from them. | 1,032 from the copy of v1; no price moved; nothing a live item uses can be closed | Built | 2026-11-04 | `packages/store/src/masters.ts` |
| E4.S2 | As Category, I want rules that offer or withhold finishes on every item they reach, previewed over the catalogue, so that I don't edit items one by one. | No item re-versioned; only live finishes offered; must-have rules stop a publish when a finish can't be priced. 6 tests, `server/test/offers.test.ts` | Built | 2026-11-05 | `packages/engine/src/offers.ts`, `store/src/offers.ts`, `pages/Offers.tsx` (now the Finishes tab of Rules) |
| E4.S3 | As Category, I want a vendor's shade card read, matched and its new shades proposed as one change set, so that a card is one approval. | No colours guessed; a discontinued row never added; HL Luxe's 112 rows gave 33 new shades. `server/test/shadecard.test.ts` | Built | 2026-11-06 | `store/src/shadecard.ts`, `agents/src/shadecard.ts` |
| E4.S4 | As Category, I want each live shade kept or retired by rule (dump, Nucleus core colours, the store), so that shades come from HomeLane's catalogue only (decision 19). | Rules `nx.shade.keep`, `retire`, `replace`, `nx.family.default-shade`. `nucleus/test/shades.test.ts` | Built | 2026-11-07 | `packages/nucleus/src/shades.ts` |
| E4.S5 | As Category, I want masters grouped and sorted (by finish, family, colour, vendor, make), so that I find them. | Each group shows swatches, count and live use | Built | 2026-11-09 | `pages/Masters.tsx` |
| E4.S6 | As Category, I want every kit part, drawer system and hinge on live modules listed by make, and to add, replace or remove them in bulk, so that hardware changes are one set. | One bulk change set, previewed and checked item by item. Handles not here yet. `store/test/accessories.test.ts` | Built | 2026-11-08 | `packages/store/src/accessories.ts`, `pages/Accessories.tsx` |

### Epic E5: Sources in by rule (Nucleus, the HomeLane Store, SAP)

Goal: every outside source comes in as staged data, every error decided by a named rule, never fixed by hand.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E5.S1 | As D2M, I want Nucleus's dumps staged read only, with credential tables never read past their columns, so that the source is safe to use. | 2.1 GB staged in 15 s; 7 tables never read; staging again gives the same store. `nucleus/test/nucleus.test.ts` | Built | 2026-11-06 | `packages/nucleus/src/stage.ts`, `npm run nucleus:stage` |
| E5.S2 | As Category, I want each kind of error in Nucleus decided by one rule, written beside the stage, so that no case is fixed by hand. | 29 rules; 2,451 modules in, 31 held, 27 merged; same dump decided the same twice | Built | 2026-11-06 | `packages/nucleus/src/rules.ts`, `npm run nucleus:rules` |
| E5.S3 | As D2M, I want a module's sizing to be its range at its step plus every listed size, so that non-standard sizes sell as standard (PD, 6 Nov 2026). | 266,942 listed sizes become 9,399 rows; 1,627 modules sell every size in range | Built | 2026-11-06 | `packages/nucleus/src/sizing.ts` |
| E5.S4 | As Category, I want Nucleus's masters crosswalked to V2 and new ones proposed as one change set (N1), so that modules find their materials. | 132 new masters on a copy; published on V2's own store 7 Nov | Partial | 2026-11-06 | `packages/nucleus/src/masters.ts` |
| E5.S5 | As Pricing, I want Nucleus's base prices as rate rows kept apart from V2's costs (N2), so that both can be compared. | 2,343 priced things as 565 rows; no item price moves; waits for PD's review | Partial | 2026-11-06 | `packages/nucleus/src/costs.ts` |
| E5.S6 | As Category, I want every HomeLane module the rules let in as one V2 family with one sizing (N3), so that the library is complete. | 139 in V2, 2,136 new, 207 held; drafted specs agree on 151 of 153 | Partial | 2026-11-06 | `packages/nucleus/src/families.ts` |
| E5.S7 | As D2M, I want modules built from Nucleus's construction rows (N4), so that panels match. | Exact parity 136 of 160 and 2,061 of 2,152; waits for PD's review | Partial | 2026-11-06 | `packages/nucleus/src/construction.ts` |
| E5.S8 | As Pricing, I want Nucleus's bill rebuilt for any module at any size, with shadow prices against V2's (N5), so that the maths can be checked. | B1S sample to the paisa | Partial | 2026-11-06 | `packages/nucleus/src/boq.ts`, `npm run nucleus:shadow` |
| E5.S9 | As D2M, I want the dump's SAP material codes read into factory SAP lines (N6), so that lines carry HomeLane's codes. | Coded SAP lines 1,122 of 1,765 (from 223) | Built | 2026-11-06 | `packages/nucleus/src/sap.ts` |
| E5.S10 | As Pricing, I want each city's factor on Bengaluru's markups kept as rows (N7), so that cities can go live when PD says. | 32 cities, 67% within 1% of their factor; not live | Partial | 2026-11-06 | `npm run nucleus:cities` |
| E5.S11 | As D2M, I want a new dump compared with the last (N8), so that each change reaches the stage that would propose it. | Tested on a planted dump; waits for the next real one | Built | 2026-11-06 | `packages/nucleus/src/watch.ts` |
| E5.S12 | As Pricing, I want a library module priced by Nucleus's bill for whatever is chosen (N9), with no fallback to V2's price (decision 14). | 122 of 176 items priced by Nucleus's bill on a copy (most under V2's own). `engine/test/nucleus-price.test.ts` | Partial | 2026-11-06 | `packages/engine/src/nucleusPrice.ts`, `nucleus/src/pricing.ts` |
| E5.S13 | As Category, I want all modular furniture from the Nucleus dump (N10), with ended modules closed and V2's own designs withdrawn, so that modular is one catalogue. | 1,824 ready on V2's own store, 72 held; published in `pv-2026-11-07-1`. `server/test/nucleus-catalogue.test.ts` | Partial | 2026-11-06 | `packages/nucleus/src/catalogue.ts` |
| E5.S14 | As D2M, I want each wardrobe priced with Nucleus's internal set per section (N11), so that wardrobes match. | On a copy; choosing another set not yet | Partial | 2026-11-06 | `packages/nucleus/src/internals.ts` |
| E5.S15 | As Category, I want every HomeLane Store SKU in V2 from its public catalogue, never a cost field, so that Magento can retire. | 31,204 SKUs read; 31,104 live in V2 via 126 change sets, every one passing its check | Partial | 2026-11-07 | `hlstore/scripts/catalogue.ts`, `build.ts`, `ingest.ts`, `looks.ts` |
| E5.S16 | As Pricing, I want every non-modular item at the HomeLane Store's selling price (MRP and selling only), so that prices come from HomeLane's own catalogue. | On a copy 451 of 496 priced, 45 withdrawn; published in `pv-2026-11-07-1` | Partial | 2026-11-06 | `hlstore/scripts/prices.ts` |
| E5.S17 | As Procurement, I want SAP's extracts staged by rule (bank and identity columns never loaded) and buying prices proposed into New, so that the master stays current. | Bay One sheet as SAP would export it: 13 of 14 cost rows equal to Latest; a name match waits for a named person (`sap:agree -- --by`). No real extract yet. `sap/test/sap.test.ts` | Partial | 2026-11-08 | `packages/sap`, `docs/sap-ingest.md` |
| E5.S18 | As Pricing, I want what the dump leaves unpriced decided by rule: a board with no rate at a thickness from its nearest thickness, a unit's own top as a front in its shutter finish, a vanity's granite top from the HomeLane Store, so that units are not closed for a missing rate. | Rules `nx.price.near-thickness`, `nx.price.own-top`, `nx.price.vanity-top`; live in `pv-2026-11-14-1`, `pv-2026-11-15-1`, `pv-2026-11-15-2`; 77 items opened again (change set #176), 12 left closed for the team. `engine/test/nucleus-price.test.ts` | Built | 2026-11-15 | `packages/nucleus/src/pricing.ts`, `engine/src/nucleusPrice.ts`, `npm run nucleus:near-thickness`, `nucleus:own-top`, `nucleus:vanity-top` |

### Epic E6: Items, sizes and creation

Goal: any live item opened at any allowed setting, and new modules made by one flow, by form or by asking.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E6.S1 | As a designer, I want any live item at any setting it allows, with why each option is or isn't offered and the bill part by part, so that I see what can be sold. | No costs for a role that doesn't see them; only each section's default internal set priced. `server/test/configurator.test.ts` | Built | 2026-11-07 | `packages/server/src/configurator.ts`, `pages/Configurator.tsx` |
| E6.S2 | As a Creator, I want one Create flow whether I fill the form or ask Claude to fill it, so that AI and manual follow the same check. | Check writes nothing; Draft makes a proposal; Claude names the nearest live module when none fits. `server/test/create.test.ts`, eval `v2-create` | Built | 2026-11-08 | `pages/Create.tsx`, `pages/New.tsx`, `/api/create/*` |
| E6.S3 | As Category, I want groups down the side and families as rows on Items, so that I pick a whole family for a change set. | 10,444 curtains shown as 289 families | Built | 2026-11-08 | `pages/Items.tsx` |
| E6.S4 | As D2M, I want a field for each axis's steps in the Configurator, previewed and kept per item or category as a change set, so that sizes follow the rule. | Steps only get finer across a category; a Viewer tries, never keeps. `server/test/off-size.test.ts` | Built | 2026-11-08 | `server/src/configurator.ts` (`withSteps`, `stepsPlan`) |
| E6.S5 | As D2M, I want every made-to-measure axis in 5 mm steps, except units sized by their part or cut to site, so that sizes match PD's brief. | 1,123 items, 2,034 axes moved, none made worse, no price moved; change sets #152, #153. `engine/test/sizes.test.ts` | Built | 2026-11-08 | `npm run sizes:steps`, geometry `SIZED_BY_PART` |
| E6.S6 | As D2M, I want a Nucleus module drawn at the thicknesses Nucleus cuts it from, so that 3D, drawings and cut list agree with the bill. | 16,924 of 19,630 panels at size and thickness (12,157 before); no price moves. Since 25 Nov 2026 (found by Module Analytics' QC): a module whose Nucleus rows give it drawer boxes no longer keeps V2's metal drawer sides too (600 modules were drawn and drilled twice), and a short joint's dowel goes to the bolt's other side or is left out, never drilled onto the bolt | Built | 2026-11-07 | `engine/src/configure.ts` (`nucleusDrawn`), `geometry/src/generators/nucleus.ts` |
| E6.S7 | As Pricing, I want skirting, counter tops and fillers as run items bought by the run, so that the quote stays short and cost is right. | 4.1 m skirting, 2 lengths, on a copy; live since `pv-2026-11-12-1`. `geometry/test/runs.test.ts` | Built | 2026-11-12 | `geometry/src/rules/runs.ts`, `generators/run.ts` |

Dropped:

| ID | Story | Reason |
|---|---|---|
| E6.D1 | Create by asking Claude, on its own (7 Nov 2026) | Folded into one Create flow with the form (8 Nov 2026) |

### Epic E7: Agents and Ask V2

Goal: agents draft, check and answer on V2's own key under caps; a person always approves.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E7.S1 | As Admin, I want one agent runtime with runs, steps, tokens and cost recorded and spend capped per run, day and in all, so that agents can't overspend. | Caps $2 a run, $10 a day, $20 in all (`DEFAULT_CAPS`); agents never approve, publish or undo. `agents/test/agents.test.ts` | Built | 2026-11-04 | `packages/agents/` |
| E7.S2 | As a Creator, I want the Engineer and Librarian to draft a module from a drawing or a fixed item from a product sheet, from its nearest family with evidence for every value, so that drafting is minutes. | Proven offline and on 10 real cases with canned agents; eval `v2-draft-agents` covers the Engineer | Partial | 2026-11-04 | `agents/src/agents.ts`, `store/src/draft.ts` |
| E7.S3 | As an Approver, I want the Checker (code, no model) to check every draft and grade its risk, so that findings come first. | Medium when a value is assumed or price moves over 30% from its family | Built | 2026-11-04 | `packages/store/src/draft.ts` |
| E7.S4 | As Procurement, I want the Buyer to put a rate card's like-for-like lines into New and the ERP mapper to fill SAP gaps with evidence, so that upkeep is drafted. | Proven offline. `agents/test/upkeep.test.ts` | Built | 2026-11-05 | `packages/agents/`, `store/src/erp.ts` |
| E7.S5 | As Category, I want the Checker's sweep over every live item, each kept and compared, so that I see what is new. | 931 items in 0.4 s: 21 no price, 14 break a must-have, 675 costs assumed | Built | 2026-11-05 | `packages/store/src/sweep.ts` |
| E7.S6 | As Admin, I want a new module and a fixed item each from source to SpaceCraft in 5 minutes on 10 real cases, so that the goal is proven. | With canned agents all 10 reach SpaceCraft (median 2.4 s without the model); the real run on Claude not made | Partial | 2026-11-04 | `phase5/`, `pages/Agents.tsx` |
| E7.S7 | As Category, I want the Offers agent to propose finish rules as a card I put in New, so that I change offers in words. | "No glass on kitchen shutters" became a rule, published by PD, about $0.04 a turn. Eval `v2-offers` | Built | 2026-11-05 | `agents/src/offers.ts` |
| E7.S8 | As anyone, I want a chat on every screen that keeps my conversations and proposes changes as cards, so that I can ask from anywhere. | Writes nothing on its own; conversations kept in the browser | Built | 2026-11-08 | `packages/web/src/Chat.tsx`, `POST /api/ask` |
| E7.S9 | As D2M, I want a module agent beside the Configurator that reads the canvas and rules and proposes changes as cards, so that construction is checked in conversation. | Reads only; $0.17 a turn on B2S. Eval `v2-module`, `server/test/module-agent.test.ts` | Built | 2026-11-09 | `agents/src/module.ts`, `pages/ModuleAgent.tsx` |
| E7.S10 | As Core design, I want "Review with Claude" on Check-in to read six canvas pictures and the bill and recommend, so that I check faster. | Recommends only; found a Create draft missing hinges, handle and runners ($0.32). Eval `v2-review` | Built | 2026-11-08 | `agents/src/review.ts`, `pages/Checkin.tsx` |
| E7.S11 | As a Viewer, I want to ask about the catalogue in plain words, so that I find items and prices without a cost ever reaching me. | Reads as the person asking; writes only its run; $0.03 to $0.20 a question. Eval `v2-ask`, `server/test/ask.test.ts` | Built | 2026-11-08 | `agents/src/ask.ts`, `web/src/AskPanel.tsx` |

### Epic E8: Drawings and factory outputs

Goal: any module at any setting drawn, inspected and sent to the factory as files.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E8.S1 | As D2M, I want for any item at any setting the cut list, a DXF of every panel with holes, and SAP lines, so that the factory gets one source. | All 176 modules built, 176 match Nucleus's definitions; 20 real orders wait for Nucleus's output | Partial | 2026-11-05 | `packages/server/src/factory.ts` |
| E8.S2 | As D2M, I want Drawings: 3D with every hole, elevations, section A-A, plan, drill sheets, cut list and BOM as Nucleus cuts it, so that I can check a module. | All 2,027 Nucleus modules drawn on a copy, none failing, 0.75 s each. `server/test/drawings.test.ts` | Built | 2026-11-07 | `packages/server/src/drawings.ts` |
| E8.S3 | As D2M, I want each drilled panel as Homag (.mpr) and Biesse (.cix) programs, zipped with a README, so that drilling centres can read them. | Holes only; never run on a machine; assumptions in `MACHINE_ASSUMPTIONS`. `server/test/machine.test.ts` | Partial | 2026-11-12 | `packages/geometry/src/machine.ts`, `server/src/zip.ts` |
| E8.S4 | As Core design, I want one canvas for inspection (assembled, exploded, laid flat, holes, parts hidden), so that I see construction. | A clicked part gives name, group and size; drill sheet for factory roles | Built | 2026-11-08 | `packages/web/src/canvas.tsx` |
| E8.S5 | As D2M, I want the Configurator's canvas full width with every board dimensioned, mesh view and a parts table, so that sizes are visible. | Drill sheets only for a role that sees factory files | Built | 2026-11-09 | `web/src/canvas.tsx` |

### Epic E9: 3D and pictures

Goal: every live item has a 3D status and a picture, built by code or drawn by Claude and checked.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E9.S1 | As D2M, I want 3D as a platform: a job in, a GLB, four thumbnails, a check report and a status out, kept by what makes it, so that a cost change never rebuilds a model. | 3,621 of 3,865 modular and designed models pass every check; steps 1 to 3 built, uploads built (E9.S8); the Claude route for kinds with no design type not yet. `server/test/models3d.test.ts` | Partial | 2026-11-14 | `store/src/models3d.ts`, `server/src/models3d*.ts` |
| E9.S2 | As a designer, I want fixed items drawn by their designs, so that they can be seen and placed in SpaceCraft. | 1,827 furniture and 57 appliance items in 3D; 72 sofa cum beds and 80 sectionals left. `engine/test/fixed-designs.test.ts` | Partial | 2026-11-09 | `geometry/src/generators/store/` |
| E9.S3 | As a designer, I want ten store sofas modelled the V1 way, so that they look real. | 172 variants published as change set #155. `engine/test/sofa-designs.test.ts` | Built | 2026-11-09 | `generators/sofaDesign.ts` |
| E9.S4 | As a designer, I want each sofa's fabric colours read from its photos, so that the model shows real colours. | $0.10 of Haiku; 16 of 18 new-range fabrics take their photo colour | Built | 2026-11-09 | `designs/scripts/sofa-fabrics.ts` |
| E9.S5 | As a designer, I want sheen and clearcoat in the GLB, so that cloth and wood read real in SpaceCraft. | Every fabric and wood item, V1's sofas and beds too. `server/test/glb-looks.test.ts` | Built | 2026-11-09 | `server/src/glb.ts` (`withSheenAndCoat`) |
| E9.S6 | As Admin, I want design trials of Opus, Sonnet and Haiku on one brief, so that I know if a smaller model draws as well. | First run $0.94; every model within 3% of size; one run is a sign, not a measure. `server/test/trials.test.ts` | Built | 2026-11-09 | `designs/scripts/trial.ts`, `server/src/trials.ts` |
| E9.S7 | As anyone, I want every card to show the item's photo or drawn model, and the rest listed for sourcing, so that gaps are known. | 28,579 with a photo, 2,650 drawn, 1,729 with none | Partial | 2026-11-07 | `/api/platform/:sku.jpg`, `/api/pictures/missing.csv` |
| E9.S8 | As a designer, I want V2 to keep a model made elsewhere (3D Studio's real beds) for an item's live version and show it in place of its own, so that real models reach SpaceCraft. | A binary glTF up to 40 MB for the live version only, kept by its hash with who made it and its checks; shown by an upload mark, a change in Activity, undone to the platform's model; the item's `model.glb`, the 3D board and `/spacecraft/model` serve it; the export keeps the frame's footprint. Drafting, held to the role's categories. `server/test/models3d.test.ts` | Built | 2026-11-23 | `POST /api/models/upload`, `/api/models/mark`, `store/src/models3d.ts` (`keepUpload`, `uploadsShown`), `/spacecraft/model-source` |
| E9.S9 | As a designer, I want bought appliances drawn to their store photos by Claude on a design type, checked and published as a change set, so that they look like the real product. | Design types for TVs, ovens and microwaves, refrigerators, washers, dishwashers, chimneys, hobs, sinks, purifiers, geysers and countertop appliances; passes as change sets #156 to #168, each published by a person; cost shown first | Built | 2026-11-14 | `geometry/src/generators/store/`, `server/src/models3d-claude.ts`, `designs/scripts/photo-3d.ts` |

### Epic E10: The Catalogue, workspaces and analytics

Goal: anyone in the organisation browses what can be sold; each team lands on its own work.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E10.S1 | As anyone at HomeLane, I want the catalogue by department, group, family and item, with search and filters, so that I see what is available. | 13 departments, 95 groups, 12,397 families, 32,958 items; no costs. `server/test/catalogue.test.ts` | Built | 2026-11-08 | `server/src/catalogue.ts`, `pages/Catalogue.tsx` |
| E10.S2 | As anyone, I want icons, section colours and number cards, so that screens read quickly. | Icons drawn in V2, no icon font | Built | 2026-11-08 | `web/src/icons.tsx`, `workspace.ts` |
| E10.S3 | As a team member, I want screens in sections by work, my role's first, landing on a Home with my numbers, so that I see what waits for me. | Procurement, Category, D2M and Pricing roles exist; nobody in them yet | Built | 2026-11-08 | `web/src/workspace.ts`, `pages/Home.tsx` |
| E10.S4 | As PD, I want analytics from only what V2 holds, nothing simulated, so that numbers are real. | One dump and one store read so far; each section says so | Built | 2026-11-07 | `server/src/platform.ts`, `pages/Analytics.tsx` |

Dropped:

| ID | Story | Reason |
|---|---|---|
| E10.D1 | The Module Platform (7 Nov 2026) | Became the Catalogue (PD, 8 Nov 2026); `#/platform` now lands on the Catalogue (`web/src/main.tsx`) |

### Epic E11: SpaceCraft and project profit

Goal: SpaceCraft designs on V2's catalogue and prices, and V2 sees each project's margin.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E11.S1 | As a designer, I want SpaceCraft v3 on V2 from its Catalogue menu, each published item a unit priced by V2's engine, so that a new item reaches the canvas in seconds. | Approved to SpaceCraft in 4.1 s at the same price (phase 3 exit); units V2 closed go in no fresh design; furniture from V2 since 15 Nov (E11.S4). Not yet: pricing on the bundle, a live merge, presets from V2 | Partial | 2026-11-04 | `packages/server/src/spacecraft.ts`, SpaceCraft `editor.html` |
| E11.S2 | As a designer, I want new Nucleus families placed where the canvas unit most like them stands (rule `sc.place.nearest`), so that they appear in the finder. | 1,445 of 1,724 families placed; the rest each with its reason | Built | 2026-11-07 | `server/src/spacecraft.ts` (`placeOf`) |
| E11.S2b | As a designer, I want a module no canvas unit is like (a grain trolley, an oven and microwave tall, a bar or kids' unit) given a place of its own (rule `sc.place.own`), so that every module with 3D is in the finder. | 179 units placed by their purpose and class; fillers, panels and showroom stands not | Built | 2026-11-15 | `server/src/spacecraft.ts` `ownPlace` |
| E11.S3 | As Pricing, I want each SpaceCraft design on V2 to send its lines and be costed by Nucleus's bill, with a labelled cancellation model, so that I see project margin. | Journey 02 replayed: 80 of 93 modular lines by Nucleus, the project's margin up. `store/test/projects.test.ts` | Built | 2026-11-07 | `store/src/projects.ts`, `/spacecraft/profit`, Projects screen |
| E11.S4 | As a designer, I want SpaceCraft's whole catalogue written from V2 (PD: "bring all of V2"), so that v3 and v4 design on V2's units, sofas, beds, appliances and store pieces with their 3D. | V2's units over V1's release; HomeLane's sofas and beds in every fabric, V2's appliances, ACs and fans, the store pieces in `tools/spacecraft-pieces.json`; models and icons as files, kept by version and upload; rules, price policy and boards stay V1's, marked. SpaceCraft v3 and v4 read it by default | Built | 2026-11-15 | `npm run spacecraft:export`, `tools/spacecraft-export.ts` |

### Epic E12: Platform, store and operations

Goal: V2 measured, designed, and run as a service on this Mac.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E12.S1 | As PD, I want a spec and architecture drawn from Nucleus, Valence and Asset Platform documents, so that V2 keeps Nucleus's shape. | Drafts for PD's review | Built | 2026-11-03 | `docs/` |
| E12.S2 | As PD, I want v1 measured on a copy (engine, whole-catalogue check, Create, export, gate, cadence), so that V2's targets rest on numbers. | v1 read only through its snapshot endpoint; its code run on the copy on :4191 | Built | 2026-11-04 | `phase0/` |
| E12.S3 | As a person, I want a screen for every layer (Items, Masters, Looks, Costs, Policy, Rules, Versions, Activity), so that every change is visible and undone from Activity. | Phase 4 exit: every layer changed and undone | Built | 2026-11-04 | `packages/web/`, `server/src/api.ts` |
| E12.S4 | As Admin, I want V2's store on Postgres 17 from its own folder, so that more than one process may hold it. | Store copied in 21 s, every count the same; 123 of 123 tests on Postgres | Built | 2026-11-07 | `store/src/db.ts`, `tools/pg.ts`, `npm run serve:pg` |
| E12.S5 | As Admin, I want V2 run as a service with compression, caching, restarts on a fault and a backup a day, so that it is usable as an engine. | Every screen 0.01 to 0.2 s; backup 14 s, restored exactly; continuous test green (10 passed, 2 skipped) | Built | 2026-11-08 | `npm start`, `tools/pg-lib.ts`, `server.ts` |

## 6. Workflows

From SPEC.html's tracker, `docs/v2-architecture.md` and `docs/operations.md`, checked against the code.

1. **A new item to live.**
   1. A Creator fills Create (or asks Claude to fill the same form); an agent may draft from a drawing or product sheet.
   2. Check writes nothing; Draft makes a proposal. The Checker checks it at once and grades its risk.
   3. A new module waits for Core design to check it in (or send it back with a reason).
   4. An Approver who did not make it approves; the approval goes stale if Latest changes.
   5. Publish runs in one transaction: publication, the item's costs into Latest, a new snapshot, one outbox event.
   6. SpaceCraft (on V2) hears the feed and offers the unit about 4 s later.
2. **A price change.** Edit costs or policy in New (Costs, Policy, Rules, Cities and brands); New's check runs every live item; a must-have break stops the publish; publishing makes New Latest with a cost-free snapshot.
3. **A change over many items.** Pick items or a family on Items (or a shade on Masters, or accessories), say one change, preview it, propose it as a change set; checked item by item ("no worse" applies), approved once, published once, undone as one from Activity.
4. **Nucleus in.** `nucleus:stage`, then `nucleus:rules`, then the stages (masters, costs, families, construction, pricing, catalogue, shades) as change sets, first on a copy, then on V2's own store after PD's review.
5. **The HomeLane Store in.** `hlstore:catalogue`, `hlstore:build`, then `hlstore:prices` into New and published, then `hlstore:ingest` as change sets.
6. **SAP in.** Drop an extract in `.data/sap/drop`; `sap:stage`, `sap:plan`, `sap:propose` (buying prices into New as cost rows); a name match prices nothing until a named person agrees it (`sap:agree -- --by`).
7. **To the factory.** Configurator at a setting, then Drawings: 3D, drill sheets, cut list and BOM CSVs, DXF, Homag and Biesse zips.
8. **SpaceCraft's catalogue.** `npm run spacecraft:export` with the server running writes `SpaceCraft Alterego/prototype-3/data/v2/hl_catalogue.js`: V2's units over V1's release, HomeLane's sofas and beds, V2's appliances and the store pieces from V2 with their models as files (an uploaded model in place of V2's own, at the frame's footprint), the rest (rules, price policy, boards) V1's and marked v1.
10. **A real model in.** 3D Studio uploads a bed's GLB as "3D Studio" (`POST /api/models/upload`); V2 keeps it, shows it by an upload mark (undone from Activity), and the next export sends it.
9. **A question.** Anyone asks in Ask V2 or the chat; it reads as their role; a change comes back as a card the person presses.

## 7. Data

V2 stores everything in its own Postgres 17 store (127.0.0.1:4196, data in `.data/pg`); the PGlite folder `.data/store` stays as the way back and for copies. The generated [ER.md](ER.md) draws it in groups: price versions (`price_version`, `cost_rate`, `policy_row`), items and what is live, masters and SAP, the feed (outbox and consumer cursors), people, roles and approval, agents (runs and steps), Activity, project profit, store housekeeping.

Outside the store:
- `.data/agent-spend.jsonl` (agents' spend ledger) and `.data/3d-spend.jsonl` (3D Claude passes).
- `.data/models/<hash>/` (3D platform: GLB and thumbnails; uploaded models too, kept in `item_model` under the setting `upload` and shown by a `model_mark` of kind `upload`), `.data/media` (textures, photos).
- `.data/nucleus/<dump>/` (staging and decisions), `.data/sap/` (drops, stages, plans).
- `data/costs/`, `data/versions/`, `data/sap/config.json` and `crosswalk.json` (tracked).
- `.data/backups` (one a day).

## 8. Non-functional requirements

- **Localhost only.** The server listens on 127.0.0.1 (`server/src/server.ts`) and refuses other host names and writes from other sites.
- **Secrets.** `.data/pg.url`, `.data/token` and `~/.protos/sku-creator-v2.env` are never printed or copied. Nucleus's credential tables and SAP's bank and identity columns are never loaded.
- **No real customer data.** Journeys use synthetic, nameless test data; the store reads only public HomeLane Store pages and never vendor prices.
- **Claude cost caps.** V2's own key, not the shared `claude.env`. Agents: $2 a run, $10 a day, $20 in all (PD, 4 Nov 2026). Evals: $1 each. 3D Claude passes keep a separate ledger with a cap per run.
- **Agents never approve, publish or undo.** The store refuses.
- **Roles.** Every read of costs and every write is checked; a Viewer is never sent a cost.
- **Performance.** One item configured in 7 to 12 ms; every screen 0.01 to 0.2 s at 33,000 items.
- **One process holds the store.** Test writes run on a copy; stop the server with Ctrl-C so the store closes.
- **Resilience.** Restarted on a fault; a backup a day; a dropped Postgres connection does not crash the server.

## 9. Dependencies and interfaces

| Other prototype | Direction | How |
|---|---|---|
| SKU Creator v1 | Reads, on a copy only | Its snapshot endpoint, then its code on :4191 (`npm run phase0:clone`) |
| SpaceCraft v3 and v4 | Writes to it | `/spacecraft/patch.js` for `?catalogue=v2` and the Catalogue menu (`prototype-3/js/catalogue_menu.js`); `npm run spacecraft:export` into `prototype-3/data/v2/` |
| SpaceCraft | Reads from it | `prototype-3/data/hl_catalogue.js` (rooms, groups, roles, colours); the phase 3 exit test drives it with `tools/release/chrome.mjs` |
| SpaceCraft designs | Receives | Each design's lines for project profit (`/spacecraft/profit`) |
| 3D Studio Alterego (:5285) | Read by it, uploads to it | Reads V2 over its API with V2's token as "3D Studio" (no price or cost); uploads real beds with `POST /api/models/upload` (`npm run real:push` there) |
| SKU Creator V3 | Read by it | V2 as a read-only reference; its brief is V2's `docs/construction-system.md` and `docs/construction-research/` |
| Factory Alterego (:5270) | Read by it | `GET /snapshot/latest`; imports `packages/geometry/src/index.ts` and `packages/server/src/zip.ts` |
| Homebook | Planned | Discount requests through the write token (step 5 of 7, not yet called) |
| Nucleus dumps | Reads | `Nucleus Config Database Dump/`, `Nucleus Pricing Database Dump/` in Protos's root (`V2_NUCLEUS_CONFIG`, `V2_NUCLEUS_PRICES`) |
| HomeLane Store | Reads | Public catalogue and prices only |

Ports: 4191 (v1 on a copy), 4192 (V2's server and screens), 4196 (V2's Postgres).

## 10. Quality

- **Tests.** 289 named tests in 54 files across engine, geometry, store, server, agents, nucleus, sap and the job guards, all offline with no Claude ([TESTS.md](TESTS.md)). Run by `npm test` in V2, and by `npm run test:dev` from Protos (its `sku-v2` suite).
- **Agent evals.** 6 live evals, $1 cap each: `v2-ask`, `v2-create`, `v2-draft-agents`, `v2-module`, `v2-offers`, `v2-review` ([EVALS.md](EVALS.md)). A person runs them. The Librarian, Buyer, ERP mapper and shade card agents have no eval.
- **Phase exit tests.** `phase2:exit`, `phase3:exit`, `phase4:exit`, `phase5:exit`, `phase6:nucleus`, each on a copy.
- **Continuous.** `npm run continuous` runs every phase's test and the real store's invariants on a copy (`-- --no-claude` skips agents' spend).
- **3D.** `npm run models:check` on a throwaway copy.
- **Release gate.** Protos's `npm run release` does not run V2's tests (no V2 gate in `tools/release/gates.mjs`); `npm run doctor` only lists V2 among the projects.

## 11. Open questions and risks

Risks:
- **Costs are partly assumed.** Store items' costs come from HDS lines until Valence gives buying prices (decision 24); the cancellation model's shares are assumptions.
- **The 5 minute goal is unproven on real Claude.** Phase 5's 10 cases ran with canned agents only.
- **Nucleus's data has gaps.** Some choices have no price (a knob handle, some glass), ended modules sit in the dump; V2 closes them by rule.
- **One city, one Mac.** Bengaluru only; backups on the same disk.
- **Machine programs are assumed.** Reference corner, edge-face directions and drilling modes wait on a real file from a factory.

Open questions for PD (from SPEC and `docs/prd.md`):
- Who besides PD gets a role, and who is in core design and D2M?
- Which approval-policy rules go on first, if any?
- When do the other 32 cities go live, and on which factors?
- Does the 3D Claude ledger count against the agents' $20 cap? The code keeps it apart (`server/src/models3d-claude.ts`), while CLAUDE.md states $20 for phase 5 in all.

SPEC vs code (the code wins), as checked on 10 Dec 2026:
- The SPEC header, the dropped rows' State cells, the Phase 5 and Phase 6 rows and the missing `spacecraft:export` row were put right on 10 Dec 2026.
- The 9ffeb2d commit message says the kitchen rules are "sent to SpaceCraft". In V2 they are only in its copy of SpaceCraft's rules register (`packages/geometry/src/rules/spacecraft.ts`, `sc.kitchen.v3`, `sc.kitchen.lofts`): nothing in V2 reads them but the rule log's date, and `spacecraft:export` still sends V1's rules.
- `packages/web/src/pages/Platform.tsx` remains as a leftover file; `#/platform` routes to the Catalogue.
- `docs/construction-system.md` is a brief for SKU Creator V3; nothing in V2 is built from it.
