# SpaceCraft v4 for visitors: PRD

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Status: active, 37 features built, 4 partial, 1 planned (from the "For visitors", "Societies" and "Room styles in a visitor's home" rows of prototype-4's SPEC.html, 8 Dec 2026). Version scope: `prototype-4/external/` (127.0.0.1:5212) and the society files in `SpaceCraft Alterego/societies/`. Spec: [prototype-4/SPEC.html](../../prototype-4/SPEC.html) (shared with the design agent); folder guide: [prototype-4/external/README.md](../../prototype-4/external/README.md).

Other SpaceCraft documents: [ONE-PAGER.md](ONE-PAGER.md), [PRD-v3-designer-canvas.md](PRD-v3-designer-canvas.md) (the canvas that designs and draws every visitor home), [PRD-v4-design-agent.md](PRD-v4-design-agent.md), [PRD-v5-plan-lab.md](PRD-v5-plan-lab.md) (the plan lab and the public flow modules this version runs), [PRD-deploy.md](PRD-deploy.md).

## 1. Summary

- The SpaceCraft prototype seen from outside (PD, 1 Nov 2026): a visitor finds their apartment society, signs in, picks their flat, says how they live, and their home opens designed, dressed from the catalogue and drawn in 3D. They change it by tapping or talking.
- 11 societies are open, 201 layouts traced, 198 of them checked and public (counted from `societies/*.json`, 15 Nov 2026); 112 societies in 9 cities can be searched.
- Every home is designed by SpaceCraft v3's engine and drawn by v3's own canvas page in a headless Chrome on this Mac. The visitor gets a packed scene and one ballpark, never a code, a unit's price or a catalogue name.
- Each public home's first draft (2D and 3D), both ways round, is made ahead and sent at once on a first open (PD, 14 Nov 2026).
- Behind it, `/admin` and `/lab` (this Mac only) add societies: Claude makes a first cut of each builder's sheet, a person corrects it in v5's plan lab and makes it public.
- Since 15 Nov 2026 it designs, prices and draws on SKU Creator V2's whole catalogue when that export is there (`SC4X_CATALOGUE=v1` keeps V1).
- Since 21 and 22 Nov 2026 it answers at once: a layout picked moves the pieces already in the 3D within a second, every room's other layouts are made ahead with the draft, and a look only repaints the home in the browser (about 2 s), never designs it again.
- Nest (PD, 16 Nov 2026) is the design agent's face: it narrates the plan and the design's own decisions while a home is made, then gives tips and nudges. Each home's first look leans to what is trending in its city (partial: most trending shades have no colour in the library yet).
- The SpaceCraft Showroom (`showroom/`, 127.0.0.1:5214, PD 24 Nov 2026) is its simple sibling: a flat's rooms in a few fixed looks as pictures made ahead, with no designing, prices or chat while a visitor looks. It uses this version's engine and 3D to lay and draw each set; its own spec is [showroom/SPEC.html](../../showroom/SPEC.html).

## 2. Goals and non-goals

Goals:
- A visitor sees their own flat designed in 3D within seconds of opening it, with no expertise and no material names.
- A change shows in the 3D within about a second, and a look within a few seconds (PD, 21 Nov 2026: "the purpose of this particular interface").
- No space left blank: every room has its main piece where the builder's sheet names it (PD, 7 Nov 2026: "it cannot have any space for error").
- Every change the visitor asks for is checked by SpaceCraft before it is made; anything large waits for their yes (PD, 2 Nov 2026).
- Nothing of SpaceCraft's data reaches a visitor except one ballpark and their own budget.
- Adding a society is fast: Claude's first cut, a person's correction, public.

Non-goals:
- Going online. Serving the public half off this Mac is PD's call; the builder's photographs need the builder's say-so first.
- A real OTP: the code is always 1234 and no SMS goes out.
- Keeping a visitor's home on the server (planned), a breakdown of prices, unit codes, or a visitor picking materials by name.
- Editing walls: a visitor changes uses, layouts, looks and pieces, not the plan.

## 3. Users and personas

| Who | What they do |
|---|---|
| Visitor (a flat buyer in a Prestige society) | Searches their society, signs in, finds their flat, answers how they live, looks around in 3D, changes looks, layouts and pieces by tapping or talking, asks for a designer |
| Visitor whose society isn't open | Sees what is known, opens the nearest home like theirs, taps Open my society |
| Plan tracer (PD or Claude, on this Mac) | Adds a society on `/admin`, runs Claude's first cut, corrects it in `/lab`, makes it public; each check records who made it |
| PD | Decides which societies open, what is public, the themes, and when (if ever) it goes online |

## 4. Scope

In: the society directory and pages, sign-in, flat finder, how-you-live brief, the designed home in 2D and 3D (villas floor by floor), themes, colour stories, city trends and room styles, pieces as photos, the four-step conversation and Nest, room layouts by tapping, one ballpark, shared links; `/admin` and `/lab` for societies; first drafts, room layouts and looks made ahead; the rooms check; a home's 3D as a GLB for the Showroom's pictures.

Out: the design agent on :5210 (its own PRD); v5's removed kitchen widget and home page; anything sent to Homebook (a visitor's design is not handed to a lead yet); the Showroom's own page, maker and Blender studio (its own spec).

