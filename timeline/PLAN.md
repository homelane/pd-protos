# Timeline Alterego — build plan

**Status:** built, 29 Sep 2026. M1 to M6 are done; 20 tests pass. How to run it is in [README.md](README.md). What the build changed is in §8.
**What it does:** takes a customer's move-in date and one of their quotes, and back-schedules the whole home: book by, measure by, mask by, sign off by, request to produce (R2P) by, site services by, material at site by, install by, handover by. It says whether the date can be met from today. If it can't, it gives the earliest date that can be met and what is driving it.

---

## 1. Decisions taken (from the Q&A)

| Topic | Decision |
|---|---|
| Users | One engine, three views: **Designer** (before booking: book-by and comparison of options), **Planner / PM** (after booking: task plan), **Customer** (a printable plain-language timeline) |
| Durations | **OMS template** for booking to R2P (about 29 days); the **quote's own T&C tier** for R2P to installation done (A = 45, B = 45 + 10, C = estimate) |
| Lead times per material | **Editable assumptions**, seeded and labelled with their source (T&C / OMS template / assumed) |
| Stack | **React (Vite, `^18.2.0`) + Node (Fastify)** |
| Target date | The **move-in date**. Handover is set a buffer earlier (default 7 days, editable) |
| Day counting | Factory and design steps count calendar days. **Site steps run Mon–Sat** (no Sundays). No holiday list in v1 |
| Guarantee clock | Runs from All-Set-Go (design sign-off + works contract + 3rd instalment) to **installation done**. QC, snags and handover come after it |
| Can't be met | Show the **earliest achievable move-in** and the **drivers** (which scope pushes it, by how many days). Show what would pull it in, in plain words |
| Type C (custom, civil, panels) | **Assumed vendor estimate per item type**, flagged "estimate, not guaranteed". The plan is labelled Estimated Timeline Commitment |
| Woodwork over ₹15L | Moves the quote to **45 + 10**. The contradiction with clause 13 is shown in the app for ops or legal to settle |
| Site readiness | **Assumed ready.** The plan gives the customer deadlines: site ready for measurement by X, and for delivery by Y |
| Scope review | **Review and edit** before the plan: tier and reason per line, override, exclude |
| Outputs | Latest-by milestone list · Gantt · payment schedule with dates · customer to-do list |
| LLM | **Rules only** for now. Unmatched lines default to Type A (per T&C) and are flagged for review |
| Quote source | **Customer ID lookup against a mock quote backend**, with PDF upload as a fallback. Both produce one normalised quote shape. The real SpaceCraft API replaces the mock later |
| Customer ID | The ID on the quote (e.g. `Ben-T-3020000099`) is the **Customer ID**, labelled as such. It is not the lead ID |
| Comparison | A version list per customer; **compare any 2–3**. Allowed **until R2P**; after that the plan follows the final quote |
| Progress | **Mock OMS stage data** per customer (stage and actual dates). Done steps are fixed and only the rest is scheduled |
| Installation length | **Scales with scope**: base days plus days per room, editable |
| Customer view | **Printable page / PDF**, HomeLane brand, plain words, no internal step names and no trade names |
| Persistence | **Saved plans stored locally** (JSON file on the server), which can be re-run as today's date moves |
| Location | `Protos/Timeline Alterego/` |

---

## 2. What is real and what is assumed

Every number in the app carries one of these source labels, shown in the UI.

| Source | What it covers | Where it comes from |
|---|---|---|
| **T&C** (real) | 45 / 55 / estimate tiers; which items fall in which tier; clock starts at All-Set-Go; payment stages and percentages; balance before dispatch | Delivery Guarantee and payment sections of the quote PDFs (identical in all 4 samples) |
| **OMS template** (from one real order) | Design-phase offsets: measurement +5, space planning +9, 3D and quote finalisation +20, masking +24, QC +27, sign-off / R2P +29. Production and installation sequence | `OMS Alterego/oms-console/src/data/stories.js` ST_PLAN, matched to the real Patna "55 DAYS" order |
| **OMS rules** (designed, [to confirm]) | Electrical before ceiling; ceiling done and inspected before modular delivery; painting after installation; countertop after base carcasses; site readiness 7 days before dispatch; IQC within 3 days of install | `oms-console/src/model/vocab.js` SITE_RULES, `rules.js` |
| **Assumed** (mine, editable) | Production days inside the window, service durations, installation base and per-room days, Type C vendor estimates, move-in buffer | This plan (§5). None of these exist in the catalogue or the OMS data |

