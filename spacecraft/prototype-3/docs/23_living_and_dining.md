# Living and dining: the standard practice

**Status:** proposed 9 Nov 2026 from PD's brief of the same day. It is not built yet; PD to confirm. Once built, it replaces sections 1 to 8 of `07_space_rules.md` for living and dining.

**Applies to:** SpaceCraft v3 (the designer canvas) and v4 (the design agent, and v4 for visitors). One set of rules in the shared canvas and engine; only the way in differs. v5 is out of scope (PD, 9 Nov 2026).

**The goal:** delight. Each living and dining is one designed room: one theme, one hero wall, and everything else placed round it.

---

## The order

1. Read the room: one room or two, and its doors, windows and openings, before anything is placed.
2. Pick the theme.
3. The TV wall: the primary sell.
4. A single-door glass cabinet on either side of it, only where the wall takes both.
5. The sofa, across from the TV (a prop).
6. The dining set (a prop).
7. The crockery unit.
8. The pooja unit, last.
9. The props that dress it: centre table, side tables, rug, plants, art, lamps.

The walkway and door checks run throughout, as today.

---

## 1. Read the room

- **One room or two.** Living and dining are one room unless a solid wall separates them completely. A wall with a door in it makes them two rooms. An opening, an arch or no wall at all makes them one room.
- **Fenestration first.** Before anything is placed, read:
  - every door and its swing, the main door, balcony sliders, windows (sill and head) and openings;
  - the ways through, from the main door to each door and opening.

  What's left is the usable room: its **solid wall stretches** and its **free floor**. Nothing is placed before this.
- **No placement preferences beyond the TV wall.** The dining set needn't be near the kitchen, and the sofa needn't be near the main door. Where the TV wall can go decides the rest.

## 2. The theme

- **Chosen before anything is placed.** It sets every finish and colour in the room:
  - the wall paint or wallpaper;
  - the TV wall's panelling (texture and colour), its base unit and its extras;
  - the glass cabinets' frame;
  - the sofa's fabric or leather and its colour;
  - the dining set;
  - the crockery and pooja finishes;
  - the props.
- **Four themes to start** (draft contents in the table below):
  - Modern minimal;
  - Rustic;
  - Indian contemporary;
  - Indian classic.
