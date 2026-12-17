# 30. Glass library: shutter glass in 3D, and what the catalogue sells

11 Dec 2026. SpaceCraft v3's glass for its 3D view: `js/glass3d.js` (`window.SCGlass3D`) and its preview page, `glass.html` (`localhost:5199/glass.html`). The reference study (`28_reference_study.md`) gives what Indian kitchens and wardrobes on Pinterest use; this page says what the library draws, what the catalogue sells and what is missing so each kind can be priced.

## What the library draws

- **Kinds and shades** (the first shade of each is its default):

| Kind | Shades | Notes |
| --- | --- | --- |
| Clear | clear, extra clear | low iron glass is the extra clear |
| Tinted | bronze, grey, brown, smoke, black | smoke and black read as a dark mirror with the light off |
| Frosted | warm, satin, grey, bronze | acid etched or satin: what is behind it a soft shape |
| Fluted | clear, grey, bronze, smoke, frosted | ribs 20 mm apart by default |
| Reeded | clear, grey, bronze, smoke, frosted | fine ribs 8 mm apart by default |
| Lacquered | the catalogue's lacquered shades | back painted, opaque and glossy |

- **Ribs** are real arcs: fluted ribs are shallow (a sag of 12% of the pitch), reeded ribs deeper (30%). Pitches of 8, 12, 20 and 25 mm are drawn; any other pitch works. Up close the ribs are geometry; further away a normal map takes over, so they never shimmer. What is behind breaks into strips through them.
- **Frames:** aluminium profiles with mitred corners and a brushed finish.
  - Slim: a 20 mm face, the study's usual frame (17 of 24 wardrobes, 14 of 25 kitchens).
  - Standard: a 45 mm face with a shadow line.
  - Metals: black, champagne, silver, gold and bronze.
  - Optional rails across a tall door and bars down a wide one, and a bar pull.
- **Lit inside:** `interior()` adds a warm LED strip under the top, a glowing back and a light, and the glass itself glows a little when lit (frosted most).
- **Refraction:** on by default (three.js transmission). Off, the glass is a see-through tint, cheaper to draw.

## What the catalogue sells

From the V2 export SpaceCraft loads (`data/v2/hl_catalogue.js`, generated 23 Nov 2026, price version pv-2026-11-15-2). List prices only.

### Glass finishes in `finish_library`

| Finish | Code | Maker |
| --- | --- | --- |
| Clear Glass | `cfs-glass-clear-glass` | Aristo |
| Grey Tinted Glass | `cfs-glass-grey-tinted-glass` | Aristo AR0005 |
| Bronze Tinted Glass | `cfs-glass-bronze-tinted-glass` | Saint Gobain 10144 |
| Brown Tinted Glass | `cfs-glass-brown-tinted-glass` | Aristo AR0025 |
| Frosted Glass | `cfs-glass-frosted-glass` | 10074, no maker named |
| Normal Fluted Glass | `cfs-glass-normal-fluted-glass` | Saint Gobain 10141 |
| Bronze Tinted Fluted Glass | `cfs-glass-bronze-tinted-fluted-glass` | Saint Gobain 10142 |

- Also 76 lacquered glass shades (75 with a colour) and 6 mirrors.
- Older `glass-*` entries with no maker and nothing using them: Smoked Bronze, Tinted, Fluted, Clear, Cane, and Aqua, Crimson, Ocean and White lacquered.
- `SCGlass3D.sold(kind, shade)` names the finish for each kind and shade it sells; `fromFinish(code)` goes the other way.

### How glass is priced today

- **The glass is one line whatever its kind:** "Glass, 5 mm" by the square foot (`finishes.glass`) in each glass unit's BOM. Clear, tinted, frosted and fluted cost the same. Four storage partitions carry "Fluted glass, 5 mm" at the same rate.
- **The profile is one rate:** "Aluminium Shutter" stiles and rails by the metre (`hardware.alu_profile_m`; Gola units `hardware.gola_m`). No colour or face width.
- **Glass units carry their own list price.** Each unit's list goes by front finish (its `finishes.cost`); the kind of glass does not change it. At the size each is built:

| Unit | Size (mm) | List price, laminate | Acrylic | PU |
| --- | --- | --- | --- | --- |
| W1AGS, wall, 1 aluminium glass shutter | 450 x 700 | ₹… | ₹… | ₹… |
| W2AGS, wall, 2 shutters | 900 x 600 | ₹… | ₹… | ₹… |
| GOLA-W1AGS | 300 x 450 | ₹… | ₹… | ₹… |
| GOLA-W2AGS | 900 x 600 | ₹… | ₹… | ₹… |
| WLC2AGS, wall L corner | 650 x 600 | ₹… | ₹… | ₹… |
| GOLA-WLC2AGS | 650 x 600 | ₹… | ₹… | ₹… |
| NON-GOLA-W1TLAG, glass lift up | 900 x 300 | ₹… | ₹… | ₹… |
| GOLA-W1TLAG, glass lift up | 900 x 300 | ₹… | ₹… | ₹… |
| T1AGS-S, tall, 1 shutter | 450 x 2100 | ₹… | ₹… | ₹… |
| T2AGS-S, tall, 2 shutters | 900 x 2100 | ₹… | ₹… | ₹… |
| MT1AGS-S, medium tall | 450 x 1200 | ₹… | ₹… | ₹… |
| DW-W1AGS-19MM-ALU-PROFILE | 300 x 600 | ₹… | ₹… | ₹… |
| DW-W2AGS-19MM-ALU-PROFILE | 600 x 600 | ₹… | ₹… | ₹… |

- 96 items in all are marked glass; the DW (Doowup) units are the only ones that name their profile ("19mm Alu profile").
- **Wardrobes:** a glass front is a front finish of the whole wardrobe, with no kind or frame. HW-2S-1000 (1000 x 2250): glass ₹… against laminate ₹… in its list by front finish.

## What is missing

To price every kind the library draws, the catalogue needs:

1. **Glass by kind.** One "Glass, 5 mm" rate prices clear and fluted alike. Each kind needs its own rate, or each sold finish its price.
2. **Shades not sold:**
   - Tinted: smoke and black (nearest sold: Grey Tinted).
   - Clear: extra clear (nearest: Clear).
   - Frosted: warm, grey and bronze satin (nearest: Frosted).
   - Fluted: grey, smoke and frosted (nearest: Normal Fluted, or Bronze Tinted Fluted).
3. **Reeded glass:** none. Nearest: the fluted glass of the same tint.
4. **The fluted pitch:** neither fluted finish says how far apart its ribs are. The library draws 20 mm until a maker's sheet says.
5. **Profile colours:** no black, champagne, silver, gold or bronze; one "Gold aluminium trim" is the only coloured aluminium.
6. **Profile widths:** slim (about 20 mm) and standard (about 45 mm) are not told apart. Only the DW units say 19 mm.
7. **Lit glass units:** no LED strip or profile light sold with a glass unit; the lights in the pictures are not in any price.
8. **Glass wardrobe doors as units:** a wardrobe's glass front has no kind, tint, frame or light, so a fluted bronze door in a black slim frame cannot be priced as drawn.
9. **Wood and painted frames:** the study found walnut frames on 5 of 25 kitchens and 4 of 24 wardrobes. Neither the catalogue nor this library has them yet.

Until these come, a design shows the nearest sold finish (`SCGlass3D.sold` and the preview page's labels say "Not sold; nearest: ..."), and its price is the unit's list price as today. No price is shown for a kind the catalogue does not sell.
