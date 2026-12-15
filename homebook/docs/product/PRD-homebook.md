# Homebook, ledger, console and field apps: PRD

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Version scope: `oms-console/` (the ledger service in `server/`, the console, InsitePro in `src/insitepro/`, HomeLane Partner in `src/vendor/`, the sandbox and its scripts), `sandbox-plan/`, the design docs at the folder root. Spec: [SPEC.html](../../SPEC.html). The customer app has its own PRD: [PRD-customer-app.md](PRD-customer-app.md).

Homebook is our prototype order ledger, called Roster until 15 Oct 2026. HomeLane's real Roster is a different tool. Code names with `roster` stay (`ROSTER_MODE`, `ROSTER_LEDGER`, `roster_link.js`).

## 1. Summary
A home's truth is spread across about a dozen tools and people (the spec's estimate). Homebook keeps HomeLane's OrderWise core as a stub, puts an append-only event ledger beside it, and builds every feature on that ledger: the console for central teams, InsitePro for field roles, HomeLane Partner for vendor firms, and the customer app. The sandbox ledger on 127.0.0.1:5280 holds only the test journeys and is the hub every Protos app talks to (since 10 Oct 2026). A home's state is folded from its events; rules propose, a person decides; every correction is a new row.

## 2. Goals and non-goals
**Goals**
- One record per home that every app writes to and every open screen sees within a second.
- Every action a person takes goes through one edit layer, checked by role, field group and phase.
- Rules propose the factory, the slot, the vendor and the installation crew; a person confirms or changes each, with a reason.
- Each designed home costed unit by unit, with each unit's margin against the margin band (policy not in this copy) (PD, 13 Oct 2026).
- The paperwork made by the flow as events land.
- A sandbox that plays the story for an audience and can be put back, one home at a time.

**Non-goals**
- Rebuilding OrderWise (PD, 9 Oct 2026: strangler fig; the core stays master).
- Real payments, a payment provider, speech-to-text, SAP or Salesforce.
- DesignCafe homes (parked at the brand gate since 14 Sep 2026).
- Any deployment beyond this Mac.

## 3. Users and personas
The vocabulary holds 14 personas (`src/model/vocab.js` `PERSONAS`).

| Persona | Surface | What they do |
|---|---|---|
| Order desk | Console: Homes, My work, Communication tab | Payment links, payments, team assignment, replies to the customer |
| Control Tower | Console: Planning | Confirms or changes the factory and slot |
| HDS | Console: Planning, Vendors | Confirms the vendor for each site service |
| Designer, community manager, planner | Console: My work | Work their asks; the community manager answers what the customer's assistant passes on |
| Project manager, installation manager, site inspector, measurement executive, install QC | InsitePro | Day's jobs, visits with photos and location, items raised, vendor checks, handover with the customer's OTP |
| Vendor (partner firm) | HomeLane Partner | Accepts work orders, names crews, logs each day, says done, is paid on the PM's check |
| Leadership, city head | Console: Overview, Analysis, Prediction, Flow, Learning, Team | Read the book, adopt context versions |
| PD as presenter | Sandbox launcher | Clock, save points, "Open as", journey resets |

## 4. Scope
**In:** the ledger service, the OrderWise core stub and the rules engine; the console (views and the home profile); InsitePro; HomeLane Partner; the sandbox, launcher, save points and journeys; cut list, cost and margin per home; files and paperwork; context learning; Intelligence; integrations with the website, SpaceCraft, Timeline and the Recorder page; the discount routes to SKU Creator V2 (server half only).

**Out:** real OrderWise, SAP or Salesforce; real money; speech-to-text (recordings are written transcripts); vendor invoices, retention and real payouts; HomeOS; any host but 127.0.0.1.

## 5. Epics and stories
Paths are relative to `OMS Alterego/` unless they start with `../`.

