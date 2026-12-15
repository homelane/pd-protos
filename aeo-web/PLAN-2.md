# Phase 2 plan: a flow that adapts to each customer, six widgets, deep pages

Draft 2 · 9 Oct 2026 · PD only, not for the team yet

## 1. The answer

- **One home profile that grows as people use the site.** Every widget reads it and adds to it. Nobody is asked the same thing twice, and each page picks up where the last one left off.
- **A ladder of small asks, each paid back straight away.** Reading costs nothing. One tap gets the tier that fits. Dates get a plan. How they live gets storage and layouts. The phone number comes where it unlocks the most: estimates in rupees, reminders, a first layout of their own floor plan, a studio slot.
- **Personas from SpaceCraft, not new ones.** SpaceCraft already describes customers as a blend of four types: Saver, Analyst, Visionary, Sprinter. The site infers the same blend from behaviour, adds the home situation (first home, renting out, upgrading, renovating), and adapts. When the customer shares their number, the blend and profile go with the lead, so the designer and SpaceCraft start from what the customer already told us.
- **Rules you can read, not a black box.** Every adaptation has a stated reason, visible on `/internal`. An assistant that answers free-text questions can come later, grounded on the same facts.
- **Same page for everyone, and for Google.** The HTML is identical for all visitors and crawlers. Adaptation happens after the page loads, only in marked slots: next-step cards, the order of examples, which widget is offered, the "your home so far" card. No popups, no countdowns, no exit-intent tricks.
- **Build order:** foundation first (profile, personas, slots, tracking), then the six widgets in three pairs, with about 18 deep pages added alongside the widgets they need. Each phase ends with a scripted walk-through for each persona.

## 2. The ladder

| Level | They give | They get back, immediately | Where |
|---|---|---|---|
| 0. Read | Nothing | Answers, timelines, what decides the cost, what is excluded | Every page |
| 1. One tap | What the home is for, home size, photo picks | The tier that fits and what it includes | Estimator stage 1, photo picker |
| 2. Dates | Move-in and keys dates | A dated plan: when to visit a studio, when to book; what to finish before measuring | Move-in planner, home readiness check |
| 3. How they live | Household, habits, kitchen shape and wall lengths | How much storage they need; the kitchen layouts that fit | Storage widget, kitchen layout helper |
| 4. Phone | Mobile number and code | Estimates in rupees, the payment calendar in rupees, reminders, their profile saved | Estimator stage 2, payment calendar, reminders |
| 5. Floor plan | A photo or PDF of the plan | A first layout of their own home, with an estimate | Floor plan upload |
| 6. Visit | A studio and a time | A booked visit, with the designer already holding their profile | Studio visit prep and booking |

Rules for the ladder:
- Every level is optional. No page content sits behind a level.
- Every ask says what it gives back, in the button itself ("See when to visit a studio", not "Submit").
- The next step offered is always one step up from where they are, chosen by persona. Never two asks at once.

## 3. The home profile

| Field | Comes from |
|---|---|
| What the home is for (live, rent out, upgrade, renovate) | Estimator, photo picker, journey pages |
| Home size, rooms to do | Estimator, cost pages |
| Tier signals | Purpose answer, photo picks |
| Move-in date, keys date, wall or plumbing changes, furniture from us | Move-in planner |
| Readiness items done or pending | Home readiness check |
| Household (adults, children, elders), cooking and clothes habits | Storage widget |
| Kitchen shape, wall lengths, doors and windows | Kitchen layout helper |
| Floor plan file | Floor plan upload (after the phone step) |
| Studio and slot | Studio visit booking |
| Phone shared (last 4 digits only in the browser) | Phone step |

- **Where it lives:** on the customer's device until they share their number; then saved with the lead. A "Clear my answers" link is always in the "your home so far" card. (Decision 2.)
- **Handover to SpaceCraft:** the saved profile maps onto a SpaceCraft brief (signals, persona blend, must-haves such as storage, pooja, child-safe corners), so a designer opens SpaceCraft with the home half-described.

## 4. Personas

### Layer 1: what drives them (SpaceCraft's four types, as a blend)

