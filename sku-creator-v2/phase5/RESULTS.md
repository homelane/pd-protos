# Phase 5: the agents

*4 Nov 2026. All five agents are built, with the runtime they share, and proven offline: the Engineer, the Librarian, the Buyer, the ERP mapper and the Checker. The exit test's 10 real cases run end to end with canned agents. On real Claude they wait for V2's own key (PD, 4 Nov 2026: `~/.protos/sku-creator-v2.env`, not the one AI Showcase and BI share). Then `npm run phase5:exit` runs them, with V2's own server stopped and SpaceCraft up.*

**The governing thought.**
- **An agent does what a person does on the screens, under its own name, and nothing a person must do.**
  - It reads a drawing or a sheet and drafts a new item from the live item nearest to it, with evidence for every value it changes.
  - The Checker grades the draft the moment it's made, and a person approves it.
  - The store refuses an agent approval, publish and undo, whatever it calls.
- **Spend has a hard cap PD set:** $20 in all for phase 5, checked before every call.

## What was built

- **The runtime** (`packages/agents`: `runtime.ts`, `claude.ts`).
  - One loop for every agent. Each run is a row: what it was asked, its model, its turns, its tokens and its cost, and what it made.
  - Each model call and each tool call is a step, with what was asked and what came back.
  - It ends when the agent calls `finish`. It stops at a refusal, at too many turns, or before a call that would pass a cap.
  - Claude Opus 5.5 runs at high effort: reading a construction drawing is the hard part.
  - Server-side fallbacks are on ("default"), and every turn is prompt-cached.
  - The key is read from V2's own file when a run starts. It is never logged, stored or sent anywhere but Anthropic's API.
- **The spend ledger** (`ledger.ts`, `.data/agent-spend.jsonl`). Every real call with V2's key adds a line, whichever store it ran on, including a test's copy that is thrown away. The caps are checked against it:

  | Cap | Amount |
  |---|---|
  | Each run | $2 |
  | Each day | $10 |
  | In all (PD) | $20 |

  A test's scripted model never touches the ledger.
- **Sources** (`sources.ts`).
  - A PDF is sent as only the pages a case names: a 61-page CID costs what its 4 pages do. A photo or text works too.
  - Only files under HomeLane's catalogue folder or V2's inbox are read.
  - The agent can ask for more pages of the same source.