### Epic E1: Semantic model
Goal: one vocabulary and one derivation every screen and answer shares.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E1.S1 | As any role, I want one vocabulary of tasks, events, roles, statuses and gates, so that every screen means the same thing. | 43 tasks and 107 event types in code today (spec says 97); `selfcheck.js` passes | Built | 2026-09-12 | `oms-console/src/model/vocab.js` |
| E1.S2 | As any role, I want a home's state derived from its events, so that nothing stored can drift. | Status, gates, money, plan and attention come from `deriveOrder`; model assertions in `selfcheck.js` | Built | 2026-09-12 | `oms-console/src/model/derive.js` |
| E1.S3 | As a person, I want every action checked by role, field group and phase, so that only the owner of a fact can change it. | 51 edit actions in code (spec says 41); a wrong role is refused (`ledger.test.js`) | Built | 2026-09-12 | `oms-console/src/model/edits.js`, `permissions.js` |
| E1.S4 | As leadership, I want the model kept from PII, so that an AI answer never carries a name. | Redacted state; names restored by ID on screen; `/api/orders/:id` redacted unless `full=1`; "Redaction scrubs transcripts" assertion | Built | 2026-09-12 | `oms-console/src/model/redact.js` |
| E1.S5 | As leadership, I want delay reasons with who absorbs the days, so that a late home has a cause and a party. | 34 reasons in 6 families; parties, loss kinds and delivery quality; site rules marked proposed | Built | 2026-09-13 | `vocab.js`, `policy.js`, `derive.js` |
| E1.S6 | As the definitions group, I want to ratify the model, so that the vocabulary is agreed. | Twelve open items in `Semantic-Model-v1.md` §13 closed | Planned | 2026-09-12 | `Semantic-Model-v1.md` |

Dropped

| Feature | Reason |
|---|---|
| Schema v1, the first data model draft (30 Aug) | Superseded by the semantic model on 12 Sep 2026 |

### Epic E2: Ledger service, rules and the OrderWise core stub
Goal: one append-only write path and one read API for every app.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E2.S1 | As an app, I want one write for a person's action, a system's event or a core row, so that every app records the same way. | `POST /api/events` appends; same routes on 5180 and 5280; replay after restart; systems may use vocabulary only (`ledger.test.js`) | Built | 2026-10-09 | `oms-console/server/src/app.js`, `db.js`, `book.js` |
| E2.S2 | As Control Tower and HDS, I want the rules to propose factory, slot and vendor, so that I only confirm or change. | R2P proposes the factory; a factory decision proposes the slot; a service ordered proposes the vendor; the engine never decides (`rules.test.js`) | Built | 2026-10-09 | `oms-console/server/src/rules.js` |
| E2.S3 | As the order desk, I want a used quote on an unbooked home to set the schedule and send the booking link, so that booking needs no hand step. | `milestones.set` and `payment.link_sent`; the booking payment books the order and names the design team (`rules.test.js`); sandbox restart needed to load rule changes | Built | 2026-10-12 | `server/src/rules.js`, `src/model/rules.js` |
| E2.S4 | As a PM and a vendor, I want production to raise the crew's work order and a passed check to pay the firm, so that the site work follows on its own. | Production start raises the installation work order; the PM's pass pays once (`workorders.test.js` 3 and 4) | Built | 2026-10-16 | `oms-console/server/src/rules.js` |
| E2.S5 | As the ledger, I want core rows shaped like OrderWise with corrections as new rows, so that the core stays master. | Push on each row and a reconcile poll; a correction names the row it corrects | Built | 2026-10-09 | `oms-console/server/src/core.js` |
| E2.S6 | As the team, I want read endpoints on the real OrderWise core and SAP, so that the ledger mirrors the real record. | Not in the prototype | Planned | 2026-10-09 | `Semantic-Model-v1.md` §34 |

