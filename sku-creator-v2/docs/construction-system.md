# The construction system: every module as a box and its fittings

*PD's prototype, on his Mac; not a HomeLane system. Brief written 8 Dec 2026 from PD's decisions; the research it rests
on is in `docs/construction-research/`. Nothing is built from it yet.*

**Every module is built as a standard box and the fittings chosen for it, by agents working from one rulebook, so that
the whole catalogue comes down to a few drill patterns, as the kitchen base unit did (44 side panels as drilled today,
1 under the rules).** The box comes from rules; fronts, internals and hardware are a choice on top of it; drilling is
worked out from the rules, never stored per SKU.

## PD's decisions (8 Dec 2026)

- **Sizes.** Width in 1 mm steps. Carcass heights on the 32 mm grid (9 Dec 2026, replacing 10 mm steps: a side panel
  off the grid cannot be line-bored): the height less one 16 mm board a whole number of 32 mm steps, so 752, 784, 816
  and 848 mm in the 750 to 850 range PD set for the carcass.
- **Built in SKU Creator V3** (9 Dec 2026), a new folder built from the ground up, one unit at a time in loops
  (`SKU Creator V3/docs/units.md`), with V2 as its read-only reference.
- **Standard where it is expensive, variable where it is cheap.** The costly units, such as metal-side (tandem) drawer
  units, stay at standard sizes. Shutter units, and drawers behind shutters, are easier to make and more variable, so
  they take the odd sizes to fill the kitchen's run.
- **One hardware maker across a kitchen**, one across a wardrobe order, and so on for each kind of order. The maker is
  chosen for the order, never module by module.
- **Order of families.** Kitchen base units first, then the other families one at a time.
- **Agents build.** Agents build each module from the intelligence supplied to them (the rulebook, the makers'
  profiles, what homes chose), and the code checks every module they build.

## The catalogue in numbers (9 Dec 2026, from PD's analysis tools)

Each tool counts a module in its own way; these are its own data files, read as they stand. Usage figures from
HomeLane's quotes are left out of this public copy.

| Level | HomeLane | DesignCafe | Source |
|---|---:|---:|---|
| Modules in the Nucleus dump (6 Nov 2026) | 3,316 | 1,733 | Module Analytics, `modules.json` (5,078 with 29 Luxe and dealer) |
| of them live | 2,518 | 1,412 | the same; 618 of DesignCafe's live modules have a HomeLane twin |
| Live modular items in SKU Creator V2 | 1,980 | (a brand layer) | V2's live items on `nucleus.module@1` |
| Distinct box structures on R2P cabinets | 379 | 235 | Atom 1.1's kit (527 across both brands) |
| described as distinct box types | 122 | 75 | the same, structures grouped by their box description |

**Kitchen base units, all the way down** (Atom, `base-units-carcass.json`; Base Unit Lab):

| Level | All |
|---|---:|
| Codes | 1,162 |
| Constructions | 230 |
| Families | 115 |
| Carcass types (the box) | 24 |
| Rules (a front layout on a carcass type) | 128 |
| The standard box (C1) | 1 box, 37 configurations; 44 side panels as drilled today, 1 under the rules |

What the numbers say:

- **About 2,000 module codes a brand sit on a far smaller set of boxes.** A few box structures carry most of the
  cabinet pieces made. Grouped by what the box is, HomeLane has 122 box types and DesignCafe 75.
- **Sizes are already standard in practice.** Nearly all base unit pieces are made on 50 mm steps.
- **The biggest boxes by volume are not the kitchen's.** The loft box carries the most cabinet pieces; wardrobe, wall
  and storage boxes follow, then the kitchen base boxes.
- **Structure counts differ by definition.** Atom 1.1 counts a structure per Nucleus construction, so the same box
  in another size or with another panel can count twice (379 structures, 122 box descriptions). The new catalogue needs
  one definition: the box (its panels and joints), independent of size, facade and fittings.

## How it fits together

- **The box.** One standard box per family (base, wall, tall, wardrobe, loft, and so on), its joints, rails, back and
  line boring set by the family's rules.
- **The fittings.** Fronts (shutters, drawers, flaps), internals (shelves, baskets, pull-outs) and hardware chosen on
  the box. The module records what is wanted ("a drawer 180 mm tall, 140 mm up"), not where the holes go.
- **The maker profile.** Each maker's system held as data from its own published numbers: runner holes from the front
  edge, the runner's height above the drawer bottom, lengths and the depth each needs, the drawer box width deduction,
  side heights, loads, hinge plate pattern and hinge count by door height. Holes, drawer box sizes and the BOM are
  worked out from the order's maker, so a change of maker changes the outputs, never the module.
- **The grid.** Side panels line-bored on one 32 mm grid (37 mm from the front), so any maker whose holes fall on it
  needs no new panel. A maker that falls off the grid shows as the extra panels it costs.
- **Sizes by what sets them.** An axis is free (1 mm in width, 10 mm in height) unless a bought part sets it: a
  drawer system, a basket or pull-out, a sliding or folding door, an appliance opening, a sink. Then it follows that
  part's sizes. Expensive units sit at standard sizes; shutter units absorb the rest of the run.
- **Agents propose, code decides.** An agent builds a module from the rulebook and the order's maker profile; the same
  rules, as code, check it (fit, clearances, grid, joints, loads, the drawing). Only a module that passes is kept, and
  every failure names its rule. The rules are written once and serve both as the agent's instructions and the code's
  checks, as in the factory planner's and the bed rulebook's.

## Family by family

Each family goes through the base unit's method before its rules move into V2:

1. Every configuration homes chose on it (Atom's R2P homes).
2. Its distinct panels, drillings and cuts today, and under the rules.
3. Every fitting checked: it lands on the grid and clears.
4. What falls outside, as custom.
5. A pack for the team to verify, then the rules into V2's geometry.

Order: kitchen base units (proved in the Base Unit Lab, 4 Dec 2026), then wall units, tall units, sink, corner and
appliance units, then wardrobes, lofts, storage and vanities.

## Open

- **The makers' own numbers.** Runner heights, hole positions and drawer box sizes in the lab are typical or assumed.
  The research collects what the makers publish; the factories and vendors confirm.
- **Line boring.** HomeLane does not line-bore kitchen panels today. Changing that is the factories' call (MA Interiors,
  Avayukta).
- **Which units are "expensive".** Metal-side drawer units first; the full list comes from the cost data (Nucleus
  Pricing) and is PD's to confirm.
