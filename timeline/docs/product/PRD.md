# Timeline: PRD

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Version scope: `Timeline Alterego/` (`server/`, `web/`, `scripts/`). Spec: [SPEC.html](../../SPEC.html).

## 1. Summary
Timeline joins the move-in date to the quote. Given a move-in date and a quote, it classifies every line by the quote's T&C, builds the task network for the home, works out the promise (a 45, 55 or 75-day programme from All-Set-Go to handover) from the work mix, and runs a forward pass from today and a backward pass from move-in. It says "On track, N days to spare" or "Can't make it" with the earliest move-in and what each item costs in days. Designers compare quote versions before booking; planners publish the plan of record to Homebook after booking; customers get a plain-words page. Rules only, no LLM.

## 2. Goals and non-goals
**Goals**
- A book-by date and a verdict for any quote against any move-in date, from today.
- A promise that is never earlier than the work allows: handover no sooner than All-Set-Go plus the programme.
- Every duration labelled Quote T&C, OMS template, Homevista SOP or Assumed (Protos rule: never present an assumed number as fact).
- One plan of record in Homebook, published against the agreed move-in date.

**Non-goals**
- An LLM for classifying lines (PD, 29 Sep 2026: rules only).
- Factory, vendor and city capacity (crews are counted, not booked).
- Logins, several users or a record of who changed a duration.
- Re-publishing to Homebook on its own.

## 3. Users and personas
| Who | What they do |
|---|---|
| Designer | Before booking: checks a quote against the move-in date, compares 2 or 3 versions, finds what pulls the date in, gives a book-by date |
| Planner | After booking: follows the task plan and Gantt as actual dates come in; publishes the plan of record |
| Customer | Reads one printed page: when each step happens, what is needed from them, what to pay when |
| Ops | Owns the durations on the Assumptions screen and replaces the assumed ones |

## 4. Scope
**In:** one home at a time from a quotation PDF, the mock backend or a quote SpaceCraft sent to Homebook; T&C tiers with a reason per line; the work-mix programme; three journeys (before booking, booking to All-Set-Go, All-Set-Go to handover); designer, planner and customer views; editable durations; saved plans on this machine; publishing to the Homebook sandbox.

**Out:** the real quote API and OMS feed; holidays and festival blackouts; capacity; an LLM; logins; automatic re-publishing.

## 5. Epics and stories
Paths are relative to `Timeline Alterego/` unless they start with `../`.

### Epic E1: Quote intake
Goal: every source returns one quote shape.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E1.S1 | As a designer, I want a SpaceCraft quotation PDF read into one quote shape, so that any quote can be planned. | Rooms, items, totals, payments, woodwork value; pdfjs-dist 6 with script execution off | Built | 2026-09-29 | `server/src/parse/quotePdf.js`, `pdfText.js` |
| E1.S2 | As a designer, I want each room checked against its printed total, so that a misread quote is flagged. | All 42 rooms in 4 samples reconcile; "parser: every room reconciles" (`engine.test.js`, skips without the PDFs) | Built | 2026-09-29 | `quotePdf.js`, `web/src/views/PlanView.jsx` |
| E1.S3 | As a demo user, I want a mock backend of 4 sample quotes for 3 customers, so that the app works without the real API. | Stages, dates and labels invented; seed quotes hold real names, local only, not in git | Built | 2026-09-29 | `server/data/seed/quotes/`, `server/data/mock-oms.json`, `server/scripts/seed.js` |
| E1.S4 | As a designer, I want to drop a quotation PDF and go straight to its plan, so that a new quote needs no setup. | Non-PDF refused; held in memory unless a plan is saved ("api: PDF upload", `api.test.js`) | Built | 2026-09-29 | `server/src/api/quotes.js`, `web/src/views/Home.jsx` |
| E1.S5 | As a designer, I want every version SpaceCraft sent to Homebook under its test home, so that I plan real designs. | Merged over the mock backend, cached 5 s; falls back quietly if the ledger is down | Built | 2026-10-09 | `server/src/sources/roster.js` |
| E1.S6 | As the team, I want the real quote API and OMS feed in place of the mock backend, so that real homes are planned. | One swap point; endpoint, auth, version and created date unknown; parked for the team | Planned | 2026-09-29 | `server/src/sources/index.js` |