## 5. Epics and stories

42 tracker rows: 42 stories in 6 epics. No dropped rows.

### Epic E1: Finding your society and your flat

Goal: any visitor reaches their own flat in a few taps, and a shared link opens the same home.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E1.S1 | As a visitor, I want to pick my society and my flat and see my home designed, so that I see my own home, not a sample. | Flat by tower and number, or layout from drawn plans with carpet area and flats; opens in 3D and plan with the sheet's room names, looks, one ballpark, Talk to a designer; Flip for mirror flats. `external.test.mjs` tests 1, 2, 6, 9 | Built | 2026-11-01 | `external/web/`, `server/server.mjs`, `server/societies.mjs` |
| E1.S2 | As a visitor, I want to search every society by name, township, area, city, builder or BHK, so that I find mine even with a typo. | 112 societies in 9 cities from the plan corpus, open ones first; forgives a letter off; Bengaluru by a schematic map of its parts; filters; the last home opened offered first | Built | 2026-11-02 | `scripts/directory.mjs`, `data/directory.json` (generated), `server/directory.mjs`, `web/app.js` |
| E1.S3 | As a visitor, I want to see my society's real building, so that I know it's mine. | The builder's own photograph on its card, search, page (with whose photo it is) and sign-in; open societies take turns in the hero; a drawn picture where there is none | Built | 2026-11-11 | `scripts/photos.mjs`, `data/photos/` (not in git) |
| E1.S4 | As a visitor whose society isn't open, I want what is known, a home like mine and a way to ask for it, so that I still get something now. | BHK, homes, acres, keys date; the nearest open layout with as many bedrooms, said plainly; Open my society adds to a count with no contact details, listed on `/admin` | Built | 2026-11-02 | `server/directory.mjs`, `web/app.js`, `web/admin.js` |
| E1.S5 | As a visitor, I want my society and my home to have their own address that keeps my design, so that I can share it and refresh safely. | `/meridian-park`, `/aspen-greens/b1`, `/flip`; title, description and picture when shared; design in `?d=`; tokens signed with a secret kept across restarts; search engines asked to stay out | Built | 2026-11-02 | `server/server.mjs` `pageMeta`, `server/secret.mjs`, `web/app.js` |
| E1.S6 | As PD, I want a society, a home or a shared link to open only after a mobile number and a one-time code, so that the journey is shown as a customer lives it. | Search is open; the design, talk, society page, flats and pieces are refused without a session; the code is always 1234, no SMS; a signed cookie for the browser session (12 h at most) holding only the last four digits; Sign out | Built | 2026-11-02 | `server/auth.mjs`, `web/app.js` |
| E1.S7 | As a visitor, I want a front door with a real home turning in 3D, so that I see what I'll get before I search. | Landing page with a home in 3D and search, society page with its numbers, flat finder, layout pictures, the home as a full stage; HomeLane's brand fonts and colours | Built | 2026-11-02 | `web/index.html`, `app.js`, `style.css` |

### Epic E2: Your home, designed for how you live

Goal: the home is dressed from the whole catalogue by the visitor's answers, fits their budget and leaves no room empty.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E2.S1 | As a visitor, I want to say how we live before the home opens, so that it is designed for us. | Who moves in, cooking, the bedroom at night, how finished, sofa, dining set and bed from photos, a budget or not sure; becomes SpaceCraft's brief; the rules dress the home (liked pieces where they fit, curtains, false ceiling, TV wall, appliances, study desk, wardrobe insides, fans, lights, ACs); no budget fitted unless given | Built | 2026-11-02 | `server/brief.mjs`, v5 `server/public/worker.mjs`, `view.mjs` |
| E2.S2 | As a visitor, I want to see what is in my home and swap the main pieces by photo, so that I choose by sight. | Counts of units, furniture, windows dressed, ceilings, fans, lights, ACs; sofa, coffee table, easy chair, dining set, main bed as photos; a piece too big is said plainly; the ballpark says the date of its prices | Built | 2026-11-02 | `web/app.js`, `server/talk.mjs` (`show_pieces`, `change_brief`) |
| E2.S3 | As a visitor, I want every room to have its main piece where the sheet names it, so that no space is blank. | A living space (living, dining, family parts with no wall between) planned as one room with sofa, TV and a dining set where a part is a dining room or it is 150 sq ft or more; `npm run rooms` designs all 198 public homes and fails a room without its main piece (release gate `v4rooms`) | Built | 2026-11-07 | `prototype-3/js/space_rules.js`, `external/scripts/rooms.mjs` |
| E2.S4 | As a visitor, I want HomeLane's TV walls and foyer units as photos to say yes to, so that I get a designed piece, not loose parts. | A TV wall takes the TV unit's place; a foyer unit is fitted to the foyer wall in the shoe rack's place, or I am told it doesn't fit; pictures drawn from their own models; a card never claims a preset that wasn't laid | Built | 2026-11-02 | `server/brief.mjs`, `server/bake-page.js`, `prototype-3/js/rules_complete.js` |
| E2.S5 | As a visitor, I want to give a budget for the whole home in ranges or words, so that the design fits what I'll spend. | "under 20 lakh", "15 to 18 lakh", "1.2 crore"; fitted within its top as every first design is; well under its bottom, more is finished a level at a time; the card says it fits or that even the leanest comes to more, never a total | Built | 2026-11-02 | `server/talk.mjs` `check`, `server/brief.mjs` |
| E2.S6 | As a visitor, I want my washrooms laid from the builder's sheet, so that the WC, basin and shower are where they really are. | Claude reads each washroom's WC (wall, inset or standalone), basin, shower area and tap-line wall, under 2 cents a washroom; saved on the trace; drawn on the plan and in 3D; v3 lays the vanity and a cabinet over a wall-set WC. 712 washrooms read for about $12; four Southern Star layouts read nothing | Partial | 2026-11-09 | `server/firstcut.mjs` `fixturesPass`, `server/societies.mjs`, `scripts/fixtures-all.mjs` |
| E2.S7 | As PD, I want visitor homes designed, priced and drawn on SKU Creator V2's catalogue, so that visitors see what will really run. | V2's engine export when present, else V1; `SC4X_CATALOGUE=v1` keeps V1; only in v4's own processes (the gate and AICore keep V1); each theme's sofa in its fabric at V2's price; its 3D baked on the same catalogue | Built | 2026-11-15 | `server/catalogue-pick.mjs` |

