# SpaceCraft's agents

One harness for every agent SpaceCraft will have (PD, 12 Dec 2026: "structures and systems that allow us to build that
harness, using which we can build this agent and other agents in the system"). The first agent on it is the **design
review agent**: it looks at a saved design by code and by eye, says what is wrong, and recommends what a person should do.
It never changes a design.

- Page: `npm start` here, then http://127.0.0.1:5294 (this Mac only). Pick a home, press Review, watch it look, then
  accept, fix or dismiss each finding and acknowledge or put down each rule, by name.
- Command line: `node cli.mjs --homes`, `node cli.mjs <home id>`.
- Needs SpaceCraft's server on 127.0.0.1:5199 (`npm run up` in Protos) and Google Chrome.
- Claude: `claude-opus-5-5` on the key in `~/.protos/claude.env` (PD, 11 Dec 2026: side work on the API key). Every call is
  in `.data/claude-spend.jsonl`. Caps, checked before each call: $4 a review (`SC_REVIEW_CAP_USD`), $40 over every run of
  every agent (`SC_AGENTS_CAP_USD`). Both are Claude's picks of 12 Dec 2026; changing them is PD's.

## Harness, tools, free flow

| Layer | What it is | Who does it | In the design review agent |
|---|---|---|---|
| **Harness** | Code. The same answer every time, no Claude. | `harness/` | Opens the design in SpaceCraft v3 headless with every write refused (`harness/canvas.mjs`); runs the release gate's design check and SpaceCraft's rule register; records what they find; writes Claude's brief; the loop, its schema checks, caps and turn limit (`harness/loop.mjs`); the spend ledger (`harness/claude.mjs`); runs, pictures, findings and the rule register (`harness/store.mjs`). |
| **Tools** | Written rules Claude checks by looking, through tools that only read. | Claude, held to the register | `list_units`, `look_plan`, `look_3d` (overview, or each wall at eye height), then `record_finding` citing the rule and its pictures. Rules like "a loft is a loft", "the chimney sits on the wall", "the RO is by the sink". |
| **Free flow** | Claude's own judgement where no rule exists yet. | Claude | A finding with no rule, and `propose_rule` when it should be checked every time. |

The way a check moves: free flow → proposed rule → acknowledged rule (checked by eye every time) → code in the harness
(checked without Claude). The page's "How it works" tab counts each layer's share of the findings so far.

## The rule register

`.data/rules.json`, per agent. Each rule: id, layer (harness or tool), title, how to check it, its source, its status and
history. Statuses: **proposed** (the agent or a seed proposed it; the agent still checks it), **acknowledged** (in force),
**put down** (never checked). Only a named person changes a status, on the page (`setRule` refuses without a name). The
seeds (`design-review/rules.mjs`): the release gate's checks, acknowledged as code that was already there; PD's words of
11 and 12 Dec 2026, proposed until he acknowledges them.

## Findings

`.data/findings.json`, kept across runs by what they are (agent, home, rule, room, units): a person's accept or dismiss
stays when the next run finds it again, and one the next run no longer finds is marked gone. Each has what was seen, why it
matters, the recommended action for a person, its severity (must, should, check), its confidence and its pictures.

## In v3

The design review agent sits on SpaceCraft v3's canvas (`prototype-3/js/review_agent.js`, its row in `js/agents.js`; PD, 12 Dec 2026: "Build the review agent into v3").

- **The chip:** a Review chip beside Design check shows what the agent found on the open home: Review · 3 must fix, Reviewing…, or clear.
- **The panel:** each finding with the pictures Claude looked at and the recommended action, plus three controls:
  - Show rings the units on the plan.
  - Accept, Fixed and Dismiss need a typed name.
  - Review now reviews every room.
- **By itself:**
  - Two minutes after a person's last change, v3 saves the home and asks for a review.
  - The review covers only the rooms whose fingerprint changed since the last finished review; findings in other rooms are left as they were.
  - With no change, no Claude is called.
- **The limits, held here:** one automatic review per home every 15 minutes (`SC_AUTO_GAP_MIN`), and $10 a day over all automatic reviews (`SC_AUTO_DAY_CAP_USD`). These are Claude's picks; changing them is PD's. A review a person asks for is held only to the run and total caps.
- **Where it doesn't run:** never in the deployed build, a headless browser or off this Mac. Without this server running, the chip doesn't show.

The rules are still acknowledged or put down on this server's own page.

## The space composer

The second agent (PD, 13 Dec 2026: "look at the space, analyse the space, apply the LLM's intelligence, and then start
putting the units together, not just put them very quickly"). The living room's TV wall first.

Since 14 Dec 2026 (PD: "Just have it pick from these 10, and then we should allow the composition edits"): Claude no
longer composes from loose parts. It gets the measured room, PD's ten TV walls (`prototype-3/js/tv_wall_rules.js` `TEN`,
each with its parts) and the edits a laid wall takes (`TVW.EDITS`: shelves, the console's fronts, the panel, a panel on the
panel, the flanks), and answers `{ read, pick, edits, seating, why, with_more_budget }`. `validate` checks the pick is one
of the ten and each edit's path and value; v3 makes the edits by the builder's rules (`TVW.edit`), and the wall is fitted,
translated (`engine/tv-wall.mjs`) and laid as a wall from the builder (`js/tv_wall_home.js`). The columns described below
are how a wall is laid once translated.

- **Code measures** (v3, `prototype-3/js/space_composer.js` `read()`): the TV wall's length and clear stretch, the doors and
  windows on it, the TV and the sofa (how wide, how far), the other walls, the home's size, the woodwork budget and what it
  leaves for this wall at list price, the look's three shades, and the parts the catalogue can build on a TV wall (floating
  or floor console, backdrop panel, fluted panelling, tall glass, open or closed, a wall cabinet over, open shelves), each
  with its sizes and list prices.
