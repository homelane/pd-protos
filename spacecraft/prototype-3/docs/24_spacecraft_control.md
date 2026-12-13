# SpaceCraft Control: the rules and agents backend

**Status:** proposed 12 Nov 2026 from PD's brief of the same day. Settled the same day: SKU Creator's rules stay there; one sign-on for every app; the quality checker first, now built in v3 (`js/quality_agent.js`, its settings in `js/agents.js`). Control itself is not built.

**What PD asked:** one backend where a very small group keeps SpaceCraft's rules and configures and switches on its agents: a quality-check agent that applies every quality rule and shows people exactly where they're going wrong and how to fix it, an educator agent, and so on.

**Applies to:** SpaceCraft v3 and v4 (one canvas, one engine). Not v5.

---

## Why now

The rules are spread over code and documents, so only an engineer can read or change them, and nobody sees them all in one place:

| Where | What | How many |
|---|---|---|
| `js/rules.js` | The design check's register: must-haves and good-to-haves, with why and source | 65, plus 10 Vastu |
| `engine/dqc.js` | HomeLane's DQC sheet rules that SpaceCraft holds | 9 |
| `engine/design-cases.json` | What PD saw go wrong, kept so it can't come back | 30 cases |
| SKU Creator `rules/spacecraft.ts` | Space, kitchen and material numbers, sent in the catalogue | 17 |
| `space_rules.js`, `rules_complete.js` | Layout logic and its numbers (living standard, sitting, dining, foyer) | in code |
| `living_themes.js`, `kitchen_styles.js` | Themes: finishes, paint, wallpaper, beds, presets | 8 themes |

Every rule's tier is still "proposed" (`tierConfirmed:false`): there's no place for PD to confirm one.

The agents are the same: the designer chat (`js/chat.js`), v4's design agent and v4 for visitors' conversation each have their prompt, tools and model in code.

## What it holds

1. **The rule register: every rule in one list.**
   - What it says, why, its source, its area (plan, kitchen, living, bedroom and so on), its tier (must-have or good-to-have), and whether PD confirmed the tier.
   - Its numbers (for example, the TV-to-sofa band of 5 to 6 ft in a small room), its message to the designer, its fix, and on or off.
   - Who changed it, when, and why, with each version kept.
   - **The logic stays in code.** A rule's check and fix are functions in the canvas; Control holds everything about them that a person should be able to read or change. A rule that needs new logic is an engineer's change, then shows up in Control.
2. **The design cases.** Each with what went wrong, the rule that now stops it, and whether it holds today.
3. **Themes.** Their paints, wallpapers, finishes, beds and TV-wall presets, picked from the catalogue (never typed codes).
4. **The agents** (below).

## The agents

Each agent is a row in Control:
- what it's for and where it shows up (v3, v4, v4 for visitors);
- its model, its instructions, the tools it may use and the rules it reads;
- on or off, who may use it, a monthly spend cap, and its test set (a release runs it).

Agents only propose. A change to a design is the person's press, and a change to a rule goes through approval like anyone else's.

**To start:**

| Agent | Job | Where |
|---|---|---|
| **Quality checker** | Runs every must-have, good-to-have and DQC rule on the design. For each miss it points at the exact unit or wall on the plan and in 3D, says what's wrong in plain words and why the rule exists, and offers the fix (the rule's own one-click fix where it has one, else step-by-step). It sums up what's left before the design can go out. | v3 design check panel; v4 before Send |
| **Educator** | Teaches designers the rules: answers "why can't I put this here?", walks a new designer through each area with the design cases as real examples, and quizzes them. It learns where a designer keeps going wrong from the checker's misses, and covers that first. | v3 side panel; Control for training |
| **Designer chat** | Today's v3 chat, registered so its prompt and tools are kept here. | v3 |
| **Design agent** | v4's agent, registered. | v4 |
| **Visitors' conversation** | v4 for visitors' chat, registered (its money guard stays in code). | v4 for visitors |

Later, by the same pattern: a theme stylist (dresses a room in a theme and explains the choices), a brief reader (turns a call or chat into the brief), and a rule writer (drafts a new rule from a design case for review).

## Who uses it

A very small group: PD, plus whoever he names. Proposed roles:
- **Owner** (PD): confirms tiers, approves and publishes, switches agents on and off.
- **Editor**: proposes rule and agent changes.
- **Viewer**: reads everything.

Every change waits for the Owner's approval before it reaches a canvas (four eyes).

## How a change reaches the canvas

1. Propose: change a number, tier, message, theme or agent setting.
2. Check, automatically, on throwaway copies: the design cases, the reference designs and each affected agent's test set, run with the proposed rules. Control shows what got better or worse.
3. Approve and publish: a numbered **rule set**, like a catalogue release.
4. v3 and v4 load the published rule set (the code's own defaults stand in if Control is down). A saved design records the rule set it was made on; designs already say when they were made on older rules.

## Where it sits

- **Its own app in `SpaceCraft Alterego/control/`,** on this Mac only (127.0.0.1, a free port such as 5310), with its own store.
- **It runs SpaceCraft's engine itself** (`engine/`, headless), so it checks rules on real designs without a browser.
- **It borrows patterns from SKU Creator V2**: roles and sign-in, change sets, approvals and agent spend caps. It copies the patterns but shares no store.
- **Claude** goes through SpaceCraft's key; each agent's spend is logged against its cap.

## Build in steps

| Step | What | Changes behaviour? |
|---|---|---|
| 1. Register | Read every rule, case, theme and agent from code into one list you can browse and search, with each rule's live pass rate on the reference designs. | No |
| 2. Quality checker | The agent in v3's design check panel, on today's rules. | Yes: v3 |
| 3. Edit and publish | Numbers, tiers, on/off, messages, themes; check, approve, publish; canvases load the rule set. Tiers confirmed by PD here. | Yes |
| 4. Educator | Learning paths from the rules and cases, why-answers in v3, quizzes. | Yes: v3 |
| 5. Agents configured | Prompts, tools, models and on/off from Control for every agent; test sets per agent in the release gate. | Yes |

## Settled, 12 Nov 2026 (PD)

- **SKU Creator's 17 SpaceCraft rules stay in SKU Creator.** Control shows them read-only. PD: "They don't move."
- **Who gets in: one sign-on for every app.** PD: "we just need a common single sign-on function using which we can connect all the applications and allow people in." Control lets people in through it, like every other app.
- **The quality checker first.** Built in v3: Quality checker in the Design check panel.

## Open, PD to settle

1. **The one sign-on:** see the proposal PD has in chat (12 Nov 2026); its plan goes in README.md once settled, since it crosses every app.
2. **The name:** "SpaceCraft Control" is a working name.
