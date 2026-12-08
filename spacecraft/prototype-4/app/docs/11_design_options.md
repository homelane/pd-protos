# Design options, compared side by side

**What this is:** one floor plan, several designs. A home keeps its design options (Option A, B, C …) so a designer can try another finish, grade or layout on the same plan and show the customer up to three side by side: the same view of each, and the quotes in columns. Code: `js/options.js` (`SCOptions`), with the saving in `js/homes.js` and the lock in `js/lock.js`.

---

## 1. Options

- **The option button** sits in the top bar next to the customer ("Option A ▾"). It lists the home's options with what the customer pays for each, the one on the canvas marked.
- **Every home starts with Option A:** the design as it is. A home saved before options existed opens as Option A.
- **+ New option** copies the option on the canvas, in the same finish and grade or another (Finish, Grade). It is named after what changed ("Option B: Walnut wood, Premium") and goes on the canvas. Change it from there: by hand, Design chat, Fit to budget, or Design reveal to start it over.
- **Switch** by clicking an option: its units, furniture, rugs, room paint, wallpaper and services, finish and grade, and Space plan notes go on the canvas. The plan stays the same for all of them.
- **Rename** and **Delete** on each row. A home keeps at least one option. Up to six options per home.
- **Each option is saved with the home** (its record in Homes done: `options`, and `activeOption` for the one on the canvas). Autosave keeps the option on the canvas; reopening the home by its ID brings back every option and opens the one last used.

## 2. Compare (up to three side by side)

**Compare options** in the menu (once there are two). With more than three, tick the ones to compare in the header.

| Part | What it shows |
|---|---|
| View tabs | **Whole home** (3D, from above), **2D plan**, and each main room at eye level (living, kitchen, bedrooms) |
| Columns | One per option, in option order. The first is what the others are measured against |
| Customer pays | The payable incl. GST, and how far within or over the budget |
| Quote | List price, discount; modular, appliances, services, furniture in the quote, design and PM fee; each room's list total |
| What it is | Units, furniture pieces, finish, grades |
| Differences | Against the first column: dearer in red, cheaper in green (the discount's size in grey) |
| Use this option | Puts that option on the canvas |

Click a picture to see it full size. Comparing lays each option on the canvas in turn, takes the pictures and prices it, then puts the option in use back. Nothing is saved while it does.

## 3. With a locked quotation

- **A locked version records its option** (`option: {id, name}` in the lock).
- While a version is locked, switching or adding an option is refused (unlock first). **Compare still works:** it shows every option against the locked one and puts the locked design back.

## 4. Notes

- The budget in the panel is the same for every option (it is the customer's).
- An option is a design on this plan. A different plan is a different home (its own ID), not an option.
