# The test set: four journeys, known by customer ID

Four synthetic customer journeys, written to Roster's ledger by the apps that own each fact. They carry no
names and no projects: the customer ID is how a test home is known, and the `Ben-T-30200000NN` series is
kept for the test set. Between them they cover the whole flow, and they differ where it matters: home
size, tier and cost. The list lives in `src/data/testset.js`.

| Customer ID | Journey | Home | Tier | Where it stands on 12 Sep 2026 | What it shows |
|---|---|---|---|---|---|
| Ben-T-3020000001 | From the website to handover | 2 BHK, 1,180 sq ft | Comfort | Starts on the website | The whole flow, played live in the sandbox |
| Ben-T-3020000002 | Two options for an open kitchen | 3 BHK with an open kitchen, 1,620 sq ft | Comfort | Designing, not booked; quote v1 about ₹…, v2 about ₹… ex GST | SpaceCraft's open‑kitchen home: Option A in white, Option B in walnut; the locked quotation sent from SpaceCraft; quotes against a move‑in date; a wardrobe sized in SKU Creator |
| Ben-T-3020000003 | A large order in production | 3 BHK, 2,037 sq ft | Luxury | In production; about ₹… ex GST | Gola kitchen, glass and sliding shutters, three site services; Control Tower moved the slot |
| Ben-T-3020000004 | A small home at site | 1 BHK, 640 sq ft | Essential | Installing; about ₹… ex GST | A short delivery raised from site; thin margin on small modules; handover |

SpaceCraft's demo customers menon, mehta, kapoor and rahul stand for journeys 1 to 4
(`SpaceCraft Alterego/prototype-3/data/roster_ids.js`). SpaceCraft opens a home by ID only: type the customer ID
on its start screen, with or without the ledger running, and the home opens on its own floor plan: journey 1 on a 2 BHK of 1,180 sq ft,
journey 2 on the open‑kitchen 3 BHK (its SpaceCraft home is also TMP-OPEN-KITCHEN: both IDs open it), journey 3 on
Lakeside 3 BHK, journey 4 on a 1 BHK of 640 sq ft (`ROSTER_PLANS` in the same file). Journey 2's quotes v1 and v2 are
that home's Options A and B as SpaceCraft prices them (`server/scripts/fixtures/ben-t-3020000002.spacecraft.json`). Their
designs are real SpaceCraft SKUs, their plans are Timeline's own, and each order value is the booked
SpaceCraft quote ex GST.

## The sandbox: the story on several screens

The sandbox is the same apps on the test journeys alone, on their own ledger (port 5280, store in
`server/data/sandbox`), with a clock that moves and save points that rewind. Journey 1 is not seeded there:
it starts live on the website.

```bash
cd "OMS Alterego/oms-console/server" && npm run sandbox
```

```bash
cd "OMS Alterego/oms-console/server" && npm run sandbox:baseline
```

The first command starts the sandbox ledger. The second seeds journeys 2 to 4, adopts context v1 and saves
the save point "baseline"; with `--reset` it starts again from the save point "empty". Then open the
launcher at http://127.0.0.1:5280/. It has the clock, save points, the six screens with "Open as" buttons,
the journeys with their next step and owner, the story panel for journey 1, and a live feed.

What works today, as the first piece:

- **The website writes to the sandbox.** Confirming a phone number on the website (any test number, code
  1234) creates the next free test home. The estimate the customer sees and the visit they book follow it
  as events. The website and every Roster screen work on the sandbox's day.
- **Every screen sees every action within a second.** The ledger pushes each event as it lands. Roster shows
  it in the "Just happened" strip, and the launcher's story panel ticks the step it was waiting for.
- **One clock.** "Next day" and "Next week" move Roster, InsitePro and the website together. The clock never
  goes backwards; save points do that.
- **Save points.** Save the whole sandbox under a name and restore it on every screen at once.
- Roster, InsitePro and the customer app are served by the sandbox ledger at `/roster`, `/insitepro` and
  `/customer`, and the Conversation Recorder at `/recorder`. Build them with `npm run bundles` in
  oms-console.
