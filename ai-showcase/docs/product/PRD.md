# AI Showcase: PRD

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Version scope: `AI Showcase Alterego/` (one version). Spec: [SPEC.html](../../SPEC.html).

## 1. Summary

The AI Showcase prototype shows AI that does the work, not AI that advises (PD, 17 Oct 2026). As of 15 Nov 2026 it has four showcases on 127.0.0.1:5250: the family's concierge, the studio copilot, photo checks and society pre-design. Each showcase hands its work to another prototype: the concierge's snags and the photo checks land on journey 10 (`Ben-T-3020000010`) in the Homebook sandbox, and SpaceCraft's design engine designs the copilot's brief and the society's unit types. Claude Opus 5.5 is the one outside service. On 15 Nov 2026 PD removed Film your kitchen and the society's link into SpaceCraft v5, with v5's customer interface.

## 2. Goals and non-goals

**Goals**
- Put AI on screen doing real steps of a home's journey, end to end, on synthetic families and HomeLane's real catalogue.
- Hand every result to the prototype that owns it (Homebook or SpaceCraft), so the work lands somewhere.
- Delight first (PD, 17 Oct 2026: prototypes for vision).
- Reach nothing outside this machine except Claude's API.

**Non-goals**
- Real WhatsApp, real speech, real customers.
- Writing to any home but journey 10, or to any app but Homebook.
- Measuring business outcomes; security hardening beyond the outbound guard and browser lock.
- Showing builders' brochure plans.

## 3. Users and personas

| Persona | What they need |
|---|---|
| PD (presenter) | A demo that runs in minutes, works without a key for everything but the AI step, and resets cleanly afterwards |
| The organisation (sales, design, project managers, leadership) | To see AI do the work in their own part of the journey, and where it lands |

## 4. Scope

**In:** four showcases with their AI steps; journey 10's record and studio transcript, copied once; SpaceCraft's catalogue reader and design engine run in place; writes to journey 10 in the sandbox; the outbound guard and browser lock.

**Out, for now:** real channels and customers; any other home or app; the kitchen-from-a-video demo and v5 hand-offs (dropped 15 Nov 2026).

## 5. Epics and stories

Status and dates come from SPEC.html's tracker (13 rows: 9 built, 1 partial, 3 dropped), checked against the code on 15 Nov 2026.

### Epic E1: The family's concierge

Goal: a family gets answers and a snag raised from the home's own record, on a WhatsApp-style phone.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E1.S1 | As a family, I want answers about my home on WhatsApp, in my language, so that I never chase anyone for a status. | Claude answers through eight tools (order status, updates, payments, design, team, price an addition, raise a snag, book a visit) from `seed/home.json`, seeing only what happened up to the chosen day; never invents a date, price or fact; prices an addition as indicative from the catalogue; replies in Kannada, Hindi, Tamil or another language when written in it; up to 6 tool turns a message. Eval `showcase-concierge` | Built | 2026-10-17 | `src/concierge.mjs`, `public/concierge.js` |
| E1.S2 | As a project manager, I want the family's snag and photo in Homebook, so that I see it without anyone typing it in. | `snag.raised` on journey 10 from the customer, with the photo stored as a file; the snag shows its number and links to Homebook, InsitePro and the family's app; if Homebook is off the snag stays in the chat and the page says so. Test 6 | Built | 2026-10-17 | `src/homebook.mjs`, `src/concierge.mjs` |

### Epic E2: Studio copilot

Goal: a studio visit becomes a brief, a follow-up and a priced first design.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E2.S1 | As a sales champ or designer, I want a copilot that keeps the brief and catches promises during a visit, so that nothing said is lost. | The synthetic visit (`seed/studio-visit.txt`) played line by line; every ten lines Claude returns the brief (household, budget, timeline, must-haves, avoid, likes, worries), looks to show from the catalogue list only and never white first, promises (who, what, by when), at most three next questions, the room's mood; at wrap-up the follow-up WhatsApp, the designer's handover and the record entries | Built | 2026-10-17 | `src/copilot.mjs`, `public/copilot.js` |
| E2.S2 | As a designer, I want SpaceCraft to design the family's home from the visit's brief, so that I start from a priced first draft. | The brief in `aicore.brief.v1` with how the family decides; SpaceCraft's design engine designs the Type B3 plan against their budget in a child process; must-haves in it; one design at a time. Test 7 | Built | 2026-10-17 | `src/copilot.mjs`, `src/sc-engine.mjs`, `scripts/design-brief.mjs` |

### Epic E3: Photo checks