### Epic E3: Sandbox, clock and save points
Goal: a sandbox that plays the story on several screens and rewinds safely.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E3.S1 | As PD, I want a sandbox mode with its own store and only test homes, so that demos never touch the seed book. | `ROSTER_MODE=sandbox` on 127.0.0.1:5280; every Protos app defaults to it (doctor checks) | Built | 2026-10-09 | `oms-console/server/src/sandbox.js` |
| E3.S2 | As a presenter, I want one forward-only clock and live push, so that every screen shows each event within a second. | `GET/POST /api/clock`; server-sent events on `/api/stream`; "Just happened" strip (`sandbox.test.js`) | Built | 2026-10-09 | `sandbox.js`, `src/components/JustHappened.jsx` |
| E3.S3 | As the website, I want a confirmed lead to become the next free test home with its brief, so that the story starts on the website. | `POST /api/homes` returns the next free Ben-T ID; no sandbox guard, so it also works on 5180 | Built | 2026-10-09 | `sandbox.js` |
| E3.S4 | As the release gate, I want the sandbox to serve pages from another build, so that a fresh build is tested end to end. | `ROSTER_PAGES_DIR` and `PREVIEW_DIR`; defaults unchanged (`preview/`) | Built | 2026-10-21 | `scripts/make-sandbox.sh`, `server/src/sandbox.js` |
| E3.S5 | As PD, I want to save the whole sandbox under a name and restore it on every screen, so that a demo can be replayed. | `GET/POST /api/savepoints`, `POST /api/savepoints/:name/restore`; every open page reloads; 48 save points on disk today | Built | 2026-10-09 | `sandbox.js` |
| E3.S6 | As `npm run journey`, I want to put one home back to a save point, so that other homes and the clock are untouched. | Restore with `{ orderId }`; `GET /api/savepoints` says `perHome: true`; story test covers reset and undo | Built | 2026-10-11 | `sandbox.js` |
| E3.S7 | As a presenter, I want a launcher with the clock, save points, screens with "Open as", journeys and a live feed, so that I run the story from one page. | Served at 5280 `/`; pages 404 until `npm run bundles` | Built | 2026-10-09 | `oms-console/server/sandbox/launcher.html` |
| E3.S8 | As a presenter, I want each story step to tick when its event lands, so that the audience sees progress. | 10 steps; only the first 3 tick; still says a 5% booking and "Customer page" | Partial | 2026-10-09 | `launcher.html` |
| E3.S9 | As PD, I want an AI gateway with the key on the server, costs logged, recorded answers and name scrubbing, so that every AI pocket is safe and replayable. | Not in code | Planned | 2026-10-09 | `sandbox-plan/Roster-Sandbox-Plan.md` |

### Epic E4: Test set and journeys
Goal: nameless test homes that tell the whole journey.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E4.S1 | As PD, I want four nameless journeys that differ in size, tier and cost, so that every screen has something real to show. | Ben-T-3020000001 to 004; designs and quotes are SpaceCraft's own | Built | 2026-10-09 | `oms-console/src/data/testset.js`, `server/scripts/showcase.js` |
| E4.S2 | As PD, I want journey 02's brief rich (budget, grade, finish, how they decide, products, appliances, internals, room finishing), so that SpaceCraft designs from it (PD, 17 Oct 2026). | Seed and play script carry the same brief | Built | 2026-10-17 | `server/scripts/showcase.js`, `../tools/journeys/02.mjs` |
| E4.S3 | As PD, I want one finished home with every conversation from lead to handover, so that conversations, memory and team cards have a full story. | Ben-T-3020000010 on real dates (24 Jun to 10 Oct); 24 transcripts | Built | 2026-10-16 | `server/scripts/journey-10.js`, `server/scripts/fixtures/files/ben-t-3020000010/` |
| E4.S4 | As PD, I want to save every journey, reset one, several or all, and undo the last reset, so that test runs leave no trace. | Resets Homebook events, SpaceCraft homes and Timeline plans together | Built | 2026-10-11 | `../tools/journey.mjs` |
| E4.S5 | As PD, I want `npm run play` to play journey 02 a step at a time across the apps, so that the demo runs hands-free. | Not ready to test since 13 Oct; waits on SpaceCraft's options | Partial | 2026-10-12 | `../tools/play.mjs` |
| E4.S6 | As leadership, I want a book of about 1,300 synthetic homes, so that the views read the same at scale. | Rebuilt at every start; dev ledger only | Built | 2026-09-14 | `oms-console/src/data/book.js`, `stories.js`, `complete.js` |

Dropped

| Feature | Reason |
|---|---|
| Twenty hand-shaped reference homes as the whole book | Built, then scaled to about 1,300 the same day (14 Sep) |