### Epic E2: Classifier and rulebook
Goal: every line gets a tier and a reason from the T&C.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E2.S1 | As a designer, I want each line tiered A (45 days), B (45 + 10) or C (estimate) with its T&C line, so that the quote's tier is explained. | 31 rules, 4 section defaults; the 4 samples land in B, B, C, C ("classifier: sample quotes land in the tiers") | Built | 2026-09-29 | `server/src/classify/classify.js`, `server/data/rulebook.json` |
| E2.S2 | As a designer, I want woodwork over ₹15 lakh to lift the quote to Type B as a quote-level driver, so that the T&C rule is applied. | After discount by default, switchable; the clause 13 conflict shown for ops or legal | Built | 2026-09-29 | `classify.js` |
| E2.S3 | As a designer, I want unmatched lines to take Type A and be flagged "no rule matched, check", so that absence is flagged, not guessed. | Follows the T&C | Built | 2026-09-29 | `classify.js`, `web/src/components/ScopeReview.jsx` |
| E2.S4 | As a designer, I want Altus floor-to-ceiling wardrobes as Type B, flagged "check this rule", so that the open question stays visible. | Matches the Floor-to-Ceiling subcategory or the word Altus only | Built | 2026-09-29 | `server/data/rulebook.json` |
| E2.S5 | As a designer, I want catalogue notes on lines (single-vendor PU, Aristo profiles, Saint-Gobain glass, city limits), so that supply risks show. | 7 rules carry a note as text; city limits not checked against the quote's city; no "to be discontinued" flag | Partial | 2026-09-29 | `rulebook.json`, `ScopeReview.jsx` |
| E2.S6 | As a designer, I want customer-scope switches (own hob or granite, electrical shifting, working-hours limits), so that their Type B effect and to-dos appear. | Each adds a dated customer to-do | Built | 2026-09-29 | `rulebook.json`, `ScopeReview.jsx` |
| E2.S7 | As a designer, I want a Scope review tab to re-tier or leave out lines, with filters and undo, so that I can test what pulls the date in. | The plan re-runs on every change | Built | 2026-09-29 | `web/src/components/ScopeReview.jsx` |

Dropped

| Feature | Reason |
|---|---|
| Scope review as its own step before the plan | Replaced by the Scope review tab on the Plan screen |

### Epic E3: Task network and passes
Goal: a dated network of only the work in the quote.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E3.S1 | As a planner, I want a task network of design, factory and dispatch, bought-in items, site services, installation, QC, handover and move-in, so that only work in the quote gets a task. | One builder per phase | Built | 2026-09-29 | `server/src/schedule/network.js` |
| E3.S2 | As a planner, I want a backward pass from move-in and a forward pass from today and actual dates, with slack and the driving chain, so that I know latest-by and earliest dates. | Done steps stay at actual dates; nothing pending before today | Built | 2026-09-29 | `server/src/schedule/cpm.js` |
| E3.S3 | As a planner, I want site work to skip Sundays and material to arrive only on a site work day, so that dates are workable. | Design and factory count calendar days | Built | 2026-09-29 | `server/src/schedule/calendar.js` |
| E3.S4 | As a planner, I want holidays and festival blackouts by city, so that dates avoid them. | Not in v1; Sundays only | Planned | 2026-09-29 | `calendar.js` |
| E3.S5 | As a planner, I want installation time to grow with the rooms that have fitted furniture, so that big homes get more days. | 3 site days + 0.4 per room, assumed (PLAN §5 says 5 + 0.6; the data file wins) | Built | 2026-09-29 | `network.js` |
| E3.S6 | As a planner, I want site facts (keys in hand from a date, measure before keys or not), so that nothing that needs the home is planned earlier. | Replaces the SOP's nine possession scenarios with two inputs | Built | 2026-10-14 | `cpm.js` |
| E3.S7 | As a planner, I want design time to grow with fitted rooms and bespoke trades within 5 to 40 days, so that design time follows effort, not price. | Per-room and per-trade steps assumed | Built | 2026-10-14 | `server/src/schedule/workmix.js` |
| E3.S8 | As a planner, I want produced to dispatch to take 4 days, so that dispatch falls 25 days after All-Set-Go. | Homevista SOP (the OMS template has 1) | Built | 2026-10-14 | `server/data/assumptions.default.json` |

