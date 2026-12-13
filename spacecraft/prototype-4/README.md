# SpaceCraft v4

Part of [SpaceCraft Alterego](../README.md) and [Protos](../../README.md). PD-only, localhost only.

**The plan (PD, 14 Oct 2026):** v4 is SpaceCraft you only talk to: chat, voice, images, no canvas to operate. We get there by taking v3 whole and stripping it down one piece at a time, so every step still runs. `app/` is that copy.

## Folders

| Folder | What it is | State |
|---|---|---|
| `app/` | v3's `prototype-3` code, copied on 14 Oct 2026 (with the uncommitted work other sessions had in v3 then), plus the agent: `js/agent_tools.js`, `js/agent.js`, a `turn()` call in `js/claude_client.js`, and two script lines in `editor.html`. Nothing else in v3's code is changed yet | **Agent mode** (14 Oct 2026) |
| `serve.py` | v3's `serve-spacecraft.py` with four lines changed: serves `app/`, port **5210**, v4's own library, the shared key | |
| `external/` | **v4 for visitors** (PD, 1 Nov 2026): Node server on **5212**. A visitor names their society and flat, the home opens designed, and they change it by talking. `/admin` and `/lab` (this Mac only) add societies and trace their layouts. See [external/README.md](external/README.md) | **Built** (1 Nov 2026) |
| `agent/` | The first standalone agent (own Node server, :5211, rectangle rooms, its own geometry). **Superseded** by agent mode in `app/`, which drives the real engine; kept until PD says to remove it | Superseded |
| `.data/` | `library/` v4's own homes and plans (seeded with v3's 7 confirmed plans); `agent-sessions/`. Git-ignored, can hold customer details | |

```bash
cd "$HOME/Downloads/Protos/SpaceCraft Alterego/prototype-4"
python3 serve.py                      # http://localhost:5210/editor.html  (agent mode)
                                      # http://localhost:5210/editor.html?ui=classic  (v3's editor, as it was)
```

Run from a terminal tab. Needs the internet (Claude, and the fonts) and the key in `../spacecraft-claude-key.js`.

## Agent mode: how it works

You talk; the system does the work. The page is the conversation on the left and the home on the right (plan, 3D, walk-through, quotation, options side by side). v3's tool rail, panels, start screen and top-bar buttons are hidden; its overlays open beside the chat, under the top bar, which shows the home and what the customer pays.

