# Roster Sandbox: the connected system, played as a story

Plan · 9 October 2026 · for PD. Nothing in this document is built yet unless it says so. Screens are from the
running apps on 9 October; sample files are in `samples/`.

## In one paragraph

The sandbox is the whole HomeLane flow, run end to end on test homes only, starting where a customer starts: on
the website. Every role works in the existing app it would use: the website, the Conversation Recorder,
SpaceCraft, SKU Creator and its configurator, Timeline, Roster, InsitePro and the customer page. It is played as
a story across several screens. Each role has its own window, and when one acts, every other screen sees it
within a second. Every conversation between the customer and someone of ours is recorded and stored as proof
that it happened. Every fact can be entered or corrected by the role that owns it. Wherever a person would
otherwise start from a transcript, a photo, a document or a blank message, the AI does the first pass and the
person decides. The customer pays each milestone in test mode. One clock runs every app, and the whole state can
be saved and rewound, so a home can be taken from the website to handover in front of an audience and then
reset. It is the same code as each app, with a sandbox switch, not copies.

## The test journeys

Four journeys, chosen to differ in home size, tier and cost, cover the whole flow between them. They live in
`oms-console/src/data/testset.js`; values are the booked or latest SpaceCraft quote, ex GST.

| Customer ID | Journey | Home | Tier | In the sandbox's baseline (12 Sep 2026) |
|---|---|---|---|---|
| Ben-T-3020000001 | From the website to handover | 2 BHK, 1,180 sq ft | Comfort | Not there: it starts live on the website |
| Ben-T-3020000002 | Two options for an open kitchen | 3 BHK with an open kitchen, 1,620 sq ft | Comfort | Designing, not booked; Option A about ₹…, Option B about ₹… ex GST |
| Ben-T-3020000003 | A large order in production | 3 BHK, 2,037 sq ft | Luxury | In production, about ₹…; Control Tower moved the slot |
| Ben-T-3020000004 | A small home at site | 1 BHK, 640 sq ft | Essential | Installing, about ₹…; delivery came short |

## Built so far

The first piece, built and checked on 9 October 2026:

- **The sandbox ledger.** `npm run sandbox` in `oms-console/server` starts it on port 5280 with its own store
  and no seed book. `npm run sandbox:baseline` seeds journeys 2 to 4, adopts context v1 and saves the save
  point "baseline".
- **The website writes to it.** Confirming a number creates the next free test home with the website's
  brief. The estimate seen and the visit booked follow as events. The website plans and books on the
  sandbox's day.
- **Live push.** Every event goes to every open screen as it lands. Roster shows it in a "Just happened"
  strip; the launcher's feed and story panel update with it.
- **One clock.** The launcher moves it forward; Roster, InsitePro and the website follow without a reload.
  It never goes backwards.
- **Save points.** Save and restore the whole sandbox, on every screen at once.
- **The launcher** at http://127.0.0.1:5280/: the clock, save points, the six screens with "Open as"
  buttons, the journeys with their next step and owner, the story panel for journey 1 (steps 1 to 3 tick
  themselves today), and a live feed.
- **Sandbox builds** of Roster, InsitePro and the customer page, served by the sandbox ledger; the customer
  page now connects to the ledger; Roster and InsitePro open as a brand and role from a link.
- **Checked:** walked as the customer on the website, from the estimate to booking a visit; the new home
  appeared on the order desk's screen and its trail within a second; the clock and a save point were moved
  and restored. Model checks 190 of 190; ledger service tests 20 of 20.

Done 10 Oct 2026: SpaceCraft and Timeline use the sandbox ledger by default; Timeline plans Roster homes on
the sandbox clock; the Recorder's demo code is 1234, like the website's.

Next: the Recorder on the sandbox (story step 4), and the customer's payments.

## What is in, and what is out

- **In, as they are:** the AEO and GEO website, the Conversation Recorder, SpaceCraft, SKU Creator with its
  configurator, Timeline, Roster, InsitePro and the customer page.
- **Out:** HomeOS, including its AI, and the CRO pages.
- **New:** one piece only, the launcher that runs the story: the screens, the clock and save points. Every role
  works in an existing app. The factory works in Roster's Planning, the vendor in InsitePro, and sales in the
  Recorder and on the website's leads.

## Why a sandbox, and why it is not an artifact

- **The test homes are buried today.** Roster carries a generated book of 1,304 synthetic homes. Planning shows
  136 proposals waiting, most of them for those homes, and SpaceCraft lists 1,311 Roster projects. The sandbox
  shows only the test homes.
- **People need to do things, not watch.** Leadership, teams and users should search, pick, record, design,
  approve, pay and upload. That needs the ledger service, a file store and every app running together. A
  published artifact is one page with no server behind it, so it stays a read‑only view.
- **One codebase per app.** A fix made while building the sandbox is a fix in the app.

