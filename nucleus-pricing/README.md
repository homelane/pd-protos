# Nucleus Pricing Alterego

What Nucleus's pricing data holds, laid out simply (PD, 27 Nov 2026: "lay it out in a separate local dashboard, just
whatever data or details on pricing that we have, as cleanly, as simply, as clearly as possible"). HomeLane's pricing
dump and, beside it since 30 Nov 2026, DesignCafe's price export.

**HomeLane's and DesignCafe's costs and markups. This Mac only:** 127.0.0.1:5287, never deployed, no container,
`.data/` never in git. DesignCafe's files and their zip are kept out of git and every container image too
(`/DC[ _]Nucleus*` in Protos' `.gitignore` and `.dockerignore`).

## Run it

```
npm run snapshot    # reads both brands once (about 30 s) into .data/pricing.json
npm start           # http://127.0.0.1:5287
npm test
```

`npm run snapshot` needs `python3` with `openpyxl` for DesignCafe's workbooks (installed for PD's user on this Mac).

## What it shows

A switch in the bar picks the brand; every tab works for both.

- **Overview:** HomeLane: the price versions, the current one, cities and brands priced; what the data says; the median
  markup over time (the middle 80% shaded); which input prices have moved since first priced. DesignCafe: what its
  export holds and says, its inputs against the same Nucleus items at HomeLane, and the few markup values it uses.
- **Input prices:** boards, finishes, hardware, handles, glass, edge band, legs and sub-designs. Each item's price now;
  for HomeLane its change from the last version, from a year ago and since first priced, with a line over every
  version; for DesignCafe whether it is switched off in Nucleus. Where the other brand prices the same Nucleus item,
  its price is beside it ("Only items … prices too" lists just those). Click a row for its price in every version (and
  the customer price for hardware, the processing price for HomeLane's boards).
- **Markups:** a markup is a multiplier on cost (selling price before discounts and tax = cost x markup). The current
  version's markups by city, product and module, with what else the markup tables hold.
- **Price versions:** every version with its dates, cities, median markup, placeholder markups and input changes. For
  DesignCafe: its one export, then what each of its files held, what it became, and every sheet or column that could
  not be placed.
- **Side by side:** HomeLane's current version beside DesignCafe's export: versions, cities, items, modules and markup
  figures; the median markup in each city; the same input items in both, at the same price or not.

## How it counts

- **Price version:** a full set of input prices and markups (`priceversions`). Several in HomeLane's dump; the current one is marked
  Latest.
- **DesignCafe's export:** its files carry no price version, so it stands as one version, as of the newest file's date
  (30 Nov 2026), and nothing for DesignCafe shows a change over time. Its brands are the suffixes of its categories
  (-DC, -QP).
- **Placeholder markups:** below 1x or above 10x (placeholder values). They are counted apart and left out of every
  median and range, for both brands (`src/shape.mjs`). DesignCafe's export has none.
- **A change** compares an item's base price with the version before, a year before, or the first version it was priced in.
- **The same item in both brands:** Nucleus's ids are shared (DesignCafe's CID is the room, SCID the product, ModuleID the
  module, and its input ids are the config's), so an id priced by both is the same item. Comparisons use HomeLane's
  current version and leave token placeholder prices out of medians.

## Where its data comes from

- HomeLane: `../Nucleus Pricing Database Dump/` (a MySQL dump of the pricing database, not included),
  read-only (`NP_DUMP` to point elsewhere).
- DesignCafe: `../DC_Nucleus Price dump/` (Excel files, not included; `NP_DC` to point elsewhere). Read-only by
  `src/dc_read.py` with openpyxl (cell values only), run from this project as `python3 -I`, never from the folder;
  `src/designcafe.mjs` finds every column by its header, puts the sheets into HomeLane's shape and accounts for every
  column. A sheet missing a column it needs stops the snapshot, naming the file.
- The names behind both brands' ids: the Nucleus config dump as SKU Creator V2 staged it,
  `../SKU Creator V2/.data/nucleus/preprod-2026-11-06/staging.sqlite`, read-only, never a login or credential table
  (`NP_STAGE`). Where that config (6 Nov 2026) lacks a DesignCafe id, the workbook's own name stands in.
- `.data/pricing.json` keeps HomeLane at its top, as Catalogue Consolidation reads it, and DesignCafe under `designcafe`.

## DesignCafe: what each file became

| File | Became |
| --- | --- |
| Core Material Prices | Input prices: boards |
| Family Variant Prices | Input prices: finishes (FTSID and FTSSID, as HomeLane's) |
| Hardware Prices | Input prices: hardware, with the customer price |
| Handle Prices, Glass Prices, Edgeband Prices, Leg Prices, SubDesign Prices | Input prices: handles, glass, edge band, legs, sub-designs |
| Family Variant Markups | Markups: modules, by city, product and module  |
| Core Material Markups | Markups: boards also checked against the module markups |
| Wardrobe Internal Set Markups | Markups: wardrobe internal sets |
| City Markups | Markups: cities |
| Families Variants and Shades (13 Feb 2026) | Not placed (below) |

Each file's "Enabled" columns mark an item switched off in Nucleus. The descriptive columns (make, ref code, colour,
thickness, category, module, verticality, construction type, line and the like) are each item's or module's own
description, which the config dump also holds; the names shown are the config's.

**Not placed:** an unlabelled last column of the boards file (possibly a processing price, unconfirmed), and a dated
listing of finish families, variants and shades (not prices; the staged config is newer). Items newer than the staged
config are named from the workbook. Figures are left out of this public copy.
