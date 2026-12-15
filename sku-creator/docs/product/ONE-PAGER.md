# SKU Creator (v1): one-pager

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Status: active, with a successor (SKU Creator V2) being built in its own folder; 171 features built, 15 partial, 9 planned (from SPEC.html, 7 Nov 2026).

## The business case

- **The problem today.** A HomeLane unit is defined in many places: CID and PID drawings, the design platform's (Nucleus) export, the Core Finish Sheet, quotes and store pages. None is one checked record a design tool can build, cost and quote from. Values get guessed, discontinued units stay in designs, and nobody can say what a unit costs against what is charged.
- **How it shows up.** In catalogue release 18, 92 of 104 unit prices sat under the …% margin floor at the deepest discount (measured by the prototype's costing, SPEC open questions). One beaded dado was priced at a margin of …% (measured, SPEC tracker).
- **Why this approach.** Code builds geometry, cut list, drilling and cost from one set of values, so output repeats. Claude only proposes values, each with its source; a person approves before anything goes live.
- **The value if it works.** One catalogue every prototype prices from; every value traceable; every price held to the margin floor by rule; a discontinued unit flagged on every home using it. Measures: share of live units inside the margin window, share of values with evidence, releases passing the gate first time (none tracked yet).
- **Read with care.** Costs use a market rate card (1 Oct 2026), not HomeLane's buying prices; delivery and fitting are assumed; usage is a labelled simulated book of 900 made-up projects.

## What it is

The SKU Creator prototype turns any catalogue item into a standard SKU: size, finishes, price, 2D and 3D, cut list and drilling, with evidence for every value and maker-checker approval. SpaceCraft's and Homebook's catalogue comes from it as numbered releases.

- **Make SKUs**: by chatting with Claude over drawings, photos, spec sheets or a link (Create), from 4,664 library modules, or by form. One code per family; sizes in 5 mm steps.
- **Cost and price**: cost from the unit's own cut list, delivered and fitted; one price rule (cost times a markup by class) holding each class's margin at its deepest discount; the price policy (discount bands, offer, design fee); price lists by city and date.
- **Check**: 30 standards and 67 rules (28 Oct 2026), must-haves and good-to-haves, versioned, with SpaceCraft's space, kitchen and material rules on the same register; then a Category checker approves. PD's approval policy (all rules off) and a risk-graded pre-review.
- **Release**: the live catalogue to SpaceCraft and Homebook, by hand, only when the Protos release gate is green; reasons, change records and rollback.
- **Control the catalogue**: what each SKU is made of and where each input is used; close or discontinue one or many, each through its impact check; finishes, styles, the finish library and an image library of 898 pictures.
- **Show it**: an internal storefront with offer prices and why each unit costs what it does; a look-only copy for colleagues; Catalogue Next on what to build next.

## Who uses it

- **Maker** (anyone; PD today): creates or changes SKUs and sends them for check.
- **Category checker** (the Category team; PD is the only approver today): approves, sends back, confirms estimated sizes, makes switches and releases.
- **PD as price owner**: owns list prices, the margin policy, the price policy and the approval policy.
- **Designers, through SpaceCraft**: design on the live catalogue; told when a unit they used is discontinued.
- **Homebook (operations and finance)**: takes each home's margin unit by unit from exported costs.
- **Colleagues**: browse the look-only catalogue behind SpaceCraft's sign-in.

## How it fits

- Reads: the Nucleus export, the Core Finish Sheet, HomeLane Store pages, Timeline's seed quotes, SpaceCraft's saved homes.
- Writes: SpaceCraft v3's catalogue (v4 links it), Homebook's catalogue, asks on Homebook sandbox homes (:5280).
- Feeds: the storefront, look-only on SpaceCraft's live address, AICore (read-only).
- Successor: SKU Creator V2 (separate folder) never touches v1; it reads v1 only on a copy.

## Where it stands

171 built, 15 partial, 9 planned, 3 dropped. 246 named tests in 39 files run without Claude; 2 agent evals (Create, Ask) run live under a $1 cap each; the release gate runs its `sku`, `rules` and `candidate` checks before any release (release 62 on 7 Nov 2026). Biggest open risk: prices rest on market rates and assumed delivery and fitting, and many re-priced versions still wait for a person's check.

## Read more

- [PRD](PRD.md), [data model](ER.md), [tests](TESTS.md), [agent evals](EVALS.md), [changelog](CHANGELOG.md)
- [SPEC.html](../../SPEC.html), [README](../../README.md), [earlier PRD](../prd-catalogue-creator.md), [SKU schema](../sku-schema.md)
- [SKU Creator V2 README](../../../SKU%20Creator%20V2/README.md)
