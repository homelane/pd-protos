# The space planner

PD, 11 Dec 2026: "a space planning agent, which comes alive once the floor plan is built and extruded. It looks at the
different walls and allocates different elements to them, does a rough calculation, and comes back to do a first-cut
placement ... a review function where it reviews it visually ... revises and makes new recommendations/suggestions. That
should be a proactive agent we run for every home that we do."

## What it does
1. **Reads the space** (`in-canvas.js`, `SCPlanner.sheet()`): the living space's parts, every wall with its length, its
   doors, windows, sliding doors and open passages and what lies beyond it, every piece in it (kind, size, where, which
   way it faces, which wall it backs on), and the clearance numbers the rules use.
2. **Checks it by code** (`SCPlanner.check()`): the sofa faces the TV; the TV's distance; no seat with its back to the TV;
   no settee in a line beside the sofa; every extra seat round the centre table or on a wall; the TV unit sized to the
   seating; nothing tall standing free; the walkways (read only); the rug under the sofa's front legs.
3. **Allocates and lays out** (`planner.mjs`): Claude gets the plan as a picture, the sheet, the checks and the principles
   (`principles.md`), says how it allocates the walls, and makes the moves through tools: move a piece, stand it on a wall,
   take it out, resize a unit, add storage, lay the rug. Code keeps every move honest: one that leaves the space, hits a
   piece, stands at the main door or narrows a walkway is undone, and the reason goes back to Claude.
4. **Reviews the picture and revises**, up to two more rounds, the plan drawn again each time.
5. **Suggests** what moves can't do (a different sofa, a liked piece to take out, a wall that needs a decision).

Claude only works through the tools; it never edits the design directly. Liked pieces are never taken out.

## Run it
Headless, on a copy (nothing is saved to SpaceCraft's homes):

    node "SpaceCraft Alterego/engine/planner/run.mjs" --home <home.json> --out <dir>
    node "SpaceCraft Alterego/engine/planner/run.mjs" --brief kapoor --plan test-2bhk-1180 --out <dir>

It writes the plan before, after each round and after (`plan-*.png`), the sheets, the report (moves, refusals,
suggestions, the checks before and after, the tokens) and the home as it left it (`home-after.json`).

## Cost
On SpaceCraft's own Claude key (`prototype-5/server/key.mjs`), never anyone's Claude plan. Every call's tokens go to
`~/.protos/spacecraft-planner/spend.jsonl`. The system prompt and the conversation are cached between calls. A run is
capped at `SC_PLANNER_TOKEN_CAP` input tokens (900,000 by default) and 24 calls. The model is `SC_PLANNER_MODEL`
(claude-opus-5-5 by default).

## Not yet
- It plans the living space only. Bedrooms and the kitchen come next, with their own principles.
- It runs headless from the command line. Running it on every home (after Design reveal in v3, on the designs made
  ahead, on v4 for visitors' first cuts) is the next step, as is a review from the 3D views as well as the plan.
