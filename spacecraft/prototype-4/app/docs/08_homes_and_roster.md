# Start, Roster projects and homes done

**What this is:** how SpaceCraft starts a project, how it uses Roster (the OMS order book), and the library of homes done that every design is saved to, searched in and measured from. Code: `js/homes.js`; storage: `../serve-spacecraft.py`.

---

## 1. Starting SpaceCraft: every session is a customer's home

A session starts with **no plan on the canvas and no customer**. It opens a home by its **ID**, from the start screen (the customer button in the top bar opens it again to switch):

| ID | What opens |
|---|---|
| **A Roster customer's ID** (e.g. `Ben-T-3020000002`, or an order ID) | Their home as it was left. The first time: Roster's project (its customer, site, BHK, order value, move-in date, design scope); a Roster *test* home (data/roster_ids.js) opens its persona's brief on its own plan, and works without Roster running. A Roster ID pinned to a saved home in `ROSTER_HOMES` (data/roster_ids.js) always opens that home, and the home takes the ID whatever its record says, so a save from a tab opened before the link can't undo it. |
| **A temporary home's ID** (`TMP-…`, data/temp_homes.js) | One for each plan in SpaceCraft, named after the plan: `TMP-B3-WING4` (Type B3, Wing 4, the confirmed brochure plan), `TMP-3BHK-NEW` (the 3 BHK plan traced on 10 Oct), `TMP-LAKESIDE`, `TMP-OPEN-KITCHEN`, `TMP-COMPACT-2BHK`, `TMP-2BHK-1180`, `TMP-1BHK-640`. The first time: the plan with a temporary customer and a starting budget (3 BHK ₹12L, 2 BHK ₹8-9L, 1 BHK ₹5L; the Lakeside ₹15L), changeable in the panel. Then as it was left. |
| **A saved home's own ID** | That home. |

The start screen lists the Roster test homes and the temporary homes, so their IDs are one click away. A project can't be started without an ID (a home is a customer's; a new customer is created in Roster). Nothing lays a plan over the home on the canvas without asking: using another plan or design from Homes asks first, and saves the home as it stands; switching to another ID saves what is pending first. Design reveal, the Brief, Fit to budget and the quotation wait until a home is open. Links: `editor.html?home=<id>` opens a saved home; `editor.html?start=sample` keeps the old start on the Lakeside sample and its customers (for checking).

## 2. What comes from Roster, and what is derived

| SpaceCraft | From Roster |
|---|---|
| Customer name, designer, project manager | the order |
| Society, address, city, BHK | the site |
| Budget (what the customer pays) | the order value |
| Move-in date | the date driver |
| Must-haves | keywords in Roster's design scope: sliding wardrobe, study, tall or pantry (storage), puja, island |
| Starting grade | **derived** from the order value (persona mix: Saver-led under ₹10L, Analyst-led to ₹25L, Visionary-led above) |

Style, finish and how the family lives are **not** in Roster: the Brief says so, and the designer confirms them with the customer. The Brief's conversation section explains what came from Roster.

**A test home's brief and its floor plan** (13 Oct 2026, for the 02 demo journey):
- Roster's persona for the home is its brief: the styles it names are followed (docs/15 §9).
- If the customer shared a floor plan, the website files it on the Roster home as a `floor_plan` file named `<ID> · Floor plan, <their file name>`. Opening the ID the first time then traces that plan instead of laying the test plan:
  - the import dialog opens with it, and the trace plays where you can see it: the walls, then the rooms one by one (`PlanTrace.openWith`);
  - a plan confirmed before is offered: **Use the confirmed plan**. It is matched by the drawing's fingerprint, or by the customer's file name for a plan confirmed without one (the WhatsApp Image 2026-04-21 at 23.34.03 plan);
  - the confirmed plan comes final, with what designs on it taught, so Design reveal designs it straight away; a plan matched to nothing is traced by hand as any upload.
- Once the shared plan is in place, picking the customer again (Design reveal does) never lays the test plan over it.
- No floor plan on the Roster home, or Roster not running: the test plan, as before.
- **Any Roster home started for the first time does the same** (13 Oct 2026). That includes the test flow's website lead, Ben-T-3020000008, which the website makes afresh every run and `npm run journey -- reset 08 --to empty` takes back with its SpaceCraft home. It opens on the trace of the plan its customer shared, and the confirmed plan goes in blank: nothing is laid on it until Design reveal. Without a shared plan it opens empty, to trace or draw, as before.

**Sending each option.** Send to Roster sends a design that isn't locked too (`SCLock.sendDesign`): `design.version` and `quote.version`, noted with the option's name ("Option B in SpaceCraft"), so the customer sees each option as its own version. A locked version adds `quote.used` and the BOM, noted "Option A, final". Every send files the 2D plan as a `drawing` (`<ID> · Design vN, Option X (plan).png`, about `{ type:'design', version:N }`), which Roster and the customer app show as the design's thumbnail. A Roster test home is sent by its ID only: the sample customer's name stays in SpaceCraft.

