# Module construction and families: what we are building (draft for PD, 25 Nov 2026)

Every Nucleus module, HomeLane and DesignCafe, gets built from its own construction, read by Claude through our own platform, so that we can compare modules by what they are rather than what they are called, and regroup them as one carcass with separate fronts.

## The 2 asks, as understood

1. **Construct every module visually, through a platform on our Claude key, not through this chat.**
   - Every module goes through it, both brands, live or not.
   - Out of it we need 2 things:
     - **Like-for-like modules beyond the name match.** Today only some DesignCafe modules match a HomeLane one by name. Matching on construction and sizes should find significantly more.
     - **A register of construction principles** followed across all the modules, with where they conflict (for example, a bottom panel between the sides in some modules and under them in others).
2. **Families.** A base unit of a given size is one module (the carcass). A shutter, 2 shutters, 1 to 3 drawers and the other combinations are separate front modules, grouped with the carcass they fit because they work together.

## What the dump already gives us

- **Each module's construction is in the dump as data,** not just a name: panel rows per construction, about a dozen panels each, each panel with its board thickness and its size and position as formulas in W, H and D. V2 already evaluates these (`packages/nucleus/src/construction.ts`). So the geometry is exact and comes from Nucleus, not guessed.
- **Constructions are barely shared:** nearly one construction per two modules. Mostly each module carries its own copy, which is why names are the only link today and why families are worth doing.
- **Nucleus already half-splits carcass and front:** some modules are marked shutter only and a few cabinet only. Most are carcass and front in one.

## How the platform works

- **Code builds, Claude reads.** Code evaluates each module's panels at its standard size and draws it (front, side and top views, as plain line drawings). Claude gets the module's record, its panel list and the drawing, and returns a fixed reading:
  - the carcass: which panels, how they meet (sides over the bottom or between), back type, top rails or full top, shelves, plinth or legs;
  - the fronts: how many, shutter or drawer, their split, handle or profile;
  - the principles this module follows, and anything that looks wrong or unusual.
- **Every module goes through.** A construction Claude has already read is not read again; only what differs (fronts, sizes, brand) is.
- **Like-for-like** = same carcass reading, same fronts, overlapping sizes, across brands and names. Each match shows both drawings side by side and why they match.
- **Principles register** = every principle Claude names, counted across modules, with the modules on each side of a conflict.
- **Families** = modules with the same carcass reading and size range become one carcass; their fronts become front modules under it. This is a proposal shown as a list, nothing changes in Nucleus or V2.
- **Where:** inside Module Analytics (127.0.0.1:5286) as new tabs, so the text analytics and the construction sit together.

## Guard rails

- Claude only sees construction and size data. No markups, no prices, no login tables.
- Every call and its cost is logged, with a cap; the run stops at the cap.
- First a trial on about 50 modules across both brands, with the measured cost per module, before the full run.

## Decided (PD, 25 Nov 2026)

- V2's own key (`~/.protos/sku-creator-v2.env`), with this app's own spend ledger.
- A trial of 50 modules first, then PD sets the cap for the full run.
- A family's carcass: the same panels, sizes, depth and plinth or legs (sizes and depth overlapping).

## Open for PD

- The cap for the full run, set from the trial's measured cost per construction.
