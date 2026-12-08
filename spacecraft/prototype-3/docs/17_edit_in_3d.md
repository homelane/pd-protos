# Change the design in 3D

**What this is:** select a unit or a piece of furniture in the 3D view (the dollhouse or the walkthrough) and replace, refinish, duplicate or delete it there. The view stays where it is.

Code:
- `js/edit3d.js` (`SC3DEdit`).
- Small hooks in `js/view3d.js` (each 3D object knows its plan item) and `js/walk3d.js` (a click selects; the walk survives a rebuild).

---

## 1. Selecting

| Where | Click on | Does |
|---|---|---|
| Dollhouse | A unit or a piece | Selects it |
| Dollhouse | A floor or a wall | Selects that room |
| Dollhouse | Nothing | Lets go |
| Walkthrough | A unit or a piece | Selects it |
| Walkthrough | The floor or a wall | Walks there, as before |

- What is selected is outlined in red in 3D. It is selected in the plan too, so the panel on the right shows it as it always does.
- Selecting in the plan outlines the item in 3D as well.
- **Esc** or the card's × lets go.
- Glass is clicked through. A wall cut away in the dollhouse is not in the way.

## 2. The card

A card sits beside the selected item and follows it as the view moves.

| Selected | The card offers |
|---|---|
| A unit | **Replace · n**: the catalogue's alternates (`js/unit_tools.js`), best first, each with its size, price difference and whether it fits; one click swaps it in place. **Finish**: its shutter finish. **Duplicate**. **Delete** |
| A piece of furniture or a prop | **Replace · n**, **Duplicate**, **Delete** |
| A room | Its paint shades and wallpapers, one click each |

- The card's header gives the name, size and price; a prop says "styling, not quoted", and a suggestion says so.
- **Ctrl+Z** undoes any of these changes.
- A locked quotation shows what is selected but changes nothing.

## 3. The view stays where it is

**Before:** any change while in 3D sent the camera home and the walkthrough back to the dollhouse.

**Now:**
- A change rebuilds the 3D scene with the camera where it was.
- In the walkthrough you stay at the same spot, facing the same way. The ceilings, lights, walkable floor and mini-map are rebuilt under you.
- A change made anywhere else (the plan, the panel, design chat, Ctrl+Z) reaches the 3D view the same way within about a second.

## 4. Not yet

- **Moving or turning an item by dragging it in 3D.** Move it on the plan; the 3D follows at once.
- **Adding from the Add panel straight into the 3D view.** Dragging onto the plan works, and the 3D follows.