| Type | Signals that raise it | What the site leads with |
|---|---|---|
| **Saver** | "I will rent it out", Essential picks, cost pages, fewer rooms | What is included and excluded, the payment calendar, phasing, lean examples |
| **Analyst** | Reads tables, opens several guides, compares tiers, long time on cost pages | How each number is worked out, comparisons, the kitchen layout helper, room-by-room detail |
| **Visionary** | Luxury yeses in the photo picker, time in galleries, "it should feel special" | Designs first, the floor plan upload, a studio visit to touch the finishes |
| **Sprinter** | Move-in within about 4 months, "as soon as possible", keys already in hand | The move-in planner, the readiness check, the earliest studio slot |

### Layer 2: their situation (from answers)

First home · Renting out · Family upgrading · Renovating while living in it · Buying from another city (video sessions instead of a studio).

### How the blend is worked out

- Each signal adds a fixed weight to one or more types (for example, "as soon as possible" adds 0.3 to Sprinter). The blend is normalised to 100%.
- The top type plus the situation choose what goes in each slot. Ties fall back to the default slot content.
- `/internal` gets a persona simulator: pick signals, see the blend, see what every slot on every page would show and why.

### Five journeys this should produce

| Who | Likely entry | Path | Phone comes at | Ends with |
|---|---|---|---|---|
| First-home couple, keys next month (Sprinter, Saver) | "How long do interiors take" | Planner, readiness check, payment calendar in % | Reminders and payment calendar in rupees | Studio slot this week |
| Family upgrading (Analyst) | "How much wardrobe space do we need" | Storage widget, wardrobe guides, estimator | Estimates for their rooms | Floor plan upload |
| Investor renting out (Saver, Sprinter) | "2BHK interiors for rental" | Estimator at Essential, planner | Estimates | Video session |
| Premium buyer (Visionary) | Kitchen designs, galleries | Photo picker, designs gallery | First layout of their floor plan | Studio visit to touch finishes |
| Renovating a kitchen (Analyst, Saver) | "L-shaped kitchen" | Kitchen layout helper, kitchen cost guide, readiness while living in | Kitchen estimate | Studio slot |

## 5. What adapts, and what never does

Adapts (after load, in marked slots only):
- **Next-step card** after each group of answers: a server-rendered default for everyone (and for crawlers), replaced by the persona's next rung once the profile has something in it.
- **"Your home so far" card:** a bottom sheet on phones, a side card on desktop. Shows what we know, how far up the ladder they are, and one next step.
- **Order of examples:** Visionary sees the fuller designs first, Saver the leanest.
- **Widget pre-fills** from the profile.
- **Button wording** within the HomeLane voice.

Never adapts: facts and numbers, the price rule, the page text crawlers read, headings, what content is available.

## 6. The six widgets

| Widget | The question it answers | They tell us | They get | Before or after the number | Built from |
|---|---|---|---|---|---|
| **Payment calendar** | "What do I pay, and when?" | Nothing new: reads the planner and estimator | Payment dates on their plan: shares before the number, rupees after | Both | Payment facts, planner dates, estimate |
| **Home readiness check** | "Is my home ready for interiors?" | What is done: electrical points, plumbing points, flooring, windows, false ceiling choice, society permissions | What to finish before measuring and before delivery, with dates from their plan | Before | OMS site rules (electrical before ceiling, ceiling before delivery, civil before painting, painting after installation), Timeline Alterego's "site ready 7 days before dispatch" |
| **Studio visit prep and booking** | "What happens at a studio, what do I bring?" | Studio, day, time, who is coming | A checklist for their visit; a booked slot; the designer gets their profile | Booking after the number | Studio facts; slots are mock in the prototype |
| **Storage from how you live** | "How much wardrobe and kitchen storage do we need?" | Who lives there, clothes habits, cooking habits, bulk buying, pooja | Wardrobe length per bedroom, kitchen storage needs (drawers, tall unit, pantry), in plain words; feeds the estimator | Before | SpaceCraft's reveal rules where they exist (pantry for storage, puja unit); other sizes drafted as assumptions for your approval |
| **Kitchen layout helper** | "Which kitchen layout fits my room?" | Room shape, wall lengths, where the door and window are | The layouts that fit, drawn simply, and why the others don't | Before | SpaceCraft's kitchen rules (3 ft at doors and between facing runs, corner units, 600 mm base minimum, fillers up to 150 mm) |
| **Floor plan upload** | "What would my home look like?" | A floor plan (prototype: one of the dummy plans SpaceCraft has traced accurately) | A 3D dollhouse of their home designed by SpaceCraft, with an estimate | After | SpaceCraft prototype-3 templates and its 3D view, on this Mac |