- **Input:** typing; the mic (the browser's speech recognition, en-IN, sends when you stop; in Chrome the audio goes through Google's speech service); photos and floor plans (the + button, paste or drop; images and PDFs). **Read aloud** speaks the replies (the browser's own voice).
- **The agent** (`js/agent.js`): Claude (`claude-opus-5-5`, effort medium, server-side fallbacks on) with tools, in the page, on the key v3 already uses. The history is append-only; the catalogue (design chat's own catalogue text, about 23k tokens) is in the system prompt, frozen per conversation and cached, so it uses real ids. Tool results are capped at 40,000 characters, pictures are sent at 1568 px at most, and a request that is too big is recovered from rather than leaving the conversation stuck. Words written between steps show as small grey working notes; only the answer is a bubble and is read aloud.
- **The tools** (`js/agent_tools.js`): 40, each one thing a designer did with a button, run through the engine's own functions (v3's journey steps, design chat's validated edit path, PlanStage, PlanTrace, SCOptions, SCLock), so plan, design, 3D, quotation, autosave and Roster stay in step. v3's confirm and alert boxes are answered for the tool; the agent asks the person in chat instead.

| Stage | Tools |
|---|---|
| Home | `list_homes`, `open_home`, `start_new_home`; `get_brief`, `list_briefs`, `use_brief`; `list_plans`, `use_plan` |
| Floor plan | `import_floor_plan` (from an attachment), `finish_plan_import`, `check_plan`, `fix_room`, `split_room`, `add_door`, `add_doors_and_windows`, `finalize_plan`, `reopen_plan` |
| Brief | `set_brief` (budget, style words, must-haves, household, notes; reports what the design will do with them) |
| Design | `design_home`, `get_design`, `change_design` (design chat's own operations and schema), `undo_last_change`, `list_styles`, `make_options`, `list_options`, `switch_option` |
| Money | `get_quote`, `fit_to_budget` |
| Seeing | `show` (plan, 3d, walk, quotation, compare, bom, brief, none), `look` (the agent sees the plan or 3D as a picture) |
| Close | `lock_quote`, `unlock_quote`, `send_to_roster` (only after a clear yes) |
| Expertise | `rules`, `explain`, `review_design`, `agree_exception`, `set_vastu`, `check_vastu` |
| Catalogue | `show_catalogue` (pictures in the chat) |

What the agent is told (`systemPrompt()` in `js/agent.js`): never ask anyone to click; short spoken-friendly replies; learn how they live before designing; customers say yes or no to looks, not material names; ask before throwing work away (re-designing, reopening a plan) and before locking or sending; everything about the home comes from the tools; never mention our cost or margin.

**Tried on 14 Oct 2026 (real Claude calls, test data removed afterwards):**
- "Design TMP-LAKESIDE for a family of four": it opened the home, asked who lives there and how they work, saved the brief, designed 103 units, showed 3D, and noticed the brief asked for a puja unit the first design left out and added it. It came back over a ₹15 lakh budget, with two ways to close the gap.
- A new couple sending a blurry 2 BHK plan photo: it started a new home, traced the plan, looked at it, named rooms, split a foyer off the living, added the missing doors, finalized, saved the brief and designed. It then said plainly that this trace was too rough to design on (a 5 ft kitchen, two bedside tables) and asked for a sharper copy. Tracing a blurry photo is v3's tracer's limit.
- "Drop the L-shaped sofa and show me the quotation": it checked the design first, said there was no sectional to drop, and opened the quotation.
- `?ui=classic` gives v3's editor with nothing changed.

## Expertise: the agent reasons with HomeLane's rules (step 1, 14 Oct 2026)

PD's decisions (14 Oct 2026): the first user is the designer, with the customer beside them; must-have rules are never broken, good-to-have rules may be broken with the designer's agreement; Vastu is an optional lens, built in.

- **The rule registry** (`js/rules.js`, since 21 Oct 2026 a link to `prototype-3/js/rules.js` like the engine's other scripts: v3 runs its review as the design check): 48 rules: the 43 v3 already codes, from docs/07, docs/10, the CIDs and PD's decisions, by area (plan, openings, walking, living, dining, puja, kitchen, bedroom, foyer, materials, construction, money). Each says what it requires, what it protects, where it comes from, and whether the engine applies it or only the agent can check it. Numbers are read live from `SPACE_RULES`, `KITCHEN_RULES` and `MATERIAL_RULES`, so a rule never says something the engine doesn't do. 25 are proposed must-have and 18 good-to-have; **PD confirms which is which**.
- **Decisions linked to rules.** The engine's Space plan notes on a home ("Kitchen: the hob is under a window…", "Tight walkways to Sit out") are matched to the rules behind them, without changing the engine. `explain` gives them by room, unit or topic; `design_home` returns them.
- **Must-have never, good-to-have with agreement.** `agree_exception` refuses must-have rules in code and keeps the designer's agreed exceptions with the home (`SC_HOME.agent`). When the engine itself could not meet a must-have rule and only noted it, the agent is told to raise and fix it; a check in code comes with step 3.
- **Vastu lens.** Off unless asked. `set_vastu` takes where north points on the plan (up, right, down or left); `check_vastu` runs 10 checks of general Vastu practice on the plan's geometry (the home split in nine, walls a unit stands on, bed rotations). Advice only, good-to-have, **not confirmed by HomeLane's design team**. Kept with the home.

Tried on 14 Oct 2026 with real Claude calls (test home removed after): asked why the Lakeside hob is where it is and whether a 6-seater fits, it answered from that kitchen's walls, window and the 450 mm rule, found the table was already a 6-seater with its 2 ft clearance, and raised, unasked, that the design leaves a 2 to 2.5 ft path to the sit-out, under the 2.5 ft must-have, with the rule's own fix (plant first, then the lounge chair).

Next steps of the expertise build: seeing the space in numbers and "would it fit"; trying a change before making it and a review after every change; construction knowledge from the CIDs (waiting on PD: copy the catalogue KB in or read it in place); a designer's way of asking.

## Rules first, then the AI; the catalogue; the review (14 Oct 2026, after PD's review)

PD's review of the chat (14 Oct): no way back to the 2D plan from 3D, a bed "kept somewhere", "chaotic". The bed was a queen laid in a 6.6 x 4 ft strip that the plan trace had named Master Bedroom on Ben-T-3020000002: the engine noted it ("move it by hand"), nothing in code checked it, and the agent didn't read the note.

- **Rules first, the AI second** (`route()` in `js/agent.js`). Every message is first tried by rules: views ("plan", "3D", "walk through the kitchen", "quote", "compare options", "close"), "undo", "open TMP-LAKESIDE" or "open 02", "what does the customer pay", "check rules", "must-have rules for the kitchen", "help", and catalogue questions ("what are my wardrobe options", "show me sofas under 50k", "do we have a puja unit"). Only what rules can't answer goes to Claude. Every answer is tagged **Rules** or **AI**; what the rules did is told to Claude at the start of its next turn, so it stays one conversation.
- **The catalogue as a lens.** A grid of pictures in the chat (v3's own drawings for units, rendered pictures for furniture, swatches for styles, colours for paint and wallpaper) with size, price, a filter by kind, **Use this** (asks the AI to place it) and **Details**. **Catalogue** in the toolbar browses by room. It runs on v3's finder, so everyday words, prices and sizes are understood. The AI shows it too (`show_catalogue`).
- **The must-haves reviewed in code** (`SCRules.review()` in `js/rules.js`), on the design as it stands, after every design, change and undo, and on **Check rules**: every piece inside its room; nothing standing in anything else; beds only in bedrooms, and a bedroom big enough for the smallest bed with 2 ft beside and at its foot; one bed to a room (good-to-have); walkways measured live (a new `SpaceRules.walkLevels` in v4's space rules, which takes nothing out); a sink and hob in each kitchen; the engine's own warnings; the budget. Each issue has **Fix it** (to the AI) and, for good-to-have ones, **Keep it**. After any change a one-line check shows whether the must-haves hold. Five rules were added for this (`fit.inside`, `fit.no-clash`, `bed.in-bedroom`, `plan.bedroom-size`, `bed.one-per-room`).
- **Controls.** Plan, 3D, Walk, Quote, Options always in the top bar (the one on screen lit, following the AI too); Catalogue, Check rules, Undo and New conversation over the input; **Stop** while the AI works (it cancels the request in flight).

Tried on 14 Oct 2026 on a test home with the Ben-T-02 fault reproduced (a bed laid in the 6 x 8 ft powder room, typed as a bedroom): the review caught it; **Fix it** had the AI take the bed out (its price off the quote), say the real fix is to retype the room on the plan, and ask before reopening it. Test home removed and Lakeside's plan restored after.

**For Ben-T-3020000002:** open it, say "check rules", and use **Fix it** on the Master Bedroom issue (or retype that strip when you reopen the plan).

## The brief and the plan, from the data (15 Oct 2026)

PD (15 Oct): the agent said it could not read the brief, and the flow was built around one home. "AI is able to access all of the details: the budget, the requirements, the ask, the catalogue, and then determine the best execution plan; as the designer talks more, they make changes seamlessly."

- **The whole brief** (`get_brief`): household, budget (as they said it and what they pay), likes, things to avoid, must-haves, pieces asked for, styles already chosen, the purpose of the home, the brief sections, the store-visit conversation, and what the design will do with it. `open_home` hands it over; the agent never asks what it answers. "brief" in the chat shows it as a card.
- **Any brief on any home, any plan on any home.** `list_briefs`/`use_brief` put a sample or Roster test customer's brief on a temporary or new home; `list_plans`/`use_plan` put a confirmed plan (traced once, checked, final, with what designs taught it) on the open home, with no tracing again. "plans" and "briefs" in the chat list them with **Use this**.
- **An execution plan, then the design, then a check.** Before `design_home` the agent says in a few lines how it will lay the home out for this household and why; afterwards the review checks the design against the brief too (rule `brief.covered`: a puja unit, a study table, tall storage, sliding wardrobes, a handleless kitchen, a wall-hung TV, an island, the pieces asked for).
- **Door swings and wardrobe fronts are measured live** in the review (v3's own swing geometry); the engine's design-time notes are no longer repeated, which had the agent fixing and undoing in a loop. It stops after two tries and gives the designer options.

Tried on 15 Oct 2026 with real Claude calls: the Mehtas' brief on TMP-LAKESIDE ("design it": brief read, plan checked, designed, a missing puja unit added, the gap to the ₹10,50,000 budget said plainly); "Start a new home with the Kapoor brief on the Type B3 plan, and design it" in one sentence; a plant in front of a sliding wardrobe found and taken out in one step. Test homes removed and both plans restored.

## Projects, and typed messages to the AI (15 Oct 2026)

PD (15 Oct): "give me a list of my open projects" came back as catalogue items; typing a customer ID is impossible; "let's go agentic, and we'll figure out the rule-based pieces later on".

- **Typed messages go to the AI.** The rules-first router stays in the code and behind the buttons and cards (views, Catalogue, Check rules, Undo, Use this, brief and plans cards); `?rules=1` brings it back for typed messages.
- **Projects.** Click the home name in the top bar (or **Projects** over the input): one searchable list of open projects in Roster (name, ID, status, size, showroom, whether designed, what the customer pays), homes saved in SpaceCraft, and plans to start from. One click opens a home, fitted on screen; then the AI reads the brief and greets with who the customer is, where the design stands, and the one thing to do next. The first screen shows the projects too, with **All projects** and **New customer**. `list_homes` gives the AI the same list.

## One flow by clicks; the chat for design changes (15 Oct 2026, later)

PD (15 Oct): a bed "sitting randomly" in Ben-T-3020000002; still hard to use; clicks for the flow and the conversation only for changes to the design; chips to load the catalogue; "have only one flow, but the best possible".

- **The stray bed** was the master's 6.6 x 4 ft entrance lobby, which the trace had named "Master Bedroom" (typed bedroom), so the engine laid a queen bed in it. Fixed on PD's home: the bed and its wall art out of Options A, B and C; the strip renamed "M.. Bedroom Lobby", a passage. v4's copy of the plan is version 3 with the fix (versions 1 and 2 kept). v3's copy is left as it is (journeys and the website read it; PD's call). The engine now lays no bed in a room too small for the smallest bed with 2 ft beside it and at its foot (`placeBed` wrapped in `js/rules.js`), and notes why.
- **The step bar** over the chat is the one flow: Project, Brief, Plan, Design, Rules, Quote, Lock and send. Each step shows where it stands (ticked, to fix, next) and opens its card on a click. Design runs the engine without the AI and shows the units by room, what the budget fit changed (the "first cut fits the budget" rule another session linked in from v3) and the rules check.
- **Catalogue chips** under the input load pictures into the chat: kitchen units, wardrobes, beds, sofas, TV units, dining, storage, the looks, bathroom, appliances, paint and wallpaper, decor, everything.
- **Lock and send by click only**, in the Lock and send card, and not while a must-have rule fails. The AI has no tool for either.
- **The review** also finds cabinets overlapping on one wall at the same height.

Still on PD's home (left for him; one click on Rules, then Fix it): two study tables in Bedroom-2 overlapping each other by 44 mm, the Bedroom-2 sliding wardrobe in a door's swing, a tight path to Sit Out 3, and a quote over the ₹10,50,000 budget (a saved design is never refitted).

## Next (in order; PD to reorder)

1. **Show choices as pictures in the chat.** Styles and options as small images the person says yes or no to (today the agent describes them in words; the compare view shows them on the right).
2. **A better first trace.** The agent can now fix plans, but each fix is a call: a smarter first pass on blurry plans (or asking for the one measurement that sets the scale) would save most of them.
3. **Keep the conversation with the home.** Today it lives in the tab; reopening a home starts a new conversation (the home itself is saved as before).
4. **Speed.** A full design turn takes about a minute. Effort per step, fewer look-ups, and streaming the reply would help.
5. **Evals.** A set of conversations (new couple with a plan, budget squeeze, "make it warmer", lock and send) run against the real model before any prompt change.
6. **Then strip v3:** delete the panels and buttons agent mode hides, once nothing needs them (`?ui=classic` goes with them).

## What is shared with v3, and what is not

| | Shared (so v4 never drifts) | Own to v4 |
|---|---|---|
| Catalogue | `app/data/hl_catalogue.js`, `hl_catalogue_release.json`, `catalogue_impact.json` are **symlinks** into `prototype-3/data/`. SKU Creator's releases (it writes only to prototype-3) reach v4 automatically | |
| Engine (since 15 Oct 2026) | Every script in `app/js` and data file in `app/data` is a **symlink** to v3's (`prototype-3/js`, `prototype-3/data`): one engine, no copies drifting apart. v4's own files are only `agent.js`, `agent_tools.js` and `rules.js`; a v4-only change goes there, or into the shared file when v3 can live with it. `npm run doctor` ("One SpaceCraft engine") fails on a copy | |
| Heavy static files | `app/assets` (36 MB of base64 models), `app/js/lib` (three.js, Konva) and `app/test-plans` are symlinks too | |
| Claude key | `../spacecraft-claude-key.js`, served by `serve.py` | |
| Roster | The sandbox ledger on :5280, same as v3 | |
| Homes and plans | | `.data/library/` (v3 uses `../spacecraft-homes/` and `../spacecraft-plans/`) |

Two things to remember because of that split:
- v4 saves homes in its own library, so `npm run journey` resets do **not** clean them. Clean v4 test homes by deleting their files in `.data/library/spacecraft-homes/` and re-copying `../spacecraft-plans/*.json` over `spacecraft-plans/` (plans learn from edits).
- A send from v4 goes to the same Roster sandbox as v3's. Use test IDs only (`Ben-T-30200000NN`) and restore the `baseline` save point after.

## How v3 works (what we are stripping)

**It is a browser app with no build and 35 plain scripts of its own (plus five vendored libraries in `js/lib`) sharing globals** (`layer` = the Konva canvas, `MODULES`, `quoteTotals()`, `currentCustomer` …). The load order in `editor.html` matters. Node never runs it; the Python server only serves files and two small stores.

```
Roster ID / TMP- ID ──► homes.js (start, save, open) ──► plan: plantrace.js, planstage.js, planedit.js,
                                                          openings.js, planlib.js (confirmed plans that learn)
                        brief (personas.js, Roster persona) ──► brain.js ──► design params
catalogue: data/hl_catalogue.js (SKU Creator) ──► hl_catalogue.js (SKUs → canvas modules, made to measure)
design:    hl_reveal.js (kitchen, wardrobes, living) + space_rules.js + kitchen_styles.js + hl_grades.js
           options.js (A, B, C) · unit_tools.js (replace, resize) · finder.js (search) · edit3d.js
quote:     editor.js (quoteTotals: list → discount inside the band → payable; held at the margin floor) · quote_summary.js
views:     editor.js (2D) · view3d.js (dollhouse) · walk3d.js · light3d.js · photoreal.js
lock:      lock.js ──► cutlist.js + cutopt.js (BOM, cut list on 8×6 sheets) ──► roster_link.js ──► Roster
chat:      chat.js (Claude proposes edits; dry-run price impact; Apply/Discard/Undo) via claude_client.js
```

### The handoffs, as they actually work

| Handoff | Code | Direction and what moves |
|---|---|---|
| **SKU Creator → v3/v4** | `catalogue_sync.js`; files written by SKU Creator's `export:spacecraft` | Numbered catalogue releases land in `data/`; the app polls `hl_catalogue_release.json` and offers Reload; discontinued SKUs stay visible and **block Lock** until replaced; `catalogue_impact.json` lists homes to fix by designer. The release also carries each unit's width range, cut cost and the margin policy |
| **Roster → app** | `homes.js` `rosterAll`, `rosterFull`, `startFromRoster`, `traceShared` | `GET /api/orders`, `/api/orders/:id?full=1`, `/api/files/:sha`: the customer, site, BHK, brief, and the floor plan file the customer shared (traced and matched to a confirmed plan) |
| **App → Roster** | `roster_link.js`, `lock.js` | `POST /api/events` on the order: `design.version` (rooms, units, sizes, cost per unit), `quote.version` (money, plus the quote in Timeline's `quote.v1` shape), and for a locked version `quote.used` and `bom.version` with the cut plan. `POST /api/files`: the 2D plan and the 3D room renders. `nextVersion` numbers after Roster's own. The same file runs in Node for Roster's showcase script |
| **Journey player → app** | `journey.js` ↔ `serve.py` queue | `npm run play` queues steps (`open`, `trace`, `confirmPlan`, `reveal`, `options`, `pick`, `lock`, `send`); the open tab polls `/api/journey/next` every second, runs the step on screen, and answers. **This is already a command interface to the engine, and it is the seam the agent will use** |
| **App → AEO website** | (by hand) `web/scripts/spacecraft-capture.js` pasted in the console | Template homes and plan images for the website's estimates |
| **Timeline** | none directly | Reads the quote Roster holds |
| **Claude** | `claude_client.js`, `chat.js`, `plantrace.js` | Browser-side, key from `spacecraft-claude-key.js`: design chat (structured edits), floor-plan reading |

### Rules baked into v3 that v4 must keep

- Every session is a customer's home opened by a Roster or `TMP-` ID, never a base plan.
- Only unnamed rooms, no main door, no way in and overlaps block *Finalize plan*; printed-plan differences are warnings.
- Kitchen base units and vanities are BWR plywood at the least; sheets are 8×6 (2440×1830); fillers and made-to-measure widths stay inside each SKU's range.
- Lock refuses while any unit is discontinued; the margin floor holds the discount; customers never see margin.
- Autosave 3 s after any change; open a Roster ID through `SCHomes.openById`, never `startFromRoster`.

## Where to cut

The engine is good and does not need rewriting; what has to go is the human-operated surface. Done on 14 Oct 2026: one command door (the agent's tools on the engine's own functions), the inputs (chat, voice, images), the designer chrome hidden, customer-safe rules in the agent's instructions, and lock and send as things the agent does on a clear yes. Still to do: the list under **Next** above.

Decided by building it, for now: the agent runs in the browser tab on the engine as it is (simplest, and every v3 rule keeps holding). Still PD's: whether the customer ever sees the canvas or only pictures the agent sends, whether the engine later moves to a server, and when the Roster hand-off may be live.

## Also here

`agent/` (superseded) is documented in its own header comments: ten tools (`agent/server/tools.mjs`), rectangle rooms, list prices only. 6 tests, no key needed. Its server calls the API with plain `fetch`, unlike the rest; it goes when PD says.