- **Claude composes** (`composer/agent.mjs`, `POST /api/compose`): what it sees, then the wall as columns left to right,
  each a stack of parts, each part's finish only as main, second or accent (the look fills them in: one structure for
  every look, PD 13 Dec 2026), the seating and the rug, why, and what it would add with more budget. Its answer is checked
  (`validate`: one TV column, the kinds and widths the catalogue has, inside the clear stretch) and sent back once to fix
  if it doesn't hold. It proposes; it writes nothing.
- **Code lays and checks** (`lay()`): the catalogue's units at those widths (made to measure where the unit is), painted by
  the look, the TV on its column, the seating in the look's own sofa and centre table where the catalogue draws them, the
  rug at its size in the look's colour. A piece on a door's swing is taken out and said; a narrower way through and a
  woodwork budget past its allowance are said, never cut here. The laid units are marked `composed` (kept with the design),
  and the 3D look then leaves the wall as laid instead of drawing its own. Ctrl+Z undoes it.
- **In v3**: a Compose TV wall chip beside Review (when the living room has a TV). The panel says what Claude saw, why
  this wall, what was laid and what was not, the seating, what more budget would add, and the cost. About 20 to 30 s and
  $0.05 to $0.07 a composition.
- Caps, checked before each call: $1.50 a composition (`SC_COMPOSE_CAP_USD`) and the agents' total. Claude's picks of
  13 Dec 2026; changing them is PD's. Each composition, with what was measured and Claude's every try, is in
  `.data/compose/`. Never in the deployed build.

## A new agent

Write a definition (`{ name, model, effort, runCap, maxTurns, system, tools, brief }`) and a function that sets up its world
and calls `runAgent(def, ctx)`, as `design-review/agent.mjs` does. Its tools read; the only writes are findings and proposed
rules, through the store. It gets the caps, the ledger, the transcript, the pictures and the register for free.

## Files

```
agents/
  server.mjs, web/index.html   the page, 127.0.0.1:5294
  cli.mjs                      the command line
  harness/                     the same for every agent: loop, claude (key, prices, caps, ledger), store, canvas
  composer/                    the space composer: agent.mjs (its charter, the answer check, the ledger)
  design-review/               the design review agent: agent.mjs (charter, tools, brief), rules.mjs (seeds), page.js (put
                               into the v3 page: reads the design, draws its pictures)
  .data/                       runs, pictures, findings, rules, spend (not in git)
```
