# Find and add: furniture, props and units

**What this is:** one way to see what the catalogue has, find it, and put it in the design. It works from the panel or from design chat. A designer's own props come in through SKU Creator.

Code:
- `js/finder.js` (`SCFinder`): the panel.
- `js/chat.js`: choices in design chat.
- `js/unit_tools.js`: Replace for props.
- `js/editor.js` and `js/hl_catalogue.js`: models from SKU Creator.

---

## 1. The panel

**Furniture** in the left toolbar, or **/** anywhere on the canvas, opens **Add to the design**. It is organised like SketchUp's Components panel: folders, an "in the model" view, recent items, and a list or picture view.

### Three tabs

| Tab | What it shows |
|---|---|
| **Catalogue** | Folders by room, then by kind, with a path to step back up (Catalogue › Kitchen › Base units). Each room folder says what is inside; each kind folder gives its sizes and prices from and to (for example "300 to 1200 mm wide", then its lowest and highest price), not a list of names. With a room selected, its folder is offered first. New items in the latest release are listed under the folders. |
| **Placed** | Everything in the design, room by room, with each room's total. Click a row to select it on the plan. |
| **Recent** | What was added lately in this browser, newest first. |

The folders:

| Room | Folders |
|---|---|
| Kitchen | Kitchen styles, Base units, Wall units, Tall units, Lofts and fillers, Islands, Appliances, Styling props |
| Living | Seating, Tables, TV units and panels, Storage and display, Puja units, Plants and decor, Styling props |
| Dining | Dining sets, Crockery units |
| Bedroom | Beds, Wardrobes, Lofts, Bedside, dresser and study, Styling props |
| Bathroom | Vanities, Styling props |
| Foyer | Shoe racks and foyer units |
| Walls | Wall panelling, Partitions, Paint, Wallpaper, Wall art |

### A list that reads

The list is the default. Each row has:
- an icon for its kind;
- its name;
- its size: W, D and H in mm;
- its price;
- whether it can be had.

ⓘ opens its details: where it is, size, what it is made of, how it is priced, its code, and **Ask design chat for alternatives**. The picture view (the grid button) is one click away, but no picture is needed to tell one item from another.

| Mark | Means |
|---|---|
| Store price | Live in the HomeLane store, quoted at its store price |
| Estimate | Not in the store yet: a placeholder price |
| Styling, not quoted | A prop: placed for the look, never in the quote (its store price is shown if it has one) |
| Made to fit | Lofts, loft panels and fillers: sized to the run they close |
| Discontinued | Retired in SKU Creator: shown when searched, never added |
| NEW | Added in the latest catalogue release |
| No room here | Doesn't fit in the selected room as it stands |
| Colours only / Codes to confirm | A kitchen style: it changes colours, not units; some of its laminate codes are still to be confirmed |

### Search in plain words

Describe what you need, and the panel says what it understood. Each understood part is a chip; click it to leave it out, and click again to use it.

| You write | It understands |
|---|---|
| "a 2-seater sofa under 40k for the living room" | Under ₹40,000 · Living · words: 2-seater sofa |
| "wardrobe 1800 wide" | About 1800 mm wide (1620 to 1980) · words: wardrobe |
| "tv unit less than 6 ft" | Up to 1829 mm wide · Units · words: tv |
| "cheapest bed that fits" | Fits the selected room · Cheapest first · words: bed |
| "new props for the kitchen" | New in this release · Kitchen · Props |
| "two tone kitchen" | Kitchen styles · words: two tone |

It also reads prices in k, lakh and crore, and sizes in ft, inches, cm and mm. It understands over and above, compact or large (smallest or largest first), premium (dearest first), "in store", and the everyday words couch, almirah, telly, fridge, cooktop, mandir, bookshelf and bedside.

- Results are grouped by folder, each group with **Open folder**.
- **↑ ↓** move through the results and **Enter** adds the highlighted one.
- **Ask design chat** sends the same words to design chat, which suggests options to pick from (section 2). This is also where Enter goes when nothing matches.
- **Nothing found** says so, names the nearest items, and says that a new piece is added in SKU Creator.

### Drag onto the plan

Drag a row (or a picture) onto the plan and it lands where it is dropped:

| Item | Where it lands |
|---|---|
| A unit | On the nearest wall of that room, at that point |
| A sofa, bed, TV, storage or fridge | Back to the wall when dropped near one |
| A prop dropped on a unit or table | On top of it |
| Paint or wallpaper | Applied to the room it is dropped in |
| A kitchen style | Applied to the kitchen |

### Where it goes

| Selected on the plan | Adding |
|---|---|
| A room | **Furniture:** on a free spot of its floor, clear of door sweeps, units and other furniture. Beds, sofas, TVs, storage and fridges go back to a wall; tables go nearest the middle.<br>**A unit:** on the wall with the most free run at its height, butted up to a run already there, in the room's finish and grade.<br>**A prop:** on a surface that suits it: the counter for kitchen props, the vanity for bath props, a bedside or study for bedroom props, the TV unit or a table for living props; wall art above the bed, sofa or TV unit.<br>**Paint and wallpaper:** on its walls. |
| A unit or a piece | Props go **on it** (a lamp on a bedside, a vase on the TV unit), clear of what is already there. A top out of reach (a wardrobe) moves the prop to a lower surface, and the note says so. Everything else goes into its room. |
| Nothing | Into the middle of the view, to drag into place (as before). |

- With a room selected, **Only what fits** hides what has no room there, and the items made for that kind of room come first.
- Every add is one undo step (**Ctrl+Z**).
- A locked quotation adds nothing.
- An item that has no free place is still added, with a note saying it needs to be moved.

## 2. Design chat gives choices

Ask design chat to find, show, suggest or choose something, or to add or swap something without naming exactly which. For example:
- "show me sofas for the living room";
- "what can go on this bedside";
- "a smaller coffee table";
- "a glass unit instead of this one".

It answers with **2 to 4 choices**, best first. Each choice shows:
- a picture, its size and how it is priced;
- whether it fits;
- what it does to what the customer pays, measured by placing it and taking it away again.

**One click places the chosen item**, the same way the panel would. The card then shows the price before and after, with **Undo**. **None of these** dismisses the choices. The next message tells design chat which one was chosen.

- **Swaps stay within the same kind:** a unit of the same group (a wall unit for a wall unit), a piece of the same category, a prop for a prop. Other choices are shown as not offered.
- **Naming exactly one item, or saying "just do it",** gives the direct edit with Apply, as before.
- **Nothing in the catalogue matches:** design chat says so and names the nearest item.
- **Props:** design chat now sees the styling props and the props already placed. A prop it adds goes on a surface, and one it swaps keeps its place and height.

## 3. Replace for props

A selected prop now has **Replace**, like units and furniture:
- it lists every other prop, those made for the same place first (kitchen, living, bedroom, bath, wall);
- one click swaps it in place, at the same height, still styling and still outside the quote;
- **Ctrl+Z** undoes the swap.

## 4. A designer's own props: through SKU Creator, not here

SpaceCraft doesn't take uploads. SKU Creator is where an item gets its evidence, approval and model, and its catalogue release brings the item to every SpaceCraft session. Once released, the item shows up in the panel (marked New), in design chat and in Replace.

**What SKU Creator already does:**
- a .glb model on a draft version, with its size checked against the stated width, depth and height;
- source documents (a photo or a spec sheet);
- the Category team's approval;
- numbered releases every 10 minutes, when something live changes.

**What it still needs,** for "my own prop from my files" to reach SpaceCraft (sent to the SKU Creator session on 11 Oct 2026; not built yet):
1. **Membership:** the export should take approved props and furniture from the database, not only the hand-kept lists (`catalogues/props.json` and `furniture.json`).
2. **Uploaded models only:** an item with an uploaded .glb and no generator must export, not crash.
3. **Placement fields:**
   - `zone` for a prop: kitchen, living, bedroom, bath or wall;
   - a category for furniture.
4. **Facing:** `rot_y` in degrees, so the model faces front. SpaceCraft turns it.
5. **Release list:** props listed in the release's added items, so SpaceCraft marks them New.
6. **Replacing a model:** a new version of the same SKU with a better .glb replaces it in every home on the next release. Homes keep the SKU id, so nothing needs editing.

**What SpaceCraft does with such a model:**
- It reads the size from the model.
- A model drawn in other units (cm, mm or inches) reads 2 to 1000 times off its stated size, so it is scaled to the stated size.
- `rot_y` turns the model to face front.

Known mismatch: the fruit bowl prop's model is 280 mm across but its SKU says 180 mm. It is left as drawn, and the fix belongs to SKU Creator.
