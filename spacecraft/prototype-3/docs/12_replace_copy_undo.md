# Replace, copy and paste, undo

**What this is:** three editing tools for the designer on the canvas. Code: `js/unit_tools.js` (`SCUnitTools`).

---

## 1. Replace

Select a catalogue unit or a piece of furniture. Its panel shows **Replace · N** and **Duplicate** beside **Delete**.

- **Replace** lists what the catalogue has for that unit. The unit in use comes first; then the alternates, each with:
  - a picture;
  - its size;
  - the difference in price, at the unit's grade and brands;
  - whether it fits where the unit stands.
- **A unit that doesn't fit where it stands isn't swapped in** (14 Oct 2026). It says so: make room first, by narrowing or taking out the unit beside it. Before, it was laid over its neighbours with a note to move it. On Ben-T-3020000002's kitchen, a 900 mm glass wall unit swapped in for 525s stood 188 mm inside the unit beside it, its aluminium frame showing through in 3D.
- **One click swaps it, in place.** The back stays on the same wall and it keeps the same grade, finish and brands. A piece of furniture keeps its place against a wall (a bed's headboard, a sofa's back), and the props on it stay if they still fit on the new one. The list stays open, so another click swaps again; **Ctrl+Z** puts the old one back.
- **What counts as an alternate.**

  | Selected | Offered |
  |---|---|
  | A catalogue unit | Units of its own kind: the same room and group (kitchen wall, kitchen base, wardrobe, vanity …), the same height on the wall (floor, low like a vanity, high like a wall unit), and the same job: a corner for a corner, a sink unit for a sink unit, a hob unit for a hob unit |
  | A kitchen wall unit with wood fronts | The glass-front unit of the same width, the lift-up unit, the other line (handleless or with handles), and the other widths |
  | A piece of furniture | Its own kind: sofas, beds, dining sets, TVs, coffee and side tables, fridges, plants |
  | A styling prop | Any other prop, those made for the same place first (kitchen, living, bedroom, bath, wall); it keeps its place and height ([docs/14](14_find_and_add.md)) |

- **Never swapped:** units made to fit (lofts, loft panels, filler panels), and the hob, sink and chimney appliances. These have their brand in the panel instead.
- **Recommended** marks the best alternate that fits:
  - For a unit: the same line, no narrower (so no gap is left), and not a one-purpose unit (microwave, aqua, slim pull-out, open shelf).
  - When the quote is over the budget, cheaper alternates rank first.
- **Fits** means:
  - it stays in the room and clears the units and furniture at its height;
  - it clears doorways, door swings, the floor in front of a sliding door or an opening, and, for anything above a sill, the windows on its wall.
  - An alternate that doesn't fit can still be chosen. It is marked "Check the space", and the swap says so.

## 2. Copy and paste

- **Ctrl+C, then Ctrl+V** (Cmd on a Mac), or **Duplicate** in the panel, puts a copy right beside the unit, along its wall, with the same grade, finish and brands.
- It takes the nearest free place either side. Pasting again carries on along the run.
- With no free place beside it (a wall, a doorway or another unit), the copy goes just in front, to drag into place, and the note says so.
- Works for catalogue units and furniture; not for rooms, doors or windows.

## 3. Undo and redo

- **Ctrl+Z** undoes the last change; **Ctrl+Shift+Z** or **Ctrl+Y** redoes it. The arrows beside the zoom do the same. A note says what was undone.
- **Every change to the design is a step:**
  - moving, adding or deleting units and furniture;
  - Replace and paste;
  - finish, grade and brand;
  - room paint, wallpaper and services;
  - Design reveal, Fit to budget and design chat edits.
- While the plan is a draft, plan edits are steps too: rooms, walls, doors and windows.
- Up to 60 steps.
- **The steps start again** when:
  - another home is opened;
  - another design option is put on the canvas;
  - the plan is finalized or reopened.
- **Locked:** a locked quotation can't be changed, so undo and redo wait until it is unlocked.
- Design chat keeps its own Undo on each applied turn; Ctrl+Z also undoes a chat edit, as one step.

## 4. Discontinued items

SKU Creator pushes the live catalogue to SpaceCraft as numbered releases (`js/catalogue_sync.js`). A unit it has discontinued still draws in the homes that use it, outlined in red, with a banner. Then:

- **Replace** never offers a discontinued unit. Selecting one says it is discontinued and opens its Replace list.
- **Lock quote** refuses while the design has a discontinued unit. It names the units and selects the first, so one click on an alternate replaces it.
- **The start screen** lists the homes to act on under **Needs attention**, by designer, with their discontinued items and Open. This comes from SKU Creator's impact report.
- **A unit the catalogue no longer knows at all** is kept with the home: not drawn, but saved back every time, so opening the home never loses it. A note says so, and the lock refuses until it is put back by hand.

## 5. Made to measure

A catalogue unit is made to the space it stands in, inside the sizes its SKU allows. SKU Creator exports what that takes with the catalogue (see its README, "Made to measure in SpaceCraft"):
- **its ranges** (`sizes.w`, `.h`, `.d`: min, max, step and the size it is built at; a Nucleus module's are the module library's);
- **its cost across each** from its cut list (`sizes.at`, `.at_h`, `.at_d`);
- **its parts across each** (`sizes.shape`);
- **its cost in each shutter finish it offers** (`finishes`).