### Epic E3: Looks, themes and play

Goal: each home has its own look by its size, and trying looks feels like a game.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E3.S1 | As a visitor, I want my home to open in its own theme, so that it doesn't look like every other home. | The whole-home looks are v3's eight living themes; a home's own one is picked by its size (functional under 1,000 sq ft, balanced to 1,499, classy from 1,500 and villas) and by the home; each look's kitchen and wardrobes are HomeLane's own designs from homelane.com's galleries (since 22 Nov 2026); each bedroom its own wardrobe, never the kitchen's colour; every room painted with a feature wall; never white unless asked. `external.test.mjs` test 8; `engine/test/rules.test.mjs` tests 9 to 11 | Built | 2026-11-14 | `server/themes.mjs` (reads `prototype-3/js/living_themes.js`), `server/brief.mjs`, `server/bake-page.js` |
| E3.S2 | As a visitor, I want each look to be a colour story through the whole home, so that paint, sofa, tables, curtains and rugs go together. | Picked on Looks by palette; living paint and each bedroom its own shade; pieces chosen by the colour in their names; a liked photo keeps its place. Not yet: the sofa's colour (the catalogue lacks it), bed linen | Partial | 2026-11-07 | `server/brief.mjs` (`STORIES`), `server/server.mjs` `storyOf`, `rules_complete.js` |
| E3.S3 | As a visitor, I want to find my style in five taps, be surprised, and see how much of the home is mine, so that it is fun. | Find your style (two stories a round, the most picked laid), Surprise me (undoable), a "Your home is N% yours" ring over five steps | Built | 2026-11-07 | `web/app.js` (`play`, `askFor`, `drawProgress`) |
| E3.S4 | As a visitor, I want my home's look to lean to what homes in my city choose now, so that the first look feels current. | HomeLane's closing quotes of the last six months by market, room and first-quote band (last three months against the three before); of the home's size's themes, the nearer to its city's trending shades the likelier; kitchen base and wardrobes take trending shades about as often as the city's customers do, in the finish family they take at that budget; medium tones only, never white, a wardrobe never the kitchen's colour; a visitor's picks win. Most trending shades have no colour in the library yet (25 filed in SKU Creator V2 for approval), so Bengaluru and Pune homes change little | Partial | 2026-11-21 | `server/trends.mjs`, `data/city-trends.json` (from `scripts/city-trends.sql`) |
| E3.S5 | As a visitor, I want a new look to repaint my home at once, so that trying looks costs no wait. | A home is designed once, in its own look; its 3D is drawn once with every look the page offers made ahead (whole-home, kitchen, wardrobe and TV looks, and each whole-home look's walls room by room); finishes go by signed tokens and the browser swaps them on the scene it has, about 2 s; a look asked for in Ask repaints the same way. Not yet in a look: the sofa's fabric, the dining set's wood, the counter and the papers | Built | 2026-11-22 | `server/bake-page.js` (`lookPasses`), `server/server.mjs` (`designAnswers`, `stylesOf`, `wallsOf`), `web/house3d.js` (`paintLooks`), `web/app.js` |
| E3.S6 | As a visitor, I want a room laid in one of a few curated styles, so that it looks designed, not assembled. | The answers can name a room's style by its label (`answers.roomStyles`; only v3's styles, `prototype-3/js/room_styles.js`); the design is laid in it and its 3D shows the style's wardrobe, TV wall and kitchen; renders light a room in warm white with clear glass onto a soft sky. No style picker on the visitor's screen yet: PD keeps fifteen of each type first | Partial | 2026-11-23 | `server/server.mjs` (`designLayout`, `v3Looks`), `server/themes.mjs` (`roomStyles`) |