Each widget gets a plain-text explainer under it (how it works, the rules it uses), so AI tools can read and cite the method.

## 7. Deep pages

Standard for every page: one question answered completely; the answer in the first lines; tables where a comparison helps; examples from SpaceCraft designs; the widget that helps with that question; a next-step slot; links to the rest of its cluster. No city-by-service copies.

| Cluster | Pages (new unless marked) | Widgets used |
|---|---|---|
| Planning | When to start (built) · Is my home ready for interiors? · What do I pay, and when? · What happens at a studio visit? | Planner, readiness, payment calendar, studio prep |
| Kitchens | Kitchens hub (built) · L-shaped · U-shaped · Parallel · Straight · Island · Kitchen storage for Indian cooking · What decides kitchen cost (built) | Kitchen layout helper, storage |
| Wardrobes | Wardrobes hub · How much wardrobe space do we need? · Sliding or hinged? · Walk-in wardrobes · What decides wardrobe cost (built) | Storage, photo picker |
| Homes and situations | 1BHK · 2BHK (built) · 3BHK (built) · Interiors for a flat you will rent out · Renovating while you live in it · Buying from another city | Estimator, planner, readiness |
| Designs | Homes we have designed: SpaceCraft designs with their floor plans and briefs, no prices; "estimate a home like this" asks for the number | Photo picker, floor plan upload |

About 18 new pages. Each page carries the personas it mainly serves, so the slots know what to offer.

## 8. How we know it draws people in

- **Events** (stored on this Mac only): page view, scroll depth, widget started and finished, ladder level reached, phone shared, studio booked, with the persona blend at each event.
- **On `/internal`:** the share of visits reaching each ladder level, by persona and by entry page; where people drop out of each widget.
- **Persona walk-throughs:** a script plays each of the five journeys through the browser after every phase and reports where the flow stalls or asks twice.

## 9. Guardrails

- No price values before the phone step; the leak check covers every new widget.
- Customer pages carry no sources, statuses or prototype notes; the internal-notes check covers new pages.
- Same HTML for everyone; adaptation only in marked slots after load.
- No popups, timers, fake scarcity or exit-intent.
- Customers describe how they live; they never pick a material by name.
- The profile stays on the device until they share their number, with "Clear my answers" always available.
- Only JavaScript where a widget needs it; a size budget per page.
- HomeLane voice and brand rules on everything.

## 10. Build order

| Phase | What gets built | Done when |
|---|---|---|
| A. Foundation | Home profile, persona engine, next-step slots, "your home so far" card, event log, persona simulator on `/internal`; existing estimator, photo picker and planner wired to the profile | Answers given in one widget pre-fill the others across pages; the simulator explains every slot. **Built 9 Oct 2026** |
| B. Planning widgets | Payment calendar, home readiness check, studio visit prep and booking; the 3 new planning pages | Sprinter and first-home journeys run end to end. **Built 9 Oct 2026** |
| C. Living widgets | Storage from how you live, kitchen layout helper; kitchen and wardrobe clusters (about 10 pages) | Analyst and renovation journeys run end to end |
| D. Your own home | Floor plan upload on dummy plans traced accurately in SpaceCraft, returning a 3D dollhouse; designs gallery | Visionary journey runs end to end; a sample plan becomes a dollhouse and an estimate |
| E. Depth and polish | Home and situation pages, cross-links, funnel view on `/internal` | All five walk-throughs pass; build checks at 0 errors |

## 11. Decisions (PD, 9 Oct 2026)