Goal: a phone photo at dispatch or on site becomes a check against the design and work in Homebook.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E3.S1 | As a project manager, I want a photo checked against the room's units, so that I know what is missing, damaged or left. | Dispatch or site mode, a room from journey 10's design; Claude returns what it sees with counts and condition, a verdict, missing, damaged, progress (site only), what is left, the next step, confidence and a note for the family. Samples are HomeLane renders | Built | 2026-10-17 | `src/photos.mjs`, `public/photos.js` |
| E3.S2 | As a project manager, I want the photo and an item request for each problem in Homebook, so that replacements start at once. | `photos.uploaded` from InsitePro with the photo as a file; one `items.requested` (IR-n) per missing or damaged thing, up to 6; shown in the project manager's InsitePro | Built | 2026-10-17 | `src/homebook.mjs`, `public/photos.js` |

### Epic E4: Society pre-design

Goal: a society's unit types ready at three budgets before sales walks in.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E4.S1 | As a sales lead, I want every unit type of a society designed at three tiers with a pitch, so that the first visit opens with ready designs. | A made-up society, five unit types on SpaceCraft templates (never brochure plans), each at Essential, Comfort and Luxury: 15 designs with rooms, units and quote, drawn with their furniture; made by `npm run predesign` (about 2 minutes) into `seed/society.json`; Claude writes a headline, a WhatsApp message and a line per tier | Built | 2026-10-17 | `scripts/predesign-society.mjs`, `src/society.mjs`, `public/society.js` |

**Dropped**

| What | Why |
|---|---|
| Society types A, C and E open in SpaceCraft v5's public home flow | Removed 15 Nov 2026 with v5's customer interface (PD); B and D were never v5 starter homes |

### Epic E5: Home page and links

Goal: the presenter sees at a glance what is connected.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E5.S1 | As PD, I want the home page to show live whether Homebook is on and where journey 10 stands, so that I know before a demo. | `/api/links` reports Homebook up or down, its day, journey 10's stage, snags, item requests and project manager, and whether SpaceCraft's catalogue loads | Built | 2026-10-17 | `public/index.js`, `src/server.mjs` |

### Epic E6: One door out

Goal: nothing leaves the machine except Claude.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E6.S1 | As PD, I want an outbound guard, a browser lock, system fonts and localhost only, so that the showcase can reach nothing but Claude's API. | `fetch`, `http` and `https` refuse every host but `api.anthropic.com` and this machine; Homebook must be on this machine or the server refuses to start; every page and answer carries a Content-Security-Policy; no inline scripts; binds 127.0.0.1. Tests 1, 2, 3 and 6 | Built | 2026-10-17 | `src/egress.mjs`, `test/showcase.test.mjs` |

### Epic E7: Live AI

Goal: every AI step runs live on a valid key.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E7.S1 | As PD, I want every AI step running live, so that the demo is real. | Key from `ANTHROPIC_API_KEY` or `~/.protos/claude.env`; without it each AI step says where the key goes (test 5) and the rest plays; a refused key or rate limit gives a plain message. Waits for PD's key; prompts not yet tuned on real videos and photos | Partial | 2026-10-17 | `src/claude.mjs` |

### Dropped on 15 Nov 2026

PD removed these with SpaceCraft v5's customer interface. They are in git history (commit `8051f7f`).

| What | Was | Why |
|---|---|---|
| Film your kitchen | Frames from a phone video or photos read by Claude into a measured room (size, doors, windows, points, confidence), every kitchen that fits designed and priced on v5's engine, looks switched and re-priced, or the size typed (`src/kitchen.mjs`, `public/kitchen.js`) | Went with v5's customer interface (PD, 15 Nov 2026) |
| Kitchen hand-off to SpaceCraft v5 | The measured room opened in v5's kitchen widget in the chosen look, with layouts, 3D and chat, under the showcase's browser lock (`src/v5.mjs`) | Same |
| Society units in v5's public home flow | Types A, C and E opened as a buyer would see them (`public/v5-start.js`) | Same |

## 6. Workflows

**Before any demo:** put the key in `~/.protos/claude.env` and restart; start the sandbox (`npm run up -- sandbox` in Protos); `npm run journey -- save before-showcase`.

1. **Concierge to Homebook.** Chat on Homebook's day (after the family moved in); tap the wardrobe photo. Claude reads it, says what is wrong, raises the snag and says who comes and when. The snag shows "In Homebook" with its number and links to Homebook, InsitePro and the family's app.
2. **Studio copilot to SpaceCraft.** Press Play. Every ten lines the panel updates. Press Wrap up: the follow-up WhatsApp, the designer's handover, then SpaceCraft's first draft of the family's whole home against their budget.
3. **Photo checks to Homebook.** Choose site or dispatch and a room, tap a sample or take a photo, Check it, then Send to Homebook: the photo on the home's record, an item request for each missing or damaged thing in InsitePro.
4. **Society pre-design.** Pick a unit type, show its three designs, Write the pitch.

