# 2D drawings for the PM

**What this is:** the drawings a PM measures and masks against on site, made from the design in SpaceCraft, on a wide-screen page of its own. Each room has a plan and an elevation of every wall with units on it, with every unit tagged. The PM types what he measured into the drawing, which redraws to it; a site assistant checks every reading, settles what the design's rules absorb, asks about likely slips, and sends the rest to the designer, who accepts or sends it back (section 4). It prints one A3 sheet a room, at a true scale.

PD asked for this on 14 Oct 2026: "the 2D drawing, which shows the plan and elevation for different modules ... something that the PM validates against when they're doing measurement on site or masking", built "separately or as an extension of SpaceCraft for PMs", not inside Pro, "because it requires a larger screen".

Code:
- `js/drawings_export.js` (`SCDrawings`, in the editor): reads the home on the canvas into a drawing set and saves it.
- `drawings.html` and `js/drawings.js` (`SCDraw`): the page.
- `serve-spacecraft.py`: the `drawings` library, `../spacecraft-drawings/<home id>.json`.

---

## 1. Making the drawings

**2D drawings**, under *View customer quotation* in Budget and quote, makes the set from the design on the canvas, saves it and opens `drawings.html?home=<home id>`. Pressing it again re-makes the set: what the PM measured is kept.

The set says which version it was made from:
- **Locked:** the lock's version and date (02 is `Locked v10`).
- **Not locked:** a draft. The page says so, and the print carries DRAFT across each sheet.

What the set holds, all in mm:

| | |
|---|---|
| Rooms | Each room by its name, in its parts (a traced room can be more than one rectangle), with a short code from its own name: Kitchen-1 is K1, M.. Bedroom is MB, Pow Rm. is PR. Rooms with no units are left out. |
| Doors and windows | Each one's wall, place, width, sill and head (a door's height); a door's hinge and swing; sliding or not. |
| Units | Every unit, filler, panel, counter top and appliance: its tag, name, code, the quotation line it is part of (`SCQuote`, so the drawing and the quote name it alike), footprint on the plan, width, depth, height, height off the floor, front and finish. |
| Furniture | The loose furniture, faint on the plan, so the PM can find his way round the room. |
| Rules | The kitchen rules the design was laid with: fillers from 25 to 150 mm (`KITCHEN_RULES`), a top filler up to 300 mm. |

**Tags.** Units are numbered round the room, wall by wall (top, right, bottom, left as the plan shows them), then along the wall: K1-01, K1-02. Fillers and panels are F (K1-F1), counter tops CT, appliances AP.

**Heights off the floor.** A unit's own fitting height from the catalogue. A counter top, hob and sink sit on the base units under them, as the 3D view lays them (800 mm on 02).

**The front.** From the catalogue's code and name: shutters (2S), drawers (3DR), aluminium glass, open shelves, lift-up and sliding; no handles for a Gola unit or a push-to-open one.

## 2. The page

On screen, HomeLane's light brand (15 Oct 2026; PD first asked for futuristic, then for the brand and a light colour): warm white and white, Royal Blue, Crimson Day for the room's name and what needs eyes, Lato; the drawings on a faint grid, a ring for walls measured, the site assistant as an orb with its bar at the foot.


