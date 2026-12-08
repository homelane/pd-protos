# SpaceCraft, the designer's canvas: product requirements

**Date:** 23 Oct 2026 · **Version:** 1.1 · **Confidential**

> **Scope.** This document covers SpaceCraft, the canvas designers use to take a customer's home from a floor plan to a priced, buildable, locked design. The conversational design agent, the customer-facing version on the website, the hosted deployment (sign-in, the admin console, the production page), the catalogue engine (SKU Creator), Roster and the automated speech recognition (ASR) infrastructure project are specified separately. Where SpaceCraft meets one of them, this document describes only SpaceCraft's side.

> **Status.** Each feature carries its status in the current build: **Built** (with the date), **Partial** or **Planned**.

---

## The governing thought

SpaceCraft lets a designer go from a customer's home and floor plan to a priced, buildable, locked design in one sitting, on **one design model** that drives the plan, the 3D, the quotation, the BOM, the cut plan and the hand-off to Roster, so nothing is keyed in twice and nothing is designed that cannot be built.

---

## 1. The scenario

**Situation.** Designing a home today needs an expert 3D tool and several days. The design, the quote and the factory's cut list are built separately.

**Complication.**
- The 3D tools need an expert. A new designer takes weeks to ramp, and quality generally stays uneven.
- What the customer wants is re-read into a design by hand. Rework eats the cycle.
- Design, quote and BOM are built separately, so prices slip and margin leaks in production.
- The cut list is worked out again after the sale, on sheet sizes that may not be the ones bought.
- Customers leave the first meeting undecided, because there is no priced picture of their own home in the room.

**Question.** Can the system do the first pass, so the designer curates instead of constructs, and everything downstream reads from the same design?

**Answer.** SpaceCraft lays an 80%-there home from the plan and the brief, on live catalogue SKUs and the CIDs' construction rules, inside the budget and above the margin floor. The designer changes it by hand, in 3D or by talking to it. One locked version makes the quotation, the BOM and the cut plan, and goes to Roster as events, not as a re-key.

---

## 2. Who uses it

| Who | How they use SpaceCraft |
|---|---|
| **Designer** (the main user) | Opens the customer's home, gets the plan right, runs Design reveal, changes it with the customer, makes options, fits the budget, presents, then locks and sends to Roster. Works on a laptop in Chrome, often with the customer beside them. |
| **Customer**, watching | Does not drive the tool. Sees the quotation room by room, every room in 3D, the walk-through, options side by side and the deck. Says yes or no to looks and options. Never sees margin, costs or sources. |
| **Design QC** | No screen of its own yet. Reads the design check, the Space plan notes, the locked versions, the BOM and the cut list. |
| **Project manager** | Uses the 2D drawings on site and enters what was measured in the site check. |
| **Factory**, downstream | Does not open SpaceCraft. Gets the locked version's BOM, cut list, cut plan and order list through Roster, and the CSVs. |
| **Admin** | Keeps the shared test plans that designers practise and check on. |
| **New designer, in training** | Practises on ready plans with a guided tour (see Epic 2, still to be shaped). |

---

## 3. What success looks like

- **Primary: first-meeting conversion.** The customer leaves with their plan, their home in 3D and a quotation they trust, and chooses to go ahead.
- **Speed.** From a home and a plan to a priced design inside a live meeting; designer ramp in days, not weeks; more designs per designer a month.
- **Accuracy.** The quotation, the BOM and the cut plan come from one model, with nothing re-keyed; every unit is a live SKU built to its CID.
- **Margin.** No locked quotation takes the woodwork below the margin floor, unit by unit.
- **Factory files.** The cut plan uses only the sheets bought, keeps grain, labels every piece, and is filed without nesting again.

There are no baselines yet. Targets get set once today's first-meeting process is measured. SpaceCraft can already show plan and reveal times, the share of homes within budget (Homes analytics), and sheets used and yield on the BOM screen.

---

## 4. Product rules

These hold across every feature below.

