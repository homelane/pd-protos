# Confirmed plans, and what designs on them teach

**What this is:** a floor plan is ingested once. After that, it is used for any customer and any brief, corrected in one place, and it learns from the designs made on it. Code: `js/planlib.js` (with hooks in `js/plantrace.js` and `js/homes.js`); storage: `../serve-spacecraft.py`, one file per plan in `SpaceCraft Alterego/spacecraft-plans/`, outside prototype-3 like the homes done.

The idea: the plan is fixed once it is confirmed. The design changes with the brief. The designer's changes make the next design on the same plan better.

---

## 1. A plan is confirmed once

*Finalize plan* (in the plan check) on a traced or drawn plan makes it a **confirmed plan, version 1**. It keeps:

- the rooms (names, types, printed sizes, groups) and every door, sliding door, window and opening;
- the plan drawing behind it (the image, its scale, the wall thickness and the traced walls), so it arrives with its overlay;
- a fingerprint of the uploaded file, to recognise it again.

Its name is the plan file's name, plus the society for a project from Roster or a clean start. The top bar shows **confirmed vN** under *Final plan*.

## 2. The same plan uploaded again

Before tracing, *Plan* compares the upload with the confirmed plans: the identical file, or the same drawing saved again (resized or re-exported; the image's difference hash within 6% and the same proportions). On a match a banner says **This plan is confirmed**, with:

- **Use the confirmed plan**: it arrives final, with its drawing, scale and walls. No draft, no plan check.
- **Trace it again**: a fresh draft, as before.

## 3. Any project, any brief

*Homes* lists **Confirmed plans** in its search (by name, BHK, society, city, room names). *Use this plan* puts it on the canvas, final, for the project on the canvas. *Design reveal* then designs it from that customer's brief.

## 4. Correcting a confirmed plan

*Edit plan*, change it, *Finalize plan*: the confirmed plan becomes the next version, for every home that uses it from then on. The last 10 earlier versions are kept in the record. Finalizing without a change keeps the version. A room whose size changed forgets what it learned (section 5).

The template homes take part too: an edited template is kept as `template-<id>` version 2 and is laid instead of the built-in one.

## 5. Designs teach the plan

After the design is placed, SpaceCraft notes each room's design (its units and furniture, where they stand). A room the designer then changes is remembered for that plan:

| | |
|---|---|
| **What counts as a change** | A unit or piece moved, added, swapped or deleted in the room, by hand or by Design chat. Hob, sink, chimney and counters follow the units they sit on. |
| **What is kept** | Every unit (type, size, position, turn, brands) and piece of furniture in that room, as the designer last left it. The latest change wins. |
| **When** | Save (or Cmd/Ctrl+S); and **by itself 4 seconds after the last change** for a project from Roster, a clean start or a confirmed plan used from Homes. Sample customers on the sample homes learn on Save only. |
| **What is not learned** | Rooms the designer didn't touch; a design cleared by *Edit plan*; the plan itself (that is versioned, section 4). |

**The next design on the plan, for any brief:** the brief's rules lay the whole home first. Then each learned room is laid as the designer last set it, if:

- the room is the same size (within 0.3 ft);
- for a kitchen, the brief makes the same choice of line: handleless (Gola) or with handles;
- for a bedroom or dressing room with wardrobes, the same wardrobe doors: sliding or hinged.

Grade and finish always come from the new brief, and the material rules still hold (kitchen base units at least BWR plywood, never pre-lam). Where the brief chooses differently, the rules lay that room. The *Space plan* box says which rooms were learned and which were not used, and why.

## 6. The record

| Field | What it holds |
|---|---|
| `id`, `name`, `bhk`, `society`, `city`, `sqft` | The plan, for search (`sqft` is the inside floor) |
| `version`, `versions` | The current version; the last 10 earlier ones (rooms and openings) |
| `plan` | Rooms and openings, as a home keeps them |
| `trace`, `fp` | The drawing (image up to 1600 px, scale, walls, file name) and its fingerprint |
| `learned` | Per room name: when, from which home and customer, the brief's choices then, the room's size, its units and furniture |
| `homes` | The homes done on this plan |

## 7. The first confirmed plan: Type B3

`type-b3-3bhk-1498sft.jpg`, confirmed as **Type B3, 3 BHK, 1,498 sq ft SBA (Wing 4)**, version 1: 13 rooms, 939 sq ft inside. Corrected against the brochure before it was finalized:

- the notch outside the entrance and the duct strip, traced as rooms, removed;
- the box at the ENTRY arrow named *Foyer* (4'3" x 4'7"), the middle of the living space named *Dining*;
- the kitchen split from the utility (kitchen 8'10", utility 5'9" deep) and the balcony from the living room;
- doors redone: the bathroom 02 door onto bedroom 02, a door from bedroom 03 to the dining, no door between the living and the kitchen, the passage open to the dining for its whole wall, an arch between the kitchen and the dining, sliding doors onto the balcony.

Nothing has been learned on it yet: the first designs on it will teach it.

## 8. Not covered yet

- Learning is by room name (Kitchen, Bedroom 01): a room renamed in a new version starts again.
- One library per Mac and no review step: a designer's change becomes the next default for everyone on this plan. Earlier plan versions are kept, but there is no revert button yet.
- A room keeps the latest change, not a blend of what several homes did.
- Recognition needs the same drawing: a photo or a different scan of the brochure page may not match, and is traced as a new plan.
- SpaceCraft doesn't write designs back to Roster yet.
