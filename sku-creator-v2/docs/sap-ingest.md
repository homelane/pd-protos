# Taking SAP into V2

*PD's prototype, on his Mac. It is not a HomeLane system or a HomeLane document. Started 8 Nov 2026 from PD's brief
("SAP is the procurement input ... we need to have a pipeline from where we can update the master list from SAP"). How
it is built: `packages/sap`, `sap/scripts`; its place in the brief: [catalogue-management.md](catalogue-management.md).*

**SAP in means SAP's buying prices and codes reach V2 by rule, the same way Nucleus's dumps do: staged, decided, matched,
proposed, never typed in.** "By rule, never typed in" is the measure this document comes back to.

Terms used below:
- **An extract** is what SAP exports: one file a table, as text (CSV, or tab-separated as SAP's own downloads write it). An Excel export is saved as CSV first.
- **A cost row** is one of V2's costs: a board by its material and thickness, an edge band, a hinge, a runner, and so on. A module's margin is its price against the sum of its cost rows.
- **The crosswalk** says which cost row each SAP material prices. Many materials price one row (a board in every shade).

---

## Why this way

- **Situation.** V2 prices every module by Nucleus's bill, and works out its margin from about 100 cost rows. Those came from a market card and HomeLane's Bay One costing sheet of Feb 2026, typed in once.
- **Complication.** SAP holds what HomeLane actually pays, material by material, and it moves. Typing it in again each time is the 2-day effort the brief wants gone.
- **Question.** Can SAP's own export keep V2's costs right without anyone typing a number?
- **Answer.** Yes, with the same shape as the Nucleus ingest:
  - the extract staged as it is;
  - every error in it decided by a named rule;
  - each material matched to the cost row it prices;
  - the prices proposed into New, where an approver publishes them;
  - each extract compared with the last, so each run proposes only what changed.

---

## The stages

| Stage | What it does | Run | Built |
|---|---|---|---|
| S0 Stage | Every file of an extract into a read-only staging store: each file known by its fields (SAP's own names, MATNR, or the words its screens print, "Material"); bank, tax and identity columns never loaded; the same extract twice gives the same store | `npm run sap:stage -- --drop <folder> --as-of <date>` | 8 Nov |
| S1 Rules | Every row decided by a rule (the table below): one buying price for each live material, in rupees, for one base unit, at Bangalore's modular factories | `npm run sap:plan` | 8 Nov |
| S2 Crosswalk | Each material matched to a cost row: by a code a person agreed (`data/sap/crosswalk.json`), by Nucleus's own SAP code for a part, or by its name, which is a proposal until a person agrees (`npm run sap:agree -- --by "<name>"`) | `npm run sap:plan` | 8 Nov |
| S3 Prices | Each cost row SAP prices, in the row's own unit (a sheet over its area, a 3 m length over 3 m), the median of its materials (a kit, such as a minifix, the sum of its parts), against Latest; into New as one change | `npm run sap:propose` (a copy; `--real` for V2's own) | 8 Nov |
| S4 Watch | An extract against the last: materials added, gone, deleted or blocked; prices moved | `npm run sap:watch` | 8 Nov |
| S5 Codes | SAP's code on each V2 item and part: a module made here (FERT) or a traded good (HAWA) matched to its V2 item, its SAP fields (HSN, unit) into its ERP mapping | | Next |
| S6 Cities | Prices at other plants as the cities' price lists, by the same rule that made Nucleus's city factors; DC Factory's plant is never read as a city | | Next |
| S7 Traded goods | SAP's buying prices for the HomeLane Store's items, in place of the HDS assumption (decision 24) | | Next |

---

## The rules

| Rule | Decides |
|---|---|
| sap.private | A column named like a bank detail, a tax or identity number or a secret is never loaded |
| sap.code.blank | A row with no material number is left out |
| sap.code.form | A code naming several materials is kept as written; the crosswalk reads each code in it |
| sap.code.dup | A material twice: the row at a reference plant wins, else the first |
| sap.deleted, sap.blocked | Flagged for deletion, or a material status set: not live, no price taken |
| sap.kind | ROH and HALB are parts (priced into V2's costs); FERT a module made here; HAWA a traded good; anything else kept, not priced |
| sap.unit | SAP's unit read as V2's (EA, NOS and NO(S) a piece; M and MTR a metre; SFT a sq ft; SET(S) a set) |
| sap.price.zero, sap.price.currency | No price at 0 or less; a price in another currency listed, not converted; no currency read as rupees, said so |
| sap.price.validity | An info record not valid on the extract's date is not used |
| sap.price.plant | Only prices at Bangalore's modular factories (MA Interiors and Avayukta) cost V2; where both price a material, the lower, said so; other plants' are kept for the cities |
| sap.price.custom | A price at DC Factory's plant (custom work for all India) never costs a modular part and is never read as a city's; it is kept for custom work |
| sap.price.per | A price per 100 or per its order unit converted to one base unit by the material's own units, else listed |
| sap.price.basis | Which price: the moving average where SAP has one, else the info record, else the standard price |
| sap.price.vendors | Of several valid info records, the lowest |
| sap.cost.unit | A price whose unit can't be made the cost row's is listed (a set of runners is their pair; a kit's part is one of the set) |
| sap.cost.median, sap.cost.kit | A cost row is the median of its materials, an outlier more than 25% off listed; a kit is the sum of its parts |

A fixing is never matched to its part by its name: a handle-fixing screw is not a handle, a skirting clip is not a skirting.

---

## The first trial: HomeLane's own price list as SAP would export it

No SAP extract is on this Mac yet. HomeLane's Bay One costing sheet (Feb 2026) holds 86 raw materials with their SAP RM
codes and buying prices, so it was written with SAP's headers (`npm run sap:bayone`) and run through every stage. It is
not an SAP extract: no plant, vendor or validity, and some codes are descriptions.

- **Staged and decided:** 86 materials, all live parts, one price each. 10 rows carry a description where a code should be (sap.code.form).
- **Matched:** 1 by an agreed code (the 0.8 mm edge band, seeded from the sheet's own like-for-like line), 21 more by their names, as proposals.
- **Priced:** 14 cost rows. 13 equal Latest's to the paisa: the thin edge band, and, once their names are agreed, the thick edge band (the median of the same 3 bands V2's row was made from), dowel, shelf support, leg, handle, skirting, both Gola profiles, hanging rail, mirror, drawer runner (the median of 3; the push-to-open runner, 70% off the median, listed) and minifix (the sum of its cam, dowel and socket).
- **The one that differs shows why a name match waits for a person:** SAP's only hinge here is a 155° wide-angle clip-on hinge. V2's hinge row is a standard soft-close hinge, at a different price. Its name says hinge, but it is not the same hinge, so nobody should agree that match.
- **Proposed:** nothing, since nothing agreed moved. That is the right answer for the sheet V2's costs were made from.
- **Matched to nothing:** 64 parts, mostly prelam HDF boards and other cores V2 has no cost row for, screws, connectors and brackets, Avantech drawer systems (V2 costs a pair of runners, not a drawer system), a 0.8 x 30 mm band. They are listed in the plan's materials.csv.

---

## The factories

PD named them on 8 Nov 2026. They are kept in `data/sap/config.json`, each with a slot for its SAP plant code:

| Factory | City | Makes | In V2's SAP rules |
|---|---|---|---|
| MA Interiors | Bengaluru | Modular | A reference plant: its prices are Bangalore's costs. OrderWise names it New MA Interiors, engaged on a leased line, as primary and shutter factory |
| Avayukta | Bengaluru | Modular | A reference plant |
| DC Factory | All India | All custom work | Kept apart: its prices never cost a modular part and are never a city's |

- **Until the codes come,** a price with no plant is read as Bangalore's, and the plan says so on every row.
- **Once each factory's `sap_plant` is filled in** from SAP, the reference plants follow without a code change.

## What we need from HomeLane

An extract from SAP, then the same again on a schedule. Most likely these tables, as files; the exact ones are for
SAP's owners to say:
- **Material master** (MARA, MAKT, MARC): material number, description, type, group, base unit, deletion flag, material status, plant, HSN (control code).
- **Purchasing info records** (EINA, EINE, or the condition records behind them): material, vendor, plant, net price, price unit, order price unit, currency, valid from and to.
- **Valuation** (MBEW): material, plant, price control, moving average price, standard price, price unit.
- **Units of measure** (MARM): material, alternative unit, numerator, denominator (a sheet in sq ft, a box in pieces).
- **Vendors** (LFA1): vendor number and name only. No bank details: the stage drops them anyway.
- **The plant codes** of MA Interiors, Avayukta and DC Factory (from T001W, or as SAP's owners say them).

---

## PD's decisions (open)

1. **The reference plants:** Bangalore's are MA Interiors and Avayukta (PD, 8 Nov 2026); their SAP codes are still needed. Open: where both price a material, which price is Bangalore's cost. The default is the lower; the other choices are the higher, an average weighted by what each buys, or the factory that makes the module.
2. **Which price is the cost:** the moving average (what HomeLane paid, as stock is valued), the info record (what it pays now), or the standard price. The default is moving average, then info record, then standard.
3. **Several vendors:** the lowest valid info record (the default), the most recent, or a source list's fixed vendor.
4. **Who agrees name matches:** the Category or procurement team, with `npm run sap:agree -- --by "<name>"`. 21 are waiting from the trial (the wide-angle hinge should not be agreed).
5. **The cost rows V2 lacks:** prelam HDF and other cores, drawer systems, wide-angle hinges, a hinge priced as a set. Each needs a cost row, or a rule saying how its SAP unit maps.