### Epic E4: Installation, handover and the verdict
Goal: the end of the plan as it really runs, and a clear answer.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E4.S1 | As a customer, I want handover never promised before All-Set-Go plus the programme, so that the promise is safe. | "Plan against: operational" drops the window | Built | 2026-10-14 | `server/src/schedule/programme.js` |
| E4.S2 | As a planner, I want installation done within a week of material at site, services alongside, then QC and handover a day each (PD, 15 Oct 2026), so that the site week is real. | Made-to-order carpentry stays outside the week | Built | 2026-10-15 | `network.js` (`fitInstallWeek`) |
| E4.S3 | As a planner, I want the programme's spare days before dispatch, so that nothing waits between QC and handover. | Was a 26-day gap on journey 04 | Built | 2026-10-15 | `server/src/schedule/plan.js` (`runOnce`) |
| E4.S4 | As a planner, I want a part found damaged or missing at unpacking made, shipped and fitted within 7 days (PD, 15 Oct 2026), so that Homebook gets its date. | Read from Homebook's delivery shortfall; date on the plan of record | Built | 2026-10-15 | `replacementFromRoster` in `server/src/roster/map.js`, `network.js` |
| E4.S5 | As a designer, I want the plan re-run without each tier-raising item, with the days each costs and a customer-words sentence, so that I know what pulls the date in. | Also "without the Type C items" and "as a Type A order"; no trade names | Built | 2026-09-29 | `plan.js`, `web/src/views/plan/Drivers.jsx` |
| E4.S6 | As a planner, I want QC and handover a day each and handover 3 days before move-in (PD, 14 Oct 2026), so that the buffer is set. | Was 3 + 2 + 6 site days and a 7-day buffer | Built | 2026-10-14 | `assumptions.default.json` |
| E4.S7 | As a planner, I want a snag-order what-if (a re-made part before handover, 7 days at most), so that I see whether float absorbs it. | Allowance held in the programme | Built | 2026-10-14 | `network.js` |
| E4.S8 | As a designer, I want "On track, N days to spare" or "Can't make it" with the earliest move-in and one click to plan for it, so that the answer is plain. | Tight at 3 days or less | Built | 2026-09-29 | `plan.js`, `web/src/views/plan/Verdict.jsx` |
| E4.S9 | As a customer, I want the payments with due dates and what each unlocks, and my to-dos with dates, so that I know what to do when. | 4 stages: booking (10%), design validation, production start, balance before dispatch | Built | 2026-09-29 | `plan.js`, `Payments.jsx`, `Todos.jsx` |

Dropped

| Feature | Reason |
|---|---|
| Type C estimated timeline: 55 days + the largest custom estimate | Replaced by the computed programme on 14 Oct |

### Epic E5: Programme from the work mix
Goal: the promise from the work, not the price.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E5.S1 | As a planner, I want the smallest of 45, 55 or 75 days that covers the work in sequence plus the risk, so that the programme fits the home. | Price is not an input ("value not a driver", `programme.test.js`) | Built | 2026-10-14 | `programme.js`, `workmix.js` |
| E5.S2 | As a planner, I want outside crews counted and each hand-off to cost a site day, so that coordination time shows. | 16 teams; install and factory-path teams not counted | Built | 2026-10-14 | `server/data/rulebook.json` (`teams`, `kindTeam`), `network.js` |
| E5.S3 | As a planner, I want custom work split by where it is made (factory beside production, site after modular) (PD, 14 Oct 2026), so that each runs where it belongs. | An unnamed line is treated as site and flagged | Built | 2026-10-14 | `rulebook.json` (`customWhere`), `classify.js` |
| E5.S4 | As a planner, I want risk held back per outside crew, custom work and a snag allowance, so that the promise has room. | All assumed (1.5 days a crew; 5; 3; chance x days) | Built | 2026-10-14 | `workmix.js` |
| E5.S5 | As a planner, I want work over 75 days flagged with its own estimate (PD, 14 Oct 2026), so that no standard programme is promised. | Both custom-heavy samples land here | Built | 2026-10-14 | `programme.js` |
| E5.S6 | As a planner, I want the quote's T&C set beside the programme (covered, at risk, will miss, no guarantee), so that the contract gap is visible. | Counted to installation done; penalty ₹1,000 a day (T&C) | Built | 2026-10-14 | `workmix.js` |
| E5.S7 | As a planner, I want the programme re-run without each outside crew, so that I see what the work mix costs. | Not a suggestion to drop it | Built | 2026-10-14 | `plan.js` |
| E5.S8 | As a planner, I want three journeys (before booking, booking to All-Set-Go, All-Set-Go to handover) each re-anchored on the actual date before it (PD, 14 Oct 2026), so that commitment and slip both show. | The programme is committed once All-Set-Go is done | Built | 2026-10-14 | `plan.js` |

