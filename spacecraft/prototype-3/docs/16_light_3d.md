# Light and colour in 3D

**What this is:** the 3D view, the walkthrough and the room photos (photoreal captures) shown as a room would look. Before, every surface came out lighter than its colour.

Code: `js/light3d.js` (`SCLight`), plus one line in `js/photoreal.js`.

---

## 1. True colours

**The cause:** a colour set as a hex is an sRGB colour, for example:
- a wall's paint;
- a shutter's shade;
- a rug;
- the counter;
- the sink.

The renderer works in linear light and writes sRGB, so these colours went in unconverted and came out washed out.

**The fix:**
- Each such colour is now converted once, before it is drawn.
- Colours read from the 3D models (GLB files from SKU Creator and the furniture models) are linear already and are left as they are.

## 2. Light, switchable

The **Light** button sits beside **Dollhouse | Walk through** at the top of the 3D view, in both modes. It opens a small menu with the three lights and Brightness. In the walkthrough, when the mini-map leaves no room on the right, it moves to the left of the bar, so it never covers the room buttons along the bottom.

| Light | What it is |
|---|---|
| **Daylight** (the default) | A sun through the windows, a sky, and a warm bounce from the floor. |
| **Evening** | Dusk outside, and a warm ceiling light (about 2,700 K) in each room. The biggest ten rooms get one in the dollhouse, and up to sixteen rooms in the walkthrough. |
| **Neutral** | Even white light with soft shadows, for judging colours and finishes. |

- **Brightness** sets the exposure, from half to 1.6 times.
- The choice of light and the brightness are kept in this browser.
- Each light also sets how much of the studio reflection light (the scene's environment map) surfaces take. That light reached every surface the same, and was most of why rooms looked flat and bright.

## 3. The walkthrough and room photos

- **Lit as a room:** indoors, the sun is turned down and the sky's bounce turned up, as a room is lit by its windows rather than the sun overhead. Under Daylight the sun is at 0.42 of its outdoor strength and the bounce at 1.35 times.
  - The walkthrough switches to this indoor light while you walk.
  - The room photos switch to it for their room views.
- **The ceiling lights** take the light's colour and strength: neutral white by day, warm in the evening.
- **No shadow from the ceiling.**
  - The ceilings cast the sun's shadow for a short while on 11 Oct 2026. A sun nearly overhead throws that shadow onto the walls at a grazing angle, and the shadow map showed there as stepped blocks on the walls. So the ceilings don't cast it.
  - The sun's normal bias is also a little higher (0.035), so walls the sun only grazes don't speckle.
- **Room photos** for the quotation and design options render through the same scene, so they take the light chosen.

## 4. Walls that don't flicker

**The cause:** every room built its own wall on each of its four edges, centred on the edge line. Where two rooms share a wall, that made two identical boxes in one place, each in its own room's paint. Their faces fought for the same pixels (z-fighting), which showed as checkered blocks, worst in the walkthrough. This had been there since the 3D view was first built.

**The fix:**
- Each room now builds only the half of the wall on its own side, in its own paint. A shared wall is two halves back to back, so from each room you see that room's paint and nothing else.
- Where no room is on the other side, the outer half is added in the plain wall finish, so outside walls keep their full thickness. An outside corner gets a post.
- Where a balcony meets the home, the home's wall stands there, not the balcony's parapet.
- The glass in a shared opening is drawn once.
- The walkthrough camera's near distance is 0.25 ft (it was 0.1 ft), so the depth buffer has more precision to keep faces apart.

Checked on the open-kitchen 3 BHK plan: of 244 wall pieces, none overlaps another.
