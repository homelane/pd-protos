# Kitchen, wardrobe and TV unit styles

**What this is:** two-tone and one-colour kitchens, wardrobes and TV walls, like homelane.com's designs. A style paints a kitchen by role and gives the counter its stone. Sections 6 and 7 cover wardrobes and TV units.

- **Code:** `js/kitchen_styles.js` (`SCStyles`).
- **Data:** SKU Creator's `HL_CATALOGUE.kitchen_styles`, `wardrobe_styles` and `tv_styles`. Only approved styles come through, with the first release after approval.
- **Before then:** with no styles in the catalogue, nothing changes.

---

## 1. What a style is

Each style has:
- a name and a description;
- moods, for example warm, wood, dark, bold, pastel, compact;
- a shade for each of base, wall, loft, tall and accent (open shelves), each with a code, a name, a colour, a finish and gloss;
- a counter stone (granite, quartz or marble);
- a backsplash;
- its source: the homelane.com design it is taken from.

Missing shades fall back: loft to wall, tall to base, accent to wall.

**A style is colour only (PD, 11 Oct 2026).** It never changes units. Handles or Gola stay as the customer's preferences chose them, on a new kitchen and on one already designed.

## 2. Painting a kitchen by role

| Units in the kitchen | Take |
|---|---|
| Base units, and the fillers between them | base |
| Wall units | wall |
| Lofts, their side panels and top fillers | loft |
| Tall units (oven tower, pantry) | tall |
| Open shelves | accent |
| The counter | the style's stone |

- Only lofts in the kitchen (or utility) take the kitchen style. A kitchen loft SKU over a wardrobe is the wardrobe's, and takes the wardrobe style. Wardrobes wider than 1,000 mm use the kitchen's one-shutter lofts, because the wardrobe loft is made only up to 1,000 mm. Before 12 Oct 2026, a kitchen style picked later also painted those lofts: the Dress room of Ben-T-3020000002 showed Petrol Teal lofts over Greige Oak wardrobes. A saved home that opens with such lofts gets them back in its wardrobe style (`SCStyles.mend`).
- Each shade becomes a finish, `ks:<style>:<role>`. So the 2D plan, the 3D view, the quotation, the BOM and the photoreal prompts read it like any other finish.
- **Glossy shades** read glossy in 3D. **Wood shades** (teak, walnut, oak) are grained.
- **The backsplash** is drawn in 3D on the wall behind each counter run, 580 mm high and cut down to the sill under a window. It is read from the style's words: subway, brick, hexagon, patterned, glass, marble, and the colour named.
- **The hob, sink and chimney** keep their own look.

## 3. Price

| Counter | Price |
|---|---|
| Granite or quartz | The counter rate a running ft, as today |
| Marble | SKU Creator's ballpark from market sources, at its typical rate a running ft (white and black marble each their own) |
| A marble backsplash (Warm Teak and Matte Black) | Its wall area (580 mm along the counter, less any window) at the ballpark's typical rate a sq ft |

- **Shades don't change prices:** the units keep their price by grade.
- **The quotation** names the counter "Counter top, Black Granite", or "Counter top and backsplash, Black Marble". It never shows a ballpark, a source or a code still to confirm.
- **The designer's panel** shows all of that for a selected kitchen unit:
  - the style and its homelane.com reference;
  - the shade and its code, flagged when SKU Creator still has to confirm it;
  - for marble, "Ballpark, market sources" with its range.
- **The BOM** names each front's laminate code, and the marble ballpark on the counter.

## 4. Choosing a style

- **The reveal picks the style from the brief.** Each style's moods are matched against what the customer said (warm, wood, timeless, dark, bold, minimal …), the finish they lean to, and a compact kitchen. The best match paints the kitchen.

  Example: the Raos ("warm, matte, timeless, wood") get Burnt Umber: wood-laminate base units, white wall units and lofts, a black granite counter and a beige patterned tile backsplash.