### Epic E6: Views
Goal: one engine, three roles' screens.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E6.S1 | As a demo user, I want a role switch and a "Plan as of" date, so that I can show each role on any day. | Kept in the browser; role sets the tab order | Built | 2026-09-29 | `web/src/App.jsx` |
| E6.S2 | As a designer, I want to find a customer by ID, name or property, upload a PDF and see the last 4 saved plans, so that I start fast. | "api: customer lookup" (`api.test.js`) | Built | 2026-09-29 | `web/src/views/Home.jsx`, `server/src/api/quotes.js` |
| E6.S3 | As a designer, I want each quote version with its tier, verdict and book-by, and to tick 2 or 3 to compare, so that I choose. | After All-Set-Go only the booked quote opens | Built | 2026-09-29 | `web/src/views/Customer.jsx` |
| E6.S4 | As a planner, I want the Plan screen: the verdict and 7 tabs, so that every view of the plan is in one place. | Dates to hit, programme, what sets the date, scope review, payments, to-dos, Gantt | Built | 2026-09-29 | `web/src/views/PlanView.jsx`, `web/src/views/plan/` |
| E6.S5 | As a planner, I want a Programme tab (three journeys, how the days add up, who is on site, the T&C, what would shorten it), so that the programme is explained. | | Built | 2026-10-14 | `web/src/views/plan/Programme.jsx` |
| E6.S6 | As a planner, I want a site facts and what-ifs panel, kept with a saved plan, so that keys, measuring and snags can be tried. | | Built | 2026-10-14 | `PlanView.jsx` |
| E6.S7 | As a planner, I want a Gantt with phase lanes, the driving chain, latest-by marks, today and move-in lines, and a table view, so that I read the plan at a glance. | Table shows owner, slack and source label | Built | 2026-09-29 | `web/src/components/Gantt.jsx` |
| E6.S8 | As a designer, I want 2 or 3 versions side by side on tier, programme, verdict and key dates, so that the customer picks with dates in mind. | One customer at a time; closed after All-Set-Go ("api: compare", `api.test.js`) | Built | 2026-09-29 | `web/src/views/Compare.jsx`, `server/src/api/planning.js` |
| E6.S9 | As a customer, I want one printable page in plain words with what is needed from me and the payments, so that I know my dates. | No trade names, internal steps or source labels; Type C says "estimate" | Built | 2026-09-29 | `web/src/views/CustomerPrint.jsx` |

### Epic E7: Assumptions and saved plans
Goal: durations owned by ops, and plans kept to re-run.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E7.S1 | As ops, I want every duration labelled Quote T&C, OMS template, Homevista SOP or Assumed with a note, so that guesses are visible. | 68 values in code today: 4 T&C, 20 OMS, 9 SOP, 35 assumed (spec says 67 and 34) | Built | 2026-09-29 | `server/data/assumptions.default.json`, `web/src/ui.jsx` |
| E7.S2 | As ops, I want to filter, edit, save and reset assumptions, so that a real lead time replaces a guess. | Server refuses unknown names, negatives, options not listed; only changes stored ("api: assumptions edit, validate and reset") | Built | 2026-09-29 | `web/src/views/Assumptions.jsx`, `server/src/store/files.js` |
| E7.S3 | As ops, I want real HomeLane lead times for the assumed values, so that plans rest on evidence. | Needs ops; risk and crew numbers need Homebook's planned-against-actual | Planned | 2026-09-29 | `assumptions.default.json` |
| E7.S4 | As a designer, I want to save a plan with its move-in date and scope changes, re-run it and see what moved, so that I follow a home over time. | `server/data/plans.json`, not in git ("api: save, list, re-run and delete") | Built | 2026-09-29 | `server/src/api/saved-plans.js`, `web/src/views/SavedPlans.jsx` |
| E7.S5 | As PD, I want journey resets to take back a test journey's saved plans and keep everyone else's, so that tests leave no trace. | `npm run journey -- reset` | Built | 2026-10-11 | `../tools/journey.mjs` |

