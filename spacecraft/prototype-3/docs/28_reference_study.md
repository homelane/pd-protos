# 28. Reference study: Indian kitchens, glass wardrobes and TV walls on Pinterest

11 Dec 2026. Research for SpaceCraft v3's looks in 3D (`js/style3d.js`). It is also the reference for the sessions building the kitchen props, the glass library, the contents behind wardrobe glass and the beaded TV panels.

This was look only. Nothing was pinned, saved, followed or downloaded. Each reference is a link with a description in my own words.

## How it was done
- **Searches on Pinterest (in.pinterest.com, in PD's Chrome):**
  - "indian modular kitchen"
  - "glass shutter kitchen indian"
  - "glass wardrobe walk in indian"
  - "fluted glass wardrobe bedroom india"
  - "beaded tv unit design"
  - "fluted tv wall panel indian living room"
  - "curved tv unit design indian"
  - "kitchen chimney height from hob wall cabinet"
- **What was kept:**
  - I went through the top 50 to 150 pins of each search.
  - I skipped videos of people talking, infographics, collages and second views of the same project.
  - I kept 43 kitchens, 24 wardrobes, 24 TV walls and 5 chimney height guides.
- **How things were counted:**
  - Every picture was looked at full size, and the counts are by eye.
  - A chimney's height is judged against the wall unit beside it, which is about 600 to 720 mm high.
  - "Level" means within about 5 cm. "Above" or "below" means more than that.
- **Most of what Pinterest shows is 3D renders, not site photos.** Many of the renders look AI-made.
  - This holds for about 38 of the 43 kitchens and nearly every wardrobe and TV wall.
  - That is what people see, so it is what SpaceCraft has to match: clean scenes, warm light, a few props.
- **Some counts are inflated by the search terms:**
  - The glass searches over-count glass.
  - The beaded and fluted searches over-count beads and flutes.
  - Where it matters, the counts below say which search a pin came from.

## PD's question: where does the chimney's underside sit?
**On the wall units' bottom line, or a little above it. Almost never below.**

- **35 of the 43 kitchens show the chimney.** Eight have it out of frame or have none.
- **Level with the wall units' bottom line: 24 of 35.**
- **Above the line: 10 of 35.**
  - Most are 10 to 15 cm above. The range is 5 to 20 cm, plus one about 30 cm in a cropped photo (K33).
  - In 8 of the 10, the hood sits in a gap, an open niche or under a shorter unit, so the bottom it hangs from is higher than its neighbours' bottoms.
- **Below the line: 1 of 35.** It is an inclined glass hood about 10 cm below (K31).
- **By kind of chimney:**

| Kind | Level | Above | Below |
|---|---|---|---|
| Inclined glass (10) | 7 | 2 | 1 |
| Box or T-shape (10) | 7 | 3 | 0 |
| Slim hood under a unit, or built in (12) | 8 | 4 | 0 |
| Pyramid (1) | 1 | 0 | 0 |
| Curved glass (1) | 0 | 1 | 0 |
| Not clear (1) | 1 | 0 | 0 |

- **The height guides on Pinterest agree with the pictures (H1 to H5):**
  - About 70 cm between a gas hob and the chimney's underside is "ideal".
  - Over an electric hob it is 65 cm.
  - Slant (inclined) hoods: 60 to 75 cm, with 66 cm ideal. Straight box hoods: 65 to 80 cm, with 76 cm ideal.
  - 50 cm is "too low" and 90 cm is "too high".
- **What this means for SpaceCraft:**
  - SpaceCraft's wall units hang from 1510 mm (handle kit) or 1530 mm (Gola), which is 660 to 680 mm over the 850 mm counter (SKU Creator `rules/spacecraft.ts`).
  - On the line, a hood is about 660 mm over the counter. 100 mm above the line is about 760 mm, which is inside the makers' band.
  - Since 11 Dec 2026, `style3d.js` already places hoods this way:
    - on the line or above it, never below;
    - 100 mm over the line where the gap is wide enough for the hood;
    - at most 750 mm over the hob;
    - inclined hoods keep the height the design gave them.
  - The pictures support this rule. Level is the most common look (24 of 35), and 100 mm over the line is what 10 of 35 show, so both look right.
  - What Pinterest never shows is a box or slim hood hanging below the line. Even inclined hoods sit on the line in 7 of 10.
- **Best links for this point:**
  - **Level:**
    - K04 (black box hood): https://www.pinterest.com/pin/1129207306681922374/
    - K21 (inclined glass): https://www.pinterest.com/pin/1110629958146856868/
    - K29 (site photo): https://www.pinterest.com/pin/686024955786713536/
  - **Above:**
    - K09 (steel hood in a niche, 10 to 15 cm above): https://www.pinterest.com/pin/1142506999243272174/
    - K15 (15 to 20 cm above): https://www.pinterest.com/pin/623889354681364542/
    - K14 (slim hood under a shorter unit, about 15 cm above): https://www.pinterest.com/pin/1097400634222597539/
  - **The one below:** K31: https://www.pinterest.com/pin/304978206041354006/
  - **Height guides:**
    - H2 (gas 70 cm, electric 65 cm): https://www.pinterest.com/pin/974888650618415416/
    - H1 (slant 66 cm, straight 76 cm): https://www.pinterest.com/pin/892064638706989836/
    - H4 (70 cm marked in a real kitchen): https://www.pinterest.com/pin/728175833541562820/

## What is most common

### Kitchens (43)
- **Chimney kind (35 visible):**
  - Slim hood under a shorter unit, or built in: 12
  - Inclined glass: 10
  - Box or T-shape: 10
  - Pyramid: 1. Curved glass: 1. Not clear: 1.
- **Chimney finish:**
  - Black glass or matte black: 29 of 35
  - Stainless steel: 3 (K09, K15, K18)
  - Smoked grey glass: 1
  - Hidden inside a unit: 2
- **Where the chimney goes:** box and inclined hoods go in a gap or an open niche between wall units. Slim hoods go under a shorter wall unit.
- **Glass shutters:** 25 of the 43 kitchens. That is 14 of the 32 from the general search and all 11 from the glass search.
  - **Kind of glass:**
    - Clear: 10
    - Fluted or reeded: 8
    - Smoked or tinted: 4 (grey, bronze-grey, near black, amber)
    - Frosted: 2
    - Patterned: 1
  - **Frame:**
    - Black or dark bronze aluminium, about 20 mm wide (15 to 25): 14
    - Wood (walnut, teak, oak), 35 to 60 mm: 5
    - Painted to match the shutters (olive, white), 40 to 60 mm: 4
    - Grey aluminium: 1. Gold: 1.
  - **Which units get glass:**
    - Wall units in 23. A tall display unit in 5. Base units never.
    - Six put a matching pair of glass units either side of the chimney: K01, K13, K21, K29, K34, K38.
    - The others use a band in the wall row or the units at the ends of a run.
  - **Lit inside with warm LED:** 17 of 25.
  - **What is inside:** white plates and bowls, cups, wine glasses and glass jars. Fluted glass blurs them to soft shapes.
- **Props:** the number of the 43 kitchens that show each one.

| Prop | Kitchens | How it shows |
|---|---|---|
| Potted plant or herbs | 33 | 1 to 3 small pots at a counter corner, by the sink or on the sill (a row of 4 or 5 herb pots in 3 kitchens); a trailing pothos off a shelf |
| Wooden chopping board | 30 | 1 to 3, leaning on the dado at the back, usually beside the hob; paddle-shaped and round |
| Glass spice jars | 25 | 4 to 15 with wood or steel lids: on a lit open shelf or niche, on a 2 or 3 tier rack (6 kitchens) or on a tray beside the hob |
| Crock of wooden spoons | 19 | white ceramic or steel, beside the hob |
| Glass oil bottles | 15 | 2 or 3, often on a small round wooden tray beside the hob |
| Fruit | 13 | a bowl or board of lemons, limes, oranges or apples, at a corner or on the peninsula |
| Ceramic canisters | 12 | 2 to 6, white with wooden lids or coloured, in a row at the back |
| Small appliances | 10 | coffee machine 4, RO water purifier 3 (2 on the wall), microwave on the counter 2, mixer grinder 1, rice cooker 1, toaster 1 |
| Pot or kadai on the hob | 9 | steel pot, black kadai with lid, Dutch oven |
| Kettle | 6 | steel; one red, one small brass |
| Brass or copper | 6 | canisters, lotas, a tray: the most Indian-looking kitchens |
| Steel canisters or tiffins | 4 | in the lived-in kitchens |
| Wall rail with hanging ladles | 4 | steel or black, 5 utensils |
| Steel dish rack | 2 | by the sink |
| Pooja corner | 2 | jaali panel, idol, brass bell, diya |
| Lit open niche or shelf | about 25 | wood-lined, warm-lit, at the end of the wall run or under it; holds glass jars, a plant and white bowls |

- **How many props on the counter:**
  - About 9 kitchens are sparse (0 to 3 things).
  - About 24 are moderate (4 to 8 things).
  - About 10 are busy (9 or more things).
- **Where the props stand:**
  - Boards and the crock stand at the back by the hob.
  - Oil bottles stand on a tray right beside the hob.
  - Plants go at the ends of a run and on the sill.
  - Jars go in the lit niche.
  - Fruit goes on the corner or the peninsula.
  - The front half of the counter is kept clear.

### Wardrobes (24)
18 come from the general glass wardrobe search and 6 from the fluted search.

- **Glass:**
  - Clear: 9
  - Flat smoked: 7
  - Fluted or reeded: 8 (5 of these came from the fluted search)
- **Tint of the 10 tinted panels (7 flat, 3 fluted):** bronze 5, bronze-grey 2, grey 3.
- **Kind of fluted glass:**
  - Clear: 4
  - Bronze or smoked: 3
  - Frosted: 1
  - The reeds are about 6 to 10 mm (fine) or about 20 to 25 mm (wide).
- **Frame:**
  - Black or dark bronze aluminium, mostly about 20 mm (15 to 30): 17
  - Walnut, 40 to 50 mm: 4
  - Champagne or brass: 2
  - Painted: 1
- **Doors:** mostly hinged and full height.
  - 2 are arch-topped and 2 are sliding.
  - Long vertical bar pulls in brass or black, from 500 mm to near full height, are on most of them. One has round wooden disc pulls.
- **Lights:** lit inside in 21 of 24.
  - Mostly an LED line under each shelf or rail.
  - In 4, vertical strips in the posts or door edges.
  - In 1, a cove at the top.
  - Smoked glass with the light off reads as a dark mirror (W16).
- **Inside, in the 15 wardrobes where it can be seen:**
  - Hanging clothes: 15
    - 12 have one row at shirt or jacket length under a top shelf.
    - 3 have long hanging (dresses, kurtas).
    - 1 has double hanging.
  - Boxes on the top shelf: 11
  - Drawers: 10
  - Handbags: 9
  - Folded stacks: 9
  - Shoes on the bottom shelf: 4
- **Colours inside:** neutrals (white, beige, camel, grey, black) in 13 of 15. Indian ethnic colour (maroon, red, prints) in 2 (W01, W10).
- **How full:** 40 to 90%, about 65% typical.
- **Fluted glass shows only blurred silhouettes**, so what is behind it hardly matters. Light and colour matter more than objects.

### TV walls (24)
- **Fluted, slatted or grooved panel:** 16 of 24.
  - **Material:** wood (walnut, oak, teak) in 9, painted (cream, white, mint, sage) in 7.
  - **Flute size:**
    - Fine 10 to 15 mm: 2
    - 20 to 25 mm: 4. The fabrication drawing in T24 has 20 mm flutes with 12 mm gaps.
    - Broad 30 to 40 mm or battens with gaps: 3
    - Half-round rods 20 to 40 mm: 1
- **Curves:** 18 of 24.

| Shape | Walls |
|---|---|
| Wave or S-curve | 6 |
| Rounded rectangle or capsule panel | 5 |
| Semicircle arch or half round | 4 |
| Freeform blob | 1 |
| Mughal cusped arch (jharokha) | 1 |
| Only a rounded-end console | 1 |

  - Six walls have a floating console with rounded ends.
- **Beads:** 8 of 24. Seven came from the beaded search.
  - **Form:**
    - Floor-to-ceiling strings or poles: 6. One or two flank the TV in 4, three columns make a divider in 1, and one pole carries shelves in 1.
    - Hanging decor (a mobile, a clustered pendant): 2.
  - **Bead size:**
    - Small brass bells 30 to 50 mm on chains: 2
    - Glossy spheres 60 to 70 mm: 1
    - Large turned or lacquered beads 120 to 150 mm: 2
    - Bead-and-spindle pole about 40 mm: 1
  - **Materials:** lacquered wood, turned wood or stone look, brass, painted wood, glass globes.
- **Lights:**
  - An LED cove tracing a panel's edge: 11
  - Lit niches or shelves: about 8
  - A glow under the console: 5
  - Brass wall lights: 3
  - Pendants: 2
- **Materials:**
  - Walnut, oak or teak veneer: 13
  - Textured plaster, limewash, stone-look paper or grasscloth: 6
  - Cane: 5
  - Wallpaper or mural: 4
  - Marble: 2
  - Brass accents: 6
- **Indian touches:** 7 walls. These include brass bell and elephant chains, a pooja unit, a Rajasthani miniature, a jharokha arch, idols and an urli.

## What SpaceCraft should model first
1. **Kitchen counter props, in a set placed by rule.** The five most common things:
   - 1 to 3 boards leaning at the back beside the hob
   - a crock of wooden spoons beside the hob
   - 2 or 3 oil bottles on a small round tray
   - 1 to 3 small plants (a counter end, the sill, by the sink)
   - 4 to 8 glass spice jars in a lit niche or on a tray

   Next come a fruit bowl and a row of ceramic canisters. Aim for 4 to 8 things on a counter and keep the front half clear.
2. **An Indian set for some homes:**
   - steel canisters, brass canisters or a lota
   - a masala dabba
   - an RO purifier on the wall
   - a mixer grinder
   - a steel dish rack
   - a kadai on the hob
   - a pooja niche
   
   The lived-in kitchens (K11, K18, K19) are the reference.
3. **A lit open niche at the end of the wall run:** wood-lined with warm LED, holding jars and a plant. It is in about 25 of 43 kitchens and is cheap to draw.
4. **Glass wall units:**
   - **First:** a black aluminium frame about 20 mm, clear glass, warm LED inside, and white crockery, glasses and jars on the shelves. Place them as a pair either side of the hood or as a band in the wall row.
   - **Then:** fluted clear glass in a walnut or black frame (reeds 10 to 25 mm, contents blurred), then smoked bronze.
   - Never on base units.
5. **The chimney:**
   - Keep `style3d.js`'s rule: on the wall units' bottom line or up to 100 mm above it, never below.
   - Default kinds: black inclined glass, black box or T-shape, black slim hood. Stainless steel only as a choice.
6. **Wardrobe glass:**
   - Black frame about 20 mm, with clear, grey-smoked or bronze-smoked glass.
   - An LED line under every shelf. With the light off, smoked glass goes dark.
   - Contents preset about 65% full in neutrals:
     - one row of shirt-length hanging (white, beige, camel, grey, black)
     - 2 to 4 boxes on the top shelf
     - 2 to 5 bags
     - folded stacks
     - a shoe shelf at the bottom
   - An Indian variant with ethnic colour.
   - Behind fluted glass, silhouettes are enough.
7. **TV walls:**
   - **First:** a fluted panel (20 mm flutes, 12 mm gaps, walnut or painted) with a backlit rounded-rectangle, capsule or arch panel (20 mm LED cove), and a floating console with rounded ends and a glow under it. T24's drawing gives a whole wall's sizes.
   - **Beads:** one or two floor-to-ceiling strings flanking the TV, in one of three forms:
     - glossy 60 to 70 mm spheres
     - big 120 to 150 mm turned beads
     - brass bell chains for Indian homes

**Best links for each point:**
- **Counter props, Pinterest style:**
  - K02: https://www.pinterest.com/pin/606086062401602202/
  - K31: https://www.pinterest.com/pin/304978206041354006/
  - K07: https://www.pinterest.com/pin/705094885455614418/
- **Indian kitchens:**
  - K11 (pantry, steel, onions): https://www.pinterest.com/pin/1125618500652980520/
  - K18 (steel, RO, dish rack): https://www.pinterest.com/pin/1129207306681572083/
  - K19 (brass, pooja): https://www.pinterest.com/pin/1096345103064223181/
- **Kitchen glass:**
  - K35 (black frame, clear, lit): https://www.pinterest.com/pin/1033928026975649848/
  - K37 (fluted in walnut): https://www.pinterest.com/pin/1132725743811357370/
  - K26 (fluted bronze): https://www.pinterest.com/pin/1102748658797836016/
  - K34 (smoked): https://www.pinterest.com/pin/1150458667337383605/
  - K20 (arched fluted): https://www.pinterest.com/pin/518688082105464683/
- **Wardrobes:**
  - W13 (full, clear): https://www.pinterest.com/pin/1133077587529868005/
  - W04 (bronze smoked): https://www.pinterest.com/pin/1135821968559463632/
  - W10 (Indian ethnic wear): https://www.pinterest.com/pin/1108730002051622314/
  - W08 (fluted bronze, sliding): https://www.pinterest.com/pin/993465999066853950/
  - W20 (fluted close-up): https://www.pinterest.com/pin/318911217384130982/
  - W16 (smoked, dark mirror): https://www.pinterest.com/pin/253749760251270858/
- **TV walls:**
  - T01 (bead string): https://www.pinterest.com/pin/23503229302108926/
  - T02 (big turned beads): https://www.pinterest.com/pin/606719381087580442/
  - T05 (bead columns): https://www.pinterest.com/pin/1013239616184150656/
  - T04 (brass bell chains): https://www.pinterest.com/pin/1106196727257576999/
  - T13 (fluted half round): https://www.pinterest.com/pin/620370917466179905/
  - T07 (fluted arch): https://www.pinterest.com/pin/1101552390136061899/
  - T24 (capsule and drawing): https://www.pinterest.com/pin/1142718105489036087/
  - T20 (wave): https://www.pinterest.com/pin/1114922451534173330/
  - T11 (jharokha): https://www.pinterest.com/pin/964051864010770004/

## References

### Kitchens
Kitchens K01 to K32 come from "indian modular kitchen"; K33 to K43 come from "glass shutter kitchen indian". Each entry gives the layout and finish, the chimney, any glass, and the props.

- **K01** https://www.pinterest.com/pin/1127236981801635794/
  - Render. L-shaped kitchen in taupe gloss.
  - Chimney: slim black box hood between glass units, level with the line.
  - Glass: a band of 5 wall units in bronze frames (about 20 mm) with clear glass, lit inside (white crockery, cups, a teapot, glass jars). Tall glass towers at both ends hold wine glasses and plates.
  - Props: a plant in a glass vase, 2 boards standing, a steel crock of wooden spoons, a small plant.
- **K02** https://www.pinterest.com/pin/606086062401602202/
  - Render. L-shaped with an island end: sage-grey shutters, brass bar handles, a fluted wood island end.
  - Chimney: out of frame.
  - Open walnut shelves:
    - about 8 glass spice jars with wooden lids
    - white ceramic bowls and canisters
    - white mugs
    - a trailing pothos
  - Counter:
    - a ceramic crock of spoons
    - a grey Dutch oven on the hob
    - 3 oil bottles
    - a board leaning
    - 5 herb pots on the sill
  - Island: a wooden bowl of limes and guavas, and a board of coriander.
- **K03** https://www.pinterest.com/pin/1129207306683353032/
  - Render. Galley kitchen: blue-grey base, light grey wall units to the ceiling, terrazzo dado.
  - Chimney: black box with an inclined glass visor, level.
  - Props: a wooden spoon holder, a white canister, a small board, 5 terracotta herb pots on the sill.
- **K04** https://www.pinterest.com/pin/1129207306681922374/
  - Render. U-shaped kitchen: light oak base, white gloss wall units.
  - Chimney: matte black box hood in a gap, level.
  - Lit niche with glass jars and a plant.
  - Counter: a plant, a board and a black letter board leaning, a 2-tier wire spice rack (8 jars), a crock.
  - Also: wicker baskets in the open end unit, magnets on a black fridge.
- **K05** https://www.pinterest.com/pin/1115977982693598271/
  - Render. U-shaped kitchen in cashmere matte.
  - Chimney: slim black slab hood in a gap, about 10 cm above.
  - Lit wood niche with jars and a plant.
  - Counter: a paddle board and a round board, 2 dark glass dispensers, a crock of spoons, a plant by the sink.
- **K06** https://www.pinterest.com/pin/695665473739334240/
  - Render. Straight run: walnut base, black granite, terracotta patterned tile dado.
  - Chimney: big black box hood, level.
  - Glass: white wall units to the ceiling, the 2 at the end with white frames and smoked glass.
  - Sparse counter: a brass vessel, 2 canisters, a bowl of yellow marigolds, a black stone mortar.
- **K07** https://www.pinterest.com/pin/705094885455614418/
  - Render, strongly Indian. L-shaped: oak base, cream gloss wall units.
  - Chimney: inclined black glass in an open wood-lined niche, level.
  - Lit niche with 6 glass jars and a hanging plant.
  - Counter:
    - a board
    - a brass canister and a brass lota
    - a patterned ceramic planter
    - a round tray with a brass canister and 2 oil bottles
    - a crock
  - Pooja niche with a jaali panel, a brass bell, a Ganesha idol and a diya.
- **K08** https://www.pinterest.com/pin/1115063188993688635/
  - Render. L-shaped: greige gloss.
  - Chimney: inclined black hood with a grey grille, level.
  - Two black-framed open boxes (no glass) hold 4 labelled white ceramic canisters and glass jars.
  - Counter: a round board, a steel pot, a steel kettle, 2 tall white canisters, 2 plants.
  - Floating shelves by the window hold plants and a vase.
- **K09** https://www.pinterest.com/pin/1142506999243272174/
  - Render. U-shaped: dark walnut base, black top, cream wall units with brass bar handles.
  - Chimney: stainless box hood in a recessed niche, 10 to 15 cm above.
  - Glass: a tall bronze-framed clear tower holding wine glasses.
  - Lit niche with a vase and plants.
  - Counter: a plant in a glass vase, a board, 2 oil bottles, a steel pot, 3 small plants, a crock.
- **K10** https://www.pinterest.com/pin/1129207306681922350/
  - Render. U-shaped: mauve-taupe base, black granite.
  - Chimney: matte black box hood in a black niche, level.
  - Counter:
    - an RO purifier on the wall
    - a 2-tier spice rack (8 jars)
    - 2 boards
    - 3 small plants
    - a paper towel holder
    - a crock
    - a microwave on the counter
  - Also: wicker baskets in the open corner.
- **K11** https://www.pinterest.com/pin/1125618500652980520/
  - Render, lived-in. Galley: sage base with brass handles.
  - Chimney: slim black hood under a wall unit, level.
  - Tall open pantry rack: about 20 clear jars of dal and grain, steel canisters, wire baskets of onions and potatoes.
  - Open drawers: steel plates and a masala dabba.
  - Counter: a kadai and steel pots on the hob, a steel ladle holder, a spice shelf, a steel dish rack, plants.
  - Also: a perforated brass pendant.
- **K12** https://www.pinterest.com/pin/1110629958146593446/
  - Render. L-shaped in beige gloss.
  - Chimney: inclined black glass in a dark niche, 5 to 10 cm above.
  - Glass: a tall black-framed clear display, lit.
  - Counter: a board, 4 spice jars, an oil bottle, spoons on a tray, 2 plants on the sill.
- **K13** https://www.pinterest.com/pin/317222367527530570/
  - Site-like. U-shaped with a breakfast ledge, cream matte.
  - Chimney: smoked grey glass box with a touch panel, level.
  - Glass: two narrow grey aluminium frames (about 15 mm) with frosted or reeded glass, either side of the hood.
  - An open ledge carries 6 coloured ceramic canisters and mugs.
  - Counter: a pink dispenser, a plant in a brass holder, a red kettle.
- **K14** https://www.pinterest.com/pin/1097400634222597539/
  - Render. Parallel kitchen with a peninsula: charcoal wall units, brass pulls, rust and blue slate dado.
  - Chimney: slim black hood under a shorter unit, about 15 cm above.
  - Counter: a plant, a board, 2 white canisters with wooden lids. A brass tray with brass canisters sits on the peninsula.
  - Also: 2 brass pendants.
- **K15** https://www.pinterest.com/pin/623889354681364542/
  - Render. L-shaped: oak base, majolica tile dado.
  - Chimney: stainless box hood in a niche, 15 to 20 cm above.
  - Glass: oak-framed wall units (about 50 mm) with mesh-patterned glass (white crockery inside), clear near the hood.
  - Open corner shelves: patterned bowls, jars, steel tiffins.
  - Counter: a steel kettle, a glass canister, a wooden spice box, a bowl of lemons and mangoes, a pothos, red flowers.
- **K16** https://www.pinterest.com/pin/1137721924629391344/
  - Render. U-shaped in cream matte.
  - Chimney: black pyramid in an open gap, level.
  - Wall:
    - a wooden 2-tier spice shelf (about 12 bottles)
    - a copper rail with 5 ladles
    - a small orange spice rack
  - Counter: oranges on a board, 2 steel pots, 3 brown ceramic canisters.
- **K17** https://www.pinterest.com/pin/912471574524059231/
  - Render. U-shaped: olive base, cream wall units.
  - Chimney: slim black hood under a unit, level.
  - Two lit niches with jars.
  - Sparse counter: 2 plants, a board and a crock.
- **K18** https://www.pinterest.com/pin/1129207306681572083/
  - Render, very Indian (autorickshaws outside). L-shaped: oak base, black granite, white square tiles.
  - Chimney: stainless and curved glass under a shorter unit, about 15 cm above.
  - Counter:
    - a steel pot and canisters
    - a countertop RO purifier
    - a steel dish rack with plates and glasses
    - a steel thali
    - a tea towel
  - Niche: 4 spice jars.
  - Open shelves: steel canisters, blue and yellow mugs, a money plant.
- **K19** https://www.pinterest.com/pin/1096345103064223181/
  - Render, strongly Indian. U-shaped olive shaker kitchen: black granite, cement-tile dado.
  - Chimney: slim black hood under a short open shelf, level.
  - Glass: olive-framed clear glass on the corner wall units.
  - Lit niches hold about 10 brass and copper canisters.
  - Counter: a board, a knife block, steel pots, a bowl of apples and oranges, 3 plants.
  - Pooja tower: floral jaali, Ganesha, a brass urli.
- **K20** https://www.pinterest.com/pin/518688082105464683/
  - Render. L-shaped: oak base, maroon fluted dado panel.
  - Chimney: slim black hood, level.
  - Glass: white arch-topped frames (about 40 mm) with fluted clear glass (steel canisters and bowls inside).
  - Shelves: 3 white canisters on maroon open shelves.
  - Counter: a black fruit stand with limes, a board, small bowls.
- **K21** https://www.pinterest.com/pin/1110629958146856868/
  - Render. U-shaped: cream gloss, black granite.
  - Chimney: inclined black glass in a black niche, level.
  - Glass: black-framed clear wall units, lit (white plates, cups, jars).
  - A lit ledge holds about 10 spice jars.
  - Counter: a crock and a board, a plant on a tray, 2 oil bottles.
  - Also: a "Good food good mood" sign.
- **K22** https://www.pinterest.com/pin/1050816525581627979/
  - Render. U-shaped: cream gloss, black granite.
  - Chimney: slim black box hood with a display, in a gap, about 10 cm above.
  - Wall: a steel rail with 5 ladles, and a rail shelf of about 8 spice jars.
  - Counter: a black kadai with a lid, 3 steel canisters, a steel pot, 2 boards, a small brass kettle, 2 plants.
- **K23** https://www.pinterest.com/pin/1124070388294436202/
  - Render. Galley: sage base, walnut wall units and pantry.
  - Chimney: inclined black glass under a walnut unit, level.
  - Counter: a 3-tier wire spice rack (about 15 jars), a crock, a board, a plant.
  - Also: a black RO purifier on the wall, spice jars in an open drawer.
- **K24** https://www.pinterest.com/pin/1136666393489832996/
  - Render. Straight run: oak base, sage flaps above.
  - Chimney: inclined black glass on the lower row, level.
  - Glass: 2 black-framed units with near-black smoked glass, lit.
  - Counter: a board and a crock, 3 sage and white canisters, 2 bottles, a plant.
- **K25** https://www.pinterest.com/pin/400257485644725056/
  - Render. Straight run in beige gloss.
  - Chimney: a hood built into a unit, level.
  - Lit open wood boxes under the wall units hold jars, stacked white bowls and plants.
  - Counter: a coffee machine, a black utensil holder, 2 plants, oil and wine bottles, boards and a black plate.
- **K26** https://www.pinterest.com/pin/1102748658797836016/
  - Site-like render. L-shaped: teak fluted base fronts, green vertical-stack tiles.
  - Chimney: inclined black, level.
  - Glass: wall units in black-bronze metal frames (about 20 mm) with fluted bronze-tinted glass.
  - Counter: a paddle board, 2 white canisters, a wooden bowl of red apples.
- **K27** https://www.pinterest.com/pin/1148910555092446964/
  - Render. L-shaped: taupe gloss, black granite.
  - Chimney: black box hood, about 10 cm above.
  - Glass: black-framed clear unit on the right.
  - Black-framed open boxes hold plants and 3 jars.
  - Counter: a round tray with 3 oil bottles, a steel electric kettle, 3 boards stacked, 2 plants.
- **K28** https://www.pinterest.com/pin/466263367691367159/
  - Photo-like. U-shaped teak kitchen.
  - Chimney: inclined black with a boxed flue, level.
  - Glass: teak-framed wall units (about 50 mm) with frosted glass.
  - Props: about 4 brass lotas and pots, 2 plants, about 10 small ceramic jars on a shelf.
- **K29** https://www.pinterest.com/pin/686024955786713536/
  - Site photo (Indian). L-shaped: beige base, black granite, white tiles.
  - Chimney: black box with a glass visor, level with the glass units.
  - Glass: two pairs of black-framed (about 25 mm) clear units with glass shelves and jars.
  - Open ledges under the glass units hang about 10 cm lower, each holding 3 jars.
  - Counter: a steel freestanding 3-burner hob, a white mixer grinder, a wire bottle stand.
- **K30** https://www.pinterest.com/pin/879890845972090866/
  - Render. L-shaped: sage base, white gloss, subway tiles.
  - Chimney: slim black hood, level.
  - Lit shelves hold plants, jars and a sign.
  - Counter: a board and a crock, 3 or more plants, 4 spice jars, a wire basket of oranges and apples.
- **K31** https://www.pinterest.com/pin/304978206041354006/
  - Render. L-shaped: walnut base, cream gloss to the ceiling.
  - Chimney: inclined black glass, about 10 cm below the line (the only one below).
  - Lit ledges hold 4 and 3 jars and plants.
  - Counter:
    - a plant, a board and a crock
    - 3 canisters
    - a black Dutch oven
    - 3 oil bottles on a tray
    - a bowl of green apples
- **K32** https://www.pinterest.com/pin/1127307350506758587/
  - Framed render. L-shaped in white and oak.
  - Chimney: on the side wall, about level.
  - Open oak shelves hold plants, jars and bowls.
  - Counter: a fiddle-leaf fig, a 12-jar spice rack, tomatoes and greens on a board.
  - Also: a rail of wooden spoons, 6 mugs on a shelf.
- **K33** https://www.pinterest.com/pin/234750199316199826/
  - Real photo. Sage-grey base, sage vertical tiles.
  - Chimney: inclined black at the corner, well above the line (about 25 to 35 cm, cropped).
  - Glass: walnut-framed wall units (about 50 mm) with fluted clear glass and white plates, bowls and cups.
  - Counter: 2 boards, a plant.
- **K34** https://www.pinterest.com/pin/1150458667337383605/
  - Render (Hyderabad, "smoked glass"). Cream gloss, black marble dado with gold veins.
  - Chimney: slim box hood under a short unit, level.
  - Glass: 2 pairs of black-framed units with bronze-grey smoked glass (black cups inside), either side of the hood.
  - Almost no props.
- **K35** https://www.pinterest.com/pin/1033928026975649848/
  - Render. Cashmere gloss.
  - Chimney: out of frame.
  - Glass: 6 black-framed (about 25 mm) clear wall units, lit (wine glasses, plates, bowls, plants), with a lit ledge of 6 white bowls under them.
  - Counter: a plant, a brass soap bottle, 4 spice jars and a mortar on a tray, a drip coffee maker, a bowl of red apples, a tea towel.
- **K36** https://www.pinterest.com/pin/1147362442605999190/
  - Render, detail. No chimney.
  - Glass: olive shaker frames (about 60 mm) with fluted clear glass, warm-lit, brass knobs.
  - An open shelf holds about 14 spice jars.
  - Breakfast counter: a jug of spoons, 2 boards, a coffee jar, a mug, a capsule coffee machine.
- **K37** https://www.pinterest.com/pin/1132725743811357370/
  - Render, detail ("matte finished flute"). Terrazzo dado. No chimney.
  - Glass: walnut-framed (about 35 mm) fluted clear wall units with a terracotta-red interior and lit shelves of bowls, plates and glasses.
  - Counter: stacked bowls, salt and pepper mills, a board, a tray of peaches, bread, a jug.
- **K38** https://www.pinterest.com/pin/803470389811515122/
  - Render. Grey matte.
  - Chimney: hidden in a unit, level.
  - Glass: 2 pairs of black-framed fluted clear units, lit, either side of the hood.
  - Rail of 5 black utensils.
  - Counter: a rice cooker, a microwave, 2 oil bottles, a crock.
- **K39** https://www.pinterest.com/pin/1110629958146422930/
  - Render. Taupe matte, mosaic dado.
  - Chimney: slim black box hood, 15 to 20 cm above the glass units' bottoms.
  - Glass: 4 black-framed (about 20 mm) clear units, lit (jars, bowls, cups).
  - Counter: 2 plants, a board, 4 spice jars, a crock, a bottle, a bowl of green apples.
- **K40** https://www.pinterest.com/pin/1047157350881879145/
  - Render. Cream gloss.
  - Chimney: out of frame.
  - Glass: dark bronze-framed (about 25 mm) clear wall units to the ceiling, lit (white plates, jars).
  - Counter: a board and a plant, a soap dispenser.
- **K41** https://www.pinterest.com/pin/778982066838291347/
  - Render. Kitchen-dining crockery wall in walnut. No chimney.
  - Glass: a tall arch-topped unit with fluted clear glass, cane flaps above, a fluted upper unit.
  - Counter: an espresso machine, 3 bottles, jars.
- **K42** https://www.pinterest.com/pin/918171442803580167/
  - Render, not Indian. White fluted base. Chimney not shown.
  - Glass: two rows of black-framed (about 20 mm) fluted clear wall units to the ceiling, warm-lit.
  - Counter: 2 oil bottles, a toaster, a knife block, a steel kettle.
- **K43** https://www.pinterest.com/pin/1121114901000754860/
  - Photo, not Indian (glam). Plum base, a gold sink and tap.
  - Glass: amber-tinted glass in gold aluminium frames (about 15 mm) with an LED strip in the frame, on a tall display and the wall units.

### Chimney height guides
- **H1** https://www.pinterest.com/pin/892064638706989836/
  - Infographic. Slant hood: 60 to 75 cm over the hob, 66 cm ideal.
  - Straight box or T hood: 65 to 80 cm, 76 cm ideal.
  - Measure from the top of the hob to the chimney's bottom.
- **H2** https://www.pinterest.com/pin/974888650618415416/
  - Infographic. Gas hob 70 cm, electric 65 cm.
  - 50 cm: too low (heat, smoke). 90 cm: too high (smoke spreads).
- **H3** https://www.pinterest.com/pin/642044490677614144/
  - Infographic in a modular kitchen. 50 cm too low, 70 cm ideal, 90 cm too high.
- **H4** https://www.pinterest.com/pin/728175833541562820/
  - Real kitchen. A presenter marks 70 cm from the hob to a slim silver hood under a shorter charcoal unit.
  - The hood is above the neighbouring units' bottoms.
- **H5** https://www.pinterest.com/pin/1086141635180589452/
  - Render. A slim black hood under a shorter cream unit between black-framed open boxes.
  - The underside is level with the boxes' bottoms.

### Wardrobes
W01 to W18 come from "glass wardrobe walk in indian"; W19 to W24 come from "fluted glass wardrobe bedroom india". Each entry gives the glass and frame, the lights, and what is inside.

- **W01** https://www.pinterest.com/pin/1041035270134766740/
  - Render with sizes (shelves 12 in, hanging 40 in over 30 in, drawers 15 in deep, base 6 in).
  - Glass: walnut frames (about 40 mm), clear glass, 6 bays.
  - Lights: vertical LED in the posts, downlights.
  - Inside:
    - open shelves with 5 handbags and 2 hat boxes
    - long Indian kurtas in maroon, olive and beige over drawers
    - double hanging
    - brown sweater stacks
    - round wicker baskets
  - About 80% full.
- **W02** https://www.pinterest.com/pin/871939177879274008/
  - Glass: dark bronze frames (about 25 mm), bronze-smoked glass, 4 bays.
  - Lights: an LED line under each shelf.
  - Inside:
    - 4 boxes and a bag on top
    - one row of shirts and jackets (black, white, beige, olive)
    - glass-front drawers
    - about 12 pairs of shoes, lit
  - Also: a dresser with an oval backlit mirror. About 70% full.
- **W03** https://www.pinterest.com/pin/674062269274963394/
  - Annotated render. Walnut wall with 2 double-door units.
  - Glass: black aluminium (about 20 mm), grey-smoked glass.
  - Inside: white and grey shirts, towel stacks, boxes. An open lit niche between the units.
  - Also: a side mirror and dresser. About 50% full.
- **W04** https://www.pinterest.com/pin/1135821968559463632/
  - "Smoked / bronze glass". Bronze-tinted glass in champagne-bronze frames (about 20 mm), with long brass bar pulls (about 600 mm).
  - Lights: LED under each shelf.
  - Inside: boxes on top, black, white and grey shirts, a bag, folded stacks. About 60% full.
- **W05** https://www.pinterest.com/pin/431501208076409383/
  - Not Indian. A large walk-in wall.
  - Glass: black frames (about 20 mm), clear glass.
  - Inside:
    - folded stacks and a hat box on top
    - grey, beige, white and olive shirts and jackets
    - drawers
    - boxes and shoes at the bottom
  - About 65% full.
- **W06** https://www.pinterest.com/pin/850406342182021178/
  - A narrow walk-in.
  - Glass: black frames, clear glass.
  - Lights: vertical and horizontal LED.
  - Inside:
    - white and grey shirts on both sides
    - an end bay with boxes, a frame and flowers, drawers, 6 pairs of nude heels
    - open lit shelves with 6 handbags
  - About 50% full, all neutrals.
- **W07** https://www.pinterest.com/pin/879187158528347571/
  - Four arch-topped doors in dark bronze frames, bronze-smoked glass, near full-height gold bar pulls.
  - Lights: LED under the top shelf.
  - Inside: one row of white, grey, beige and black shirts, 3 bags, glass-front drawers. About 40% full.
- **W08** https://www.pinterest.com/pin/993465999066853950/
  - Sliding doors in black frames (about 30 mm), wide-reed (20 to 25 mm) fluted bronze glass.
  - Lights: a warm glow in horizontal bands behind the glass.
  - Inside: only blurred shapes. The open end shows stacks, jackets and wicker baskets.
- **W09** https://www.pinterest.com/pin/1110770695648669195/
  - An L-shaped wall.
  - Glass: black frames (about 20 mm), grey-smoked glass.
  - Lights: LED lines.
  - Inside:
    - 2 boxes and a bag on top
    - white, blue, grey, beige and black shirts
    - grey stacks
    - drawers
    - brown blankets at the base
  - About 65% full.
- **W10** https://www.pinterest.com/pin/1108730002051622314/
  - Very Indian corner.
  - Glass: black frames (about 20 mm), clear glass.
  - Inside:
    - a display tower with warm-lit oak shelves holding about 10 handbags, boxes and perfume
    - a bay with a red embroidered lehenga and printed ethnic wear
  - Grey solid doors between, with black bar pulls. About 80% full.
- **W11** https://www.pinterest.com/pin/845410161334438740/
  - Textured grey fabric-look solid doors, with 3 bays of fine-reed (about 10 mm) fluted bronze glass in dark frames (about 25 mm).
  - Inside: blurred.
- **W12** https://www.pinterest.com/pin/479563060335913446/
  - Dark walnut columns with vertical LED.
  - Glass: tall black-framed grey-smoked glass doors.
  - Inside: dark shirts, top shelves lit. About 40% full.
- **W13** https://www.pinterest.com/pin/1133077587529868005/
  - An L-corner walk-in.
  - Glass: black frames (about 20 mm), clear glass.
  - Inside:
    - 5 bags and stacks on top
    - about 30 shirts and jackets in white, beige, black and grey
    - sweater stacks, ceramic jars and boxes below
    - drawers
  - A pouf in the middle. About 90% full.
- **W14** https://www.pinterest.com/pin/346566133851613661/
  - Walnut frames (about 50 mm) with a thin brass edge: clear outer doors and cane centre doors.
  - Lights: LED along the door edges.
  - Inside: lit side bays with about 8 folded stacks (white, grey, blue), light shirts. About 60% full.
- **W15** https://www.pinterest.com/pin/659495939213769925/
  - Sliding doors in black frames (about 30 mm), fine-reed (about 10 mm) fluted clear glass.
  - Inside: stacks, white, black and grey jackets, a trunk. Minimal.
- **W16** https://www.pinterest.com/pin/253749760251270858/
  - Thin black frames (about 15 mm), dark bronze-grey smoked glass that reads as a dark mirror.
  - Long black pulls (about 1000 mm).
  - Lights: an LED cove inside the top.
  - Inside: hardly visible.
- **W17** https://www.pinterest.com/pin/297519119156097558/
  - Glass: black frames, clear glass.
  - Lights: shelf-edge LED.
  - Inside:
    - a hat box, a box and 2 bags on top
    - about 25 long dresses and shirts in camel, cream, brown and beige
    - 4 rows of drawers
    - 3 pairs of heels
  - About 80% full.
- **W18** https://www.pinterest.com/pin/1140114461957677121/
  - A bedroom wall with one black-framed clear glass bay, greige solid doors and lit open shelves.
  - Inside the glass bay: camel, white and brown shirts, a stack, a box. About 70% full.
  - Also: a dresser with a backlit mirror.
- **W19** https://www.pinterest.com/pin/1086000897683643447/
  - Indian studio. Blush painted frames (about 50 mm), fine-reed (about 8 mm) fluted clear glass.
  - Warm light inside makes it read honey-amber. A glass loft row on top.
  - Solid doors beside it with long brass pulls.
- **W20** https://www.pinterest.com/pin/318911217384130982/
  - Close-up. Thin champagne-brass frames (about 15 mm), fine-reed (6 to 8 mm) fluted clear glass, brass U-channel pulls (about 500 mm).
  - A reference for reed size and handles.
- **W21** https://www.pinterest.com/pin/1044553707341153914/
  - Six doors in thin black frames, fluted bronze-grey smoked glass, long black pulls.
  - Inside: only LED lines and blurred shapes.
- **W22** https://www.pinterest.com/pin/797418677783959683/
  - Photo-like. Thin walnut-bronze frames (about 20 mm), fluted and frosted pale glass, round wooden disc pulls (about 80 mm).
  - Inside: blurred white shirts and drawers.
- **W23** https://www.pinterest.com/pin/855824735484674175/
  - Chinese source. White solid arch-topped doors, with one pair of walnut arch-topped doors in fluted clear glass.
  - Walnut drawers below.
- **W24** https://www.pinterest.com/pin/1032450283355365008/
  - Indian bedroom. Olive solid doors with brass pulls and a walnut fluted panel.
  - Glass: a 2-door black-framed clear bay.
  - Inside: 2 boxes, beige, white and camel shirts, stacks; LED under the shelves.
  - Open walnut shelves with plants, books and a mushroom lamp. About 70% full.

### TV walls
T01 to T12 come from "beaded tv unit design"; T13 to T18 come from "fluted tv wall panel indian living room"; T19 to T24 come from "curved tv unit design indian". Each entry gives the panel and its shape, any beads, the console, and the lights.

- **T01** https://www.pinterest.com/pin/23503229302108926/
  - Bedroom. One floor-to-ceiling bead string: about 15 glossy olive spheres (60 to 70 mm) on a thin rod, ending in a dome foot (about 100 mm) on the floor.
  - White high-gloss wall with soft vertical waves.
  - A green-veined marble column with a lit niche.
- **T02** https://www.pinterest.com/pin/606719381087580442/
  - Two thin bronze rods floor to ceiling, with a stack of large turned beads at eye height only. The beads are wood or stone look in mixed shapes (spheres, discs, spools; 120 to 150 mm).
  - The TV sits on a woven grasscloth panel with a sawtooth wood border.
- **T03** https://www.pinterest.com/pin/506092076901835633/
  - Very Indian swing-style unit: 2 twisted rope rods floor to ceiling with brass ball feet, carrying 3 walnut shelves.
  - Shelves hold plants, a brass elephant, books, lanterns, an idol and an urli with lotus.
  - LED under the shelves.
- **T04** https://www.pinterest.com/pin/1106196727257576999/
  - Two brass chains of elephants and bells (5 or 6 each) floor to ceiling, either side of the TV.
  - A teak floating console with 3 cane doors.
- **T05** https://www.pinterest.com/pin/1013239616184150656/
  - A divider of 3 floor-to-ceiling columns of big glossy oxblood beads (about 120 mm, slightly flat).
  - A limestone-plaster TV wall, a white glass-pearl chandelier, a black low console with LED.
- **T06** https://www.pinterest.com/pin/809662839306451600/
  - A teal bead-and-spindle pole (about 40 mm) carrying 4 stepped walnut shelves.
  - A white grooved TV panel, a teal and cane floating console.
  - A Rajasthani miniature in a walnut arch niche.
- **T07** https://www.pinterest.com/pin/1101552390136061899/
  - A large semicircle-topped arch recess (about 2.2 m wide) clad in fine cream grooves (about 15 mm), with an LED cove tracing the arch.
  - A floating 3-drawer console with a glow under it.
  - A lit niche column.
- **T08** https://www.pinterest.com/pin/809662839306451573/
  - Indian, with a pooja unit. Cream fluted panels with wood and mirror strips.
  - Two black rods carry 3 shelves.
  - A low cream console with a fluted front and a rounded U-bend end.
  - Pooja niches with a lotus mural.
- **T09** https://www.pinterest.com/pin/1139058930797589697/
  - A mint panel with a wavy top edge and a tall capsule cane panel in an oak frame.
  - A curved-top green tile panel behind.
  - A rounded mint console with cane drawers.
  - A hanging mobile of about 6 wood beads.
- **T10** https://www.pinterest.com/pin/854487729351476137/
  - A rounded-rectangle arch recess (about 400 mm corner radius) in stone-look paper, with an LED cove.
  - Walnut fluted flanks (25 to 30 mm), each with a chain of about 8 small brass bells and a brass sconce.
  - A walnut console with cream fluted and cane-look fronts.
- **T11** https://www.pinterest.com/pin/964051864010770004/
  - Indian luxe. A jharokha (cusped Mughal arch) panel in elephant-and-palm wallpaper, backlit.
  - Walnut fluted flanks (about 30 mm) with lit niches.
  - A walnut and cream fluted console on curved legs, a brass idol and urli.
- **T12** https://www.pinterest.com/pin/1091911872207016988/
  - Blush. An organic wave-edged raised panel, backlit, with a hand-painted blossom mural.
  - A fluted panel with floating shelves.
  - A floating capsule console with fluted ends.
- **T13** https://www.pinterest.com/pin/620370917466179905/
  - A big half round (semicircle about 2.4 m wide, sitting on the console) of vertical oak flutes (about 25 mm), on textured beige plaster.
  - An oak console on legs with cane doors.
  - A lit niche tower.
- **T14** https://www.pinterest.com/pin/392868767515697994/
  - White half-round rods on a white wall (a pair and a single of 30 to 40 mm, and about 6 thinner ones at 20 mm).
  - A teak grooved panel.
  - A long floating teak console.
  - A clustered pendant of white globe and brass beads.
- **T15** https://www.pinterest.com/pin/1144688430323984225/
  - A sage fluted column (about 25 mm) that bends through a quarter round into a band along the top.
  - A raised cream rounded-corner panel, backlit.
  - An oak and sage fluted console with a rounded end.
  - 3 stacked brass wall lights.
- **T16** https://www.pinterest.com/pin/1074178948642526156/
  - A large beige-veined marble slab panel between 2 walnut batten panels (about 40 mm with gaps).
  - A ceiling cove and LED under the console.
- **T17** https://www.pinterest.com/pin/1144688430327604675/
  - A full mint fluted wall (about 20 mm) behind a raised cream rounded-rectangle panel (about 150 mm radius), backlit.
  - Lit open shelves.
  - A cream fluted console with a mint glass top.
  - A brass capsule pendant.
- **T18** https://www.pinterest.com/pin/1084593522798100619/
  - A terracotta arch-topped niche tower with lit shelves.
  - A raised rounded-rectangle limewash panel, backlit.
  - Oak slats.
  - A floating cream console with a walnut top.
- **T19** https://www.pinterest.com/pin/455778424810984349/
  - Walnut side wings with big S-curved inner edges, carving a rounded beige centre.
  - A floating walnut console with a cream top and rounded ends.
- **T20** https://www.pinterest.com/pin/1114922451534173330/
  - A cream panel with a wavy top edge (3 or 4 humps), backlit, on a taupe wall.
  - A walnut fluted column with a Buddha.
  - A cream console with a lit open middle.
- **T21** https://www.pinterest.com/pin/1127236981801635634/
  - A walnut fine-fluted wall (about 15 mm) with a cream plaster panel cut in a rising quarter round and an S-step, the LED following the curve.
  - Lit niche shelves.
  - A long low console.
- **T22** https://www.pinterest.com/pin/1006624954225154683/
  - Render and drawing (Spaceior India). A freeform blob raised panel (curved HDHMR in duco), backlit.
  - A pebble-shaped mirror (about 1.2 m) beside the TV.
  - A floating oak console with 3 drawers. The wall is 10 ft high.
- **T23** https://www.pinterest.com/pin/1002050985843997893/
  - A giant semicircle-topped arch frame in walnut (a band of about 150 mm), filled with a soft palm-and-bird mural.
  - A cream console on legs with a cane door.
- **T24** https://www.pinterest.com/pin/1142718105489036087/
  - Render and fabrication drawing of a curved LED TV unit.
  - **Overall:** wall 3000 x 2400 mm.
  - **Console:** 2800 long, 450 high, 400 deep, on a recessed 50 mm plinth.
  - **Feature panel:**
    - a capsule-shaped back panel 2200 wide, ivory textured
    - a 20 mm LED cove on its edge
    - a 40 mm header on top
    - the TV zone 1450 x 830, 170 above the console
  - **Fluted sides:** walnut flutes 20 mm wide with 12 mm gaps.
  - **Glass shelves:** 18 mm clear toughened glass.
  - **Lights:** 3 spotlights, 80 mm across.
  - **Finishes:** matte champagne PU, beige quartz top.
