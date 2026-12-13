# Space planning rules: living and dining

**What this is:** the rules SpaceCraft uses to decide what goes where in the living and dining areas, from the size of the space, the size of the home and the walking room it leaves. They replace the single living-room recipe that was written for the large sample home and was applied to every plan, small or large.

**Where they live:** the numbers are SKU Creator's, on its one rule register (`SKU Creator Alterego/packages/core/src/rules/spacecraft.ts`, shown under Standards, SpaceCraft planning), and come to SpaceCraft in the catalogue with each release (`HL_CATALOGUE.rules`: `space` for `window.SPACE_RULES` in `js/space_rules.js`, `kitchen` for `window.KITCHEN_RULES` in `js/hl_reveal.js`, `material` for `window.MATERIAL_RULES` in `js/hl_grades.js`; since 28 Oct 2026 also `space.doors`, `space.beds` and `space.wardrobe` for the main door, a king bed's room and wardrobe runs, `kitchen.gola` for the handleless kit's budget, and `budget` for the budget fit in `js/budget_fit.js`). Change a number in SKU Creator: it is a rule change, so `npm run check:rules -w server -- --designs` runs the reference designs on it before the release that sends it. The copies in the SpaceCraft files stand in only for a catalogue from before release 48 (since 20 Oct 2026). Every design records its decisions in a **Space plan** box under the plan summary (right panel), so a designer can see why a piece is there or left out.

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
  - **A way into every room** (21 Oct 2026). After the door rules (a bedroom to its passage, a toilet to its dress,
    passage or bedroom, the utility to the kitchen, and so on), a room still shut off from the main door gets one door
    into the reachable room it is most likely entered from: a bedroom the passage, else the living (many flats have no
    passage), a toilet the passage, its bedroom or the living, a study or pooja the passage or living, a store the
    passage or kitchen, a utility the kitchen, a balcony the living or a bedroom (sliding doors). Never a toilet onto a
    kitchen, a balcony or the foyer. One room at a time, until every room is reached (`js/editor.js` `reachEveryRoom`).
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
- **Every bedroom by its type and size, never its name** (PD, 24 Oct 2026: a 13.4 x 12.6 ft Bedroom-2 was left empty because a 5.5 x 4.1 ft strip was named "Bedroom 2"). Every room typed bedroom that takes a bed with walking room (the bed's size plus 2 ft each way) is furnished, largest first, a room drawn in parts once: the master is the one named so (M. Bedroom, Master), else the largest; the others follow by their number, then size (`homeBedrooms` in `js/editor.js`). A fourth bedroom and more get a bed and wardrobe too. A room typed bedroom too small for a bed gets none.
- **Each bedroom its own bed** (PD, 21 Oct 2026: one queen in every room "looks bad"). From HomeLane's own bed lines (HL-BED-*): the master a king where it fits (`KING_ROOM`, below), any other bedroom a queen, a child's room a single (a room named for a child or with a children's wardrobe; in a home of three or more bedrooms whose brief speaks of a child, its smallest bedroom after the master). Each nearest the price the budget points to (a dearer bed line as the budget rises past 9 and 15 lakh), and a different line in each room (`bedIdFor`, `HL_BED_KIND` in `js/hl_reveal.js`). A store bed swapped in is a bed to the bedroom rules too.
- **The bed fits the room** (PD, 15 Oct 2026: "if the bedroom is smaller than a certain size, it gets a queen bed"). A premium home's king (6.3 x 6.6 ft) goes only in a bedroom at least 12 ft on its shorter side and 180 sq ft in all (`KING_ROOM` in `js/hl_reveal.js`, sent since 28 Oct 2026 as SKU Creator's `sc.space.beds`; both numbers assumed, PD to set); every other bedroom gets the queen (5.3 x 6.7 ft). The bed is chosen room by room (`bedIdFor`), no longer for the whole home. On TMP-LAKESIDE the master bedroom (12 x 16) keeps the king; Bedroom 2 (12 x 14.5, 174 sq ft), whose king stood in its hinged wardrobe's front with no sliding wardrobe to fit, now has the queen and no "move it by hand".
- **The bed first** (PD, 21 Oct 2026: "the bed must be placed first, and the detailing should be done around it, not the other way"). The bed for the room is chosen first (`bedIdFor`), and its real size sets the rest (`bedDims`, `pickWardrobeWall` in `js/editor.js`): the wardrobe goes on the foot wall only where the room is deep enough for this bed, the floor the wardrobe opens into and the wardrobe; else on a side wall the bed stands clear of. A bed beside a side wardrobe keeps that floor too. Before, the wardrobe wall was picked for a 5 x 6.5 ft bed whatever bed the room got, and the bed was then pushed about to clear it (7 of the test plans' 15 first designs had a bed in a wardrobe's front; 2 now, both on Lakeside).
- **Sliding wardrobes in a small bedroom** (PD, 21 Oct 2026: "in rooms below a certain size, we must do the wardrobe as a sliding wardrobe instead of a hinged wardrobe. The sliding wardrobes require less space"). A small bedroom (above: under 120 sq ft inside or under 10.5 ft wide, numbers PD to set) gets a sliding wardrobe made to its wall, needing 2 ft in front, not 2.5 (`wardrobeSlides`). Its wardrobe wall is first one a slider fits (the narrowest, 1500 mm, and its filler) where the bed still stands clear (`slidingMinFt`). Where no wall the bed leaves free takes one, it stays hinged and the Space plan box says so (Type B3's Bedroom 3 with a king: 4.8 ft of free wall). The design check flags hinged wardrobes in a small bedroom where a slider would fit, and Fix makes them sliding (`bed.sliding-small`).
- **A study table only in a bedroom big enough** (PD, 21 Oct 2026: "A study table should only be in rooms above a certain size. Otherwise, no"). None in a small bedroom (same numbers); where the brief asks for a desk and no bedroom is big enough, the Space plan box says so. The design check flags one added by hand, and Fix takes it out with its chair (`bed.study-size`).
- **Nothing in a door's swing.** A swing door sweeps a quarter circle from its hinge. A sliding door or an opening keeps 2.5 ft clear in front, the walkway's minimum (PD, 21 Oct 2026: "2.5 ft. kept there is okay. Because walkways are also 2.5 ft"; it was 3 ft).
- **The wardrobe's front stays clear:** 2.5 ft (750 mm) in front of hinged shutters, enough for a 500 mm shutter to swing with room to stand aside; 2 ft (600 mm) in front of sliding ones. There is 1.5 in of fitting tolerance.
- **In that order:**
  1. the bed, with its bedsides and rug, slides along its wall (up to 3 ft);
  2. if that is not enough, hinged shutters the bed crowds become a sliding wardrobe: the hinged run goes whole, with the fillers at its ends, and the sliding wardrobe takes only the room between what else stays on that wall; if none fits there, the hinged one stays (15 Oct 2026: before, it could land 186 mm over a hinged wardrobe left beside it, TMP-LAKESIDE Bedroom 3, found by v4's rules check);
  3. a bedside still in the way comes out.
  The bed is flagged for a hand check only if it still stands in a swing or a wardrobe's front.
- **A small bedroom keeps one bedside**, on the side away from the door; the other side is the way to the bed.
- **Walking room all round the bed** (PD, 22 Oct 2026: "Beds need walking space all around, and nothing can block the way there"). Every bed keeps **2 ft** of floor (`bedAroundFt`, PD's number of 22 Oct 2026, in SKU Creator's register from release 51) along both long sides, past its bedsides, and across its foot: the walls that far off, nothing standing there, and the way to each side from the bedroom door open. A wardrobe's front counts as that floor. In a small bedroom (above: under 120 sq ft inside or under 10.5 ft wide) one long side of the bed may stand against the wall, where the other side and the foot keep their 2 ft (PD, 22 Oct 2026: "One side to the wall"; the compact 2 BHK's 10.5 x 10.5 ft Bedroom 2 takes no queen with 2 ft either side and a wardrobe). A study table or a dresser takes 2 ft in front of it for its chair or stool, and a desk that moves takes its chair with it. First the bed and its wall are chosen for it: of the room's bed lines, one that keeps that floor with the wardrobe the room takes (a hinged one where its wall is too short for a slider: Type B3's Bedroom 3 takes the 5.12 ft Channel queen, not the 5.6 ft Oaklyn); the bed's wall where it keeps the floor, a solid wall first and under a window only where no solid one does; another wardrobe wall where the first one picked would cost the bed its floor (the 2 BHK test plan's Bedroom 2: a 1600 mm slider on the side wall, not a 2400 mm one at the foot); and, where no wall takes a wardrobe at all, the bed on the wall that keeps its floor (the compact 2 BHK's master, under its window). A bed they said yes to goes in only where it keeps the floor, else the room keeps its own. Then, as it is laid:
  1. the bed slides along its wall, the door swings and wardrobe fronts still clear;
  2. where a wall on one side and a hinged wardrobe's front on the other leave too little, the hinged run on that wall becomes a sliding wardrobe (2 ft in front, not 2.5) where the bed then keeps its floor. The Space plan says how wide it was and is (Type B3's Bedroom 2: 2200 mm of hinged, 1600 mm sliding);
  3. a loose piece there (a plant, a chair, a desk they said yes to) moves to the nearest free floor of the room, against a wall where it can; a study table or a dresser slides along its wall, its chair with it. What finds no place comes out, with a note. A piece that shuts the way from the door to a side of the bed does the same.
  This runs when the bedrooms are furnished and again after the rest of the design (the pieces they said yes to, the work chair at the study table). A piece they said yes to never goes onto that floor. A bed still short of it is noted and flagged (`bed.around`, a must-have, with Fix): there the room is too small for that bed even with one side to the wall.