## Where we start: the apps today, in the order a customer meets them

These screens were taken before the test set was cut to four journeys, so some show the earlier six homes.

*(Screenshot "The website: a cost guide" left out of the public copy.)*
*The website, a cost guide written to be cited by AI assistants. "Find the tier that fits your home" opens the look picker.*

*(Screenshot "The website: the estimate" left out of the public copy.)*
*The estimate: three questions, the tier, then real prices once the customer shares a number. Leads go to a local file today, not to Roster.*

*(Screenshot "The Conversation Recorder" left out of the public copy.)*
*The Conversation Recorder: verify the customer by OTP, find or create them in Salesforce, record the meeting. Today the recording is simulated and nothing is stored.*

*(Screenshot "SpaceCraft's start dialog" left out of the public copy.)*
*SpaceCraft. Its start dialog lists 1,311 Roster projects: the whole seed book plus the test homes. It reads an exported catalogue file, not SKU Creator's live catalogue.*

*(Screenshot "SKU Creator: the live catalogue" left out of the public copy.)*
*SKU Creator's live catalogue: the SKUs customers, designers, quotes and SpaceCraft use, each through a system check and a category check.*

*(Screenshot "SKU Creator: the configurator" left out of the public copy.)*
*The configurator: a parametric loft with sizes, handle and finishes, its sources, and a cut list, drilling and elevation generated from it.*

*(Screenshot "Timeline: a test home's quotes" left out of the public copy.)*
*Timeline: a test home's SpaceCraft quotes, ready to compare against a move‑in date.*

*(Screenshot "Timeline: the plan of a test home" left out of the public copy.)*
*Timeline's plan for Ben-T-3020000005, planned as of 9 October. Roster stands on 12 September, so two steps show late here and not in Roster.*

*(Screenshot "Roster: Flow" left out of the public copy.)*
*Roster's Flow: twelve sources writing to one ledger, and each test home app by app.*

*(Screenshot "Roster: Learning" left out of the public copy.)*
*Learning: the test set's numbers, context v1 in use, and lessons with the homes that show them.*

*(Screenshot "Roster: a home's profile" left out of the public copy.)*
*A home's profile as the order desk: the header facts, what is late and why, and the tabs.*

*(Screenshot "Roster: payments" left out of the public copy.)*
*Payments: the schedule, links and receipts. The customer cannot pay anywhere yet.*

*(Screenshot "Roster: cut list and margin" left out of the public copy.)*
*Cut list and margin: sheets by material, cost line by line, margin and headroom for one home.*

*(Screenshot "Roster: trail" left out of the public copy.)*
*Trail: every event with the app that wrote it, including the context applied at booking and its correction.*

*(Screenshot "Roster: Planning as Control Tower" left out of the public copy.)*
*Planning as Control Tower: the rules propose, Control Tower confirms or changes. Most cards are seed‑book homes.*

*(Screenshot "Roster: Planning, factories" left out of the public copy.)*
*Factories: homes in production by unit, panels and boards, load against capacity. The factory's own actions will live here.*

*(Screenshot "Roster: Overview" left out of the public copy.)*
*Overview: the leadership view runs on the whole seed book.*

*(Screenshot "InsitePro: the day" left out of the public copy.)*
*InsitePro, the project manager's day. Test homes sit among the seed homes. The vendor's jobs will live in this app.*

*(Screenshot "InsitePro: one home" left out of the public copy.)*
*InsitePro, one home: what to do now, tools, the items raised and the job so far.*

*(Screenshot "The customer page" left out of the public copy.)*
*The customer page. It opens seed homes only; it cannot reach the test homes, and Pay is switched off.*

### What is missing

| Gap | Where it shows | What the sandbox does |
|---|---|---|
| The seed book crowds out the test homes | Planning, SpaceCraft, Overview | Loads no seed book |
| Two clocks: Roster on 12 Sep, Timeline on the real date | Timeline's plan against Roster's profile | One clock, served by the ledger, read by every app |
| The website's leads stay in a local file | The website | The lead, its estimate and the visit go to the ledger as a new test home |
| The Recorder stores nothing | The Recorder | Every conversation is recorded and stored as proof |
| SpaceCraft reads an exported catalogue, not SKU Creator's live one | SpaceCraft, SKU Creator | SpaceCraft reads the live catalogue, so a new or repriced SKU reaches the next quote |
| Roster's cut list treats every module as a box; SKU Creator generates the real one per SKU | SKU Creator's configurator. On tall units, the loft is a frame of rails and stiles with two shutters, not a box with a back | A home's cut list comes from SKU Creator, module by module; Roster nests it onto sheets and prices it. Until then, the loft's price‑review lesson overstates the loss |
| The customer page cannot see test homes or pay | The customer page | Connects to the ledger; payments in test mode |
| Many facts have no way for a person to enter them | 40 edit actions cover tasks, payments, team, site work and proposals; designs, quotes, scope, the payment schedule, vendor jobs, factory stages and files have none | Edit actions in the apps that own them |
| No factory or vendor actions | The vendor's events are written by the showcase script | The factory acts in Roster's Planning; the vendor in InsitePro |
| No files | Nothing makes PDFs; the cut list is on screen only | A file store and generators |
| Nobody can record that a site service started or finished | Checked on 120 homes with open services: project manager, installation manager, site inspector and HDS are all refused, because the action is set to production and the rule allows it only in installation | Fix and test in phase 0 |
| Customer documents read the ID as a name ("Ben-T-3020000005 & family") | `samples/Ben-T-3020000005-customer-timeline.pdf` | Customer documents say "Customer ID" |
| HomeOS's dev server and the ledger both used port 5180 | `.claude/launch.json` | Resolved 10 Oct 2026: HomeOS moved to 5185 |