### Epic E8: Homebook link
Goal: Timeline owns the plan; Homebook records it.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E8.S1 | As a planner, I want Homebook homes read (customer, stage, booked quote, actual dates, move-in), so that the forward pass uses real progress. | Comparison closes when Homebook records ready to produce | Built | 2026-10-09 | `server/src/sources/roster.js`, `server/src/roster/map.js` |
| E8.S2 | As a planner, I want Homebook's adopted context to add float before steps that keep slipping, so that lessons shape the plan. | Homebook homes only; the Plan screen names the context version | Built | 2026-10-09 | `server/src/roster/context.js` |
| E8.S3 | As a planner, I want to publish the plan as the plan of record (`plan.set`, 36 task dates) once the home books, so that Homebook has one dated plan. | Earliest dates; refused before booking (409) or with Homebook down (503) | Built | 2026-10-09 | `server/src/api/planning.js`, `map.js` |
| E8.S4 | As a planner, I want a booked home's plan published only against the move-in date agreed in Homebook (PD, 15 Oct 2026), so that the date holds. | Another date is a what-if; publishing it is refused (409) | Built | 2026-10-15 | `planning.js`, `web/src/views/PlanView.jsx` |
| E8.S5 | As a planner, I want a Homebook home planned on the sandbox's day, so that the screen and the plan of record agree. | "Plan as of" still wins; mock and uploads use the real date | Built | 2026-10-10 | `server/src/api/planFor.js`, `sources/roster.js` |
| E8.S6 | As a customer, I want Homebook's customer app to use Timeline's planner before a plan is published, so that every step has a date. | Bundled at build time with default assumptions; `npm run bundles` in `../OMS Alterego/oms-console` after a change | Built | 2026-10-13 | `../OMS Alterego/oms-console/scripts/timeline-planner.mjs` |

Dropped

| Feature | Reason |
|---|---|
| Homebook dev ledger (:5180) as the default source | Replaced by the sandbox ledger :5280 on 10 Oct |

### Epic E9: Tests
Goal: the engine and the hand-off are checked on every change.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E9.S1 | As a builder, I want engine tests (parser golden set, tiers and reasons, calendar, site rules, window, drivers, payments), so that the core logic holds. | `server/test/engine.test.js` | Built | 2026-09-29 | `server/test/engine.test.js` |
| E9.S2 | As a builder, I want programme tests (bucket choice, value not a driver, crews, custom split, contract, possession, snags, journeys, design time, task ids), so that the promise logic holds. | `server/test/programme.test.js` | Built | 2026-10-14 | `server/test/programme.test.js` |
| E9.S3 | As a builder, I want API tests on a throwaway copy of the data, so that routes are safe to change. | 7 tests, run with `ROSTER_LEDGER=off` | Built | 2026-09-29 | `server/test/api.test.js` |
| E9.S4 | As a builder, I want a story test that plans a test home on the sandbox day, publishes after booking and follows a moved clock, so that the hand-off holds. | About 20 s on throwaway copies | Built | 2026-10-10 | `../tools/test-story.mjs` |

## 6. Workflows
1. **Designer compares versions before booking.** Find the customer (or drop a PDF); set the move-in date (kept in the page address); Timeline plans every version (`POST /api/plan`); tick 2 or 3 to compare (`POST /api/compare`); open the best, review scope and drivers; save (`server/data/plans.json`); print the customer page.
2. **Planner publishes the plan of record at booking.** SpaceCraft sends the quote to Homebook. Timeline reads the home on the next request (5 s cache). The planner checks the Gantt. The home books in Homebook; until then Publish is greyed. "Publish to Homebook" re-plans on Homebook's day against the agreed move-in date and turns 21 Timeline steps into 36 Homebook tasks (`POST /api/roster/publish`, then `plan.set`). A later change needs another publish.
3. **Customer timeline printout.** "Customer timeline" or the Customer role; Timeline plans again with the saved scope; writes a summary (book by, expected handover, or earliest date and top 2 reasons); lists steps, to-dos and the 4 payments; the browser prints or saves a PDF.
4. **Ops edits assumptions.** Open Assumptions; filter to Assumed; change a value (the default stays visible); `PUT /api/assumptions` checks and stores only changes in `assumptions.local.json`; every plan on this Mac uses it; "Reset to defaults" clears edits. Homebook's customer app keeps the defaults.
5. **Timeline follows the sandbox clock.** Someone moves the sandbox day in Homebook's launcher. After 5 s Timeline reads the day from `/api/health`; done steps stay at actual dates, the rest is scheduled from that day; saved-plan re-runs show what moved; publishing uses the same day.

