# Who sees what in V2

*PD's prototype, on his Mac. It is not a HomeLane system or a HomeLane document. Written 8 Nov 2026 from PD's ask: "based on the role type, it becomes easy to see, track, filter, and visualise data ... What does a procurement person see? ... a category person ... core design ... D2M ... the pricing team ... a general viewer?"*

**Each team lands on its own Home and sees its own sections first: the numbers it looks after, what waits for it, and the screens it works in. Everyone gets the Catalogue: one Amazon-like place to find what HomeLane offers by department, group and family.** "Its own sections first" is the measure this document comes back to.

Terms used below:
- **A section** is a set of screens for one kind of work: Catalogue, Items and families, Design and factory, Buying, Pricing, Decide and track, Admin.
- **Whose prices** is a brand and a city in the top bar, for every role (9 Nov 2026): the Catalogue, Items and the Configurator show HomeLane's or DesignCafe's prices in that city and say so. Teams keep the Bengaluru price; Pricing sets every other price on Cities and brands as a percentage at four levels (every brand everywhere, a brand, a city, a brand in a city), each down to a room, a category or a SKU.
- **New** is the price version being made: every cost, policy and rule change goes into it, is checked for what it moves, and is published by an approver.
- **A change set** is one change over many items (a finish added, an accessory replaced, items closed), checked item by item and approved once.
- **The hierarchy** is department, group, family, item: Kitchen, then floor-standing handle-line units, then B2S, then B2S at 800 mm; or Curtains and blinds, then curtains, then one curtain fabric, then that fabric in one colour.

---

## How it is built

- **Situation.** V2 had 20 screens in one flat list, the same for everyone, with the catalogue's 33,000 items as one long table.
- **Complication.** Five teams work on the catalogue, each on a small part of it, and most people in the organisation only need to find what is offered.
- **Question.** How does each team see its own work first, without losing anything it may need?
- **Answer.**
  - The screens are grouped in sections by the work they are for (`packages/web/src/workspace.ts`).
  - Each role has its sections in its own order, and everything else it may see is folded under Everything else.
  - Each role lands on its Home.
  - What a role may see and do is still its capabilities, checked by the server, and kept on Admin.
  - An admin can see V2 as any role (from the name at the top right), to check what that team sees.

---

## The roles

| Role | Lands on | Its sections, in order | What its Home leads with | How it changes things |
|---|---|---|---|---|
| Procurement | Home | Buying, Items and families, Catalogue, Decide and track | Accessories in use and those with no rate; costs still assumed; the store's prices that moved; New | A cost or a buying price goes into New (Costs); SAP's prices come in by rule (`npm run sap:propose`); a new board or hardware part is a master request; every one published by an approver |
| Category | Home | Items and families, Catalogue, Decide and track | Items live and open to designs, closed and withdrawn; items with no price; change sets and proposals waiting; accessories in use | Every change is a change set: a finish offered, an accessory removed or replaced, items closed or withdrawn, sizes in steps; each checked item by item and passed by an approver |
| Core design | Home | Design and factory, Items and families, Catalogue | New modules waiting for check-in, checked in and sent back; must-have rules broken in the newest sweep | Checks in a new module or sends it back with a reason; asks the Checker for a review; looks at it on the canvas |
| D2M | Home | Design and factory, Items and families, Buying, Catalogue | Items with no SAP mapping; must-have rules broken; check-ins waiting; modules and traded items live | Sizes and steps as a change set; SAP fields as a mapping an approver passes; drawings, cut lists and bills of materials read at any setting |
| Pricing | Home | Pricing, Decide and track, Catalogue | New and its check; items under the margin floor; the gross margin across projects; items with no price | Markups, bands, the offer, the design fee, HDS lines, and each brand's list in each city (the Cities and brands sheet) all go into New; Versions shows every price that moves and every item under the floor; then it is published, and undone from Activity if need be |
| Approver | Home | Decide and track, then every other | What waits for their yes | Approves or refuses what others made, never their own |
| Viewer | Home, then the Catalogue | Catalogue | The catalogue | Nothing: asks Ask V2 |
| Admin | Home | Every section | Everything | People and roles on Admin; sees V2 as any role |

What each role may do by default is on Admin, where it can be changed. The defaults:
- **Procurement:** sees costs and factory outputs; changes costs in New, masters and SAP mappings; runs checks.
- **Category:** sees costs; drafts items and change sets; changes and retires masters; runs checks and agents.
- **D2M:** sees factory outputs; drafts items; proposes SAP mappings; runs checks.
- **Pricing:** sees costs and activity; changes costs, policy and rules in New, and publishes New. Four eyes still holds where the store holds it.

---

## The Catalogue

- **For anyone in the organisation, with no costs and nothing closed.**
- **Home:** search with suggestions and the departments.
- **A department:** its groups.
- **A group:** its families as cards (picture, size range, "from" price, how many sizes or variants), with filters down the side (source, brand, price, width, finish, product) and sorting.
- **A family:** its pictures or 3D, its sizes, finishes and every variant, its group's other families, and for a module the Configurator and the Drawings.
- **Departments are data:** `data/catalogue/departments.json` says which categories each takes, so they change without a code change.

## Groups and families in the Items screen

- The groups run down the side: each top category, and its groups once opened, with counts.
- **Items** shows every item.
- **Families** shows one row per family: a module is its own family; a store item sits with its store family's variants, its price shown from lowest to highest. A family opens to its items, and picking it picks every item in it for a change set.

---

## Open

- **D2M.** Read as the team that keeps the parametric and traded catalogue as it is made and bought. PD to confirm what D2M should own.
- **Who is in each team.** People are put in a role on Admin. Nobody has been put in the new roles yet.
- **Pricing publishing its own New.** It holds `prices.publish`. Whether a second person must publish what pricing changed is the approval policy's call, PD's to set.