- **The customer app** (`/customer#/Ben-T-3020000003`, since 12 Oct 2026; rebuilt 13 Oct 2026) is the home on a
  phone, from the first question on the website to the keys, read from the same record through `customerView`.
  Five tabs and Files:
  - **Home:** the handover date and whether it holds (on schedule, slightly delayed, delayed), the step it is on,
    what is needed from the customer, the next three steps with their dates, the latest message, the next call,
    the design with its presentation, quote and plan, the latest site photos.
  - **Journey:** every step, done and to come, with a date. Against the plan of record (Timeline's `plan.set`):
    done on the day or N days after plan; to come, on schedule or N days behind. The handover is judged against
    the date the customer was told. Before the plan of record (a lead, or booked and not yet planned), every
    step to come still gets a date: Timeline's own planner, bundled into the page (`scripts/timeline-planner.mjs`,
    `src/model/outlook.js`), runs on the booked quote (else the newest; before any quote, a typical home of the
    website estimate's size) as of the sandbox's day with the dates already done. Each step shows its estimate
    and the date the customer's move-in needs it by; the handover shows on track, slightly behind or behind the
    date. The move-in date is Roster's `dateDriver` (else a date the customer gave in conversation), and the
    customer sets or changes it in the app (`set_date_driver`, already open to the customer), which Timeline
    also plans from. A "Today" marker, done phases folded, site photos under the step they belong to.
  - **Chat:** one thread with the assistant and the team. The assistant (`src/model/assistant.js`) answers at
    once from the customer's own record (dates, payments, design, files, photos, team) and never guesses:
    a change, a problem, a call, a reason not written down, or anything off the record goes to the community
    manager by name (with the PM or designer alongside). Its answers are `message` events from `assistant`
    on the ledger, with `cards` and `handoff`; a question passed on stays unanswered in Roster until a person
    replies (`unansweredHours`), and the assistant never counts as a touch. The team replies from Roster's
    Communication tab (`post_message`); on a laptop, the side panel stands in for it.
  - **Design:** the booked design (else the newest). It opens on SpaceCraft's 3D views of it, to swipe (the
    whole home, then each room the quotation shows; `render` files SpaceCraft sends with each version, else the
    plan). The presentation as swipeable slides, the quote as pages and the plan to zoom, all inside the app
    (PDF.js from cdnjs). Then the quote room by room as the customer reads it (`src/model/quoteview.js`, from
    the normalised quote SpaceCraft sends): a card a room with its 3D view when there is one, each thing in it
    as one line (the base units with the counter top, the wardrobe with its loft) with its size and its price
    all in, rooms with the same things as one card, and the total: the rooms, the design fee, all in with GST,
    the saving. What we heard and every version fold under it.
  - **Payments:** paid so far, the next payment (pay in test mode when a link is out), the schedule in plain
    words, the contract and receipts opened in the app.
  - **Files:** every document the customer holds, each opened in the app; photos by album.
  It shows the customer's own files only, never transcripts, BOMs, cut lists or packing lists. No red anywhere.
  The sandbox service derives `unansweredH` on `/api/orders` with the code it started with: restart it to pick
  up the assistant's hand-off rule there (the pages derive in the browser and have it already).

- **SpaceCraft and Timeline are on the sandbox too** (since 10 Oct 2026: their default ledger is :5280).
  SpaceCraft lists and opens the sandbox's homes and sends designs, quotes and BOMs to it; Timeline reads
  them and plans a Roster home as of the sandbox's day. "Plan as of" still overrides it.

Not yet on the sandbox: the Recorder (demo code 1234, like the website) stores nothing, and the customer
cannot pay. These are the next pieces in `../sandbox-plan/Roster-Sandbox-Plan.md`.

## The development ledger

```bash
cd "OMS Alterego/oms-console/server" && npm start                 # Roster's ledger, :5180
cd "OMS Alterego/oms-console/server" && node scripts/showcase.js  # once, on an empty store
cd "OMS Alterego/oms-console/preview" && python3 -m http.server 8767   # Roster and InsitePro
cd "SpaceCraft Alterego" && python3 serve-spacecraft.py           # SpaceCraft, :5199
cd "Timeline Alterego" && npm start                               # Timeline, :5190
```

Open http://localhost:8767/index.html (Roster), http://localhost:8767/insitepro.html (InsitePro),
http://localhost:5199/editor.html (SpaceCraft), http://localhost:5190 (Timeline). The development ledger
seeds all four journeys, with journey 1 as the website lead it starts as.

Since 10 Oct 2026 SpaceCraft and Timeline default to the sandbox (:5280). To point them at the development
ledger instead, start Timeline with `ROSTER_LEDGER=http://127.0.0.1:5180`, and set
`window.ROSTER_LEDGER = 'http://127.0.0.1:5180'` before SpaceCraft's scripts load.

**Without the ledger, Roster still works.** The test set ships inside every bundle as a snapshot
(`src/data/testset-snapshot.js`), with the adopted context file. When the ledger is not running, or on a
published link, Roster and InsitePro load the snapshot and say "Ledger not running · the test set as
bundled". The ids are the ledger's, so nothing is applied twice when it runs again. Refresh the snapshot
after changing the test set:

```bash
cd "OMS Alterego/oms-console/server" && node scripts/snapshot.js && cd .. && npm run bundles
```

To start over: stop the ledger, delete `server/data/pg` and `server/context`, start it, run the
showcase, then learn and adopt (below).

## Files kept with a home

