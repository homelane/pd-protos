# CRO Experiments: PRD

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Version scope: `CRO Experiments/ai-cro/`. Spec: [SPEC.html](../../SPEC.html).

## 1. Summary
Research and a clickable homepage concept on AI-led conversion for homelane.com, built over two days (27 and 28 Aug 2026) and dormant since. The homepage's scripted chat asks four or five questions, shows a priced range with what is not included, then invites the visitor to a named studio and shows the brief the sales caller would get. Its ideas went on in the AEO website from 9 Oct 2026.

## 2. Goals and non-goals
**Goals**
- Give a visitor a real range before asking for contact details.
- Make the studio visit, not the lead, the conversion.
- Every number from the rate card, computed in the browser; no model does arithmetic.
- Show what is not in the number next to the number.

**Non-goals**
- Model calls, real prices, real studios.
- Sending a lead anywhere.
- A live test against the current site.

## 3. Users and personas
| Persona | Need |
|---|---|
| PD | The research and rationale, to decide what to build next |
| Website visitor (simulated) | A believable range fast, then an easy next step |
| Sales caller (simulated) | Enough context that the first call does not re-ask anything |

## 4. Scope
**In:** the research brief and its eight candidates; one homepage concept with a chat estimator; the design rationale.
**Out:** model calls, real prices and studios, sending a lead, live tests, the other candidates including the post-lead qualifier.

## 5. Epics and stories

