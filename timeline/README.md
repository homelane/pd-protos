# Timeline Alterego

Part of [Protos](../README.md).

Product documents: [docs/product/](docs/product/) holds the one-pager (with the business case), the PRD with epics and stories, the data model, every test and agent eval, and the commits.

Give it a customer's move-in date and one of their quotes. It works back to the date each step has to happen by, from booking to handover, and says whether the date can be met from today. If it can't, it gives the earliest date that can be met and what is pushing it out.

- **Plan:** [PLAN.md](PLAN.md). Decisions, sources and open questions.
- **Stack:** React 18.2 (Vite) + Node (Fastify 5). Everything runs locally, and there is no database.

## Run it

```bash
npm run setup      # once: installs server and web, parses the sample PDFs into the mock backend
npm run dev        # API on :5190, app on http://localhost:5191
npm test           # parser golden set, classifier, scheduler and API tests
npm start          # builds the web app and serves everything from :5190
```

`setup` reads the four sample quotes from `~/Downloads/Homelane Quote Samples`. To use another folder, run `npm --prefix server run seed -- <folder>`.

## What you can do

| Screen | For | What it shows |
|---|---|---|
| Customers | everyone | Look up by customer ID (the ID on the quote, e.g. `Ben-T-3020000099`), name or property. You can also upload a quote PDF. |
| Customer | designer | The move-in date on file and the quote versions, each with its tier and book-by date. Tick 2 or 3 to compare them (only until All-Set-Go). |
| Plan | designer, planner | The verdict, plus tabs for dates to hit, the programme, what sets the date, scope review, payments, customer to-dos and a Gantt. A panel for site facts (keys in hand, whether we may measure before) and what-ifs (a snag order). |
| Compare | designer | Options side by side: tier, programme, book-by, All-Set-Go-by, material at site, handover, earliest move-in, and what would pull each in. |
| Customer timeline | customer | A printable page in plain words, with no trade names and no internal steps. |
| Assumptions | ops | Every duration, labelled Quote T&C / OMS template / SOP / Assumed. Editable. |
| Saved plans | planner | Plans kept with their scope changes. Re-run them as today moves. |

The role switch in the header (Designer / Planner / Customer) changes the default view. "Plan as of" moves "today" for demos.

## How it works

```
quote source ──► normalised Quote ──► classifier ──► scheduler ──► views
(mock backend      rooms, items,       tier A/B/C     task network,
 or PDF upload)    totals, payments    + reason       backward + forward pass
```

1. **Quote source** (`server/src/sources/`). The one place that knows where quotes come from. Today that's a mock backend (`data/seed/quotes` + `data/mock-oms.json`) plus uploads held in memory. Replace it with the SpaceCraft quote API and the OMS; nothing else changes.
2. **Parser** (`server/src/parse/`). Deterministic. It recovers rows from font size, weight and x position, with each item anchored on its ₹ price. It checks every room against the printed room total, and all 42 rooms in the four samples reconcile.
3. **Classifier** (`server/src/classify/`, rules in `data/rulebook.json`). Each line gets the delivery tier from the quote's own T&C, with the reason:
   - Type A: 45 days.
   - Type B: 45 + 10 days.
   - Type C: estimated timeline.

   The quote takes the highest tier among its lines. Woodwork over ₹15L moves it to B. The classifier also says which crew does each line and, for custom work, whether it is made in a factory (a partition) or built on site (panelling); scope review can change that per line.
4. **Scheduler** (`server/src/schedule/`):
   - It builds a task network: the OMS design template (its length set by how much there is to design), the factory, bought-in items, site services in SITE_RULES order, installation, QC and handover. Each step has its crew, and a day is added where one crew follows another.
   - The backward pass from move-in gives latest-by dates. The forward pass from today (and from OMS actual dates) gives the earliest dates.
   - **The programme** (`programme.js`, `workmix.js`) is how long All-Set-Go to handover needs: the work in sequence plus the risk of this work mix (outside crews to coordinate, custom vendors, snag orders), rounded up to 45, 55 or 75 days. Handover is never promised sooner. Price is not an input. More than 75 days is an exception that needs its own estimate. The quote's T&C tier is shown beside it, with whether the work mix is likely to keep it.
   - Three journeys: before booking (book by), booking to All-Set-Go (design), All-Set-Go to handover (the programme, committed once All-Set-Go is done).
   - Site work skips Sundays.
   - "Drivers" re-run the plan with each tier-raising item removed, so each driver has a number of days attached; the programme's "what would shorten it" does the same for each outside crew.