The ledger keeps files: `POST /api/files` stores the bytes under their SHA-256 (in `server/data/sandbox/files`, or
beside any other store) and writes a `file.stored` event on the home, as the app that made the file; `GET
/api/files/:sha` serves them back. Roster's **Files** tab lists them with Open and Save, plays recordings and shows
plan drawings. A role that may not see money sees a quotation listed, not opened.

Ben-T-3020000002 has 15, each made by the app that owns it:

- **Recorder:** the first call, the design session and the alignment session, as short m4a excerpts with their
  transcripts. Voiced by the Mac from scripts that match what the ledger says was heard.
- **SpaceCraft:** for Options A and B, the design presentation (PDF), the plan with the design (PNG) and the
  quotation (PDF), Option B exactly as locked in v3 (₹…); its BOM and cut list (CSV, 57 units, 482 panels).
- **Timeline:** the customer timeline for a 1 Nov 2026 move-in (PDF): the earliest is 26 Dec.

They live in `server/scripts/fixtures/files/ben-t-3020000002` with a manifest; `node scripts/attach-files.js` puts
them on a ledger (the sandbox baseline does it), and running it again changes nothing.

**Every conversation has its whole transcript.** All 35 conversations on 02, 03 and 04 (first calls, design
sessions, alignments, measurements, masking, sign-offs, kick-offs, and every check-in call by the community or project
manager) are written in full, as long as the meeting ran (about 125 words a minute), and agree with what the ledger
heard: 21,700 words for 02, 65,000 for 03, 57,000 for 04. They live in `server/scripts/fixtures/files/<home>/transcripts`
as plain turns; `attach-files.js` matches each to its conversation on the ledger, heads it with when, where, how long and
who, times every turn through the meeting, and files it as the Recorder's (or InsitePro's, when a project manager was
there). There are no recordings: the transcript is the proof.

**The briefs name the styles, and SpaceCraft follows them.** The customer says yes or no to photos of SKU Creator's
kitchen, wardrobe and TV unit styles in the design session; the brief the Recorder takes from that transcript
(`customer.persona_updated` from the recorder) names them, and SpaceCraft's reveal paints the home in them
(`js/kitchen_styles.js`, a named style first). 02: an all-white kitchen, greige oak wardrobes with a mirror, a driftwood
grey kids' room, a whitewash wood TV wall (Option B in burnt umber with a honey oak panel). 03: soft greige with blonde
wood shelves and white marble, white glass wardrobes with a walnut band, a champagne and crimson-glass guest room, a
blonde oak TV wall. 04: a sky blue kitchen on black granite, greige wardrobes with smoked walnut drawers. 03 and 04's
designs carry those shades on every unit, so their BOM and cut list cut a sheet per shade.

