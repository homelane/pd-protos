# Lock the quotation; BOM and cut list; to Roster

**What this is:** once the quotation is ready, it is locked as a numbered version. From a locked version SpaceCraft makes the BOM and the cut list for the apartment, exports them for the factory, and sends the version to the customer's Roster home. Code: `js/lock.js` (lock, screens, Roster), `js/cutlist.js` (the BOM and cut list), `js/hl_grades.js` (`hlSpecOf`: each unit's boards and fronts by grade).

---

## 1. Lock the quotation

- **Lock quote** (top bar), or **Lock quotation** in the quotation. The plan must be final and the home designed.
- The version is kept with the home (its record in Homes done, `locks`): its number (v1, v2 …), when, the customer, the quote (list, payable, discount, GST, by category), the plan and the design as they stood, and a summary of the BOM.
- **While a version is locked nothing in the design changes.** Units and furniture can't be moved, nothing is added or deleted, finishes, grades and brands stay, and Design reveal, Fit to budget, Design chat and Edit plan say it is locked. Autosave pauses.
- **Importing a floor plan (Plan) waits too** (13 Oct 2026). Laying another plan clears the design, its options and its quotation versions. It is refused while a version is locked, and **Use the confirmed plan** asks first on a home with a design. Before this, importing the plan Ben-T-3020000002 was already on, into its open home, cleared its nine locked versions unasked. They came back from the journey save point.
- **The budget is part of the locked quote.** The quote's discount is solved to land on the budget in the panel, so the budget box is read-only while a version is locked, and holds the budget it was locked at.
- **Unlock** (in the BOM screen) makes the design editable again. The unlocked version stays on record as it was locked, and the next lock is the next version.
- A home reopened later is still locked if its design is the locked one, and it is priced at the lock's budget, not the customer's.
- **The budget is saved with the home and with each design option.** Reopening a home, or putting an option on the canvas, puts its budget back in the box, so each option is priced at its own budget (Option A at ₹12L, Option B at ₹20L).

## 2. The BOM and cut list

The **🔒 vN · BOM** button opens the screen for the locked version; earlier versions can be picked from it.

| Tab | What it shows |
|---|---|
| Summary | Units, panels, sheets (8 x 6 ft) and how many fewer than a plain nest, edge band, hardware pieces; what could be cut on fewer sheets; the sheets by board, thickness and shade (sheets, pieces, panel area, yield, grain kept, joined lengths); laminate; every unit with its SKU, size, board and fronts |
| Sheets | Every sheet drawn, numbered S1, S2 …, with the pieces on it labelled (hover for part and size), how full it is, grain hatched |
| Cut list | Every panel, unit by unit: label (e.g. `KIT-02-P05`), part, length, width, thickness, board, face, grain, edge band on each edge, quantity |
| Hardware | Each item and quantity, and the units it goes on |
| Bought out | Counter tops (sq ft), the hob, sink, chimney and fridge, glass shutters, skirting by room |

**Cut list CSV** (one row per part, for a panel saw optimiser: home, customer, version, room, unit, SKU, unit name, label, part, length, width, thickness, board, face, grain, edge L1 L2 W1 W2, qty) and **BOM CSV** (boards, laminate, edge band, hardware, bought out). **Print** prints all four tabs.

### How a unit becomes panels

Each unit's size is its SKU's (a loft or filler at its made-to width). Its boards are the grade it was quoted at, held to the material rules (kitchen base units and vanities at least BWR plywood): Pre-lam dry units in pre-laminated particle board, Standard in HDHMR, Premium and Signature in BWR plywood; wet units in BWR plywood (MR plywood at Pre-lam, raised to Standard by the rules). Its hardware is the list on its SKU (hinges, channels, handles, Gola profile, legs, minifix, dowels, shelf pins), plain hinges at Pre-lam.

The construction, from HomeLane's CIDs (homelane-catalogue-kb):