## Where the numbers come from

| Label | Meaning |
|---|---|
| **Quote T&C** | The 45 / 55-day windows, the ₹15L rule, the payment stages and %, the ₹1,000-a-day penalty. |
| **OMS template** | Design-phase offsets and the production sequence, from `OMS Alterego` (matched to one real 55-day order). |
| **SOP** | Homevista's 5-50 Design SOP: the 45 / 55 / 75-day programmes, the design time range, dispatch 25 days after All-Set-Go, QC and handover the day after installation. |
| **Assumed** | Production extras, vendor lead times, service durations, installation per room, the crew, custom-work and snag-order risk, the 3-day move-in buffer. None of these are in any HomeLane data yet; ops should replace them in the Assumptions screen. |

## Roster link (added 9 Oct 2026)

Timeline also reads from and writes to Roster's sandbox ledger in `../OMS Alterego/oms-console/server` (start it with `npm run sandbox` there). Since 10 Oct 2026 this is the default; before that it used the dev ledger on 5180.

- **Reads** (`server/src/sources/roster.js`): customers, quotes SpaceCraft published to Roster, actual task dates, booking, and the adopted context (`GET /api/quotes`, `/api/orders/:id?full=1`, `/api/quotes/:uuid`, `/api/context`). Cached 5 s and merged over the mock backend. Roster dates are mapped by `server/src/roster/map.js`; context float is applied by `server/src/roster/context.js`.
- **Writes:** "Publish to Roster" on the Plan screen calls `POST /api/roster/publish`, which posts a `plan.set` event (only for a Roster home that has booked).
- **Roster's day:** a Roster home is planned as of the sandbox's day (read from `/api/health`), the same day publishing uses, so the screen and the plan of record agree. "Plan as of" still overrides it. Quotes from the mock backend or uploads plan from the real date.
- **Setting:** `ROSTER_LEDGER` (default `http://127.0.0.1:5280`). Set it to `http://127.0.0.1:5180` for the dev ledger, or `off` to use only the mock backend.
- **If something other than the ledger holds the port,** Timeline gets HTML instead of Roster and quietly falls back to the mock backend.
- **OMS imports Timeline's code:** `OMS Alterego/oms-console/server/scripts/showcase.js` imports `server/src/schedule/plan.js`, `src/roster/map.js`, `src/roster/context.js`, `data/rulebook.json` and `data/assumptions.default.json`. Don't move or rename them.
- **Roster's customer app bundles the same planner** (since 13 Oct 2026, `oms-console/scripts/timeline-planner.mjs`): before a home's plan is published, every step to come gets Timeline's estimate and the date the customer's move-in needs it by, with the default assumptions. Rebuild Roster's pages (`npm run bundles` in `oms-console`) after the scheduler or `assumptions.default.json` changes.

## Notes

- The sample quotes contain real customer and staff names. The mock backend strips phone numbers and emails. Keep this folder local.
- `data/plans.json` (saved plans) and `data/assumptions.local.json` (edited assumptions) are created on first use.
- The app's preview launcher can't read `~/Downloads` (a macOS privacy block), so start `npm run dev` from a terminal and open http://localhost:5191. `npm run up` in `Protos/` also starts it, with the other shared apps.
- If 5190 or 5191 is already taken, `npm run dev` says so and stops. Usually that means Timeline is already running; open http://localhost:5191.
- The API logs warnings and errors only. `LOG_LEVEL=info npm run dev` brings back one line per request.
