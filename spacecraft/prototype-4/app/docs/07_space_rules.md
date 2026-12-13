# Space planning rules: living and dining

**What this is:** the rules SpaceCraft uses to decide what goes where in the living and dining areas, from the size of the space, the size of the home and the walking room it leaves. They replace the single living-room recipe that was written for the large sample home and was applied to every plan, small or large.

**Where they live:** `js/space_rules.js`. The numbers are one block of plain data at the top of that file (`window.SPACE_RULES`); change a number there and every new design follows it. Every design records its decisions in a **Space plan** box under the plan summary (right panel), so a designer can see why a piece is there or left out.

**Scope:** living and dining areas, the walkways through the open part of the home, small homes and small rooms (section 1a: the kitchen, bedrooms and foyer), the kitchen (section 9) and the material rules (section 9a). Bathrooms keep their existing rules, with the openings rule (section 0).

**HomeLane catalogue only.** Every rule here runs on the HomeLane catalogue. The old demo kit (`?catalogue=demo`, or a page where the catalogue failed to load) has none of them: it stacks a stretchable kitchen run, a sofa, a dining set and storage on fixed walls, with no zones, clearances or walkways. So on such a page Design reveal does not run and autosave does not save; it says to reload.

---

## 0. Plan first, then design

SpaceCraft works in two stages (`js/planstage.js`):

1. **The floor plan is made right and finalized.**
   - A traced plan arrives as a **draft**. Template homes and the sample plan arrive final.
   - The top bar shows the status; click it for the **plan check**. The check covers:
     - every room named and typed;
     - each room against the size the plan prints (a room much bigger than printed may have taken in a balcony, utility or passage);
     - rooms the plan prints but the plan doesn't draw;
     - a main door, and a way into every room;
     - windows in bedrooms, the living and the kitchen;
     - rooms overlapping, and slivers under 3 ft that are usually ducts.
   - Items marked **!** must be fixed before **Finalize plan**: a room not named or typed, no main door, a room with no way in, rooms overlapping. These are what a design can't be placed on.
   - **Differences from the printed plan are warnings, never blockers:** a room bigger or smaller than printed, a printed room not drawn. The plan as drawn is what the design follows, so a designer who merges or leaves out a space on purpose finalizes as it is. Blank labels the trace read off the drawing are left out of the list.
   - **A room in parts.** Rooms are rectangles, so an L-shaped living or bedroom is drawn as two (or more) parts with the same name. Parts with the same name that touch are one room: naming a part after the room it touches gives it that room's type and group, removes any door between them and opens the wall between them; changing the type of one part changes them all. The check reads the room as one: named and typed if any part is, its parts together (their area, and the space they span) against the size the plan prints, a way in through any part, and a narrow arm (under 3 ft) is not taken for a duct. Two rooms with the same name that don't touch are flagged.
2. **The design is placed on the final plan.** Design reveal waits until the plan is final, so every unit is placed around the plan's real rooms, doors and windows. A final plan's rooms, doors and windows are locked. **Edit plan** unlocks them and clears the design.

**Fixing a draft:**
- **Split a merged room:** where the plan's printed sizes show that a traced room is a printed room plus a missed one side by side (a living with its balcony, a kitchen with its utility), the check offers "Split X off". The cut sits where the sizes put it, and the missed room is named and typed.
  - Which end gets the missed room is decided by what each end touches: a balcony goes on the outside, a kitchen or dining along the living, a utility away from it.
  - Click to split; F flips the cut to the other end.
- **Name, type or split by hand:** select the room and use its panel.
- **Room sizes** (`js/planedit.js`):
  - A traced room shows and takes its **inside** size, as the plan prints it. The walls come from the plan's own wall thickness.
  - **Plan prints ... Use** in the room panel sets the room to its printed size in one click.
  - **Typing a size** moves one side, the one that costs the plan least:
    - a wall shared with other rooms moves, and they give or take the space (preferred when that keeps them near their own printed sizes);
    - shrinking away from a wall that runs on past several rooms leaves the strip as a **Leftover** room: name it, or delete it if it is a duct;
    - an outside wall moves only when nothing else can.
  - **Dragging a handle** on a wall the room shares moves that wall too, and the room next door follows. The handle snaps to walls, to the drawing and to the printed size of either room.
  - **Dragging a wall** between rooms (the pointer turns into a resize arrow) moves it for every room along it.
  - **Moving a room** snaps its edges to walls. Nothing is rounded to a coarse grid; without a wall near, it moves in 1 in steps.
  - **Drawing a room** (Room) over part of another cuts it out of that room; a piece left over becomes its own room.
