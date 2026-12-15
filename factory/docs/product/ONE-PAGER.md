# Factory planner: one-pager

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Status: active, 16 features built, 2 partial, 2 planned (from SPEC.html, 14 Nov 2026).

## The business case

- **The problem today.** Each modular project's BOM and cut list are made for that project alone. The factories (MA Interiors and Avayukta, Bengaluru) cut many projects a day on shared sheets and pick the order by dates and board stock, but nothing plans this in one place, and the BOM they really cut never goes back to the order.
- **What a late home costs.** ₹… for each day a home is late (PD's figure, 17 Oct 2026); the planner scores projects at that rate.
- **Why now.** V2 already draws every live module as panels with holes; Homebook already holds each project's dates and design. The planner joins them.
- **The value if it works.**
  - Fewer sheets: on the ten-project test batch, 37 sheets cut together against 44 project by project (measured, first batch of the test day, SPEC.html).
  - Saw files as good as the factories' own optimisers: on five real projects the nest takes 225 sheets, as Cut Rite does (OptiPlanning 226), and 208 cutting cycles against 214 and 175 (measured by `npm run compare`, 14 Nov 2026).
  - Measured by: sheets against sheets alone, cutting cycles, forecast late days and their cost.
- **Assumed, not measured:** every machine rate, shift and capacity; the PTX version (1.08) and cut sequence; the drilling macros and tool numbers. They stay assumed until each factory gives its own.

## What it is

A separate application on 127.0.0.1:5270 that plans the day's modular production and writes the factory's files, then sends each project's re-made BOM and cut list to Homebook when a person sends the batch.

- Scores each project (days late, urgency, waiting, escalations, holds); gives each a factory with room at every stage, and a 14-day forecast with buffer rules.
- Keeps MSL and just-in-time board stock; raises purchases.
- Nests like a beam saw, in up to four phases (rip, crosscut, recut, parts in a row), on each board's stocked sheet, turning a sheet where no part has grain and it saves sheets.
- Writes PTX saw files (V1.09), each replayed cut by cut before it is kept; drilling programs (`.mpr`, `.cix`), labels, sheet drawings.
- One rulebook (`src/rules.ts`): the agents' instructions and the code's checks.
- Two capped Claude agents: a stock verifier, and an optimisation agent kept only if every rule holds and the nest is better.

## Who uses it

- **Production planner:** plans the day, escalates or holds a project, starts a run, sends the batch to Homebook.
- **Factory (MA Interiors, Avayukta):** keeps its machines and capacities; would load the saw files and print the labels.
- **Stores:** keeps board stock and orders what the plan raises.

## How it fits

- **Reads from SKU Creator V2:** live modules (no costs), copied by `npm run catalogue`; V2's geometry code runs in-process.
- **Reads from Homebook (sandbox, :5280):** active homes, their dates, factory, locked design and last BOM version.
- **Writes to Homebook, only when a person sends a batch:** `bom.version`, `factory.assigned`, `factory_file.synced`.
- **Or from a file:** a cut list exported by the Homag or Biesse project planner, uploaded.

## Where it stands

- **Built:** planning, stock, forecast and buffer rules, nester, rulebook, batches, the push to Homebook, two screens (Optimise, Settings), the sample run.
- **Partial:** machine files. The PTX and drilling programs follow the published PTX spec and open-source writers; none has been run on a machine. They are not machine-ready.
- **Planned:** stock by factory; Biesse XML for the Selco saw and edge bander programs.
- **Proven:** 32 offline tests (400 random cutting lists replayed cut by cut), two agent evals, the ten-project demo on a throwaway Homebook.
- **Biggest open risk:** the files have never been loaded on a real saw or drilling centre, and whether Avayukta's Selco saw takes PTX is unconfirmed.

## Read more

- [PRD](PRD.md)
- [Data model](ER.md)
- [Tests](TESTS.md), [Agent evals](EVALS.md), [Changelog](CHANGELOG.md)
- [SPEC.html](../../SPEC.html), [README](../../README.md)