The catalogue has **no lead-time numbers** for any finish, material or hardware. It is used for **flags and reasons**, for example:
- PU is a multi-coat process from a single vendor.
- Armadio and Nova come from Aristo.
- Lacquered glass comes from Saint-Gobain.
- Some finishes are limited by city, or marked "to be discontinued soon".

---

## 3. How it works

```
 Customer ID ──► Mock quote store ─┐
                                   ├─► Normalised quote ─► Classifier ─► Scope review ─► Scheduler ─► Views
 PDF upload ───► PDF parser ───────┘        (rooms, items,     (tier + flags     (edit tier,    (backward +    (milestones,
                                             totals)            + reason)         exclude)       forward pass)  Gantt, payments,
                                                                                                                to-dos, compare,
                                   Mock OMS stage + actuals ────────────────────────────────►                   customer print)
```

### 3.1 Quote source (the swap point)
- Every source returns one `Quote` shape:
  - header: customer ID, quote ID, version label, created date, price version, valid till, property, BHK, city, designer
  - totals: modules, accessories, appliances, services, furniture, fee, discount, payable, **woodwork value**
  - rooms → sections (fitted, loose, appliances and decor, services; props dropped) → groups (category | subcategory) → items. Each item has name, carcass, shutter finish and core, colours, dimensions, quantity, unit, price, badges (soft close, custom service) and nested sub-items.
- **Mock backend**: the 4 sample PDFs are parsed once by the same parser and stored as seed JSON, grouped by customer ID. Phone numbers and emails are stripped.
  - `Ben-T-3020000099`: 2 versions, before booking. This is the comparison demo.
  - `Ben-T-3020000098`: booked and measured, with mock actuals. This is the planner demo.
  - `Ben-T-3020000097`: past R2P, with mock actuals. This demos the comparison lock.
  - Creation dates and version order are mock, and labelled as such.
- **PDF upload**: parsed in Node with `pdfjs-dist` (Apache-2.0). Rows are recovered from font size, bold weight and x position, each anchored on its ₹ price. The parser checks itself against the page-2 room totals and warns on any room that doesn't reconcile.
  - Parser rules from the research: nested accessory prices are already inside the parent price; rows can split across page breaks; the kitchen section band is not the room total; some quantities are junk ("56470 Sft").

### 3.2 Classifier (rulebook in JSON, editable)
- Each line gets a **tier** (A / B / C), **flags**, a **fulfilment path** (factory-made, stocked, vendor direct to site, site service, customer scope) and a **reason** citing the T&C line. Example: *"PU shutter → 45 + 10 (T&C Type B)"*.
- Quote tier = the highest tier among included lines. Woodwork over ₹15L lifts it to at least B.
- **Scope review toggles** for things a quote can't show: customer supplying the hob, chimney or granite; electrical point shifting in the customer's scope; working-hours restriction at site. Each of these is Type B in the T&C and adds a customer to-do.
- How the 4 samples should come out: **Flow → B**, **Sample B → B**, **both Sample C quotes → C** (custom carpentry; one also has civil tiling and woodwork over the ₹15L line).

### 3.3 Scheduler
- **A task network**, not a table of offsets. Each task has a duration, a calendar (calendar days or Mon–Sat site days), predecessors with lags, an owner, a customer-facing label and optional gate or payment links.
- **Phases:**
  1. **Before booking:** order booked (10%).
  2. **Design:** measurement → space planning → 3D and quote finalisation → design validation payment (20%, before masking) → masking → final QC → scope approval → sign-off + works contract + production payment (50% of woodwork, 100% of decor services) = **All-Set-Go / R2P**.
  3. **Production and procurement:** factory assigned → files reviewed → production start → produced → balance (100%) → dispatch → material at site. Vendor-direct items (appliances, loose furniture) run in parallel to their own ETAs.
  4. **Site services:** civil → electrical → false ceiling (done and inspected before delivery). Countertop after base carcasses. Painting and wallpaper after installation. Fixtures after painting. Deep clean before handover.
  5. **Installation:** segregation → carcass → shutters → appliances → installation done → IQC → snags → handover.
  6. **Move-in** = handover + buffer.