| Part | Shows |
|---|---|
| Rooms, on the left | Each room with its units and walls; in Site check, how many walls are measured; a red count where something does not fit. |
| Plan | The room with its walls, doors (leaf and swing) and windows. Base and tall units are filled in their finish's colour, with a heavy line on the front. Overhead units and the panels round them are dashed. Tags in place; overhead tags in blue italics. Overall sizes, and a small key plan of the home with the room in it. Walls are lettered clockwise, A, B, C: click a letter for the wall. |
| Elevations | Every wall with units on it, as seen from inside the room, all at one scale so they compare at a glance. Units with their shutters, drawers, glass, shelves and handles (a Gola groove where there are none); fillers and panels hatched; counter top; chimney; doors and windows. Units on the next wall seen side on at the ends. Under it, the widths at each level (base, wall units, lofts) and the wall; over it, where the doors and windows are; at the side, every height from the floor (+800, +1,400). |
| Away from the walls | Units that stand on no wall (an island), on their own. |
| On the right | Click a unit: its tag, name, the quotation line, code, size, fitting height, where it is on its wall (from the wall's left end), front and finish. It lights up in the plan and the elevation. Click a wall: its size and units, and in Site check what was measured. |

A chain's stretch that is one unit end to end reads that unit's size (950, not 949): the plan is kept in screen pixels, which round by a millimetre.

Without `?home=`, the page lists the homes with drawings: version, rooms, units, walls measured and what is to fix.

## 3. The design's own checks

Before anyone is on site, the drawings check the design itself, and list what they find under **For the designer** (a click selects the unit):
- **The same unit twice, in the same place:** same code, same spot, same height.
- **Two units over each other:** on one wall, at the same height, overlapping by more than 25 mm along it (as v4's rules check and design chat measure it). On 02 (v10) it found Bedroom-2's two study tables (B2-01, B2-02) 45 mm over each other; fixed in v11.
- **A unit facing a wall:** its back more than 200 mm off its own wall and its front under 150 mm from the wall opposite, so its back is to the room.
- **A loft with nothing under it** (PD, 15 Oct 2026): outside the kitchen, a loft must stand on a wardrobe or a tall unit, its top within 60 mm of the loft's underside under at least half of the loft (section 9, rule 7 of `07_space_rules.md`). On the v11 set it finds Bedroom-3's loft over the door (B3-06) and the service room's two lofts (SR-01, SR-02), which have no wardrobe under them.

On 02 (locked v10) they found Bedroom-3's loft over the door (B3-01, `hl_lf_s_2s_1000`) twice in the same place, both turned to the wall: two lofts in the quote, one drawn backwards in 3D. No other saved home has a doubled loft. Fixed with PD's go-ahead on 15 Oct 2026, with Bedroom-2's study tables below: one loft taken out, the other turned to the room and flush with the wall, the left study table slid 61 mm to the wall; locked as v11 (its payable a little lower) and the drawings re-made, with nothing left in the design. That fix kept one loft over the door. PD then asked why a loft floats over a door at all: it came from the plan library, which had learned it from 02, and it now breaks the rule above. 02's v11 was overwritten at 00:58 that night by a fresh design (no locks); see the build log.

## 4. Site check: maker and checker

PD, 14 Oct 2026: "if the PM makes a change in one of the dimensions, it actually shows up as well on screen. This then goes back to SpaceCraft to verify. Now, the system can either verify itself or pass it on to a human ... There's almost like a bot that's helping the PM make these changes and calls."

**The maker, the PM.** *Site check* draws every wall **as measured**. He clicks a size in the drawing and types what he measured:
- a wall's length: the dashed red box under the wall ("Measured length? drawn 3,381");
- the ceiling: the box at the wall's top left;
- a door or window: click it, for where it starts from the wall's left end, its width, sill and head (a door's height).

The wall redraws to it at once: the measured length and ceiling, a door or window where it really is, the units where the design has them (from the end of the wall they start at), and in red what no longer fits. Where the drawing had the wall's end, the ceiling or an opening shows as a grey dashed ghost. *Masked on site* and a note stay on the wall's panel.

**Every number can be tapped** (PD, 15 Oct 2026: "I'm not able to still edit the 2D drawing. The individual numbers"). In either view, a PM taps any number in a wall's chains: a unit's or filler's width opens its size box; a space (between the wall and the run, or between two units) opens a space box, and the units beside it move along the wall (Bedroom-3's 1,199 made 1,150 moved both wardrobes, their lofts and panels 49 mm to the left); a door's or window's width opens its box; the wall's total opens its measured length. A change made in the Drawings view switches to Site check, where it shows held to plan. A space sent back by the designer moves the units back.