## 7. Data
- **Source:** `server/data/rulebook.json` (31 line rules, 4 section defaults, the ₹15 lakh rule, 4 customer-scope switches, 16 teams, kind-to-team map, custom-work rules); `server/data/assumptions.default.json` (68 labelled values); `server/data/mock-oms.json` (3 invented customers).
- **Generated:** `server/data/seed/quotes/` (`npm run seed` from the sample PDFs; real names, not in git); `web/dist/`.
- **Runtime:** `server/data/assumptions.local.json` (edits), `server/data/plans.json` (saved plans), uploads and the Homebook cache in memory.
- Stores write safely (temp file, then rename). See [ER.md](ER.md).

## 8. Non-functional requirements
- **Local only:** API on 127.0.0.1:5190, app on localhost:5191. If a port is taken, `npm run dev` says so and stops.
- **No real data leaves the Mac:** seed quotes hold real names and stay out of git; phones and emails are dropped at seeding.
- **No Claude, no cost:** rules only.
- **Untrusted PDFs:** pdfjs-dist 6 with script execution off (an advisory on 5).
- **Offline:** with Homebook down, Timeline falls back quietly to the mock backend; Publish fails with 503.
- **Stable contract:** `makePlan`, `planToRoster`, `withContext`, the two JSON files and the environment stay as they are, because Homebook imports them.
- Node 24 or later.

## 9. Dependencies and interfaces
- **API (17 routes):** quotes (`/api/customers`, `/api/customers/:customerId`, `/api/quotes/:quoteUuid`, `/api/quotes/upload`), planning (`/api/plan`, `/api/compare`, `/api/roster/publish`), assumptions (get, put, reset), saved plans (list, get, save, re-run, delete), `/api/health`, `/api/rulebook`.
- **Reads from Homebook (:5280):** `GET /api/quotes`, `/api/quotes/:uuid`, `/api/orders/:id?full=1`, `/api/context`, `/api/health`. `ROSTER_LEDGER` picks the ledger (or `off`).
- **Writes to Homebook:** `POST /api/events` with `plan.set`.
- **Imported by others (don't move or rename):** `server/src/schedule/plan.js`, `server/src/roster/map.js`, `server/src/roster/context.js`, `server/data/rulebook.json`, `server/data/assumptions.default.json`, by Homebook's `server/scripts/showcase.js` and `scripts/timeline-planner.mjs`.
- **Read by:** AICore (saved plans); SKU Creator's Next page (seed quote lines, never who they are for); the AEO website cites Timeline timing facts (now out of date, per the spec).
- **Reads from disk:** the sample quotation PDFs in a folder under Downloads, for `npm run setup` and tests.

## 10. Quality
- [TESTS.md](TESTS.md): 36 named tests in 3 files (API 7, engine and programme the rest), all without Claude or the network. Parser and upload tests skip without the sample PDFs.
- [EVALS.md](EVALS.md): no Claude agent.
- **Release gate** `timeline`: Timeline's tests, Homebook's model (its planner is bundled), the pages, hand-off and the story. `npm run doctor` checks ports, imports and the seed; `npm run test:story` covers plan, publish and a moved clock.

## 11. Open questions and risks
- **Spec vs code:** `assumptions.default.json` holds 68 values (35 assumed); the spec says 67 (34). Workflow 4 in the spec still says 51 values in 7 groups (3, 24, 24). The spec's "34 tests" is behind TESTS.md's 36.
- **Naming:** the spec's feature rows still say Roster; the plan screen says Homebook since 16 Oct 2026.
- **Downstream staleness:** Homebook's customer app and showcase baseline use whatever planner was last bundled; the website's timing facts are out of date since 14 Oct.
- **Assumed numbers:** 35 durations; the risk numbers and crew list, tuned so the two Type B samples land at 55 days; one more trade moves one to 75.
- **Open items (spec):** Node 24 or 25; Altus wardrobes A or B; the ₹15 lakh basis and clause 13; what the 45 days counts to; fitted wall panelling B or C; city holidays; the real quote API; "Artifi" read as R2P; what "movement before handover" means; what a snag order is; calibration from planned-against-actual.
- Assumption edits stay on this Mac and record no author; publishing is by hand.