- **Design options:** + New option has **Kitchen style**, with the styles that suit the brief marked. So Option B can be the same design in another style. **Compare** shows each option's kitchen style and the photos side by side. The customer says yes or no to pictures and never picks a shade by name.
- **The Add panel** has a **Kitchen styles** filter:
  - search by mood, colour or "two tone";
  - each style is shown as a swatch: wall, counter, base;
  - adding one paints the kitchen in it.
- **Design chat:**
  - "a two-tone kitchen" or "show me green kitchens" gives 2 to 4 styles to pick from, each with its price change;
  - naming one applies it directly;
  - the chosen one paints the kitchen, with Undo.
- **Ctrl+Z** undoes a style like any change.

## 5. Not yet

- **Open shelves and glass shelves.** A style's photo may show them, but the reveal doesn't add them for a style.
- **A tile backsplash isn't priced.** Only a marble one is.
- **Prices by finish** are done (11 Oct 2026). A unit's price follows the shutter finish its style gives it, by its cost in that finish from SKU Creator. For example, a 2-shutter wardrobe in lacquered glass, high gloss or mirror is priced up from laminate by its cost in that finish (docs/12 section 5). A finish a unit doesn't offer is priced as its own, and the designer's panel says so.

## 6. Wardrobe styles (11 Oct 2026)

A wardrobe style (`HL_CATALOGUE.wardrobe_styles`, ids `ws_…`) paints a bedroom's wardrobes.

