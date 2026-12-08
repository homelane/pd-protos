# SpaceCraft Canvas — Build Spec (as-built)

**What this documents:** the real, editable canvas tool built in `prototype-3/` — distinct from the earlier scripted vision demo in `prototype-1/`. This is the working prototype where a home is drawn/traced, furnished with a modular kit + catalogue SKUs, priced from a materials engine, reconciled to budget, and quoted. Kept current so we don't lose the sense of what's done.

**How to open:** open `prototype-3/editor.html` in a browser (Chrome). Pure filesystem — no server, no build step. It opens onto the empty 3 BHK shell — pick a customer and hit **✨ Design reveal** to build the home (or draw/place manually).

---

## 1. Architecture

Plain non-module `<script>` tags, loaded in order (so it runs from `file://`):

```
prototype-3/editor.html            markup + styling (inline <style>) + script order
prototype-3/js/lib/                konva.min.js, three.min.js (r137), RoomEnvironment.js, GLTFLoader.js, OrbitControls.js
prototype-3/assets/models.js       30 Poly Haven CC0 furniture GLBs, base64-inlined (window.SKU_GLB)
prototype-3/assets/models_3dw.js   7 hand-picked SketchUp 3D Warehouse GLBs (Object.assign into SKU_GLB)
prototype-3/js/hldata.js           DATA LAYER — the seam between engine and data (HLData); API-ready
prototype-3/data/catalogue.js      DATA — loose-furniture catalogue (SKU_META, CAT_ORDER)
prototype-3/data/personas.js       DATA — customer content (CUSTOMERS, CUSTOMER_ORDER): intake, transcripts, briefs
prototype-3/js/modular.js          parametric modular kit: 2D (Konva) + 3D (Three) generators, finishes
prototype-3/js/materials.js        materials + pricing engine (boards, laminates, hardware, glass, appliances, grades)
prototype-3/js/editor.js           the 2D editor engine + plan trace + auto-furnish + rules + BOQ + quotation
prototype-3/js/brain.js            persona engine (PERSONAS weights + deriveParams) — content now in data/personas.js
prototype-3/js/view3d.js           live 3D view built from the same 2D layout
prototype-3/js/reveal.js           persona-driven "Design reveal" — staged auto-fit + narration ("the wow")
```

- **Data layer (`HLData`) — lighter, API-ready.** Pure data (catalogue, personas; rate card + modular kit follow the same pattern) is split out of the engine into `data/` files loaded before it. Each registers with `HLData` (`js/hldata.js`). Today the data ships as pre-loaded scripts so it works from `file://` with no server; flipping `HLData.config = {source:'api', apiBase:…}` makes `HLData.boot()` hydrate the same globals via `fetch()` — the engine never changes. This kept the shell light (brain.js 307→36 lines; catalogue out of the 2270-line editor.js) and makes new catalogue/rules/personas shippable without touching engine code. (The earlier scripted "vision demo" — `index.html` + `app.js/acts.js/data.js/graphics.js/helpers.js` — is **not** part of this build; it's archived in `prototype-1/`.)

- **2D engine:** Konva.js (stage → gridLayer / layer / uiLayer; Transformer for select/resize/rotate).
- **3D view:** Three.js r137 (WebGLRenderer + OrbitControls + RoomEnvironment IBL + ACES tone mapping + soft shadows). Built fresh from the 2D layout each time you switch to 3D.
- **Units:** `FT = 26` px per foot at 100%. Poly Haven models are metric (`FT_PER_UNIT = 3.28084`); 3DW models have arbitrary units, normalized per-model via a `fit` (target real footprint) value.
- **Cache note:** the in-app preview caches JS by path; bump `?v=` AND load `editor.html?r=N` to force a fresh fetch during development.

---

## 2. Canvas editing (2D)

**UI system (refreshed):** the shell uses **Inter** for UI + **Fraunces** for the brand/display accents, the real **HomeLane gem** as the mark ("SpaceCraft · by HomeLane"), soft **card**-based panels with layered shadows, a pill segmented 2D/3D control, a tool rail with an active-pill accent, and a unified button set (`.btn.primary` / `.ghost` / `.cta`). Palette stays HomeLane (royal / crimson / warm); all IDs + handlers unchanged, so it's a pure styling layer over the same engine.

- **Draw rooms** (Room tool): drag to size; rooms are fill rectangles, snap to 0.5 ft.
- **Walls-as-segments:** each room's walls are derived segments (4 corner posts + sides), redrawn on move/resize — this is what lets openings cut real gaps. Wall thickness `WALL_PX = 6`.
- **Wall snapping:** rooms snap flush to each other; furniture snaps to the wall inner face — **rotation-aware** (uses the true rotated bounding box), so a piece fits flush at any orientation. Furniture only snaps to **the walls of the room it's in**, and the snap threshold is **capped in world units** (≤0.6') so it can't yank a piece far at low zoom — a piece stays where you drop it unless it's genuinely against a wall.
- **Numeric dimension editing:** the selected room shows its width/depth as editable labels on the plan and as fields in the panel; accepts `12`, `12.5`, `15'`, `12'6"`. Resizing keeps the top-left corner fixed.
- **Move / rotate / delete**, pan (space+drag), zoom (scroll / buttons / Fit), live plan summary (rooms, area, items, doors/windows, modular count, design fee, list, furnishing, customer-pays).
- **Room labels** ride with each room.
- **Layout:** left **tool rail** (Select / Room / Door / Window / Pan / **Furniture** / Delete). The **Add-furniture catalogue is a left drawer** (`toggleLib()`), collapsed by default so the canvas is spacious — the Furniture tool opens/closes it. The **right panel** (Selected · Plan summary · Budget reconciliation · Quotation) is the wide working panel, so the quote and unit detail have room to breathe.

---

## 3. Doors & windows (rule-based circulation)

Openings are hosted on walls and parameterized relative to the room (side + offset + width + heights), so they move/resize with the room. A door cuts **both** coincident wall faces so it is a real opening in 2D and 3D.

**Windows** — only on truly exterior walls (no neighbouring room), for habitable + wet rooms. Sill 3', head 7'. Never a door to outside.