**The journey player** (Protos `npm run journey`) drives SpaceCraft's steps of a journey in the open tab, on screen (`js/journey.js`). It queues a step on SpaceCraft's server (`POST /api/journey/do {step, args}`), the tab takes it within a second and answers, and the player reads `GET /api/journey/result?id=`. The steps are `open {id}`, `trace`, `confirmPlan`, `reveal`, `options {list:[{name, kitchen, wardrobe, tv}]}`, `pick {option}`, `lock` and `send {option}`. Options keep a room the brief styles on its own (the kids room's wardrobes). A step that can't run says why; with no SpaceCraft tab open, the result is `no-tab` after 5 seconds.

Roster runs separately. SpaceCraft uses its sandbox ledger, the test journeys only (OMS Alterego, `oms-console/server`: `npm run sandbox`, port 5280; since 10 Oct 2026, before that the development ledger on 5180). `window.ROSTER_LEDGER` set before the scripts load points it elsewhere, and so does `editor.html?ledger=http://127.0.0.1:<port>` (a throwaway ledger for a dry run; localhost only). For a dry run, the server keeps its homes and plans in another folder with `SC_LIBRARY_ROOT=<folder> python3 serve-spacecraft.py <port>`. When it isn't running, SpaceCraft says so and everything else still works.

## 3. The library of homes done

- **Where:** one JSON file per home in `SpaceCraft Alterego/spacecraft-homes/`, next to the Claude key and outside `prototype-3`, because it holds customer names. Sharing `prototype-3` never shares it. The server answers `GET /api/homes` (the index), `GET /api/homes/<id>` and `POST /api/homes`. If an older server without the library is running, homes are kept in that browser until it is restarted.
- **What a home holds:** the plan (rooms, sizes, types, groups, printed sizes, doors, windows, sliding doors, openings), the design (every unit with its size, finish, grade and position; furniture and props; rugs), the customer and brief, the design parameters, the quote totals, the Space plan notes, and a summary for search.
- **When it saves:** by itself, **3 seconds after the last change** to the plan or the design, whatever the project: a unit moved, added, swapped or deleted, a finish, grade or brand, a room or door edited, Design chat applied, a design revealed. The Save button shows "Saved ✓". **Save** (or Cmd/Ctrl+S) saves now; leaving the page saves what is pending. Nothing is saved while a reveal runs, while a home opens, when nothing changed since it was saved or opened, or while its quotation is locked. A sample home is kept once it has a design. Each project is one home: saving again replaces it and adds to its history (when, payable, units).
- **Opening it again, as it was left:** a home opens with its plan, every unit where it was moved, each finish, grade and swap, its furniture, notes and locked quotations. The same goes for the samples: a sample home or a template home designed for a customer before opens as that customer's saved design (the template isn't designed again); picking another customer on a sample home opens that customer's saved design of it, if any. *Design reveal* starts it over.
- **One home per project:** a Roster project's home is `roster-<order id>`; a clean start gets its own id; a sample home is keyed by the home and the customer.

## 4. Search

One box searches the homes done, the sample plans and Roster's projects together. Every word must match, in any order: customer, Roster ID, society, city, BHK, kitchen shape ("l-shaped"), finish, grade, room names, units used, designer, the Space plan notes. "3 BHK" is a BHK filter, and a bare number matches a whole word. Roster projects in design come first.

| Result | Actions |
|---|---|
| A home done | **Open** (its plan, customer and design) · **Use its plan** (for the project on the canvas, then Design reveal) · **Use its design** (the plan and every unit and piece, for this project's customer and budget; Fit to budget re-grades it) |
| A sample plan | **Use this plan** (it is designed for the current customer) |
| A Roster project | **Start this project**, or **Open its home** when one is done |

The common case it is built for: a new Roster project in a society where homes have been done before. Search the society, use that home's plan (the same unit type), then design it for the new customer.

## 5. Analytics

Over the homes done that match the search box:

- **Figures:** homes done, median payable, median payable per sq ft (inside floor, balconies left out), median kitchen base run, share within budget.
- **Breakdowns:** kitchen shapes, the units used most, material grades (units), city and BHK.
- **Roster benchmark:** Roster's order book for the same search, with the median order value by BHK and the count by stage.

## 6. Not covered yet

- SpaceCraft writes to Roster only from a locked quotation (design, quote, the quote marked as the one, and the BOM with its cut list): see [10_lock_bom_cutlist.md](10_lock_bom_cutlist.md).
- One shared library per Mac: no sign-in, so "saved by" is not recorded.
- No plan image in a home (only the traced rooms). A confirmed plan keeps its drawing: see [09_confirmed_plans.md](09_confirmed_plans.md).
- Locking the quotation, its BOM and cut list, and sending it to Roster: [10_lock_bom_cutlist.md](10_lock_bom_cutlist.md).
- Analytics read the index (summaries); deeper questions (cost by room, grade against budget over time) need the full homes.
