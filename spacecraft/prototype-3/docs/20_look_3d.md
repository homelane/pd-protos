# The 3D view as the eye sees a room

**What this is:** the live 3D view (the dollhouse, the walkthrough and the quotation's room pictures) made to behave like light and surfaces do, so it reads as a room rather than as clean 3D. PD, 17 Oct 2026: there was still a gap between the 3D and a real space. Still no rendering pass (PD, 16 Oct): nothing is sent out, everything is drawn live, every frame.

Code: `js/look3d.js` (`SCLook`), loaded after `js/fronts3d.js`, so it sees the units' doors as they are dressed. Small hooks elsewhere:
- `js/light3d.js`: a third switch in the Light menu, **Reflections and surfaces**;
- `js/real3d.js`: the sky's bounce indoors is a little lower, so a room has light and shade (the Daylight indoor balance: the sun 1.05, the sky 0.7).

v4 loads the same file (`app/editor.html`; its `js/` links to v3's). The headless engine skips it (`engine/canvas.cjs`). Built 17 Oct 2026.

---

## 1. Light from a room, not a studio

**The cause:** every surface reflected a studio: the environment light was three.js's RoomEnvironment, a box of white panels. A gloss shutter, a tap or a polished floor showed that grid, which no home has.

**Now:** the environment is a room's.
- A sky, horizon to zenith, over a warm ground.
- A pale ceiling and a warm floor close by.
- A window wall: three tall windows to the sky, each in a dark frame, so a gloss front reflects a window, not a blur of light; a smaller one round the corner.
- The room's own walls, dim, so a gloss front shows a room's edges.
- In the Evening light: dusk outside and four warm lamps on the ceiling.

It is made once per light (a small scene, pre-filtered for each roughness) and kept.

## 2. Surfaces with a surface

Each finish keeps its colour and texture, and gains how light falls on it. The drawn materials are never changed in place: each gets a copy, freed when the scene goes.

| Surface | What it gets |
|---|---|
| Matte laminate | A normal map from its own texture, so its speckle catches the light |
| Wood (shutters, doors, frames) | The grain raised: a normal map from the grain itself |
| Gloss and acrylic | A clear coat (gloss 0.7, high gloss 1.0) over a smoother base, a faint surface under it |
| Polished vitrified tiles | Grout that sits back, a clear coat, and the room mirrored in it (section 3) |
| Wood floors | Grain raised, a satin finish, a faint reflection |
| Wet-room and balcony tiles | Matt, the grout raised, hardly any reflection |
| Painted walls | A roller's stipple, mapped on the wall at its true size |
| Metal (handles, taps, frames) | A little smoother, so it shows the room |
| Window glass | Clearer and more reflective |

The kind of surface is read from the finish as SKU Creator and the styles give it: its roughness says matte, gloss or high gloss (js/hl_catalogue.js), and a floor is a floor by its room (as js/real3d.js lays it).

## 3. Polished floors reflect the room

- Once a frame, the home is drawn mirrored in the floor's plane, at a third of the screen's size, into a texture.
- Each floor shows it by its own gloss and by the angle you see it at (more at a glancing angle, as a real floor does): clearly on vitrified tiles, faintly on wood, hardly on a wet-room floor.
- Seen from high above (the dollhouse looked down into), a floor shows next to nothing, so no pass is drawn. A camera that has not moved keeps its last pass.
- If the pass makes frames too slow it turns itself off for the session, as the soft shadows do.

## 4. Softer, truer shadows

- The sun's shadow is blurred (three.js's variance shadow map), so the sun's patch on a floor has a soft edge.
- In the dollhouse the sun stands about 50 degrees up instead of overhead, so walls take light and shade instead of one even top light. Walking through, js/real3d.js still lowers it to come in by the windows.

## 5. As a camera sees it

After the view is drawn (and js/real3d.js has laid its soft shadow over it):
- **Glow:** only what is near white on screen (a window's sky, a downlight, the sun on a floor, a highlight on gloss) is taken out at a quarter of the size, blurred, and added back softly. A white wall in a room's light stays below the threshold, so the room stays crisp.
- **Vignette:** the frame darkens a little toward its corners.

Core three.js only (r137: a framebuffer copy and four small shaders). If it makes frames too slow, it turns itself off for the session.

## 6. The switch, and the cost

The Light menu has **Reflections and surfaces** under Soft shadows. It turns all of this off and on, and is kept in this browser. Room detail off turns it off too.

On this Mac (dpr 2, a 1,500 x 1,100 view, walking through a 23-room home) a frame takes about 8 ms with everything on. Each part, reflections and glow, turns itself off on a slower machine.

## 7. What it does not change

- The plan, the units, the prices and the quotation.
- What is saved with a home.
- The colours: each finish keeps its own colour and texture.
- js/real3d.js's curtains skip a window where a priced curtain from the catalogue stands (`window.HL_CURTAIN_AT`, js/hl_catalogue.js, when it is there).

## 8. Next

- **Window light** that falls off into a room: a soft light at each window, so the far side of a deep room is dimmer.
- **HomeLane's finish images** (the Core Finish Sheet) as the textures, with their normal maps made from them the same way.
- **Phones:** v5's widget has the room light, the surfaces and the softer shadows; the glow is not there yet.