**Changing a size, and holding the plan** (PD, 15 Oct 2026: "They should be able to recommend a change anywhere to the filler size or shorter size, and it needs to be able to hold ... a 40 mm gap ... They should be able to fill that seamlessly"). In *Site check* the PM taps any unit or filler in an elevation, or *Change its size* on its panel, and types its width or height (with -10, -5, +5, +10 to nudge). Each wall is then re-laid, level by level (base, wall units, lofts), from the end its run starts at:
- a unit or filler made wider or narrower moves the ones after it; a counter over it stretches or shrinks with it; a loft made to the unit under it follows that unit;
- where the run used to meet the wall and now does not, a filler is made to the gap, up to 150 mm (a 40 mm gap gets a 40 mm filler), drawn glowing amber as *new filler*;
- a run longer than the wall is taken by the fillers on it first, down to 50 mm each; what is left is an overrun for the designer;
- the panels made up to the ceiling (top filler, a loft's side panels) are cut to the wall's height as measured.
What changed glows amber, what no longer fits crimson, where it was drawn shows as a ghost. The changes are kept (`site.edits`, by unit tag) and the drawing holds them on every reload.

The assistant judges a change by what the unit can be made at (SKU Creator's sizes, exported with the set): a filler 25 to 150 mm; a unit inside its range, snapped to its steps (K1-06 typed 553 is made 555, steps of 5); outside its range, or a unit that comes in one size, to the designer with a swap proposed; a loft follows the unit below, so changing it alone is asked about. A width change is judged on the run's fit, a height change on the wall's height. A unit made another size moves the quote: the designer re-quotes on the next lock. *Send back* on a change undoes it on the drawing.

**Lengths are face to face.** SpaceCraft draws a wall on the room's edge, half its 6 px stroke either side, so units stand 35 mm in, at its inner face. The drawings measure every wall face to face (Kitchen-1 wall A: 3,311, where the room's edge is 3,381), and so does the PM. Before this, a correct reading would have looked 70 mm short, and a wardrobe built wall to wall looked as if it had 35 mm spare at each end.

**The checker, first the site assistant.** Every reading gets one of three answers, in the panel on the right:

| The assistant finds | It does | State |
|---|---|---|
| A likely slip: ten times out or two digits swapped and then close to the drawing (3,386 for 3,836); a door or window measured from the wrong end; the opposite wall more than 40 mm different; a ceiling 40 mm off the others in the home; anything more than 250 mm (or 8%) off the plan | Asks the PM, with the likely right number to use in one click; *It is right* or *I will measure again* | Check this |
| What the design's own rules absorb (below) | Accepts it on its own and says what changes: the space at the wall's end, a filler made narrower or wider, a top filler made to the ceiling | Accepted by the assistant |
| What they cannot | Sends it to the designer, with a proposed fix | With the designer |

The rules, wall by wall, are the ones the design was laid with (`KITCHEN_RULES`): within 25 mm is as drawn; fillers run from 50 mm (the CIDs' least) to 150 mm; a top filler closes up to 300 mm.

| Measured | Says |
|---|---|
| Shorter | Fits if the space at the wall's ends takes it, else the fillers on the run made narrower, down to 50 mm (to note); else **the units run N mm too long**, proposed: the widest unit made that much narrower. |
| Longer, units wall to wall | Up to 150 mm: a filler of that size closes it (to note). More: **more than a filler closes**, proposed: the widest unit made wider, with a 150 mm filler. |
| Longer, space at the ends | Fits, with the free space said. |
| Ceiling below the top of the units | **N mm below the top of the units**, proposed: those units made that much lower. |
| Ceiling, with a top filler | The top filler is made to it; over 300 mm, **more than a top filler closes**, proposed: taller lofts or a second filler. A loft's side panels and top filler are cut to the ceiling, so they are not units here. |
| A door or window where it is not drawn | **Runs into** the units it now meets (those it met in the design already are not counted), proposed: move them clear; or, if none, that it moved (to note). |

**Telling the assistant in words.** The bar at the foot (⌘K) takes what the PM says, sizes he measured, sizes he wants changed ("make K1-F2 40", "K1-07 should be 850"), and what he found ("wall D is 3,820 and the ceiling 2,735; a gas pipe on wall D, 600 from the left, 900 high"). Claude (`SCClaude.json`, the key beside prototype-3, effort low) turns it into readings, which go through the same checks, and notes on what is not a size: which units it affects, and whether the designer needs to decide. It only takes numbers the PM gave and asks when his words do not say which wall. On 02 it took both readings and placed the pipe between K1-20's top (800) and K1-21's bottom (1,400), noted it, and asked whether the pipe runs up or down. About 12 seconds. Without the key it says so, and the drawing still works.

**The checker, then the designer.** What reaches the designer breaks the design as it stands. SpaceCraft says so under *2D drawings*: "Site check: 1 change for you to review", which opens the drawings as the designer (`&as=designer`; the PM / Designer switch in the header stands in for the login). For each: the PM's reading, the assistant's finding and proposed fix, a note, and **Accept: I will change the design** or **Send back: measure again**. The PM sees the answer on his side.

**Closing.** The designer changes the design in SpaceCraft, locks the next version and re-makes the drawings. On opening, a change he accepted (or one still waiting) whose wall now fits closes on its own: "Fits on the drawings of v11".

**Who said what.** Every reading, answer and decision is kept, in order, with the time: the PM's reading, the assistant's finding, the PM's answer, the designer's decision. A newer reading of the same thing takes over an open one.

Tested on 02 (14 Oct 2026, then cleared; the lengths were then centre to centre, 70 mm longer than face to face): Wall A 3,330 accepted (the space at its end); Wall C 3,381 asked about (Wall A opposite reads 3,330); Wall B 3,386 asked about, *Use 3,836* accepted; door D1 60 from the left recognised as measured from the right; the dressing room's wardrobe wall 2,380 sent to the designer (the units 104 mm too long; D-01 1,190 made 1,090), accepted with a note; SpaceCraft showed "1 change for you to review" until then.

**Where it is kept:** the drawings record's `site.walls` (the readings, by wall: `<room code>|<part>|<side>`, for example `K1|0|T`), `site.edits` (the changed sizes, by unit tag) and `site.log` (each reading, note and message: its state and its trail). Re-making the set keeps both.

## 5. Print

**Print A3**: one sheet a room, in the room order: the plan on the left, the elevations beside it, two to a row, and a title block (HomeLane, the room and its code, customer and home, the version, the date drawn, "all sizes in mm, heights from the finished floor, red dashed: as measured on site", sheet N of M, and a line for who checked it on site).

The scale is a true one, the largest of 1:10, 15, 20, 25, 30, 40, 50 … that fits: on 02 the kitchen's plan prints at 1:40 and its walls at 1:40. The sheet is laid out at 96 px an inch inside 10 mm margins, so print at 100%.

## 6. Data

| | |
|---|---|
| Record | `../spacecraft-drawings/<home id>.json`: `{ id, set, site, summary }`, saved through `/api/drawings` like the homes and plans libraries (each save adds to `history`). |
| Kind | Runtime, not in git. Holds the customer's ID and the home's name. |
| Journeys | `npm run journey -- reset` removes and puts back a journey's drawings with its SpaceCraft homes (same id), and `undo` with them. |
| After a test | Delete the test home's drawings record with its home. |

## 7. Not yet

- **Electrical and plumbing points.** The design has none, so the drawings show none. The PM's note carries them for now.
- **Loose furniture on the elevations.** The TV, for one, is on the plan but not on its wall.
- **The design is not changed for him.** The designer accepts a proposed fix and makes it in SpaceCraft by hand; applying it (a filler or unit made to the new size, a new version locked) is the next step for the assistant.
- **A real login.** PM and Designer are a switch on the page; who measured is not recorded by name.
- **Roster and InsitePro.** The log stays with the drawings; it is not yet filed to Roster's timeline or InsitePro.
- **Masking marks.** Masked is a tick per wall; the page does not yet mark where on the wall.
- **One PM at a time.** Two people saving the same home at once: the last save wins.

Tested on 02 (15 Oct 2026, nothing saved): the dressing room's wardrobe wall measured 40 mm longer got 40 mm fillers at the end of the base run and the lofts; D-F1 made 40 mm wider closed the base gap itself; the wall 60 mm shorter took 44 mm from the fillers and sent 56 mm to the designer; D-04 made 1,100 took its lofts with it and left a 130 mm filler; D-01 nudged to 1,200 (its most) left 120; D-01 at 1,500 went to the designer (700 to 1,200); K1-06 typed 553 was made 555 and the counter followed. In words, "wall B is 2,525 and 2,700 high, make the filler at the left end 60" became the two readings and the change, and Claude asked whether the PM meant D-F1 or the loft's side panel at the same end.