### Epic E1: Research
Goal: map where AI moves conversion and pick what to build first.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E1.S1 | As PD, I want a brief on the three conversion surfaces, so that I can see where AI changes conversion. | Six patterns with evidence rated; why AI breaks A/B testing; sources; vendor lift figures flagged as self-reported | Built | 2026-08-27 | `ai-cro/brief.html` |
| E1.S2 | As PD, I want prototype candidates scored, so that I build the right one first. | Eight candidates, each with effort, learning value and the metric it must move; two picked (a recommendation, not PD's decision) | Built | 2026-08-27 | `ai-cro/brief.html` |
| E1.S3 | As a designer on the first call, I want a short chat after the form to build my brief, so that I start informed. | A post-lead qualifier exists and writes a designer brief | Planned | 2026-08-27 | `ai-cro/brief.html` |

### Epic E2: Chat estimator homepage
Goal: answer the price question first and earn the studio visit.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E2.S1 | As a visitor, I want to start with my timeline or the cost, by chip or typed text, so that I answer what I came with. | Two doors; typed text read for BHK, city, scope, budget words or amounts and possession; work log names real steps; four-step meter (tests 11, 12) | Built | 2026-08-28 | `ai-cro/homepage.html` `parse()`, `bot()` |
| E2.S2 | As a visitor, I want a ballpark with its band and what is not included, so that I trust the number. | Band is 18% less 3 points per known fact, never under 5% (test 8); line-by-line breakdown; "Not in this number" block; assumed values marked | Built | 2026-08-28 | `drawPanel()`, `est()` |
| E2.S3 | As a visitor, I want to book a studio visit or start online, so that I can take the next step. | Nearest studio shown; name and 10-digit mobile required (bad phone refused, test 14); preferred day; WhatsApp on by default; nothing sent | Built | 2026-08-28 | `invite()`, `capture()`, `booked()` |
| E2.S4 | As a sales caller, I want a cue card, so that I don't re-ask what the visitor already said. | Goal of the call, the home, the number shown, the read on them, how to open, what not to do; shown to the visitor too | Built | 2026-08-28 | `cueCard()` |
| E2.S5 | As a visitor, I want the page below to follow where I am, so that it answers my next doubt. | Five sections, six stage orders, every stage orders all five once; header button follows the stage (test 13) | Built | 2026-08-28 | `ORD`, `sync()` |

**Dropped**
| ID | Story | Reason |
|---|---|---|
| E2.D1 | Own-home price before any phone number (since 2026-10-09) | Still works here; replaced in the AEO website, where real own-home values come only after a phone number (PD, 9 Oct 2026) |

### Epic E3: Design rationale
Goal: record why the homepage is built this way.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E3.S1 | As PD, I want the design rationale written down, so that the choices can be tested. | Studio visit named as the conversion; research constraints rated by strength; each change with the metric that would prove it | Built | 2026-08-28 | `ai-cro/architecture.html` |

### Epic E4: Data
Goal: numbers and places the estimator uses.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E4.S1 | As PD, I want a rate card with size and city factors, so that the estimate moves with the home. | 8 items at 4 levels rising; per-bed items scale with bedrooms; scale items with size; Bengaluru 1.00 base (tests 6, 7). Partial: placeholder, not HomeLane pricing | Partial | 2026-08-28 | `RATES`, `SIZE`, `CITY` |
| E4.S2 | As a visitor, I want my nearest studio and a named caller, so that I recognise the call. | Every city choice has a studio and a named person (test 15). Partial: all invented, staff names included | Partial | 2026-08-28 | `STUDIO` |

### Epic E5: Measurement
Goal: prove the concept moves studio visits.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E5.S1 | As PD, I want the homepage tested as one concept arm against today's page, so that I know if it lifts studio visits. | Studio-visit bookings per 1,000 sessions compared; needs funnel data, real rates and real studios first | Planned | 2026-08-28 | `ai-cro/architecture.html` |

## 6. Workflows
**A visitor uses the chat estimator** (all in page memory):
1. The visitor picks "When is your home ready?" or "What will it cost?", or types a BHK, city and possession month.
2. The timeline door answers with arithmetic first (about 45 days to build, two to three weeks to design), then asks the home, city, scope and budget. "No idea yet" becomes a self-description from Sensible to Fully specified. The cost door asks the timeline just before the number.
3. A work log names its steps, then shows the range against the full range for that BHK. The panel fills in and the sections below reorder.
4. The visitor can ask what is not included and what would change the number, then taps See it in person.
5. The assistant names the limit of a range, shows the nearest studio (about 90 minutes, free) and offers Book a visit or start online.
6. The visitor gives a name, a 10-digit mobile and a preferred day; WhatsApp is on by default, email optional. Nothing is sent.
7. A booked card names a caller (invented) and shows the sales cue card.

**From research to build order:** brief (27 Aug) to eight candidates scored (27 Aug) to the estimator as a homepage (28 Aug) to the rationale (28 Aug) to ideas carried into the AEO website (9 Oct).

## 7. Data
All data is constants in `ai-cro/homepage.html` plus the visitor's state in page memory. Nothing is stored or read from disk or network. See [ER.md](ER.md).

## 8. Non-functional requirements
- **Privacy:** whatever a visitor types stays in page memory and goes on reload. No fetch, XHR, beacon, socket, storage, cookie or form action (test 2).
- **Outside hosts:** Google Fonts only; fonts fall back to the system font offline (test 3).
- **No Claude, no cost:** the chat is scripted.
- **No real data:** the rate card is a placeholder and the studios and names are invented; both must be replaced before anyone outside sees it.

## 9. Dependencies and interfaces
- No runtime links. Open the files in Chrome; no build, no server, no port.
- The test suite imports `tools/release/chrome.mjs` from Protos to run headless Chrome.
- `tools/doctor.mjs` checks the Protos index lists this folder.
- The AEO website took its ideas by hand ([AEO Web Alterego PLAN.md](../../../AEO%20Web%20Alterego/PLAN.md)).

## 10. Quality
- [TESTS.md](TESTS.md): 15 tests in `test/cro.test.mjs`, no Claude, no network. Static checks on all three pages (files exist, nothing sent, links resolve, placeholders flagged), then the homepage in headless Chrome on a temp copy: rate card, city factor, band, scope, rupee format, text parsing, stage reordering, phone check, studios.
- Run by `npm test` here and by `npm run test:all` in Protos.
- [EVALS.md](EVALS.md): none; there is no agent.
- Release gate: a change here maps to the `docs` kind only; no journey gate covers it, as nothing depends on it.

## 11. Open questions and risks
- Revive this folder, or keep it as the record behind the AEO website? PD's call.
- Is the post-lead qualifier still worth building, perhaps inside the AEO website's assistant? PD's call.
- A live test needs funnel data, real rates and a legal look at the promises; parked as team steps.
- **Rationale vs code:** the rationale describes per-item finish controls and city comparables; the homepage has neither. It says the band narrows from ±20%; the code starts at ±18% (`BASE=0.18`), and since the range shows only once all five facts are known, the visitor always sees ±5%. It says the cost door asks the timeline after the number; the code asks it before.
- The page shows a real public hotline number beside invented caller names; that mix could mislead in a demo.
- `ai-cro/hl-logo.svg` is unused.
- The brief's asks (funnel drop-off, a rate card, web or mobile split) have no recorded answer.