### Epic E4: The home in 3D and in plan

Goal: the visitor sees their home exactly as v3 draws it, quickly, with nothing of the catalogue in it.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E4.S1 | As a visitor, I want my home in 3D as SpaceCraft draws it, so that it looks real. | v3's canvas page draws it in a headless Chrome on this Mac; a packed scene with no name, code, price or model file; dollhouse, walk at eye level, Daylight, Evening, Neutral; about 25 s the first time a session, 9 s after, about 1 MB sent. `scene.test.mjs` (release gate `v4ext-3d`) | Built | 2026-11-02 | `server/render3d.mjs`, `server/bake-page.js`, `web/house3d.js` |
| E4.S2 | As a visitor, I want the plan drawn as v3 makes one, so that doors and open spaces are where they are and I can walk everywhere. | Openings on shared walls on both rooms; open edges with no wall inside one room; v3's symbols; the walk reaches every room and balcony; the admin check lists rooms with no way in; the plan shows while 3D is drawn | Built | 2026-11-02 | v5 `server/public/plan.mjs` (`asV3`), `web/app.js` (`walls2d`), `bake-page.js`, `house3d.js` |
| E4.S3 | As a villa owner, I want my home on more than one floor, with stairs, so that I see the whole house. | Aspen Greens' four villas; floors split from the sheet and laid over each other; each floor designed and put together (rooms numbered up, ballparks added, a budget split by area), each told the beds, papers and bedrooms of the floors below so none repeat (15 Nov 2026); v3's staircase placed in the stair hall; viewer stacks floors; the walk climbs the stairs | Built | 2026-11-02 | `server/societies.mjs` (`floorsOf`), `server/server.mjs` (`designLayout`), `server/stairs.mjs`, `web/house3d.js` |
| E4.S4 | As a visitor, I want my home's first draft ready when I open it, so that I don't wait a minute or two. | Every public layout, both ways round (396 drafts), designed and drawn ahead and sent at once; changes are designed on the draft; an out-of-date draft is still sent and remade in the background, most opened first, only while the Mac isn't busy. `external.test.mjs` test 7; `npm run first-cuts` | Built | 2026-11-14 | `server/firstcuts.mjs`, `server/server.mjs`, `server/render3d.mjs`, `scripts/first-cuts.mjs` |
| E4.S5 | As a visitor, I want a change to show in the 3D at once, so that playing with the home feels live. | A layout picked is laid within a second, the pieces already drawn moved, turned and resized in the browser and anything new a plain box, the exact scene following from the server; a design asked for again comes from the server's store; a second Chrome draws only visitors' scenes; the 3D steps its quality down on a slow machine (`?quality=low`). Aston Park E5: about 1 s, was about a minute | Built | 2026-11-21 | `web/house3d.js` (relay), `server/render3d.mjs` (lanes), `server/server.mjs` |
| E4.S6 | As PD, I want a home's 3D as one file the Showroom can photograph, so that its pictures show the home exactly as SpaceCraft lays it. | A first draft (or a design given) as one GLB in the looks the page shows, drawn by v3 in the headless Chrome behind visitors' scenes; Blender photographs each room (a level camera placed from the pieces, sun through the room's window, a view outside) and stages it (art, lamps, rug, plants, counter things; 3D only, never priced); a kitchen in a room style shows its style. Driven by `showroom/make/design.mjs` | Built | 2026-11-24 | `server/server.mjs` (`homeGlb`), `server/render3d.mjs` (`glb`), `server/bake-page.js` (`SC4X_GLB`), `scripts/blender/render.py`, `scripts/blender/staging.py` |
| E4.S7 | As a visitor, I want to see a room of my design as a real photo I can look round and walk from, so that I know how it will feel before I commit. | A room's card has See it real: the room as the design is now (its looks and changes), made on this Mac as a 360 picture in Blender (Cycles, chosen by measuring), one for each part of a living space, from eye height at a good spot, holding only what the quote holds; one render at a time, the card saying the visitor's place in line and how far theirs has got; the viewer drags or follows the phone's turn, pinches to look closer, and has an arrow on each door to a room with a view of its own (through a passage or foyer too), tapping it walks there (through a door, facing that room's bed or pieces); only the rooms we design offer it (no toilet, balcony or utility); nothing in what is sent names a code, price, catalogue item or file | Built | 2026-12-10 | `server/renders.mjs`, `server/server.mjs` (`renderPrep`, `/api/renders`), `scripts/blender/render.py` (`pano`), `web/pano.js`, `web/app.js` (`drawReal`) |
| E4.S8 | As PD, I want room views paid for with credits, so that what each visitor costs us on this Mac is bounded. | 5 room views a visitor (`SC4X_RENDER_CREDITS`), one a room whichever engine; a failed or cut-short render gives its view back; the same design asked again costs nothing; at none left the card says so kindly and the server refuses (402); kept against the sign-in, so signing in again starts again with 5; each picture served only to the account that asked; the real limits are PD's | Built | 2026-12-10 | `server/renders.mjs` (credits), `server/auth.mjs` (`accountOf`) |
| E4.S9 | As PD, I want a second engine that makes a still of our 3D photoreal with an image model, checked against our still, so that I can choose it once I pick a vendor. | `SC4X_RENDER_ENGINE=ai`: our still (Blender), Claude's instruction from it and the room's pieces, the image model through a provider, Claude's check beside our still refusing anything added, removed or changed (one retry, then the credit back); `mock` on this Mac until PD picks a vendor; Google's Nano Banana 3 on Vertex AI recommended (`docs/render-vendors.md`) and written against its published API, off until PD saves its key; the server reaches only this Mac, Claude's API and that vendor while it is on | Partial | 2026-12-10 | `server/render-claude.mjs`, `server/providers/`, `server/egress.mjs`, `scripts/blender/grade.py` |

