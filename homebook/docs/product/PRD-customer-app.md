# Homebook customer app: PRD

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Version scope: `oms-console/src/customer/`, `oms-console/src/model/customer.js`, `assistant.js`, `outlook.js`, `quoteview.js`, `oms-console/scripts/make-customer.sh`, `server/scripts/chat-02.js`, `chat-04.js`, `site-photos.js`. Spec: [customer-app/SPEC.html](../../customer-app/SPEC.html).

The customer app is part of Homebook, our prototype order ledger (called Roster until 15 Oct 2026; HomeLane's real Roster is a different tool).

## 1. Summary
A home takes about three months and a dozen people (the spec's estimate). Today the customer learns about it by calling people, the quote is a long PDF and site photos sit in a chat group. The customer app puts the home on the customer's phone, from the first question to the keys: where it stands, what is next, what is needed from them, and a team that answers. It reads only the customer's view of Homebook's ledger and writes through the same edit layer as every other app. Served by the sandbox at `127.0.0.1:5280/customer#/Ben-T-30200000NN`.

## 2. Goals and non-goals
**Goals**
- The customer never has to chase: the handover date and how it stands, judged against the date they were told.
- A date for every step, before the plan of record too (estimated and labelled so).
- One chat where the assistant answers from the record and passes the rest to a named person.
- The booked design in 3D and the quote room by room at what they pay.
- Payments and every paper in the app.

**Non-goals**
- Login and real customers (sandbox test homes only).
- Real money (test mode, no provider, no card number asked).
- Push, WhatsApp or SMS (the app updates live while open only).
- Customers picking materials, finishes or hardware by name.

## 3. Users and personas
| Who | What they do |
|---|---|
| Customer | Follows the home, asks, sets the move-in date until booking (then asks the team), pays, opens papers, sees the work |
| Family (planned) | Sees the same truth; says yes with the customer where both are needed |
| Community manager | Answers what the assistant passes on, from Homebook's Communication tab; the only role that may write to the customer |
| Designer | Sends designs, quotes and 3D views from SpaceCraft |
| Project manager, vendors | Their visits, dates and photos reach the customer through the ledger |
| The assistant | Answers only from the customer's record; never guesses |

## 4. Scope
**In:** one test home at a time from the link (a test-home picker beside the phone on a laptop); everything `customerView` holds; writing messages, the move-in date, a call time and test payments through the edit layer.

**Out:** login, real money, a model behind the general assistant (rules only), notifications when the app is closed.

## 5. Epics and stories
Paths are relative to `OMS Alterego/oms-console/` unless they start with `../`.

### Epic E1: App shell and test homes
Goal: the home on a phone, live from the ledger.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E1.S1 | As a customer, I want the app on my phone, live from the ledger, so that I see changes as they happen. | Phone frame and test-home picker on a laptop; served at `/customer` | Built | 2026-10-12 | `src/customer/CustomerApp.jsx` |
| E1.S2 | As a presenter, I want the test journeys to stand on the real day, so that past steps read done and coming steps read ahead. | Save point `today-15-oct`; older save points still on 12 Sep move the clock back | Built | 2026-10-15 | save point `today-15-oct` |

Dropped

| Feature | Reason |
|---|---|
| The customer page: one sentence, one date, one ask, four folds | Replaced by the customer app on 12 Oct |

### Epic E2: Home and Journey
Goal: where the home stands and every step, dated.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E2.S1 | As a customer, I want the handover date and whether it is on schedule, slightly delayed or delayed, so that I know where my home stands. | Judged against the date the customer was told; no red | Built | 2026-10-13 | `src/model/customer.js` |
| E2.S2 | As a customer, I want what is needed from me, the next three steps, the latest message, the next call, the 3D design and the latest photos, so that Home answers "what now". | | Built | 2026-10-13 | `CustomerApp.jsx` |
| E2.S3 | As a customer, I want every step in nine chapters, done and to come, with a Today marker, so that I see the whole journey. | Toned against the plan of record; done chapters fold away | Built | 2026-10-13 | `customer.js`, `CustomerApp.jsx` |
| E2.S4 | As a customer, I want a date for every step before the plan is published, so that I can plan my move. | Timeline's planner on the home's quote, worked back from move-in; every such date says Estimated | Built | 2026-10-13 | `src/model/outlook.js`, `scripts/timeline-planner.mjs` |
| E2.S5 | As a customer, I want site photos under the step they belong to, with who took them and a caption, so that I see the work. | Viewer swipes and zooms; stand-ins and placeholders never reach the customer | Built | 2026-10-14 | `CustomerApp.jsx`, `customer.js` |

### Epic E3: The move-in date
Goal: the move-in date drives the plan, and holds once agreed.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E3.S1 | As a customer, I want to set or change my move-in date until I book, so that every date re-plans from it. | `order.date_driver_set`; never earlier than the earliest the home could be ready | Built | 2026-10-13 | `set_date_driver` in `src/model/edits.js` |
| E3.S2 | As a customer, I want the date to hold once agreed and to ask the team to move it, with a date and why, so that the promise is clear (PD, 15 Oct 2026). | Agreed at booking, committed at All-Set-Go; the request waits on the card until a person replies | Built | 2026-10-15 | `CaMoveIn`, `CaMoveRequest`, `moveInRule` in `customer.js` |
| E3.S3 | As the team, I want no move-in date earlier than handover plus 3 days, or today, so that nobody promises what the plan cannot deliver. | `moveInProblem` refuses it, whoever sets it | Built | 2026-10-15 | `moveInProblem` in `edits.js`, `s.moveIn` in `derive.js` |
| E3.S4 | As a customer, I want the plan of record published only against my agreed date, so that the dates I see are the ones agreed. | Timeline refuses another date (409); the plan carries its move-in date | Built | 2026-10-15 | `../../Timeline Alterego/server/src/api/planning.js`, `web/src/views/PlanView.jsx` |

### Epic E4: Installation dates and site photos
Goal: the site work as it really runs.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E4.S1 | As a customer, I want installation shown as it runs (a week from delivery, services alongside, then QC and handover a day each), so that the dates are true. | From Timeline's plan; journeys 03 and 04 re-published | Built | 2026-10-15 | Timeline `network.js`, `plan.js` |
| E4.S2 | As a customer, I want damaged or short parts as their own step with the day new ones are fitted, so that I know the delay is handled. | 7 days at most; no delivery notes or vendor detail reach the customer | Built | 2026-10-15 | `customer.js`, `replacementDue` from the plan of record |
| E4.S3 | As a customer, I want real work photos from InsitePro and the vendor app, so that I see my own home being built. | Nine real site photos filed on journey 04 by script; the apps do not upload bytes yet | Partial | 2026-10-14 | `server/scripts/site-photos.js`, `fixtures/site-photos/manifest.json` |

### Epic E5: Chat and the assistant
Goal: every question answered the same day, from the record or by a named person.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E5.S1 | As a customer, I want one thread with the assistant and the team, suggested questions and an unread count, so that I ask in one place. | Answers carry their step, payment, file, photos, team or move-in date | Built | 2026-10-13 | `CustomerApp.jsx` |
| E5.S2 | As a customer, I want anything off the record passed to the community manager by name, so that someone owns it. | PM or designer alongside; Homebook keeps it open until a person replies; rules only | Built | 2026-10-13 | `src/model/assistant.js`, `src/model/predict.js` |
| E5.S3 | As a community manager, I want to reply from the Communication tab, so that the customer sees it in the same thread. | `post_message`; only the community manager may write to the customer | Built | 2026-10-13 | `src/views/Profile.jsx` |
| E5.S4 | As a presenter, I want journey 04's conversation across every stage, so that the video shows the app in use. | 51 messages; fixed ids, re-running adds nothing; save point `video-04` | Built | 2026-10-15 | `server/scripts/chat-04.js` |
| E5.S5 | As a presenter, I want journey 02's conversation before booking, so that the demo tells the design story. | Pinned to the home's record; save point `showcase-02` | Built | 2026-10-18 | `server/scripts/chat-02.js` |
| E5.S6 | As a customer, I want the assistant on Claude with the record as a fallback, in my language and by voice, so that it answers more than rules allow. | Quote questions go to Claude through the Ask proxy (:8770) with only the options and the brief; with no proxy or a refused key the record answers; the key was refused on 18 Oct; language and voice not started | Partial | 2026-10-12 | `CustomerApp.jsx` (`caAskQuote`) |

### Epic E6: Design and the quote
Goal: what exactly the customer is getting, and for how much.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E6.S1 | As a customer, I want the booked design in 3D to swipe, so that I see what I bought. | The whole home and each room SpaceCraft shows | Built | 2026-10-13 | `CustomerApp.jsx`; SpaceCraft `js/lock.js` files them |
| E6.S2 | As a customer, I want the quote room by room, each thing one line with its size and each room's price all in, so that I can read it. | Rooms and the design fee add up to the quote total | Built | 2026-10-13 | `src/model/quoteview.js` |
| E6.S3 | As a customer, I want the quote to lead with "What you are paying for", with "Delve into more details" and "Ask about your quote", so that the summary comes first. | Room cards add up to the total to the rupee; summary from SpaceCraft's `overview` | Built | 2026-10-18 | `quoteview.js`, `CaQuoteRooms` |
| E6.S4 | As a customer, I want the presentation as slides, the quote as pages and the plan to zoom, inside the app, so that I never download a file. | PDF.js loads from cdnjs (needs internet) | Built | 2026-10-13 | `CustomerApp.jsx` |
| E6.S5 | As a customer before booking, I want my options side by side with their 3D views and quotes, so that I can choose. | A tile never opens another version's quote | Built | 2026-10-18 | `cvOptionsOf` in `customer.js`, `CaDesign` |
| E6.S6 | As a presenter, I want an option kept from the customer for a demo, so that journey 02 shows only Option B. | `CV_HIDDEN_OPTIONS`; designs, papers, views and chat sentences about Option A left out; Homebook keeps everything | Built | 2026-10-18 | `customer.js`, `src/lib/api.js` (`customerOrderOf`) |
| E6.S7 | As a customer, I want each changed SpaceCraft option to reach the app as a new version with its papers, so that the app matches the designer's screen. | `npm run design-sync`; runs SpaceCraft's code headless; release gate's design sync check | Built | 2026-10-18 | `../../tools/design-sync.mjs` |

### Epic E7: Payments and files
Goal: money and papers in one place.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E7.S1 | As a customer, I want what I have paid, the next payment, the schedule in plain words and paying in test mode, so that money is clear. | `customer_pay`; receipts and contract in the app | Built | 2026-10-12 | `customer_pay`, `CustomerApp.jsx` |
| E7.S2 | As a customer, I want every document by kind, the 3D views and photos by visit, so that I find anything. | Receipts and contract in a script-free frame | Built | 2026-10-13 | `CustomerApp.jsx` |

### Epic E8: Phase 1, Trust (planned)
Goal: show the customer they were heard and kept informed.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E8.S1 | As a customer, I want each request ticked against the room that has it, or why not, so that I know I was heard. | Uses `customerView` `heard`, `brief` | Planned | 2026-10-14 | `quoteview.js` |
| E8.S2 | As a customer, I want every date anyone said aloud shown as kept, at risk or moved, so that promises are visible. | Uses `saidToYou` | Planned | 2026-10-14 | `customerView` |
| E8.S3 | As a PM, I want InsitePro and the vendor app to upload each photo with room and caption, and to hold one back, so that the customer sees real work. | Replaces `site-photos.js` | Planned | 2026-10-14 | `src/insitepro/`, `server/src/files.js` |
| E8.S4 | As a customer, I want my jobs before delivery as a dated checklist confirmed by the PM, so that I do not cause a delay. | Uses `customerTasks`, `readiness` | Planned | 2026-10-14 | Timeline's to-dos |
| E8.S5 | As a customer, I want a short note when something changes, so that I hear before I ask. | Channel is PD's call | Planned | 2026-10-14 | the ledger's live stream |

### Epic E9: Phase 2, Control (planned)
Goal: the customer acts in the app.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E9.S1 | As a customer, I want to describe a change and see about how much and how many days first, so that I decide before asking the designer. | Labelled estimate | Planned | 2026-10-14 | Timeline's planner, `quoteview.js` |
| E9.S2 | As a customer, I want each payment to show its proof first, so that I pay when I can see it. | Production photos before production payment | Planned | 2026-10-14 | `milestones` |
| E9.S3 | As a customer, I want to know who is in my home today, when and why, so that I feel safe. | Arrival checked against the site | Planned | 2026-10-14 | `s.visits`, `s.services` |
| E9.S4 | As a customer, I want delivery day as a tracker, so that I keep the home ready. | | Planned | 2026-10-14 | `deliveryLegs`, `shortfalls` |
| E9.S5 | As a customer, I want to raise a snag from a photo or 3D view and approve the fix, so that handover is right. | `customer_approve_snags` action exists | Planned | 2026-10-14 | `s.snags` |
| E9.S6 | As a customer, I want to accept a quote, approve the design and sign the contract and handover with an OTP, so that I act in the app. | Sandbox phases 1 and 2 | Planned | 2026-10-09 | `../sandbox-plan/Roster-Sandbox-Plan.md` |

### Epic E10: Phase 3, Delight and after (planned)
Goal: delight before the keys and care after them.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E10.S1 | As a customer, I want to walk through the home before it is built, so that I love it or say so early. | SpaceCraft's walk-through; the spec row also names photoreal renders (`js/photoreal.js`), to check against the later real-3D direction | Planned | 2026-10-14 | SpaceCraft `js/walk3d.js` |
| E10.S2 | As a customer, I want to watch my furniture being made, so that I see progress. | Needs the factory's own actions (sandbox phase 3) | Planned | 2026-10-14 | the cut plan |
| E10.S3 | As a family, I want the same truth, and a decision to ask both for a yes, so that we decide together. | Who sees money is PD's call | Planned | 2026-10-14 | |
| E10.S4 | As a customer, I want a manual for the home, the warranty clock and one-tap service, so that I know who to call after the keys. | | Planned | 2026-10-14 | `s.after` |

## 6. Workflows
1. **A question in Chat.** The customer asks or taps a suggestion (`message`). The assistant answers from the record with cards, or for a change, a problem, a call or anything off the record names who has it (hand-off). The community manager replies from the Communication tab; until then Homebook counts it unanswered. The reply arrives live with an unread count.
2. **The move-in date moves the plan.** Before booking the customer picks the date (`order.date_driver_set`); the app works every step back from it. From booking Timeline plans against the agreed date and publishes `plan.set`. After booking the customer asks for a new date (no earlier than handover plus 3 days) with a reason; the community manager and PM check it, move it in Homebook and reply.
3. **Site photos reach the customer.** The PM records a visit in InsitePro (`site.visit`). Uploading photos is planned; today `site-photos.js` files sample ones as InsitePro and a vendor would. Photos show under their step, credited.
4. **A design reaches the customer.** The designer sends from SpaceCraft (`design.version`, `quote.version`; for a locked one `quote.used`, `bom.version`) with the plan and 3D views (`file.stored`). The app shows the booked design, else the newest.

## 7. Data
- Reads: the home's events from the sandbox ledger through `customerView` (its fields are the customer's permission set); files by `/api/files/:sha`.
- Writes: `message`, `order.date_driver_set`, a call time, `payment.received` (test mode), all through the edit layer.
- Bundled: Timeline's planner with its default assumptions, at build time.
- Browser: what has been read in Chat, in local storage.
- Sample site photos: `server/scripts/fixtures/site-photos/`; they are real homes' photos, so git keeps only the manifest.
- See [ER.md](ER.md) for the ledger's entities.

## 8. Non-functional requirements
- Local only: served by the sandbox on 127.0.0.1:5280. PDF.js loads from cdnjs, so papers need the internet.
- Customer pages show only what a live customer would see: no sources, approval states, prototype notes, stand-ins or placeholders; no red.
- Every estimate labelled; the plan of record replaces it.
- The quote question to Claude sends only the options and the brief, never a name, phone or address; the proxy holds the key. With no proxy the record answers, so the app costs nothing by default.
- Test homes only (Ben-T-30200000NN).

## 9. Dependencies and interfaces
- Homebook ledger: `/api/events/live`, `/api/stream`, `POST /api/events`, `/api/files/:sha`.
- Timeline: `plan.set`; its planner bundled by `scripts/timeline-planner.mjs` (run `npm run bundles` after a Timeline scheduler or default change).
- SpaceCraft: designs, quotes with `overview`, plans, 3D views, through the ledger; `npm run design-sync` for journey 02.
- InsitePro and HomeLane Partner: visits, dates, items, photos through the ledger.
- Website: the first question, estimate and visit.
- Ask proxy on :8770 for quote questions.

## 10. Quality
- The customer's view is covered by the model assertions in `src/model/selfcheck.js` (part of the 221 in [TESTS.md](TESTS.md)).
- Release gate `customer`: Homebook's model, the pages build, hand-off (the customer app's own projection of each journey), design sync, and the browser run that ends in `/customer`.
- [EVALS.md](EVALS.md): no Claude agent evals; the quote question to Claude has no eval.

## 11. Open questions and risks
- **Spec vs code:** the spec's Scope says "a model behind the assistant: rules only, no key", but quote questions now go to Claude through the proxy (the spec's own Phase 3 row says so).
- The "At a glance" count of 210 model checks is behind the 221 in TESTS.md.
- E10.S1's spec row names photoreal renders; SpaceCraft has since moved to its live 3D view, so the row may be stale.
- Journey 02's plan and presentation files come from other versions; the tiles say so.
- The sandbox counts a hand-off as unanswered in its own lists only after a restart.
- PD's calls: how firm a change estimate may be; whether every site photo reaches the customer; the update channel; how to treat a booked price below today's margin floor; family mode; whether booking or the first visit confirms the move-in date.
