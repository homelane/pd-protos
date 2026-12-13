# The 3D view as the home will be

**What this is:** the live 3D view (the dollhouse, the walkthrough and the quotation's room pictures) made to look like the finished home, with the architecture around the design. No rendering passes: PD (16 Oct 2026) wants the live 3D view real, with the architecture around it, so people can imagine it as their home; nothing is sent out to be rendered.

Code: `js/real3d.js` (`SCReal`), loaded after `js/walk3d.js` and before `js/light3d.js`. Small hooks elsewhere:
- `js/light3d.js`: the indoor light balance, and two switches in the Light menu;
- `js/walk3d.js`: the downlights replace the panel lamp;
- `js/view3d.js`: the feature wallpaper stops at the skirting.

The headless engine skips the file (`engine/canvas.cjs`), and v4 links it like v3's other files. Built 17 Oct 2026.

Light menu, beside Dollhouse | Walk through:
- **Room detail** turns everything below on or off (on by default).
- **Soft shadows** turns the ambient occlusion on or off.

Both are kept in this browser.

---

## 1. Finishes at their true size

**The cause:** the units' 3D models carry no texture coordinates. A shutter's finish has a texture: wood grain, or a matte speckle, from `js/modular.js`. Without coordinates the whole texture collapsed to one point, so every front showed as one flat colour.

**Now:**
- When a scene is built, each textured part of a unit or a piece is mapped from where it stands: one repeat to 600 mm.
- A vertical face takes the texture with its grain running up it, as a shutter's does. A top takes it flat.
- This holds at any size a unit is made to, because the mapping comes from the part as it is, not from the model as it was drawn.
- Models that bring their own mapping are left alone: a fabric or wood surface from SKU Creator, and Poly Haven pieces.

## 2. Floors and skirting

Each room's floor follows its type:

| Rooms | Floor |
|---|---|
| Living, dining, kitchen, foyer, passages | 800 mm polished vitrified tiles, warm beige marble with fine grout |
| Bedrooms, dressing rooms, study | Wood (as before) |
| Toilets | 300 mm matt anti-skid tiles, grey |
| Utility and balconies | 300 mm matt anti-skid tiles, warm stone |

A 100 mm skirting runs along every wall. It is tile in a tiled room and wood in a wooden one, and it stops at doors and at windows that come down to the floor. Floors and skirting are drawn, not quoted (flooring is not in a HomeLane quotation).

## 3. Doors and windows

**Doors.** Each door is drawn once: the half of a pair that `js/openings.js` marks as the leaf, or a door with no twin. It gets:
- a frame in the wall, and an architrave on each face;
- the leaf, open at right angles into the room the plan swings it into, from the hinge the plan gives;
- lever handles on both faces.

The main door is in teak with grooves. It is the outside door of the foyer, else of the living, as the walkthrough's start works it out.

**Sliding doors and windows** get:
- an aluminium frame and the sashes' meeting rails: two panels, three over 5 ft, four over 9 ft;
- a dark stone sill on the inside of a window, and on the twin room's side too.

The glass is drawn as thin as glass. view3d made each pane the wall's whole thickness, which hid the frame inside it.

## 4. Light in the corners

**Fixed soft shadows** (always drawn):
- Where the walls meet the floor, each other and (walking through) the ceiling, a soft dark edge fades over 0.75 to 0.95 ft.
- Under every unit and piece standing on the floor, a soft footprint.
- On the wall behind whatever stands or hangs against it (a wall unit, a wardrobe, a headboard, a sofa), a soft halo.

**Ambient occlusion (Soft shadows)**, each frame. After the view is drawn, its depth is drawn again at half size into a separate target:
- That depth pass uses its own far plane at the home's size, not the sky's, for finer steps.
- Each pixel is darkened by how much of the space just above its surface the things within about 290 mm fill: 14 samples in 16 rotations across a 4 x 4 tile, then a blur that respects depth, which averages the rotations away.
- Occluders nearer than 30 mm don't count, so a shutter's gap doesn't read as a corner.
- Glass, the soft-shadow layers and the sky are left out of the depth pass.

It uses core three.js only (r137: a depth texture and three small shaders); nothing was downloaded. On this Mac the view holds 120 fps with it on or off. If frames take too long on a slower machine, it turns itself off for the session.

## 5. Walking through

- **The ceiling:** a two-step cornice, and recessed downlights about 5 ft apart. The rectangular panel lamp is gone.
- **The view out of the windows:** a sky, the city (blocks with their windows) and trees. These are drawn for the walking camera only. In the Evening light it is dusk, with lit windows across the city.
- **The sun comes in by the windows.**
  - Before, it shone through the ceilings: walk3d draws them for its camera only, and the sun's shadow camera couldn't see that layer. Floors were lit as if there were no roof.
  - Now, walking through, the shadow camera sees the ceilings, glass lets the sun through, and the sun stands lower (about 32 degrees) so it falls through a window onto the floor.
  - Leaving the walk puts the sun back for the dollhouse.
  - light3d's indoor balance changes to match: the sun at full strength (it only comes in by the windows), and the flat sky light down a little.
- **Door leaves:** a leaf is one object, so the walk steps round it. A leaf you stand right at is not drawn, because a room's start view is often just inside its door.

## 6. Curtains and switches (17 Oct 2026)

These are drawn as finishing, like the doors, never priced. They follow the photoreal prompt's own list of finishing: skirting, switches, sheer curtains.

**Curtains:** each window and sliding door in a living room or a bedroom (the twin room's side too) gets a metal rod 0.45 ft over the head, and at each side a sheer and a taupe drape parked floor-length in soft folds.
- A side where a unit or a piece stands is left bare.
- A curtain is its own object: the dollhouse cuts it away with its wall, and walking through, one you stand right at is not drawn (a room's start view is often in the corner by its window).

**Switches:** each door with a leaf has a switch plate inside its room, on the side away from the hinge, at 4 ft.

## 7. HomeLane's finish images on the units (17 Oct 2026)

- A style's colour the Category team has given its Core Finish Sheet shade (SKU Creator's Finishes board) comes with that shade's image: `tex`, in `data/finishes/`.
- `js/kitchen_styles.js` keeps it on the finish. `js/hl_catalogue.js` `shutterMat` loads it once and paints the units with it in place of the drawn texture, at its size: a whole-sheet image is 1220 mm wide, mapped at 600 mm a repeat (section 1).
- Tested with a copy of SKU Creator: Straight Pine (LW-SU-S-7254SD) on a kitchen's base units.
- No colour is linked yet; that's the team's call.

## 8. Models loaded when needed (17 Oct 2026)

**Before:** loose furniture's models were inside the catalogue file (49 of its 56 MB), and every page parsed every one and drew two pictures of each on opening.

**Since release 30:**
- They are files: `data/models/<id>.glb`, with `data/thumbs/<id>.png`, SKU Creator's picture of each.
- A piece is ready at once from its stated size; the stated and measured sizes agree (`engine/model-sizes.json`).
- On the plan a piece shows as a soft footprint, and in the catalogue panel by its picture (loaded lazily).
- Its model loads when it is placed (`js/editor.js` `needModels`, from `addSku`). Then the plan's symbol becomes its view from above, and an open 3D view rebuilds.
- A role id that used to carry a demo model (`w_bed`, `tv`) drops it, so the HomeLane piece is what loads.

**What stays as it was:**
- The headless engine keeps its old path: it stands in for every piece by its size.
- The cabinet units keep their models inline.
- v4 links the new folders.

**Result:** the catalogue is 6.2 MB, and the furniture is ready about 0.2 s after the page opens.

## 9. Glass and mirror fronts (17 Oct 2026)

PD: "take glass on SpaceCraft, like in front of a mirror, in front of a wardrobe, and show how it looks". Code: `js/fronts3d.js` (`SCFronts`), after `js/unit_tools.js`; v4 links it.

**Choosing it.** The selected unit's panel has **Fronts**: its own finish, Mirror, Clear glass, Frosted glass, Fluted glass, Bronze glass.
- Only the ones SKU Creator costs on that unit are offered (its `finishes.cost`, from the cut list in each finish). A family switched off in SKU Creator (`closed_finishes`) is not offered.
- The doors take it; the drawers keep the unit's finish, and the visible sides stay in laminate (the CIDs: no glass sides).
- It is a finish of its own, `fr:<kind>|<the finish under it>`. So it is saved with the home, undone, copied and put in options like any finish.
- Its price is the unit's cost in glass or mirror over its cost in its own finish (`HL_PRICE`), so a two-door wardrobe in mirror or glass is priced up from its own finish. The engine's tests check it.

**In 3D.**
- **Mirror:** a mirror glued on the shutter, behind a 3 mm reveal. It reflects the room: the camera's reflection in the mirror's plane renders the scene into a texture, cut at the mirror's plane. It renders only while the mirror is on screen, at 60% of the view's resolution, and never inside another mirror. The soft shadows' pass leaves those renders alone.
- **Glass:** the door becomes a pane in a 22 mm aluminium frame, as HomeLane's profile shutters are. Clear glass shows what is behind it, frosted blurs it, fluted ribs it every 25 mm, bronze tints it.
- **A wardrobe behind glass:** clothes on hangers along a rail, folded stacks on the bottom shelf, and a warm strip light under the top, so the glass has something to show. These are drawn, never quoted.

**Look at it in 3D** (on the panel) opens the walk-through at eye height in front of the unit, a little to the side the room opens to. Straight on, a mirror shows only the wall behind you; at an angle it shows the room. It uses `Walk3D.look`.

## 10. What it does not change

- The plan, the units, the prices and the quotation.
- What is saved with a home.
- The dollhouse's cut-away: the wall pieces join view3d's wall list, so they go with their wall.
- Clicking in 3D: a wall piece selects its room, and the soft-shadow layers are looked through.

## 11. Next

- **Finish images for unit defaults**, not only styles.
- **Vendor swatches** for the sheet shades HomeLane has no image of.
- **Ambient occlusion in v5's widget:** its fronts are now at true size, but it draws only while something moves, and on phones too.
- **Light and surfaces:** a room's light in the reflections, surfaces with texture and clear coats, polished floors that mirror the room, softer shadows and a camera's glow: [20_look_3d.md](20_look_3d.md) (17 Oct 2026).
