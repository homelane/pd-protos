# Phase 0: v1 measured, on a copy

*4 Nov 2026. v1 was not changed: it was read through its own read-only snapshot endpoint, and its own server code ran against that copy on :4191, with catalogue sync and Homebook off. The scripts and how to run them again are at the end.*

**The governing thought.** v1's engine is already fast enough for **5 minutes to live**. A size builds in a fraction of a millisecond, and the whole catalogue checks in 16 seconds. What keeps a new item from going live in minutes is everything around the engine:
- **Gaps that only a person can fill today:** a board that breaks a rule, an item with no price.
- **The Category check.**
- **A release:** made by hand, about 10 hours apart, and tested by a 15 to 20 minute gate before SpaceCraft gets anything.

v2's first job is to remove those waits. Making the engine faster can wait.

## The numbers

| What | v1 today | How it was measured |
|---|---|---|
| Build one size of a unit (parts and metrics) | 0.025 ms median, 0.12 ms at p95 | 4,323 builds across the 931 live SKUs (`bench-engine.ts`) |
| Cut list, drilling and costing for one size | 0.19 ms median, 0.62 ms at p95 | 1,252 runs on units with a cut list |
| Check the whole catalogue (v1's own check) | 16 s for 2,192 SKUs and 42,760 builds | `check:catalogue` against the copy |
| Make a new module from its CID with Create | 29 s and $0.25 (Sonnet 5.5): 2 units drafted from library modules, in 3 turns | Nera vanity CID (`time-create.ts`) |
| Make a new fixed item from its CID with Create | 23 s and $0.13: 1 unit drafted, in 3 turns | Decko Aalaya puja unit CID |
| Send those drafts for the Category check | **Refused, all 3** | v1's system check: see below |
| Export a release (dry run) | 50 s; a 17.9 MB catalogue file, 208 MB with models, thumbnails and finishes | `export:spacecraft` with `EXPORT_DRY_RUN=1` |
| The release gate before a release goes out | 876 s median over 30 runs (recent runs 16 to 22 minutes); 14 of the 30 passed | Protos' own gate reports (`release-gate-runs.json`) |
| How often a release goes out | 20 releases from 17 Oct to 2 Nov; 10.4 hours apart at the median, 62.5 at p90 | v1's release records |
| Take a consistent copy of v1's catalogue | 1.9 s for 39.7 MB | v1's snapshot endpoint |

## What the numbers say

**1. The engine is not the bottleneck.**
- At 0.2 ms a size, even v2's fuller item check is cheap:
  - **What it covers:** every size along each axis, the corners, every finish and all 30 cities.
  - **What it costs:** an estimated 12 ms for a typical made-to-measure item, 263 ms at p90 and 1.3 s for the slowest (PLP-DC). That's on one core, and this Mac has 10.
- The whole catalogue checked this way is an estimated 16 s on one core.

**2. "Every size step" has to mean every step along each axis, not every combination.**
- Fillers and panels are made to the millimetre. HWF, the hinged wardrobe filler, takes 271 widths × 1,551 heights × 451 depths: 189 million sizes.
- 22 live units have more than 100,000 size combinations. Their prices and parts change in straight lines between breakpoints.
- So v2 checks each axis across its range, at the others' defaults, plus every corner. This is what v1's own check does today, at fewer points. The architecture doc said "every size step", and phase 1 makes this precise.

**3. Create drafts fast, but its drafts can't go live without a person.**
- **The vanity units** came from library modules whose carcass is BWR plywood. v1's must-have rule refuses a vanity in BWR ("it must be BWP plywood"). Create didn't apply the rule, so a person has to change the board.
- **The puja unit** has no price ("fixed pricing is missing its rate"): v1 has no cost for a new bought or Decko item. In v2, the Buyer supplies its cost, and the price comes from the rule.
- **Both chats stopped partway.** One made a single unit of a family; the other asked which of six configurations to make. Each needed a go-ahead before carrying on.
- **One chat said it had sent the wall unit for the Category check, but the version stayed a draft:** the system check had refused it. That's a v1 bug, noted here and not fixed (v1 is not touched).

**4. The release is where the time goes.**
- Even with every gap filled and an instant approval, a new item in v1 waits for:
  - the next release, made by hand, about 10 hours apart at the median;
  - an export (50 s);
  - the gate (15 to 22 minutes).
- The gate also fails often: 16 of the 30 catalogue runs on record were red, which holds a release back until the cause is fixed.
- The gate's slowest steps are SpaceCraft's own: the headless canvas over every saved home (394 s), the deployed build (237 s), the designs made ahead (216 s) and the first designs (118 s). They test the whole journey, which a new item doesn't change.

## What this sets for v2

| Step | v1 today | v2 target |
|---|---|---|
| Draft from the source | 23 to 29 s, plus go-aheads | Under 60 s, with no go-ahead for a single item |
| Fill the gaps | A person: boards against rules, prices | The engine applies the must-have rules as it builds; the Buyer gives a cost; the price rule prices it |
| Item check | Part of a 16 s whole-catalogue check, or the system check on send | Under 5 s for one item, every axis, finish and city |
| Approval | A person (not timed) | One screen, about a minute |
| To SpaceCraft | Next release (hours) + export (50 s) + gate (15 to 22 min) | Under 60 s through the feed; the full gate only for a price version |

**How the release gate splits.**
- **An item publish** runs a quick tier, in seconds to a minute: the item's own check, a design that uses it, and its hand-off.
- **A price version** runs the whole gate, as a release does today.

**What phase 1 has to show:** the engine (`configure`) matching Nucleus's B1S line by line, and selling rates pricing every live item to the rupee of its cost price.

## Run it again

From `SKU Creator V2/`, with v1 running on :4100:

1. `npm run phase0:snapshot`: a copy of v1's catalogue through v1's read-only endpoint.
2. `npm run phase0:clone`: v1's server code on the copy, on :4191, in a terminal tab. The first run unpacks the copy and copies v1's uploads.
3. Then:
   - `npm run phase0:check`: v1's whole-catalogue check;
   - `npm run phase0:bench`: the engine steps;
   - `npm run phase0:export`: the export dry run;
   - `npm run phase0:create`: Create on the two CIDs. This one calls Claude, about $0.40.

**Where the outputs go.**
- Results are in `results/`.
- Everything else is in `work/`, which git ignores: the copy, the clone's log and the export. It takes about 700 MB, and can be deleted and made again.