## How it is built

The sandbox follows the construction Roster already has.

- **The ledger is the record.** Every change is an event: a person's through the edit layer, a system's through
  the vocabulary check. A correction is a new row that names the row it corrects. Nothing is edited.
- **One owner per fact.** Each fact has the app and the role that record it, as Roster's Flow shows today.
- **The system proposes, a person decides.** The rules engine and the context file work as they do now.
- **IDs, not names.** Synthetic data only. The website's phone gate takes test numbers in the sandbox.
- **Save points are the only rewind.** Within a run the ledger stays append‑only. A save point copies the whole
  store, so a demo can go back to it. That is a sandbox feature, never a production one.

```
                  Launcher  (the story · the screens · the clock · save points)
                      │
  Website ─ Recorder ─ SpaceCraft ─ SKU Creator ─ Timeline ─ Roster ─ InsitePro ─ Customer page
                      │      events, core rows, recordings and files
     Sandbox ledger  (PGlite · rules · context · files · clock · save points · live push · AI gateway)
```

| App | Its part in the story | Change for the sandbox |
|---|---|---|
| Website, AEO and GEO | Answer pages, the look picker, the estimate after the phone gate, booking a studio or video visit | Write the lead, the estimate and the visit to the ledger; test numbers only |
| Conversation Recorder | Verify the customer, find or create them in Salesforce (simulated), record each conversation | Store each recording and its transcript; write the session to the ledger |
| SpaceCraft | Plan reading, design, quotes, BOM | Read SKU Creator's live catalogue; send plan images, quotes and the BOM as files |
| SKU Creator and its configurator | A customer's size that is not in the catalogue; a price fix; per‑SKU cut lists and drilling | Publish to SpaceCraft in the sandbox; serve the cut list for each module of a home |
| Timeline | The plan of record; the customer's view of dates | Read the sandbox clock |
| Roster | The order desk, design QC, Control Tower, HDS; the factory's view in Planning; Learning; Intelligence | Factory and design QC actions; the Files tab |
| InsitePro | The project manager and the field roles; the vendor's jobs | A vendor role; recordings of site conversations |
| Customer page | Everything the customer does after the website, including payments in test mode | Connect to the ledger; the customer's actions |
| Launcher | The story, the screens, the clock, save points | New |
| Sandbox ledger | Events, the core stub, rules, the context file, files, the clock, save points, live push, the AI gateway | The ledger service, in sandbox mode |

Ports: the sandbox ledger and its launcher on 5280. Every app points at the sandbox ledger by default (since
10 Oct 2026); a setting points it elsewhere.
The development ledger on 5180 and the published pages stay as they are.

### One clock

The ledger serves the sandbox date. The launcher moves it: to the next day, the next working day, a chosen date,
or the next thing due. Every app reads it, including the website's "plan your move‑in" and Timeline's "Plan as
of". Events carry sandbox time. Moving the clock writes nothing by itself. It makes work due, late or expired, so
the next role has something to do.

### Save points

The baseline is the test homes as documented. Named save points can be taken at any moment ("before the
booking"). Restoring stops the ledger, swaps the store and starts it again. A save point can be exported as one
file, so someone else can run the same demo.

## Recordings: proof of every conversation

Every conversation between the customer and someone of ours is recorded and stored: who took part (by role),
when, on which home and at which step, how long, the audio, and the words. There is no speech‑to‑text. In the
sandbox each recording is spoken from a written script by the Mac's own voices (Aman, Rishi and Tara in Indian
English, Lekha in Hindi), and the script is stored with it as its transcript. Live, the Recorder records on the
phone and stores the audio the same way.