### Epic E5: Homebook console
Goal: each central role sees its asks and acts on them in one place.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E5.S1 | As any central role, I want Homes, Attention and My work with the one action that answers each ask, so that I work a queue, not a search. | "View as" any persona and either brand, also from a link; lists page at 25 | Built | 2026-09-12 | `oms-console/src/views/Homes.jsx`, `Attention.jsx`, `Queue.jsx`, `src/lib/scope.js` |
| E5.S2 | As any role, I want a home's profile in 13 tabs, so that everything about one home is in one place. | Money tabs only for money roles | Built | 2026-09-12 | `src/views/Profile.jsx`, `PlanGraph.jsx` |
| E5.S3 | As leadership, I want Overview, Analysis and Prediction, so that I read the book at 3,000 homes or more. | Prediction on hand-set weights | Built | 2026-09-14 | `src/views/Overview.jsx`, `Analysis.jsx`, `Prediction.jsx` |
| E5.S4 | As leadership, I want Flow, so that I see every app's events on every home and who wrote each. | Trail tab names the app; 13 apps in the registry | Built | 2026-10-09 | `src/views/Flow.jsx`, `src/lib/apps.js`, `src/lib/trail.js` |
| E5.S5 | As a presenter, I want the console to work with no ledger, so that a demo never shows a blank screen. | Falls back to the bundled test-set snapshot and says so | Built | 2026-10-09 | `src/data/testset-snapshot.js`, `src/lib/api.js` |
| E5.S6 | As the community manager, I want a Conversations tab with every conversation in order, so that I know what was said before I reply. | Recorded calls open their transcript; chats show customer, assistant and team; filters | Built | 2026-10-16 | `src/views/Conversations.jsx`, `src/model/conversations.js` |
| E5.S7 | As anyone about to talk to the customer, I want a Memory tab of episodes, so that I know what they want, fear and were promised. | One episode per conversation from `memory.episode` events; written with the conversations until a model writes them | Built | 2026-10-16 | `src/model/memory.js` |
| E5.S8 | As leadership and the order desk, I want performance cards for ISA, sales champ, designer, design manager and PM, so that each role's speed and promises kept are visible. | `#/team`: conversations, reply time, promises kept, stage times, mood, what customers said | Built | 2026-10-16 | `src/views/Team.jsx`, `src/model/people.js` |

### Epic E6: Planning, cut list and margin
Goal: decide production and see each home's cost and margin.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E6.S1 | As Control Tower and HDS, I want a planning desk to verify proposals and see load against capacity 14 days ahead, so that I decide with the numbers. | Confirm or change with a reason; factories, vendors and capacities synthetic | Built | 2026-09-23 | `src/model/planning.js`, `src/views/Planning.jsx` |
| E6.S2 | As a factory, I want my own actions (files in, stages, QC, packing, dispatch, capacity by day), so that the showcase script stops writing them. | Sandbox phase 3 | Planned | 2026-10-09 | `sandbox-plan/Roster-Sandbox-Plan.md` |
| E6.S3 | As design QC, I want to approve or reject drawings with a reason, so that QC is on the record. | Sandbox phase 3 | Planned | 2026-10-09 | `sandbox-plan/Roster-Sandbox-Plan.md` |
| E6.S4 | As leadership, I want each home's lines costed and the cost of what went wrong by cause and party, so that I see where money leaks. | Every rate tagged assumed | Built | 2026-09-14 | `src/data/bill.js`, `rates.js` |
| E6.S5 | As the order desk, I want the cut optimised per home, with SpaceCraft's own cut plan filed as sent, so that sheet use is real per home. | A sheet per board and shade, grain kept; code stock is 8x4 (2440 x 1220) since 19 Oct, the spec row still says 8x6 | Built | 2026-10-12 | `src/data/optimise.js`, `server/src/filemaker.js` |
| E6.S6 | As leadership, I want each unit's cost and margin against the margin band, so that no unit sells below the floor. | Headroom to the floor and the deepest discount that holds it; unit costs from the catalogue file | Built | 2026-10-13 | `src/data/bom.js`, `src/views/CutList.jsx` |
| E6.S7 | As any role, I want every design module read against SKU Creator's catalogue, so that there is one catalogue. | Real SKU, finish and build per module; older designs read as the SKUs they stood for | Built | 2026-10-17 | `src/data/catalogue.js`, `src/data/hl-catalogue.js`, `src/model/derive.js` |
| E6.S8 | As leadership, I want each unit's margin at its own discount from SpaceCraft's quote, so that the margin matches what was sold. | Older designs keep the home's modular discount; old SKU codes answer via `ALIASES` | Built | 2026-10-19 | `src/data/bom.js` |
| E6.S9 | As the order desk, I want a home's cut list from SKU Creator module by module, so that loss figures are not overstated. | Sandbox phase 3 | Planned | 2026-10-09 | `sandbox-plan/Roster-Sandbox-Plan.md` |

Dropped

| Feature | Reason |
|---|---|
| Box-model cut list nested on 8x4 sheets (9 Oct) | Replaced on 12 Oct by the per-home cut |