**Foyer:** a shoe rack beside the main door, clear of its swing (the quarter circle, so the wall beside the door counts), with walking room in front. The foyer is found by its type, whatever the plan calls it.

## 2. Which layout a living room gets

| Living room | Layout |
|---|---|
| Not a compact home, and at least **14 ft** deep both ways (the sample Lakeside home) | **Standard:** TV unit wall, sofa across, coffee table, lounge chair, dining in line on the far side. Unchanged from before. |
| Anything else | **Planned by zones** (sections 3 to 7) |

The standard layout runs everything across one line of the room. It needs a deep room. In an 11 ft deep room it put the sofa 1.5 ft from the TV unit and the dining set into the back of the sofa, which is why it is now kept only for rooms deep enough for it.

## 2a. An open living space (PD, 22 Oct 2026)

PD, 22 Oct 2026: "anything that is mentioned in the type as living or dining should be considered a uniform space"; "we can literally place the sofa, dining table, TV unit, or anything anywhere in that particular space"; "ensure that the main door is fully left open and that there is a proper amount of space around it without blocking anything". It came from a live design: the sofa, the dining set and a partition stood at the main door while the big dining area stayed empty, and after renaming the parts, the TV unit blocked the passage.

- **One space.** Every room typed living or dining (or, untyped, named living, dining, lounge or drawing) that opens into another is one floor (`SCSpace.of` in `js/space_rules.js`). A wall drawn between two of its parts is no wall; its outer walls are. A sofa, a dining set or a TV unit may stand across the line between two parts. An open kitchen beside it stays the kitchen: the space keeps clear the floor in front of the way into it.
- **Bedrooms are one only by name.** A bedroom drawn in parts with one name is one room (a two-part Bedroom 3); Bedroom 1, 2 and 3 are separate rooms (PD: "the rules of the living room are different").
- **When it applies.** A space of two or more parts, or a single living room that is compact or under 14 ft on a side, is planned as an open space. A single living room at least 14 ft both ways, in a home that isn't compact, keeps the standard layout (section 2).
- **The main door first.** Kept clear before anything is placed:
  - in front of the main door: its width and half a foot either side, 4 ft in;
  - in front of each opening from the foyer into the space: 1 m either side of it and 1.2 m in (with the main door's landing and the step in, sent since 28 Oct 2026 as SKU Creator's `sc.space.doors`). A wall-hung TV unit may hang there (PD, 21 Oct 2026), as its floor stays clear;
  - the way in: a 3 ft path from the main door to a step past the foyer opening, the best of several steps across the opening's width;
  - in front of each open way into a kitchen, a passage or a utility: 2.5 ft, across the opening. A dining set's chairs may be pulled out into it; the table may not stand in it.
- **The sitting first, then the dining** (PD, 22 Oct 2026: "The dining table basically takes secondary precedence"). Tried in this order, and the first that stands is laid:
  1. a 3-seater sofa and a 6-seater dining set, where the space takes it (at most 4 seats in a compact home);
  2. a 3-seater and a 4-seater, the default;
  3. a 3-seater and a 2-seater;
  4. a 2-seater sofa and a 2-seater dining set;
  5. a 3-seater and no dining set;
  6. a 2-seater and no dining set.
  In every step, a sofa across from a wall that takes the TV comes before any sofa without one (every living room has its TV unit, PD 21 Oct 2026). A step **stands** when its dining set and its sofa, laid where planned, keep every walkway at the minimum and the way in at 3 ft; one that keeps every walkway at 3 ft comes first.
