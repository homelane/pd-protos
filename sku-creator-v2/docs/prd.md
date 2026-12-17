# SKU Creator V2: product requirements, as built

*PD's prototype, on his Mac. It is not a HomeLane system or a HomeLane document. As built on 8 Nov 2026. The original
spec is [v2-catalogue-and-pricing.md](v2-catalogue-and-pricing.md); how it is built is [technical.md](technical.md);
the data model is the SKU Creator V2 tab of the Protos ER page (`npm run er` in Protos, then `ER.html`).*

**V2 is one catalogue, run by people and agents together, priced by one engine, so that a new item can go live in 5
minutes and no wrong price reaches a quote.** "5 minutes to live" is the measure this document comes back to.

Terms used below:
- **Nucleus** is HomeLane's modular catalogue and pricing system. V2 reads its database dumps.
- **The HomeLane Store** (homelanestore.com, on Magento) holds the non-modular catalogue: furniture, decor, appliances and so on.
- **Valence** is HomeLane's master for traded goods. V2 does not read it yet.
- **SpaceCraft** is the design canvas. It prices every design on the catalogue it is given.
- **New and Latest.** A price version is a set of cost and policy rows. Latest is what everything prices on; New is the one being changed. Publishing New makes it Latest.
- **A proposal** is a draft item version waiting for a person. **A change set** is one change over many items, checked and approved once.

---

## Why V2

- **Situation.** HomeLane's catalogue sits in 3 systems: Nucleus for modular, Valence for traded goods, the Asset Platform for 3D models. SKU Creator v1 brought both kinds of item into one catalogue and sends SpaceCraft numbered releases.
- **Complication.** In v1 a price is frozen per SKU version, so a cost change means re-versioning SKUs (148 for the margin floor, 106 for the load rules). Measured on a copy, a v1 release waits about 10 hours and then a 15 to 22 minute gate. In Nucleus a person types every rate and markup, and nothing checks a price against the margin floor.
- **Question.** Can one catalogue take a new item live in 5 minutes, price every configuration from its cost and margin, and keep a wrong price from reaching a quote?
- **Answer.** Yes, on this Mac, for the whole HomeLane catalogue:
  - every item is a versioned definition, priced on request from cost and policy rows held in price versions;
  - people and agents propose, a person approves, and publishing tells SpaceCraft through a feed in seconds;
  - Nucleus's modules and the HomeLane Store's items are in it: 33,084 live items on price version `pv-2026-11-07-2`.

---

## Who uses it and what each needs

Each person signs in by name and holds one role. The server checks the role on every read of costs and every write, so
a Viewer is never sent a cost.

