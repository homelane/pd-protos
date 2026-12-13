# SpaceCraft v4, the design agent: PRD

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Status: built and mostly dormant (`agent.js` last changed 17 Oct 2026; `editor.html` on 16 Nov for V2's catalogue and `agent_tools.js` on 6 Dec for the woodwork budget), 58 features built, 2 partial, 10 planned, 1 dropped (from SPEC.html, 8 Dec 2026). Version scope: `prototype-4/app/`, `prototype-4/serve.py` and the superseded `prototype-4/agent/`; not `prototype-4/external/` (see [PRD-v4-for-visitors.md](PRD-v4-for-visitors.md)). Spec: [prototype-4/SPEC.html](../../prototype-4/SPEC.html).

Other SpaceCraft documents: [ONE-PAGER.md](ONE-PAGER.md), [PRD-v3-designer-canvas.md](PRD-v3-designer-canvas.md) (the canvas this version drives), [PRD-v4-for-visitors.md](PRD-v4-for-visitors.md), [PRD-v5-plan-lab.md](PRD-v5-plan-lab.md), [PRD-deploy.md](PRD-deploy.md).

## 1. Summary

- v4 is the SpaceCraft prototype you only talk to: chat, voice, photos and floor plans, no canvas to operate (PD, 14 Oct 2026).
- An agent (Claude, `claude-opus-5-5`, effort medium, up to 30 steps a turn) runs v3's own engine through 40 tools: open a home, trace and fix the plan, read the brief, design, change, make options, fit to a budget, review the rules, quote.
- Lock and send stay the designer's clicks (since 15 Oct 2026): the AI has no tool for either.
- `app/` is v3 forked whole; since 15 Oct 2026 every script and data file in it is a link to v3's, except `agent.js` and `agent_tools.js` (and `editor.html`). v3's fixes to those scripts reach v4 the moment they are made; scripts v3 added since (the kitchen kit, room budgets, room styles, floors and others) are not linked or loaded, so v4 does without them (section 11).
- Since 16 Nov 2026 it designs and prices on SKU Creator V2's whole catalogue by default on this Mac, as v3 does.
- Served by `serve.py` on 127.0.0.1:5210 (`/editor.html`; `?ui=classic` gives v3's editor back). The first standalone agent (`agent/`, :5211) was superseded the same day and is kept until PD says to remove it.

## 2. Goals and non-goals

Goals (from the SPEC's "How we judge it"):
- A person gets from an ID or a plan photo to a priced first design without touching the canvas.
- Every number the agent says matches what the tools returned; nothing invented.
- Nothing that can't be undone (re-design, reopen a plan, lock, send) happens without a clear yes.
- v3's rules keep holding: plan check, material rules, margin floor, lock refusals.
- It says plainly when it can't do something and offers the nearest thing.

Non-goals (SPEC scope, "Out, for now"):
- Real customers, or anything off localhost.
- A live Homebook (Roster) hand-off: sandbox (:5280) only.
- Moving the engine to a server.
- A server speech service, or voices beyond the browser's own.
- Deleting v3 code (it is hidden first).

## 3. Users and personas

| Who | What they do |
|---|---|
| Designer (first user, PD 14 Oct 2026) | Names the customer's home or sends the plan, tells the agent what the customer wants, refines by talking, approves the quote and clicks Lock and Send |
| Customer, beside the designer | Says how they live, sends photos of rooms they like, says yes or no to looks and options. Never names a material, never sees cost or margin. Whether they ever see the canvas is open (PD's call) |
| PD | Tries it by talking, orders the next steps, decides when hidden v3 parts and `agent/` go |
| Homebook and the factory | Receive the locked version, BOM and cut plan exactly as from v3 (sandbox only) |
| Category team, through SKU Creator | Their catalogue releases reach v4 the moment they reach v3 |

## 4. Scope

In: talking by typing, voice, photos and plans; the whole journey (open or start a home, trace and fix the plan, brief, design, change, options, budget, quotation, lock, send); v3's engine as the agent's tools; v4's own homes and plans library (`.data/library/`).

Out: everything in section 2's non-goals; v4 for visitors (`external/`), which has its own PRD.

## 5. Epics and stories

71 tracker rows: 70 stories in 8 epics, and 1 dropped row.

### Epic E1: The agent and its tools

Goal: one agent drives the whole journey through v3's own functions, priced and undoable.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E1.S1 | As a designer, I want an agent I talk to that runs the whole journey from opening a home to the quote, so that I never operate the canvas. | Each turn calls tools until it has an answer, at most 30 steps a turn, one tool at a time | Built | 2026-10-14 | `prototype-4/app/js/agent.js` |
| E1.S2 | As a designer, I want each button I used to press to be a tool, so that the agent can do anything I could. | Tools for homes, plan, brief, design, money, seeing and close run through the engine's own functions (journey steps, design chat's edit path, PlanStage, PlanTrace, SCOptions, SCLock). Code defines 43; 40 are offered to Claude | Built | 2026-10-14 | `prototype-4/app/js/agent_tools.js` |
| E1.S3 | As the agent, I want every tool answer to say where the home stands, so that I never guess. | Each answer carries `home()`: open, plan state, rooms, units, option, locked, budget, what the customer pays | Built | 2026-10-14 | `agent_tools.js` `home()` |
| E1.S4 | As a designer, I want changes made through design chat's operations, so that each is validated, priced and undoable. | `change_design` validates against canvas and catalogue, prices before and after; `undo_last_change` reverses it | Built | 2026-10-14 | `agent_tools.js`, `prototype-3/js/chat.js` |
| E1.S5 | As a customer, I want the agent to look at the plan or 3D before describing it, so that it describes what is really there. | `look` sends the plan or 3D as a picture, at most 1568 px | Built | 2026-10-14 | `agent_tools.js` `look` |
| E1.S6 | As PD, I want the agent held to customer-safe instructions, so that it never asks anyone to click, names materials or mentions cost or margin. | `systemPrompt()` says: no clicks asked for, short spoken-friendly replies, learn how they live first, everything from tools, never cost or margin | Built | 2026-10-14 | `agent.js` `systemPrompt()` |
| E1.S7 | As a designer, I want the agent to ask before throwing work away, so that a re-design or a reopened plan is never a surprise. | It asks before re-design, reopening a plan and a new plan over a design. Held by instructions and tool descriptions only; the tools run without a confirm step | Built | 2026-10-14 | `agent.js`, `agent_tools.js` |
| E1.S8 | As the agent, I want the catalogue in my instructions, so that I use real ids. | Design chat's catalogue text (about 23k tokens) frozen per conversation and cached | Built | 2026-10-14 | `agent.js` |
| E1.S9 | As PD, I want one agent step with tools, cached history and fallbacks, so that each turn is cheap and recovers when refused. | `turn()` sends tools, cached history, effort; server-side fallbacks, retried without them if refused | Built | 2026-10-14 | `prototype-3/js/claude_client.js` `turn()` (v4 links to it) |
| E1.S10 | As a designer, I want the conversation to keep going after a problem, so that it never gets stuck. | A request too big is recovered from; tool answers capped at 40,000 characters; an unanswered message is not sent twice | Built | 2026-10-14 | `agent.js` |
| E1.S11 | As a designer, I want lock and send to be my click, so that the AI can never lock or send on its own judgment. | `lock_quote`, `unlock_quote` and `send_to_roster` are filtered out of the tools given to Claude (`agent.js` line 101); the Lock and send card runs them; refused while a must-have rule fails | Built | 2026-10-15 | `agent.js` `closeCard()` |
| E1.S12 | As a designer, I want to see and put back what the budget fit took out, so that I can restore a step the customer wants. | `add_back_units` lists each cut step (rooms, units, list price) and puts one back on request; `fit_to_budget` and `design_home` report the list, and since 6 Dec 2026 say the budget was measured on the woodwork after its discount and give the whole order apart | Built | 2026-10-16 | `agent_tools.js` (`budgetFit`), `prototype-3/js/budget_fit.js` |
| E1.S13 | As PD, I want a fixed set of conversations run against the real model before any prompt change, so that a prompt change can't quietly break the agent. | Conversations: new couple with a plan, budget squeeze, "make it warmer", lock and send. Not built for agent mode (see section 10) | Planned | 2026-10-14 | `prototype-4/README.md` Next, item 5 |

### Epic E2: Design expertise and rules

Goal: the agent reasons with HomeLane's design rules, must-have rules can't be broken, and every design is reviewed in code.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E2.S1 | As a designer, I want a registry of design rules, each must-have or good-to-have with its reason and source, so that the agent explains decisions by rule. | 49 rules by area (plan, openings, walking, living, dining, puja, kitchen, bedroom, foyer, materials, construction, money); numbers read live from the engine. Which is must-have is proposed; PD confirms each | Built | 2026-10-14 | `prototype-3/js/rules.js` (linked) |
| E2.S2 | As a designer, I want the engine's decisions explained by the rule behind them, so that "why" and "can we" get a grounded answer. | `explain` by room, unit or topic; used before any why or can-we answer | Built | 2026-10-14 | `rules.js`, `agent_tools.js` |
| E2.S3 | As PD, I want must-have rules never broken, so that the agent can't talk its way past them. | `agree_exception` refuses a must-have in code; a good-to-have exception is kept with the home (`SC_HOME.agent`) | Built | 2026-10-14 | `agent_tools.js` `agree_exception` |
| E2.S4 | As a designer, I want the must-have rules reviewed in code after every design, change and undo, so that faults are caught before the customer sees them. | Review checks: inside its room, no overlaps, beds only in big-enough bedrooms, one bed a room, door swings and wardrobe fronts measured live, walkways, sink and hob in each kitchen, the brief, the budget | Built | 2026-10-14 | `rules.js` `review()` |
| E2.S5 | As a customer who asks for it, I want a Vastu check, so that I get general Vastu advice without it being forced on everyone. | Off unless asked; `set_vastu` takes north; `check_vastu` runs 10 checks; advice only, not confirmed by HomeLane's design team | Built | 2026-10-14 | `rules.js` |
| E2.S6 | As a designer, I want no bed laid in a room too small for one, so that a mistyped lobby never gets a bed. | `placeBed` lays no bed where the smallest bed with 2 ft beside and at its foot won't fit, and notes why (the Ben-T-3020000002 stray bed) | Built | 2026-10-15 | `rules.js` (wraps `placeBed`) |
| E2.S7 | As a designer, I want the review to find cabinets overlapping on one wall at the same height, so that engine faults are caught. | Overlaps found; lofts and their closing pieces left out | Built | 2026-10-15 | `rules.js` `review()` |
| E2.S8 | As the agent, I want each room in numbers (free walls, swings, windows, zones, walkway widths), so that I can answer "would it fit". | A room's numbers and a fit check exposed as tools | Planned | 2026-10-14 | `prototype-4/README.md` (step 2) |
| E2.S9 | As a designer, I want a change tried on a copy before it is made, so that a bad change never lands. | Tried against rules, walkways and budget first. (The review after every change is built) | Planned | 2026-10-14 | README (step 3) |
| E2.S10 | As a designer, I want construction knowledge from HomeLane's CID and PID documents, cited, so that answers about how units are built are grounded. | Answers cite the document. Waiting on PD: copy the 142 documents in or read them where they are | Planned | 2026-10-14 | README (step 4) |
| E2.S11 | As a customer, I want the agent to ask the question that changes the design most and remember what I turned down, so that the talk feels like a designer's. | Remembers rejections; points at things on screen | Planned | 2026-10-14 | README (step 5) |

### Epic E3: The conversation and its controls

Goal: one conversation beside the home, with the controls a designer needs always in reach.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E3.S1 | As a designer, I want the conversation on the left and the home on the right, so that I see what the agent did. | Replaces v3's start screen; a greeting with four starter chips | Built | 2026-10-14 | `agent.js` |
| E3.S2 | As a designer, I want each tool shown as it runs, so that I can follow the work. | A plain-word label per tool with a tick or a warning and the reason; words between steps are grey notes; only the answer is a bubble | Built | 2026-10-14 | `agent.js` |
| E3.S3 | As a designer, I want the top bar to show the home, its option, lock state and what the customer pays, so that I always know where it stands. | Refreshed every 2 s and after every tool | Built | 2026-10-14 | `agent.js` |
| E3.S4 | As a designer, I want what I selected on screen to go with my message, so that "make this one wider" works. | The selected unit, piece or room is sent with the message | Built | 2026-10-14 | `agent.js` |
| E3.S5 | As a designer, I want views, undo, price, rules check, catalogue, briefs and plans answered by rules before the AI, so that simple asks are instant and free. | Since 15 Oct only behind buttons and cards; typed messages go to the AI (`?rules=1` brings the typed router back). PD, 15 Oct: "let's go agentic" | Partial | 2026-10-15 | `agent.js` `route()` |
| E3.S6 | As a designer, I want the catalogue as pictures in the chat, so that I can browse and place by sight. | Grid of drawings, renders, swatches and colours with size, price, a kind filter, Use this (to the AI) and Details (by rules); Browse by room; the AI can show it | Built | 2026-10-14 | `agent.js`, `agent_tools.js` `show_catalogue` |
| E3.S7 | As a designer, I want Plan, 3D, Walk, Quote and Options always on screen, plus Catalogue, Check rules, Undo, New conversation and Stop, so that I can always get back to the plan. | The current view lit and following the AI; Stop cancels the request in flight (PD, 14 Oct: no way back to 2D from 3D) | Built | 2026-10-14 | `agent.js`, `claude_client.js` |
| E3.S8 | As a designer, I want every answer tagged Rules or AI with the steps and the price before and after, so that I trust what changed. | Tags on every answer; after any change a one-line rules check that opens the full review | Built | 2026-10-14 | `agent.js` |
| E3.S9 | As a designer, I want my projects in one searchable list, so that I open a home with one click and no ID to type. | Open Homebook projects (name, ID, status, size, showroom, designed, what the customer pays), saved homes and plans to start from | Built | 2026-10-15 | `agent.js` `openProjects()`, `projects()` |
| E3.S10 | As a designer, I want the AI to read the brief and greet me on opening a project, so that I know the next step at once. | Says who the customer is, where the design stands and the one next thing; the first screen lists projects with All projects and New customer | Built | 2026-10-15 | `agent.js` `openProject()`, `greet()` |
| E3.S11 | As a designer, I want one flow by clicks as a step bar (Project, Brief, Plan, Design, Rules, Quote, Lock and send), so that the conversation is only for changing the design. | Each step shows ticked, to fix or next and opens its card; Design runs the engine with no AI and shows units by room, what the budget fit changed and the rules check | Built | 2026-10-15 | `agent.js` `FLOW` |
| E3.S12 | As a designer, I want catalogue chips under the input, so that a kind of piece is one tap away. | Chips for kitchen units, wardrobes, beds, sofas, TV units, dining, storage, looks, bathroom, appliances, paint and wallpaper, decor, everything | Built | 2026-10-15 | `agent.js` `CHIPS` |
| E3.S13 | As a designer, I want every piece and service toggled In quote or Option from the Quote step, so that the customer sees what is in and what is optional. | One click each; the AI does the same with `quote_or_option` | Built | 2026-10-17 | `agent.js` `piecesCard()`, `agent_tools.js` |
| E3.S14 | As a customer, I want choices shown as small pictures in the chat, so that I say yes or no by sight. | Styles and options as pictures in the chat | Planned | 2026-10-14 | README Next, item 1 |
| E3.S15 | As a designer, I want the conversation kept with the home, so that reopening it picks up where it left off. | Conversation saved and restored with the home (today it lives in the tab) | Planned | 2026-10-14 | README Next, item 3 |
| E3.S16 | As a designer, I want faster turns, so that a full design turn takes well under a minute. | Effort per step, fewer look-ups, streamed reply; no target set (PD's call) | Planned | 2026-10-14 | README Next, item 4 |

### Epic E4: The brief and the plan from the data

Goal: the agent uses everything already known about the customer and the home, and plans before it designs.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E4.S1 | As a designer, I want the agent to read the whole brief, so that it never asks what the brief answers. | `get_brief`: household, budget as said and as paid, likes, avoids, must-haves, pieces, styles, purpose, sections, store-visit conversation; `open_home` hands it over | Built | 2026-10-15 | `agent_tools.js` `get_brief` |
| E4.S2 | As a designer, I want any sample or test customer's brief put on any temporary or new home, so that I can try a brief anywhere. | `list_briefs`, `use_brief`; not on a Homebook home, which has its own | Built | 2026-10-15 | `agent_tools.js` |
| E4.S3 | As a designer, I want any confirmed plan put on the open home, so that nothing is traced twice. | `list_plans`, `use_plan` (PD, 15 Oct: "we've already pre-traced it") | Built | 2026-10-15 | `agent_tools.js` |
| E4.S4 | As a designer, I want the agent to state an execution plan before designing, so that I can see its reasoning. | A few lines on the layout and why, then the design, then a check against plan and brief (rule `brief.covered`). By instructions | Built | 2026-10-15 | `agent.js` `systemPrompt()` |
| E4.S5 | As a designer, I want brief, plans and briefs answered as cards, so that I can use one with a click. | Cards with Use this plan and Use this brief | Built | 2026-10-15 | `agent.js` |

### Epic E5: Voice and images

Goal: any way of saying it: speech, photos, plans.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E5.S1 | As a designer, I want to speak instead of typing, so that the customer and I can just talk. | The browser's speech recognition (en-IN), sent when you stop; the mic hides where the browser has none. In Chrome the audio goes through Google's speech service | Built | 2026-10-14 | `agent.js` |
| E5.S2 | As a customer, I want the answers read aloud, so that I can listen. | Browser voice, Indian English when there is one; off by default, remembered; stops when the mic starts | Built | 2026-10-14 | `agent.js` |
| E5.S3 | As a customer, I want to send photos, plans and PDFs by +, paste or drop, so that I share what I have. | Images as JPEG at most 1568 px; PDFs as documents | Built | 2026-10-14 | `agent.js` |
| E5.S4 | As a new customer, I want my plan traced on screen and fixed by talking, so that I get a plan to design on with no ID. | `import_floor_plan`, `fix_room`, `split_room`, `add_door`, `add_doors_and_windows`, `finalize_plan`; a plan confirmed before arrives final; asks for one measurement if no size can be read | Built | 2026-10-14 | `agent_tools.js` |
| E5.S5 | As a customer, I want a photo of a room I like turned into the brief or a matching style, so that I show rather than describe. | By instructions only: reads the photo, describes the feel, picks from `list_styles`. No matching tool; not tried yet | Partial | 2026-10-14 | `agent.js` |
| E5.S6 | As a customer, I want a better first trace of a blurry plan photo, so that the agent needs fewer fixes. | Fewer fix calls on a blurry 2 BHK photo; v3's tracer is the limit today | Planned | 2026-10-14 | README Next, item 2 |

### Epic E6: One engine, kept from v3

Goal: v4 never drifts from v3: same engine, rules, prices and lock.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E6.S1 | As PD, I want every v4 script and data file to be a link to v3's, so that v3's fixes reach v4 at once. | Only `agent.js` and `agent_tools.js` (and `editor.html`) are v4's own; `npm run doctor` ("One SpaceCraft engine") fails on a copy. It does not fail on a v3 script v4 lacks: on 8 Dec 2026 nine v3 scripts were not linked or loaded (`kitchen_kit.js`, `engine_room_budget.js`, `room_styles.js`, `floors.js`, `catalogue_menu.js`, `drawings.js`, `drawings_export.js`, `material_deck.js`, `brand.js`) and `app/data` has no `room_budgets.js` or `kitchen_kit.js` | Built | 2026-10-15 | `prototype-4/app/js`, `app/data` |
| E6.S2 | As PD, I want v3's engine whole, so that every v3 rule keeps holding. | Plan check, material rules, made-to-measure ranges and sheet sizes as v3 | Built | 2026-10-14 | `prototype-4/app/js/` |
| E6.S3 | As PD, I want the quote held at the margin floor, so that the woodwork is never discounted below it. | `quoteTotals()` via `get_quote`; discount inside its band, never below the floor (PD, 13 Oct) | Built | 2026-10-14 | `prototype-3/js/editor.js`, `engine/quote.js` |
| E6.S4 | As a customer, I want options B and C in other styles beside A, so that I can compare. | `make_options`, `list_options`, `switch_option`; side by side | Built | 2026-10-14 | `prototype-3/js/options.js` |
| E6.S5 | As a designer, I want to lock a numbered version with BOM and cut list and send it to the customer's Homebook home, so that production gets it as from v3. | Lock refused while any unit is discontinued; sends go to the sandbox only | Built | 2026-10-14 | `prototype-3/js/lock.js`, `roster_link.js` |
| E6.S6 | As PD, I want autosave, and confirmed plans that learn from the agent's edits, so that v4 homes behave like v3 homes. | Homes autosave to `.data/library/`; plans learn; test runs must clean v4's library after | Built | 2026-10-14 | `homes.js`, `planlib.js` |
| E6.S7 | As a designer, I want v3's editor as it was, so that I can compare or do what the agent can't yet. | `editor.html?ui=classic`; the agent panel does not mount | Built | 2026-10-14 | `agent.js` |
| E6.S8 | As a customer, I want the first cut to fit my budget on v3's rule, so that the first price I see is close to what I said. | At most min(₹50,000, 5%) over; `fit_to_budget` (and its button) fits in one call: grades, then optional units. Since 6 Dec 2026 the budget is the woodwork after its discount; appliances, loose furniture, services and the design fee are on top, and loose furniture with the fridge, AC, fans, lights and TV start as suggestions. Without v3's room budget model loaded, v4 splits a whole home by a fixed fallback split. Covered by `engine/test/rules.test.mjs` | Built | 2026-10-15 | `prototype-3/js/budget_fit.js`, `agent_tools.js` |
| E6.S9 | As PD, I want no white on any design, so that the no-white rule holds in v4 too. | White styles never picked, even when named; `list_styles` never offers one; each sample brief has its own colours. Covered by `engine/test/rules.test.mjs` tests 12 to 14 | Built | 2026-10-15 | `kitchen_styles.js`, `brain.js`, `homes.js`, `editor.js` |

### Epic E7: v3's designer chrome stripped

Goal: hide what a designer operated by hand; delete it later.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E7.S1 | As a designer, I want the tool rail, library, panels, design chat, start screen and top-bar buttons hidden in agent mode, so that nothing asks me to click. | Hidden by a stylesheet, not deleted | Built | 2026-10-14 | `agent.js` |
| E7.S2 | As a designer, I want v3's overlays (quotation, compare, BOM, brief, deck, plan trace) beside the chat, so that I still see them. | They open under the top bar beside the chat | Built | 2026-10-14 | `agent.js` |
| E7.S3 | As the agent, I want v3's confirm and alert boxes answered for the tool, so that a box never blocks a tool. | Every confirm answered yes while a tool runs; alerts handed to the agent, which asks in chat | Built | 2026-10-14 | `agent_tools.js` `run()` |
| E7.S4 | As PD, I want the hidden panels and buttons deleted once nothing needs them, so that v4 is small. | Deleted; `?ui=classic` goes with them | Planned | 2026-10-14 | README Next, item 6 |

### Epic E8: Library, key and server

Goal: v4 keeps its own homes, shares the catalogue and key, and stays on this Mac.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E8.S1 | As PD, I want v4's own homes and plans library seeded with v3's 7 confirmed plans, so that v4 tests never touch v3's homes. | `.data/library/` (git-ignored); journey resets do not clean it | Built | 2026-10-14 | `serve.py` |
| E8.S2 | As the Category team, I want my releases to reach v4 automatically, so that v4 never prices on an old catalogue. | `hl_catalogue.js`, `hl_catalogue_release.json`, `catalogue_impact.json` are links into `prototype-3/data/` | Built | 2026-10-14 | `app/data/` |
| E8.S6 | As PD, I want the agent on SKU Creator V2's whole catalogue by default, as v3, so that it designs on what will really run. | `editor.html` loads `data/v2/hl_catalogue.js` (a link to v3's) over V1's release; V1 when the file is missing or `?catalogue=v1`; never in the deployed build; no Catalogue menu in v4 | Built | 2026-11-16 | `app/editor.html`, `app/data/v2` |
| E8.S3 | As PD, I want heavy files shared with v3 (models, three.js, Konva, test plans), so that nothing is copied twice. | `app/assets`, `app/js/lib`, `app/test-plans` are links | Built | 2026-10-14 | `app/` |
| E8.S4 | As PD, I want one Claude key shared with v3 and never kept in v4's folder, so that the key lives in one place. | `serve.py` reads `../spacecraft-claude-key.js`; without it the agent says it needs a key | Built | 2026-10-14 | `serve.py` |
| E8.S5 | As PD, I want v3's server with four lines changed, on this Mac only, so that v4 runs beside v3. | Serves `app/` on 127.0.0.1:5210 with v4's library and the shared key | Built | 2026-10-14 | `serve.py` |

Dropped:

| ID | Feature | Reason |
|---|---|---|
| E8.D1 | A standalone agent on :5211: its own Node server and page, 10 tools, rectangle rooms, list prices only, sessions on disk, 6 tests (`prototype-4/agent/`) | Superseded on 14 Oct 2026 by agent mode, which drives the real engine. Kept until PD says to remove it; still started by `npm run up -- spacecraft4agent` and still checked by the release gate's `v4` check |

## 6. Workflows

Checked against `agent.js` and `agent_tools.js`.

1. **Describe a home, get a first design.** The person names a home (customer ID, `TMP-` plan, saved home) or picks it from Projects. `open_home` opens it and hands over the brief; the agent asks only what the brief doesn't answer, one question at a time; `set_brief` saves it; the agent states its execution plan; `design_home` lays out the whole home (about 15 s), fits the budget, reviews the rules; `show` opens 3D; it says in two to four sentences what it did and what the customer pays against the budget.
2. **Send a floor plan, get a plan to design on.** The person sends an image or PDF; `start_new_home`; `import_floor_plan` traces it (a known plan arrives final); `look` and `check_plan` compare it with the image; `fix_room`, `split_room`, `add_door`, `add_doors_and_windows`; `finalize_plan` makes it a confirmed plan the next home can reuse. A trace too rough to design on is said plainly.
3. **Change it by voice.** Speech to text, with the selection; `get_design` first (it says so when the thing asked for isn't there); `change_design` (validated, priced, undoable); `show`; one sentence on what changed and the price before and after; "undo that" runs `undo_last_change`.
4. **Show a photo, get a matching look.** Partial: the agent describes the feel, saves it to the brief, `list_styles`, `make_options`, the compare view; the person says yes or no; `switch_option`.
5. **Lock and send.** The quote card shows what the customer pays (incl GST) by room. Since 15 Oct 2026 the designer clicks Lock (refused while a must-have rule fails, any unit is discontinued or the plan is not final), then Send (Homebook homes only, sandbox :5280: `design.version`, `quote.version`, `quote.used`, `bom.version`, the 2D plan and 3D renders). Unlock makes the next lock a new version. The SPEC's workflow still shows the agent locking on a clear yes (see section 11).

## 7. Data

| Data | Where | Kind |
|---|---|---|
| Catalogue, release manifest, homes to fix | `app/data/` links into `prototype-3/data/`, V2's export in `app/data/v2` | Generated by SKU Creator and SKU Creator V2 |
| Homes | `prototype-4/.data/library/spacecraft-homes/` | Runtime, git-ignored (the generated [ER.md](ER.md) lists "Saved home (v4)") |
| Confirmed plans and what designs taught them | `prototype-4/.data/library/spacecraft-plans/` | Runtime, seeded with v3's 7 |
| The conversation and attachments | The browser tab's memory | Gone on reload |
| Read aloud on or off | The browser's local storage | Runtime |
| The superseded agent's sessions | `prototype-4/.data/agent-sessions/` | Runtime |
| Claude key | `SpaceCraft Alterego/spacecraft-claude-key.js` | Secret: never printed or copied |

Full data model: [ER.md](ER.md).

## 8. Non-functional requirements

- **Local only.** `serve.py` binds 127.0.0.1:5210; the old agent binds 127.0.0.1:5211. PD-only (Protos rule).
- **Secrets.** The key is read from `spacecraft-claude-key.js` and served to the page on this Mac only; never printed, copied or committed.
- **Test data.** Test IDs only (`Ben-T-30200000NN`). After a test, delete v4's test homes in `.data/library/spacecraft-homes/` and re-copy `spacecraft-plans/*.json` (plans learn from edits); restore the Homebook sandbox's `baseline` save point after a send.
- **Customers.** No material, finish or hardware by name; never cost or margin; prices are what the customer pays, incl GST.
- **Cost.** Claude is called from the browser with no spending cap in code; each design turn is several Opus calls. The only capped run is the `v4-design-agent` eval ($1), which targets the superseded agent.
- **Performance.** A full design turn takes about a minute (SPEC); no target set.
- **Offline.** Needs the internet for Claude, the SDK (from cdn.jsdelivr.net) and fonts. Voice needs a browser with speech recognition; in Chrome the audio goes to Google's speech service.

## 9. Dependencies and interfaces

| With | Direction | What | How |
|---|---|---|---|
| SpaceCraft v3 (`prototype-3`) | In | The engine, catalogue, models, libraries, test plans | Links from `app/js`, `app/data`, `app/assets`, `app/js/lib`, `app/test-plans` |
| SKU Creator | In, through v3 | Numbered releases; discontinued units block lock | Its export writes `prototype-3/data/`; `catalogue_sync.js` offers Reload |
| SKU Creator V2 | In, through v3 | Its whole catalogue, by default since 16 Nov 2026 | Its `npm run spacecraft:export` writes `prototype-3/data/v2/` |
| Homebook sandbox (:5280) | In | Customer, brief, shared floor plan | `GET /api/orders`, `/api/orders/:id?full=1`, `/api/files/:sha` (`homes.js`) |
| Homebook sandbox (:5280) | Out | Design, quote, locked version with BOM and cut plan, 2D plan and 3D renders | `POST /api/events`, `/api/files` (`roster_link.js`) |
| Claude API | Out | Each agent step: conversation, tools, pictures, PDFs | From the browser (`claude_client.js`) |
| Browser speech | Out | Voice in, replies read aloud | Browser APIs |
| Protos tools | Checks | Start and health | `tools/lib.mjs` keys `spacecraft4` (5210) and `spacecraft4agent` (5211); `npm run doctor` |

Code that reaches into other folders: listed in the Protos [README.md](../../../README.md).

## 10. Quality

- **Agent mode has no automated tests and no eval.** The SPEC says so ("Check it by talking to it"); the eval set is planned (E1.S13).
- **The engine it drives is tested**, since v4's scripts are v3's: the design engine, rules, boards and sent-rules suites in [TESTS.md](TESTS.md) (for example `engine/test/rules.test.mjs`: budget fit, no white; `engine/test/engine.test.mjs`: quote maths, margin floor). Release gate checks `engine`, `reference`, `cases`, `ahead` and `handoff` cover it.
- **The superseded agent** has 6 tests (`prototype-4/agent/test/v4.test.mjs`, release gate check `v4`) and the `v4-design-agent` eval (`prototype-4/agent/evals/agent.eval.mjs`, $1 cap) in [EVALS.md](EVALS.md). Both test `agent/`, not agent mode.
- **Tried by hand** with real Claude on 14 and 15 Oct 2026 (Lakeside family of four, a blurry 2 BHK photo, "drop the sofa", the Mehtas' brief); recorded in [prototype-4/README.md](../../prototype-4/README.md).
- `npm run doctor` checks that v4's `app/js` and `app/data` are links to v3's.

## 11. Open questions and risks

PD's calls (from the SPEC):
- Does the customer ever see the canvas, or only pictures the agent sends?
- Should lock and send need a yes outside the conversation? (Code answered this on 15 Oct 2026: they are clicks.)
- Does the engine move to a server later? When may the Homebook hand-off go live?
- The order of next steps, and when to remove `agent/`.
- Which of the 49 rules is must-have and which good-to-have.
- Construction knowledge: copy the 142 CID and PID documents in, or read them in place?

SPEC against code:
- **Tool count.** The SPEC's "At a glance" (and v5's comparison table) say 28 tools; the tracker and README say 40; `agent_tools.js` defines 43 and gives 40 to Claude.
- **Lock and send.** Workflow 5 has the agent call `lock_quote` and `send_to_roster` on a clear yes; since 15 Oct the code filters both out of Claude's tools and the designer clicks.
- **Dates.** Most build-log lines since 1 Nov are about v4 for visitors; the agent's own since then are 16 Nov (V2's catalogue) and 6 Dec (the woodwork budget).
- **The evals in EVALS.md** name `v4-design-agent` as "the v4 design agent", but it runs `agent/server/agent.mjs`, the superseded agent.

Risks:
- **Dormant and drifting.** `agent.js` last changed 17 Oct 2026, while v3's engine keeps moving under it through the links. Nothing automated catches a tool that a v3 change breaks. v3 scripts added since late October are not in v4's page, so v4 has no kitchen kit (box and facade, kitchen lines, loft boxes), no room budgets from delivered homes (a fixed fallback split instead), no room styles and no floors. v3's linked scripts check for them before calling, so the page loads; its designs just differ from v3's. Linking them and adding their script tags to `app/editor.html` is a small change, not made here.
- **Approval held by instructions.** Re-design and reopening a plan still rely on the agent's instructions to ask first; the tools run without a confirm step.
- **Cost.** No cap on browser-side Claude calls in agent mode.
- **Library drift.** v4's homes are outside journey resets; a test that isn't cleaned by hand leaves homes and learned plans behind.