- **The TV first** (PD, 26 Oct 2026: "We need to find the longest available wall. We should figure out if that can be the wall unit, and then this sofa and everything else behind or around it"). The space's walls with no door, window or opening in them, a wall running on through two parts as one, longest first: on the longest, every step above is tried with the TV there before a shorter wall is, the dining set fitting round them or left out. A sofa standing free stands at most 11 ft from the TV wall, the floor behind it left free; where the wall behind it can't take it (a door or an opening in it), it stands free with a walkway behind. A sofa standing free, and the pieces round it, keep off the floor in front of every door (a sliding door's 2.5 ft).
- **Where they go.** The dining set goes behind the sofa where the floor takes it (PD, 24 Oct 2026: "The dining should ideally sit behind the sofa"): a sofa standing free in the room, its back to the floor, scores the dining spot behind it, the nearer its middle the better. Otherwise near the kitchen, never beside a passage or the way in (a spot within 3 ft of the floor kept there loses out; before, 02's dining stood by the Wide Passage opening), off the walkways, in the part named Dining where it is a close call. The sitting takes the rest of the floor, on a wall that takes the TV, in the part named Living where it is a close call. The sofa needs no floor kept behind or beside it, but never stands across a door, an opening or the floor kept in front of them.
- **The TV unit keeps the way in.** A console that would narrow the way in, wall-hung too, is made shorter or moved along its wall until the way in keeps 3 ft (Type B3: 1500 mm, wall-hung). A TV wall they said yes to does the same with its own console (Type B3: the 2.7 m console made 2550 mm).
- **Nothing laid after them narrows a walkway.** The side table, plant, lounge chair, crockery, display and puja unit each go in only where they keep every path at the minimum, the way in at 3 ft, and a path already under the minimum no narrower (22 Oct 2026: on Type B3 a side table left the way to the bedrooms tight, then a plant and a display shut it).
- **A sofa slid along its wall stands where it is slid.** With no TV across to centre on, each sofa is tried at several places along its stretch; a small (XS) sitting area's side table then goes at its end only where that keeps the way clear. A swing door on the next wall takes from the sofa's stretch only what its quarter circle reaches, not the square in front of it. The compact 2 BHK, whose living and dining are a hub (ways to the kitchen, the passage, the balcony, both bedrooms and the utility, the way in across the living), gets a 2-seater under the living window that way, and no dining set: the sitting comes first.
- **When no step stands,** no sofa is laid and the Space plan box says so ("add seating by hand").
- **A TV wall they said yes to** never stands with its console over a unit already on its wall (a puja or display unit): it slides along its stretch clear of it, else it is left out with a note.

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

- **A TV unit and a TV panel in every living room** (PD, 21 Oct 2026: "Must keep a TV unit and a wall panel behind the TV in all cases, and must go on the wall, the longest wall available in the living room, preferably"). Every home's living room has a TV unit (a floor console where the sofa sits at least **6 ft** from it, else a wall-hung unit made to the wall) and a TV panel behind the TV, at every budget and in compact homes too (before: only premium briefs had the panel, and compact homes and XS sitting zones no unit). A layout whose TV wall is one of the room's long walls scores higher. The budget fit never cuts the panel. Where no wall faces the sofa (the compact 2 BHK's living room, 11.6 x 5.1 ft, its long wall all doors), the design check flags it for the designer (`living.tv-unit`); a unit with no panel gets Fix "Lay the TV panel", centred on the TV.
- **A TV wall they said yes to** goes where the TV already is and takes its place (before: into the biggest living room, so the open-kitchen 3 BHK's Dining took a second TV), kept to its wall's clear stretch, clear of doors and corners.
- **Wall-mounted TV:** when a TV unit doesn't fit, from **5 ft** away.
- **Size:** a 43-inch TV when the sofa is closer than **7.5 ft**, else the 55-inch (the 65-inch for premium briefs).
- **Alignment:** the TV sits within the sofa's width, give or take 9 inches.
- **Where:** only on a solid stretch of the wall across from the sofa: no window, door, opening or door swing.
- **The longest stretch, on a TV unit made to it** (PD, 21 Oct 2026: the TV stood on a 900 mm kitchen base unit on the
  short stretch nearest the sofa, with a longer one free). Of the stretches across from the sofa, the longest that takes
  the narrowest console and 100 mm each end gets the TV, and the sofa centres on it; a layout whose TV stretch is longer,
  or on one of the room's long walls, scores higher. The console is made to the stretch (up to 2100 mm, in its sizes). A
  stretch too short for a floor console takes a wall-hung unit made to it (the floating drawer unit from 400 mm), the TV
  on the wall over it. The pair of base units is laid only when the catalogue has no console of either kind.
- **A TV panel added by hand goes behind the TV** (PD, 21 Oct 2026: a Salvis TV panel added from Add found no free run
  beside the console and went on another wall). From Add or the design chat, a TV back panel goes on the TV's wall,
  centred on the TV, its foot behind the TV unit; wall panelling added to a living room does the same, and in a bedroom
  it goes behind the bed (`HL_PANEL_SPOT`, `js/rules_complete.js`). A TV panel dropped anywhere in the room still goes
  behind the TV; wall panelling dropped at a wall stays there, as does a panel the chat is told to put on a named wall.
- **The TV unit stays out of the way in** (21 Oct 2026, found by the design check on Type B3). The way-in rule keeps 1 m
  either side of the opening from the foyer clear, 1.2 m deep, and that zone reaches along the walls beside the opening.
  A TV unit in it slides along its stretch out of the zone while the TV still faces the sofa (within 1.5 ft). Where it
  can't, the TV hangs on the wall with no unit under it, since a TV on the wall stands in nobody's way. Before, the
  way-in rule moved the console to the wall behind the sofa, and the TV stayed on its wall alone.

## 5a. Washrooms

- **The vanity by the door** (PD, 21 Oct 2026: "In washrooms that open from the side, the wash basin must be in front of the door, and the vanity also should be there"). A door in the outer third of its wall (opening from the side) has the vanity on the wall it faces, in line with the door. A door in the middle third has the vanity to one side, at the end of the wall it faces ("If a washroom opens from the middle, then the vanity, generally, ... is on one side of that and covers the end of the wall"; read as the facing wall, PD to confirm). Where that wall can't take it, the longest clear wall, as before (`js/hl_reveal.js`). The vanity's counter (2.85 ft) stands under a window with a higher sill (the plans' washroom windows: 3 ft); its mirror goes over it only where it clears the window, else the Space plan box says so. The budget fit keeps each washroom's basin vanity and cuts only its mirror cabinet, wall units and shelves (before, four of the Lakeside reference designs had four washrooms each with a mirror cabinet and no basin; v5's starter home s1, once its TV unit came in, had a bathroom with neither).

- **The washroom as the builder drew it** (PD, 8 Nov 2026: "for every plan, keep a placeholder WC and a shower area so that we are able to plan the washroom vanity accordingly. It should be as per the existing layout"). On a plan traced from a builder's sheet (v4's societies), Claude reads each washroom's WC (the wall it backs onto, set in the wall or standalone), basin and counter, shower area and the wall its tap lines run on off the sheet, and a person checks them in the plan lab (`prototype-4/external/server/firstcut.mjs` fixturesPass). The WC and the shower area stand in the design as placeholders, outlines in 2D and a WC and shower tray with a glass screen in 3D, never priced (`js/hl_complete.js` HL_DRAW_FIXTURES, HL_WASHROOM_3D). A shower drawn as a fitting alone is the 900 mm square in front of it. The vanity goes, in this order (`js/hl_reveal.js`):
  1. Where the sheet draws the basin, made to its counter: the two-door vanity from 600 mm, else the one-door from 300, beside the WC as drawn.
  2. No basin drawn: on the wall the tap lines run on, with the WC and the shower, nearest the door, where it takes 600 mm or more (PD, 9 Nov 2026: "the tap lines are typically on one wall of a washroom only"). The wall is Claude's reading, else the WC's wall when the shower is on it too.
  3. Else by the door, as PD set out on 8 Nov: a door at one end of its wall has the vanity in front of it; a door in the middle has the WC in front and the vanity on the side wall with the longer counter, at the door's end.
  4. Else the longest wall clear of the WC, the shower and the door; else none, and the Space plan box says so.
  Never over the WC or in the shower area, 150 mm clear of the WC unless the sheet draws them closer. The mirror over it is no wider than the vanity.
- **A cabinet over a WC set in the wall** (PD, 9 Nov 2026, with a photo of one: "a closed wardrobe above the WC, but you can also have open shelves. It's a very similar construct. You basically have a frame, and then you decide if you want to give shutters or partial shutters, or just keep it completely open"). Over an inset WC (its cistern concealed, the flush plate on the wall) a frame in the recess, from 1200 mm (above the flush plate) to 2100 mm (the door head line), 250 mm deep so a head clears it, as wide as the recess up to 900 mm, clear of the shower area, of doors and windows and of anything hung on that wall (`wcCupboard`). By the brief: shutters (the vanity wall cabinet, VW2S); open below and shutters above when its look is open shelves and it asks for storage too; open shelves (two open wall shelves, VOW-1RS) when its look is open shelves alone, or when the recess is under 600 mm. Each is its catalogue unit made to measure and hung lower (`<id>-wc<mount>-d<depth>[-h<height>]`, `HL_OVER_WC` in `js/hl_catalogue.js`), priced at its size; the quote calls it "Cabinet over the WC" or "Open shelves over the WC". A window over the WC leaves it out, and says so. A frame SKU in SKU Creator, its fronts a setting, is its proper home (assumed numbers: 1200, 2100 and 250 mm, PD to confirm).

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
- **Glass display unit:** premium briefs only, not in compact homes, and only where the space has no crockery unit: one tall glass unit to a living space (PD, 8 Nov 2026: "two of these glass wardrobes unnecessarily kept, which just block space"; design case 16). It goes on a free wall of the sitting zone, at least 3 ft from the dining set. A nook takes a closed sideboard or drawers where a glass unit already stands.
- **Puja unit,** when the brief asks:
  - It goes on a free wall of the living, foyer or passage (the living is preferred).
  - It stays at least **3 ft** from the dining set and never on a wall shared with a toilet.
  - It needs 3 ft of walking room in front.
  - If no wall qualifies it is **left out and noted**, not squeezed in beside the dining table.

Every storage unit needs a solid stretch of wall: no window, door, opening or door swing, and nothing already standing there.

**The living room's limits** (PD, 8 Nov 2026: "The living room layout is just all over the place. We need to limit and fix how we place it"; design case 16). Every design, learned or laid by the rules:
- **A coffee table with the sofa.** A bigger sofa they said yes to moves it out in front of itself, clear of the floor before the TV, else a smaller one goes there; only where none has a place is it set aside and said (the sofa they chose comes first). A side table stands in for it in a small sitting area; a sitting area too small for either is named by the design check (a good-to-have).
- **The floor in front of the TV:** 2.5 ft from the TV unit's front, across the TV's width, with nothing loose on it. A coffee table a later step left there moves toward its sofa (1 ft from it at the least), else the sofa is set back with it where the floor behind is free and the ways keep their width, else a smaller table, else it is noted. The TV is on its unit, never hung alone at a unit's height.
- **One feature on the TV wall:** no panelling beside the TV panel; a TV wall they said yes to takes the panelling there out whole, and is laid only when its console and every part are in the catalogue.
- **Kitchen fillers only in kitchens.**

## 8. Walkways

SpaceCraft checks walking space through the open part of the home on a 3-inch grid. It looks at walls, cabinetry and furniture standing on the floor. Wall cabinets, lofts, counters and a wall-mounted TV don't count, because you walk under or past them.

- **From:** the main door.
- **To:** every room door, the balcony and the hob. A balcony door of several sliding panels needs one clear panel.
- **Aim:** a path **3 ft** wide.
- **The way in from the main door** keeps the aim, 3 ft (PD, 22 Oct 2026; section 2a). A piece never makes a path that is already under the minimum narrower still.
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
- **The kitchen keeps to its share of a whole home's budget** (PD, 24 Oct 2026: "it is okay to give up to 45% of the value to the kitchen. Ideally, it should be at the 40% mark"). In a home with a kitchen and a bedroom or living room, a U or G kitchen that would come to more than **45%** of the budget even at its leanest (tall units and lofts out, each unit at its lowest grade, the store's plainest hob, chimney and sink, at the default discount with the design fee) is planned as the **L** that seats the sink and the hob best, and the Space plan box says what each came to (`planCost` in `js/hl_reveal.js`). Then the budget fit brings a kitchen over 45% to about **40%**: its tall units, its lofts, the plainest appliances (unless the brief named its appliances or burners), then its grades a step at a time (`kitchenShare` in `js/budget_fit.js`). Its base and wall units always stay. A first design only: a designer's refit keeps the kitchen they set. The two numbers are SKU Creator's (`rules.budgetSplit`, `kitchenTarget` 0.40 and `kitchenMax` 0.45), assumed until PD sets them. Before, 02's plan as a 12 lakh home had a kitchen at list of more than half the budget: the Gola kitchen learned from 02's larger design, laid again. Now it comes in under the cap.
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
   - **One top line** (SKU Creator's rule `sc.kitchen.top-line`, sent as `rules.kitchen.topLineMm` since release 59; PD, 6 Nov 2026, from HomeLane's design check). The tall units top out at the plinth and their 2000 mm carcass, 2110 mm in a handle kitchen and 2130 in a Gola one, and the wall units hang with their tops on that line (a 600 mm one from 1510 or 1530 mm), the microwave unit and the wall filler with them. So every loft, made to the unit under it, sits on one line over tall and wall units alike. Each is made at the line as a unit of its own (`HL_ON_LINE`, `<id>-m<mm>`): the catalogue's own wall units keep the height it sends, so a home saved before keeps its wall units under its lofts. A catalogue without the line hangs them where it says.
   - **The slim pull-out of the kitchen's own line**: a Gola kitchen takes the Gola one (GOLA-T1SPOJC, release 59), never the handle line's beside its Gola units.
7. **Lofts are made to the units under them** (Loft CID: a frame and shutters in line with the shutters below). Each wall unit gets its own loft, at its width, with its number of shutters, so every loft joint sits over a wall-unit joint. The corner wall unit's loft turns the corner with it (a narrow return piece over its second face). The chimney gets a two-shutter loft as wide as the hob unit. The kitchen's lofts form one line, at the wall units' depth and top, over the microwave and corner units too. Tall units get deeper lofts, each made to its unit. Wardrobes get the same: a loft on each wardrobe, at its width, depth and top (a 500 mm single-door wardrobe gets a 500 mm single-shutter loft, 603 mm deep, at 2100 mm). A loft at another width than its SKU is priced pro rata by width from that SKU. **One line in every room** (PD, 8 Nov 2026: "We can't have differential height of wardrobe shutters and loft shutters anywhere in any room"; design case 15): a room's wardrobes are made to one height (its most common, the taller on a tie; its fillers with them), and every loft is made from where it sits up to the ceiling, so its top filler is the Loft CID's 100 mm of filler space everywhere and every loft on a line is one height. The joinery runs to the slab whether the room has a false ceiling or not; the false ceiling stops at its face, or stays at the slab for the swing of its doors where they reach above its underside (design case 14).
   - **A loft's closures stand at its shutter line** (PD, 13 Oct 2026). A unit's depth runs to its handles, and its shutters stand 25 mm short of that. The catalogue's fillers are made to the shutter line (HWF 578 mm beside 603 mm wardrobes, KWF 348 mm beside 373 mm wall units), and so are the side panels, top fillers and loft bases: the loft's depth less 25 mm. Made to the full depth they stood 25 mm proud of the shutters. A saved design or a learned layout with the old depth is set back on the wall when it opens.
   - **A loft run closes wall to wall, as the units under it do.** Where the run stops short of a wall over the 50 mm filler below, its side panel (LSP, 118 mm) stands flush with the wall and covers the filler's gap. The loft top filler runs between the side panels.
   - **A loft stops short of its side panel** (Loft CID: the side visible panel is fixed on the frame and the shutters stop short of it; PD, 16 Oct 2026). The panel (118 mm: the 18 mm panel and its 100 mm frame) stands inside the run's end, so the loft under it is made to the panel's inner face (`HL_LOFT_TRIM` in `js/hl_reveal.js`). Before, the loft ran on under the panel: in 3D the two showed through each other, and the loft was priced over the panel's width as well. A design saved unlocked is set right when it opens; a locked one keeps its quote and is drawn right in 3D.
   - **A loft stands on a unit; nothing floats** (PD, 15 Oct 2026: "Just make sure the rules are clean and we don't have these random modules in the room"). Outside the kitchen a loft sits on a wardrobe or a tall unit: that unit's top meets the loft's underside (within 60 mm) under at least half of the loft. That is why a wardrobe's loft needs no base panel: the wardrobe's top is its base. The kitchen's loft line may run over the chimney or a gap, and there the loft base (`loftBaseK`) closes its underside.
     - What breaks this is taken out and noted in the Space plan box (`HL_ORPHANS`, `HL_TIDY` in `js/hl_reveal.js`): a loft with nothing under it, a loft panel (side panel, base or top filler) with no loft beside it, and a stray loft's own panels.
     - The plan library (`js/planlib.js`) never learns one, and tidies each room it replays. Before, Bedroom-3 of TMP-OPEN-KITCHEN's plan replayed a loft over its door into every new design, and Bedroom-2 a loft top filler with no loft.
     - The plan library's starting point is taken after the budget fit (`js/budget_fit.js`), so the fit's cuts are not learned as a designer's edits. Before, they were: the plan had learned an empty foyer and living room, and wardrobes cut down with their lofts left behind.
     - A loft a designer puts up by hand with nothing under it is flagged on the drawings ("a loft with nothing under it") and not learned, but left in the design. A freestanding loft (over a door or a passage) would need a base panel under it, as the kitchen's has; SpaceCraft makes none, and has no rule for one. Adding it is PD's call.
8. **Wardrobes are made to the wall, never left with a wide filler** (PD, 12 Oct 2026). Where a wardrobe run meets a wall, the Hinged Wardrobe CID's filler closes the gap: 50 mm, at most 150 mm.
   - The wardrobes take the rest, made to measure: the fewest equal doors the 2-door and 1-door wardrobes can be made to. The Dress room of Ben-T-3020000002's open-kitchen 3 BHK is 2,485 mm between its walls; it gets two 2-door wardrobes at 1,190 mm with 52 mm fillers, not two at 1,065 mm and a 302 mm filler.
   - A wardrobe's length cap (8 ft in a bedroom, 7 ft in a dress room) gives way when it would leave less than 600 mm of wall beside it. A strip that narrow is wasted space, so the wardrobe takes the whole wall.
   - **What is left to the wall is used** (PD, 21 Oct 2026: "operate the wardrobe based on space available"). Between the run and a wall, 350 to 650 mm takes a one-door wardrobe made to it, with its loft and the 50 mm filler at the wall; up to 300 mm, a filler made to it (FILLER_RULES.maxWardrobeMm). Only what neither takes stays open, with a note.
   - **Wardrobes and lofts the same size, from one corner** (PD, 21 Oct 2026: "make wardrobes and lofts the same size and cover them from one corner wall"). Each wardrobe has a loft made to it, in pieces in line with its doors where it is wider than a loft is made (`HL_LOFTS`), so the loft joints stand over the wardrobe joints; a run capped short of the wall starts at a corner. The design check measures it (`lofts.to-units`: each wardrobe's ends under a loft joint within 30 mm, or under the loft's side panel) and Fix lays them again (`HL_LOFTS_OVER`, each wardrobe its own loft height: a low wardrobe takes a tall loft).
   - **A wardrobe run's lofts end to end** (PD, 21 Oct 2026: "If fillers are being plugged in, it must be end-to-end"; fixed 22 Oct). Each loft is made to the wardrobe under it, its joints on the wardrobes' joints and door lines, and a wall's lofts are at one height, so their tops are in one line. The loft side panel (LSP, 118 mm, made only to height) stands over a filler of its own width at each end of the run that takes one: at a wall the run's filler is made 118 mm (inside the CID's 50 to 150 mm) and the wardrobe beside it takes the difference, or a slider (made only in steps: a 4-door at 1600 or 2400 mm) moves along the wall instead; at an open end the end wardrobe is made 118 mm narrower, or a slider takes a filler beside it where the wall is clear, and the filler goes under the panel. Before, the panel stood on the wardrobe's last 118 mm and the loft was cut short of it, so their joint fell inside the wardrobe (the release gate's loft-joint). Laid last, after everything that moves or makes a wardrobe (`HL_LOFT_ALIGN` in `js/rules_complete.js`). A slider between two walls with too little left for two 118 mm fillers (Lakeside's dress room) keeps its old closure. Since 28 Oct 2026 a hinged wardrobe comes in 50 mm steps (PD: "not 1 mm"), so it is made at the step at or under what leaves the filler 118 mm: the filler, cut to the site, is 118 to under 168 mm, and the side panel is made to the filler's width, so the loft keeps its wardrobe's width instead of being cut short of the panel to an odd size.
   - **Every wardrobe has its loft** (PD, 21 Oct 2026): a sliding wardrobe too, laid with it or when hinged shutters the bed crowds become a sliding one (its lofts over the whole run, with their side panels and top fillers). The budget fit no longer cuts a bedroom's or a dress room's lofts; it cuts only the kitchen's.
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

## 11a. No brief yet: the baseline

PD, 20 Oct 2026: "a baseline rule for what happens when there is no brief present, but the system still has to do some
default work". A home whose customer has no captured brief (no `signals` or no `persona`) is designed on the baseline,
not refused, and selecting its customer never empties the canvas (`js/brain.js` `HL_BASELINE_BRIEF`).

- **Budget:** a starting budget by the plan's bedrooms: 1 BHK ₹5L, 2 BHK ₹9L, 3 BHK ₹12L, 4 BHK ₹16L, 5 ₹20L, as the
  temporary homes start. Assumed, and the brief says so. A budget the lead gave is kept; a budget the designer types
  in the panel wins on the next Design reveal and stays (`signals.budgetFrom`: assumed, lead or designer).
- **Grade and finish:** from the persona mix that budget gives (as a temporary home's), never white.
- **What is designed:** what the rules design for an empty brief: the kitchen, a wardrobe per bedroom, the TV unit,
  vanities and the rest of the core, furniture as the rules place it. No style words, must-haves or decor services:
  those come only from a brief.
- **What it says:** the brief reads "No brief captured: designed on the baseline", with the budget and why. The reveal
  card, which the customer sees, says only "A first design for the home: the essentials for a 3 BHK".
- `signals.derived` is `'baseline'` while it is in use; the first meeting's brief replaces it.
- **The assumed budget follows the plan** (21 Oct 2026, found by the release gate). A customer still on the baseline is put on it again each time they are picked, so the assumed budget is the plan now on the canvas's (₹9L for a 2 BHK), not the last plan's (a sample customer designed on a 3 BHK kept its ₹12L on a 2 BHK). A budget the designer typed stays.

- **Never blank** (PD, 21 Oct 2026: "make designs ahead of time. If a brief is available, you make a design for that. If not, make a generic line"). A home that opens on a final plan with no design gets its first design at once: from its brief, else on this baseline (`js/ahead.js`). Designs made ahead for the test plans and temporary homes (`engine/ahead.mjs`, `data/ahead/`) are laid as made when the scripts, the catalogue, the plan and the brief are the ones they were made for; else the home is designed then and there. Once a home laid on the baseline or a starting budget has a brief, Redesign from the brief designs it again and keeps the first as an option.

- **The front door** (PD, 21 Oct 2026). The start is a conversation (`js/front_door.js`): the ways in, and typed words routed by rules (an ID, a plan's name or BHK, a new home's BHK, budget and society); only words the rules can't place go to Claude, for one of the same actions. A test plan opens as its temporary home (`js/homes.js` `tempFor`), designed.

## 11b. The brief from what the family said

PD, 21 Oct 2026: "use AI's help to put together the different cues in the room based on different kinds of input".
At the top of the Brief window (`js/brief_ai.js`) the designer pastes the call notes or a WhatsApp chat, or writes it,
and adds up to six photos of homes the family liked (screenshots, Pinterest, the site). **Make the brief** sends them
to Claude with the plan's rooms and the catalogue's kitchen, wardrobe and TV looks (the white ones left out), and
Claude answers in the brief's own fields. Only what was said or shown: a field nothing supports stays empty or null,
and the brief says what is still worth asking.

| Claude's field | Into the brief |
|---|---|
| `budget_inr` (and `budget_said`) | `signals.budgetPeak`, `budgetFrom: 'brief'`, and the panel's budget. Not said: the budget in the panel stays (typed, or the baseline's), and the brief says it is assumed |
| `household`, `lifestyle`, `move_in` | the brief's Lifestyle, the sales call's occupants |
| `style_words`, `avoid` | `signals.stylePrefs`, `signals.avoid` (the finish follows the words as in `deriveParams`) |
| `must_haves` | `signals.mustHaves`: the reveal reads them (a puja unit, a study or desk, storage, an island, sliding wardrobes, a hanging TV) |
| `kitchen_look`, `wardrobe_look`, `tv_look` | `signals.styles` (a look id from the list only, never a white one) |
| `decor` (false ceiling, lighting, wallpaper, designer paint, curtains) | `signals.decor`, each a scope (`'all'`, `'bedrooms'`, `'dry'`, `'master'` or room names) |
| `curtain_looks` | `signals.decor.curtainLook` by room (blackout in the room where a child naps) |
| `appliances`, `internals` | `signals.appliances`, `signals.internals` (section 12) |
| `hob_burners` | `signals.hobBurners`: of the store's hobs with that many burners, the nearest in price to the one the budget picks |
| `persona_mix` | `persona` (how they decide and spend), which sets the starting grade |
| `head`, `lead` | the brief's "Who they are" |

The brief is no longer the baseline (`signals.derived: 'notes'`). A home with nothing designed takes its grade and
finish at once; a design on the canvas is left as it is until **Design the home from this brief** (the reveal, asked
first when there is a design to replace). The notes are kept with the home (`customer.briefNotes`) to add to and
make again; the photos stay for the session only. A locked quotation is not designed again.

A desk the brief asks for (a desk, a study, work from home) goes on the free wall of the second (or third) bedroom as
before; when that room has none, the other bedrooms are tried, the master last, and the Space plan says so when no
bedroom has a wall for it.

## 12. Completing a design from the brief (the rest of the catalogue)

PD, 17 Oct 2026: every live SKU in SKU Creator usable in SpaceCraft, "and the briefs ... able to actually cover some of these items as well, otherwise it'll still be unused". SKU Creator's export now sends every live SKU (`npm run coverage` in Protos checks it): units it has no line for take their role from the unit they are a variant of, or from their category and code; site work (partitions, panelling, a pelmet) goes out as units priced by its own rate across its sizes; curtains and blinds, wardrobe internals and the false ceiling go out with their price across the sizes they are made at. `js/hl_complete.js` makes them usable on the canvas; `js/rules_complete.js` places them after a design is laid (inside the budget fit, after kitchen styles and what the plan learned), from what the brief says. A field the brief leaves out leaves the design as it was; each step notes what it did in the Space plan box.

**The brief's fields** (`signals`, in `data/personas.js` or a Homebook brief). Scopes are the decor scope as before: `'all'`, `'dry'`, `'bedrooms'`, or a list of room labels as the plan writes them, room types, and `'master'` (the master bedroom whatever the plan calls it, else the biggest).

| Field | What it places |
|---|---|
| `decor.curtains` (scope) | A curtain pair at every window and balcony door in those rooms, from a rod 6 in over the head to the floor; a blind in the window, sill to head. Made to the window plus a 150 mm stack each side, priced by SKU Creator at that width (and drop, for one priced by the sq ft). Quoted as furnishings, at the loose-furniture discount, not the woodwork's. |
| `decor.curtainLook` | `{ '<label>' or 'master' or '<type>': { look, colour } }`, in that order. look: sheer, blackout, eyelet, pleat, roman, roller; colour tints the fabric (its price is the SKU's). Without one: a bedroom gets blackout where the brief speaks of sleep, naps, a baby or dark, else pleat (premium) or eyelet; a living sheer; a kitchen or study a roller blind. A blind look at a sliding door takes a curtain in the same colour. |
| `decor.paint` | A colour story's paint (PD, 7 Nov 2026: "everything needs to follow a colour pattern. Same in the bedrooms"): `{ '<label>' or 'master' or 'bedrooms' (a list, a shade a bedroom, the biggest first) or '<type>' or '*': a paint shade's code }`, in that order, on every room painted (its painting service on), priced as that paint. |
| `decor.rug` | A colour story's rugs: `{ living, bed }` colours. |
| `decor.pelmet` (scope) | A curtain box over those rooms' curtains, made to their width. |
| `decor.falseCeiling` (scope) | As before, now priced by SKU Creator's false ceiling (its band, cove and downlights in a room that size), not the rate card's sq ft rate. The peripheral cove (FC-PER-COVE) unless a design is named. |
| `decor.ceilingLook` | `{ '<label>' or 'master' or '<type>' or '*': layout }`, in that order: peripheral, island (a raft hung 600 mm in from the walls, cove on top), stepped (the band and a step 150 mm higher, cove at the step) or round (a full ceiling with a circle open to the slab, cove round it). A designer picks it in the room panel, under the false ceiling. |
| `decor.panelling` | `[{ room, wall, look }]`. wall: tv, bed, dining, entry, longest (a TV, bed or dining wall only where that room has one). look: fluted (E3 strips), grooved or printed (Linea, Floret, Ovalis, Oblique panels), mouldings (painted trims), dado (beaded, 1050 high), tvpanel (the TV-wall panels), glass (lacquered glass: a kitchen backsplash by its counter runs x 600 mm, elsewhere up to 2.4 x 2.1 m; priced as a service by its area). Made to the clear stretch of the wall. A panel takes its wall from a wallpaper planned on it. |
| `decor.partition` | `[{ between, look }]`. between: living-dining (midway between the sofa and the dining table, standing out from a wall with no door there, at most 45% of the room's depth, never through furniture) or foyer-living (on the line where the vestibule opens into the living, the widest screen that still leaves a 3 ft way through; none, with a note, where that leaves no way). look: glass (wood and glass, by the sq ft), jaali (Shoji screens), storage (the storage partition units), carved (CNC room dividers). |
| `appliances` | hob, induction, chimney, oven, microwave, otg, fridge, or an exact role (hob4, chimneyFilterless, fridge4D, ovenBuiltInPremium). The generic hob and chimney always become HomeLane ones: a named one, else by budget and kitchen (premium: the KAFF built-in; Gola: the KAFF cooktop; ₹10L and up: the Glen built-in; else the Glen glass cooktop; a filterless chimney where the brief wants low maintenance). An oven goes in the tall oven housing (an OTG on the counter where there is none); a microwave in the microwave unit, else the oven housing's upper slot. A named one is in the quote; unnamed ones are suggestions, as the fridge. A named fridge takes its bay first. No white appliance unless the brief names it (PD, 15 Oct 2026). The generic sink becomes a store sink (21 Oct 2026): a single bowl near 800 mm at the middle of the store's prices, stainless steel first, or a double bowl near 1100 mm when the brief asks for one; it is ordered by its code. A selected hob, chimney or sink offers every store one of its kind under Others, with a search. |
| `internals` | The order to fill a wardrobe's bays (one a shutter pair, about 900 mm): drawers, hanging, longHang, shelves. Without it, from how they live: folded clothes, an elderly parent or reach give drawers, sarees or long dresses long hanging, a child's room shelves first, else hanging beside shelves. Kept on the wardrobe and saved with the home. |
| `liked` (a preset) | A TV wall preset they said yes to (SKU Creator's PRE-TVWALL-*, role tvWall) is laid part by part on the living room's TV wall, each part where the preset puts it: its panel and console as units, its TV as a piece, its lights as fixtures. It takes the place of the TV unit, the TV, a TV panel and the wall lights there; the décor on the old unit moves onto its console; a flat panel on that wall is cut round it. Its own TV and lights are not laid again from the list. |
| `fixtures` | Which of the AC, fans and wall lights go in the quote: a list of `ac`, `fan`, `wallLight`. Without it they are still placed (below), as suggestions. |
| `liked` | SKU codes of the product photos they said yes to (customers never name materials). Each takes its kind's place in the quote: a sofa, coffee table, dining set, TV or chair the one in its room; beds room by room (a king to the biggest bedroom it fits, queens to the others biggest first, a child's room keeping its own); a work chair at the study desk; a mandir against the living's wall. A piece with no counterpart in the design goes where its kind stands (a console or sideboard against a free wall, an ottoman beside the sofa), clear of furniture and the way in; with no such spot it is left out, with a note. |

**Wardrobe internals are inside the wardrobe's price** (PD, 17 Oct 2026: "wardrobe internals are anyway being priced, so it just needs to be ensured that it is broken into the price"). The quote shows each bay's fitting at its own price under the wardrobe and the body as the rest, the same total. Their make cost (SKU Creator's cut list, no delivery: they go in with the wardrobe) is added to what the wardrobe costs us. SKU Creator itself models internals as separate add-ons with illustrative rates; if HomeLane charges them on top, this is the one place to change.

**The budget fit** (PD, 24 Oct 2026: "we should price in one wardrobe per bedroom, or if there is a dress, then the dress against that particular bedroom, and a TV unit. Everything else should get progressively added based on whatever budget is available"). After the kitchen's share (section 9) and the grades, it takes out what a whole home adds as its budget allows, the other way round (the order is assumed, PD to set): decor (wallpaper, lighting, false ceiling, painting), curtains and blinds, wall panelling and partitions, the TV wall's extras, living and foyer storage, study units, display and crockery, the puja unit, the sofa and dining (to suggestions), the other loose furniture with the bedsides and dressers, bathroom mirror cabinets and wall units, the kitchen's tall units, and last the kitchen's lofts. The essentials never go: the kitchen's base and wall units, a wardrobe in every bedroom (or the dress serving it) with its loft, the TV unit and its panel, a washroom's basin vanity (`CUT_ORDER` in `js/budget_fit.js`). Before, loose furniture went to suggestions first, then the decor.

**AC, ceiling fans and wall lights** (PD, 17 Oct 2026: "add the AC, fan and some of the lighting as props in the different rooms: the bedrooms and the living room"). SKU Creator's fixtures (HomeLane Store listings, with their wiring services) are loose pieces, hung where they are fixed: an AC near the ceiling, its top about 150 mm under it (its underside about 2290 mm on the 2743 mm wall, 2 ft over SKU Creator's usual 1800 mm, as PD asked on 18 Oct 2026; under a false ceiling, 150 mm below that), a wall light at 1580 mm, a fan with its top at the ceiling (heights are usual practice, assumed, as SKU Creator labels them). Every first design gives each bedroom (70 sq ft and up) and the living room:
- a fan at the middle of the ceiling (a living and dining over 220 sq ft: one over the sofa, one over the dining table), the 1400 mm sweep in a room over 120 sq ft, else the 1200 mm;
- a pair of wall lights: the single-head over each bedside, the two-head either side of the TV (else of the sofa, where it stands against a wall); none where a door, window, curtain or tall unit is in the way;
- an AC on the clearest wall that is not the bed's or the TV's, never over a door, window, curtain, tall unit, art or light.
They are suggestions at their store price, each with its wiring point at the store service's rate a point (which the store prices "per no." without saying what one covers: taken as one a fixture), outside the payable; the brief's `fixtures` puts them in the quote, points and all. A room keeps a fixture it has; `HL_FIXTURES_PLACE()` adds them to a design already laid.

**False ceilings in 3D** (SKU Creator's FC-* designs, approved by PD 17 Oct 2026). The walkthrough draws each room's false ceiling as it is made, from its catalogue entry (layout, band_mm, drop_mm, step_mm, step_drop_mm, round_d_mm): gypsum at its drop below the slab, a darker fascia at each edge, the cove's LED strip and its warm wash on the slab (an island's on the walls above it too), downlights in the gypsum in place of the plain ones. Where a loft or unit rises to the ceiling at a wall, the false ceiling stops at its front; where its doors themselves reach above the ceiling's underside (a kitchen's lofts over its wall units), the ceiling stays at the slab for their swing, its widest door's width more, so they open: full-height joinery runs to the slab and the ceiling is cut back clear of it, never the joinery made shorter under it (PD, 8 Nov 2026, design case 14). A ceiling fan hangs from the ceiling over it (`HL_CEILING_AT`). The dollhouse shows no ceiling, as before.

**Units meet** (PD, 18 Oct 2026: "why don't the lines between the different modules placed together feel clean?"). A run laid round a centred hob, chimney or sink can leave gaps of 20 to 42 mm between units that should meet; a gap that narrow shows both units' pale carcass sides. Every fresh design, and every home opened unlocked, closes gaps up to 100 mm between units at the same height along one wall: a neighbour made that much wider inside its catalogue range and step (a filler first), else a filler made to the gap (at its narrowest 30 mm, a neighbour made narrower to suit). A loft's base or top filler follows its loft. Up to 6 mm is a joint, as between two doors, and stays.

**A wall panelled once.** The brief's panelling leaves a wall that is already panelled over half the stretch or more (a plan's learned layout, a TV wall they said yes to), so two panels never stand on one wall.

**Curtain fabrics.** A curtain SKU Creator lists store designs for (colour, pattern, photo, price by the panel) is made in one: its finish `fab:<id>`, priced at the SKU's price times the design's price_k. A brief's curtain colour becomes the store design nearest it, if one is close (else the curtain is tinted to it, as before). The curtain's panel and its 3D card offer its designs and the other curtains at that width.

**The finishing pass** (PD's walkthrough of 02, 17 Oct 2026: a unit against the sofa, a screen where none belongs, a cabinet in front of the main door, an island in a small kitchen, a chimney's pipe in the open, desks with no chair, two wallpapers in one tiny room, a painting by a door, cladding on part of a wall). Run last, after everything above:

- **A nook takes a unit.** A nook (a smaller part of the living or the vestibule, open to the rest, with at least 2 ft of clear back wall and no unit in it) gets the puja when the plan has one (the living's puja moves there, or a HomeLane one is added where the home has none), else the first that fits of a crockery unit, sideboard, drawers, side unit, tall unit, display or shoe rack, made to its width.
- **Every desk has a chair.** A study unit without a chair in front of it gets a work chair, by the budget, as a suggestion.
- **The way in stays clear.** Nothing stands where the vestibule opens into the living, 1 m either side of the opening and 1.2 m in: a unit there moves along another free wall, else is left out; a loose piece goes to a free spot, else is left out. Each move is noted. The sofa, the dining set and a bed are never left out (21 Oct 2026: a premium living's sofa was): slid clear along the floor where that keeps off everything else, else kept, with a note to move it by hand.
- **No wallpaper in a strip.** None in a room under 45 sq ft or under 6 ft across, so two papers never meet across a doorway.
- **Wall art only in a room with a bed or a sofa,** slid up to 1.5 ft to clear a door or window on its wall, else taken off.
- **Kitchen units stay in the kitchen** (base, wall, tall and fillers outside a kitchen or utility are removed).
- **Panelling covers the whole wall,** corner to corner, round its doors and windows, and wins over a wallpaper planned on the same wall.
- **An island only where it fits:** a live island SKU and a kitchen at least 10 ft each way and 120 sq ft; else none, with a note ("Kitchen: no island"), and an island chimney becomes the premium wall chimney (Glen curved 90).
- **A chimney's duct is boxed in** from the hood to the loft above it (or the ceiling) in the wall units' finish, in 3D.

## 13. The design check (PD, 21 Oct 2026)

PD found the bugs in his test home by clicking through it: a sofa missing in 3D, a TV panel on another wall, wardrobes without lofts. The design is now measured against the rules after every first design and every change (`js/design_check.js`, which runs the rule registry's review in `js/rules.js`).

- **What it checks:** every rule the review measures. That covers every piece inside its room, nothing standing in anything else, beds only in bedrooms, door swings and wardrobe fronts clear, walkways, a sink and a hob in every kitchen, what the brief asks for, and the budget. Since 21 Oct 2026 it also checks:
  - **The TV panel behind the TV** (must-have): a TV back panel on the TV's wall, with the TV within its width.
  - **The TV on its unit** (good-to-have): where a room has a TV unit, the TV stands or hangs over it.
  - **A loft on every wardrobe** (good-to-have): lofts over at least 80% of each wardrobe run's width.
  - **Nothing floats** (must-have): no loft with nothing under it, no loft panel without its loft.
  - **The living room's limits** (8 Nov 2026): one tall glass unit in a living space, one feature on the TV wall, the floor in front of the TV clear, kitchen fillers only in kitchens (must-haves: a learned living room that breaks one is not used); a coffee table with the sofa (good-to-have).
  - **Every piece drawn in 3D** (must-have): no piece whose model is missing or failed to load. This is not measured headless.
  - **Every piece in the catalogue** (must-have): nothing discontinued, and nothing kept from a saved design that this catalogue release no longer has.
- **How it shows:** the top bar says how many need fixing. Its list gives each finding with where it is, Show, and a one-click fix where the rules have one: move a TV panel behind the TV, put the TV on its unit, lay the lofts, take a floating loft out, clear the way, clear a door's swing or a wardrobe's front, and pull apart two pieces in each other.
- **It fixes what it can on its own** (PD, 21 Oct 2026: "If the system is giving certain errors, shouldn't it already fix it on its own?"). A first design fixes itself once it is laid, and the Space plan notes say what it did. After that, Fix all does every fix in one go, measured again each pass. The designer's own changes are fixed only when they ask.
  - **A piece in the way is moved a little:** a unit along its wall, a bed or sofa along the wall it backs on, anything else up to 3 ft in any direction. It stays inside its room or open space, on nothing else and out of every door's swing.
  - **Else it comes out, if the home does without it:** decor, a plant, an extra chair or table, a bedside, a crockery or display unit, open shelves, a partition.
  - **Else the designer is told what to do,** with a Delete button for a piece they can take out. A bed, sofa or dining set is never deleted or moved off its wall on its own. The designer is told to choose a smaller one (Replace) or move it by hand.
  - **Two units of one wall that overlap where they meet** (two curtain boxes, 76 mm) are fixed by making the one made to width that much shorter.
- **Walkways name what narrows them.** For a path under 2.5 ft, the check finds the piece that narrows it: the one whose removal opens the path. It names that piece once for every room it shuts off. Where only two or more pieces do it together, it finds the fewest, the loose ones most likely. Before, six rooms read "blocked" with no reason, though one piece by the main door blocked them all. A curtain is drawn aside to pass, so it no longer counts as solid in the walkway grid.
- **Units standing free are measured as they stand** (24 Oct 2026): two units are compared along a wall only when both stand against it (within 0.75 ft); otherwise by where they really stand. Before, a glass partition standing free behind the sofa was read as on the TV wall because it was turned the same way, and the Fix slid the TV console into the way in from the main door (kapoor on Type B3).
- **What a plan learns:** a room is learned only when it passes the layout must-haves (fit, TV panel, openings, bedroom, kitchen), and the designer is told when one is not. A learned room is laid again only while it still passes them. Otherwise the rules lay it, and the Space plan notes say which rules it failed, and whether it was learned under an older rule set (each learned layout keeps the catalogue rule set's version).
- **A lesson is a kind of room, not a plan** (PD, 24 Oct 2026: "the way we learn rooms should be about this dimension and where the fenestrations are ... I don't think we should learn an exact plan right now because this is too small a volume"). Each learned room keeps its shape: its type, its size, and where its doors, windows and open sides are (its own, and those the room beside it draws on their shared line). It lays any room of that type within 0.3 ft each way with its doors and windows in the same places (0.5 ft), on any plan and turned any way, never mirrored (a corner unit has a hand), and never by the room's name: units near the far walls follow them in a room a little larger or smaller. This plan's own lesson for the room comes first, then the newest. A lesson learned before 24 Oct takes its shape from the plan it was learned on (`shapeOf`, `turnsTo`, `placer` in `js/planlib.js`; every plan's lessons are read once, `PlanLib.ready()`).
- **The brief's choices, read from the lesson's own units:** a Gola or handle kitchen, sliding or hinged wardrobes (sliding where the brief asks or the bedroom is small), a floor or wall-hung TV unit. Before, 02's Gola kitchen was recorded as a handle one (the brief open when it was learned) and laid into handle briefs.
- **A learned kitchen keeps to its share of the budget:** one that would take the kitchen over 45% of a whole home's budget is not laid (section 9), and the Space plan notes say so.
- **Tolerances:** a flat panel (a TV panel, wall panelling) behind a unit is not a clash. A piece grazing the corner of a wardrobe's floor counts only when it stands in front of at least half a foot of the wardrobe.
- **Found by the check on the sample designs and fixed in the rules (21 Oct 2026):**
  - A bed or sofa they said yes to used to take the old one's place exactly. A bigger one (a king, a sectional) stood in its bedsides or a plant, or crossed a wall. It is now set back against its wall and inside the room, its bedsides stand either side of it again, and a loose piece it would stand in comes out, with a note.
  - A study table in a corner stood in the wardrobe on the next wall, and in the floor that wardrobe needs to open, so its chair did too. The table now keeps clear of the floor units on the walls beside it and of a wardrobe's opening floor, trying each free wall. A shorter free stretch takes the table made to it, down to its smallest size; where no wall takes even that, the room has no study table (and a brief that asks for a desk tries the other bedrooms). A desk chair slides along the desk's front until it is clear of units, furniture and wardrobe fronts, else to a place clear of the units and furniture at least (in front of a wardrobe rather than in it), else a note says to move it by hand. A work chair they said yes to goes at a desk they said yes to when the room has no study table, the desk laid first.
  - The TV unit keeps out of the way in from the foyer, else the TV hangs on the wall (section 5).


## 14. A plan and a budget, then each room's layouts (PD, 24 Oct 2026)

PD, 24 Oct 2026: "somebody chooses a layout, inputs a budget, and that builds the layout for the home"; "we should have the ability to look at different layouts for a given room and then choose one ... We will keep the choices per room ... let's also give some different colour combinations ... the designer opens it in front of the customer".

**A plan, then a budget** (`js/front_door.js`, `js/budget_fit.js` `designTo`):
- A test plan picked at the front door asks the budget for the whole home: a few around its usual one (75% to 225% of it), or typed (12L, 1.2Cr, or a plain number). A test plan and a budget said at once ("2 BHK at 12L") skip the question.
- The home is designed to it: the kitchen at about 40% (section 9), a wardrobe in every bedroom or the dress serving it and the TV unit with its panel, then the rest as the budget allows (the budget fit, section 12).
- A home already designed on the plan is designed again to the budget picked, the design before kept as an option. One with a locked quotation (02's showcase) opens as it is.
- **Design to this budget**, beside Fit to budget, does the same at any time: the design before kept as an option ("₹12L budget"), the home designed afresh at the budget typed, the layouts chosen for its rooms kept. A home with no brief yet takes the grade and finish that budget gives (`js/brain.js`); a brief keeps its own. A design made then and there: today's prices.
- The fit's box says the kitchen's share: the kitchen's amount and its share of the budget, against its target and cap.

**Each room's layouts** (`js/room_layouts.js`, the room panel's **Layouts and colours**):
- A kitchen, a bedroom or the living space (its whole open floor) offers the layouts the rules lay with one choice made for that room:
  - a kitchen: the walls it runs on: L-shaped (two ways where it can), U-shaped, parallel, one wall, G-shaped, each only where the sink and the hob find their places;
  - a bedroom: the bed's wall and the wardrobe's wall, each keeping the bed its floor (section 1a), up to four;
  - the living space: the sofa's wall and how it stands, and where the dining set goes, up to four that keep every walkway.
- The room as it is comes first. Each other layout is laid as a first design is (the whole home, the budget fit too), so it is what choosing it would build; the design on the canvas then goes back as it was.
- Each card: a 3D view of the room and its plan, a plain name ("L-shaped kitchen, with a tall unit", "Bed under the window, wardrobe facing the bed", "Three-seater sofa standing free, 4-seater dining behind the sofa"), and what the room comes to more or less than now (the room at the discounts every customer gets, with its part of the design fee: the home's own total is steered to its budget).
- Three colour combinations on every card: the room's own, then the brief's best, never a white look. A colour tapped paints that card's layout in it, in 3D.
- **Use this layout** lays the room as shown, in the colours picked. The choice is kept with the home (`design.roomChoices`, by the room's id): options, saves and every later design of the home keep it (the planners read it: `js/hl_reveal.js` kitchen walls, `js/editor.js` planBedroom, `js/space_rules.js` planOpen), and a learned room never replaces it (`js/planlib.js`). **Put back the last layout** undoes it.
- Customer-facing: plain names and colours by their look, no codes or material names, no prototype notes.

**SpaceCraft v5, by asking** (`prototype-5/server/public`): a visitor on the public home flow asks for a room laid another way ("an L-shaped kitchen", "move the bed to the other wall", "move the dining table"), or taps the chip. The server lays the home again on these rules with that room's choice (`SCLayouts.pick`), with the same pieces; the room's layout goes back to the page only as a sealed token. Adding, removing or resizing stays with the designer.