- **The tools** (`tools.ts`), through the screens' API under the agent's name:
  - find items, read an item, find shades, read more pages;
  - draft an item, revise a draft;
  - describe what the engine builds (overall size, each front's size and place), to compare with the drawing;
  - finish.

  There is no tool to approve, publish or undo, and the store refuses them anyway.
- **The Engineer and the Librarian** (`agents.ts`). Each starts from its nearest live family and must give evidence for every value it changes. A value the source doesn't give stays the family's, or is marked assumed.
  - **The Engineer** drafts a made-to-measure module from a drawing: its Nucleus spec (fronts as formulas in W, H and D, construction, flags) and its size ranges.
  - **The Librarian** drafts a fixed item from a product sheet: its size, the generator settings that make it look most like the photo, and its cost.
- **Drafts** (`packages/store/src/draft.ts`, `POST /api/items/draft`, for people and agents alike).
  - **What one is:** a new SKU and first version, cloned from a live family and changed only where the source says. A module's code is its own family's.
  - **Refused:** a twin, meaning the same build as its family under another code, and a code already live.
  - **A fixed item's cost:** the sheet's buying price, or one assumed from its MRP at the class floor. That is PD's rule (21 Oct 2026), worked out by the engine, never by an agent, and marked assumed.
- **The Checker** (code, no model). On every draft it runs the item check at once and grades it:

  | Grade | When |
  |---|---|
  | High | the check stops it |
  | Medium | a good-to-have warns, a value is assumed, or its price is more than 30% from its family |
  | Low | none of these |

  The grade and the findings show on the proposal, first.
- **Guards in the store:**
  - an agent can't approve, publish, put a version live, withdraw an item, publish a price version or undo;
  - an agent can withdraw only its own proposals (when it revises one);
  - it can't approve its own work.
- **SpaceCraft takes fixed items** (`spacecraft.ts`, `?catalogue=v2`).
  - A piece made from furniture goes out as a furniture entry: its shelf from its family, its size, V2's price, and its model and icon built from its own geometry.
  - The model and icon are served at V2's public `/spacecraft/model` and `/spacecraft/icon`, and loaded when the piece is placed.
  - A module goes out as a unit, as in phase 3.
- **The screens.**
  - **Agents:** the key's state, spend against the caps, a run started on a file and its pages, and every run with each step.
  - **Items:** a proposal shows its risk, the Checker's findings, its evidence value by value, and the run that made it.

- **The Buyer** (`agents.ts`, `buyerTools`).
  - It reads a rate card and puts each like-for-like line into New. Like for like means the same material, thickness, size and make, by the same unit.
  - A line that matches only roughly is left, and it says why. A value already held is not set again.
  - When it finishes, the Checker checks New against Latest. The price owner publishes.
  - Its golden set is phase 2's 15 like-for-like matches of the Bay One price list (14 of them move a rate). It runs on real Claude with the rest.
- **The ERP mapper** (`erp.ts`, `erpTools`).
  - Every item published gets code's SAP mapping at once: material type and procurement (made here, or bought), unit, GST, and valuation class. The HSN code comes only from the table people keep by category.
  - The agent fills what code leaves empty, with evidence. A code from general knowledge, such as an HSN heading, is marked assumed. It never invents a supplier, and it can search HomeLane's own ERP hardware list from the Nucleus dump.
  - A person approves the mapping whole; one with an empty field can't be approved.
- **The Checker's sweep** (`sweep.ts`, code, no model). It prices every live item on Latest and lists what needs a person:
  - no price, or a rate missing;
  - priced under the floor;
  - breaks a must-have;
  - cost assumed;
  - no approved ERP mapping.

  Each sweep is kept, so the next one says what's new. The first on the real catalogue took 0.4 s over 931 items:

  | Finding | Items |
  |---|---|
  | No price (the HL beds, which need a buying price) | 21 |
  | Break a must-have rule on Latest (for example 1 mm width steps against the 50 mm standard, an 840 mm worktop, a 398 mm blind-corner door) | 14 |
  | Cost assumed from its MRP | 675 |
  | No approved ERP mapping (none has one yet) | 931 |

## The 10 real cases (`phase5/cases.json`)

HomeLane's own sources in HLCatalog, read only, each an item V2 doesn't have. Each ask names the item only, and what a correct draft must say was read from the same pages.

| Case | Agent | Source, pages | A correct draft |
|---|---|---|---|
| Bar base 2 shutter | Engineer | Rail profile Bar units CID, 2-3, 5-6 | a base unit, 2 glass fronts, no drawer |
| Bar wall 2 glass shutter | Engineer | same, 2-3, 9-10 | a wall unit, 2 glass fronts |
| Bar tall 2 glass shutter | Engineer | same, 2-3, 13-14 | a tall unit, 2 glass fronts |
| Float kitchen suspended base, 3 drawers | Engineer | Float Kitchen CID 2024, 21-25 | a suspended base unit, 3 drawers |
| Aalaya puja shutter unit | Engineer | Aalaya CID V1, 2-3, 11-12 | 650 to 950 wide, 800 by default, 635 high, 475 deep, 2 shutters |
| Splendour wing chair | Librarian | HL Furniture PID V2, 27-29 | 690 x 790 x 1040 mm, its MRP |
| Splendour ottoman | Librarian | same | 560 x 520 x 430 mm, its MRP |
| Milan wing chair | Librarian | same, 30-31 | its MRP; the sheet gives no size, so it is marked assumed |
| Oasis wing chair | Librarian | same, 24-26 | its MRP; no size given, marked assumed |
| Oasis ottoman | Librarian | same | its MRP; no size given, marked assumed |

## What ran

- **Offline, with a scripted model** (`packages/agents/test`, 4 tests). An Engineer run through the API:
  - finds B2S, reads it, and drafts a wider module with evidence;
  - the Checker checks and grades it at once, and the run, its 4 turns, each step and its cost are recorded;
  - an agent is refused approval, publish and undo; a person approves and publishes;
  - a twin is refused;
  - a run stops before the call that would pass its cap, and a script's spend never reaches the ledger;
  - a PDF sends only its pages, and a file outside the source folders is refused.
- **The exit test's path, with canned agents** (`npm run phase5:exit -- --scripted`, `results/exit-agents-scripted.json`).
  - **All 10 cases passed:** each was drafted, checked and graded, approved and published.
  - **In SpaceCraft:** the 5 modules in its palette, and the 5 pieces in its furniture with their models loading from V2.
  - **Prices:** each was the same in SpaceCraft as in V2.
  - **Time:** median 2.4 s, at most 2.8 s, from the run's start to in SpaceCraft, without the model's own time and without a person's review.
  - **The Checker's grades:** low for the modules; medium for the pieces, whose costs are assumed from MRPs.
  - **Spent:** $0.
- **On real Claude:** not yet, because there is no key. The test refuses to start without one.

## Found on the way

- **A test on a store copy would have hidden its spend:** the copy's run rows are thrown away with it. Hence the ledger outside any store, which the caps read.
- **SpaceCraft's furniture list is read by its bare name (`SKU_META`), not as a window property.** The test reads it as SpaceCraft's own code does.
- **The twin guard compared a module's spec with its code in it, so it never fired.** It now compares the build without the code and name, and it caught a canned draft that differed only in its code.

## Tests

46 pass: 17 engine, 20 store, 2 server, 7 agents (3 of them for the Buyer, the ERP mapper and the sweep). Both typechecks are clean.

## Not yet

- **The exit test on real Claude:** 10 cases, about $3 to $8 of the $20 cap, when the key is in.
- **The Buyer and the ERP mapper on real Claude,** with the rest, when the key is in.
- **The golden set's accuracy over time.** The exit test scores each draft against its case; a standing set run on each prompt change comes next.
- **Triggers.** Runs start from a person or a script. An inbox, a nightly sweep and a rule change that breaks items come with the upkeep agents.
- **The approval policy.** Every rule is off, so every approval is a person's.
- **A new item's own model.** A piece takes its family's generator as a stand-in, said in its run.