**The cut is optimised for each home** (`src/data/optimise.js`). Its panels are grouped by board and shade (shades
cannot share a sheet), wood-grain fronts keep their grain, pieces longer than a sheet are cut in two and joined, and for
each group several nesting methods are tried on every stock size the board comes in (8 × 4, and 8 × 6 where stocked:
assumed), the last sheet from the smallest stock that holds it. Against the generic plan by shade: 02 uses 68 sheets for
85, 03 49 for 58, 04 13 for 15; the gross margin gains 1.8, 0.6 and 0.4 points from the boards alone. 04's locked
quotation from SpaceCraft (design v4, SpaceCraft's own panels) cuts to 29 sheets against 38 generic and the 33 SpaceCraft
counts. The Cut list tab shows it ("Cut for this home"), with advice where a few pieces buy a whole sheet, and the BOM,
the cut list (sheet, position, turned) and a cutting plan of every sheet are filed at ready to produce.

**Stand-in photos.** Photos taken at site (uploads and site visits) are filed as screenshots of our own R2P screens
(InsitePro's site view, Roster's delivery stage and production planning), each captioned as a stand-in, until real
photos are taken (`server/scripts/fixtures/stage-images`).

**The flow makes the rest.** When an event lands that a document follows from, the ledger makes it from what it
holds up to that event (`server/src/filemaker.js`) and keeps it like any other file, marked "made by the flow":

| When this lands | The file |
|---|---|
| A payment | Its receipt |
| The works contract signed | The contract: the chosen design's scope, the value, the payment schedule |
| A drawing set (first cut, final) | A placeholder sheet of the design's rooms and units |
| The BOM at ready to produce | The BOM and the cut list, from the design it names, the one whose quote was chosen; SpaceCraft's own cut list when its send carries one |
| Dispatch | The packing list, a box for every piece of the chosen design |
| Items raised from site (InsitePro) | The items sheet, with the delivery it came from |
| Photos uploaded (InsitePro) | Placeholder photos until real ones are taken |
| Installation QC, handover | The QC report, the handover certificate |

So Ben-T-3020000003 has 29 files and Ben-T-3020000004 54 (with its SpaceCraft send), by stage on the Files tab, and a home that runs the flow
again gets its own. Recordings, quotations and presentations stay with the Recorder and SpaceCraft.
`POST /api/files/make` makes what a home seeded before the file maker is missing; making again adds nothing.

## The cut list and the margin

Every designed home has a **Cut list and margin** tab. Each SpaceCraft module is broken into the panels
the factory cuts (sides, top, bottom, shelves, partitions, back, shutters, drawer fronts). The panels are
nested onto 2440 × 1220 sheets, material by material, with a 4 mm kerf and a 10 mm trim. Hardware is
what SpaceCraft states on each module, piece by piece. The tab shows:

- sheets by material, how much of each sheet is used, and the board cost;
- our cost line by line, from boards to install, against what the booked quote sells for, ex GST;
- gross margin for the home, for woodwork and for services;
- how much more discount the home can take and still earn the 38% we hold, and its floor price;
- every module's own margin, thinnest first, and the full cut list.

Sheet, hardware and labour rates are assumed (`src/data/rates.js`) until finance sets them. Services and
appliances are costed back from their price until vendor rates are on the ledger.

## Learning: the system gets better with every home

**Roster → Learning** reads every home on the ledger and writes a **context file**: numbers, lessons with
the homes that show them, and guidance the rules can read. A version is learnt by the system and adopted
by a person (Leadership), who chooses which rule changes to apply. A lesson that rests on one home is
offered, not applied, unless someone ticks it.

Once adopted:

- the **rules** propose with it: the production slot lead, vendors passed over for low ratings;
- every home that books gets the lessons that apply to it on its **trail** (`context.applied`): its
  sheets and yield, its headroom, modules under price review, the dispatch check;
- **Timeline** plans Roster homes with the float the file asks for, and says so on the plan;
- **Intelligence** answers with the file in front of it;
- the file is written to `server/context/ROSTER-CONTEXT.md`, one copy per version.

The baseline has context v1 adopted, with the two lessons that rest on several homes applied. The loft's
price‑review lesson rests on Roster's box‑model cut list, which overstates lofts; it becomes reliable when
home cut lists come from SKU Creator.

**Bring in a new home** and watch it work:

```bash
cd "OMS Alterego/oms-console/server" && node scripts/new-home.js --by "PD"
```

It takes the next free test ID, plays the home through the website, Salesforce, the Recorder, two
SpaceCraft designs and a booking, has Timeline plan it with the adopted float, prints what the context
applied on its trail, then learns the next version with the new home in. That version waits on the Learning
page for a person to adopt it. `--all` applies every offered rule change when no version is adopted yet.

If a home's trail ever shows lessons that its version did not apply, `POST /api/context/recheck` appends a
correction that names the wrong entry. Nothing is edited; the latest entry stands.

## The demo, in order

1. **Roster → Flow** (as Leadership). Four homes, twelve apps, a count in each cell. Click a count to open
   that home's trail on that app.
2. **Ben-T-3020000004 → Trail.** From the website estimate to the PM raising two panel‑level items from site.
3. **Ben-T-3020000004 → Cut list and margin.** Sheets by material, cost against the quote, margin,
   headroom, and the modules that lose money.
4. **SpaceCraft:** open Ben-T-3020000002 by its ID. Its quotation v3 (Option B) is locked: **Send to Roster**.
   Roster gets design, quote and BOM v3, numbered after the two it held, with v3 marked as the quote used.
5. **Timeline:** Ben-T-3020000002 now shows three SpaceCraft quotes. Compare them against a move‑in date.
   Publishing is refused until booking: the plan becomes the plan of record at booking.
6. **Roster → Planning** as **Control Tower**: Ben-T-3020000003's decisions: the factory it confirmed and the slot it
   moved, with the reason. The slot was sized from the home's cut list.
7. As **HDS**: the vendors chosen for Ben-T-3020000003's three site services.
8. **Roster → Learning.** The lessons from the journeys. Tick a one‑home lesson, **Learn from the ledger**,
   then **Adopt**. Run `new-home.js` and open the new home's trail.
9. **InsitePro** opens as the PM who carries the test homes: Ben-T-3020000004's work at site, the items
   raised, the camera on a vendor check.

## What is real and what is not

- Real: the sandbox ledger, its clock, live push and save points; the website's hand‑off to Roster; the event contracts, the SpaceCraft mapping (the same file runs in SpaceCraft's Send button and in
  the showcase), Timeline's scheduler and its Roster mapping, the rules engine, the edit layer's checks,
  the core rows and the adapter, PGlite persistence, the cut list nesting, the learning loop and the
  context store, the tests (model: 189 assertions; ledger service: 15; Timeline: 20).
- Synthetic: the homes, the people, factories, vendors and capacities, and every rate; the OrderWise core
  is a stub shaped from the field inventory; the vendor portal has no screen yet (its events are written
  by the showcase).