1. **Personas:** SpaceCraft's four types plus the home situation.
2. **Remembering answers:** yes, with a "Clear my answers" link always visible.
3. **Floor plan upload:** yes, but on dummy floor plans that are traced accurately (SpaceCraft's hand-corrected template homes), so an inaccurate trace never reaches a customer. The result is a **3D dollhouse** of the designed home, not rendered images.
4. **Rules SpaceCraft doesn't have:** drafted as assumptions, approved by PD on `/internal`. The persona weights and the next-step rules are such rules too.
5. **Order:** foundation and flows first, then plug the widgets in.

## 12. Phase A as built (9 Oct 2026)

- **Engine** (`web/src/lib/engine.ts`): the home profile, the persona blend, the ladder rung, the next step, and the SpaceCraft brief. Pure functions shared by the site, `/internal` and `scripts/journeys.mjs`.
- **Rules as data** (`web/src/lib/rules/persona.json`, `flow.json`): 18 signals and 11 rungs (6 live, 5 waiting for their widgets). Both await PD's approval under Facts and sources, Flow rules.
- **On every customer page:** a next-step card mid-page and at the end (server default for everyone and crawlers; the customer's own after load), and the "Your home so far" bar with one next step and "Clear my answers".
- **Widgets wired in:** the estimator, photo picker and planner read and write the profile; sharing a number marks rung 4 and sends the profile to the lead as a SpaceCraft brief.
- **Flow rules learned while building:** widgets on the current page can be offered even above the next rung, but only the lowest one on the page; the photo picker counts as finding the tier; after a visit is booked only follow-ups are offered; a page's preset home size counts only after the customer taps.
- **`/internal` Personas and flow:** a simulator (signals in, blend, rung and each page's next step with reasons out), the five journeys played through the rules, and a funnel from events on this Mac.
- **Checks:** `npm run verify` now also plays the five journeys and fails if a step is offered twice, the ladder goes down, or a journey never reaches the phone step.

## 13. Phase B as built (9 Oct 2026)

- **Home readiness check** (`/is-my-home-ready`, rung 2): nine questions in plain words, grouped "Before we measure" and "Before material arrives", each with a deadline from the customer's plan, a "what to do" line for anything not ready, and the list on WhatsApp. Built from the OMS readiness fields (key handover, lift, access road, vehicle size, water, power, passes), site constraints (society permission, work hours, material storage) and site rules (electrical before ceiling, ceiling before delivery, painting after installation). Awaiting approval under Flow rules.
- **Payment calendar** (`/what-do-i-pay-and-when`, rung 4): the four payments on the customer's plan dates, shares before the number and rupees after it (from their estimate), with a calendar file. New timing facts from the OMS template: measurement about a week after booking, the second 10% about 3 weeks after booking, dispatch about 3 weeks after sign-off, home ready a week before dispatch.
- **Studio visit prep and booking** (`/studio-visit`, rung 6; also on the HSR Layout page): a "what to bring" list built from the profile, day and time slots marked against the plan's "visit by" date, studio or video, no second phone ask, and a confirmation listing what the designer will already know.
- **Shared plumbing:** the plan is worked out once from the profile (`myplan.ts`) and used by the planner, calendar, readiness check and visit; "Quick dates" (two questions) gives any widget the customer's dates.
- **PD's review in use:** facts PD flagged (the free first session) were taken off every customer page, and the build now fails if a flagged fact is used in copy.

## 14. The assistant (10 Oct 2026)

**Why.** PD tried the estimate path ("How big is your home?", "I will rent it out", "See real numbers") and found hoops: a disabled "Book a design session" button, a bar pushing an unexplained questionnaire, and each tool on its own page. His direction: one assistant through which every widget interaction happens.

**What changed.**
- **One conversation for every tool** (`web/src/components/assistant/flows.ts`): estimate, photos (looks), move-in plan, WhatsApp dates, home readiness, payment dates, studio visit, and a designer callback. Each tool fills slots in the home profile, so nothing already answered is asked again, and asks one thing at a time with tap options (typing works too).
- **The number, once, only when it buys something:** numbers, rupees, reminders, a booking or a callback. The form sits inside the conversation; "Not now" carries on without it. If Roster's sandbox restore clears the cookie, the assistant asks again.
- **Results as cards in the conversation:** tier, estimate (three tiers, rooms, payments, homes like yours), plan with calendar file, readiness to-do with deadlines, payment dates (rupees after the number), visit confirmation with what the designer will already know.
- **Next step after every result:** the persona engine's next step first, then what fits the persona, never something already done; the studio visit is offered first after an estimate and a plan. No disabled buttons anywhere.
- **Typed questions:** asking for an action starts that tool ("book a visit", "plan my dates"); a question gets the closest answer our pages already publish, with a link to the page; anything else offers a designer callback (`/api/callback`, logged as a lead).
- **Pages stay content.** The tool blocks render as answers plus the tool's first question (`AskBlock.astro`); a tap there opens the assistant with that answer. Next-step cards and the "Your home so far" bar are gone; the assistant's header shows what it remembers and "Clear my answers". Header, hero and call-to-action buttons that pointed at tool pages open the assistant instead (their links stay for crawlers).
- **Layout:** side panel on wide screens (tool pages open it beside the content), full screen on phones (closed on each new page, with a "Carry on" button).
- **Roster:** dates and readiness answers go to the home as `customer.persona_updated` (`/api/persona`) once the number is confirmed. The gate, estimate and booking contract is unchanged; `npm run test:story` passes.
- **`/internal` funnel:** assistant conversations started and finished per tool, and typed questions, replace the next-step card counts.

**Open for PD.**
- Persona order of the opening options, and which tool the assistant offers first after each result, are rules like the others; they are written in `flows.ts` (`ORDER`, follow-ups) and not yet on `/internal` for approval.
- The assistant answers only from published page answers; there is no AI model behind it. Adding one (Claude, grounded on the same facts and answers) is a later decision.

## 15. Prices, AI-first indexing, 3D and speed (11 Oct 2026)

**PD's calls (11 Oct 2026).** Claude may approve facts it can check on homelane.com; published price ranges go on the pages (homelane.com already publishes them); placeholder reviewers with made-up names are fine for now; build "see your home in 3D" on traced test plans only, erring towards more doors and windows; keep the site very fast.

**Facts.** Checked against homelane.com by a research pass (pages and quotes are on `/internal`). Approved by Claude, marked as such: the four payments, what is not in an estimate, the HSR Layout studio (address, hours, phone), and 17 new facts: published ranges (Bengaluru 1/2/3BHK whole home and modular-only, per sq ft by tier, kitchens overall and by layout, wardrobes), EMI, the 96-hour refund window, the smallest order. Left for PD: the 18% GST rate (homelane.com never states it), every duration from OMS (not on homelane.com; the Bengaluru page says the 45 days already include installation and clean-up, which conflicts with our separate handover time), tier descriptions, and the free design session (homelane.com still says free; PD's flag stands). Corrected: Type B's note (loose furniture has no fixed guarantee under the T&C). homelane.com contradicts itself on several numbers (studios 84 vs 69 vs 66, decko 2BHK price, warranty wording, service visits); one source was chosen per topic.

**On the pages.** Each cost page now opens with the published range as a direct answer (with a table for whole home vs modular-only, and kitchens by layout); the payments page answers EMI, cancelling and the smallest order. Exact numbers for a customer's own home still come after the number. The assistant quotes the published range for the home size before asking for the number. `check.mjs` lifts only those exact published phrases out of the gated-price scan.

**Reviewers.** Four made-up reviewers (`people.json`, `placeholder: true`), each on the pages of their topic, with a profile page (`/reviewers/<id>`, ProfilePage and Person JSON-LD). Flagged as placeholders on `/internal` only.

**AI-first indexing.**
- Every page has a markdown copy (`/estimate.md`, `/index.md`), linked from the page head; `llms-full.txt` is all of them.
- `llms.txt` leads with key facts, then answers grouped by topic, each linking to its anchor; then tools and optional files.
- `/answers.json` lists every answer with its link, date and reviewer; `/key-facts.json` lists approved facts with where they were checked.
- Every answer and FAQ item has a stable anchor (`lib/anchor.ts`).
- The sitemap carries page images and reviewer pages. robots.txt names more AI agents and points at the AI files.
- JSON-LD gains speakable (direct answers), lastReviewed with a linked reviewer, and a ReserveAction on the studio (book a visit).
- Questions the assistant could not answer are logged and listed on `/internal#questions`: the next answers to write.

**See your home in 3D** (`/see-your-home-in-3d`, assistant flow `home3d`, ladder rung 5).
- `scripts/spacecraft-plans.mjs` exports three confirmed SpaceCraft plans traced or drawn over a real plan image: Type B3 (checked against the brochure), the traced open-kitchen plan, and Lakeside. Templates are left out (not traced from a builder's plan).
- Doors and windows err towards more: every opening in the trace is kept, a one-sided opening is cut on both sides (none were missing), and a bedroom, living room, study or kitchen with an outside wall and no window gets an assumed window (4 across the three plans, marked `assumed` in the data).
- An upload is fingerprinted in the browser (SHA-256) and opens only if it is one of those plan images; anything else gets "not traced yet" and the offer of a designer.
- The dollhouse (`lib/dollhouse.ts`, three.js, loaded on demand): walls cut for every door and window, glass, door frames, the main door in blue, floors by room type, name tags, camera-facing walls hidden, top view and full screen. Only the newest 3D card stays live.
- Not yet: the designed units as boxes (heights need SpaceCraft's catalogue), and sending the plan to Roster.

**Speed.** The assistant hydrates on first use; pages load about 8 KB of script and no React. The blocking `/api/clock` request in the page head is gone (the assistant reads it). HomeLane's product photos are resized at build (AVIF/WebP at 400 and 800 px). Fonts trimmed to the three weights used. `check.mjs` enforces the budget on every build.

**Open for PD.** Approve or correct the remaining facts on `/internal`; replace the placeholder reviewers before any real use; decide whether a Claude model should answer the questions the pages don't cover; whether a matched floor plan should go to Roster as part of the lead.

## 16. The assistant speaks first (11 Oct 2026)

PD: make the side panel proactive, so it says something first and the customer engages.

- A greeting bubble by the launcher, about 2.5 s after load, with the page's own opening line and one-tap answers (`src/lib/nudges.ts`): home size on cost pages ("I'll show HomeLane's published range for it"), kitchen size on kitchen pages, move-in date on the planner and payments pages, studio or video on studio pages, "show my home in 3D" on the 3D page, and the three main jobs on the homepage. A tap opens the assistant with that answer already given.
- "Shall we carry on?" with the unanswered question when a conversation was left mid-way (mostly phones, where the panel starts closed on each page).
- Not naggy: at most three pages a visit until a tap; never after the visitor closes the assistant or dismisses the bubble; hidden while the panel is open; not shown where the panel opens by itself (tool pages on a wide screen).
- The launcher's first greeting uses the same line and answers, so the bubble and the panel say the same thing.
- Plain HTML and a few lines of script: pages still ship about 7 KB of script and no React until a tap.

## 17. Homes we've done (13 Oct 2026)

PD: a section of customers' quotes and photos of their homes, leading to a page on how we did their home; made-up families with images he generates in ChatGPT are fine for the prototype.

- **The first family, Priya and Karthik** (`src/content/stories/priya-and-karthik.yaml`), with PD's four images: a 3BHK on Sarjapur Road on the traced Type B3 plan, Comfort tier, 12 weeks from booking to moving in. The story follows our facts: payments at the four steps, installation inside the 45-day guarantee, a studio visit at HSR Layout. The kitchen is parallel because that is what the image shows.
- **On the homepage** after the numbers strip: the living-room photo, Priya's quote, the home's facts and three photos, leading to the story.
- **The story page** `/homes/priya-and-karthik`: who they are and what they asked for, what we did, their quote, how it went with dates (photos at the steps they show), what changed in 3D, what went wrong and how it was fixed, why they are happy, "See their home in 3D" (opens the Type B3 dollhouse in the assistant), and the published range for a home like theirs with "Plan my home".
- **Made-up stays local:** flagged on `/internal`, page not indexed, no structured data beyond the page and breadcrumb, not in the sitemap, `llms.txt`, answers or markdown copies; `DEPLOY=1 npm run check` fails while any made-up story or placeholder reviewer remains.
- Also fixed: two pages said loose furniture takes up to 55 days; the T&C give it its own timeline.
- **Next:** families 2 to 4 when PD's images are in (`story-image-prompts.md`); a `/homes` index once there are several; "homes like yours" in the assistant.