| Conversation | With the customer | Recorded in | When |
|---|---|---|---|
| First call | Inside sales | Recorder | After the website lead |
| Studio or video visit | Designer, sales champ | Recorder | The booked visit |
| Design sessions and quote calls | Designer | Recorder | Each design version |
| Measurement visit | Measurement executive | InsitePro | After booking |
| Design sign‑off | Designer | Recorder | Before R2P |
| Masking and kick‑off | Project manager, designer | InsitePro | Before production |
| Delivery date call | Project manager | InsitePro | Before dispatch |
| A call about a problem | Project manager or order desk | InsitePro or Recorder | When it happens |
| Installation QC walkthrough | Project manager, install QC | InsitePro | End of installation |
| Handover walkthrough | Project manager | InsitePro | Handover |

About 30 recordings cover the four journeys at their stages; a new home gets its own as it moves. Each one is
on the home's trail with a player, in the Files tab, and on the customer page under "What we heard from you".
A 33‑second sample of a first call, with its transcript, is in `samples/`.

## Files

A file store in the ledger: a files table and a folder, upload and download by ID. Any event can carry file IDs.
Roster's Files tab lists them by kind and version, with a preview for PDFs, images, audio and CSVs.

Built for Ben-T-3020000002 (11 Oct 2026): the store keeps bytes by SHA-256 and a `file.stored` event names each file
on its home; the Files tab opens, saves and plays them. Its 15 files: three recordings with transcripts, SpaceCraft's
presentations, plans and quotations for Options A and B, Option B's BOM and cut list, and Timeline's customer
timeline (`oms-console/SHOWCASE.md`, "Files kept with a home"). Since then the flow makes the paperwork itself as events land (`server/src/filemaker.js`): receipts, the works
contract, drawing placeholders, the BOM and cut list from the chosen design, the packing list, items raised from
site, placeholder site photos, the QC report and the handover certificate. Ben-T-3020000003 has 9, Ben-T-3020000004
17. Since 12 Oct 2026: every conversation on 02, 03 and 04 has its whole transcript (35 in all, about 144,000 words, as
long as each meeting ran); the briefs from them name the styles the customer chose and SpaceCraft follows them; the cut
is optimised per home (a sheet per shade, grain kept, the stock sizes and nesting that suit its panels); site photos are
screenshots of the R2P screens, marked as stand-ins. Still to make: the website estimate, SKU Creator's sheets.

| File | Made by | How | Sample in this folder |
|---|---|---|---|
| Recordings and transcripts | The Recorder and InsitePro | From scripts, in the Mac's voices, as m4a | `Ben-T-3020000001-first-call.m4a` and its transcript |
| Estimate | The website | A print page turned into a PDF | |
| Quote, one per version; plan image; BOM | SpaceCraft | Print page to PDF; PNG; CSV | |
| SKU sheet, cut list, drilling, elevation | SKU Creator | Its own generators (CSV, DXF, SVG) | `LF-S-2S-750-T-cut-list-from-SKU-Creator.csv` |
| A home's cut list, sheet layouts, packing list | Roster, from SKU Creator's cut lists | CSV, and one PDF page per sheet | `Ben-T-3020000005-cut-list.csv`, today's box model, 186 panels |
| Customer timeline | Timeline | Its print page to PDF, by Chrome without a window | `Ben-T-3020000005-customer-timeline.pdf` |
| Works contract, receipts, handover certificate | Roster | Print templates to PDF | |
| Site and vendor photos | InsitePro | Taken live, or synthetic and marked as test photos | |

## Playing it as a story, on several screens

Each role works in its own window, on its own screen, and the story moves from screen to screen. When one
person acts, every other screen sees it within a second, so the audience follows cause and effect. The customer
books a visit on the website; the Recorder on the next screen shows the new lead; the order desk sees the home
appear.

| Screen | Window | Who works there | Apps |
|---|---|---|---|
| 1. Presenter | Laptop, the main display | You, presenting; leadership | Launcher; Roster as leadership: Flow, Learning, Intelligence |
| 2. Customer | Phone‑sized | The customer | Website, customer page with payments, Timeline's customer view |
| 3. Sales and design | Laptop | Inside sales, sales champ, designer | Recorder, SpaceCraft, SKU Creator, Timeline |
| 4. Central desks | Laptop | Order desk, design QC, Control Tower, HDS | Roster |
| 5. Factory and vendors | Tablet‑sized | Factory planner and reviewer, vendor | Roster's Planning as the factory; InsitePro as the vendor |
| 6. Site | Phone‑sized | Project manager, and the other field roles | InsitePro |

What makes it work:

- **Live push.** The ledger pushes each new event to every open app as it lands, instead of each app asking
  every 30 seconds as it does today.
- **"Just happened" strip.** Every screen carries a thin strip showing the last three things that happened
  anywhere: who, in which app, on which home, seconds ago. One click opens it on the trail.
- **The story panel.** The presenter's screen lists the steps: who acts next, on which screen, and the line to
  say. A step ticks itself when its event arrives on the ledger, whichever screen it came from, and the next
  screen's button lights up so the person there knows it is their turn.
- **Arrange screens.** One launcher button opens each role's window at its size and position, named so a second
  click reuses it. With several displays, each window is dragged once to its display and remembered.