- **Customers choose by how they live, not by spec.** They give requirements and say yes or no to looks and product photos. Nobody asks them to pick a material, finish or hardware by name; the designer and the styles turn their answers into finishes.
- **Every session is a customer's home.** It opens by the lead ID while the home is at the lead stage, and by the customer ID once the lead has become a customer; a temporary home's ID is for working on a plan without a customer. Never a base plan or a blank start. The quotation always carries the customer ID.
- **The drawn plan rules, not the print.** Differences from the printed plan are warnings. Only unnamed rooms, no main door, no way in and overlaps block Finalize.
- **Follow the brief.** What the brief names, the design does: styles, handleless, sliding, must-haves, the products they said yes to.
- **No white, and every brief its own colours.** No brief puts a white or whitewash look on a design, even when it names one.
- **A style is colour only.** It never changes the units, their handles or Gola, or their price beyond the finish's own cost.
- **Evidence, not invention.** The catalogue comes only from the catalogue engine. Construction comes from the CIDs, and what they leave open is marked assumed on screen.
- **Margin floor.** A gross margin floor, unit by unit on the woodwork. SpaceCraft never discounts the woodwork below the floor and never shows the margin, since customers see the screen.
- **A first design lands close to the budget:** at most min(₹50,000, 5%) over it, never by discounting below the floor.
- **One price version.** SpaceCraft prices by the policy that comes in each catalogue release (each class's discount band, the offer, the design fee), and every other application that prices a SpaceCraft design uses the same quote engine.
- **A saved design keeps the prices it was quoted at.** A new release never moves a saved home; only what is changed or added is priced on today's release. Every screen with a price says which release it comes from.
- **Customer screens stay clean.** The quotation shows the price; made-to-measure working, costs and assumptions stay on the designer's panels and the BOM.

---

## 5. The journey at a glance

1. **Open a home** by its lead or customer ID, or through the front door's conversation.
2. **Get the floor plan right:** trace, check, edit, finalize; a plan seen before comes back confirmed.
3. **Take the brief from Roster** (the brief itself is built by the ASR project; see section 6).
4. **Design reveal:** the brief translated into a whole home on catalogue SKUs, by the design and construction rules, fitted to the budget, checked.
5. **Change it:** by hand in 2D or 3D, by design chat, from the ideas panel; make options and compare.
6. **Price it:** fit to budget, above the margin floor, on one price version.
7. **Present it:** quotation, every room in 3D, the walk-through, the deck.
8. **Lock it:** a numbered version with its BOM, cut list, cut plan and order list.
9. **Send it** to Roster; make the 2D drawings and take the site check.

A catalogue release can arrive at any point; SpaceCraft picks it up without moving saved prices.

---

## 6. The brief: built by the ASR project, translated by SpaceCraft

**The brief is not built in SpaceCraft.** Capturing what the family says in calls and meetings, and turning it into a brief (budget, household, how they live, the looks and product photos they said yes to, must-haves, what to avoid, appliances, wardrobe internals, room finishing), is handled in the automated speech recognition (ASR) infrastructure project. SpaceCraft receives the brief with the home from Roster.

**What SpaceCraft must do with it is translate it, and the translation must hold 3 things in view at once:**
- **The catalogue.** Every look, unit, piece and appliance the brief asks for is matched to a live SKU or style in the current catalogue release. A look switched off or a SKU closed to new designs is not used; a product photo they said yes to is placed as that SKU where its kind stands, else left out with a note.
- **The budget.** The translation lands within min(₹50,000, 5%) of the budget by easing grades and moving optional items to suggestions, never by discounting the woodwork below the margin floor; if the brief can't fit, it says what the leanest version comes to.
- **The design and construction rules.** The space rules (walkways, the way in, walking room round beds, door swings), the material rules (BWR plywood in kitchen base units and vanities), the CIDs' construction (made to measure, fillers, lofts closed to the ceiling) and the style rules (colour only, no white) shape every choice, so what the brief asks for is laid as something that can be built and lived in.

Where the brief and the rules disagree, the rules win and the design says why in its notes (for example, a king bed asked for in a bedroom too small for its walking room). Epic 4 describes how the translation is laid.

---

## 7. Features and user stories

### Epic 1. Open a home

The designer always works on a customer's home, and a plan never opens blank.

**1.1 Open a home by its ID.** Built, 10 Oct.
*As a designer, I want to type the lead or customer ID and land in that home as I left it, so that every session is about one real customer.*
- The start takes the lead ID at the lead stage, the customer ID once the lead is a customer, a temporary home's ID, or a saved home's ID; no ID, no home.
- A saved home opens as it was left: plan, units, finishes, options, locks, budget.

**1.2 The front door: start by conversation.** Built, 21 Oct.
*As a designer, I want the system to guide me in a conversation when I start, so that I don't need to know where each entry point lives.*
- A conversation replaces the Open a home box; it can be closed, and the canvas then says Start.
- It offers the ways in: a customer's home, a new floor plan, a test plan, practice, the home I was on.
- Typed words go to the rules first: an ID opens that home or starts a new one; a plan's name or a BHK finds the test plans; a new home's BHK, budget and society are taken in. Only what the rules can't place goes to the AI, and only for one of the same actions.
- Beside it: the verified test plans with their drawings and their designs made ahead, homes to pick up, and homes a catalogue release needs looked at.

**1.3 Intake from Roster.** Built, 9 Oct; full brief 17 Oct.
*As a designer, I want a home to open with what Roster already knows, so that I don't ask the family again.*
- The order's customer, site, BHK, order value, move-in date and design scope become the starting brief and grade; the Brief says what came from Roster.
- The brief from Roster carries the budget, grade, finish, counter, how the family decides, the product photos they said yes to, appliances, wardrobe internals and room finishing (curtains and their colours, panelling, partitions, ceilings), and the next Design reveal is built on it.
- A home opened the first time follows its brief's styles, and a floor plan the customer shared is traced on screen.

**1.4 A plan never opens blank.** Built, 21 Oct.
*As a designer, I want a first design waiting when a plan opens, so that the meeting starts from a design, not a blank canvas.*
- A temporary home opened the first time, a customer's home on their plan, a plan put in place, or a traced plan made final gets its first design at once, from its brief or on a baseline, and says which.
- Designs made ahead for the test plans and temporary homes are laid as made while they still hold (same rules, plan and brief), in about half the time of designing.
- A design laid on the baseline offers Redesign from the brief once the customer has one, keeping the first as an option.
- A design made ahead keeps the prices it was made with (see 9.3).

**1.5 Temporary homes and test plans.** Built, 10 Oct; shared test plans 21 Oct.
*As an admin, I want to keep the test plans everyone practises and checks on, so that the shared plans are verified and current.*
- 7 temporary homes, one per plan, each with a starting budget, one click from the start.
- Test plans are one shared list, opened from Homes or the admin console: each with its drawing, its sample briefs, offered for practice or not, and marked verified, to check, needs a fix or retired, with who verified it and when.
- Check designs each brief on the plan and records what the plan rules and the design check find; Open and check leaves it on the canvas with the drawing beside it. A check is never saved, learned from or sent.

**1.6 Autosave.** Built, 9 Oct.
*As a designer, I want my work saved without thinking about it, so that nothing is lost between meetings.*
- Saves 3 s after any change, on Save, or Cmd+S; switching to another home saves what is pending first.
- Every unit and room keeps a stable id through saves, undo and options; each save records the catalogue release it was priced on.

**1.7 Homes: search, analytics and what needs attention.** Built, 9 to 11 Oct.
*As a designer, I want one place to find homes and see which need action, so that I pick up the right work.*
- One search over homes done, plans and Roster projects, with analytics: median payable, per sq ft, kitchen run, share within budget, units used most.
- Needs attention lists homes using a discontinued SKU, by designer, with Open.

### Epic 2. Practice and designer training

**How we build this, for the application and for designer training, is still to be decided.** It is kept as its own epic for that reason. What exists today is the starting point.

**2.1 Practice home with a guided tour.** Built, 21 to 22 Oct.
*As a new designer, I want to practise on a ready plan with a tour of the real controls, so that I can learn the tool without touching a customer's home.*
- Practice starts from scratch every time: pick a plan, then the family, then the design laid while you watch.
- 5 things to try in the right panel (walk through in 3D, fix a design check item, swap a unit or piece, make a second option, lock it and open the quotation), each ticked when done, with Show me; a 15-step tour of the real controls is a tick away.
- Marked practice on the canvas, the customer button and the quotation; never in Homes, never learned by the plans library, never sent to Roster or for production.
- Save keeps up to 8 practice homes by name, to open again or delete.

**2.2 To decide.**
- Who practice is for: new designers in training only, or every designer before a new release or rule change.
- Where practice homes live: in the designer's browser as today, or on the server, so a trainer can see them.
- What a trainee is measured on, if anything: the 5 things done, time to a priced design, design check items left, or a reviewed practice design.
- Whether training follows a path (plans of rising difficulty, set briefs) and whether a designer is signed off before working on customers' homes.
- How the test plans an admin keeps (1.5) feed practice and training.

### Epic 3. The floor plan

A plan that matches the drawing, checked once, and recognised the next time.

**3.1 Trace a plan from a drawing.** Built, 6 Oct; brochure sheets 21 Oct.
*As a designer, I want to upload the customer's floor plan and get editable rooms, so that I don't redraw it by hand.*
- Takes a PNG, JPG or PDF page; finds the walls and turns them into rooms in about 2 s.
- On a brochure sheet, the AI finds the drawing and the trace runs on it alone (the title, key plan, area table and frame left out); Use the whole sheet takes it back.
- A PDF is read safely, so a crafted file can't run script in the page.

**3.2 The plan reader.** Built, 6 Oct.
*As a designer, I want the room names, types and printed sizes read for me, so that the plan is named and to scale without typing.*
- The AI reads room names, types and printed sizes in about 22 s and sets the scale.
- Names read before the scale carry to one room each; rooms found at the real scale are read again.

**3.3 Plan check and Finalize.** Built, 7 to 10 Oct.
*As a designer, I want to know exactly what blocks a plan, so that I fix only what matters.*
- Lists names and types, sizes against the print, missed rooms, the main door, a way into every room, overlaps; splits merged rooms.
- Only unnamed rooms, no main door, no way in and overlaps block Finalize; printed-size differences are warnings.
- A room the door rules leave shut gets one door into the room it is most likely entered from; never a toilet onto a kitchen, balcony or foyer.
- An L-shaped room drawn as same-named rectangles counts as one room.

**3.4 Precise edits, doors and windows.** Built, 8 to 9 Oct.
*As a designer, I want to correct the plan to the inch, so that the design is laid on the real walls.*
- Edges snap to walls and drawing lines; inside sizes; a shared wall moves both rooms; leftover strips to name or delete; "Plan prints ... Use".
- Doors, sliding doors, windows and openings are one object across two rooms, with snapping placement, a toolbar and keys, and a type switch in one click.

**3.5 Confirmed plans that come back.** Built, 9 Oct; matching by rooms 22 Oct.
*As a designer, I want a plan checked once to come back confirmed next time, so that nobody checks the same plan twice.*
- Finalize keeps the plan with its drawing, scale and fingerprint; the same upload is offered final; later edits make new versions.
- After a trace, its rooms and sizes are matched against every confirmed and test plan; 3 quarters of the rooms the same, within a foot, offers Seen before: Use it, or Keep my trace. Else it says this is a new plan to check against the drawing.
- Plan import is refused while a quotation is locked; Use the confirmed plan asks first on a designed home.

**3.6 Plans that learn.** Built, 9 Oct; only passing layouts 21 Oct.
*As a designer, I want a room I rearranged to be laid that way next time on the same plan, so that the plan improves with use.*
- A room the designer changes is laid that way next time, when the room size and the brief's choices match.
- Only a designer's edits are learned: the starting point is taken after the budget fit, so the fit's cuts are not learned.
- A room is learned only when it passes the layout must-haves, and laid again only while it still passes them; each learned layout keeps the rule set it was learned under.
- *Planned:* a review step and a revert before one designer's edit becomes everyone's default.

**3.7 The plan card in the right panel.** Built, 22 Oct.
- The Floor plan card sits in the right panel, never over the plan; a test plan's check card sits there too, with its drawing as a thumbnail that opens large.

### Epic 4. Design reveal: translating the brief into a home

The system's first pass: the brief translated into a whole home on catalogue SKUs, inside the budget and the design and construction rules (section 6).

**4.1 Design reveal.** Built, 10 Aug; reads the brief 6 Oct.
*As a designer, I want the whole home laid from the plan and the brief in seconds, so that I start the meeting with an 80%-there design.*
- The brief becomes design levers; the home is laid and narrated room by room, the price counting down to payable.
- Reads the brief: handleless (Gola) kitchens, sliding wardrobes, pantry, puja, island, TV panel, styling props.
- Completes the design from the brief: hob and chimney, oven, microwave, OTG; curtains, blinds and curtain boxes; panelling on the TV, bed or dining wall; partitions; wardrobe internals; the product photos they said yes to.
- Styles named in the brief go on; a brief with no looks starts colourful. A white or whitewash style (or near pure white, the counter's stone too) is never picked, even when named; words said against a look ("nothing dark", "no gloss") never ask for it.

**4.2 Space rules for the living and dining.** Built, 7 Oct; open living 22 Oct.
*As a customer, I want room to walk through my home, so that the design works when I live in it.*
- Living and dining parts that open into each other are one floor; the sofa, dining set and TV unit go anywhere in it.
- The main door's floor, the way in from the foyer (3 ft across the opening) and the floor in front of an open kitchen or passage are kept first.
- The sitting comes before the dining: a 3-seater and a 4-seater by default, a 6-seater where it fits, then smaller sets down a ladder; a sofa across from the TV wall first; each step laid and its walkways checked before it is kept.
- Walkways aim at 3 ft with 2.5 ft the minimum; homes under 750 sq ft follow compact rules.

**4.3 Kitchens.** Built, 9 to 11 Oct.
*As a designer, I want kitchens built the way the CIDs build them, so that what I show can be made.*
- Continuous runs built from the corner: corner units first, sink under a window, hob on a solid wall, fridge bay at a run end, one filler at most.
- A sink and hob in every kitchen; the store sink; the brief's burner count on the hob.
- An island only in a kitchen with room for one; no island chimney on a wall hob, and the chimney duct boxed in to the loft or ceiling.
- Kitchen styles: two-tone or one colour, painted by role, with the counter's stone; colour only.
- *Planned:* the work-triangle check and Vastu rules.

**4.4 Wardrobes, lofts and the TV wall.** Built, 12 to 22 Oct.
*As a designer, I want wardrobes and lofts made to the wall and closed to the ceiling, so that the storage is buildable and looks finished.*
- Wardrobes made to the wall with the CID's 50 to 150 mm filler, the fewest equal doors; their lofts take the wardrobe style.
- Every wardrobe its loft, sliding ones too, made to it on its door lines; a wall's lofts at one height; the loft side panel over a filler at least its width at each end of the run, made to the filler where the wardrobe's 50 mm steps leave it wider.
- Lofts made to the unit below and closed with side panels, loft bases and top fillers; a loft stands on a unit, nothing floats.
- A TV unit and a TV panel behind the TV in every living room, at every budget; the TV on the longest stretch across from the sofa, on a console made to it, else a wall-hung unit; the budget fit never cuts the panel.
- A TV wall preset the family said yes to is laid part by part in place of the TV unit and TV.
- *Partial:* push-to-open lofts over handleless units (built; the SKUs wait for the Category team's check).

**4.5 Bedrooms and beds.** Built, 15 to 22 Oct.
*As a customer, I want a bed I can walk round and a wardrobe that doesn't crowd it, so that the bedroom works every day.*
- The bed first: the wardrobe wall chosen for the room's real bed, so the bed stands clear of the wardrobe's front.
- 2 ft (assumed, to be set) along both long sides and across the foot, and the way from the door open; the bed slides along its wall, a hinged run beside it becomes sliding where that frees the floor, and plants, chairs or desks there move or come out.
- A king only in a bedroom at least 12 ft on its shorter side and 180 sq ft in all; a queen in the rest; a single in a child's room; each bedroom furnished once, whatever the plan prints.
- A small bedroom (under 120 sq ft or 10.5 ft wide) gets a sliding wardrobe and no study table; a desk where the brief asks, in another bedroom if needed, with a chair at every desk.

**4.6 Washrooms, foyer and small homes.** Built, 10 to 21 Oct.
- A vanity in front of a side door, at the end of the facing wall for a middle door, under a high window if need be, its mirror only clear of the window.
- A shoe rack by the main door; door swings and wardrobe fronts kept clear; 2.5 ft in front of a sliding door.

**4.7 Materials and grades.** Built, 9 Oct; boards 19 Oct.
*As the business, I want every unit held to the material rules, so that what is sold lasts.*
- Units priced by grade (Pre-lam, Standard, Premium, Signature); kitchen base units and vanities at least BWR plywood.
- Boards on each unit: a carcass and a front board from the ones the catalogue's board rule allows for its zone and finish, each with what it adds; by default its grade's choice.

**4.8 The finishing pass.** Built, 17 Oct.
*As a designer, I want the first design to look finished, not just furnished, so that the customer sees a complete home.*
- A nook in the living or foyer takes a unit (the puja where the home has one); nothing in the way in from the foyer; no wallpaper in a strip of a room; wall art only where a bed or sofa is, clear of doors; kitchen units only in the kitchen; panelling corner to corner.
- AC, ceiling fans and wall lights from the HomeLane Store in every bedroom and the living room, each with its wiring point, as suggestions unless the brief asks.
- Gaps up to 100 mm between units along a wall are closed, by a neighbour made wider in its range or a filler.

**4.9 The design check.** Built, 21 Oct.
*As a designer, I want the design measured against the rules after every change, so that I know what to fix before the customer sees it.*
- After every first design and every change, the top bar says how many items need fixing; the list gives each with where it is, Show and a one-click fix where the rules have one.
- A first design fixes itself once laid; Fix all does every fix in one go; a piece in the way is moved, else taken out when optional, else the designer is told what to do.
- Covers, among others: the TV panel behind the TV, the TV on its unit, a loft on every wardrobe, nothing floats, every piece drawn in 3D, every piece in the catalogue, walking room round the bed, the way in from the main door.

**4.10 Ideas for this home.** Built, 22 Oct.
*As a designer, I want the system's suggestions in one panel with their price, so that I can offer them to the customer when they fit.*
- In the right panel, from the rules: what the budget fit took out to add back, the design check's good-to-haves, pieces the family said yes to that found no place, a TV wall from the catalogue that fits, and the designs made ahead on this plan for other briefs.
- Each with what it costs and whether it fits the budget; one that changes the design is tried as a new option, the design before kept.
- Ask for more opens the design chat with the ask.

### Epic 5. Editing the design

The designer stays in control of every unit and piece.

**5.1 The 2D canvas.** Built, 10 Aug.
*As a designer, I want to move, turn and resize anything on the plan, so that I can shape the design with the customer.*
- Draw rooms; move, turn and resize units and furniture; typed sizes; pan and zoom; a live plan summary and price.

**5.2 Replace, copy, undo.** Built, 10 Oct.
- Replace with ranked alternates; copy and paste along the run; undo and redo.
- A search box over any long list (Replace, the 3D card, a store appliance's others): every word must match, and a 3 or 4 digit number matches a width within 10%.

**5.3 Made to measure.** Built, 11 Oct.
*As a designer, I want a unit made to the space it stands in, so that runs close without odd fillers.*
- Width, height and depth inside each SKU's range; Fill the space; priced by size and shutter finish; one counter height per kitchen.

**5.4 The Add panel.** Built, 11 Oct; store photos and appliances 20 to 21 Oct.
*As a designer, I want to find anything in the catalogue by room and kind, so that I can add it in a few seconds.*
- Folders by room and kind, Placed and Recent, plain-word search shown as chips, drag onto the plan.
- The HomeLane Store's pieces with the product's photo, drawn as what they are in the store's colours.
- Store appliances under the room they belong in; one that hangs goes up its wall to its height (a geyser at 1,800 mm).
- A panel added by hand goes where it belongs: a TV back panel centred on the TV, bedroom panelling behind the bed.
- A search that finds nothing is passed to the catalogue team's list of what to build next (the words and the room kind only, never the customer or the home).
- A SKU closed to new designs is not offered; a saved design keeps it.

**5.5 Finishes.** Built, 11 to 21 Oct.
*As a designer, I want any shade on any unit, priced in that finish, so that the customer's look is not limited to a preset style.*
- Kitchen, wardrobe and TV unit styles: door patterns, mirror or glass inserts, profile colour, the TV wall painted.
- A Finishes panel over the catalogue's finish library (laminate, high gloss, thermo laminate, metallic and stainless, acrylic, PU, membrane, veneer, pre-lam, glass, mirror), searchable by name, code, vendor or surface; painted on a unit, the whole kitchen or a part of it, the wardrobes, the TV wall; several colours in one kitchen; the price change shown before it is applied.
- Fronts in mirror or clear, frosted, fluted or bronze glass where the catalogue costs that finish on the unit.
- A style or shade switched off in the catalogue is not offered for new designs; saved designs keep it.

**5.6 Rooms: paint, wallpaper, ceilings, services.** Built, 7 to 17 Oct.
- Paint from every catalogue paint SKU; a Paint button opens the wall colours; pick the rooms, then a colour; each room priced at its SKU's rate.
- Wallpapers per room at their own rate.
- A room's false ceiling picked in the room panel with its price in that room, or named by the brief.
- A room's false ceiling, lighting, wallpaper, designer paint and electrical set as Off, Option or In quote.

**5.7 Wardrobe internals.** Built, 17 to 21 Oct.
*As a customer, I want my wardrobe's insides planned for how I store things, so that I get what I need without paying for what I don't.*
- Each wardrobe's bays as the catalogue builds them, at the width it is made to; the brief fills them.
- A bay holding another fitting adds or takes off the difference the catalogue prices; the unit panel has a Bay row each with what every option adds.

**5.8 In the quote or an option.** Built, 17 Oct.
*As a designer, I want to move any piece between the price and the extra options in one click, so that the customer sees the core price and the add-ons separately.*
- Any piece (sofa, TV, fridge, AC, fan, light, decor, a styling piece) can sit in the quote or in the options; an option is priced as it would be in the quote and listed with the suggestions, never in the payable; a fixture's wiring point goes with it; a locked quotation refuses.

### Epic 6. Design chat

Change the design by saying what you want.

**6.1 Ask for changes in plain words.** Built, 6 Oct; choices 11 Oct.
*As a designer, I want to say "a warmer kitchen" or "a bigger sofa" and see priced choices, so that I can change the design as fast as the customer talks.*
- The AI proposes edits; each is checked and priced by a dry run, then Apply, Discard or Undo.
- It offers 2 to 4 choices, each with a picture, size, fit and price effect; the held-back changes after a choice follow on their own.

**6.2 The catalogue each request needs.** Built, 21 Oct.
- What the request names picks the kinds; a room named or the selected item narrows them; a follow-up keeps the last request's; at most 40 pieces a kind, ranked by fit; for anything else the AI searches the whole catalogue.
- The chat refuses on a locked quotation and never lays a copy to measure on one.

### Epic 7. 3D

The live 3D is the picture of the home: no separate renders.

**7.1 Dollhouse and walk-through.** Built, 10 Aug and 9 Oct.
*As a customer, I want to walk into my home at eye level, so that I can judge it as I would live in it.*
- Dollhouse with wall cutaway, balconies and feature wallpaper.
- Walk through at eye level: click to walk, keys, a button per room, a small plan of where you are.
- Look at it in 3D: the walk-through at eye height in front of the selected unit.

**7.2 The room as built.** Built, 11 to 17 Oct.
- Finishes at their true size on every unit; floors by room with skirting; doors with frames, architraves, open leaves and handles; windows and sliding doors in aluminium frames with sills.
- False ceilings drawn as the catalogue makes them (peripheral cove, island raft, two steps, round cove) with cove light and downlights; fans hang from them.
- Curtains at the windows in the brief's colour; switch plates beside doors; a chimney's duct boxed in; a TV's screen dark and glossy.
- A mirror front reflects the room; glass is glass in a 22 mm aluminium frame; a wardrobe behind glass has clothes, folded stacks and a strip light.

**7.3 Light and surfaces.** Built, 11 to 17 Oct.
- True colours; Daylight, Evening and Neutral light with brightness.
- A room's light in every reflection; grain on wood, a laminate's speckle, clear coats on gloss, a painted wall's stipple; polished floors that mirror the room; soft shadows where things meet; a view out of the windows; a switch for Reflections and surfaces.

**7.4 Edit in 3D.** Built, 11 Oct.
*As a designer, I want to change a unit from the 3D view, so that I don't break the walk-through to edit.*
- Click a unit or piece to Replace, Finish, Duplicate or Delete; click a room for paint and wallpaper.
- *Planned:* move or turn an item by dragging it in 3D; add from the Add panel straight into the 3D view. Today the plan moves and the 3D follows.

### Epic 8. Options and budget

**8.1 Design options and compare.** Built, 10 Oct.
*As a customer, I want to see two or three versions of my home side by side, so that I can choose by eye.*
- Options A, B, C and on, on one plan; Compare up to 3 side by side in the same view, the quotes in columns and the differences listed.
- The budget is kept with each home, each option and each locked version.

**8.2 The first cut fits the budget.** Built, 15 Oct.
*As a designer, I want every fresh design to land near the budget, so that the first price the customer sees is one they can say yes to.*
- Every fresh design lands within min(₹50,000, 5%) of the budget by easing grades, moving furniture to suggestions, dropping decor services, then optional units.
- It never touches a kitchen's base or wall units, a wardrobe or a room's TV base, or the TV panel.
- If the brief can't fit, it says what the leanest version comes to.

**8.3 Fit to budget and add back.** Built, 7 and 16 Oct.
- Fit to budget steps grades down until what the customer pays meets the budget, and says when even Pre-lam is over.
- What a fit takes out stays as suggestions, step by step with their rooms and list price; an add back link puts a step's units back where they were and says what the design comes to.

### Epic 9. Pricing and margin

**9.1 One price version.** Built, 21 Oct.
*As the business, I want every screen and every application to price the same design the same way, so that the customer never sees two prices.*
- SpaceCraft prices by the policy in the catalogue release: each class's discount band, the offer, the design fee.
- The offer: the MRP struck out; each class's default discount on an order over the offer's threshold, a smaller discount under it.
- The design fee: a share of the whole order's MRP, capped, not discounted.

**9.2 The margin floor.** Built, 13 Oct.
*As the business, I want no quote to take the woodwork below the margin floor, so that growth does not leak margin.*
- The modular discount stops where the woodwork margin would fall below the floor; Fit to budget says the most the modules can take off.
- Each unit's cost (made, delivered, fitted) comes from the catalogue and travels with the design version; the margin is never on screen.

**9.3 Kept prices.** Built, 22 Oct.
*As a customer, I want the price I was quoted to hold, so that a catalogue change never surprises me.*
- Each unit, piece and service line keeps its price, and the design keeps the bands, offer and fee of the release it was first priced on.
- What is changed or added is priced on the release loaded now; a design made then and there (Design reveal, a first design as it opens, Redesign from the brief) takes today's prices.
- A design made ahead, an idea or another home's design laid into a new home keeps the prices it was made with.
- Every screen with a price says which release it comes from.

### Epic 10. Quotation and presentation

**10.1 The two-level quotation.** Built, 11 Oct; full detail 18 Oct.
*As a customer, I want to understand exactly what I pay for, room by room, so that I trust the price.*
- Room by room, one priced line per thing with its size and build; the item-by-item list below with every line's code.
- The whole home in 3D at the top; every main room in 3D at 2400 x 1500, one capture shared while the design is unchanged.
- Carries the customer ID; margin, costs and the made-to-measure working stay on the designer's panel.

**10.2 The deck.** Built, 10 Aug to 18 Oct.
*As a designer, I want a presentation built from the design, so that I present without making slides.*
- Full-screen deck: a slide per room with its picture whole and its quotation lines; the home's decor services; how the price adds up and phasing; every suggestion; what happens next; the detailed quotation.
- "From booking to your keys": the 4 payment steps, priced from the quote.
- Print or Save PDF.

**10.3 Take-home email.** Partial, 10 Aug.
- Preview and template work, with up to 6 rooms. Send only builds and logs the message, yet the screen says it was sent; this needs fixing before any real use.

**10.4 Present mode.** Planned.
- Hide the designer's panels during a live walk-through. Open: it pulls against one shared view for designer and customer.

### Epic 11. Lock, BOM and cut plan

What was sold is what the factory cuts.

**11.1 Lock quote.** Built, 9 Oct; stays locked 21 Oct.
*As a designer, I want to freeze the version the customer chose, so that what goes to the factory can't drift.*
- A numbered version with its option and budget; the design is frozen until Unlock; the next lock is the next version.
- Refused while the plan is a draft or a unit is discontinued.
- A locked quotation stays locked when its home opens again.

**11.2 BOM and cut list from the CIDs.** Built, 9 Oct; every fitting and code 18 Oct.
*As the factory, I want every panel, board, edge band and fitting listed with its code, so that nothing is missed in ordering.*
- Every unit becomes panels by the CIDs: boards by the grade quoted, laminate, edge band, hardware and bought-out items; gaps in the CIDs marked assumed.
- Every fitting each unit is priced on (hinges, handles, minifix, dowels, shelf pins, channels, legs, Gola channels) at its catalogue quantity.
- Aluminium glass shutters made in-house: 4 lengths of 45 mm profile, mitred, and a 5 mm pane cut to size, with a Glass shutters tab.
- A code on every line; lines with no code listed on the Summary to look up by hand.
- *Planned:* drilling in the cut list (hinge cups, minifix, shelf holes).

**11.3 The cut plan.** Built, 12 Oct; 8 x 4 sheets 19 Oct.
- Nested on 8 x 4 ft sheets (2440 x 1220 mm), one board and shade a sheet, grain kept, 13 nests tried, the fewest sheets kept; every piece labelled with its sheet; a Sheets tab.

**11.4 The order list.** Built, 18 Oct.
- Everything bought, not cut: furniture, TVs, appliances, fans, ACs and lights, decor, curtains and blinds, site work, wardrobe internals and each room's services, at the quantities priced, with codes.
- Summary, Sheets, Cut list, Hardware and Bought out tabs; CSV and print.

### Epic 12. 2D drawings and the site check

**12.1 2D drawings for the project manager.** Built, 14 Oct.
*As a project manager, I want a plan and elevations of every wall from the locked design, so that the site is installed as designed.*
- Each room's plan and an elevation of every wall with units, every unit tagged with its size, fitting height, front, finish and quotation line.
- The design's own checks on the drawings: a unit twice in one place, a unit facing a wall, a loft with nothing under it.
- Print A3: a sheet a room, at a true scale, with a title block. Walls measured face to face.
- *Planned:* electrical and plumbing points, loose furniture on the elevations, masking marks, who measured.

**12.2 The site check.** Built, 15 Oct.
*As a project manager, I want to type what I measured and see what no longer fits, so that site differences are caught before production.*
- Tap any size (a wall, the ceiling, a door or window, a unit's or filler's width, a space) and type what was measured; the wall redraws as measured, with what no longer fits in red.
- The assistant asks about readings that look like slips, accepts on its own what the design's rules absorb (space at the end, fillers 50 to 150 mm, top filler to 300 mm), else sends it to the designer with a proposed fix.
- Tell it in words: the AI turns what the PM says into readings, and notes on what is not a size (a pipe, a beam).
- The plan holds: each wall re-laid level by level; gaps take fillers; lofts follow the unit below.
- The designer sees "Site check: N to review" and accepts or sends back with a note.
- *Planned:* the assistant applies an accepted fix and locks the next version; the log filed to Roster and InsitePro.

### Epic 13. Catalogue releases

**13.1 Runs on the catalogue release.** Built, 4 Oct; releases 11 Oct.
*As a designer, I want only live, buildable SKUs in front of me, so that every design can be made.*
- SpaceCraft designs only on the SKUs released by the catalogue engine, each with its own 3D model, size, materials and price; without the catalogue it refuses Design reveal and never autosaves.
- Numbered releases; an open session offers Reload when a newer one is out.
- Discontinued units stay in saved homes, outlined in red, never offered by Replace; Lock is refused while one is used.
- Units are found by their old codes too, so saved homes open as they were.
- Loose furniture's models load when a piece is placed.

### Epic 14. Hand-off to Roster

**14.1 Send to Roster.** Built, 9 to 17 Oct.
*As a designer, I want to send the version to the customer's home in Roster, so that the order, the factory and the customer read the same design.*
- Sends the design version (with each module's finish and unit costs), the quote version, the quote used, and the BOM version with the cut plan.
- Each unlocked option goes as its own version; every send files the 2D plan as a drawing and the 3D views for the customer.
- Each saved home carries its brief in the shared brief format the other applications read.

---

## 8. Non-functional requirements

- **Speed.** Trace in about 2 s; plan reading in about 22 s; a design made ahead lays in about half the time of designing; autosave 3 s after a change.
- **Where it runs.** Chrome on the designer's laptop.
- **Data.** Homes, confirmed plans and what they learned are kept on the server; locked versions never change.
- **AI.** Design chat, plan reading and the brochure-sheet finder need the AI service and internet.
- **Quality.** The design check runs after every change; every change to SpaceCraft is tested end to end before release, from first designs and the design check through the send into Roster.
- **Security.** Saved values shown in lists are escaped; uploaded PDFs are read safely.

---

## 9. Out of scope

Specified separately:
- The brief: the automated speech recognition (ASR) infrastructure project.
- The conversational design agent, and the customer-facing version on the website.
- The hosted deployment: sign-in, the admin console, the access list, the production page.
- The catalogue engine (SKU Creator), Roster and InsitePro.

Out for now:
- The live rate card and real customer data; sending email for real.
- Drilling and machine files for the factory.
- Photoreal renders: the live 3D is the picture. An older photoreal round trip (views out, images back) is still in the build; whether to retire it is open.

---

## 10. Planned, partial and open

**Partial**
- Push-to-open lofts over handleless units: built, SKUs waiting for the Category team's check.
- Take-home email: builds and logs, says sent, sends nothing.
- Reading data through one layer, so it could come from an API later: embedded data only today.

**Planned**
- Kitchen work-triangle check and Vastu rules (puja facing, kitchen corner, bed direction).
- Open and glass shelves for a style; a tile backsplash priced.
- Drag to move or turn in 3D; add straight into 3D.
- Present mode.
- Electrical and plumbing points and more on the 2D drawings.
- The site assistant applying an accepted fix and locking the next version.
- Drilling in the cut list.
- A review step and a revert for learned rooms and plan versions.

**Open questions**
- Who does design QC, on which screen, and the review before one designer's edit becomes a plan's default for everyone.
- Present mode, or one shared view for designer and customer.
- Baselines and targets for first-meeting conversion and time to a priced design.
- How practice and designer training are built (Epic 2).
- The walking room round a bed is 2 ft as an assumption; the number is to be set.
- Retire the photoreal round trip or keep it.

---

## 11. Terms

- **CID:** construction and installation document; the source for how each unit is built.
- **BOM:** bill of materials. **Cut plan:** the panels nested on sheets.
- **BWR, BWP:** boiling-water-resistant and boiling-water-proof plywood.
- **Gola:** a handleless profile. **Loft:** the storage unit above a wardrobe or wall unit.
- **Made to measure:** a unit built at any size inside its SKU's range.
- **Release:** a numbered catalogue release from the catalogue engine; prices, rules and SKUs come with it.
- **MRP:** the list price, struck out in the offer.
- **Lead ID, customer ID:** the home's ID at the lead stage, and once the lead has become a customer; the quotation carries the customer ID.
- **Temporary home:** a home for working on a plan without a customer, opened by its own ID.
- **Roster:** the order system SpaceCraft takes the home and brief from, and sends each version to.
- **ASR:** automated speech recognition; the infrastructure project that turns calls and meetings into the brief.