**After the demo:** `npm run journey -- reset 10 --to before-showcase` takes back what the demo wrote to journey 10.

## 7. Data

The showcase keeps no database. It reads three seed files (journey 10's home, the studio transcript, the society's designs), four sample renders, the catalogue through SpaceCraft v5's reader and SpaceCraft's engine; it keeps concierge sessions in memory; and it writes events and photos to journey 10 in Homebook. Full model: [ER.md](ER.md).

## 8. Non-functional requirements

- **Only Claude goes out** (PD, 17 Oct 2026): `src/egress.mjs` loaded first; Homebook only on this machine (`SHOWCASE_HOMEBOOK`, default `http://127.0.0.1:5280`), refused at start otherwise.
- **Browser lock:** a Content-Security-Policy on every page and answer; system fonts; no CDNs; no inline scripts.
- **Localhost only:** binds 127.0.0.1:5250 (`SHOWCASE_PORT`).
- **Key:** `~/.protos/claude.env`, shared with another prototype, outside every project; never printed.
- **Cost:** no dollar cap in the app; the concierge's loop is bounded at 6 turns a message (12 by default in `src/claude.mjs`); structured answers at 8,000 tokens. The `showcase-concierge` eval is capped at $1.
- **Synthetic, nameless data:** journey 10 is a synthetic family; people in the seeds are a role and an initial.
- **Customers never pick finishes by name;** no white look offered first (PD, 15 Oct 2026; test 4).
- **Writes only journey 10;** save and reset a journey point around every demo that writes.
- **Request size:** uploads above 25 MB are refused.
- **Offline:** without a key, the society, the concierge's timeline and the copilot's playback still show; without Homebook, the pages say so and the snag stays in the chat.

## 9. Dependencies and interfaces

| With | Direction | What | How |
|---|---|---|---|
| SpaceCraft v5 server code | In | The catalogue and its looks | Imports `SpaceCraft Alterego/prototype-5/server/catalogue.mjs` (`src/catalogue.mjs`); v5 need not be running |
| SpaceCraft design engine | In | The copilot's first design; the society's 15 designs | `SpaceCraft Alterego/engine/index.mjs` in a child process (`scripts/design-brief.mjs`) and in `npm run predesign`; reads `prototype-3/data/hl_catalogue.js` for look names |
| Homebook sandbox (:5280) | In | Journey 10's stage, snags, item requests, project manager | `GET /api/health`, `/api/orders/Ben-T-3020000010?full=1` |
| Homebook sandbox | Out | `snag.raised`, `photos.uploaded`, `items.requested`, photos | `POST /api/events`, `POST /api/files` |
| OMS fixtures, SpaceCraft renders | In, once | Journey 10's designs and studio transcript; four renders | `npm run seed` (`scripts/build-seed.mjs`) into `seed/` and `public/samples/` |
| Claude API | Out | Every AI step | `@anthropic-ai/sdk`, `claude-opus-5-5` (`SHOWCASE_MODEL`) |

## 10. Quality

- **Tests:** 7 offline tests in `test/showcase.test.mjs` ([TESTS.md](TESTS.md)): the outbound guard, no outside address in any page, the browser lock on every answer, the catalogue with no white look first, the seeds and the key message, Homebook only on this machine and reported when down, the copilot's brief designed by SpaceCraft.
- **Agent eval:** `showcase-concierge` ($1 cap), on journey 10's record with Homebook pointed at a closed port so nothing is written ([EVALS.md](EVALS.md)).
- **Release gate:** check `showcase` runs `npm test`; it is in the quick tier (the commit hook runs it), and SpaceCraft v3 and v5 changes reach it.

## 11. Open questions and risks

- **Live AI not proven.** The AI steps wait for a working key and have not been tuned on real phone photos or visits.
- **Shared sandbox.** A demo writes to journey 10; forgetting the save and reset leaves showcase snags and item requests behind.
- **Depends on v5's server code** for the catalogue, though v5's customer interface is gone; a change to `prototype-5/server/catalogue.mjs` reaches the showcase.
- **No app spend cap.**
- **SPEC vs code:**
  - The SPEC's header still says "Updated 17 Oct 2026" (its meta says 15 Nov), and its at-a-glance still lists "Designs a kitchen from a phone video" and SpaceCraft v5 among the three prototypes it hands work to; the kitchen is gone and v5 is now only read for the catalogue.
  - SPEC says "8/8 tests passing"; the test file has 7.
  - SPEC's copilot design row says "About 2 seconds"; `src/sc-engine.mjs` says about 15 seconds and the README's test note about 4 seconds.
- **README:** the README is current on the four showcases and records the 15 Nov 2026 removal; no stale description of Film your kitchen was found there. It was not edited.