- **One clock for all.** The presenter moves time between scenes and every screen updates together.
- **Localhost only.** Every window runs on this Mac, across its displays; phone‑sized windows stand in for
  phones.

## AI‑first: where AI does the first pass

AI‑first here means the AI does the first pass on work a person would otherwise do from scratch, and a person
decides. It does not mean AI everywhere. A function earns it when its input is unstructured (a transcript, a
photo, a document, free text), when its output is a draft someone would otherwise write, or when it has to read
many records to explain one thing. Where code can compute the answer, code computes it and the AI only explains.

- **AI proposes, a person decides, and both go on the ledger:** what the AI suggested, from what, and what the
  person did with it. The Learning page gets an **AI scorecard**: per function, how many first passes were made,
  taken as they were, edited or rejected, and the corrections people make most.
- **Code computes; the AI reads and writes words.** Money, dates, sheets and margins come from code.
- **Every AI output cites what it used:** events, files, a line in a transcript, a photo.
- **The model sees IDs only.** Names in free text are scrubbed before any call.
- **One way to the model.** The ledger's AI gateway holds the key on the server and logs every call with its
  cost. SpaceCraft's browser‑held key moves behind it. SKU Creator keeps its own server‑side calls.
- **It must work in front of an audience.** Each AI function keeps a recorded answer for the test homes and a
  rules fallback; the screen says which is running.

### What is AI today, and what only looks like it

| Function | App | Today |
|---|---|---|
| Answer pages written to be cited by AI assistants; leads from assistants tagged | Website | Built; AI is the audience |
| The customer's tier from yes or no on looks; the estimate | Website | Rules |
| Design chat: plain words to priced design edits | SpaceCraft | A real model |
| Plan reader: room names and sizes from a floor plan image | SpaceCraft | A real model, reading the image |
| The persona "brain", Fit to budget, the design reveal | SpaceCraft | Rules, presented as AI |
| Photoreal renders | SpaceCraft | Prompts written; images made by hand in another tool |
| Create a SKU from photos, drawings and PDFs; read values with citations | SKU Creator | A real model; generators stay in code |
| Intelligence: questions over the book, answered with the events used | Roster | A real model through a local proxy; rules when it is off |
| Risk and cancellation prediction; lessons in the context file | Roster | Hand‑set weights; statistics in code |
| Brief and persona from a conversation | Recorder, Roster | Simulated; personas are seeded |

### The AI‑first pockets

| # | Role and app | The AI's first pass | The person decides | Without the model |
|---|---|---|---|---|
| 1 | Inside sales · Recorder | Reads the website estimate, the looks picked and the first call's transcript; suggests the next step and a brief for the designer; drafts the follow‑up message | Sends or edits | Rules by tier and timeline |
| 2 | Designer · Recorder | Reads each conversation's stored transcript and pulls out the brief (budget, style, must‑haves, what to avoid), what we promised and what changed, each tied to its line | Confirms or corrects each item | Nothing extracted; the designer writes the brief |
| 3 | Designer · SpaceCraft | A first design from the confirmed brief, instead of a pre‑written persona; design chat and the plan reader as today; renders inside SpaceCraft | Edits, applies or discards | Today's rules |
| 4 | Maker · SKU Creator | Reads the customer's alcove drawing or a product sheet and proposes the SKU's values, with sources (exists) | The maker confirms; the category team approves | Pattern matching on the text |
| 5 | Design QC · Roster | Reads the drawings against the quote and the design: missing drawings, mismatches, odd sizes | Approves or rejects, with the reason | Counts and sizes checked in code |
| 6 | Customer · Customer page | Answers the customer's questions from their own record, with the events used: why the date moved, what is due. Summarises "what we heard from you" from the recordings for the customer to confirm | The customer confirms; what it cannot answer goes to the team | The page's fixed sentences |
| 7 | Order desk · Roster | Drafts payment reminders and date‑change messages in the customer's language; reads a free‑text reason for a slip and suggests the coded reason | Sends or edits; confirms the reason | Templates; today's pattern matching |
| 8 | Control Tower, HDS · Roster | The rules still propose factory, slot and vendor. The AI reads the reasons people give for changing them and drafts the rule change for the context file | Leadership adopts | Proposals from rules alone |
| 9 | Factory · Roster Planning | Checks the home's cut list against the design before cutting: modules without a cut list, sizes that do not match, hardware not stated | The reviewer accepts or sends it back | Size and count checks in code |
| 10 | Vendor, HDS · InsitePro and Roster | Reads the vendor's invoice against the job and the order; flags differences | HDS or the order desk approves | Totals compared in code |
| 11 | Project manager · InsitePro | Checks each photo: this home, today (geotag and time, in code), showing what the duty asks (the image, by the model). From a damage photo, drafts the items request with the module and panel from the cut list | Confirms each | Geotag and time checks; typed forms |
| 12 | Leadership · Roster Learning | Writes the lessons in plain words from the numbers code computed; suggests the action, including which SKU to reprice | Adopts; the catalogue change goes through SKU Creator | Today's fixed sentences |
| 13 | Leadership · Intelligence | Answers with cited events, as today; during a demo, tells the story of the last ten minutes across every screen | Reads | Today's question planner |