| Who | What they need | What V2 gives them today |
|---|---|---|
| **Admin** (PD) | Set up people and roles; act on anything | The Admin screen: people, roles as sets of capabilities, held to categories if set. No passcode yet (PD's to set) |
| **Approver** | Approve or refuse what others made, with the evidence | Approvals: proposals, change sets and master requests, each with its check, risk grade and evidence. Four eyes: nobody approves their own |
| **Creator** | Make and change items, masters, costs and rules | Items, Configurator, Masters, Costs, Policy, Rules screens; changes over many items as change sets; agents that draft |
| **Core design** | Check a new module in before it reaches an approver | A check-in step on every new module, with send back and a reason |
| **Viewer** | Find an item, see its options and its price, never a cost | Items, Configurator, Drawings and the Module Platform, with costs and margins left out. The role holds no capability: it reads the catalogue only |
| **Anyone at HomeLane** | See what can be sold today | The Module Platform: every open live item, with its photo or drawn model, no costs |
| **SpaceCraft designers** | Design on V2's catalogue and prices | SpaceCraft v3's Catalogue menu: V1 or V2 |
| **Agents** | Do the repetitive drafting and checking | They act under their own names, through the same functions as the screens, and only propose |

Every role, Viewer included, can ask V2 a question in plain words (Ask V2, beside every screen). The answer comes from
V2's own data, read as that person's role sees it.

---

## What V2 does

Status: **Built** works end to end on V2's own store. **Partial** works, with a named gap. **Not yet** is planned.

### 1. The catalogue of items

- **Built.** An item version is the whole definition of a SKU (size ranges, material slots, parameters, hardware, its generator) as one JSON record, content-hashed. A cost change never makes a new item version.
- **Built.** One live version per SKU, and the price version it joined on.
- **Built.** Families: twins found by the system and folded by a person; one code per family.
- **Built.** Nucleus's modules built from their own panel rows (carcass, back, shelves, frames), drawn at the thicknesses Nucleus cuts them from.
- **Built.** The HomeLane Store's items as 31,104 SKUs in 78 V2 categories, each decision a rule.
- **Partial.** 1,729 items have no photo and no drawn model; they are listed (`/api/pictures/missing.csv`).

### 2. Pricing

- **Built.** One engine works out an item's quantities for a size once (board area by slot, edge length, hardware, services), then multiplies by the price version's rates. It priced Nucleus's B1S sample to the paisa.
- **Built.** Price versions: costs and policy are rows that are never edited; a change writes a new row in New. A laminate change makes a new version in under 2 seconds with no SKU re-versioned.
- **Built.** Every price from HomeLane's own catalogue: modular by Nucleus's bill from the dump, with no fallback; everything else at the HomeLane Store's Bangalore selling price.
- **Built.** The margin floor checked on every version. Costs show only as a margin.
- **Built.** Price lists: every other price as a multiplier on the base, by city or brand, by category or SKU, the narrowest winning, and never under the margin floor.
- **Partial.** The other 32 cities' factors are worked out (67% within 1%) but not live; Bengaluru only.
- **Partial.** A store item's cost is assumed from its HDS line's margin until Valence gives buying prices (decision 24).
- **Partial.** Nucleus has no price for some choices (a knob handle, some glass). V2 doesn't offer them on new items.

### 3. Changes and approval

- **Built.** Every change is a proposal: checked against the whole rulebook at once, graded by risk, approved by a person, published.
- **Built.** Change sets: a finish offered or stopped, a default shade, a size range, a shade retired with its replacement, over many items, checked item by item and approved once.
- **Built.** No worse than today: an item that fails today goes live when the change makes it no worse.
- **Built.** Undo from Activity for every change, including a whole change set.
- **Built.** The approval policy: 7 rules that would let low-risk checked work through. All start off; switching one on is PD's.

### 4. Masters, finishes and shades

- **Built.** Board materials, finishes, shades (with their look in 3D) and hardware makes, each versioned with a current pointer.
- **Built.** A vendor's shade card read into new shades as one change set.
- **Built.** Finishes offered by rule (the Finishes tab of Rules, which was the Offers screen until 10 Nov 2026), kept in the price version and checked before publishing. Each rule is a must-have (a finish it adds that can't be priced stops the publish) or a good-to-have (only a warning).

### 5. Agents

- **Built.** The Engineer and the Librarian draft new items from HomeLane's drawings and sheets; the Checker grades each draft at once and sweeps the catalogue; the Buyer puts costs into New and the ERP mapper proposes SAP fields; the Offers agent proposes finish rules by conversation; Create makes a module by asking Claude, from the dump only.
- **Built.** Agents never approve, publish or undo: the store refuses.
- **Built.** Spend is recorded per call and capped: $2 a run, $10 a day, $20 in all, on V2's own key.
- **Partial.** Phase 5's exit test has run with scripted agents only; the run on Claude has not been made.
- **Built.** Ask V2: anyone signed in asks in plain words beside any screen (items by size, finish and price, a price at a setting, what is waiting, what changed, project profit). It reads as the person asking, so a Viewer is never sent a cost, and it writes nothing. For a role that drafts items, a change over many items comes back as a change set to make with one press.
- **Partial.** The other agents (Engineer, Librarian, Buyer, ERP mapper) are started from the Agents screen by a form; they are not yet in the conversation.

### 6. From the item to the factory

- **Built.** The Configurator: every option the dump allows, why each is or isn't offered, the bill part by part, kept as a link.
- **Built.** Drawings: 3D with every drilled hole, elevations, a section, the plan, each panel's drill sheet, the cut list and bill of materials as Nucleus cuts the module, with SAP codes; DXF and CSVs.

### 7. Consumers

- **Built.** SpaceCraft v3 prices on V2 when its Catalogue menu says V2: V2's units priced by its engine, a new item in SpaceCraft's palette about 4 seconds after its approval, each new family placed where the canvas unit most like it stands.
- **Built.** Project profit: each design SpaceCraft prices through V2 sends its lines; V2 keeps its revenue, cost and margin on the Projects screen, with the gross margin across projects as delivered, as things are, and as expected with a cancellation model labelled assumed (decision 25).
- **Built.** The Module Platform and Analytics.
- **Partial.** The HomeLane Store's 31,000 items are in V2 but not in SpaceCraft: they need the catalogue served in parts, not in one file.

### 8. Running it

- **Built.** Postgres 17 from V2's own folder; `npm start` runs it as a service, restarted on a fault, with a backup a day.
- **Built.** Every screen loads in 0.1 to 0.2 seconds at 33,000 items.
- **Built.** Only this Mac answers; writes from other sites are refused; faults are logged, not shown.
- **Partial.** Admin has no passcode.

---

## What we built at each pass

Each pass ended with a test on V2's store or a copy of it. The detail is in SPEC.html's build log.

| When | Pass | What it delivered | How we knew it worked |
|---|---|---|---|
| 4 Nov | Own folder, phase 0 | V2 separate from v1, which it never touches; v1 measured on a copy | v1's engine builds a size in 0.025 ms; a release waits about 10 hours, then a 15 to 22 minute gate |
| 4 Nov | Phase 1: the engine | One TypeScript engine for every price, model and cut list | Nucleus's B1S sample to the paisa; all 931 live v1 SKUs priced as v1's rule does |
| 4 Nov | Phase 2: the price version | V2's own store; HomeLane's costs as Latest | 202 prices moved; a laminate change made a new version in under 2 seconds |
| 4 Nov | Phase 3: publish and the feed | An item checked, approved and published on its own, with one event | In SpaceCraft's palette 4.1 seconds after approval, at V2's price |
| 4 Nov | Phase 4: the screens | A screen for every layer, and undo | A person changed all 7 layers and undid each from Activity |
| 4-5 Nov | Phases 5 and 6: agents and the factory | Engineer, Librarian, Checker, Buyer, ERP mapper; rules' numbers as rows; twins folded; cut list, DXF, SAP lines | 10 real cases from draft to SpaceCraft; continuous testing over every phase |
| 5 Nov | Roles and people | Sign-in by name, roles as capabilities, four eyes | A Viewer is sent no cost; a creator's master change waits on Approvals |
| 5-6 Nov | Finishes by rule | The Offers screen and the Offers agent on Claude | "No glass on kitchen shutters": 51 items stopped offering glass, published as `pv-2026-11-05-1` |
| 6 Nov | Change sets, no worse, shade cards, approval policy | Bulk change, retire with replacement, vendor cards, 7 policy rules (off) | HL Luxe's card gave 33 new shades; Chalk Board retired, 4 of 5 items no worse |
| 6-7 Nov | Nucleus into V2, stages N0 to N11, on a copy | 29 rules deciding every error in the dumps; masters, base prices, families, constructions, Nucleus's pricing layer, SAP codes | Nucleus's own bill rebuilt to the paisa on its B1S sample; 1,956 of 2,003 library items priced by Nucleus's bill |
| 7 Nov | Nucleus on V2's own store | Backed up first, then the same order as the copy | New's check passed (2,431 items, none loses its price); `pv-2026-11-07-1` Latest |
| 7 Nov | Configurator, Drawings, Create, Module Platform, Analytics | What a designer, the factory and anyone at HomeLane need from an item | 16,924 of 19,630 Nucleus panels agree with its bill in size and thickness |
| 7 Nov | New families on SpaceCraft's canvas; V2 followed fully | Each new family takes the place of the canvas unit most like it; units V2 closed go in no fresh design | 1,445 of 1,724 placed; 16 first designs checked headless |
| 7 Nov | The HomeLane Store into V2 | Its public catalogue as 31,204 SKUs, prices first, then items as 126 change sets | 30,653 of 30,654 pass; 33,084 live items on `pv-2026-11-07-2` |
| 7 Nov | Postgres and scale | Postgres 17; caches; incremental snapshots stored as differences | One item configured in 7 to 12 ms (607 ms before); every item listed in 70 ms |
| 7 Nov | Price lists, project profit, pictures | Lists as multipliers; profit per project with cancellations; store photos copied in | 9,899 photos in V2's own media; profit shown only to roles that see costs |
| 8 Nov | Ready to run as HomeLane's engine | Speed, a supervised service, daily backups, security, the tests on a live clone | Every screen 0.1 to 0.2 seconds; continuous round green (10 passed, 2 skipped) |
| 8 Nov | SpaceCraft picks V1 or V2 from a menu | The Catalogue menu in SpaceCraft v3 | A saved home opens on V2 with all its units and pieces |
| 8 Nov | Ask V2, for every role | Questions in plain words beside every screen; change sets proposed in conversation for those who draft | 78 Gola units found and priced at 900 mm; a Viewer's tools never read a cost; 138 tests pass |

---

## Where it stands

| Measure | Today |
|---|---|
| Live items | 33,084: 31,104 from the HomeLane Store, the rest Nucleus's modules and V2's families |
| Latest price version | `pv-2026-11-07-2` |
| A new item to SpaceCraft | about 4 seconds from approval |
| One item configured and priced | 7 to 12 ms |
| Every screen | 0.1 to 0.2 seconds |
| A backup | 14 seconds, 323,454 rows, restored exactly |
| Claude spend, all agents | $3.38 of the $20 cap (Ask's first 2 real questions: $0.22) |

---

## Decisions PD has taken

The full list, with each one's reasoning, is in [nucleus-ingest.md](nucleus-ingest.md) (decisions 1 to 25). The ones
that shape the product most:
- Every price comes from HomeLane's own catalogue: modular from the Nucleus dump alone, everything else at the HomeLane Store's selling price; V2's own designs in neither are withdrawn.
- Nucleus's selling price wins over the margin floor; Bengaluru first; DesignCafe as a brand layer; HomeLane first; non-standard sizes as standard.
- Every error in the dumps is decided by a rule, never fixed by hand.
- Items V2 can't price are closed to new designs, each with its rule; shades in neither the dump nor the store are retired.
- SpaceCraft on V2 follows V2 fully (decision 23).
- A store item's cost stays assumed from its HDS line until Valence gives buying prices (decision 24); cancellations count by a labelled model (decision 25).
- The approval policy's rules all start off, and switching one on is PD's.

---

## Risks and challenges

- **Costs are partly assumed.** Store items' costs come from HDS margins, and the cancellation model's shares are assumptions. Profit numbers carry that label until Valence and HomeLane's real cancellations replace them.
- **Nucleus's data has gaps.** Some choices have no price, ended modules sit in the dump, and Nucleus prices some drawer runners at a ₹0.01 placeholder. V2 works round these by rule, but the fix belongs in Nucleus.
- **One city.** Prices are Bengaluru's; the other cities' factors are worked out but not live.
- **One Mac.** V2 runs on PD's Mac with daily backups on the same disk. Copying `.data/backups` elsewhere is still a manual step.
- **No Admin passcode.** Anyone at this Mac can act as Admin on the screens until PD sets one.

---

## What we do next

PD's brief of 8 Nov 2026 (catalogue management, from SAP in to machine files out) is mapped against what is built in
[catalogue-management.md](catalogue-management.md), with 3 corrections to make first. Before it:

1. **More of the agents in the conversation.** Drafting a new item (the Engineer and Librarian), a cost from a quote (the Buyer) and a fix for an item that fails its check, asked for in Ask and always returned as a proposal a person approves.
2. **Ask's spend.** It shares the agents' $20 cap; questions at scale need a budget of their own, which is PD's to set.
3. **The HomeLane Store's items in SpaceCraft**, with the catalogue served in parts.
4. **The other cities**, once PD agrees their factors.
5. **Valence's buying prices**, when Valence gives them, in place of the HDS assumption.

Open questions for PD:
- Who besides PD should have a role, and which?
- Should the approval policy's rules go on for low-risk work, and which first?
- When does SpaceCraft move from V1 to V2 by default?
