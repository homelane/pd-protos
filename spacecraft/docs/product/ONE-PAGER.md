# SpaceCraft: one-pager

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Status: active (v3, v4 for visitors, the deployed build and the Showroom; v4's design agent mostly dormant; v5 is the plan lab only since 15 Nov 2026). 341 features built, 19 partial, 20 planned across the version specs and the family spec (v3 210/8/8, v4 and v4 for visitors 95/6/11, v5 16/4/0, shared 20/1/1; from the SPEC.html files, 8 Dec 2026). The Showroom has its own spec.

## The business case

- **The problem today.** A home design takes a trained designer and an expert 3D tool, over days. The brief lives in call notes and is re-read by hand. Design, quote and BOM are built separately, so prices slip and margin leaks; the cut list is redone after the sale. Customers leave the first meeting undecided without a priced picture of their own home. (From `prototype-3/docs/01_business_case.md`; none of these costs is measured yet.)
- **Why this way.** The catalogue, construction rules (CIDs) and price policy are now data (SKU Creator), so one engine can lay a whole home on live SKUs by rule, and Claude can read plans and briefs. The designer curates an 80%-there home instead of building one.
- **The value if it works.** A priced home inside one meeting; nothing re-keyed from design to factory; the woodwork never below the margin floor (PD, 13 Oct 2026); a first design at most min(₹50,000, 5%) over budget, the budget measured on the woodwork and split by room as delivered homes split theirs (PD, 15 Oct and 6 Dec 2026). Measured by first-meeting conversion, time from ID to priced design, share of homes within budget, sheet yield. No baselines yet: a team step, parked.

## What it is

One design system for HomeLane homes, built as several versions because different people use it. They share one design engine (`engine/`: v3's own scripts, run in the browser or headless in Node), one catalogue from SKU Creator, one rule set and one price version.

- **v3, the designer canvas** (`prototype-3/`, :5199): open a customer's home by ID, confirm the plan, Design reveal lays the whole home in a whole-home look, edit in 2D, 3D or chat (a kitchen by its facades), options, fit to budget, quotation, lock with BOM and cut plan, send to Homebook.
- **v4, the design agent** (`prototype-4/`, :5210): the same engine driven by conversation, voice and photos instead of a canvas.
- **v4 for visitors** (`prototype-4/external/`, :5212): a visitor picks their society and flat, says how they live, and sees their home designed in 3D with one ballpark price; layouts and looks change at once, and Nest, its design agent, narrates.
- **The Showroom** (`showroom/`, 127.0.0.1:5214, since 24 Nov 2026): v4 for visitors' simple sibling. A flat's rooms in a few fixed looks, as pictures made ahead with the engine and Blender; no designing, prices or chat while a visitor looks.
- **v5, the plan lab** (`prototype-5/`, :5220/lab): builders' sheets traced by the bench and corrected by a person; its customer widget was removed on 15 Nov 2026.
- **The deployed build** (`deploy/`, 127.0.0.1:5296): v3 for up to 15 colleagues behind Google sign-in, with Claude through the server and Send for production.
- **The engine** (`engine/`): one quote maths, rule set and BOM for all of them, with the room budget rules (`engine/room_budget.js`), guarded by reference designs and 40 design cases.

## Who uses it

- **Designer**: works the canvas (v3, or the deployed build) or talks to the agent (v4).
- **Customer, watching**: sees the quotation, 3D and options; says yes or no to looks, never picks materials by name.
- **Visitor**: designs their own flat in v4 for visitors, or picks a look per room in the Showroom.
- **Project manager**: uses the 2D drawings, site check and material deck.
- **Plan checker**: corrects traced builder sheets in the plan lab.
- **Admin**: keeps the deployed build's access list, test plans and production queue.
- **PD**: builds, decides, records design cases.

## How it fits

- In: SKU Creator's catalogue, rules and price policy (V2's export by default since 15 Nov 2026); orders, briefs and plans from the Homebook sandbox (:5280); Atom's room budget model and home profiles, and the Base Unit Lab's layouts for the kitchen kit (this Mac only, read-only); city trends from HomeLane's closing quotes for visitor homes.
- Out: design, quote, BOM and cut plan to Homebook, then Timeline and the customer app; prices for AICore; the website's estimates; the engine inside the AI Showcase.

## Where it stands

- Built: v3 from ID to a locked, sent version; the headless engine (the same as the canvas on 13 saved homes, to the rupee); the woodwork budget with loose furniture and appliances as suggestions; the kitchen as box and facade, kept in line; v4's agent; v4 for visitors with instant layouts and looks; the Showroom's first flat; the deployed build, live on PD's Mac.
- Partial: room budgets from delivered homes (this Mac only), room styles (waiting on PD's pick of fifteen), city trends, two-floor homes, washrooms by builder sheet, the take-home email, the live V2 patch mode.
- Proven by: 101 named tests, the release gate (first designs, reference designs, design cases, hand-off, browser runs), four Claude evals under spend caps.
- Biggest risk: no business baseline shows the value yet; v4's design agent no longer loads v3's newer scripts (kitchen kit, room budgets, room styles), so it designs differently from v3; some rule docs lag the code (baseline rules on the budget, kitchen rules on fillers and facades).

## Read more

- [PRD-v3-designer-canvas.md](PRD-v3-designer-canvas.md) (with the shared engine)
- [PRD-v4-design-agent.md](PRD-v4-design-agent.md)
- [PRD-v4-for-visitors.md](PRD-v4-for-visitors.md)
- [PRD-v5-plan-lab.md](PRD-v5-plan-lab.md)
- [PRD-deploy.md](PRD-deploy.md)
- [showroom/SPEC.html](../../showroom/SPEC.html) (the Showroom)
- [ER.md](ER.md), [TESTS.md](TESTS.md), [EVALS.md](EVALS.md), [CHANGELOG.md](CHANGELOG.md)
- [SPEC.html](../../SPEC.html), [prototype-3/SPEC.html](../../prototype-3/SPEC.html), [README.md](../../README.md)