## Who does what

Every field a role can change shows who changed it last and when. "Correct" writes a new row with a reason, and
the history opens in place.

| Role | App | Can do today | Adds in the sandbox |
|---|---|---|---|
| Customer | Website, customer page | On the website: pick looks, get the estimate, book a visit, plan the move‑in. On the customer page: confirm a slot, approve fixed snags, accept the material deck, message the team | Pay a milestone, accept a quote, approve the design, sign the works contract with an OTP, state a requirement, upload site photos and the society permission, hear their recordings, rate, give an NPS |
| Inside sales, sales champ | Recorder | Verify, find or create in Salesforce, record (simulated) | Stored recordings; book the order at a quote; collect the booking amount |
| Designer | Recorder, SpaceCraft, Roster | Design and quote versions from SpaceCraft; design dates in Roster | Recorded sessions; confirm the brief; send plan images and the BOM; ask SKU Creator for a size not in the catalogue; upload drawings; ask for sign‑off |
| Maker and category team | SKU Creator | Make, check and approve SKUs; configure sizes | Publish to the sandbox's SpaceCraft; reprice a SKU from a lesson |
| Design QC | Roster | Nothing | Approve or reject drawings, with a reason |
| Order desk | Roster | Send links, record payments, assign the team, set status, plan dates | Edit the payment schedule; change the order value with a reason; refund; issue the works contract |
| Control Tower | Roster Planning | Confirm or change factory and slot | Set unit capacity by day |
| HDS | Roster Planning | Confirm or change the vendor | Order a site service and set its window; approve vendor invoices |
| Factory planner and reviewer | Roster Planning | Nothing | Receive files, review the cut list, mark each stage (cutting, edge banding, drilling, assembly and packing), QC, packing list, dispatch |
| Vendor | InsitePro | Nothing; the showcase script writes it | Accept the job, book the date, start, finish with photos, send the invoice |
| Project manager and the other field roles | InsitePro | The day's job list: visits with geotag and photos, items raised, ratings, telling the customer, handover with OTP | Recorded site conversations; site service start and finish; snag photos |
| Leadership | Roster | Read everything; adopt the context file | Nothing more |
| Sandbox operator | Launcher | Nothing | Move the clock, save and restore, reset, act as any role; every event then says "operator, acting as …" |

The fields, object by object:

| Object | Fields | Who edits |
|---|---|---|
| Customer and site | Contact (masked), address, configuration, possession date, site constraints | Order desk; project manager for the site; customer for their own contact |
| Lead | Source, estimate, tier, visit | Website; sales |
| Scope | Rooms and items, how each is fulfilled, customer scope | Designer before R2P; order desk as a change request after |
| Design and quote | Versions in SpaceCraft; quote sent, accepted | Designer; customer accepts |
| Catalogue | SKUs, sizes, prices | SKU Creator's maker and category team |
| Money | Milestone percentages and triggers, links, payments, refunds | Order desk; the customer pays |
| Plan | Planned dates (Timeline only), expected dates with reasons | Timeline; the role that owns each task |
| Team | Everyone in every role | Order desk, city |
| Factory | Unit, slot, stages, QC, packing list | Control Tower, factory |
| Site services | Order, vendor, window, start, finish, inspection, invoice | HDS, vendor, project manager |
| Delivery | Legs, shortfall, items | Logistics, project manager |
| Site | Readiness, visits, photos, snags, rework | Project manager, site inspector, installation manager |
| Conversations | Recordings, transcripts, the confirmed brief | Recorder and InsitePro; designer confirms |
| Handover | OTP, gift, certificate, warranty | Project manager; the system |
| Feedback | Ratings, NPS | Customer; project manager rates vendors |

## Customer payments, in test mode

1. A milestone falls due when its trigger task is done. The order desk sends the link, or the rule does.
2. The customer page shows "Pay ₹X" with what the payment is for.
3. A payment sheet opens inside the customer page: the amount and the order, UPI, card or net banking, and two
   buttons, "Pay" and "Fail". A banner says it is a test and no money moves. It asks for no card number.
4. On success, the sheet writes a payments row as the payment gateway, through the same door today's gateway
   rows use. The ledger records the payment, a receipt PDF is filed, the milestone's gate clears and the next
   task falls due.
5. On failure, the ledger records the failed attempt with its reason. The customer can retry, and the order desk
   sees it.
6. Also covered: part payment, a refund by the order desk, and links that expire as the clock moves.

