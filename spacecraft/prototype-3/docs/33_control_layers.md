# Control from the home down to one drawer, with an agent on top

**Status:** plan, 11 Dec 2026. Nothing below is built yet unless it says so.

**What PD asked (11 Dec 2026):** "the human controls, but quite simple, so that anybody can use it. Let's say if I'm in the living room, I should be able to revise any piece or elements of the model as I want ... I need to have a draw-by-draw kind of option to select, edit, and change. That's my smallest unit ... but I should have the overarching options also. Layer on top of it, I need to have a Spacecraft agent, which is consistently working with me and guiding and enabling me to take certain actions."

**Who it is for:** designers, the sales team and the 44 FOCO partners, all on the same full v3 application. Customers are not: their SpaceCraft (v4 for visitors) stays conversation only (PD, 11 Dec 2026).

**Out of scope for now:** pricing. PD: "Pricing is going to be a backend feature. We are going to enable that in the DB structure. Right now, I just want to fix the entire 3D visualisation flow itself." Nothing here waits on a price or is greyed for lack of one.

## The four levels

| Level | What you select | What you can change | Where it comes from |
|---|---|---|---|
| Home and room | the whole home, or a room (its floor or a wall) | the look, the room's layout, redo the room, paint and wall treatment | `js/room_layouts.js`, `js/living_themes.js`, `js/edit3d.js` room card |
| Piece | a unit or a piece of furniture | swap it, its size, its facade and style, accessories, front type, shade | SpaceCraft's layers (`/api/layers`, `engine/layers.mjs`, V3's builder) for units; the catalogue for furniture |
| Part | one drawer, shutter, flap or shelf inside a unit | that part alone (a drawer split in two, a shutter as drawers, its handle, its glass, what goes in it); the unit is rebuilt around it | the same layers: a part change picks the nearest configuration V3 makes where that part is as asked, else V3's why |
| Agent | whatever is selected, at any level | proposes the next step and makes changes through the same actions as the buttons, each on a card you accept | design chat (`js/chat.js`), given the selection and the layer actions as tools |

## What exists today

- A piece is selected in 3D and on the plan, with a card beside it: Replace, Finish, Duplicate, Delete; a room gets paint and wallpaper (`js/edit3d.js`).
- Every moving front in 3D already carries its own data, used only to open it (`js/open3d.js`, `userData.front`).
- Units built up from layers, with V3's refusals and their why, but only on the lab page (`rooms.html`, `js/layer_lab.js`), kitchen units only.
- The unit's front picker reads V3's finished modules (`js/front_picker.js`, `/api/modules`), which PD has retired for layers.
- Design chat knows the selected item and edits on a copy before Apply (`js/chat.js`), but not the layers or parts.

## Steps, one at a time, each checked on the canvas before the next

1. **One way to select.** Built 11 Dec 2026 (`js/select_trail.js`, `js/edit3d.js`). A click goes home, room, piece, part; a trail at the top says where you are and steps back up. The part level uses the fronts' own data from `open3d.js`. Works in the dollhouse and the walk.
2. **The piece card on layers.** The selected unit's card is the layer lab's: carcass size, facade and style, accessories, front type, shade, from `/api/layers`; the canvas 3D draws what the layers build. Replaces `front_picker.js` and `/api/modules`.
   **First cut built 11 Dec 2026: the unit card (`js/unit_card.js`).** PD: "Either I get all the controls at the side, or I would rather get all the controls here itself ... How do we still keep the modal simple but give all the options that are required?" One card for a kitchen unit, beside it in 3D and at the top of the panel on the plan; the panel keeps only what the unit is (its grade, materials, price). Rows only where the unit has a choice, each offering only what can be made on it: Size (a drawer, pull-out or basket unit at its standard widths only), Layout (the box's facades, the six most chosen first; glass is not a layout), Opens (Handle, G-profile, Gola), Front (Laminate, Acrylic, Membrane and PU with the difference in price, or Aluminium + glass: the same layout's aluminium glass unit, with Gola where the catalogue makes it only with Gola), then for glass a Glass row (clear, tinted, frosted, fluted, in the shades the catalogue sells) and a Frame row (five metals), or for board a Colour row (the shade, and Change colour into the finish library). PD, 11 Dec 2026: no lacquered glass or mirror in a kitchen ("It's only for wardrobes"), and a loft is board only. "This unit" or "All wall units" says where an opening, front or finish goes. Duplicate and Delete sit in its ⋯ menu.
   What it does not do yet: it acts through the canvas's catalogue units (the kitchen kit's facades and openings, `front_picker.js`'s front types), not `/api/layers`, since the units on the canvas are still catalogue codes; the shelves, drawer maker and fittings (the layers' accessories) are not on it. Push to open and opening from below are not offered on wall units: V3 makes wall units with a handle, G-profile or Gola only, so they are V3's to add first. The grade (the boards) is still in the panel, to move to the kitchen's level (PD: material "at an overarching level").
3. **The part card.** One drawer or shutter changed on its own, the unit rebuilt around it.
4. **Home and room options** brought into the same trail.
5. **The agent.** Design chat gets the selection at every level and the layer and part actions as its tools; it suggests, and every change is a card to accept.

## PD's calls (11 Dec 2026)

- v3's simple mode (`js/simple.js`) becomes the agent's panel: its conversation sits beside the full canvas for everyone, with the controls always on show.
- The kitchen gets the piece and part controls first (V3 covers every kitchen unit), then the other rooms.