- **How it's chosen.**
  - In v3, the designer picks it; the brief's look suggests one.
  - In v4, the family says yes or no to a photo of each theme. Customers never pick materials by name.
  - v4 for visitors' colour stories become these themes for the living and dining.
  - Done for v4 for visitors (14 Nov 2026, PD: "enhance the baseline version significantly"): the eight themes in `js/living_themes.js` are its whole-home looks, a home's own picked by its size. For a whole home each theme also names its counter style, each bedroom's wardrobe (never the kitchen's colour) and each bedroom's feature wall. In v3 they still wait on `window.SC_LIVING_STANDARD` and PD's pick.

**Draft themes**, from what the catalogue has today. Pictures decide; PD to change:

| | Modern minimal | Rustic | Indian contemporary | Indian classic |
|---|---|---|---|---|
| Walls | Greige paint | Sand Beige paint, textured accent | Warm Taupe paint, Indian-motif wallpaper on one wall | Terracotta or Ochre paint, Indian floral wallpaper accent, mouldings |
| TV wall panelling | Flat or grooved (Linea), Slate Grey and Linen | Fluted wood (E3), Teak or Natural Oak | Walnut panel with jaali, brass detail | Beaded or carved panel, dark Teak |
| Base unit | Hanging console | Floor console with open shelves | Floor console | Floor console with drawers |
| Extras | Hidden light, one open shelf | Open shelves, slats | Jaali, a lit niche | Beads, mouldings |
| Glass cabinets | Black aluminium frame | Wood frame | Walnut frame | Teak frame |
| Sofa | Grey or charcoal fabric, track arms | Camel or mocha, wood legs | Teal, mustard or ink blue fabric | Chesterfield, mocha or rust leather-look |
| Dining | Black or oak, slim | Solid wood, cross-back chairs | Marble top, dark walnut | Carved wood or marble, gold legs |
| Crockery | Low sideboard, handleless | Tall, oak, glass doors | Low sideboard, fluted fronts | Tall, teak, glass doors |
| Props | Marble centre table, one plant, abstract art | Walnut centre table, jute rug, terracotta pots | Brass lamp, Indian art, rust rug | Carved centre table, brass, red rug |

## 3. The TV wall: the primary sell

- **The wall.** The longest solid stretch with a sofa able to face it at 5 to 11 ft. Rule out:
  - doors, windows and openings;
  - door swings;
  - the floor kept in front of the main door and the ways through.
- **The preset.** The TV wall is always a preset, made of:
  - **panelling:** wood panelling set round the TV (not just a single back panel), made to the wall;
  - **a base unit:** on the floor or hanging, by the space in front and the budget;
  - **extras, by theme:** shelves, jaali, "tipatti", a textured wallpaper accent, or custom work such as beads.
- **How presets are made (the lower-compute way).** The presets are made ahead, per theme, in width bands, for example 1500, 1800, 2100, 2400, 2700 and 3000+ mm. At design time SpaceCraft only looks one up:
  - it takes the theme's widest preset that fits the wall's clear stretch, with 100 mm at each end;
  - it makes the panelling to the wall;
  - it centres the preset on the sofa's line.

  Combining parts into presets happens once, when they are made in SKU Creator, never per design. Until each theme has its presets, the test rooms put them together from today's parts.
- **Floor or hanging base.** On the floor when the sofa is at least 6 ft from it, else hanging. The theme may prefer hanging.
- **Budget.** The preset is never cut, since the TV wall is the primary piece. A lean budget takes the plainer preset of its band: panelling and base without the extras.

## 4. Glass cabinets either side

- **A single-door tall glass cabinet on each side of the TV wall,** in the theme's frame, for grandeur.
- **Both or neither,** and only where the wall takes the preset, two 450 mm cabinets and clear ends.
- **Most homes can't.** Then the room simply goes without.

## 5. The sofa (a prop)

- **Across from the TV wall,** 5 to 11 ft from the TV wall's face to the sofa's front. Where it lands in that band depends on the room: the distance that keeps the walkways and leaves the most floor for dining.
- **Size by the room:**
  - a compact 3-seater (about 1800 to 2000 mm) by default;
  - a full 3-seater, then one with a lounger or an L, as the room grows;
  - a 2-seater where it's tight.
- **A prop.** It's shown in the theme's fabric and colour, but not quoted (PD, 9 Nov 2026). The family can add it to buy.

## 6. The dining set (a prop)

- **A 6-seater by default:** two chairs on each long side and one at each end.
- **Up or down by space:**
  - an 8-seater where the floor takes it (none in the catalogue yet);
  - else 4 seats, then 2.
- **Where:** on the floor left after the TV wall and the sofa, with 2 ft round it for the chairs, keeping every walkway.
- **Not tied to the kitchen.**

## 7. The crockery unit

- **After the dining set,** on a free solid wall of the room, near the dining set.
- **Two kinds, by the wall left and the theme:**
  - a tall double-door unit with glass doors (900 mm);
  - a low sideboard, about 3 ft high, with several fronts (600 to 900 mm, joined to the wall's length).

## 8. The pooja unit, last

- **Only when the family asks for one** (PD, 9 Nov 2026).

- **Where:** on a free solid wall of the room, the foyer or the passage, never on a wall shared with a toilet, with 3 ft in front.
- **If no wall is left,** it's left out with a note.

## 9. Props

- **What they are:** centre table, side tables, rug, plants, art and lamps, all themed, there to delight.
- **Never woodwork:** they don't count toward the woodwork.
- **Shown, not quoted** (PD, 9 Nov 2026). This covers the sofa, dining set, centre table and side tables. The quote is the woodwork, the TV wall and the services; the family can add any prop to buy.

## The checks, unchanged

- **Walkways:** 3 ft is the aim, 2.5 ft the minimum.
- **Main door:** its landing kept clear.
- **Openings:** nothing in a door's swing or an opening.
- **Clashes:** the design check's must-haves still hold:
  - one tall glass unit, which the flanking pair is exempt from as one composition;
  - the floor in front of the TV kept clear.

## What this retires

- The two planners (a "standard" layout for rooms 14 ft both ways, zones for the rest) become one.
- The sitting-size table (XS, S, M, L) is replaced: the TV wall sets the sofa's place and its size steps down by room.
- No more "dining near the kitchen" or "sofa near the main door" preferences.
- The ladder that traded dining seats against the sofa: now the sofa is placed, then the largest dining set that fits.
- The glass display unit for premium briefs (the flanking glass cabinets replace it), and panelling and partitions laid separately from the TV wall (they become the preset's extras, by theme).
- The stale "no TV unit in a compact home" and "no TV in a small sitting area", contradicted since 21 Oct 2026.

## Open, PD to set

Settled 9 Nov 2026: props are shown, not quoted; the pooja unit goes in only when asked.

- **The numbers** (all assumed):
  - the width bands;
  - the compact 3-seater's size and the room sizes that step the sofa up or down;
  - the 6 ft for a floor console;
  - 450 mm for the glass cabinets.
- **The four themes' contents:** to settle by pictures of the test rooms.
- **"Tipatti":** which part of the TV wall this is.