- **The guarantee window** is a constraint edge from R2P to installation done, sized at `max(tier days, operational chain)`. Dates are therefore always *promise-safe*: we never tell a customer a date the T&C doesn't stand behind. In the Gantt, the planner sees the operational bars inside the window, with the remaining buffer shaded.
- **Backward pass** from the target move-in gives the *latest-by* date for every task. **Forward pass** from today, or from the last actual in the mock OMS, gives the *earliest* dates. Slack = latest − earliest. The critical path is the chain of tasks with the least slack.
- **Verdict:**
  - "On track, N days to spare", with the latest-by dates.
  - Or "Can't make it", with the earliest move-in.
- **Drivers:** the plan is re-run without each lead-time driver (the item class that sets the tier, custom work, the ₹15L rule, customer-scope items). Each driver is reported with the days it costs.
  - Internal view: *"Custom carpentry (F&S Duco on MDF, Living) → estimate, +15 days"*.
  - Customer view: *"The made-to-order wall unit in your living room adds about two weeks."*

### 3.4 Views (one app, a role switch in the header)
1. **Find customer**: search by customer ID (mock) or upload a PDF. Shows the stage from the mock OMS.
2. **Quote versions**: date, value, tier chip, top driver. Pick one for a plan, or tick 2–3 to compare (before R2P only).
3. **Scope review**: by room, with tier chip, reason, override and exclude, plus the customer-scope toggles. The plan updates live.
4. **Plan**: verdict banner, then four tabs:
   - **Latest-by milestones**, each with a one-line reason.
   - **Gantt**, showing the critical path, the service windows next to modular work, and the guarantee buffer.
   - **Payments**: ₹ from the quote, due date, and what each payment unlocks.
   - **Customer to-dos**: site ready, society permission, customer-scope items, rooms cleared, payments.
5. **Compare**: one column per version, with tier, drivers, book-by, R2P-by, earliest move-in and value.
6. **Customer print**: one HomeLane-branded page in plain words.
7. **Assumptions**: every duration with its source label. Editing one re-runs the plan.
8. **Saved plans**: list, reopen, re-run as of today.

### 3.5 Worked example (computed by the app, planned as of 29 Sep 2026)
**Sample C, before booking, move-in Fri 15 Jan 2027:**
- Both options are Type C: custom carpentry, and Option A also has civil tiling.
- Neither makes 15 Jan. The earliest move-in is **Wed 27 Jan**, because booking was needed by 16 Sep, which has passed.
- Leaving out Option B's custom carpentry in scope review makes it Type B and on track, with 3 days to spare:
  - **book by Thu 1 Oct**
  - All-Set-Go by Sun 1 Nov
  - installation complete by Sat 26 Dec
  - handover by Fri 8 Jan

**Sample B, booked 12 Sep, Type B, move-in Sun 20 Dec:**
- Can't make it. The earliest move-in is Sat 26 Dec.
- As a Type A order it would be 9 days sooner (17 Dec), which would make the date.

---

## 4. Build layout

```
Protos/Timeline Alterego/
  PLAN.md                  ← this file
  README.md                ← how to run
  server/                  Node + Fastify
    src/
      index.js             routes
      sources/             mockStore.js · pdfSource.js      (the swap point)
      parse/               quotePdf.js                      (pdfjs-dist, style-based rows)
      classify/            rulebook.json · classify.js
      schedule/            network.js · calendar.js · cpm.js (backward/forward) · drivers.js
      store/               plans.js                         (JSON file)
    data/
      seed/                parsed sample quotes (generated by scripts/seed.js from the 4 PDFs)
      mock-oms.json        stage + actuals per customer
      assumptions.json     durations with source labels
      plans.json           saved plans
    test/                  golden set + scheduler tests
  web/                     React 18.2 + Vite, HomeLane brand (Lato, Royal #284180), hand-written CSS
    src/views/             FindCustomer · Versions · ScopeReview · Plan · Compare · CustomerPrint · Assumptions · SavedPlans
```

