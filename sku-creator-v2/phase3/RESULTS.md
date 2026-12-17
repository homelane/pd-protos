# Phase 3: item publish and the feed

*4 Nov 2026. A new module goes from a draft to SpaceCraft's palette without a catalogue release: its own check, a person's yes, one publication and one event on the feed. The exit test passes in a real SpaceCraft page. Run it again with `npm run phase3:exit` (SpaceCraft up on :5199, V2's own server stopped).*

**The governing thought.**
- **An item is checked and published on its own.** It no longer waits for a release of the whole catalogue: an approved module was in SpaceCraft 3 to 4 seconds after the yes, where v1 waits about 10 hours for a release and 15 to 22 minutes for its gate.
- **What it reaches is narrow.** It joins the Latest price version without changing any other item's price, and every consumer hears of it from its own place in the feed.

## What was built

- **The item check** (`packages/store/src/itemCheck.ts`). It checks one item version against Latest, on its own.
  - It builds the item at every setting it is offered: each number at its least and most, each option, and its sizes together at their least and most. These are v1's build-check settings.
  - It prices the item in each front finish its slots offer, and in every city and brand Latest covers.
  - It runs the rulebook, and the catalogue's half of "one code per family": no other live SKU may carry the code.
  - It prices each setting from costs, then again from selling rates alone.
  - It stops on any of these:
    - a build fault;
    - a must-have rule broken;
    - a setting with no price or a rate missing;
    - a selling price that differs from the cost price.
  - B2S's new family took 0.16 s for 15 settings, 6 finishes and 30 prices.
- **Proposals** (`packages/store/src/items.ts`).
  - A draft item version and its proposal, made by a person or an agent, with the live item it was made from.
  - Then the check, then a person's approval or refusal.
  - Approval is only on a passing check made against the Latest of now. A new price version makes the check stale.
- **Item publish, in one transaction:**
  - the publication;
  - the item's own cost rows (a buying price, cost inputs) joining Latest, for keys Latest holds none of;
  - Latest's new snapshot;
  - the proposal marked published;
  - one outbox event.

  No other row of Latest changes. The database allows that one exception, adding a row for a key Latest lacks, and refuses everything else.
- **The outbox and the feed.**
  - Events go in order: `item.published` and `version.published`.
  - An item event carries the difference between Latest's snapshot before and after. A consumer holding the old snapshot applies the difference and gets the new one exactly, so it never fetches 2.9 MB again.
  - A version event says which snapshot to fetch whole.
  - Each consumer keeps its own cursor.
  - No event carries a cost.
- **The server** (`packages/server`, `npm run serve`, 127.0.0.1:4192 only). It's the one process that holds the store.
  - Reads are the feed (long-polled, so a waiting page hears an event at once), snapshots, the engine bundle and SpaceCraft's patch. Only pages on this Mac may read across origins.
  - Writes need the token kept in `.data/token`.
- **SpaceCraft on V2, opt-in** (`packages/server/src/spacecraft.ts`).
  - One line in SpaceCraft's `editor.html` does nothing unless the URL has `?catalogue=v2` on localhost. With it, the page loads V2's patch after its own release file:
    - each item V2 has published since, built as v1's export builds a unit (sizes, finish prices, cost, bill of materials, icon and model), priced by V2's engine on Latest;
    - a feed client that shows SpaceCraft's own catalogue notice, with Reload, the moment another item goes live.
  - v1's GLB builder is copied into V2, as the geometry was. V2 imports nothing from v1.
  - Nothing in SpaceCraft's folder is written.

## The exit test

The test is that an approved item is in SpaceCraft within a minute. It ran on a copy of V2's store, thrown away after, with SpaceCraft v3 on :5199 in the release gate's headless Chrome.

| | |
|---|---|
| The item | B2SX, a new module family made from the live B2S, through the API |
| Its check | 15 settings, 6 finishes, 30 prices, 0.16 s; passed |
| | First run / second run |
| Approved to published | 0.7 s / 0.9 s |
| Published to heard by the page | 1.0 s / 0.1 s (the feed, long-polled) |
| Heard to in SpaceCraft | 2.4 s / 1.9 s (Reload: the page loads with it) |
| **Approved to in SpaceCraft** | **4.1 s / 2.9 s** |
| In SpaceCraft | in `MODULES`, in the palette, in `HL_ROLE` (the role kBase, so a first design can pick it), with its model |
| Price | the same in SpaceCraft and in V2 |
| Made to measure | at 900 wide, a couple of rupees apart: SpaceCraft rounds its own scaled price to the rupee, V2 to ₹10 |
| Side effects | no page errors; SpaceCraft's saved homes 13 before and 13 after |

**Passed both times** (`phase3/results/exit-spacecraft.json` holds the second; the notice the page showed: `phase3/results/exit-notice.png`).

## Found on the way

- **SpaceCraft's release gate is red on two checks other sessions' work brought:**
  - the 8 reference designs changed since they were saved on 29 Oct, on rules from 28 Oct;
  - 3 designs made ahead no longer hold on the WhatsApp-image plan, whose file another session has changed.

  Neither reads the new line. Both need a person to review and save, which is not this change's to do.
- **The new line nearly broke the designs made ahead.** `ahead.mjs`, the deploy build and the doctor list the scripts `editor.html` loads by matching `<script src="`. The line's own `document.write` held that text, so the next remake would have stamped every design made ahead with a script the page never loads, and none would have held. The tag is now split in the string, so none of them sees it.

## Tests

32 pass: 17 for the engine, 13 for the store (6 of them for item publish) and 2 for the server.

## Not yet

- **SpaceCraft still prices by its own tables.** The patch sends price tables built by V2's engine, so a new unit matches V2 at its own size and to within a few rupees made to measure. Pricing on the bundle and selling rates directly is the next step. It also lets SpaceCraft cap a discount from the policy instead of a unit's cost, so the patch can stop carrying cost fields; today it carries them, as release 58 does.
- **The rest of the catalogue stays on release 58 in v2 mode.** Only items V2 has published come from V2. Until V2 serves the whole catalogue, a new item is priced on HomeLane's costs and the rest on the market card.
- **No live merge yet.** The page shows the notice and takes the item on Reload, as it does a release. Adding it to the open canvas without a reload means rebuilding SpaceCraft's palette and roles in place. That's a change to its busiest files, so it's left for its own step.
- **Kinds.** The patch builds made-to-measure units, the 5-minute case. Furniture, appliances, fixtures and presets go out as they do in release 58 until V2 builds their entries.
- **A finish's own board.** A unit's price in another finish is worked out on the unit's own boards. v1 also swaps the board a finish goes on.
- **Approval by policy.** Every approval is a person's. Letting an agent finish a low-risk item alone is phase 5, by PD's rules.
- **SpaceCraft's other consumers.** The deployed build, look-only and Homebook don't read the feed yet.