**Doors — the circulation ruleset** (`autoOpenings`, keyed off each room's `rtype`):
- Vestibule opens **only** into the living room, plus the **main entry** door outside.
- Service chain: **Kitchen → Utility → Service → Service toilet**.
- Every toilet has **exactly one door**, never to a balcony/outside: master toilet via the **dress**, others via the **passage**, else the bedroom it serves.
- **Dress** connects only to its master bedroom (+ master toilet) — leaving walls free for wardrobes. (Master suite chain: bedroom → dress → toilet.)
- Bedrooms → passage + their own balcony; living → passage, kitchen, balconies.

**Balcony access = sliding glass doors** (`slide` flag on the opening). Real behaviour baked in: a sliding door is depicted as a **door-height sliding window** — full-height glass, two overlapping panels — and has **no swing arc**, so it eats **no floor space in front** (excluded from both `swingSpansOnSide` and `furnitureKeepouts`). In 3D it renders as glass from floor to door height with a lintel above. This is what lets furniture (e.g. the 4th dining chair) sit right up to a balcony wall. Swing doors keep hinge/swing controls; sliding doors show "Sliding glass · no swing" in the panel.

**Door placement — offset, never centred.** Swing doors tuck toward the **nearer corner** of the shared wall (near jamb ~0.5' off the corner), so they leave a usable wall run and the leaf opens against the adjacent wall — the old "centre every door" behaviour is gone. Sliding balcony panels stay centred in their segment.

**Door sizes:** main entry **3'7"** (widest) · sliding balcony **5'0"** · room **2'11"** · washroom **2'2"** (smallest).

`rtype` values: `bed, dress, toilet, stoilet, kitchen, living, passage, vestibule, utility, service, balcony`.

---

## 4. Catalogue (loose furniture)

- **30 photoreal Poly Haven CC0** models + **7 hand-picked SketchUp 3D Warehouse** models = 37 SKUs across Seating / Tables / Beds / Storage / Lighting / Decor.
- Pipeline: GLB → base64 inlined (works on `file://`) → parsed with GLTFLoader → offscreen-rendered to a top-down 2D sprite + a 3/4 palette thumbnail (with IBL) → placed as a Konva group; the same GLB is cloned into the 3D view.
- Per-model real dimensions measured from the GLB; 3DW models scaled via a `fit` target; optional `rotX/rotY` orientation fix.

---

## 5. Modular kit (parametric, HomeLane's core)

Generated from config — **not** sourced models. Types: kitchen base+counter run, wall-cabinet run, oven+microwave tower, crockery unit, **aluminium-glass display unit**, hob, sink, chimney, wardrobe run, TV cabinet.

- **2D:** parametric Konva drawing (carcass footprint, shutter divisions, handles, counter overhang, appliance symbols).
- **3D:** parametric Three.js geometry (carcass, shutters, counter, handles, appliance faces, glass), vertical position baked in (floor units, wall cabinets at mount height, hob/sink at counter height).
- **Runs** are length-parametric; **units** are fixed footprint.
- **Finishes (7):** White laminate / Ivory acrylic / Warm oak / Walnut / Sage / Celestial blue / Graphite acrylic (shutter colour, 2D + 3D).
- **Aluminium-glass fronts:** glass-capable units (crockery, `glassDisplay`) render a **black aluminium profile + tinted/fluted glass** front at **premium/luxe** grade (`isGlass`), and plain laminate below — a real showpiece that also carries a price uplift (see §6). Grade changes redraw the unit so the front swaps live.
- **Persona differentiation:** each customer carries an explicit `finish`, so the three homes read distinctly — e.g. Kapoor (premium) = graphite + aluminium-glass crockery/display; Mehta (standard) = white laminate; Reddy (standard) = walnut.

---

## 6. Materials & pricing engine (`materials.js`)

Every modular unit is costed from a **bill of materials** computed from its dimensions, so each unit has a real **price range**.

- **Boards, laminates, hinges, handles and glass:** each costed at a placeholder rate per sq ft or per piece, by type (particle board up to BWP marine ply; basic laminate up to PU; normal to soft-close hinges; SS, Gola and designer handles; plain, tinted and frosted glass with an aluminium frame).
- **Appliance brands:** hob (Kaff/Faber/Elica/Bosch), chimney (Kaff/Faber/Elica), oven+microwave (Kaff/Bosch), sink (SS/Quartz)
- **Loose furniture:** a material descriptor per model (fabric, leather, solid/engineered wood, etc.).

**Grades** = bundles of picks → **Economy · Standard · Premium · Signature**. `unitPrice = BOM(dims) costed with the grade's rates × MARGIN` (+ appliance brand price for hob/sink/chimney/tower).

**Board-selection intelligence** (`boardFor(def, grade)`): the board isn't chosen blindly by grade — it's chosen by **zone + grade**, reflecting real spec logic:
- **BWP marine ply is used only where there is water exposure — the kitchen base/counter (bottom).** Nowhere else.
- **Dry zones** (wardrobes, wall cabinets, TV, crockery, tower): **HDF is the default best**; **MDF** is a downgrade, **pre-lam** a further downgrade (Premium/Signature → HDF, Standard → MDF, Economy → pre-lam).
- Economy kitchen base falls back to MR ply.
This is why the quote shows "BWP marine ply" only in the kitchen and "HDF" in the bedrooms.

Result: a wardrobe's price ranges widely across grades, and so does the whole modular core. Rates are placeholder-credible — swap for HomeLane rate cards without touching logic.

---

## 7. The auto-plan (traced 3 BHK)

Opens with the shared 1883 sq.ft 3 BHK, traced as a **gap-free tessellation** (rooms tile edge-to-edge; balconies attach outside). Room sizes are close to the real plan; a few were nudged and the 3rd toilet merged so it tessellates cleanly (cohesion over exact mm).

Then, at load:
1. **`autoOpenings()`** — windows + the circulation ruleset above.
2. **`autoFurnish3BHK()`** — carpets, wallpaper accent walls (3D), and the **modular core** (L-kitchen with integrated hob/chimney/oven, wardrobes in bedrooms + dress, TV cabinet, crockery).
3. **`plotStyling()`** (after the SKU catalogue loads) — loose props (beds, sofa, dining set + chairs, coffee table, nightstands, plants, TV).

**Opening-aware placement (a system rule):** modular units sit only on the **longest clear stretch** of a wall — clear of openings on that wall **and of any door's swing arc, including doors on perpendicular walls** (`swingSpansOnSide` projects each door-swing keepout onto the wall and subtracts it). This is what keeps e.g. the **kitchen door unblocked** by a base run reaching into the corner. Loose props also avoid every door swing + placed modular footprint — nudged to a clear spot, or omitted rather than blocking a doorway.

**L-shaped kitchen (geometry-driven):** the kitchen finds its **long wall** (longest door-free run) for the base+wall runs + **hob + chimney**; puts the **sink under the window** on a perpendicular wall, **at the corner nearest the door** (`placeModCorner`); the **tall unit** on the remaining wall; and **never blocks the door wall**. Unlike bedrooms, **cabinetry may run in front of a window** (`opts.ignoreWindows` on `longestClearOnSide`/`placeModClear`) — as real kitchens do.

**Rule-based furnishing — zones + anchors, not fixed coordinates** (`furnishLivingDining`). The living-cum-dining room is split into a **living zone anchored to the TV** and a **dining zone on the far side**, so the two groups never collide:
- **TV sits on its cabinet** — centred on the `tvCabinet` unit, faced into the room, **lifted onto it in 3D** (`mountFt`).
- **Living group is built along the viewing axis** off the TV wall: sofa at a comfortable viewing distance facing the TV → coffee table midway → accent chair offset toward the room centre → rug under the group. The distance auto-shrinks (`fitDist`) if a door swing is in the way, and the whole group stays coherent.
- **Dining** goes to the opposite end, **parallel to and in line with the TV cabinet** (same centre line across the room). **Chairs tuck around its long sides facing inward** (`arrangeDining` reads the table's true rotated bbox; `DCHAIR_ROT` turns each chair toward the table). A blocked chair is **nudged toward the table before it's dropped** — the table seats its full **4 chairs**.
- **Glass display** sits on the wall by the **vestibule**, at that corner (`placeModCorner`), clear of door swings; crockery takes a different free wall.
- **Modular fix:** the crockery unit can no longer share the TV cabinet's wall (it picks a different clear wall), so the two never overlap.
- Facings use per-model conventions (`TV_ROT`/`SOFA_ROT`/`DCHAIR_ROT`/`BED_ROT`) tuned against the 3D view; the **accent chair facing is computed** to point back at the group from wherever it's offset.

**Bedrooms — bed decided first** (`planBedroom` → `placeBed` + `placeNightstands`). The bed is a **true Indian queen, 5' × 6'6"** (exact footprint via `fitW`/`fitD`, non-uniform scale in 2D + 3D). `planBedroom` **decides the headboard wall first**, picking the orientation that leaves a good wardrobe wall; it **never uses a balcony (slider) or window wall for the bed**, and `pickWardrobeWall` keeps the wardrobe off the entry/door wall where it can (clean foot wall → clear side wall → fallback). The **bed centres on its wall middle** when it fits clear there (else the longest clear run). **Per-room one-time overrides** live in `ROOM_LAYOUT` (`{bedSide, dropWindows, dresserSide, dressDoor}`) — e.g. Bedroom 2: headboard on the south wall, window removed; Master: bed centred on the east wall, dresser on the south wall, and the **dress door pushed to the south end** (via `dressDoor:'S'` + `addDoorPair`'s `endHint`). **Dress rooms hold the wardrobe only** — the **dresser lives in the bedroom the dress serves** (its `dresserSide` or a free wall), which fixes the wardrobe×dresser overlap in the small 6×8 dress. A **per-bedroom layout plan** (cached on the room) is computed once and shared by the modular pass (wardrobe) and the loose pass (bed), so they never fight over a wall:
- **Wardrobe is conditional:** a bedroom gets a wardrobe **only if no dress room serves it** (served = the dress the room is door-connected to, via `dressBedroom` — not merely wall-adjacent, so Bedroom 3 sitting next to the master's dress still gets its own wardrobe). The master, served by its Dress, carries **no wardrobe**.
- **Bed + wardrobe on coordinated walls:** the bed's **headboard tucks flush against the longest clear wall** (`BED_ROT`; placed then snapped to the wall face via the true rotated bbox), foot into the room, **two nightstands flanking the head**. The **wardrobe goes on the foot wall** (opposite the headboard) when clear, else another clear wall — never the bed's wall. (So Bedroom 3's wardrobe lands at the foot of the bed.)

**Z-order (2D):** `restackFloor()` keeps **rugs beneath all furniture** and **room floors beneath the rugs** (rugs `moveToBottom`, then rooms `moveToBottom`), so a carpet never renders on top of a modular unit — it reads as the bottom layer with everything sitting on it.

**Balcony frontage:** a wide living↔balcony wall gets a **run of up to 3 sliding panels** (`addBalconySliders`, spaced evenly across the shared segment; narrower balconies get 1–2), instead of a single door.

---

## 8. Live 3D view (`view3d.js`)

Built from the 2D layout: extruded walls with real door/window openings (lintels above doors, sill+header + glass for windows), parametric modular units, cloned catalogue GLBs, carpets, and wallpaper accent walls. Dollhouse camera; orbit / zoom / pan; view-only. IBL + ACES + soft shadows for a photoreal read.

**Lighting/materials tuned for readability** (so nothing washes out and white furniture doesn't vanish into white walls): a **strong directional key** (sun 1.75) over a **restrained ambient** (hemi 0.22) produces grounding contact shadows; **exposure 0.9** stops light neutrals clipping; walls stay warm off-white with `envMapIntensity` dialled back so the bright IBL doesn't flatten the big surfaces.

**What stands against a wall is set out to the wall's face** (14 Oct 2026). The 3D walls are 0.42 ft thick on the room's edge, and the 2D plan draws them thinner and lays units 3 px off the line. So in 3D everything against a wall sat about 26 mm into it, and thin pieces vanished: the TV's screen and the wall panel behind it.
- Only what vanished moves out to the wall's face: thin wall panels, and pieces of furniture such as the TV, which also stands in front of its panel. How far is read from the footprint in the plan.
- Cabinets stay where the plan lays them; a cabinet's back a little into the wall never shows. The first version moved every unit (14 Oct 2026). Lofts and top fillers are modelled as their front only, so side panels stood 26 mm proud of their lofts. Moved by its own wall, a corner unit's return also stood 26 mm inside the unit on the next wall.
- A wall-mounted piece also clears the thin panels already on that wall, so the TV stands in front of its panel.
- The dollhouse, the walk through, the quotation's pictures and the photoreal capture all show it.

**Balconies / sit-outs are open, not walled.** Rooms with `rtype==='balcony'` render as **open balconies** — a low solid parapet (~2ft) + a glass balustrade to ~3.3ft on every side, with short corner posts — instead of full-height walls, so you can see over/into them. Non-balcony rooms keep full walls + full corner posts. The parapet stops where a door or sliding door steps out onto the balcony.

**Walk through (`walk3d.js`).** The 3D view has two modes, *Dollhouse* and *Walk through* (a switch at the top of the view). Walk through stands you in the home at eye level (5'3", 62° lens), just inside the main door, looking in. The main door is the door from outside in the foyer, else the living, else a passage. A service room's, utility's, kitchen's or toilet's door from outside is the last choice, so a home with a service entrance starts at the front door. Between two doors of the same kind, the wider one is the main door.

| | |
|---|---|
| Look | Drag (mouse or finger). |
| Walk | Click or tap the floor, or a piece (you walk up to it): the shortest way round the furniture and through the doors, turning as you go. W A S D or the arrow keys (left and right arrows turn), Shift faster; the wheel steps forward and back. |
| Rooms | A button per room (one per name): you land in the corner, or just inside a door, that frames the room best, scored as the photoreal views are (units, furniture and the feature wall in view, nothing right in front of you). |
| Small plan | Top right: where you are, which way you look, the way you are walking. Click it to walk there. |

What is solid: walls, windows, balcony parapets, and anything that stands on the floor (units, furniture, plants), each with 6 in of body round it. Doors, sliding doors and openings are not; you stay on the floor of the home (the main door doesn't lead out). Where there is less than about 1 ft between pieces, there is no walkway: clicking beyond it says so and jumps you there. Ceilings, a ceiling light panel and a light per room are added for this camera only (Three.js layer 1), so the dollhouse, the quotation renders and the photoreal views are unchanged. The walk keys don't reach the 2D editor's tool shortcuts while you are looking at the 3D view.

Fixed with it: the feature wallpaper behind a bed or a display unit ran across any door or window in that wall (a master bedroom's door was papered over); it now stops at them.

**SketchUp-style wall cutaway.** Every tall opaque wall segment is tagged with its outward normal and collected in `scene.userData.walls`. Each frame, `cullWalls()` checks the orbit polar angle: on a **top/isometric view** (polar ≤ 1.0 rad) all walls show; when you tilt to a **horizontal, into-the-room view** (polar > 1.0), any wall whose outer face points toward the camera is hidden (`nrm · (camPos − wallCenter) > 0`), so you see inside the rooms. Quote-render snapshots force all walls visible (no cutaway).

**Procedural texture pass (for richer render snapshots):** flat colours read as washed-out white in snapshots, so materials now carry **cached procedural textures (canvas, no external images, `file://` safe)**: shutters get a **wood grain** tinted to the finish (oak/walnut) or a **faint matte speckle** (laminate/acrylic/graphite, with gloss finishes taking lower roughness + higher `envMapIntensity`); countertops get a **light engineered-quartz speckle** (`_woodTex`/`_matteTex`/`_stoneTex` in `modular.js`); the **floor** gets a **wood-plank texture** with grain + staggered seams (`floorTexture()` in `view3d.js`), repeat-scaled per room so plank size stays consistent. This is what makes the quotation's 3D gallery read as real materials.

**Wall paint + wallpaper:** each room carries a `paint` colour (all walls) and an optional wallpapered **feature/accent wall** (`setRoomDecor`, persona-tinted). 3D renders paint via a per-colour material and wallpaper via a **premium procedural texture** (`wallpaperMat`: subtle vertical reeding + tone-on-tone damask + a soft vertical sheen, canvas-generated, `file://` safe). Proposal accent walls are priced as **Services** (see §6).

**Feature wallpaper behind the hero pieces (3D visual):** after placing furniture, a `featureWalls()` pass drops a wallpapered panel on the wall **behind every bed (full wall) and behind each crockery / glass-display unit (a panel)**, in a deeper designer tone per finish (`featCol`). It always renders so the room reads richly *whether or not* it's in the proposal: if the room's decor already wallpapers that wall it's a charged **Service**; otherwise it's a free **visual prop** (pricing is untouched by this pass). Sits `eps` in front of the wall to avoid z-fighting with any accent underneath.

**Home decor services (5th quote category)** — `window.SERVICES` + `computeServices()`: **false ceiling** (₹/sq-ft ceiling), **painting** (₹/sq-ft wall), **wallpaper** (₹/sq-ft accent), **lighting** and **electrical** (₹/sq-ft floor), computed off the plan's areas per room, discounted at the services' band. In the **quotation** they render as their own itemised **Home decor services** section positioned **after the core modular and before the loose furniture**, plus a summary line in the totals + the side panel. Not high-fidelity in the view — real in the number.

**Services are OPT-IN, surfaced from the brief** (`setRoomDecor` + `roomsForScope`). The base "frame" is an **uncharged builder pale paint** (`#f2efe6`) on every wall, at no charge. A service is added only where the customer's expectation features it, via the persona's `signals.decor` profile (or later, per-room by the designer):
- **Wallpaper is the standard bedroom default** — every persona gets it on the feature (bed-head) wall of each bedroom, in **dry rooms only** (never kitchen/toilets); it reads as the better-than-paint, refreshable upgrade.
- **False ceiling + lighting scale with aesthetic ambition:** Saver (Mehta) skips them (value / local / defer); Analyst-Sprinter (Reddy) takes a **standard package** (living + kitchen); Visionary (Kapoor) takes the **full set** + designer painting.
- `decor` scopes: `'all'` (dry+wet habitable), `'dry'` (living/bed/dress — wallpaper zones), `'bedrooms'`, or an explicit list (`'living'`/`'kitchen'`/`'master'`/room labels).
- **Persona budgets re-pegged** to land the blended discount **mid-band** with the new opt-in scope: Mehta ₹10.5L · Reddy ₹11.5L · Kapoor ₹18L payable.

**Per-room editor (`roomProps`)** — clicking a room turns the right panel into that room's editor: dimensions, a **Home decor services** block (False ceiling / Lighting / Wallpaper / Designer paint / Electrical as **On/Off toggles with the room's live cost** + a room services subtotal), **wall-paint swatches**, and an **"In this room"** list of its modular units + loose pieces. `toggleRoomService()` / `setRoomPaint()` re-price instantly (quote + panel) and refresh the 3D if it's open — so a designer can add/remove a service on a specific room live in conversation.

---

## 9. BOQ, budget reconciliation, quotation

**The axis is ACCEPTED vs RECOMMENDED, not modular vs everything-else.** The quote is *not* modular-only. What lands in the quote total is everything the customer **accepted** (asked for / agreed to, captured from the transcript), and that is a *combination* across all three product types:

- **Zone A — In the quote (accepted, the price the customer pays):**
  - **Modular** (kitchen, wardrobes, built-ins) — effectively always accepted.
  - **Accepted home-decor services** — the services they agreed to (`signals.decor` → `computeServices()`).
  - **Accepted loose furniture** — items in `signals.wants` (e.g. Rao's `['w_bed','w_dining']` → master bed + dining). Priced into the low-discount "other" bucket in `quoteTotals()`, so they carry the same light discount as appliances/services. Only the **first placed instance** of a wanted id is accepted (a request for "a bed" = the master; the other bedrooms' beds become recommendations).
  - Plus appliances and the design & PM fee.
- **Zone B — Recommended for you (optional, outside the total, no acceptance needed):**
  - **Recommended loose furniture** — anything auto-placed that wasn't in `wants` (sofa, rugs, styling, the extra beds). Derived: `sku.accepted === false`.
  - **Recommended services** — authored per persona via `signals.decorRecommend` (`computeRecServices()`), costed only in rooms that don't already have that service accepted. e.g. Mehta: cove ceiling + lighting in the living they skipped.
  - Rendered as the **"Recommended for you"** section, signed by the designer, clearly not in the price.

Tagging: `addSku(id, accepted)` sets a node `accepted` attr — auto-placement uses `wants` membership (first-instance rule); a manual palette add passes `accepted:true` (a deliberate designer choice). `buildQuoteData()` carries the flag; accepted loose shows inside the room-by-room build, recommended loose in Zone B.

**Phasing is a third, separate axis** (see below): Phase 1 / Phase 2 stages the **accepted** scope over time (rates held 6 months). Recommendations are never "Phase 2" — they are optional add-ons until accepted.

- **Panel:** `Modular units` (count) · `Design & PM fee` (₹) · `List (pre-discount)` (₹) · `Furnishing (optional)` (₹, shown separately) · **`Customer pays (incl GST)`** (₹, the headline the customer sees).
- **Fit to budget / Reset to Premium → live materials calculator (`openReconcile()` + `overrideGrade()`):** both open a transparency + hand-tuning view. Fit-to-budget first auto-reconciles (greedy: Premium → Standard → Pre-lam, biggest-saving step first, no items removed), then the modal lists **every modular unit with a material-grade dropdown** (Pre-lam / Standard / Premium / Signature); appliances show "Appliance · fixed" (grade-invariant price). Changing any unit calls `overrideGrade()` which re-prices that unit + the design and updates the KPIs **in place** (All Premium · Current total · Target · vs-target · Saved) and the ₹-delta-vs-Premium per row. So the designer can push individual units to different materials like a calculator, not just accept the auto result. Closable. (The persona-driven discount still lands the customer-facing number; this moves the *list*.)
- **Customer quotation** (`View customer quotation`) — a **world-class, presentation-grade document that is one shared view**: the designer walks the customer through the exact page the customer receives. `buildQuoteHTML(customer, renders)` + `openQuote()` + `sendQuote()` in `editor.js`; scoped stylesheet in the `QUOTE_CSS` const.
  - **Type system (tuned for on-screen reading, not the brand's Lato-only rule):** **Fraunces** (warm editorial serif) for the hero and section headlines + **Inter** (best-in-class screen sans) for body/labels, with **tabular numerals** so all money aligns. Imported in `editor.html`. Colours stay HomeLane: Royal Blue `#284180`, Crimson `#E71C24` (accent only), Warm White, Light Royal tint. Real **HomeLane logo + Gem** assets (`assets/hl_logo.svg`, `assets/hl_gem.svg`, copied from the brand skill) instead of a fabricated mark.
  - **Purpose-led summary (not materials):** the hero headline + lead + a checkmark "Everything you asked for" list are driven by a per-customer **`purpose:{head, lead, points[]}`** authored in `brain.js` (derived from each brief's *life-goal*, never the spec). This is the convincing layer: it reflects back why the customer came and shows the home delivering it.
  - **3D renders (snapshot path):** `captureQuoteRenders()` in `view3d.js` renders the live Three.js scene off-screen (`preserveDrawingBuffer:true`) to JPEG data-URLs — one **hero dollhouse** shot + angled per-room shots (Kitchen, Living cum dining, M. Bedroom, Bedroom 2). Shown as the hero image + a "Your home, in 3D" gallery. Safe to call from 2D or 3D; builds a scene only if none exists and disposes it after. (True photoreal AI renders need a backend/image-model; the layout keeps render *slots* so those drop in later.)
  - **The number, customer-forward:** a Royal-Blue **investment band** with the payable as the big Fraunces number and value framing (*"you save ₹X (Y%) on the list price of ₹Z"*), plus a 4-tile **promise strip** (10-year warranty · 8-10 weeks · one project manager · every line itemised).
  - **Room by room (line items kept, grouped by type):** one collapsible `<details>` per room with room total + unit count; tap to reveal unit-level name/material/price. `buildQuoteData()` **groups modular units by type within each room**, so the customer sees one understandable line per unit ("Kitchen base + counter · 2 sections", "Wall cabinets") instead of every L-shape segment priced separately. Grouping is display-only; `quoteTotals()` still prices off raw nodes so the number is unchanged. Followed by the itemised **Home decor services** block.
  - **Totals block (full transparency):** Modular → Appliances → Home decor services → Design & PM → **List price** → **Your HomeLane saving (% blended)** → **You pay, all in** (Fraunces headline) → *inclusive of GST @18% (₹…)*. Then optional **Recommended furnishing** and a **"What happens next"** panel (staged payments · rates held 6 months · fully configurable).
  - **Phase 1 / Phase 2, live (accepted scope only):** a **"Phase it, if you'd like"** control under the totals (`applyPhase()`) stages the **accepted** investment over time. The core (modular + appliances + design) is always Phase 1; the deferrable accepted buckets are **home decor services** and **furniture & furnishings** (both default Phase 1). Two toggles move each to Phase 2 and the **Pay now · Phase 1** / **Phase 2, when you are ready (rates held 6 months)** figures recompute instantly; each moves at its discounted value (`× (1 − dOther)`). Recommendations (Zone B) are **not** part of phasing.
  - **Take-home email (ZeptoMail, proper loop):** `emailHTML(V)` is a single Outlook-safe template (600px, table layout, MSO attrs, bulletproof CTA, HomeLane brand strip, per `hl-zeptomail-email`) used two ways: `buildEmailHTML()` fills **real values** (hero render inlined) for the in-tool **"Preview email"** (rendered in an isolated `<iframe>`), and `emailTemplateHTML()` emits the reusable **`{{token}}` template** saved at `prototype-3/emails/quotation_email.html`. The email is **purpose-led and signed by the human designer**. **"Send via ZeptoMail"** (`sendViaZepto()`) composes the exact ZeptoMail template-API payload (`template_key: quotation_takehome` + `merge_info` for all 16 fields) and confirms the send, logging the payload for backend wiring; **"Copy HTML" / "Copy template"** hand off the artifacts. `hero_image_url` is a hosted CDN URL in the token template (email clients strip `data:` URIs); the tool inlines the render only for preview.
  - **Print:** `printQuote()` force-opens every room `<details>` then `window.print()` so the saved PDF carries the full unit-level detail; a scoped `@media print` block hides the app + controls. The legacy `sendQuote()` (purpose-led `mailto:`) remains as an interim client-side send.
  - **Presentation deck (present live + email it):** `buildDeckHTML(renders)` produces ONE self-contained, brand-styled client-pitch deck (Fraunces + Inter, 3D renders inlined). From the quote's **"Present ▶"** button, `presentDeck()` shows it full-screen in an isolated `<iframe>` for a live walkthrough (← → / space / click, page counter). Slides: cover (hero render + customer + designer) → brief/purpose → room-by-room (render + accepted line items) → investment (payable + value framing + trust tiles, Royal Blue) → recommended (optional) → close (Crimson CTA). All customer-facing, designer-credited, no tool/AI language.
  - **The presentation IS the email (no standalone HTML download):** present mode's action is **"Email presentation"** (`emailFromDeck()` → `previewEmail()`). The email body carries the presentation content: hero render + purpose + a **"Your home, in 3D" room-render gallery** (`emailHTML` now takes `galleryHTML`; `{{rooms_gallery_html}}` in the token template) + the numbers + CTA. On **"Send via ZeptoMail"** the payload sends this as `htmlbody` **and attaches a PDF** of the deck (`attachments:[{name, mime_type:'application/pdf', …}]`; the backend renders deck→PDF). **"Save PDF"** (`printDeck()`) prints the paginated deck (`@media print`, one slide per landscape page) so the designer/backend has the file. The compose bar notes the attachment (📎 HomeLane-Presentation.pdf).

---

## 10. Pricing, margin & discounting model (BUILT — calibrated to real quotes)

Calibrated against the shape of two real HomeLane quotes. The structure — **high list (margin baked) → design & PM fee → large discount → GST-inclusive payable** — is now wired end-to-end.

**Category separation** — commercial buckets, priced and shown differently:
1. **Modular (core build)** — the quote. Everything the materials engine costs, at grade.
2. **Appliances** — hob / chimney / sink (fixed brand prices), broken out as their own line.
3. **Design & project management fee** — see below.
4. **Loose furnishing (optional)** — resale, shown outside the quote.
5. **Home decor services** — see section 11.

**Knobs (in `materials.js`):**
- `MARGIN`: raw material cost to commercial **list** price. Deliberately high so the discount off it is *real* (HomeLane lists heavily and discounts back).
- `DESIGN_FEE_PCT`: the **Design & Project Management fee**, a share of the modules list, in line with the real quotes. Applied to modules only, not appliances.
- `GST_PCT = 0.18`: the payable is **GST-inclusive** (as in the real quotes).
- **Per-bucket discount ranges**: each product type has its own band; the pick inside the band is **calibrated to the customer's budget + expectations** (`currentParams.budgetStrictness`, 0 to 1): a price-sensitive customer gets the deeper cut, a premium one the shallower.
  - `DISC_MOD_MIN`, `DISC_MOD_MAX`: modular, *solved to the budget* then clamped to its band.
  - `DISC_LOOSE_MIN`, `DISC_LOOSE_MAX`: accepted loose furniture, picked inside its band by strictness.
  - `DISC_HDS_MIN`, `DISC_HDS_MAX`: home decor services, picked inside its band by strictness.
  - `DISC_APPL`: flat on appliances + design/PM fee.

**`quoteTotals()` (in `editor.js`)** computes the commercial stack:
- `modules` = Σ modular (excl. appliances); `appliances` = Σ hob/sink/chimney; `acceptedFurn` = Σ accepted loose; `services` = accepted HDS; `designFee = round(modules × DESIGN_FEE_PCT)`; `listCore = modules + appliances + services + acceptedFurn + designFee`.
- Each non-modular bucket is discounted at its own rate → `otherAfter`. **Modular** is then *steered to land the payable on `budgetPeak`* and clamped: `dMod = clamp(1 − (budget − otherAfter)/modules, DISC_MOD_MIN, DISC_MOD_MAX)`.
- `payable = modules×(1−dMod) + otherAfter`; the **blended** `disc = 1 − payable/listCore` emerges. `gst = payable − payable/1.18`.
- Premium personas can hit the modular cap and sit slightly above `budgetPeak` (shown as *"within your range"*); the designer reconciles via Fit-to-budget, or the budget is re-pegged.

**Material flavours (`GRADES`):** `Pre-lam` (economy: pre-laminated board on dry units via `boardFor`, MR/BWP still on wet base) · `Standard` (MR/MDF) · `Premium` (BWP/HDF, tinted glass) · `Signature` (acrylic, float glass). A persona can pin a grade with `signals.grade` (e.g. **Mehta = `economy` → a pre-lam value build**, well under the premium build), giving genuinely different pricing flavours across customers.

**Verified per-persona:** each sample customer lands on or just under their budget with a real discount on every bucket. Reddy hits the modular floor and lands just under his budget, the "every customer gets a real discount" behaviour. His starting grade was also corrected Premium to Standard, since his brief is explicitly budget-tight.

**Loose furnishing margin.** A different (reseller) margin, and optional — never in the core quote; upsell only.

**Everything is a knob:** material rates, `MARGIN`, `DESIGN_FEE_PCT`, `MAX_DISCOUNT`, per-persona `budgetPeak` → all data, so we can tune how a quote feels for different customers.

---

## 11. Home decor services (to track — not built)

Additional service line items to model later, each with its own pricing basis + margin, tracked **separately from modular and furnishing**:
- **False ceiling** (₹/sq.ft), **painting** (₹/sq.ft), **lighting** (per-point + fixtures), plus electrical, plumbing, civil/tiling, curtains/blinds as needed.
- These become their own quote section ("Services") so the customer sees core build vs furnishing vs services distinctly.

---

## 12. Known limitations / caveats

- Prices, tier multipliers and material rates are **placeholder-credible**, not HomeLane rate cards.
- The circulation ruleset keys off `rtype` tags set for **this** plan; a new imported plan needs role tags (from the brief, or inferred).
- Loose props are **visualization props**, fixed-price (not grade-varied); reconciliation acts on the modular core.
- Auto-furnish is **template + rule driven**, not a design optimizer. Pieces align to anchors (TV→cabinet, chairs→table) and face by **per-model conventions** (`TV_ROT` / `SEAT` / `DCHAIR_ROT`) tuned against the 3D view — swap-in of a new GLB may need its facing constant re-tuned once.
- 3D near-wall occlusion is handled by the **SketchUp-style cutaway** (camera-facing walls hide on horizontal views; §8); windows still don't reserve furniture clearance (only door swings do).
- **Photoreal renders** are not generated in-tool: the 3D snapshots are real-time WebGL, not photoreal. The intended simple path is screenshots (corner angles) → an image model (img2img / depth-ControlNet) → drop into the existing render slots; needs one network hop (backend), so it's out of the `file://` prototype.
- **BOM is computed but not exported; no cutlist.** `computeBOM` derives per-unit material quantities for pricing, but there's no exported BOM document or panel-level cutlist yet (both are buildable from the parametric geometry — see §13).
- Traced plan is a faithful **approximation** (~2037 sq.ft vs 1883), tuned to tessellate.

---

## 13. Not yet built (next candidates)

- **Production export — per-unit BOM + panel-level cutlist** (and HDS quantities), generated from the parametric geometry (`buildModule3D`/`computeBOM` already know every panel's size, board via `boardFor`, edge-banding, hardware). The clear next feature for a factory hand-off.
- **Photoreal renders** via the simple path: capture corner screenshots per room → image model (img2img / depth-ControlNet, structure-preserving) → auto-fill the render slots. Needs a thin backend endpoint (one network hop).
- **Live AI intake:** today the brief/persona are pre-authored per customer (deterministic). A live model would extract the structured brief from a real store-visit transcript. (The Brief UI, pipeline stages, and auto-fit that consume it are built.)
- **Present mode:** hide the designer's side-panel cockpit (persona, Fit-to-budget, reconciliation) during a live customer walkthrough, so even the operator screen is customer-clean.
- **One-way OMS sync** (design → OMS) at production hand-off; **true ZeptoMail send** server-side (the tool already composes the payload + PDF attachment).
- Generalized role-tagging so the ruleset/auto-furnish work on any imported plan; loose-prop de-confliction + grade-varied loose; editable rules/rate-card panel; more SKUs / finishes.

---

## 14. End-to-end flow & progressive-intake ontology (design intent — to build)

The full journey from first contact to a reconciled quote. **Documented here; not built yet.** Prototype intent: **deterministic** — a few pre-authored sample customers (canned transcripts + persona blends) shaped as the real data contract, since the canvas runs from the filesystem with no live LLM.

### 14.1 Progressive intake is an ONTOLOGY, not a funnel

Model the intake as a graph of **entities + relationships**, not a one-way pipeline. Conversations are an **open class** — more can attach to a customer at any time, even after the design is done. Some change the design; many only inform **how to handle the customer** (relationship intelligence). Because the graph holds both what the sales champ *captured* and what the designer *delivered*, it can also surface an **alignment signal** (how well the two are doing their job vs what the customer actually said).

**Entities**
- **Customer** (account/ID) · **Household / occupants** (who lives there, e.g. toddler + grandparents).
- **Staff:** **Sales champ**, **Designer**.
- **Conversation** (open class; subtypes): *First call / Salesforce record* (intent, meeting date), *Sales-champ call* (floor plan, budget signal, occupants, visit date), *Store visit transcript* (the big conversation), *Follow-ups* (ongoing).
- **Signals** extracted from conversations: budget range/peak, **explicit wants**, style prefs (quartz/granite, gloss/matte/pre-lam), floor plan, occupants.
- **Persona blend** (weighted %: Visionary / Saver / Analyst / Sprinter).
- **Design parameters** (grade bias, uniqueness, budget strictness, speed).
- **Plan** · **Design draft** (core modular + loose L1 + loose L2) · **Quote**.
- **Alignment signal** (meta): compare captured intent ↔ delivered design.

**Relationships**
- Customer *has* Household; Customer *accumulates* Conversations.
- Sales champ *runs* the calls; Designer *runs* the store visit + the design.
- Conversations *yield* Signals and *derive* the Persona blend.
- Persona blend (+ explicit wants + budget) *sets* Design parameters.
- Design parameters *drive* the Design draft; the draft *is priced as* the Quote.
- **Explicit wants → Loose Layer 1** (requested); **Persona/recommendation → Loose Layer 2** (recommended).
- Sales-champ capture ↔ Designer delivery *measured by* the Alignment signal.
- Follow-up conversations *enrich* the customer relationship view (may not change the draft).

### 14.2 Persona → design levers (tunable)

Blend weights combine (weighted average) into levers: **grade bias** (Economy…Signature start), **uniqueness** (statement SKUs, accent walls, decor density), **budget strictness** (how hard reconciliation pushes), **speed** (package defaults vs bespoke). e.g. Saver → economy start + tight budget + aggressive reconcile; Visionary → Signature + unique SKUs + flexible; Analyst → detailed material mix, mid-grade, shows comparisons; Sprinter → standard defaults, fewer choices.

### 14.3 Auto-fit + the "Design Reveal" (BUILT — `reveal.js`)

The **wow moment**: the tool loads to the **empty shell** (walls / doors / windows only — no furniture or modular), and a "✨ Design reveal" button (top bar) **builds the whole design from blank**, staged and narrated — `designReveal(id)`.

**Blank-canvas flow (the reveal genuinely constructs):**
- **On load:** `buildPlan3BHK()` + `autoOpenings()` only → the empty flat. `buildDesign` is *not* called; the SKU catalogue still preloads in the background (`window.SKUS_READY`) for the palette + the reveal. Panel/summary read zero — a clean "ready to design" state. Manual placement from the left drawer works on the blank canvas.
- **On reveal:** `clearDesign()` strips back to the shell → `selectCustomer()` sets the persona → `await SKUS_READY` → **`buildDesign()`** places the whole design (modular core + accent walls + rugs + loose) at the persona's grade/finish → the pieces are hidden, then **faded in, staged in room order** (kitchen → bedrooms → living → loose + rugs) with Konva opacity tweens.
- After the reveal, everything is fully editable. Re-running (Replay / another customer) clears and rebuilds cleanly.

**Perception play — the designer is the expert, the platform is invisible.** The reveal + the quotation are the two *customer-facing* surfaces, so both credit a **human designer** and carry none of the machinery. To the customer it reads as "my designer did all this"; the auto-fit / persona blend / reconciliation stay in the designer's side panel (their cockpit).
- A **designer card** (top-left) presents the **human designer** (`CUSTOMERS[id].designer`, a named designer per sample customer) with an initial badge and "Your design expert · HomeLane", then the customer name, the finish, and the customer's **own words** ("What you told me" chips from `mustHaves`). The old Visionary/Saver/Analyst/Sprinter **percentage bars were removed** from this card (they exposed the algorithm).
- A **narration strip** updates each stage with a line **authored per customer** (`CUSTOMERS[id].narrate`) tying each decision to what they *said*, in the designer's first-person voice. Opening line and closing are designer-voiced; "discount" is worded as **"HomeLane saving"** (not "blended discount").
- The finale **counts the headline from list down to payable** and lands on the persona's budget: *"Your home, designed around you"*, with the payable, the HomeLane saving, on budget, incl. GST.
- **Reveal → quote continuity:** the closing keeps the number on screen, adds a designer handoff (*"{designer} has your full quotation ready — let's walk through it together"*) and a primary **"See your quotation"** step that flows straight into the world-class quote (`openQuote()`; renders captured on open), plus a secondary **"Walk through in 3D"**. The Skip control becomes **Replay**. The **quotation** reinforces the same human credit: masthead *"Prepared for … by {designer}, with {rm}"*, footer *"Designed for you by {designer}"*, and the take-home email is signed by the designer. No "SpaceCraft / AI / auto-fit" language on any customer-facing surface.
- *Next for the perception play:* a true **present mode** that also hides the designer's side-panel cockpit (persona selector, Fit-to-budget, reconciliation) during a live walkthrough.

**Robustness:** a run token cancels any in-flight reveal on Skip/Replay. **Skip** = "show me the finished design now" — `stopReveal()` builds it instantly if the reveal hadn't yet, reveals everything at full opacity, and refreshes the panel. `selectCustomer()` stays instant (for editing a built plan); the reveal is the explicit showpiece.

### 14.4 Budget reconciliation ladder

1. **Auto material re-grade** (built) — re-grade modular to hit target, no items removed.
2. **Broad customer questions** (new) — ~4–6 yes/no prompts ("granite instead of quartz?", "laminate instead of acrylic in bedrooms?", "buy appliances separately?") → each maps to a bundle of material/scope changes → re-price.
3. **Guided removal / replacement** (new) using a **removability hierarchy**:
   - **Anchor (never remove):** kitchen base+counter, wardrobes.
   - **Re-grade first:** all modular.
   - **Swap material:** quartz↔granite, glass/laminate.
   - **Removable → "buy separately":** crockery unit, hob/chimney/oven, TV unit.
   - **Always optional:** loose furniture (already outside the quote).
   The system recommends actions in that order and never touches anchors.

### 14.5 Generalized floor-plan tracer (last)

Ingest any floor-plan image → trace rooms → assign room **roles** → apply the same tessellation + doors/windows ruleset + auto-fit built for this plan.

### 14.6 Build sequence

1. **The brain — BUILT** (`prototype-3/js/brain.js`): 4 sample customers (Mehta / Kapoor / Reddy / **Rao**) as intake-ontology records (Salesforce → sales-champ call → store-visit transcript → **bulleted brief** → signals → persona blend); `deriveParams()` maps the blend + signals → design parameters (start grade, finish, counter, uniqueness, budget strictness, speed, budget target, explicit wants). Top-bar **Customer** selector applies the persona (grade + finish + budget target) to the plan; **Brief** button opens the redesigned brief.

**The Brief (`openBrief()`) — a structured, sales/designer-facing customer story.** Rebuilt from a data-dump into a beautiful two-part document (Inter + Fraunces, `BRIEF_CSS`): a fact-tile snapshot (who lives here · budget · what they came for), then **"Who they are"** — the purpose headline + lead, their **way of life** (bullets), style chips, and an elegant **persona read** (dominant archetype + one-line description + blend bars) — then **"What this means for us to deliver"**: Non-negotiables (chips) + grouped cards for The build (room by room), Materials & finish, Home decor services, Furniture, and Commercials. The **store-visit transcript is collapsed by default** (a `<details>` fold), not dumped inline. It prefers the structured `brief` object where present (Rao) and **derives every section for the other personas** from `signals` / `narrate` / `decorRecommend` / `salesCall`, so it reads richly for all four.

**Pipeline stages + customer picker.** Customers now carry a lifecycle **stage** — `isa` (New lead, ISA call only) → `sales` (Qualified, ISA + salesperson call) → `visit` (Store visit done, design-ready) — inferred from which fields exist (`custStage()`), or set explicitly. Four **earlier-stage dummy leads** were added in `data/personas.js` (two with ISA + sales calls; two, Menon among them, ISA only) alongside an `isa` conversation field; the original four are unchanged. Pre-design leads have no `signals`/`persona`, so `selectCustomer()`, `quoteTotals()`, `computeRecServices()` and `designReveal()` are all null-safe: selecting a lead clears to the shell and shows a stage note; the reveal explains "no store visit yet." The top-bar customer control is now a **searchable picker** (`openCustomerPicker()`): a button showing the current customer + stage chip opens a modal that filters by **name / customer ID / project** and lists everyone sorted by stage with colour-coded badges. `openBrief()` branches on stage — full brief for design-ready customers, a lead view (ISA call, sales call, next step) for earlier stages.
   - **The transcript → brief → auto-fit pipeline** (the intended production shape): **Rao** is the worked example — a **~3,000-word synthetic store-visit transcript** (wife + husband + sales champ + designer; the full vignette walkthrough, material library, quartz/granite, membrane/acrylic/PU/veneer, Blum/Hettich, hinged/slider/glass wardrobes, lifestyle probing, budget/phasing) is **distilled into a sharp bulleted `brief`** (Lifestyle · Budget · Style · Materials · Modular · Services · Loose · Appliances · Non-negotiables) — the durable, auditable **instruction input to the auto-fit**. The Brief modal renders the transcript **and** the extracted brief ("Design instructions — extracted from the store visit"). In a live product a model does the extraction; here the `brief` + `signals` are authored together so they stay consistent. Rao auto-fits to premium · oak · quartz · membrane intent · wallpaper (living + all bedrooms) · false ceiling (living + kitchen + bedrooms) → **a payable on its budget**. (Signals captured but not yet reflected in geometry: **slider** wardrobe variant, **membrane** as a distinct shutter render — future.)
2. **The wow** *(next)* — fuller profile-driven auto-fit (persona picks SKUs/decor density; explicit wants → loose Layer 1; `speed`/`uniqueness` in play) + the animated placement gimmick.
3. **The close** — reconciliation ladder steps 2–3 + removability engine.
4. **Later** — generalized tracer.