There is no payment provider. If one is wanted later, the payment sheet is the one place to swap.

## A new home, from the website to handover

The main story follows a home that does not exist yet. It starts on the website and ends at handover, each step
by the role that owns it, in its own app, on its own screen. The presenter moves the clock between steps. The
new home takes the next free test ID.

| # | Screen | Role | Does, and where | The AI's first pass | Recorded | Files |
|---|---|---|---|---|---|---|
| 1 | 2 · Customer | Customer | Website: arrives on the 3BHK cost guide from an AI assistant's answer, picks looks, shares a test number, sees the estimate, books a studio visit | | | Estimate |
| 2 | 3 · Sales and design | Inside sales | Recorder: finds the new lead, calls to confirm the visit | Suggests the next step and a brief for the designer; drafts the follow‑up | First call | |
| 3 | 3 · Sales and design | Designer | Recorder: the studio visit. SpaceCraft: reads the floor plan and drafts the design | Pulls out the brief for the designer to confirm; reads the plan; drafts the design | Studio visit | Plan image, quote v1, BOM |
| 4 | 2 · Customer | Customer | Timeline's customer view: quote v1 against the move‑in date; says the wardrobe must fill the alcove | Explains what sets each date | | Customer timeline |
| 5 | 3 · Sales and design | Designer, maker | SKU Creator: configures the wardrobe to the alcove's width, checks and approves it. SpaceCraft: quote v2 with it | Reads the alcove drawing and proposes the values | Design call | SKU cut list, quote v2 |
| 6 | 2 · Customer | Customer | Customer page: accepts v2, asks what is due, pays the 5% booking amount | Answers from the record | | Receipt |
| 7 | 4 · Central desks | Order desk | Roster: the booking lands and the team is assigned. Timeline publishes the plan of record; the adopted context applies | | | Plan |
| 8 | 6 · Site | Measurement executive | InsitePro: measures the site with the customer | Checks the photos | Measurement visit | Photos |
| 9 | 4, then 2 | Order desk, customer | The A1 link goes; the customer pays | Drafts the reminder | | Receipt |
| 10 | 3, then 4 | Designer, design QC | Final design in SpaceCraft; drawings checked in Roster | Reads the drawings against the quote | Sign‑off meeting | Drawings |
| 11 | 2 · Customer | Customer | Confirms "what we heard from you"; approves the design; pays A2 | Summarises the recordings into what was agreed | | Receipt |
| 12 | 6 · Site | Project manager | Masking and the kick‑off with the customer | Checks the photos | Masking, kick‑off | Photos |
| 13 | 2 · Customer | Customer | Signs the works contract with an OTP; pays to 60%; R2P clears | | | Contract, receipt |
| 14 | 4 · Central desks | Control Tower | Confirms the factory; changes the slot, with a reason | Reads the reason into a draft lesson | | |
| 15 | 5 · Factory and vendors | Factory | Roster Planning: files in; each module's cut list from SKU Creator, nested onto sheets; stages; QC | Checks the cut list against the design | | Cut list, sheet layouts, packing list, drilling |
| 16 | 4 · Central desks | HDS | Confirms vendors for false ceiling and electrical | | | |
| 17 | 5 · Factory and vendors | Vendor | InsitePro: books the date, starts, finishes with photos, sends the invoice | Checks the invoice against the job | | Photos, invoice |
| 18 | 6 · Site | Project manager | Checks the vendor's work; calls the customer with the delivery date | Checks the photos | Delivery call | Photos |
| 19 | 2 · Customer | Customer | Pays the balance; dispatch clears | | | Receipt |
| 20 | 5 and 6 | Factory, project manager | Dispatch and delivery; a shutter arrives damaged; items raised; the customer is called | Drafts the items from the damage photo, with module and panel | Call about the damage | Packing list, photos |
| 21 | 6 · Site | Project manager | Install visits, segregation photos, installation QC | Checks the photos | QC walkthrough | Photos |
| 22 | 6 · Site | Project manager | Handover with OTP and the gift | | Handover walkthrough | Certificate |
| 23 | 2 · Customer | Customer | Ratings and NPS; asks why installation took two extra days | Answers with the events used | | |
| 24 | 1 and 3 | Leadership, category team | Learning: the next version is learnt and adopted; a module under price review is repriced in SKU Creator, and SpaceCraft's next quote carries it | Writes the lessons in plain words; Intelligence tells the story of the run | | Context file |

## Demo scripts for leadership

Each runs from the launcher, starts from its own save point, and takes about ten minutes across the screens
named. The story panel carries one line to say per step.

- **From an answer page to a booked home.** Screens 2, 3, 4 and 1; steps 1 to 7. AI moments: the next step and
  brief for sales, the brief from the studio visit, the plan reader and first design, SKU Creator reading the
  alcove drawing, the customer page answering.