### Epic E7: Files, paperwork, learning and Intelligence
Goal: the record keeps its papers, learns from itself and answers questions with citations.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E7.S1 | As any role, I want files kept by SHA-256 with an event on the home, so that every paper has one copy and a trail. | `POST /api/files`, `GET /api/files/:sha`; a role without money sees a quotation listed, not opened (`files.test.js`) | Built | 2026-10-11 | `server/src/files.js`, `src/components/HomeFiles.jsx` |
| E7.S2 | As the order desk, I want the flow to make receipts, contract, drawings, BOM and cut list, packing list, items sheet, photos, QC report and certificate as events land, so that paperwork needs no hand step. | HTML pages, not PDFs; placeholders marked (`filemaker.test.js`) | Built | 2026-10-12 | `server/src/filemaker.js` |
| E7.S3 | As a designer, I want full transcripts of every conversation on homes 02 to 04, so that the brief can be traced to what was said. | 35 conversations, about 144,000 words, synthetic | Built | 2026-10-12 | `server/scripts/fixtures/files/`, `attach-files.js` |
| E7.S4 | As any role, I want the website estimate, SKU Creator sheets and real recordings as files, so that the record is complete. | Sandbox phase 2 | Planned | 2026-10-09 | `sandbox-plan/Roster-Sandbox-Plan.md` |
| E7.S5 | As leadership, I want the system to learn a context version from the homes and a person to adopt it, so that lessons reach new homes at booking. | Adoption needs a person; lessons land once on booking (`context.test.js`) | Built | 2026-10-09 | `src/model/learn.js`, `server/src/context.js`, `src/views/Learning.jsx` |
| E7.S6 | As leadership, I want an AI scorecard and lessons in plain words, so that learning is readable. | Sandbox phase 4 | Planned | 2026-10-09 | `sandbox-plan/Roster-Sandbox-Plan.md` |
| E7.S7 | As leadership, I want questions answered from a query registry with each claim citing its events, so that a screen and an answer cannot disagree. | 25 question shapes; Claude via the local proxy on :8770, the deterministic planner when off | Built | 2026-09-12 | `src/intel/`, `src/views/Ask.jsx`, `proxy/ask_proxy.py` |
| E7.S8 | As a presenter, I want the story of the last ten minutes told across every screen, so that a demo ends with a recap. | Sandbox phase 5 | Planned | 2026-10-09 | `sandbox-plan/Roster-Sandbox-Plan.md` |

### Epic E8: InsitePro
Goal: field roles work on a phone, on the same ledger and edit layer.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E8.S1 | As a PM or field role, I want a phone tool on the same ledger and edit layer, so that site facts land on the one record. | Served at `/insitepro`; rebuilt for ease 17 Sep | Built | 2026-09-14 | `oms-console/src/insitepro/` |
| E8.S2 | As a PM, I want Today, Sites and Me, a sheet per job, my duties in order, a 300 m location check and camera photos, so that a site visit is quick and proven. | Location simulated by default; photos in IndexedDB, only IDs on the ledger | Built | 2026-09-19 | `InsiteApp.jsx`, `IpSheet.jsx`, `src/model/duties.js`, `src/lib/photos.js` |
| E8.S3 | As a measurement executive, I want a measurement sheet and masking on the panel-level plan, so that site changes reach design. | Booking loop steps 4 and 5 | Planned | 2026-10-12 | `sandbox-plan/Booking-to-Production.md` |
| E8.S4 | As a PM, I want my whole job on a home (intro call after R2P, a check-in every second week, parts followed until fitted, crew sign-off), so that nothing is dropped. | Calls counted from `customer.contacted` | Built | 2026-10-16 | `src/model/duties.js` |
| E8.S5 | As a PM, I want every firm's work order on the home with stage, crew, days and photos, so that I check or sign off from one place. | | Built | 2026-10-16 | `src/insitepro/InsiteApp.jsx` |
| E8.S6 | As a PM, I want a "before you talk to them" card, so that I know the lasting facts, what is owed and what worries the customer. | From the customer's memory | Built | 2026-10-16 | `src/model/memory.js` (`beforeYouTalk`) |

### Epic E9: HomeLane Partner and the site flow
Goal: vendor firms run their work orders on the same record as the PM.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E9.S1 | As a partner firm, I want Today, Jobs, a job page and Money in English and Hindi, so that my crew knows what to do and what it is paid. | No login (the prototype strip picks the firm); no customer phone, money or conversations; location simulated | Built | 2026-10-16 | `oms-console/src/vendor/`, `scripts/make-vendor.sh`, sandbox `/vendor` |
| E9.S2 | As a partner firm, I want each work order moved step by step (accepted, crew, date, days with photos, done, checked, paid), so that the PM and I agree on where it stands. | A step out of order is refused; a PM cannot take the vendor's steps; a redo goes back to the firm (`workorders.test.js`); amounts assumed | Built | 2026-10-16 | `src/model/workorders.js`, `edits.js` (`wo_*`, `item_status`) |
| E9.S3 | As PD, I want InsitePro and the vendor app to look back at a past moment, and a page that plays a home's site work with both phones side by side, so that the site flow can be shown. | `?at=` read only; `/siteflow?home=Ben-T-3020000010`, 128 steps | Built | 2026-10-16 | `src/lib/replay.js`, `server/sandbox/siteflow.html` |

