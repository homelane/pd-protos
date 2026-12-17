# Phase 6: rules out of code, families, factory outputs

*5 Nov 2026. The three parts of phase 6 are built and checked against everything this Mac holds of Nucleus. Phase 6's exit test, "20 real orders match", can't run here: it needs Nucleus's own cut lists and BOQs for real orders, and the Nucleus dump on this Mac has module definitions and ERP codes but no orders. That part waits for them. Run the check again with `npm run phase6:nucleus` (with V2's own server stopped).*

**The governing thought.**
- **What decides an item is now data a person can change, check and undo:** a rule's number, a family's one code, an item's SAP codes.
- **The factory gets its outputs from the same engine that priced the item,** so the price, the cut list and the drilling can't disagree.

## What was built

- **Rules out of code** (`packages/geometry/src/rules/params.ts`).
  - The numbers the rules check against are named, with their unit, rule and source, and code's value as the default:
    - the least filler width (50 mm, CID V4);
    - the blind-corner door (450 mm);
    - the corner-accessory widths (1100 to 1250 mm);
    - the size steps (50, 50 and 10 mm, PD's 28 Oct rule);
    - the worktop band and counter (850 to 950 mm, 20 mm, EN 1116).
  - A price version can set its own: a `rule` row keyed `param:<name>`, changed only in New.
  - The rules read the version's numbers while they run. The item check runs on Latest's, and New's check runs every live item on both and stops a publish that newly breaks a must-have.
  - On the Rules screen a person changes a number in New and undoes it from Activity.
  - Tested: with the least worktop height at 900 in New, the check finds B2S newly broken and its message says "900 to 950". Undone, New is as Latest.
- **One code per family** (`packages/store/src/families.ts`).
  - **What the Checker finds:**
    - live items that build the same under different codes: the same generator, geometry, settings, finishes, hardware and costing;
    - the DesignCafe copies (-DC) whose own item is live.
  - **Handed pairs** (LEFT and RIGHT, LHS and RHS) build the same where the hand is only in the code, so they are not twins.
  - **A fold is a person's.** The twin is withdrawn from Latest, and its code becomes an alias of the family's, so a saved design that names it still finds it. The fold is undone like any change.
  - **On the real catalogue:**
    - 11 twin groups, all HomeLane Store pieces, furniture and appliances listed more than once at the same build and price. One is seven chairs.
    - 1 -DC copy (PLP-DC), whose own item isn't live, so nothing to fold.
    - Nothing was folded: each fold is for a person on the Items screen.
- **Factory outputs** (`packages/server/src/factory.ts`; `/api/items/:sku/factory.json`, `.dxf`, `.csv`; on an item's panel). For an item at any setting, from the engine that priced it:
  - the cut list: every panel with its board, finish and banded edges, sheets, hardware and edge band;
  - a DXF of every panel with its holes: R12, millimetres, one layer per tool, from V2's copy of v1's drilling;
  - the SAP lines: each material its BOQ uses, with HomeLane's SAP code where one is known. Codes come only from the RM codes on HomeLane's own price list (the like-for-like lines) and from Nucleus's own ERP hardware list, matched by the maker's part number. A line with no code says so, for the ERP mapper; it is never guessed.

## Against Nucleus (`results/nucleus-check.json`)

All 176 live modules were joined to their Nucleus cabinet by Nucleus's own id (CSubTID), which V2's module spec keeps. Every one is in the dump.

| Field | Same as Nucleus | Where it differs |
|---|---|---|
| Wall, tall, base, Gola, suspended, aluminium frame, legs, corner | 176 of 176 | |
| Construction | 176 of 176 | |
| Width range | 172 of 176 | 4 trimmed (a foyer unit at 900 only, where Nucleus allows 650 to 900) |
| Depth range | 163 of 176 | trimmed onto the grid (380 to 430 where Nucleus allows 330 to 430) |
| Height range | 135 of 176 | trimmed onto the grid (B1S-S 510 to 910, where Nucleus allows 500 to 920) |
| Width, height, depth steps | 81, 48 and 60 of 176 | V2's 50 mm steps, where Nucleus allows 1 mm: PD's 28 Oct rule ("not 1 mm"), by design |

The ranges and steps that differ are V2's on purpose: Nucleus's ranges trimmed onto the 50 mm grid. What the module is (its flags and construction) matches everywhere.

**The factory outputs of every live module, at its own setting:**

| | |
|---|---|
| Built | 176 of 176, in 16.3 s |
| Panels | 1,861 |
| Holes drilled | 17,579 |
| DXF | 1.3 MB |
| Drilling errors | 0 |
| SAP lines | 1,765, of which 223 (13%) have HomeLane's code: the thin edge band (from the price list) and the Hettich hinges (from Nucleus's ERP list, by part number) |

The rest have no code yet:
- **The other price-list lines.** Phase 2's matches name the price-list lines (minifix, dowels, legs, the thick band) but not their RM codes. Joining each to its RM code is the next step, and it is the ERP mapper's work.
- **The boards.** The price list has no BWR plywood (phase 2), so they wait for HomeLane's full RM list.

## Tests

48 pass, 2 of them for phase 6: rule numbers as rows, and a twin folded and unfolded.

## Not yet

- **The exit test: 20 real orders.** It needs Nucleus's own output for 20 orders (their cut lists, BOQs and SAP lines), to compare with V2's for the same modules and sizes. A team step, parked.
- **Construction parity with Nucleus panel by panel** (from phase 1). V2's B1S-S is built differently from Nucleus's B1S. That needs Nucleus's construction formulas, which aren't in the dump.
- **More rule numbers.** The ten that decide the most are rows. The rest (hinge counts by height, channel lengths by depth, drilling patterns) move the same way.
- **SAP codes for boards and fronts:** HomeLane's full RM list.
- **SpaceCraft's own numbers** (its space and kitchen rules) are still sent in its release. V2 can send them from rows the same way.