- **Doors and windows** (`js/openings.js`):
  - "Add doors and windows" puts in the rule-based guess (it replaces any already there).
  - **One door is one object.** A door or window on a wall two rooms share cuts both walls and moves, resizes, flips and deletes as one. It draws one swing, into the bedroom, bathroom, kitchen or utility by default. Both sides keep the space to walk up to it.
  - **Placing** (Door or Window, or D / W): a ghost follows the nearest wall, snapping to the corner (with a 6 in return), to the middle and to 3 in steps. It slides clear of doors and windows already there, and the hint says how far it is from the corner.
  - **Width suits the spot:** 2'6" into a bathroom, 3'6" for the main door, a sliding door onto a balcony, 3 ft otherwise. A window takes up to 4'6".
  - **Moving:** drag it along its wall, or onto another wall.
  - **The selected one gets a toolbar:** Swing (F), Hinge (H), width minus and plus ([ and ]), **Door / Sliding door / Window**, Delete. Arrow keys nudge it 3 in.
  - **Door, sliding door or window:** any opening switches between the three, in the toolbar, in its panel (Type) or with T. A sliding door is full-height glass with no swing, the usual way onto a balcony. Each takes a width that suits it: a sliding door at least 5 ft where the wall allows, a swing door its usual width, a window up to 4'6".
  - **Opening (no door):** a gap in a wall between rooms, as in an open kitchen onto the living or dining. Place one with the **Opening** tool (O), or switch any door or window to Opening (T cycles door, sliding door, window, opening).
    - It starts 4 ft wide, narrower where that is all the free wall; **Whole wall** opens all of the wall the two rooms share (any door or window on that stretch goes).
    - Full height by default; **Lintel at 7'** keeps a beam over it (drawn as dashed lines on both faces of the wall, and built in 3D).
    - It joins the two rooms like a door (the plan check's "way into every room", the walkway check), keeps 3 ft of floor clear on both sides, and no unit stands in it. "Add doors and windows" keeps it and puts no door beside it between the same rooms.
    - It is not the same as an open edge, the line where two parts of one traced room meet; that one has no wall at all and nothing to edit.
  - **A balcony split off a living room or bedroom** gets sliding doors on the wall between them (two or three where the wall is wide), and loses any window on its open edge.
  - **A sliding door to the outside** (a balcony the plan doesn't draw as a room) is a place the walkways must reach, not the main door.

**Units respect the openings.** After the units go in:
- No wall cabinet, loft or tall unit runs across a window; base units and counters may sit under one.
- Nothing stands in a doorway, a balcony door or an opening between rooms.
- Anything that breaks this is taken out and noted.

## 1. Compact homes

A home with less than **750 sq ft** inside (carpet area, balconies left out) is compact. In a compact home:

- no TV unit (a wall-mounted TV only where the viewing distance works, which in practice is rare)
- no crockery unit and no glass display unit
- the dining set is at most a **4-seater**
- nothing stands beside the dining table

## 1a. Small homes and small rooms

The numbers are `SPACE_RULES.small` in `js/space_rules.js`.

| What is small | When |
|---|---|
| A **home** | under 750 sq ft inside (section 1) |
| A **kitchen** | in a compact home, or under 70 sq ft inside, or under 8 ft wide |
| A **bedroom** | under 120 sq ft inside, or under 10.5 ft wide (in any home) |

**Kitchen** (every kitchen, and more in a small one):
- **A sink and a hob, always.** Where no window takes the sink, the sink and the hob are placed together, anywhere on a run. Before this, the hob took the middle of the only run and left no room for the sink (the 1 BHK test home's kitchen had no sink).
- **A small kitchen open to the living** runs its units up to the open side. The 3 ft landing kept in front of a doorway does not apply to a side that is open across most of its length; there the run ends in open floor, like any open kitchen.
- **A small kitchen is also planned without a short wall that only turns a corner.** That frees the corner for the fridge or a tall unit at the end of the long run, and the plan that seats the sink, hob and fridge best is laid.
- **The fridge.** Where no run end in a small kitchen takes it, the double-door (else single-door) fridge stands on a free wall near the kitchen: in the kitchen, then a utility next to it, then the dining area beside it. It keeps clear of windows, doors and their swings, with 2.5 ft in front, and keeps the walkways.

**Bedrooms** (every bedroom, after the furniture is in):
- **Nothing in a door's swing.** A swing door sweeps a quarter circle from its hinge. A sliding door or an opening keeps 3 ft clear in front.
- **The wardrobe's front stays clear:** 2.5 ft (750 mm) in front of hinged shutters, enough for a 500 mm shutter to swing with room to stand aside; 2 ft (600 mm) in front of sliding ones. There is 1.5 in of fitting tolerance.
- **In that order:**
  1. the bed, with its bedsides and rug, slides along its wall (up to 3 ft);
  2. if that is not enough, hinged shutters the bed crowds become a sliding wardrobe;
  3. a bedside still in the way comes out.
  The bed is flagged for a hand check only if it still stands in a swing or a wardrobe's front.
- **A small bedroom keeps one bedside**, on the side away from the door; the other side is the way to the bed.

**Foyer:** a shoe rack beside the main door, clear of its swing (the quarter circle, so the wall beside the door counts), with walking room in front. The foyer is found by its type, whatever the plan calls it.

## 2. Which layout a living room gets

| Living room | Layout |
|---|---|
| Not a compact home, and at least **14 ft** deep both ways (the sample Lakeside home) | **Standard:** TV unit wall, sofa across, coffee table, lounge chair, dining in line on the far side. Unchanged from before. |
| Anything else | **Planned by zones** (sections 3 to 7) |

The standard layout runs everything across one line of the room. It needs a deep room. In an 11 ft deep room it put the sofa 1.5 ft from the TV unit and the dining set into the back of the sofa, which is why it is now kept only for rooms deep enough for it.

## 3. Zones

- **Dining zone:** a room labelled Dining in the same open space, if the plan has one.
- Otherwise the living room is split. The **dining end is the one nearer the kitchen** (else the entrance). It takes about 42% of the room's length, at least 8.5 ft, and the sitting end keeps at least 7 ft.
- **Sitting zone:** the rest.

## 4. The sitting zone, by its floor area

| Size | Floor | Sofa | Table | TV | Lounge chair | Rug, plant |
|---|---|---|---|---|---|---|
| XS | under 80 sq ft | 2-seater | side table | none | no | no |
| S | 80 to 140 sq ft | 3-seater where a wall takes it, else 2-seater | coffee table (small with a 2-seater) | yes, by the TV rules | no | yes |
| M | 140 to 230 sq ft | 3-seater, else 2-seater | coffee table | yes | yes, if it fits | yes |
| L | 230 sq ft and over | 3-seater | coffee table | yes | yes, if it fits | yes |

**Where the sofa goes.** Every placement is tried and the best one is kept:

- **Against a wall.** A 3-seater needs **8 ft** of clear wall and a 2-seater **5.5 ft**. Windows are fine behind a sofa. The wall may not be inside a door's swing, nor within **3 ft in front of a sliding (balcony) door**. In front of the sofa there must be **3 ft** of walking room, or 1.5 ft when it faces an open side of the room.
- **Floating,** its back to an open side or to the dining zone. This is used only when it lets the sofa face a TV wall, as in open plans where the living room's other walls are open or taken.

The order of preference:

1. a TV across from the sofa (a TV unit ranks above a wall-mounted TV)
2. the larger sofa
3. facing into the open space
4. against a wall rather than floating
5. a solid wall behind it rather than a window

## 5. TV

- **TV unit:** only when the sofa sits at least **6 ft** from the unit's front (and at most 11 ft). Never in a compact home or an XS sitting zone. Two units side by side when the wall takes them. For premium briefs, a TV wall panel behind.
- **Wall-mounted TV:** when a TV unit doesn't fit, from **5 ft** away.
- **Size:** a 43-inch TV when the sofa is closer than **7.5 ft**, else the 55-inch (the 65-inch for premium briefs).
- **Alignment:** the TV sits within the sofa's width, give or take 9 inches.
- **Where:** only on a solid stretch of the wall across from the sofa: no window, door, opening or door swing.

## 6. Tables, rug, chair, plant

- **Coffee table:** 1.5 ft in front of the sofa, only if it still leaves **2.5 ft** before the TV, or 3 ft of walking room (1.5 ft toward an open side). If the usual table doesn't fit, the small round one is tried. If that doesn't fit either, a side table goes at an end of the sofa instead.
- **The coffee table faces the sofa:** its long side runs along the sofa, whichever wall the TV is on (PD, 13 Oct 2026; it was laid square to the sofa when the TV was on a side wall).
- **Rug:** under the sofa and coffee table group.
- **A bedroom's rug lies at the foot of its bed** (PD, 13 Oct 2026). It covers the bed's lower 3 ft and runs 2 ft past its foot, 2.5 ft wider than the bed, and stays inside the room. It is laid once the beds are where they end up, after the bedroom rules and what the plan learned, so it follows a bed that moved. Before, each bedroom's rug was laid at a fixed spot in the room the plan named, and on Ben-T-3020000008's plan "Bedroom 2" (a part by the door) took the rug meant for Bedroom-2's bed. A rug the designer lays stays where they put it.
- **Lounge chair:** beside the coffee table, only where it stands clear inside the sitting zone.
- **Plant:** in a free corner of the sitting zone.

## 7. Dining and living storage

- **Dining set:** the largest that fits its zone with **2 ft** all round to pull the chairs out and pass (6, 4 or 2 seats; at most 4 in a compact home). It starts centred, then may move up to 3 ft within its zone. It goes wherever it blocks no door swing and leaves the widest walkways, as near the middle as that allows.
- **Crockery unit** (not in compact homes):
  - It goes in before the dining set, on a solid dining-zone wall.
  - It goes in only if the dining set still fits at the same size. A crockery unit never costs the family seats.
  - The dining set then keeps **2.5 ft** clear of it.
- **Glass display unit:** premium briefs only, not in compact homes. It goes on a free wall of the sitting zone, at least 3 ft from the dining set.
- **Puja unit,** when the brief asks:
  - It goes on a free wall of the living, foyer or passage (the living is preferred).
  - It stays at least **3 ft** from the dining set and never on a wall shared with a toilet.
  - It needs 3 ft of walking room in front.
  - If no wall qualifies it is **left out and noted**, not squeezed in beside the dining table.

Every storage unit needs a solid stretch of wall: no window, door, opening or door swing, and nothing already standing there.

## 8. Walkways

SpaceCraft checks walking space through the open part of the home on a 3-inch grid. It looks at walls, cabinetry and furniture standing on the floor. Wall cabinets, lofts, counters and a wall-mounted TV don't count, because you walk under or past them.

- **From:** the main door.
- **To:** every room door, the balcony and the hob. A balcony door of several sliding panels needs one clear panel.
- **Aim:** a path **3 ft** wide.
- **Minimum:** **2.5 ft**. Below that, optional pieces are taken out, least needed first: the plant, then the lounge chair, the side table, the coffee tables, and finally a kitchen island. A piece is taken out only if that actually widens the path.
- **What gets reported:** any path between 2.5 and 3 ft is noted as narrow. Anything tight (2 to 2.5 ft) or blocked is noted for the designer to fix by hand.
- **Checked while placing, too:**
  - The sofa's placements are tried in order, and the first that keeps every path at 2.5 ft or more is used.
  - The coffee table, lounge chair and plant go in only if they keep it.
  - Each storage unit (crockery, display, puja) takes the best free wall that keeps it, else it is left out and noted.

## 9. Kitchen: a continuous run, built out from the corner

Kitchens are planned in `js/hl_reveal.js` (`kitchen()`); the numbers are `window.KITCHEN_RULES`. People want a continuous kitchen, so every wall with room takes base units, after the floor needed to walk is taken out.

**Which walls take a run**
- A wall's free stretch: clear of doors and openings, of door swings, and of a **3 ft landing** in front of every door or opening into the kitchen. Base units may go under a window.
- A run needs room for **two units (1200 mm)**, unless it turns a corner with a corner unit.
- Two runs facing each other keep **3 ft** between their fronts; when they can't, the wall with less run gives way.
- Two run ends facing each other across a corner (not joined by a corner unit) keep **3 ft** apart, so the walk to a door in that corner is never pinched; the end that gives up less is trimmed.

**In this order**
1. **Corner units first**, where two runs meet. The L-corner unit's return is on its left, so each corner goes on the wall whose left end it is, and its return runs along the other wall. Both runs continue from it. Where an L-corner unit doesn't fit, the other run stops short of the first one (a blind corner) and the run that goes through takes a **blind corner unit** (1050 mm, handleless 1150 mm), its blind part behind the other run; with no blind unit available, that stretch takes only a plain base unit, never the hob or the sink. Wall units turn the corner the same way: the L-shaped corner wall unit, else the blind wall corner unit (800 mm).
2. **The sink, under a window,** centred on it or shifted within the window where the units beside it fit better.
3. **The hob,** with a wall behind it for the chimney (not a window), a unit or more from the sink, 450 mm from a door or a tall unit and 150 mm from a side wall, where the units beside it fill best. If no solid stretch takes it, it goes under a window and the Space plan says so.
4. **Tall units** (oven tower, then a pantry or the slim pull-out) **and the fridge** at the end of a run that meets a side wall (first) or a door, never in front of a window.
5. **Base units run end to end. No gap is left between two units.** The units chosen cover the most of each stretch, then use the fewest units, then cost least; drawers sit beside the hob. The sink (within its window) and the hob (on solid wall, keeping its clearances) slide along the run, to the millimetre, until the units between and beside them fit exactly. What no unit fills goes to an **end** of the run, in this order of preference:
   - open floor where the run meets a door (the run simply ends; a tall unit at that end moves up to the units);
   - the fridge bay, up to 200 mm more room round the fridge (past 100 mm the slim tall pull-out takes 150 mm of it instead, beside the base units);
   - the dead corner behind a blind corner;
   - within the fitting tolerance (under 25 mm at each end);
   - else a **filler panel** against a side wall, a corner unit or a tall unit (25 to 150 mm), as modular kitchens are built.

   A gap between two units is the last resort, taken only when no position of the sink and hob avoids it. A run end with more than 150 mm left against a wall is reported (the catalogue has no base unit narrower than 600 mm; the 200 mm pull-out or 300 and 450 mm units would close it).
6. **Counters** run over the whole base run, round the corner unit's return, and stop at tall units. **Wall units** run over the base runs, clear of windows, doors and the chimney, from the corners out (a corner wall unit where two runs meet, the microwave unit beside the chimney, a glass unit at the far end), end to end from the end they must meet (a corner unit, then a side wall); what they leave lands beside a window, the chimney or open wall, else a wall filler closes it.
7. **Lofts are made to the units under them** (Loft CID: a frame and shutters in line with the shutters below). Each wall unit gets its own loft, at its width, with its number of shutters, so every loft joint sits over a wall-unit joint. The corner wall unit's loft turns the corner with it (a narrow return piece over its second face). The chimney gets a two-shutter loft as wide as the hob unit. The kitchen's lofts form one line, at the wall units' depth and top, over the microwave and corner units too. Tall units get deeper lofts, each made to its unit. Wardrobes get the same: a loft on each wardrobe, at its width, depth and top (a 500 mm single-door wardrobe gets a 500 mm single-shutter loft, 603 mm deep, at 2100 mm). A loft at another width than its SKU is priced pro rata by width from that SKU.
   - **A loft's closures stand at its shutter line** (PD, 13 Oct 2026). A unit's depth runs to its handles, and its shutters stand 25 mm short of that. The catalogue's fillers are made to the shutter line (HWF 578 mm beside 603 mm wardrobes, KWF 348 mm beside 373 mm wall units), and so are the side panels, top fillers and loft bases: the loft's depth less 25 mm. Made to the full depth they stood 25 mm proud of the shutters. A saved design or a learned layout with the old depth is set back on the wall when it opens.
   - **A loft run closes wall to wall, as the units under it do.** Where the run stops short of a wall over the 50 mm filler below, its side panel (LSP, 118 mm) stands flush with the wall and covers the filler's gap. The loft top filler runs between the side panels.
8. **Wardrobes are made to the wall, never left with a wide filler** (PD, 12 Oct 2026). Where a wardrobe run meets a wall, the Hinged Wardrobe CID's filler closes the gap: 50 mm, at most 150 mm.
   - The wardrobes take the rest, made to measure: the fewest equal doors the 2-door and 1-door wardrobes can be made to. The Dress room of Ben-T-3020000002's open-kitchen 3 BHK is 2,485 mm between its walls; it gets two 2-door wardrobes at 1,190 mm with 52 mm fillers, not two at 1,065 mm and a 302 mm filler.
   - A wardrobe's length cap (8 ft in a bedroom, 7 ft in a dress room) gives way when it would leave less than 600 mm of wall beside it. A strip that narrow is wasted space, so the wardrobe takes the whole wall.
   - Past the cap the wall is open floor, with no filler at that end.
   - Where the catalogue's fixed widths still leave more than 150 mm at a wall, the space is left open and noted in the Space plan box.
   - The lofts over the wardrobes are the wardrobe's, whatever their catalogue room: they take the wardrobe style, never the kitchen's.

Each kitchen is planned several ways: with every corner unit, with each in turn left out, with none, and each with the fridge placed first or last. The plan that seats the sink and the hob (the hob against a wall, the sink under a window), keeps a fridge, and has the most base run is laid. The Space plan box says what was chosen.

**The fridge** (a ready-made appliance, quoted at its store price) is the first that suits, then smaller ones if its bay doesn't fit; the bay is the fridge's width plus 50 mm:

| Fridge | When |
|---|---|
| French 4-door (premium) | budget ₹25L or more and a kitchen of 120 sq ft or more |
| Quad 4-door | budget ₹15L or more and 100 sq ft or more |
| Side-by-side | the brief asks for it (big family, almirah, side-by-side) |
| Large double door (396 L) | budget ₹10L or more and 80 sq ft or more |
| Double door (341 L) | otherwise |
| Single door (189 L) | kitchens under 60 sq ft |

A fridge not live in the catalogue yet (the 4-door ones, awaiting the Category check) falls back to the next one, and the Space plan says so. These thresholds are defaults to tune.

**No window over any run:** the sink and the hob are chosen together (section 1a), so the sink always has a place.

## 9a. Material rules

`window.MATERIAL_RULES` (`js/hl_grades.js`) sets the least a unit may be made of:

| Units | At the least | Never | Why |
|---|---|---|---|
| Kitchen base units (base, drawer, corner, sink and hob units, pull-outs) | BWR plywood (Standard grade) | pre-laminated board, MR ply | water at the sink and spills on the counter swell them |
| Bathroom vanities | BWR plywood (Standard grade) | pre-laminated board, MR ply | a wet room |

Every way a grade is set is held to them: the design's grade (a Pre-lam design gets these units at Standard), a unit's own grade (Pre-lam can't be picked, and the panel says why), the materials calculator, Fit to budget (it never steps these units below Standard) and design chat (it is told the rules). The quote's materials line says "BWR plywood at the least".

## 10. Pieces for smaller homes

Added in SKU Creator (`furniture.modern@1`) and exported to the catalogue:

| Piece | Size (mm) | Price |
|---|---|---|
| 2-seater sofa, track arms | 1500 × 880 | HomeLane Store match |
| Small round coffee table, walnut top | 600 dia | HomeLane Store match |
| Side table, marble top | 450 dia | HomeLane Store match |
| 2-seater dining set | 750 table, 2 chairs | placeholder until a store match |
| 43-inch TV | 968 wide | HomeLane Store match |

## 11. Not covered yet

- **Bedrooms:** the bed wall and the wardrobe wall are still chosen by the existing bedroom rules; section 1a then keeps the doors and the wardrobe's front clear. A smaller bed for a very small bedroom is not in the catalogue yet; the queen is the smallest. A study table in a 1 BHK's bedroom (a work-from-home brief) is not placed yet.
- **Kitchen:** no work-triangle check yet. Base units come only in the catalogue's widths (600 and 800 mm, plus 750 and a 200 mm pull-out handleless), so a filler panel is still needed at some run ends (most often beside a corner unit), and very short runs (the compact 2 BHK's 2.3 m kitchen) can be left more than a filler takes. The filler panels (KBF-54, GBF-54, KWF-54) and the 200 mm handle-line pull-out are in SKU Creator waiting for approval; until then a filler shows as an open gap at that run end. Lofts are made to width and priced pro rata; HomeLane's loft rate may be by area.
- **Puja unit:** there is no wall-mounted or corner puja SKU yet. That is what a compact home usually needs.
- **Vastu:** no orientation rules (puja facing, kitchen corner, bed direction).
- **Rooms on the standard layout:** these keep their earlier layout. The walkway check still runs on them and reports in the Space plan box.