### Epic E10: Integrations with the other prototypes
Goal: every app writes its own facts to the ledger.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E10.S1 | As the website, I want to write the lead, brief, estimate, visit and floor plan, so that a new home starts on the ledger. | Floor plan as a file since 12 Oct; covered by `../tools/test-story.mjs` | Built | 2026-10-09 | `../AEO Web Alterego/web/src/server/roster.ts` |
| E10.S2 | As SpaceCraft, I want Send to write design, quote, quote used, BOM with cut plan and files, so that design and money reach the record. | Unlocked options as versions and 3D renders filed since 13 Oct; the release gate's hand-off check | Built | 2026-10-09 | `../SpaceCraft Alterego/prototype-3/js/roster_link.js` |
| E10.S3 | As Timeline, I want to read quotes and homes and publish the plan of record at booking, so that dates have one owner. | Plans on the sandbox day; publish refused before booking | Built | 2026-10-09 | `../Timeline Alterego/server/src/sources/roster.js`, `roster/map.js` |
| E10.S4 | As inside sales, I want the Recorder on the sandbox, so that recorded calls reach the home. | Page served at `/recorder`; it stores nothing and writes no events | Partial | 2026-10-09 | `oms-console/server/src/sandbox.js` |

### Epic E11: Customer app on the ledger
Goal: the customer's view of the same record. Full detail in [PRD-customer-app.md](PRD-customer-app.md).

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E11.S1 | As a customer, I want Home, Journey, Chat, Design, Payments and Files, so that I never chase. | Phone frame on a laptop; no red anywhere | Built | 2026-10-13 | `src/customer/CustomerApp.jsx`, `src/model/customer.js` |
| E11.S2 | As a customer, I want the assistant to answer from my record and pass anything else to a named person, so that every question gets an answer. | Rules only; a hand-off stays unanswered in Homebook until a person replies | Built | 2026-10-13 | `src/model/assistant.js` |
| E11.S3 | As a customer, I want a date for every step before a plan is published, and the quote room by room with 3D views, so that I can plan. | Timeline's planner bundled; uses SpaceCraft's render files | Built | 2026-10-13 | `src/model/outlook.js`, `quoteview.js`, `scripts/timeline-planner.mjs` |
| E11.S4 | As a customer, I want to pay a milestone in test mode, so that the payment flow is shown without real money. | No provider, no card number | Built | 2026-10-12 | `src/model/edits.js` (`customer_pay`) |
| E11.S5 | As a customer, I want the assistant on Claude with the record as a fallback, so that it answers more than rules allow. | PD asked for "live with a fallback" (12 Oct) | Planned | 2026-10-12 | `sandbox-plan/Booking-to-Production.md` |
| E11.S6 | As a customer, I want to accept a quote, approve the design, sign the contract with an OTP and hear my recordings, so that I act in the app. | Sandbox phases 1 and 2 | Planned | 2026-10-09 | `sandbox-plan/Roster-Sandbox-Plan.md` |

Dropped

| Feature | Reason |
|---|---|
| The customer page: one sentence, one date, one ask, four folds | Replaced by the customer app at the same link on 12 Oct |

### Epic E12: Decks and checks
Goal: show the vision to leaders and keep the model honest.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E12.S1 | As PD, I want a leadership deck showing one home through every app, so that leaders see the connected flow. | Ten slides, built by `deck/build.py`; moved to the Protos archive on 15 Nov 2026 | Built | 2026-10-12 | `sandbox-plan/Roster-Leadership-Deck.html` (archived) |
| E12.S2 | As PD, I want an AI-first deck (six levers, the scorecard), so that leaders see where AI does the first pass. | Eleven slides with a PDF; archived 15 Nov 2026 | Built | 2026-10-13 | `sandbox-plan/Homevista-AI-First-Deck.html` (archived) |
| E12.S3 | As PD, I want a customer-backward deck for leaders, so that the simpler vision is told in twelve slides. | Screens captured read-only; archived 15 Nov 2026 | Built | 2026-10-18 | `sandbox-plan/Homevista-Customer-Backward.html` (archived) |
| E12.S4 | As a builder, I want the model checked headless over the seed book and the test set, with bundle and render checks, so that a regression shows at once. | 221 named assertions in `selfcheck.js` today; `check:views` needs esbuild, not declared | Built | 2026-09-12 | `src/model/selfcheck.js`, `scripts/test.mjs`, `check-bundle.mjs`, `render-check.jsx` |
| E12.S5 | As a builder, I want ledger service tests on throwaway stores, so that the server is safe to change. | 38 named tests in 8 files today (spec says 28) | Built | 2026-10-09 | `oms-console/server/test/` |
| E12.S6 | As a builder, I want a story test across apps and the doctor's Homebook checks, so that the hand-offs hold. | 16 steps including one-journey reset and undo | Built | 2026-10-11 | `../tools/test-story.mjs`, `../tools/doctor.mjs` |