**API:**
- `GET /api/customers?q=` · `GET /api/customers/:customerId`: profile, stage, actuals, version list
- `GET /api/quotes/:quoteId` · `POST /api/quotes/upload` (PDF → `Quote`, not stored unless a plan is saved)
- `POST /api/plan` `{quoteId | quote, moveIn, overrides}` · `POST /api/compare` `{quoteIds[], moveIn}`
- `GET/PUT /api/assumptions` · `GET/POST /api/plans` · `POST /api/plans/:id/rerun`

---

## 5. Seed assumptions (all editable in the app)

| Item | Default | Source |
|---|---|---|
| Move-in buffer | 7 days | assumed |
| Type A / B window (R2P → installation done) | 45 / 55 days | T&C |
| Type C window | 55 + largest custom estimate | T&C + assumed |
| Custom estimate: custom carpentry / civil / panels / doors and windows | +15 / +10 / +10 / +15 days | assumed |
| Booking → R2P (design phase) | 29 days, split as in the OMS template | OMS template |
| R2P → production start | 5 days | OMS template |
| Production (A / B) | 16 / 26 days | OMS template / assumed |
| Dispatch → at site | 2 days | OMS template |
| Electrical · false ceiling (+1 day inspection) · civil | 2 · 5 · 4 site days | OMS stories (assumed) |
| Painting · wallpaper · countertop · deep clean | 4 · 2 · 2 · 1 site days | assumed |
| Installation | 5 site days base + 0.6 per room (13 rooms ≈ 13 days) | assumed, tuned to the template's ~12 |
| IQC → handover | 11 days (IQC +3, ready +2, handover +6) | OMS template |
| Site ready for delivery | 7 days before dispatch | OMS rules |
| Unmatched line | Type A, flagged | T&C ("no symbol → Type A") |

---

## 6. Build order and checks

| Step | Output | Done when |
|---|---|---|
| M1 Parser | `Quote` JSON from all 4 PDFs, seed store | Room totals reconcile to page 2 within ₹5 in all rooms (golden test) |
| M2 Classifier | Rulebook, tiers and reasons | Flow B, Sample B B, both Sample C; every B or C line has a reason |
| M3 Scheduler | Network, calendar, backward and forward pass, drivers | Tests pass: forward from latest booking lands exactly on the target; no site task on a Sunday; the infeasible case returns an earliest date and drivers |
| M4 API | Fastify routes, JSON persistence | Routes return the shapes above |
| M5 Web | All 8 views | Lookup → versions → review → plan → compare → print works on the 3 mock customers |
| M6 Verify | Run in the browser pane | Screenshots of each view; console clean |

---

## 7. Still open (defaults in brackets; the app works either way)
- **Node version.** The HomeLane skill lists 25; 24.21 is installed here. [Build on 24 for the prototype.]
- **Altus floor-to-ceiling wardrobes.** Aluminium hinged or sliding (Type A), or Armadio-class (Type B)? [B, flagged.]
- **Woodwork value for the ₹15L test.** [Modules + Accessories, after discount.]
- **Quote API.** Endpoint, auth and whether it returns version and created date. [Mock until shared.]
- **Holidays and festival blackouts by city.** [Not in v1; Sundays only.]

---

## 8. What the build changed (29 Sep 2026)
- **Booking to move-in is about 95 days for Type A and 105 for Type B** (superseded on 14 Oct 2026, see §9). That breaks down as:
  - 29-day design phase
  - T&C window (45 or 55 days)
  - QC, snags and handover: 11 site days
  - 7-day buffer

  This is longer than the real 55-day order, which ran 76 days from booking to handover, because the T&C window is longer than the template's All-Set-Go-to-installation time (36 days). The Assumptions screen has a "Plan against: operational" switch that drops the window and plans on task durations only.