**Width, Height and Depth** in the unit's panel take a size in mm (or feet and inches). Each snaps to its range's steps and never leaves the range. Under the fields: the ranges, the catalogue size, Fill the space, and how its price is made up.
- **Width:**
  - Widening uses the free side, or half each way when both are free. Narrowing keeps the side it stands against.
  - **Fill the space** widens it as far as the free wall allows: up to the next unit at its height, a doorway, a window it would cover, or the inner face of a wall (`SCUnitSize.reach`).
  - What rests on it follows (`spanTo`). A loft on it keeps its place across it, so its shutters stay in line with the doors below. A top over the run moves the end it shares. A loft's side panels move with their end, and its top filler comes along.
  - A kitchen's lofts sit on its wall units, not on its base units, so they stay.
  - A loft that would be wider than its SKU is made is laid again as the lofts that width takes (`HL_LOFTS`). For example, a 1200 mm two-door wardrobe takes two 600 mm one-shutter lofts, because the two-shutter loft goes up to 1000.
- **Height and depth** go for the run the unit stands in: its kind, side by side on its wall at the same height or depth. A row of wardrobes is one height.
  - A kitchen's base units take the counter's height all together. Each must allow it, else the panel says which can't. Their depth is the counter's.
  - A unit grows up from where it stands (a wall unit from its underside) and forward from the wall.
  - A loft resting on it keeps its top line: it is made lower or higher, inside its own height range, and to the unit's new depth. Its side panels and top filler are made again to it.
  - It needs the room: the ceiling, a unit above at its new height, or anything in front of a deeper unit refuses the change and says what is in the way.
- **3D, part by part** (`reshape` in `js/hl_catalogue.js`): each part's extent on each axis is read off the lines SKU Creator sampled. A door grows with the unit while a handle, hinge or side panel keeps its size and moves with its edge (a 1200 mm wardrobe: 598 mm doors, 18 mm sides, the same 320 mm handles). An axis with no shape is scaled whole.
- **The counter, hob and sink** sit on the base units under them, at the height those are made (`HL_TOP_UNDER`). The backsplash and the props on the counter follow.
- **Price** (`HL_PRICE`): its published price times, for each size it is made to, its cut-list cost there over its cost at its catalogue size, and for its shutter finish its cost in that finish over its cost in the finish its price is for.
  - SKU Creator works out every cost at market rates. A size between two costed sizes is read off the line between them. With no cut list, the price is pro rata.
  - A loft made lower or higher is priced by its own height cost.
  - A finish the unit doesn't offer in SKU Creator is priced as its own, and the panel says so.
  - The panel shows each step, for example a wider size than the catalogue's, scaled by its cut-list cost, and lacquered glass shutters on a unit priced in laminate, scaled by its cost in that finish. The quotation shows only the price. Its name and size column, and the BOM and cut list, show the made sizes.
- **What was made to measure is kept** (`made` on each saved unit, set by `HL_MARK` whenever it is priced). A home opened under a newer release puts any other size back to the catalogue's (`HL_SETTLE`), so a size saved under an older release isn't taken for a choice. Lofts and closures made to a size are made again from their ids when a home opens (`HL_RESOLVE`).
- **Replace** offers an alternate at the width the unit stands at when the alternate's range allows it ("Same width: made 1170 wide"), and swaps it in at that width.
- **The reveal:**
  - It makes hinged wardrobes to the wall: the fewest equal doors that fill the span, none wider than the units are made (600 mm), as two-door units plus one single-door unit for an odd count, each with a loft made to it. A sliding wardrobe is made to its span, up to 2200.
  - It makes kitchen runs to measure. A gap between two units is closed by the units beside it. A run's end against a wall or a corner unit keeps a 50 mm filler, 100 mm beside a tall unit (the Floor Standing Handle and Gola Kitchen CID: "Fillers minimum 50mm wide (100mm for tall/mid-tall units with SS basket or Tandem drawers)"); the units next to it take the rest. Wall runs likewise.
  - It gives the kitchen one counter height: the most common base-unit height (`HL_LEVEL`). A sink unit built at 850 mm (SB2S-V1, as quote Q2 has it) is made 820 like the rest, rather than lifting the counter over its run. One counter height is kept all the time, not only in the reveal: on opening a home, and after every change, so a unit added, pasted or swapped in takes the kitchen's height. A unit whose range can't take it is noted, and the counter steps over it.
  - It keeps the Hinged Wardrobe CID's mandatory filler where a wardrobe run meets a wall: 50 mm, the wardrobe filler SKU made to the gap and as high as the wardrobe (HWF-50; INSWF-50 for a slider). Those SKUs are with Category check in SKU Creator; until they are live the space shows open and the notes say so.
  - The Space plan notes say what was made to measure.
- **Undo** takes a size back like any change. A locked quotation refuses it. Copy and paste keeps the sizes.