### Epic E5: Talking with your home

Goal: the visitor changes the home in plain words or taps; Claude only proposes, SpaceCraft checks, the visitor confirms.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E5.S1 | As a visitor, I want to talk with my home and have each change checked and shown before it is made, so that nothing surprises me. | Four steps: Claude proposes with its tools (or asks one question with tap choices); SpaceCraft checks each on a copy; a card built from that check (never from Claude's words) says what changes room by room and the range after; small changes made at once with Undo; a room used otherwise, the home dressed again, a budget, the plan flipped, several changes, anything taken out, a range moving more than ₹1L, or a guess wait for Make this change. `external.test.mjs` tests 12, 13 | Built | 2026-11-02 | `server/talk.mjs`, `web/app.js` |
| E5.S2 | As a visitor, I want to ask for a room's layout by plain name, so that I can move the bed or change the kitchen's shape by saying so. | Claude reads each room's layouts by name and lays one by number; shows the room; undoes the last change; every change on a trail, struck through when undone | Built | 2026-11-02 | `server/talk.mjs`, v5 `server/public/worker.mjs` |
| E5.S3 | As a visitor, I want to tap a room and see its layouts drawn as plans, so that I choose one by sight. | The room's card with its size and each layout drawn as a plan (walls, doorways, windows, sofa, TV, dining set named), the current one first; never a blank card while drawing | Built | 2026-11-07 | `web/app.js` (`drawRoomCard`, `pickLayout`), `server/server.mjs` (`preview`, `roomSlice`) |
| E5.S6 | As a visitor, I want a room's other layouts ready when I tap it, so that I never wait for them to be drawn. | Every room's other layouts designed on the first draft and kept in it, sent with a first open and shown at once on its card; their 3D drawn ahead as they are previewed, an exact scene in about 0.2 s once drawn (PD, 22 Nov 2026: "Keep all the options pre-done") | Built | 2026-11-22 | `server/server.mjs` (`previewsOf`, `makePreviews`), `web/app.js` (`keepPreviews`) |
| E5.S7 | As a visitor, I want a design agent that tells me what it is doing and noticed, so that the wait and the home feel looked after. | Nest, a living pod: while a home is designed it reads the builder's plan and the answers back, then plays the design's own decisions room by room; opens with what it noticed and did, each with a next step; says when other layouts are ready; one tip a room as the visitor walks in; a nudge after a quiet minute (three a visit); Ask's replies are Nest's. Only the home's own facts, no codes or prices | Built | 2026-11-16 | `web/app.js` (Nest, `workLines`), `index.html`, `style.css` |
| E5.S4 | As a visitor on a phone, I want one clean screen, so that the house stays in view while I use the panel. | House full screen; one panel (Rooms, Looks, Pieces, Price, Ask); beside the house when wide, a sheet over its foot on a phone (peek, half, nearly all) | Built | 2026-11-07 | `web/index.html`, `style.css`, `app.js` |
| E5.S5 | As PD, I want a test set of messages as visitors type them, so that the chat is right before anyone uses it. | 85 messages (vague, Hindi and Hinglish, several asks, out of scope, fishing for prices) on three real homes, scored on what Claude proposes and says; about $1.20 a run, run by a person. 2 Nov 2026: 85 of 85 after fixes, median 3.0 s a reply | Built | 2026-11-02 | `test/talk-cases.mjs`, `scripts/eval-talk.mjs` (`npm run eval:talk`) |

### Epic E6: Societies as data, traced and checked

Goal: a society's sheets become public homes quickly, every check names who made it, and corrections teach the first cut.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E6.S1 | As a plan tracer, I want one file a society with each layout's facts, sheet, trace, plan and who checked it, so that a society is easy to add and audit. | `/admin`: add from the plan corpus or by hand, upload a sheet, Claude's first cut (rooms, doors, windows, facts: type, carpet area, towers, flats), correct in `/lab`, make public. `external.test.mjs` tests 5, 14 | Built | 2026-11-01 | `server/societies.mjs`, `server/firstcut.mjs`, `web/admin.*` |
| E6.S2 | As a plan tracer, I want each floor's doors and windows read again from its panel enlarged, so that small villa floors aren't missing doors. | Claude reads only openings against the traced rooms; Aspen's villas went from 6 to 12 openings to 31 to 35; `npm run openings` | Built | 2026-11-02 | `server/firstcut.mjs` (`openingsPass`), `scripts/openings-pass.mjs` |
| E6.S3 | As PD, I want Claude's first cut kept beside the person's plan and the differences counted, so that the first cut can be measured and improved. | `npm run corrections` writes each person-checked layout to the plan corpus with what changed; `npm run trace:score` re-cuts and counts what a person would still change. `external.test.mjs` tests 15, 16; eval `v4-visitor-firstcut` | Built | 2026-11-01 | `server/compare.mjs`, `scripts/corrections.mjs`, `scripts/trace-score.mjs` |
| E6.S4 | As PD, I want all of The Prestige City open, so that a whole township can try it. | Eden Park (8), Aston Park (13), Fernvale (14), Eaton Park (23) beside Meridian Park, Avalon Park and Aspen Greens; traced in one go by `first-cut-all.mjs`, corrected by Claude; buildings with their own towers ask building and tower; a duplex laid floor by floor. About $13. `external.test.mjs` test 3 | Built | 2026-11-05 | `scripts/first-cut-all.mjs` |
| E6.S5 | As PD, I want Prestige Pine Forest open, so that homes with a studio work. | 9 layouts; a 3-bed flat and its studio as one home with two front doors, the flat's kitchen designed, the studio a bedroom. About $2.85. `external.test.mjs` test 4 | Built | 2026-11-06 | `societies/prestige-pine-forest.json` |
| E6.S6 | As PD, I want Prestige Raintree Park open, so that flats are found by the project's Numbering Plan. | 37 layouts, 3 to 5 BHK, refuge floors; flats the sources disagree on open no plan. About $8.50 | Built | 2026-11-06 | `societies/prestige-raintree-park.json` |
| E6.S7 | As PD, I want Evergreen open, so that a type's floors are the ones all its flats share. | 38 layouts, 1 to 4 BHK; 1,905 of 2,000 flat-floors open a plan, the rest say pick the layout. About $9.60 | Built | 2026-11-06 | `societies/evergreen.json` |
| E6.S8 | As PD, I want Prestige Southern Star open, so that flats come from every sheet's title. | 41 layouts from 67 sheets (one a type); 1,548 flat-floors open a plan. About $9.70 | Built | 2026-11-06 | `societies/prestige-southern-star.json` |
| E6.S9 | As PD, I want more Prestige societies, voice and photos in the conversation, and a visitor's home kept, so that it grows. | Each society: add from the corpus, Claude's first cut, the lab | Planned | 2026-11-01 | `prototype-4/SPEC.html` |

## 6. Workflows

From the external README and checked against `server/server.mjs`, `auth.mjs`, `talk.mjs`.

1. **Find your society.** Search or browse (`/api/directory`, no sign-in). An open society goes to its page; a closed one shows what is known, a home like theirs and Open my society.
2. **Sign in.** Opening a society, a home or a shared link asks for a mobile number and the code (`/api/auth/otp`, `/api/auth/verify`); the gated routes refuse without the session cookie.
3. **Your flat.** Tower and flat number (or building and tower), or the layout from its picture. A flat the sheets leave out says so.
4. **How you live.** Asked while the first draft loads, Nest reading the plan and the design's decisions aloud; the answers become the brief and ride in the address.
5. **Your home.** The first draft is sent at once (`/api/home/design`) with every room's other layouts, 3D from `/api/home/scene/...` with every look made ahead; dollhouse, walk, plan, Flip, In your home, the ballpark. A look tapped or asked for swaps its finishes on the scene in the browser (`/api/finish`); it never designs the home again.
6. **Talk or tap.** A message goes to `/api/home/talk`: Claude proposes, SpaceCraft checks on a copy, a card confirms; small changes apply at once with Undo, large ones wait for yes. Tapping a room shows its layouts as plans, made ahead; one picked moves the pieces in the 3D within a second and the exact scene follows.
7. **Add a society (this Mac).** `/admin`: add from the corpus or upload a sheet; Claude: first cut (about 45 s and 10,000 tokens a sheet), openings pass for a villa; correct in `/lab`; This plan is right or Make public, recording who checked; `npm run first-cuts -- <society>` makes its drafts.
8. **After a code or rules change.** Drafts made with old code are still sent and remade in the background after the server restarts; `npm run rooms` and the release gate's `v4ext`, `v4ext-3d` and `v4rooms` check the homes.
9. **Pictures for the Showroom (this Mac).** The Showroom's `make/make.mjs <flat>` lays each set with this version's `designLayout`, takes its 3D as one GLB (`homeGlb`) and photographs each room in Blender (`scripts/blender/render.py`, `staging.py`).
10. **City trends.** `scripts/city-trends.sql`'s two read-only queries are run on HomeLane's warehouse through a Claude session's warehouse connector (this Mac has no warehouse login) and their rows written into `data/city-trends.json` by hand; `server/trends.mjs` reads it when a first look is picked.

## 7. Data

| Data | Where | What it holds |
|---|---|---|
| Society files | `SpaceCraft Alterego/societies/<slug>.json` (11 files) | Society facts (name, township, builder, city, homes, towers, flat numbering) and layouts: type, BHK, carpet area, flats, sheet, printed labels, trace, plan, status (198 checked, 2 draft, 1 hidden), check, who checked, first cut, fixtures |
| Directory | `external/data/directory.json` | Every searchable society; generated by `npm run directory` from the plan corpus |
| Building photos | `external/data/photos/`, `data/photos.json` | Builder's photographs; not in git |
| First drafts and 3D scenes | `~/.protos/spacecraft-visitors/first-cuts`, `.../scenes` | Made ahead, each draft with its rooms' other layouts and each scene with every look; visitors' changed homes the newest 400; finish pictures by token under `scenes/fin`; GLBs for the Showroom |
| City trends | `external/data/city-trends.json` | Closing quotes' main shutter shades by market and room, recent three months against the three before, as shares in per cent, and finish families by first-quote band; no customer; from `scripts/city-trends.sql` |
| Tokens' secret | `~/.protos/spacecraft-visitors/token-secret` | Secret: never printed or copied |
| Asks to open a society | `~/.protos/spacecraft-visitors/asks.json` | A count, no contact details |
| Builder sheets | `plan-corpus/prestige/`, `plan-corpus/uploads/images/` (not in git) | This Mac only; never sent to a visitor |
| Corrections | `plan-corpus/prestige/corrections/` | Generated by `npm run corrections` |
| A visitor's design and answers | The address (`?d=`) and the visitor's browser | Rooms' uses, sealed layouts, looks, the brief |
| Session | A signed cookie, 12 h at most | The number's last four digits only |

The generated [ER.md](ER.md) does not yet model these files; this table is the record for now.

## 8. Non-functional requirements

- **Local only.** Binds 127.0.0.1:5212; `npm run public` (`SC4X_PUBLIC=1`) serves only the visitor half, with `/admin`, `/lab` and the builder's sheets gone (`external.test.mjs` test 10). Putting it online is PD's call (CLAUDE.md).
- **Public boundary.** One ballpark (woodwork, plainest to finest grade, whole ₹50,000s, with the date of its prices) and the visitor's own budget; no unit, room or line price, code, catalogue name, brand or builder's sheet. Pieces go out as unguessable ids. Every reply loses other money and codes. `npm test` scans every visitor response and the 3D scene.
- **Same origin only**, a content lock on what each page may load, and limits per address on design, talk and preview calls (`SC4X_DESIGN_LIMIT`, `SC4X_TALK_LIMIT`, `SC4X_PREVIEW_LIMIT`). `external.test.mjs` test 11.
- **Sign-in is a prototype**: code 1234, no SMS, no number kept.
- **Secrets.** Claude key from `spacecraft-claude-key.js` or `ANTHROPIC_API_KEY`; the token secret in `~/.protos/spacecraft-visitors/`. Neither printed nor copied.
- **Claude cost.** Talk: `claude-opus-5-5`, effort low (env `SC4X_TALK_MODEL`, `SC4X_TALK_EFFORT`). First cut about 20 cents a layout; washrooms under 2 cents each; societies so far about $2.85 to $13 each; `eval:talk` about $1.20 a run; ADLC evals capped at $1 (first cut) and $2 (talk).
- **Without a key** the page still designs and changes looks; the conversation says it can't talk. Without Chrome (`SC4X_3D=0`) it shows the plan only.
- **Performance.** First open is the draft, at once; a change is designed and drawn whole (seconds to a minute); a big home has up to 90 s to design; a talk reply median 3.0 s (2 Nov 2026). Drafts are remade only while the Mac's load is under 60% of its cores.
- **Customers.** Never pick materials, finishes or hardware by name; white only when the visitor asks, never default or first (PD, 16 Oct 2026); the baseline rules for every home ([25_baseline_rules.md](../../prototype-3/docs/25_baseline_rules.md)).

## 9. Dependencies and interfaces

| With | What | How |
|---|---|---|
| SpaceCraft v5 | The public flow modules, catalogue reader, key reader, plan lab page | Imports `prototype-5/server/public/plan.mjs`, `designer.mjs`, `worker.mjs`, `looks.mjs`, `view.mjs`, `layouts.mjs`, `server/catalogue.mjs`, `server/key.mjs`, `web/tracedplan.mjs`; serves `web/lab.html`, `lab.js` on `/lab` |
| SpaceCraft engine | Designs every home in a worker sandbox | `engine/index.mjs` through v5's `worker.mjs` |
| SpaceCraft v3 | Draws the 3D; themes, room styles, rules, room layouts, floors and stairs | `prototype-3/editor.html` in headless Chrome (via `tools/release/chrome.mjs`); `js/living_themes.js`, `js/room_styles.js`, `js/rules_complete.js`, `js/room_layouts.js`, `js/floors.js`; `js/lib/` at `/vendor/`; `data/thumbs/` for photos |
| SpaceCraft Showroom | Takes this version's design and 3D for its pictures | `showroom/make/design.mjs` imports `server/server.mjs` (`designLayout`, `homeGlb`); Blender runs `scripts/blender/render.py` and `staging.py` |
| HomeLane's warehouse | Closing quotes' shades for city trends | `scripts/city-trends.sql`, run through a Claude session's connector, written into `data/city-trends.json` by hand |
| SKU Creator (V2, else V1) | The catalogue | `prototype-3/data/v2/hl_catalogue.engine.js` when present, else `prototype-3/data/hl_catalogue.js` |
| Plan corpus | Sheets, reading rules, projects for the directory | `plan-corpus/prestige/` (`reading-rules.json`, `projects.json`, `plans.json`) |
| Claude API | Talk, first cut, openings and fixtures passes | `@anthropic-ai/sdk` from the server |
| Protos tools | Start, health, gates | `tools/lib.mjs` key `spacecraft4ext`; release gate `v4ext`, `v4ext-3d`, `v4rooms` |

Don't move or rename the society files, the corpus or the imported v5 modules: the Protos [README.md](../../../README.md) lists them under "Code that reaches into other folders".

## 10. Quality

- `external/test/external.test.mjs`: 37 tests, no key, no network (societies copied to a temporary folder, Claude a scripted stand-in, the engine for real). Release gate `v4ext`.
- `external/test/scene.test.mjs`: a home drawn by v3 in Chrome, its scene scanned for names, codes, prices and model files. Release gate `v4ext-3d`.
- `npm run rooms`: every public home's rooms furnished. Release gate `v4rooms` (its known findings are in `tools/release/known.json`).
- Evals (real Claude, a person runs them): `v4-visitor-talk` ($2 cap) and `v4-visitor-firstcut` ($1 cap) in [EVALS.md](EVALS.md); `npm run eval:talk` runs the full 85-message set.
- Shared engine suites and v5's `lab.test.mjs` (release gate `v5`) cover what it imports. Full list: [TESTS.md](TESTS.md).

## 11. Open questions and risks

PD's calls:
- Going online, and the builder's say-so on their photographs.
- PD's own check of the societies: most layouts carry Claude's check, not PD's (only Meridian Park's D2 and E8 were corrected by PD).
- The themes' contents are drafts for PD (`prototype-3/docs/23_living_and_dining.md`); each theme's TV wall presets are not laid yet; a textured shade can read paler in 3D.
- Ideas to pick next: a family vote on two looks by a shared link, a mood deck, the empty flat turning into the designed one.
- Room styles: which fifteen of each room type to keep, before a visitor gets a style picker.
- City trends: approving the trending shades' colours filed in SKU Creator V2, so Bengaluru and Pune homes follow their trend.
- Eaton Park's B4 sheet claims Tower 3 Series 01 as the B3 sheets do: left out for PD.
- Room views: the real limit per visitor (5 for now, reset by signing in again, since no number is kept), and whether Engine B goes on: the vendor, its account and its key (Google's Nano Banana 3 on Vertex AI recommended in `prototype-4/external/docs/render-vendors.md`).

Known gaps:
- Seven studio pantries with no units (v3 designs one kitchen a home); three rooms where walkway rules leave no place (Eden Park A1 and B2, Evergreen B2).
- Four Southern Star layouts whose traces sit off their sheets read no washroom fixtures.
- The colour story can't colour the sofa: the catalogue lacks each piece's colour. A look tapped repaints the units and walls, not the sofa's fabric, the dining set's wood, the counter or the papers.
- Door lessons written into the first cut made it worse, so they are off (`SC4X_TRACE_LESSONS=1` to measure again).

SPEC and docs against code:
- The Protos README's port table says the 3D scenes are kept in the system's temporary folder (`sc4x-scenes`); `render3d.mjs` keeps them in `~/.protos/spacecraft-visitors/scenes`, as the external README says.
- The Protos README's project row lists only the early open societies (Avalon Park, Meridian Park, Aspen Greens); 11 are open.
- Both v4 PRDs share one SPEC.html whose header and "At a glance" ("28 agent tools") describe only the design agent.

Risks:
- **Online exposure.** The public boundary holds by tests on this Mac; a real OTP, hosting and the photographs' rights are not solved.
- **Freshness.** A draft made with old code is still sent until it is remade, so a visitor can briefly see a home made before a fix.
- **Load.** The design worker and headless Chrome are one Mac; a release gate run beside the draft-maker has timed out on the biggest homes.