- **A home in trouble, handled.** Screens 4, 5, 6 and 2, on Ben-T-3020000003 and Ben-T-3020000004: the slot
  Control Tower moved, the delivery that came short, the items from site, the calls with the customer, and what
  it cost. AI moments: the reason read into a lesson, items drafted from a damage photo, the customer's "why"
  answered.
- **The system learns.** Screens 1, 3 and 4: a new home books and gets the lessons that apply to it. The next
  version is learnt and adopted. A module under price review is repriced in SKU Creator, approved, and
  SpaceCraft's next quote carries it, so the next home's margin moves. AI moments: lessons in plain words, the AI
  scorecard, Intelligence telling the story of the run.

## Build plan

The order follows what everything else depends on. Live push, the clock, the store and the AI gateway come
first, because every screen uses them. The website and money come next, because the story starts there and
leadership asks about money first. Recordings and files follow, then the catalogue and the factory, which depend
on SKU Creator's cut lists.

| Phase | What it covers | AI pockets in it | Size | Done when |
|---|---|---|---|---|
| 0. Foundations | Sandbox mode without the seed book; its own ports and a sandbox banner; live push and the "just happened" strip; arrange screens; the one clock in every app; save points and the baseline; the launcher and a first story panel; the AI gateway with recorded answers, rules fallbacks and name scrubbing; the site service fix; "Customer ID" on customer documents | The gateway every pocket uses | Medium | Six windows open from one button; an action on one shows on the others within a second; moving the clock changes the work due in every app; the baseline restores in seconds |
| 1. The front door and money | The website writes the lead, the estimate and the visit to the ledger as a new test home; the Recorder finds and creates customers against the ledger; the customer page on the ledger, with accept, approve, sign and payments in test mode; receipts; the payment schedule for the order desk | 1 next step and brief; 6 customer answers; 7 reminders and reasons | Medium | A home starts on the website and is booked and paid to 60% from screens 2, 3 and 4 alone |
| 2. Recordings and files | About 30 recordings made from scripts and stored for the test homes; the Recorder and InsitePro store recordings; players on the trail, the Files tab and the customer page; the file store; PDFs and CSVs; SpaceCraft sends its files | 2 brief from the transcript; 6 "what we heard" to confirm; 11 photo checks and items from a damage photo | Medium | Every home has the recordings and files its stage implies, each plays or opens in Roster |
| 3. Catalogue and factory | SpaceCraft reads SKU Creator's live catalogue; sizes not in the catalogue made in SKU Creator's configurator; a home's cut list from SKU Creator per module, nested and priced in Roster; the factory's actions in Roster Planning; the vendor in InsitePro; design QC in Roster | 4 SKU values from a drawing (exists); 5 drawing check; 9 cut list check; 10 invoice check | Large | The showcase script writes nothing an app should write; the loft's cut list and margin come from SKU Creator |
| 4. Edit everything | Edit actions for every object in the field table; field history and Correct; the operator acting as any role; SpaceCraft's key behind the gateway | 3 first design from the confirmed brief; 8 reasons into rule changes; 12 lessons in plain words; the AI scorecard | Medium | Every field in the table can be changed by its roles, each with a test |
| 5. Showcase | The three demo scripts and the story panel in full; recorded AI answers for every step; fresh screenshots; a short guide per role | 13 the story of the run | Small | Each script runs end to end on six screens without a hand on the keyboard, as a test, live and with recorded answers |

Each phase adds to the model checks and the service tests. The acceptance test for the whole sandbox is the
24‑step story above, run without a window from the baseline, passing every time.

## Choices made in this plan

Say if any of these should change.

- **Existing apps carry every role.** The launcher is the only new piece. HomeOS, including its AI, and the CRO
  pages are not used.
- **The story starts on the website.** A new home there takes the next free test ID. The phone gate takes test
  numbers only.
- **Recordings are proof, not input to transcription.** Each is spoken from a written script by the Mac's voices
  and stored with the script as its transcript. There is no speech‑to‑text.
- **The customer hears their own recordings** on the customer page, under "What we heard from you".
- **A home's cut list comes from SKU Creator**, module by module. Roster keeps the nesting, the sheet prices and
  the margin.
- **The sandbox runs beside today's development ledger,** on its own ports. The development ledger and the
  published pages stay as they are. No seed book.
- **The clock starts on 12 September 2026,** as the model does, and moves only when someone moves it.
- **Payments in test mode of our own.** No payment provider.
- **One AI gateway** holds the key and logs every call, with recorded answers so a demo runs the same with or
  without the network.
- **Localhost only,** as for every prototype here. Every screen is a window on this Mac.

## In this folder

- `screens/` (not in the public copy): twenty screenshots of the running apps, in the order a customer meets them, at twice screen
  resolution.
- `samples/`: a two‑voice first call with its transcript; a customer timeline PDF; a home's cut list from
  today's box model with its summary; and the loft's cut list as SKU Creator generates it.