- **Where it goes:**
  - the wardrobes (Bedroom › Wardrobe units, the dresser too) take its shutter shade;
  - the lofts on them, with their side panels, base and top filler, take its loft shade (else the shutters');
  - drawers (a front under 450 mm high) take its accent, when it has one.
- **Its pattern** puts its second colour on the doors of each run: wardrobes side by side on one wall in the same style, counted across the run. The 3D view draws it:
  - `outer`: the doors at both ends of the run (three doors or more);
  - `blocks`: every other door;
  - `band`: a band across every door, at about 46 to 60 per cent of its height;
  - `split`: the lower 42 per cent of every door;
  - `frame`: the carcass round the doors.
- **Its insert** (a mirror, lacquered glass or a laminate panel) is set into a middle door, one in every three doors of the run. A mirror shade reads as a mirror.
- **Its profile colour** colours the aluminium frames (a metal part 600 mm long or more) and a 15 mm frame round the insert. Handles keep their own finish, as the customer's preferences chose them.
- **The finish's name** says both colours: "Chrome Yellow high-gloss, with Steel Grey on every other door". So the BOM and the quotation's spec say it too.
- **Which bedroom:**
  - the Add panel paints the room it is working in;
  - with nothing selected, every bedroom with wardrobes;
  - design chat's `set_room_style` takes a room id or "all".
  
  The params keep it per room (`currentParams.styles.wardrobe`, `'*'` for every room), so the reveal and options keep it.
- **The reveal** gives every bedroom the best wardrobe style for the brief. A kids room, by its name or (when the brief speaks of children) the smallest bedroom, gets the best one with the kids mood. Kids styles go only to a kids room.

- **In the 3D view's looks** (`js/style3d.js` WARD, PD 13 Dec 2026: "The Japandi style scheme did not change the wardrobe colours much"): each look but Indian Simple puts a wardrobe style on every bedroom's wardrobes and lofts (Japandi Indian: Natural Oak; Indian Classic: Cream and Dark Walnut; Indian Modern: Honey Oak and Greige; Indian Minimal: Weathered Ash). A preview, as the look's living room is: the design and its quote keep their own.

### Pulling a wardrobe run (13 Dec 2026)

PD: "pull the existing wardrobe into more width horizontally, and it adjusts based on the number of shutter rules given to it ... in any shape or direction". A wardrobe selected on the plan shows a handle at each end of its run (`js/wardrobe_extend.js`). Dragging one along the wall lays the run again from its far end to the handle, made to the space as a first design lays it (`HL_WARDROBE_RUN`: equal shutters within each wardrobe's width range, a loft on each, fillers at the walls), in the run's own finish and grade; dragging it into the run makes it shorter. Dragging it past the wall's end into the room takes the run to the corner and lays a second leg on the next wall, from behind the first up to the handle: an L. It stops at a door, its swing, a window, an open join or a unit on the other wall, and says where. The design chat lays the same runs (`run_wardrobe`).

While you drag, the outline and its label show what you will get: the length, "the most this wall takes" when the wall's clear space ends (and, at a corner, to pull into the room to turn it), "Round the corner: an L", or "An L into" the next part of the room. A run already as long as its wall's clear space is left alone and says how to make an L. An L can also go into the next part of a room drawn as two parts joined by an open wall (an L-shaped bedroom): dragged into that part, the second leg goes up its wall from the run's end (PD, 13 Dec 2026: "run from the side of the entrance door up to where it is right now, so the entire L shape").

**An open join backed by a unit is a back** (PD, 13 Dec 2026, the corner of his L-shaped master bedroom: "even for a corner shaped like this, there's still a back, right? It should be technically allowed"). Where a room is drawn in parts, the open line between them is not a wall, but where a unit in the other part stands right against that line (within 120 mm), that stretch takes a wardrobe as a wall would, so a run can be pulled into the inside corner of an L and close it. Pulls and the design chat's `run_wardrobe` both follow it; a first design does not (`js/wardrobe_extend.js` backed). A run's end against a unit is laid flush to it; an end beside a door, its swing or a window keeps its 45 mm clear (PD, 13 Dec 2026: "make it flush against the other wardrobe").

### Pulling any other unit (13 Dec 2026)

PD: "give me the same capabilities ... in the kitchen units and other units too. As long as it's within the size, it's not a problem at all, and if it's outside the size, you should add an additional unit and pull it out." Every unit with a size of its own (a kitchen's base, wall and tall units, a TV unit, a storage unit; not a counter, filler, skirting, appliance or loft, which follow their units) shows the same handles. Pulled into free space, it grows up to its largest size; past that, the length is shared out equally among it and as many more of the same unit as it takes, each inside the unit's sizes, in its finish, grade, fronts and height (a wall unit's row kept); what is too short for one more is left and said. It never pushes another unit along: it stops at the next unit, a wall or a door, and says how much was free. Pushed in, it is made narrower, to its least, the space freed left open. A kitchen counter over base units goes on over the new ones, keeping its overhang. `js/wardrobe_extend.js` (`SCPull.plan`, `.pull`).

## 7. TV unit styles (11 Oct 2026)

A TV unit style (`HL_CATALOGUE.tv_styles`, ids `ts_…`) paints the TV wall of a living room: the walls its TV units (Living › TV unit) stand on.

| Place | Units |
|---|---|
| Console and drawers (`base`) | base units on the TV wall |
| Tall and wall cabinets (`tall`) | units over 1200 mm high or mounted above 800 mm (else the console's) |
| Back panel (`wall`) | the back panel and wall panelling on that wall (else the console's) |
| Open shelves and top (`accent`) | open shelves and the counter top over the TV units (else the console's) |
| Glass fronts (`insert`) | the glass of glass-fronted units, tinted |

Puja, foyer, crockery units and partitions on that wall keep their own finish. Its profile colour colours the aluminium frames of the glass-fronted units. The reveal picks the best TV unit style for the brief. + New option, the Add panel and design chat offer it like the others.

## 8. Visible faces (11 Oct 2026)

SKU Creator's models draw a unit's sides, skirting, frames and a loft's closures in the carcass shade. On the canvas, what shows takes the finish (`js/hl_catalogue.js`, visible faces). The Floor Standing Kitchen CIDs say "Max 3 colours per product (shutter, visible side, filler)" and "Fillers and visible sides are not possible in lacquered glass — use laminate or acrylic". The Hinged Wardrobe CID says "fillers and visible sides in laminate or acrylic" and "skirting running below". So:
- **A filler and a loft's closures** (side panels, top filler, loft base) are all face, in the finish.
- **A unit's side where nothing stands beside it** takes its front's colour. That is an open end: not a wall, where a filler closes it, and not another unit or panel at its height.
- **A wardrobe's skirting** takes its front's colour too.
- **Glass or mirror fronts:** the sides and fillers are laminate in the same colour, matte.

With or without a style, these follow the front. Before a style, that is the SKU's own shade.


## 9. Styles named in the brief (12 Oct 2026)

PD: "As long as it is in the brief, SpaceCraft should follow it."

**What a brief can carry:** `signals.styles` on the customer.
- `kitchen`: a kitchen style id.
- `wardrobe`: a wardrobe style id for every bedroom, or a map of `'*'` and room labels, for example `{ '*':'ws_w_demure_wood', 'Bedroom-3':'ws_w_grand_millennial_kids' }`.
- `tv`: a TV unit style id, or the same kind of map.
- Ids that aren't in the catalogue, or are the wrong kind, are left out.

**Where it comes from:**
- **Roster:** the customer's persona (customer.persona_updated, written from a meeting's transcript). It is folded into the brief when a Roster home starts (`customerFromRoster`), when a Roster test home opens and the ledger answers (`openRosterTest`), and when a saved home with a Roster ID opens, including one its ID is pinned to (`openHome`).
  - What it adds:
    - `styles` goes into `signals.styles`;
    - `style` and `liked` go into `signals.stylePrefs`;
    - `mustHave` goes into `signals.mustHaves`;
    - `avoid` and `disliked` go into `signals.avoid`.
  - The brief's Style lines say what was picked, by name.
- **No ledger running:** the persona's own picks in `data/personas.js`.

**How it is followed:**
- A style the brief names ranks first ("named in the brief"), so the reveal designs with it. The + New option menu and design chat show it first too.
- The moods still choose whatever the brief doesn't name.
- A room the brief names gets its own wardrobe or TV style. The label is matched loosely, so "bedroom-2" finds "Bedroom 2".
- When the brief picks for every bedroom, no kids design is added on its own.
- **A saved home follows the brief when it opens** (`SCStyles.follow`). The styles the brief names are painted on the design it opens with, and the home saves. The layout, and anything the brief doesn't name, stay as they are, and the toast says what changed. Ben-T-3020000002's open-kitchen home was designed before its brief named styles; it now opens with Demure Wood wardrobes, Grand Millennial Kids in Bedroom-3 and a Poseidon TV unit.
  - Only Option A (or a home's only design) follows the brief. Options B, C … are alternatives and keep their own styles.
  - A locked version stays as it was locked.
  - A design remembers which brief it followed (`params.briefStyles`). A designer's change after that is kept until the brief names something new.
- A fresh Design reveal takes the brief's picks too.
- Option A follows the brief when it comes back on the canvas from another option too, not only when the home opens. Comparing options changes nothing.

**A brief that says nothing about looks starts colourful** (PD, 13 Oct 2026: white "becomes very dull"). A website lead before its design session has no style named and no word a style answers to. The reveal then gives it a blue kitchen (Imperial Blue and Blonde Wood), green wardrobes (Olive and Terrazzo with a mirror) and a gold TV wall (Champagne and Taupe), in place of white. A brief that names a style, or says white, minimal, wood and the like, is followed as before.

**Test home Ben-T-3020000008:** its brief on the sandbox names a blue kitchen (`ks_imperial_blue`), green wardrobes (`ws_w_green_meadow`), yellow ones in Bedroom-3 (`ws_w_mustard_grey`) and a gold TV wall (`ts_tv_artemis`), added on 13 Oct 2026 as a `customer.persona_updated` from SpaceCraft.