Dropped

| Feature | Reason |
|---|---|
| Leadership deck v1: one record for every home, five decisions to pilot | Superseded by v2 after PD's feedback |

## 6. Workflows
1. **A website lead becomes a test home.** The customer confirms a test number on the website (:5201) with the demo code; the website calls `POST /api/homes` and gets the next free Ben-T ID (`order.created`, `customer.persona_updated`). The estimate (`lead.estimate`), the floor plan (`file.stored`) and the studio visit (`appointment.booked`) follow. The home appears on every open console within a second. Recording the first call is planned (see the Recorder's PRD).
2. **Design, quote and BOM from SpaceCraft.** A designer opens the home by its customer ID in SpaceCraft. Unlocked options go as `design.version`, `quote.version`, `drawing.version`. Lock and Send writes `quote.used` and `bom.version` with the cut plan, and files the quotation, presentation, plan and 3D views. The file maker files the BOM and cut list. Cut list and margin is derived on screen.
3. **Booking and the plan of record.** A used quote on an unbooked home makes the rules set the split schedule and send the booking link. The customer pays 10% in test mode (`payment.received`); the rules book the order and name the design team (`order.booked`, `stakeholder.assigned`, receipt). Adopted lessons land on the trail (`context.applied`). Timeline publishes `plan.set`.
4. **Production and site work.** At R2P the rules propose the factory (`proposal.raised`); Control Tower confirms or changes it, then the slot. HDS decides the vendor for each service. Factory steps are written by `showcase.js` today. The vendor moves its work order on HomeLane Partner; the PM checks it in InsitePro, raises items short or damaged, runs QC and hands over with the customer's OTP (`handover.completed`).
5. **The customer follows the home.** See [PRD-customer-app.md](PRD-customer-app.md).
6. **A leadership demo.** `npm run up`, then `npm run journey -- save <name>`. The presenter opens each role with "Open as" and moves the clock. Leadership watches Flow and adopts a context version. Afterwards `npm run journey -- reset NN --to <name>` puts one home back; restore `baseline` only when nobody else has work in the sandbox.

## 7. Data
- **Ledger tables (PGlite):** `events` (id, order_id, at, type, actor, data, reason, source; append-only), `core_rows` (the OrderWise stub), `context_versions`, `sync_state` (the clock), `file_blob` (bytes by SHA-256).
- **Stores:** sandbox `oms-console/server/data/sandbox/pg`, dev ledger `server/data/pg`; save points `server/data/sandbox/savepoints/` (48 today); files `server/data/sandbox/files/`; context `server/context/`, `server/data/sandbox/context/`.
- **Source data:** vocabulary and rules in `src/model/`; test set `src/data/testset.js`; seed book `src/data/`; rate card `src/data/rates.js` (all assumed); fixtures `server/scripts/fixtures/`.
- **Generated, never hand-edited:** `src/data/hl-catalogue.js` (SKU Creator export), `src/data/testset-snapshot.js` (`snapshot.js`), `preview/` (`npm run bundles`), context files (on adopt).
- **Browser:** localStorage and IndexedDB (photos).
- Full model with every entity folded from events: [ER.md](ER.md).

## 8. Non-functional requirements
- **Local only.** Both ledgers listen on 127.0.0.1 (5280 sandbox, 5180 dev); console dev 5173; previews 8767; Ask proxy 8770. Nothing is deployed.
- **Secrets.** The Ask proxy reads its key from the environment or a file under the home folder; it is never printed or copied. The discount routes read SKU Creator V2's token file at each call and never send it to a page (`discount.test.js`).
- **No real customer data.** Test homes are Ben-T-30200000NN, known by customer ID only; seed customers are fictional. The model works on redacted state (D6). The real site photos on journey 04 are kept out of git (manifest only).
- **No cost to Claude by default.** Intelligence and the customer's quote question go through the local proxy; with no proxy the deterministic planner or the record answers. No cap is set in code; no Claude call runs in tests.
- **Integrity.** Rows are never overwritten; save points are the only rewind, sandbox only. One sandbox process at a time (a second copy damages PGlite). Restart the sandbox after server rule changes.
- **Performance.** Every open screen sees an event within a second (server-sent events). Views built to read the same at 3,000 or more homes.

## 9. Dependencies and interfaces
- **Ledger API:** 38 routes in `server/src/app.js` and `sandbox.js` (ledger, quotes for Timeline, context, flow, OrderWise stub, save points, clock, homes, discount), plus pages `/`, `/roster`, `/insitepro`, `/vendor`, `/siteflow`, `/customer`, `/recorder`.
- **Writers:** website (`../AEO Web Alterego/web/src/server/roster.ts`), SpaceCraft (`prototype-3/js/roster_link.js`), Timeline (`plan.set`), the customer app, InsitePro, HomeLane Partner, the console.
- **Readers:** SpaceCraft (`prototype-3/js/homes.js`), Timeline (`server/src/sources/roster.js`), AICore (`npm run sync`).
- **Code it imports:** `server/scripts/showcase.js` imports SpaceCraft's `prototype-3/js/roster_link.js` and `data/hl_catalogue.js`, and Timeline's `schedule/plan.js`, `roster/map.js`, `roster/context.js`, `rulebook.json`, `assumptions.default.json`. Don't move the sibling folders.
- **Files it serves from other folders:** `../Conversation Recorder/ConversationRecorder-prototype.html` at `/recorder`.
- **SKU Creator:** its export writes `src/data/hl-catalogue.js`; `/api/discount/*` asks SKU Creator V2 (no screen yet).
- **Tools:** `../tools/lib.mjs`, `journey.mjs`, `play.mjs`, `doctor.mjs`, `test-story.mjs`.

## 10. Quality
- [TESTS.md](TESTS.md): 259 named tests in 9 files. 221 model assertions in `src/model/selfcheck.js` (the four seed customers, the test set, the customer's view) and 38 ledger service tests (context 6, discount 4, filemaker 3, files 4, ledger 6, rules 5, sandbox 4, workorders 6). All run without Claude or the network.
- [EVALS.md](EVALS.md): no Claude agent to evaluate.
- **Release gate:** `homebook` (model, ledger, pages, hand-off, design sync, AICore, story, browser run), `customer`, plus the `ledger` and `pages` checks. `npm run doctor` checks ports, shared test IDs and imports; `npm run test:story` walks one home through the apps.

## 11. Open questions and risks
- **Spec vs code.** The spec's counts are behind the code: 107 event types (spec 97), 51 edit actions (spec 41), 14 personas (spec 13, the vendor added), 38 API routes plus 7 pages (spec 32 and 5), 221 assertions and 38 server tests (spec 204 and 28; README says 210 and 34).
- **Sheet size.** Cut list rows and the "At a glance" line say 8x6 sheets; the code's stock is 8x4 (2440 x 1220) since 19 Oct 2026 (`rates.js`, `filemaker.js`, `optimise.js`).
- **Discount routes** (10 Nov build log) have no feature row in the spec.
- **Decks** were moved to the Protos archive on 15 Nov 2026; the spec's Deck rows point at files no longer in this folder.
- **Broken names in README:** the folder tree names `sandbox-plan/Homebook-Sandbox-Plan.md` and the docs table `Homebook-Dataset-Proposal.md`; the files are `Roster-Sandbox-Plan.md` and `Roster-Dataset-Proposal.md`. Fixed on 15 Nov 2026.
- **Stale guides:** `oms-console/SHOWCASE.md` (assertion counts, margin hold, sheet size), `oms-console/README.md` ("no backend", port 8765, Node 18), the launcher story (5% booking).
- **Four or six test homes:** code says four; `Semantic-Model-v1.md` §35 and §36 and the `showcase.js` header say six. PD's call.
- **Front door has no sandbox guard:** `POST /api/homes` on 5180 creates test homes in the dev ledger.
- **Assumed numbers:** every rate, capacity and vendor; the installation firm is picked by the rules, not HDS.
- **Journey 10's** electrical rating names a different firm from the one HDS assigned.
- Parked team steps: ratify the semantic model; finance to set rates; read endpoints on real OrderWise and SAP.