- **Delivery counts transit in calendar days, but material only arrives on a site work day.** No Sunday deliveries.
- **Fitted "Wall Panelling" is Type B, flagged for review.** In the sample it is E3 backing ply for Type B wall cladding. The T&C also lists "Ceiling & Wall Panels" under Type C.
- **The Altus rule matches the Floor-to-Ceiling subcategory or the word "Altus" only.** It no longer matches descriptive text such as "applicable for floor to ceiling wardrobes".
- **Parser: some accessories are printed without their own price.** Their price is inside the parent module. A priced row with module columns is always a new module.
- **pdfjs-dist 6 instead of 5,** because of a JavaScript-execution advisory on 5 when opening untrusted PDFs.
- **The app's preview launcher can't read `~/Downloads`** (a macOS privacy block). Run `npm run dev` from a terminal instead.
- **Still open:**
  - Node 25: built on 24.21.
  - Altus: defaulting to B.
  - The woodwork basis for the ₹15L rule: after discount.
  - The quote API.
  - What the 45 days counts up to: installation done.


---

## 9. The programme from the work mix (14 Oct 2026)

PD shared Homevista's 5-50 Design SOP and the move-in governance doc, asked what in the rule engine should change, and said where they looked illogical. Then PD asked for a rule engine that works out the programme from the work, not the project value. What was built:

- **The programme is 45, 55 or 75 days from All-Set-Go to handover.** It is the smallest that covers the work in sequence plus the risk of the work mix. 75 is the most any order is promised. Work that needs more is an exception with its own estimate (PD).
- **Price is not an input.** The inputs are the trades in the quote, the outside crews on site (counted by team, with a day for each hand-off from one crew to another), custom work (made in a factory, or built on site) and an allowance for snag orders. A purely modular home gets 45 days at any value; custom work and many crews lengthen it (PD).
- **The quote's T&C tier stays, beside the programme.** It is counted to installation done, as the T&C does. The plan says whether the work mix is likely to keep it (covered, at risk, will miss, no guarantee) and what the possible delay costs at ₹1,000 a day. The customer page shows a guarantee only where the work is expected to keep it.
- **The programme ends at handover,** as in the SOP. QC and handover take a day each (PD), and handover is planned 3 days before move-in (PD). Installation takes a week at most from material at site, with services alongside, and a replacement part adds 7 days at most (PD, 15 Oct 2026). The dispatch is timed so the work at site runs straight to handover, so the risk days sit before dispatch, where a late factory or crew uses them; once the furniture has left, nothing holds the work back.
- **Three journeys** (PD): before booking (book by), booking to All-Set-Go (design), All-Set-Go to handover (the programme). Each re-anchors on the actual date before it. Once All-Set-Go is done the programme is committed, and the plan shows the forecast slip against it.
- **Design time follows effort:** rooms with fitted furniture and bespoke trades, inside the SOP's 5 to 40 days.
- **Site facts:** a keys-in-hand date, and whether we may measure before it, instead of the SOP's nine scenarios.
- **Where the SOP was not followed.** Measurement keeps the OMS template's 5 site days; the SOP's 2 days assumes the keys are in hand. The SOP's value bands for design time, its mid-point commitment and its thresholds that jump are not used.
- **What is assumed** (all labelled): 1.5 days of risk for each outside crew, 5 for custom items made off-site, 3 for custom built on site, a 35% chance of a snag order that takes 8 days, 1 site day for a hand-off, and which crews each kind of work needs. The crew number is set so the two Type B sample homes come out at 55 days, as their T&C says. These need a project manager's review and, later, Roster's planned-against-actual.
- **Still open:** "Artifi" read as R2P; "movement before handover" read as handover 3 days before move-in; "additional orders" read as a re-made part for a snag; which crews can overlap.
- **Roster is unchanged at its edges:** `makePlan`'s inputs, every task id Roster maps, `planToRoster` and `withContext`. The output only grows (`programme`, `journeys`, `team` on tasks). Roster's customer app bundles the planner, so it needs `npm run bundles` in `oms-console` to pick this up.