| | |
|---|---|
| Board | 18 mm for sides, tops, rippers, bottoms and shutters |
| Carcass depth | kitchen base and tall 560 mm; wall units 350 mm (open 330, Gola 310); others the SKU depth less the shutter |
| Back | 8 mm in a groove; none on sink and aqua units; an open unit's back 18 mm, (W-36) x (H-36), fitted from the front |
| Base units | on 100 mm PVC legs (4 a cabinet, 6 under a blind corner) with a 100 mm skirting; a bottom and two top rippers under the counter |
| Shelves | 18 mm, 20 mm back from the shutters; as many as the unit's shelf pins hold (four a shelf); tall units and wardrobes add two fixed shelves |
| Drawers | the fronts share the height; boxes with 18 mm sides, back and inner front, a 6 mm bottom in a groove, 13 mm a side for the telescopic channels |
| Corners | an L-corner unit is two boxes on a corner post, a shutter on each face; a blind corner has a blind panel and the shutter beside it |
| Lofts | a 100 mm frame with the shutters (H-100-2), no carcass; a filler from the shutter top to the ceiling (the Loft Top Filler SKU over each run of lofts once it is live, else one per loft) |
| Other | glass 4 mm in an aluminium frame (bought out); fillers with a 54 mm support; wall and TV panels as one panel; one wall bracket set (Atlas) a wall unit, three on an L corner |

**Sheets** (`js/cutopt.js`, an intelligence pack, built from Roster's file maker so the plan is made at the source):
- **Stock:** 8 x 6 ft (2440 x 1830 mm) only, the size HomeLane buys (PD, 12 Oct 2026), with a 4 mm kerf and a 10 mm trim.
- **One sheet, one board, one thickness, one shade.** Boards are faced before they are cut, so a sky blue shutter can't come out of a white sheet. Carcass panels go by board and liner, backs by the back board.
- **Grain:** a wood-grain front keeps its grain along the sheet and is never turned.
- **Long pieces:** a piece longer than a sheet is cut in lengths and joined, with 20 mm added for each joint.
- **The nest:** 13 are tried for each board and shade, and the fewest sheets (then the best yield) are kept. They are MaxRects at best short side, best area or bottom-left, each with four piece orders, plus a shelf nest.
- **Labels:** every piece in the cut list says which sheet it is cut from (S1, S2 …), and so does the CSV.
- **What could be cut on fewer sheets:**
  - one shade cut on two boards: all on the better board, when that saves a sheet (the factory weighs the price);
  - a sheet bought for a few pieces, or a last sheet under a quarter used: an offcut, or a slightly smaller part.
- **Laminate follows the sheets:** each sheet of fronts gets a decorative face and a balancing face; each carcass sheet of a board that doesn't come laminated gets a liner on both faces.
- **Roster:** `bom.version` carries the plan as `cutPlan` (stock, groups, sheets, layouts, advice), so Roster reads SpaceCraft's sheets instead of nesting again.

**Assumed where the CIDs are silent** (and said so on the screen): the carcass edge band (0.8 mm), the gap between kitchen shutters (2 mm, as the wardrobe CID), the kitchen drawer box board (as the Nova wardrobe), the ripper width (100 mm), laminate thicknesses.

## 3. To Roster

**Send to Roster** (in the BOM screen, or the right panel) sends the locked version to the customer's Roster home (its Roster ID: a project started from Roster, or a sample customer's test ID):

| Event | What it carries |
|---|---|
| `design.version` | the rooms and every unit (code, size, price, materials) |
| `quote.version` | the money as it was locked (list, payable, discount, GST: the lock's own; the split by category priced at the lock's budget), and the quote in Timeline's shape |
| `quote.used` | this quote is the one |
| `bom.version` | records (panels), modules, sheets, the boards, laminate, edge band, hardware, bought-out items, and the whole cut list |

With every send, the 2D plan goes as a `drawing` file (`<ID> · Design vN, <option> (plan).png`): Roster and the customer app show it as the design's thumbnail. A design that isn't locked can be sent too, as `design.version` and `quote.version` only (each option its own version: docs/08).

The version number follows Roster's own (the next design version). The lock remembers what it was sent as ("in Roster as v5"); sending again sends a new version. Roster not running: it says so, and nothing changes. A project with no Roster ID can't be sent.

Tested against a throwaway copy of Roster's ledger (its own store, port 5189): Roster took the design, quote, quote used and BOM (611 panels, the cut list, 86 sheets) and derived the BOM on the home.

## 4. Not covered yet

- Roster keeps the BOM SpaceCraft sends with the event, but its own cut-list screen (Profile) still works its BOM out from the design; showing SpaceCraft's is Roster's to do.
- No drilling (hinge cups, minifix, shelf holes) in the cut list.
- Roster's file maker still nests its own sheets (and lists 8 x 4 stock) until it reads `cutPlan`; that change is Roster's.
- A locked version is locked in SpaceCraft only: someone with the file could still edit it.
- Rates and costs are not in this BOM (Roster's cut list has them, from its rate card).
